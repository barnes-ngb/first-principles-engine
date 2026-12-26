import react from '@vitejs/plugin-react-swc'
import { fileURLToPath } from 'node:url'

const path = relative => fileURLToPath(new URL(relative, import.meta.url))
export default ({command,mode}) => {
  const config = {
    apiKey: process.env.VITE_FIREBASE_API_KEY,
    appId: process.env.VITE_FIREBASE_APP_ID,
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  }
  if (command !== 'build' || mode !== 'production' ||
      config.projectId !== 'barneshome-3dfbb' || !config.apiKey || !config.appId)
    throw Error('Requires the family project web configuration and a production build')
  return {
    root:path('./dev/emberwatch/tablet'),
    envDir:false,
    envPrefix:'EMBERWATCH_PUBLIC_',
    publicDir:false,
    plugins:[react()],
    define:{__TABLET_CONFIG__:JSON.stringify(config)},
    build:{outDir:path('./dist-emberwatch-trial'),emptyOutDir:true,sourcemap:false},
  }
}
