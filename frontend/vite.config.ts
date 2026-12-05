import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

/** 后端默认地址；改后端端口时同步改这里，或设 VITE_PROXY_TARGET 覆盖。 */
const BACKEND_ORIGIN = process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:8787'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  /**
   * 开发期把 `/api` 反代到后端。
   *
   * 走反代而不是直连，可以让前端的 `/api` 请求保持同源：
   * 不需要在 URL 里写后端地址，Cookie 也能正常收发。
   */
  server: {
    proxy: {
      '/api': {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
    },
  },
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
      generateScopedName: '[name]**[local]**_[hash:base64:8]',
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
})
