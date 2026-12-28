import react from '@vitejs/plugin-react-swc'
import { fileURLToPath } from 'node:url'

// A dedicated local server. No application entry or service bootstrap.
export default {
  plugins: [react()],
  envDir: false,
  optimizeDeps: { entries: ['emberwatch-local.html'] },
  define: {
    'import.meta.env.VITE_EMBERWATCH_FIXTURE': 'true',
    'import.meta.env.VITE_BLOCK_MUNCHER_ASK': '"true"',
  },
  resolve: {
    alias: [
      { find: /^\.\/BuildStudioEditor$/, replacement: fileURLToPath(new URL('./dev/emberwatch/editor.jsx', import.meta.url)) },
      { find: /^\.\.\/\.\.\/components\/VoiceInput$/, replacement: fileURLToPath(new URL('./dev/emberwatch/silent.jsx', import.meta.url)) },
      { find: /^(?:firebase\/.*|.*core\/firebase\/.*)$/, replacement: fileURLToPath(new URL('./dev/emberwatch/blocked.js', import.meta.url)) },
    ],
  },
}
