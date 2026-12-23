import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Les bibliothèques sont séparées du code du site : elles se téléchargent en parallèle et restent en cache entre deux mises à jour.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react'
          if (id.includes('@supabase')) return 'vendor-supabase'
        },
      },
    },
  },
})
