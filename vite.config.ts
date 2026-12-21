import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'dev-session',
      configureServer(server) {
        const env = loadEnv(server.config.mode, process.cwd(), 'VITE_')
        if (env.VITE_CONVEX_URL) process.env.VITE_CONVEX_URL = env.VITE_CONVEX_URL
        server.middlewares.use('/api/session', async (req, res) => {
          const { default: session } = await server.ssrLoadModule('/api/session.js')
          let body = ''
          for await (const piece of req) {
            body += piece
            if (body.length > 8192) {
              res.statusCode = 413
              res.end()
              return
            }
          }
          await session(Object.assign(req, { body }), res)
        })
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@convex': fileURLToPath(new URL('./convex', import.meta.url)),
    },
  },
})
