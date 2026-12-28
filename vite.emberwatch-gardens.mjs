import { fileURLToPath } from 'node:url'

const path = relative => fileURLToPath(new URL(relative, import.meta.url))
export default {
  root:path('./dev/emberwatch/gardens-preview'),
  envDir:false,
  publicDir:false,
  base:'./',
  build:{
    outDir:path('./dist-emberwatch-gardens'),
    emptyOutDir:true,
    sourcemap:false,
    modulePreload:false,
  },
}
