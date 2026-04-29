import { createRouter, createWebHistory } from 'vue-router'

// Import your pages
import LoginPage from '@/pages/loginPage.vue'
import OdooSysPage from '@/pages/odooSysPage.vue'
import OdooErpPage from '@/pages/odooErpPage.vue'
import OdooDocPage from '@/pages/odooDocPage.vue'

const routes = [
  { path: '/', name: 'Login', component: LoginPage },
  { path: '/sys', name: 'Sys', component: OdooSysPage },
  { path: '/erp', name: 'Erp', component: OdooErpPage },
  { path: '/doc', name: 'Doc', component: OdooDocPage },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router


// import { createRouter, createWebHistory } from 'vue-router'

// // Import your page
// import LoginPage from '@/pages/loginPage.vue'

// // Define routes
// const routes = [
//   {
//     path: '/',
//     name: 'Login',
//     component: LoginPage
//   },
//   // later you can add more routes like:
//   // { path: '/pdsample', component: () => import('@/pages/pdsample.vue') },
//   // { path: '/pdkanban', component: () => import('@/pages/pdkanban.vue') },
// ]

// // Create router instance
// const router = createRouter({
//   history: createWebHistory(),
//   routes,
// })

// export default router
