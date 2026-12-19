import { application } from './http.ts'
const host=process.env.HOST??'127.0.0.1'
const port=Number(process.env.PORT??4173)
const password=process.env.ORGANIZER_PASSWORD
const username=process.env.ORGANIZER_USERNAME
const origin=process.env.PUBLIC_ORIGIN
if (origin && (!origin.startsWith('https://') || new URL(origin).origin!==origin || !password || password.length<16))
  throw new Error('PUBLIC_ORIGIN requires an HTTPS origin and an organizer password of at least 16 characters.')
if (!['127.0.0.1','::1','localhost'].includes(host) && !origin)
  throw new Error('Keep HOST on loopback or configure PUBLIC_ORIGIN and organizer authentication.')
const server=application({db:process.env.DB_PATH??'data/shaadi.sqlite',password,username,origin,
  seedDemo:process.env.SEED_DEMO!=='false'})
server.listen(port,host,()=>console.log('Shaadi Seating Solver listening on '+host+':'+(server.address() as {port:number}).port))
for (const signal of ['SIGINT','SIGTERM'] as const) process.once(signal,()=>server.close())
