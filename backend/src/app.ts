import { existsSync } from 'node:fs'
import path from 'node:path'

import cors from 'cors'
import express from 'express'

import { env } from './config/env.js'
import { healthRouter } from './routes/health.js'
import { roundtablesRouter } from './routes/roundtables.js'
import { chatRouter } from './routes/chat.js'
import { authRouter } from './routes/auth.js'
import { recommendationsRouter } from './routes/recommendations.js'
import { topicsRouter } from './routes/topics.js'
import { errorHandler } from './utils/errors.js'

export const app = express()

app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use('/api', healthRouter)
app.use('/api', roundtablesRouter)
app.use('/api', chatRouter)
app.use('/api', authRouter)
app.use('/api', recommendationsRouter)
app.use('/api', topicsRouter)

/**
 * 同一个容器里顺带托管前端构建产物（`npm run build` 后拷到 `backend/public`）。
 *
 * 这么做是为了让页面和接口同源：静态托管的默认域名不支持 SPA 深链接回退，
 * `/topic/xxx` 直接刷新会 404；放在这里既解决刷新，也让 Cookie 与 CORS 都不用再配。
 * 本地开发时 `public/` 不存在就走 vite 代理，这段自动跳过。
 */
const publicDir = path.resolve(process.cwd(), 'public')
if (existsSync(publicDir)) {
  app.use(express.static(publicDir, { index: false }))
  // 只回退非 /api 的 GET：接口路径拼错时仍然要拿到 JSON 错误，不能回一个 HTML
  app.get(/^\/(?!api\/).*/, (_request, response) => {
    response.sendFile(path.join(publicDir, 'index.html'))
  })
}

app.use(errorHandler)
