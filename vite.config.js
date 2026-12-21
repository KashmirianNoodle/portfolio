import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'

// Commit + build time, shown live on the site ("deployed 3h ago · abc1234").
const sha = (() => {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'dev'
  }
})()

// Serves the Vercel functions in /api during `vite` dev, so the AI terminal works locally.
function localApi(env) {
  return {
    name: 'local-api',
    configureServer(server) {
      for (const [k, v] of Object.entries(env)) if (!k.startsWith('VITE_') && !(k in process.env)) process.env[k] = v
      server.middlewares.use('/api/chat', async (req, res) => {
        const { default: handler } = await server.ssrLoadModule('/api/chat.js')
        handler(req, res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    define: {
      __BUILD_SHA__: JSON.stringify(sha),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    plugins: [
      react({
        babel: {
          plugins: [['babel-plugin-react-compiler']],
        },
      }),
      localApi(env),
    ],
  }
})
