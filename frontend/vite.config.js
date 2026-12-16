import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const RENDER_API_URL = 'https://revakalp-2461.onrender.com'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = (env.VITE_API_URL || RENDER_API_URL)
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '')

  return {
    plugins: [react(), tailwindcss()],
    assetsInclude: ['**/*.glb'],
    server: {
      // Proxy /api calls during Vite dev (defaults to Render, or local backend if VITE_API_URL is set)
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          cookieDomainRewrite: '',
        },
      },
    },
  }
})
