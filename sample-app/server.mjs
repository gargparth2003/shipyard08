import { createServer } from 'node:http'

const version = process.env.APP_VERSION ?? 'v1'
const ready = process.env.FIXTURE !== 'unhealthy'

const server = createServer((request, response) => {
  const path = request.url
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end()
    return
  }
  const routes = {
    '/': { status: 200, payload: { application: 'sample-api', version } },
    '/livez': { status: 200, payload: { status: 'alive', version } },
    '/readyz': { status: ready ? 200 : 503, payload: { status: ready ? 'ready' : 'unready', version } },
  }
  const result = Object.hasOwn(routes, path) ? routes[path] : { status: 404, payload: { error: 'Not found' } }
  response.writeHead(result.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  response.end(JSON.stringify(result.payload) + '\n')
})
server.listen(Number(process.env.PORT ?? '8080'), '0.0.0.0')
process.on('SIGTERM', () => server.close())
