<template>
  <div class="min-h-screen bg-gray-100 p-4">
    <div class="mb-8 flex items-center justify-between">
      <h1 class="text-2xl font-bold text-indigo-700">销售订单 (ERP)</h1>
      <button
        @click="handleLogout"
        class="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
      >
        退出
      </button>
    </div>

    <div class="mb-4 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <button
          v-for="(tab, index) in tabs"
          :key="index"
          @click="onTabChange(index)"
          :class="[
            'px-4 py-2 rounded font-medium transition-colors',
            activeTab === index
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          ]"
        >
          {{ tab }}
        </button>
      </div>
      
      <div v-if="orders.length > 0" class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <button
            @click="previousPage"
            :disabled="currentPage === 0 || loading"
            class="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 disabled:bg-gray-100 disabled:text-gray-400"
          >
            上一页
          </button>
          <span class="text-sm text-gray-600">
            第 {{ currentPage + 1 }} 页 / 共 {{ totalPages || 1 }} 页
          </span>
          <button
            @click="nextPage"
            :disabled="currentPage >= totalPages - 1 || loading"
            class="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 disabled:bg-gray-100 disabled:text-gray-400"
          >
            下一页
          </button>
        </div>

        <div>
          <p class="text-sm text-gray-600">
            显示 {{ orders.length }} 条订单行 ({{ totalOrders }} 个订单)
          </p>
        </div>
      </div>
    </div>

    <div class="mb-4">
      <div v-if="loading" class="relative" style="min-height: 400px;">
        <div class="absolute inset-0 flex justify-center items-center bg-white bg-opacity-80 z-10">
          <div class="flex items-center gap-3">
            <svg class="animate-spin h-8 w-8 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            <span class="text-gray-600">加载订单中...</span>
          </div>
        </div>
      </div>
      
      <ag-grid-vue
        v-if="orders.length > 0 && !loading"
        class="ag-theme-alpine w-full"
        :rowData="orders"
        :columnDefs="columnDefs"
        :defaultColDef="defaultColDef"
        :animateRows="true"
        :pagination="false"
        :suppressCellFocus="false"
        :stopEditingWhenCellsLoseFocus="true"
        :getRowStyle="getRowStyle"
        :theme="'legacy'"
        :enableFilter="true"
        @grid-ready="onGridReady"
        @cell-clicked="onCellClicked"
        @cell-editing-started="onCellEditingStarted"
        @cell-editing-stopped="onCellEditingStopped"
      />
      <div v-else-if="!loading" class="text-center py-8 text-gray-500">
        未找到订单
      </div>
    </div>

    <div v-if="showConfirmDialog" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl p-6 w-96">
        <h3 class="text-lg font-bold text-gray-800 mb-4">确认更改</h3>
        <p class="text-gray-600 mb-4">
          确定要将订单 <strong>{{ orderName }}</strong> (Order Line #{{ confirmDialogLineId }}) 的完成状态改为 
          <strong>{{ confirmDialogNewValue ? '已完成' : '未完成' }}</strong> 吗？
        </p>
        <div class="text-xs text-gray-500 mb-6">
          <div class="mb-2"><span class="font-medium">产品：</span>{{ productName }}</div>
          <div><span class="font-medium">客户：</span>{{ customerName }}</div>
        </div>
        <div class="flex justify-end gap-3">
          <button
            @click="cancelConfirmDialog"
            class="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
          >
            取消
          </button>
          <button
            @click="confirmToggleFinished"
            class="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
          >
            确认
          </button>
        </div>
      </div>
    </div>

    <div v-if="lockMessage" class="mt-4 p-4 bg-yellow-100 border border-yellow-400 rounded">
      <p class="text-yellow-700">{{ lockMessage }}</p>
    </div>
  </div>
</template>

<script>
import { AgGridVue } from 'ag-grid-vue3';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';
import axios from "axios";
import { config } from "@/config";

ModuleRegistry.registerModules([AllCommunityModule]);

export default {
  components: {
    AgGridVue,
  },
  data() {
    return {
      orders: [],
      loading: false,
      error: null,
      tabs: ["全部", "进行中", "已完成"],
      activeTab: 0,
      currentPage: 0,
      totalPages: 0,
      totalRecords: 0,
      totalOrders: 0,
      pageSize: config.pageSize,
      loadedOrdersCount: 0,
      gridApi: null,
      currentEditingId: null,
      editingUser: null,
      lockMessage: null,
      locks: {},
      showConfirmDialog: false,
      confirmDialogLineId: null,
      confirmDialogNewValue: null,
      orderName: null,
      productName: null,
      customerName: null,
      currentUserId: null,
      currentUserName: null,
      lockCheckInterval: null,
      successLineIds: [],
      pendingToggleLines: {},
      columnDefs: [
        {
          headerName: '操作',
          field: 'actions',
          type: 'text',
          cellRenderer: (params) => this.actionCellRenderer(params),
          width: 180,
          editable: false,
          sortable: false,
          filter: false,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
          suppressCellSelection: true,
        },
        {
          headerName: '是否完成',
          field: 'if_product_finished',
          type: 'text',
          cellRenderer: (params) => this.checkboxRenderer(params),
          cellRendererParams: {
            onToggle: (lineId) => this.startToggleFinished(lineId)
          },
          width: 100,
          editable: false,
          sortable: true,
          filter: false,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '日期',
          field: 'date_order',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            if (!params.value) return '';
            const date = new Date(params.value);
            return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
          },
          width: 100,
          editable: false,
          sortable: true,
          filter: true,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '订单号',
          field: 'order_name',
          type: 'text',
          width: 90,
          editable: false,
          sortable: true,
          filter: true,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '产品',
          field: 'product_id',
          type: 'text',
          valueGetter: (params) => {
            return params.data.product_id ? params.data.product_id[1] : '';
          },
          width: 200,
          editable: false,
          sortable: true,
          filter: true,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '数量',
          field: 'product_uom_qty',
          type: 'text',
          width: 80,
          editable: false,
          sortable: true,
          filter: true,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '客户',
          field: 'partner_id',
          type: 'text',
          valueGetter: (params) => {
            return params.data.partner_id ? params.data.partner_id[1] : '';
          },
          width: 150,
          editable: false,
          sortable: true,
          filter: true,
          pinned: 'left',
          suppressSizeToFit: true,
          suppressMovable: true,
        },
        {
          headerName: '现有库存',
          field: 'current_stock_on_hand',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            return params.value !== undefined && params.value !== null ? params.value.toFixed(2) : '0.00';
          },
          width: 110,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '缺货数量',
          field: 'need_qty',
          type: 'text',
          valueGetter: (params) => {
            const total = params.data.product_uom_qty || 0;
            const stock = params.data.current_stock_on_hand || 0;
            return Math.max(0, total - stock);
          },
          valueFormatter: (params) => {
            const value = params.value || 0;
            return Math.round(value);
          },
          cellClass: (params) => {
            const value = params.value || 0;
            if (value > 0) return 'text-blue-500';
            return 'text-green-500';
          },
          width: 100,
          editable: false,
          sortable: true,
          filter: true,
        },
        {
          headerName: '部分完成',
          field: 'part_finish_qty',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            return params.value !== undefined && params.value !== null ? Math.round(params.value) : '0';
          },
          width: 100,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '剩余数量',
          field: 'left_qty',
          type: 'text',
          valueGetter: (params) => {
            const total = params.data.product_uom_qty || 0;
            const stock = params.data.current_stock_on_hand || 0;
            const needQty = Math.max(0, total - stock);
            const partFinish = params.data.part_finish_qty || 0;
            return Math.max(0, needQty - partFinish);
          },
          valueFormatter: (params) => {
            const value = params.value || 0;
            return Math.round(value);
          },
          cellClass: (params) => {
            const value = params.value || 0;
            if (value > 0) return 'text-orange-400';
            if (value === 0) return 'text-green-500';
            return '';
          },
          width: 100,
          editable: false,
          sortable: true,
          filter: true,
        },
        {
          headerName: '生产状态',
          field: 'production_status',
          type: 'text',
          width: 140,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '客户编码',
          field: 'customer_code',
          type: 'text',
          width: 120,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '发货地址',
          field: 'delivery_address',
          type: 'text',
          width: 200,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: 'ERP调拨单号',
          field: 'erp_transfer_no',
          type: 'text',
          width: 130,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '特别关注要求',
          field: 'special_requirements',
          type: 'text',
          width: 200,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '生产设备',
          field: 'production_equipment',
          type: 'text',
          width: 150,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '客户要求发货日期',
          field: 'customer_delivery_date',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            if (!params.value) return '';
            const date = new Date(params.value);
            return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
          },
          cellEditor: 'ag-date-cell-editor',
          cellEditorParams: {
            min: '2020-01-01',
            max: '2030-12-31',
            format: 'yyyy-mm-dd'
          },
          width: 160,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '计划完工日期',
          field: 'planned_finish_date',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            if (!params.value) return '';
            const date = new Date(params.value);
            return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
          },
          cellEditor: 'ag-date-cell-editor',
          cellEditorParams: {
            min: '2020-01-01',
            max: '2030-12-31',
            format: 'yyyy-mm-dd'
          },
          width: 160,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '实际发货数量(KG)',
          field: 'actual_delivery_qty_kg',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            if (params.value === null || params.value === undefined) return '';
            if (params.value === 0 || params.value === '0') return '';
            return params.value.toFixed(2);
          },
          width: 130,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '物流实际发货日期',
          field: 'logistics_delivery_date',
          type: 'text',
          valueFormatter: (params) => {
            if (params.value === false || params.value === 'false') return '';
            if (!params.value) return '';
            const date = new Date(params.value);
            return date.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
          },
          cellEditor: 'ag-date-cell-editor',
          cellEditorParams: {
            min: '2020-01-01',
            max: '2030-12-31',
            format: 'yyyy-mm-dd'
          },
          width: 170,
          editable: true,
          sortable: true,
          filter: true,
        },
        {
          headerName: '运单号',
          field: 'tracking_no',
          type: 'text',
          width: 130,
          editable: true,
          sortable: true,
          filter: true,
        },
      ],
      defaultColDef: {
        resizable: true,
        filter: true,
        type: 'text',
        cellRenderer: null,
        cellEditor: null,
        valueFormatter: (params) => {
          if (params.value === false || params.value === 'false') {
            return '';
          }
          return params.value;
        },
      },
    };
  },
  computed: {
    hasMoreOrders() {
      return this.loadedOrdersCount < this.totalOrders;
    },
  },
  mounted() {
    this.currentUserId = parseInt(localStorage.getItem('odoo_erp_uid') || Date.now());
    this.currentUserName = localStorage.getItem('odoo_erp_user_name') || '用户';
    window.__vue_instance = this;
    this.loadOrders();
    this.loadLocks();
    this.lockCheckInterval = setInterval(() => {
      this.loadLocks();
    }, 5000);
  },
  beforeUnmount() {
    if (this.lockCheckInterval) {
      clearInterval(this.lockCheckInterval);
    }
    if (this.currentEditingId) {
      this.releaseLock(this.currentEditingId);
    }
  },
  methods: {
    onGridReady(params) {
      this.gridApi = params.api;
    },
    onCellClicked(event) {
      const colId = event.colDef.colId;
      
      if (colId === 'if_product_finished') {
        const lineId = event.data.id;
        console.log('=== switch clicked via AG Grid ===', lineId);
        this.startToggleFinished(lineId);
        return;
      }
      
      const target = event.event.target;
      if (target && target.classList && target.classList.contains('action-btn')) {
        const action = target.getAttribute('data-action');
        const lineIdStr = target.getAttribute('data-line-id');
        
        if (lineIdStr) {
          const lineId = parseInt(lineIdStr);
          
          console.log('=== action button clicked ===');
          console.log('Action:', action);
          console.log('Line ID:', lineId);
          
          if (action === 'edit') {
            this.acquireLock(lineId);
          } else if (action === 'save') {
            this.saveOrderLine(lineId);
          } else if (action === 'cancel') {
            this.cancelOrderLineEdit(lineId);
          }
        }
      }
    },
    async loadLocks() {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) return;

      try {
        const response = await axios.get(`${config.fastapiUrl}/order-line-locks`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        this.locks = response.data || {};
        this.applyLockStyles();
        if (this.gridApi) {
          this.gridApi.refreshCells({
            columns: ['actions'],
            force: true
          });
        }
      } catch (error) {
        console.error('Error loading locks:', error);
      }
    },
    applyLockStyles() {
      if (!this.gridApi) return;

      this.orders.forEach(order => {
        const lock = this.locks[order.id];
        if (lock && lock.user_id !== this.currentUserId) {
          order.locked = true;
          order.lockedBy = lock.user_name;
        } else {
          order.locked = false;
          order.lockedBy = null;
        }
      });

      this.gridApi.refreshCells();
    },
    async loadOrders() {
      this.loading = true;
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) {
        this.error = "未找到ERP令牌，请重新登录。";
        this.loading = false;
        return;
      }

      let url = `${config.fastapiUrl}/erp_ongoing_order?offset=${this.currentPage * this.pageSize}`;
      
      if (this.activeTab === 1) {
        url += '&finished=false';
      } else if (this.activeTab === 2) {
        url += '&finished=true';
      }

      try {
        const response = await axios.get(url, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data && response.data.records) {
          this.totalOrders = response.data.total_records || 0;
          
          let orderLines = [];
          response.data.records.forEach(order => {
            if (order.order_lines && Array.isArray(order.order_lines)) {
              order.order_lines.forEach(line => {
                orderLines.push({
                  ...line,
                  order_id: order.id,
                  order_name: order.name,
                  partner_id: order.partner_id,
                  date_order: order.date_order,
                  locked: false,
                });
              });
            } else {
              orderLines.push({
                ...order,
                locked: false,
              });
            }
          });

          orderLines = orderLines.map(line => {
            const cleaned = { ...line };
            Object.keys(cleaned).forEach(key => {
              if (cleaned[key] === false || cleaned[key] === 'false') {
                cleaned[key] = '';
              }
            });
            return cleaned;
          });

          orderLines.sort((a, b) => {
            if (a.order_id !== b.order_id) {
              return a.order_id - b.order_id;
            }
            return b.id - a.id;
          });

          this.orders = orderLines;

          this.loadedOrdersCount = Math.min((this.currentPage + 1) * this.pageSize, this.totalOrders);
          this.totalRecords = this.orders.length;
          this.totalPages = response.data.total_pages || 0;
          
          await this.loadLocks();
          
          this.$nextTick(() => {
            if (this.gridApi) {
              this.gridApi.setGridOption('rowData', [...this.orders]);
              this.gridApi.refreshCells();
            }
          });
        } else {
          this.orders = [];
        }
      } catch (err) {
        console.error("Error fetching orders:", err);
        if (err.response && err.response.status === 401) {
          this.error = "会话已过期，请重新登录。";
        } else {
          this.error = "获取订单失败：" + (err.message || "未知错误");
        }
      } finally {
        this.loading = false;
      }
    },
    onTabChange(index) {
      this.activeTab = index;
      this.currentPage = 0;
      this.orders = [];
      this.loadOrders();
    },
    previousPage() {
      if (this.currentPage > 0) {
        this.currentPage -= 1;
        this.loadOrders();
      }
    },
    nextPage() {
      if (this.currentPage < this.totalPages - 1) {
        this.currentPage += 1;
        this.loadOrders();
      }
    },
    actionCellRenderer(params) {
      if (!params.data) return '';

      const lineId = params.data.id;
      const lock = this.locks[lineId];
      const isLocked = lock && lock.user_id !== this.currentUserId;
      const lockedByMe = lock && lock.user_id === this.currentUserId;
      const isSuccess = this.successLineIds.includes(lineId);
      const hasPendingToggle = this.pendingToggleLines[lineId] !== undefined;

      if (isSuccess) {
        return `<div class="flex items-center justify-center h-full gap-2">
          <span class="text-green-600 font-bold text-xs">✓</span>
        </div>`;
      }

      if (isLocked && !hasPendingToggle) {
        return `<div class="flex items-center justify-center h-full gap-2">
          <span class="text-red-500 text-sm">🔒</span>
          <span class="text-xs text-red-500">${lock.user_name}</span>
        </div>`;
      }

      if (lockedByMe || hasPendingToggle) {
        return `<div class="flex items-center justify-center h-full gap-2">
          <span class="text-yellow-500 text-sm">🔓</span>
          <button class="px-2 py-1 bg-green-500 text-white text-xs rounded hover:bg-green-600 action-btn" data-action="save" data-line-id="${lineId}">
            保存
          </button>
          <button class="px-2 py-1 bg-gray-500 text-white text-xs rounded hover:bg-gray-600 action-btn" data-action="cancel" data-line-id="${lineId}">
            取消
          </button>
        </div>`;
      }

      return `<div class="flex items-center justify-center h-full gap-2">
        <span class="text-gray-400 text-sm">🔓</span>
        <button class="px-3 py-1 bg-indigo-600 text-white text-xs rounded hover:bg-indigo-700 action-btn" data-action="edit" data-line-id="${lineId}">
          编辑
        </button>
      </div>`;
    },
    checkboxRenderer(params) {
      if (!params.data) return '';
      
      const lineId = params.data.id;
      const isChecked = params.data.if_product_finished === true || params.data.if_product_finished === 'true';
      const hasPendingToggle = this.pendingToggleLines[lineId] !== undefined;
      const pendingValue = hasPendingToggle ? this.pendingToggleLines[lineId] : null;
      const lock = this.locks[lineId];
      const isLocked = lock && lock.user_id !== this.currentUserId;
      const lockedByMe = lock && lock.user_id === this.currentUserId;
      
      const onToggleCallback = params.onToggle || ((id) => {
        console.log('Toggle called for id:', id);
      });
      
      if (isLocked && !hasPendingToggle) {
        return `<div class="flex items-center justify-center h-full">
          <div class="relative w-11 h-6 bg-gray-300 rounded-full cursor-not-allowed">
            <div class="absolute left-0.5 top-0.5 w-5 h-5 bg-gray-400 rounded-full shadow"></div>
          </div>
        </div>`;
      }
      
      const displayValue = hasPendingToggle ? pendingValue : isChecked;
      const switchClass = displayValue ? 'bg-green-500' : 'bg-gray-300';
      const thumbClass = displayValue ? 'translate-x-5' : 'translate-x-0';
      const thumbBgClass = displayValue ? 'bg-white' : 'bg-white';
      
      let containerClass = 'cursor-pointer';
      if (hasPendingToggle) {
        containerClass = 'ring-2 ring-blue-500 ring-offset-2 cursor-pointer';
      }
      
      return `<div class="flex items-center justify-center h-full ${containerClass}" data-toggle-finished="${lineId}" onclick="window.__vue_instance.requestToggleFinished(${lineId})">
        <div class="relative w-11 h-6 ${switchClass} rounded-full transition-colors duration-200">
          <div class="${thumbClass} absolute top-0.5 ${thumbBgClass} w-5 h-5 rounded-full shadow transform transition-transform duration-200"></div>
        </div>
      </div>`;
    },
    getRowStyle(params) {
      if (!params.data) return {};

      const lineId = params.data.id;
      const lock = this.locks[lineId];
      const isLocked = lock && lock.user_id !== this.currentUserId;
      const lockedByMe = lock && lock.user_id === this.currentUserId;

      if (lockedByMe) {
        return { backgroundColor: '#d1fae5' };
      } else if (isLocked) {
        return { backgroundColor: '#fee2e2' };
      }

      return {};
    },
    async acquireLock(lineId) {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) {
        this.error = "未找到ERP令牌，请重新登录。";
        return;
      }

      const orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return;

      const lock = this.locks[lineId];
      if (lock && lock.user_id !== this.currentUserId) {
        this.lockMessage = `正在被编辑，请稍后（3 分钟后自动释放）`;
        setTimeout(() => {
          this.lockMessage = null;
        }, 3000);
        return;
      }

      try {
        const response = await axios.post(`${config.fastapiUrl}/order-line-lock/acquire`, {
          line_id: lineId,
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data.success) {
          await this.loadLocks();
          this.currentEditingId = lineId;
          this.editingUser = this.currentUserName;
          
          if (this.gridApi) {
            const node = this.gridApi.getRowNode(lineId);
            if (node) {
              this.gridApi.startEditingCell({
                rowIndex: node.rowIndex,
                colKey: 'customer_code',
              });
            }
          }
        }
      } catch (error) {
        console.error('Error acquiring lock:', error);
        if (error.response && error.response.status === 409) {
          this.lockMessage = `正在被编辑，请稍后（3 分钟后自动释放）`;
        } else {
          this.lockMessage = '获取锁失败，请重试。';
        }
        setTimeout(() => {
          this.lockMessage = null;
        }, 3000);
      }
    },
    async releaseLock(lineId) {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) return;

      try {
        await axios.post(`${config.fastapiUrl}/order-line-lock/release`, {
          line_id: lineId,
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        await this.loadLocks();

        if (this.currentEditingId === lineId) {
          this.currentEditingId = null;
          this.editingUser = null;
          if (this.gridApi) {
            this.gridApi.stopEditing();
          }
        }
      } catch (error) {
        console.error('Error releasing lock:', error);
      }
    },
    onCellEditingStarted(event) {
      const lineId = event.data.id;
      if (!this.locks[lineId] || this.locks[lineId].user_id !== this.currentUserId) {
        this.acquireLock(lineId);
      }
    },
    onCellEditingStopped(event) {
      console.log('Cell editing stopped for order line:', event.data.id, 'New value:', event.newValue);
      const lineId = event.data.id;
      const orderLine = this.orders.find(o => o.id === lineId);
      if (orderLine && event.colDef && event.colDef.field) {
        orderLine[event.colDef.field] = event.newValue;
      }
    },
    async saveOrderLineToServer(lineId) {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) {
        this.error = "未找到ERP令牌，请重新登录。";
        return false;
      }

      let orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return false;

      if (this.gridApi) {
        const rowNode = this.gridApi.getRowNode(lineId);
        if (rowNode && rowNode.data) {
          orderLine = rowNode.data;
          console.log('Got latest data from AG Grid:', orderLine);
        }
      }

      try {
        const formatDateForServer = (dateValue) => {
          if (!dateValue) return null;
          if (dateValue instanceof Date) {
            const year = dateValue.getFullYear();
            const month = String(dateValue.getMonth() + 1).padStart(2, '0');
            const day = String(dateValue.getDate()).padStart(2, '0');
            const hours = String(dateValue.getHours()).padStart(2, '0');
            const minutes = String(dateValue.getMinutes()).padStart(2, '0');
            const seconds = String(dateValue.getSeconds()).padStart(2, '0');
            return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
          }
          return dateValue;
        };

        const updateData = {
          order_id: orderLine.order_id,
          line_id: lineId,
          customer_code: orderLine.customer_code !== undefined ? orderLine.customer_code : null,
          delivery_address: orderLine.delivery_address !== undefined ? orderLine.delivery_address : null,
          erp_transfer_no: orderLine.erp_transfer_no !== undefined ? orderLine.erp_transfer_no : null,
          special_requirements: orderLine.special_requirements !== undefined ? orderLine.special_requirements : null,
          production_equipment: orderLine.production_equipment !== undefined ? orderLine.production_equipment : null,
          customer_delivery_date: formatDateForServer(orderLine.customer_delivery_date),
          planned_finish_date: formatDateForServer(orderLine.planned_finish_date),
          current_stock_on_hand: orderLine.current_stock_on_hand !== undefined && orderLine.current_stock_on_hand !== null ? parseFloat(orderLine.current_stock_on_hand) : null,
          pt_qty: orderLine.part_finish_qty !== undefined && orderLine.part_finish_qty !== null ? parseFloat(orderLine.part_finish_qty) : null,
          production_status: orderLine.production_status !== undefined ? orderLine.production_status : null,
          actual_delivery_qty_kg: orderLine.actual_delivery_qty_kg !== undefined && orderLine.actual_delivery_qty_kg !== null ? parseFloat(orderLine.actual_delivery_qty_kg) : null,
          logistics_delivery_date: formatDateForServer(orderLine.logistics_delivery_date),
          tracking_no: orderLine.tracking_no !== undefined ? orderLine.tracking_no : null,
        };

        console.log('=== SAVING ORDER LINE ===');
        console.log('Token:', token.substring(0, 30) + '...');
        console.log('URL:', `${config.fastapiUrl}/update_order_line`);
        console.log('Data to send:', updateData);

        const response = await axios.post(`${config.fastapiUrl}/update_order_line`, updateData, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        console.log('=== SAVE SUCCESS ===');
        console.log('Response:', response.data);
        return true;
      } catch (error) {
        console.error('=== SAVE ERROR ===');
        console.error(error);
        console.error('Response:', error.response ? error.response.data : 'No response');
        this.lockMessage = '保存失败，请重试。';
        setTimeout(() => {
          this.lockMessage = null;
        }, 3000);
        return false;
      }
    },
    async saveOrderLine(lineId) {
      if (this.pendingToggleLines[lineId] !== undefined) {
        const newValue = this.pendingToggleLines[lineId];
        const saved = await this.saveToggleToServer(lineId, newValue);
        if (saved) {
          console.log('=== TOGGLE SAVED, SHOWING CHECKMARK ===');
          this.successLineIds.push(lineId);
          delete this.pendingToggleLines[lineId];
          this.refreshGrid();
          await this.releaseLock(lineId);
          
          const self = this;
          setTimeout(() => {
            console.log('=== REMOVING CHECKMARK ===');
            const index = self.successLineIds.indexOf(lineId);
            if (index > -1) {
              self.successLineIds.splice(index, 1);
            }
            self.refreshGrid();
          }, 2000);
        }
        return;
      }
      
      const saved = await this.saveOrderLineToServer(lineId);
      if (saved) {
        console.log('=== SAVED, SHOWING CHECKMARK ===');
        this.successLineIds.push(lineId);
        
        this.refreshGrid();
        
        await this.releaseLock(lineId);
        
        const self = this;
        setTimeout(() => {
          console.log('=== REMOVING CHECKMARK ===');
          const index = self.successLineIds.indexOf(lineId);
          if (index > -1) {
            self.successLineIds.splice(index, 1);
          }
          self.refreshGrid();
        }, 2000);
      }
    },
    async saveToggleToServer(lineId, newValue) {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) return false;

      const orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return false;

      try {
        const response = await axios.post(`${config.fastapiUrl}/update_order_line`, {
          order_id: orderLine.order_id,
          line_id: lineId,
          if_finished: newValue,
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data) {
          orderLine.if_product_finished = newValue;
        }
        return true;
      } catch (error) {
        console.error('Error saving toggle:', error);
        this.lockMessage = '保存失败，请重试。';
        setTimeout(() => { this.lockMessage = null; }, 3000);
        return false;
      }
    },
    async startToggleFinished(lineId) {
      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) return;

      const orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return;

      const lock = this.locks[lineId];
      const isLocked = lock && lock.user_id !== this.currentUserId;
      if (isLocked) {
        this.lockMessage = `正在被编辑，请稍后`;
        setTimeout(() => { this.lockMessage = null; }, 3000);
        return;
      }

      try {
        const response = await axios.post(`${config.fastapiUrl}/order-line-lock/acquire`, {
          line_id: lineId,
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data.success) {
          const currentValue = orderLine.if_product_finished === true || orderLine.if_product_finished === 'true';
          this.pendingToggleLines[lineId] = !currentValue;
          await this.loadLocks();
        }
      } catch (error) {
        console.error('Error acquiring lock:', error);
        this.lockMessage = '获取锁失败，请重试。';
        setTimeout(() => { this.lockMessage = null; }, 3000);
      }
    },
    async cancelToggleFinished(lineId) {
      delete this.pendingToggleLines[lineId];
      await this.releaseLock(lineId);
    },
    refreshGrid() {
      if (this.gridApi) {
        this.gridApi.setGridOption('rowData', [...this.orders]);
      }
    },
    async cancelOrderLineEdit(lineId) {
      if (this.pendingToggleLines[lineId] !== undefined) {
        await this.cancelToggleFinished(lineId);
        return;
      }
      await this.releaseLock(lineId);
    },
    requestToggleFinished(lineId) {
      const orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return;

      const lock = this.locks[lineId];
      const isLocked = lock && lock.user_id !== this.currentUserId;
      if (isLocked) {
        this.lockMessage = `正在被编辑，请稍后`;
        setTimeout(() => { this.lockMessage = null; }, 3000);
        return;
      }

      const currentValue = orderLine.if_product_finished === true || orderLine.if_product_finished === 'true';
      this.confirmDialogLineId = lineId;
      this.confirmDialogNewValue = !currentValue;
      this.orderName = orderLine.order_name || '';
      
      if (orderLine.product_id && Array.isArray(orderLine.product_id)) {
        this.productName = orderLine.product_id[1] || '未知产品';
      } else {
        this.productName = '未知产品';
      }
      
      if (orderLine.partner_id && Array.isArray(orderLine.partner_id)) {
        this.customerName = orderLine.partner_id[1] || '未知客户';
      } else {
        this.customerName = '未知客户';
      }
      
      this.showConfirmDialog = true;
    },
    cancelConfirmDialog() {
      this.showConfirmDialog = false;
      this.confirmDialogLineId = null;
      this.confirmDialogNewValue = null;
      this.orderName = null;
      this.productName = null;
      this.customerName = null;
    },
    async confirmToggleFinished() {
      const lineId = this.confirmDialogLineId;
      const newValue = this.confirmDialogNewValue;
      
      this.showConfirmDialog = false;

      const orderLine = this.orders.find(o => o.id === lineId);
      if (!orderLine) return;

      const token = localStorage.getItem("odoo_user_erp_token");
      if (!token) return;

      try {
        const response = await axios.post(`${config.fastapiUrl}/update_order_line`, {
          order_id: orderLine.order_id,
          line_id: lineId,
          if_finished: newValue,
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data) {
          orderLine.if_product_finished = newValue;
          this.successLineIds.push(lineId);
          this.refreshGrid();
          
          setTimeout(() => {
            const index = this.successLineIds.indexOf(lineId);
            if (index > -1) {
              this.successLineIds.splice(index, 1);
            }
            this.refreshGrid();
          }, 2000);
        }
      } catch (error) {
        console.error('Error saving toggle:', error);
        this.lockMessage = '保存失败，请重试。';
        setTimeout(() => { this.lockMessage = null; }, 3000);
      }

      this.confirmDialogLineId = null;
      this.confirmDialogNewValue = null;
      this.orderName = null;
      this.productName = null;
      this.customerName = null;
    },
    handleLogout() {
      if (this.currentEditingId) {
        this.releaseLock(this.currentEditingId);
      }
      localStorage.removeItem("odoo_user_erp_token");
      localStorage.removeItem("odoo_erp_uid");
      localStorage.removeItem("odoo_erp_user_name");
      this.$router.push("/");
    },
  },
};
</script>

<style>
.ag-theme-alpine {
  --ag-header-background-color: #e5e7eb;
  --ag-odd-row-background-color: #ffffff;
  --ag-row-hover-color: #f3f4f6;
  --ag-borders: solid 1px #d1d5db;
  --ag-border-color: #d1d5db;
  --ag-cell-horizontal-border: solid 1px #e5e7eb;
  --ag-header-column-border: solid 1px #d1d5db;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  height: 660px;
  width: 100%;
}

.ag-theme-alpine .ag-header {
  border-bottom: 2px solid #d1d5db;
}

.ag-theme-alpine .ag-row {
  border-bottom: 1px solid #e5e7eb;
}

.action-btn {
  cursor: pointer !important;
  pointer-events: auto !important;
  z-index: 1000 !important;
  position: relative !important;
  transition: all 0.2s ease;
  outline: none !important;
  border: none !important;
}

.action-btn:focus,
.action-btn:active {
  outline: none !important;
  box-shadow: none !important;
  border: none !important;
}

.action-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.action-btn:active {
  transform: translateY(0);
}

.ag-theme-alpine .ag-cell [col-id="actions"] {
  overflow: visible !important;
  z-index: 1000 !important;
}

.ag-theme-alpine .ag-cell-focus {
  outline: none !important;
  border: none !important;
  box-shadow: none !important;
}

.ag-theme-alpine .ag-cell:focus,
.ag-theme-alpine .ag-cell:focus-within {
  outline: none !important;
  border: none !important;
  box-shadow: none !important;
}

.ag-theme-alpine .ag-cell-editor {
  outline: none !important;
  border: none !important;
  box-shadow: none !important;
}
</style>
