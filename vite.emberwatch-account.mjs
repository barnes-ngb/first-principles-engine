import local from './vite.emberwatch.mjs'
import { fileURLToPath } from 'node:url'

const fixture = name => fileURLToPath(new URL('./dev/emberwatch/' + name, import.meta.url))
export default {
  ...local,
  cacheDir: 'node_modules/.vite-emberwatch-account',
  optimizeDeps: { entries: ['emberwatch-account.html'] },
  define: { ...local.define, 'import.meta.env.VITE_EMBERWATCH_ACCOUNT': 'true' },
  resolve: {
    alias: [
      ...local.resolve.alias.slice(0, 2),
      { find: /(?:.*core\/auth\/useAuth|.*profile\/useProfile|\.\/useChildren)$/, replacement: fixture('identity.jsx') },
      { find: /^\.\/BuildStudio(?:AutoCredit|SettingsSection)$/, replacement: fixture('silent.jsx') },
      { find: /.*core\/firebase\/firestore$/, replacement: fixture('emulator.js') },
      { find: /^(?:firebase\/functions|.*core\/firebase\/.*)$/, replacement: fixture('blocked.js') },
    ],
  },
}
