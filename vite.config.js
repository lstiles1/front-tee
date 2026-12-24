import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
const imageProxy = {
  '/ai-image-proxy': {
    target: 'https://generated.aiartlab.app',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/ai-image-proxy/, ''),
  },
}

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: imageProxy,
  },
  preview: {
    proxy: imageProxy,
  },
})
