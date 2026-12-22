import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the build works from any path, including GitHub Pages
export default defineConfig({ base: './', // A phone has no hover, so every hover style, ours or from the library, skips the phone screen.
  css: { postcss: { plugins: [{ postcssPlugin: 'no-hover-on-the-phone', Rule(rule) { if (/:hover(?!:not\(:where\(\.phone)/.test(rule.selector)) rule.selector = rule.selector.replace(/:hover(?!:not\(:where\(\.phone)/g, ':hover:not(:where(.phone *))') } }] } },
  plugins: [react()] })
