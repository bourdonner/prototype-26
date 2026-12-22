import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the build works from any path, including GitHub Pages
export default defineConfig({ base: './', plugins: [react()] })
