import { application } from '../src/server/http.ts'

export default async function setup() {
  const server=application({db:':memory:'})
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject)
    server.listen(Number(process.env.SHAADI_TEST_PORT??4187),'127.0.0.1',resolve)
  })
  return async()=>{ await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve())) }
}
