import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'icons', test: /\/lucide-react\// },
            { name: 'room-geometry', test: /\/(clipper-lib|polylabel|tinyqueue)\// },
            { name: 'three-core', test: /\/three\/build\/three\.core\.js$/ },
            { name: 'three-renderer', test: /\/three\/build\/three\.module\.js$/ },
            { name: 'three-lines', test: /\/three-stdlib\/lines\// },
            { name: 'react-three', test: /\/@react-three\/(fiber|drei)\/|\/three-stdlib\/|\/three\/examples\/jsm\// },
          ],
        },
      },
    },
  },
})
