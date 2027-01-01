import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The sample data lives in ../backend/data, so allow reading one level up.
// pay.html is the page a customer opens from a payment link. It loads none of the app.
export default defineConfig({
  plugins: [react()],
  build: { rolldownOptions: { input: ['index.html', 'pay.html'] } },
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://localhost:8000' } },
})
