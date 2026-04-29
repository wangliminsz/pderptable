<template>
  <div class="min-h-screen flex flex-col items-center justify-center bg-gray-100">
    <!-- Tabs -->
    <div class="flex space-x-4 mb-8">
      <button
        v-for="(tab, index) in tabs"
        :key="tab"
        @click="onTabChange(index)"
        :class="[
          'px-4 py-2 rounded',
          activeTab === index ? 'bg-indigo-600 text-white' : 'bg-gray-200',
        ]"
      >
        {{ tab }}
      </button>
    </div>

    <!-- Login Card -->
    <div class="w-full max-w-sm bg-white p-6 rounded shadow">
      <h2 class="text-xl font-bold mb-4 text-center">{{ which_db }} Login</h2>

      <form @submit.prevent="handleLogin" class="space-y-4">
        <!-- Username -->
        <div>
          <label class="block mb-1">请输入邮箱</label>
          <input
            v-model="username"
            type="text"
            class="w-full border px-3 py-2 rounded focus:ring focus:ring-indigo-200"
            required
          />
        </div>

        <!-- Password with Eye Toggle -->
        <div>
          <label class="block mb-1">请输入密码</label>
          <div class="relative">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              class="w-full border px-3 py-2 rounded pr-10 focus:ring focus:ring-indigo-200"
              required
            />
            <button
              type="button"
              @click="togglePassword"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500"
            >
              <EyeIcon v-if="!showPassword" class="h-5 w-5" />
              <EyeSlashIcon v-else class="h-5 w-5" />
            </button>
          </div>
        </div>

        <!-- Submit Button with Spinner -->
        <button
          type="submit"
          :disabled="loading"
          class="w-full py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <svg
            v-if="loading"
            class="animate-spin h-5 w-5 text-white"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            ></path>
          </svg>
          <span>登 录</span>
        </button>
      </form>

      <!-- Back Button -->
      <button
        @click="backToIndexPage"
        class="mt-4 w-full py-2 bg-gray-300 rounded hover:bg-gray-400"
      >
        返 回
      </button>

      <p v-if="error" class="mt-3 text-red-500 text-sm">{{ error }}</p>
    </div>
  </div>
</template>

<script>
import axios from "axios";
import { config } from "@/config";
import { EyeIcon, EyeSlashIcon } from "@heroicons/vue/24/outline";

export default {
  components: {
    EyeIcon,
    EyeSlashIcon,
  },
  // tabs: ["erp","sys","doc"],
  data() {
    return {
      username: "",
      password: "",
      activeTab: 0,
      tabs: ["erp","sys"],
      which_db: "erp",
      error: null,
      showPassword: false,
      loading: false,
    };
  },
  methods: {
    onTabChange(index) {
      this.activeTab = index;
      this.which_db = this.tabs[index];
    },
    togglePassword() {
      this.showPassword = !this.showPassword;
    },
    async handleLogin() {
      this.loading = true;
      this.error = null;

      try {
        const url = `${config.fastapiUrl}/odoo_token_user?dbname=${this.which_db}&user=${this.username}&passw=${this.password}`;
        const res = await axios.post(url);

        if (res.status === 200) {
          const data = res.data;
          if (this.which_db === "sys") {
            localStorage.setItem("odoo_user_sys_token", data.access_token);
            localStorage.setItem("odoo_sys_uid", data.uid);
            this.$router.push("/sys");
          } else if (this.which_db === "erp") {
            localStorage.setItem("odoo_user_erp_token", data.access_token);
            localStorage.setItem("odoo_erp_uid", data.uid);
            localStorage.setItem("odoo_erp_user_name", data.user_name || '用户');
            this.$router.push("/erp");
          } else if (this.which_db === "doc") {
            localStorage.setItem("odoo_user_doc_token", data.access_token);
            localStorage.setItem("odoo_doc_uid", data.uid);
            this.$router.push("/doc");
          }
        } else {
          this.error = res.data.detail || "Login failed";
        }
      } catch (err) {
        this.error = "Request failed: " + err.message;
      } finally {
        this.loading = false;
      }
    },
    backToIndexPage() {
      this.$router.push("/");
    },
  },
};
</script>