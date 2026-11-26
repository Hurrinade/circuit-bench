import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /\/three\/build\/three\.core\.js$/ },
            { name: 'three-renderer', test: /\/three\/build\/three\.module\.js$/ },
            { name: 'react-three', test: /\/@react-three\/fiber\/|\/three\/examples\/jsm\// },
          ],
        },
      },
    },
  },
})
