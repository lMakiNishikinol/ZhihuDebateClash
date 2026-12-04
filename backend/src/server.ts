import { app } from './app.js'
import { env } from './config/env.js'
import { flushAnalysisJobs, initializeAnalysisJobs, startAnalysisJobSweeper } from './services/analysisJobService.js'

async function startServer() {
  const recovery = await initializeAnalysisJobs()
  return app.listen(env.PORT, () => {
    console.log(`Roundtable backend listening on http://localhost:${env.PORT}`)
    console.log(`Mock mode: ${env.MOCK_MODE ? 'on' : 'off'}`)
    console.log(`Recovered jobs: ${recovery.interrupted}; retained jobs: ${recovery.retained}`)
  })
}

const server = await startServer()
const jobSweeper = startAnalysisJobSweeper()

function shutdown() {
  clearInterval(jobSweeper)
  server.close(() => {
    void flushAnalysisJobs().finally(() => process.exit(0))
  })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
