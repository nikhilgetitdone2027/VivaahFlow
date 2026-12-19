import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHash, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { openStore } from './store.ts'
import { createService } from './service.ts'
import { object, RequestError, requireValue } from './input.ts'
import { report } from './reports.ts'

async function body(req: IncomingMessage) {
  requireValue(req.headers['content-type']?.split(';')[0]==='application/json','Use application/json.',415)
  const chunks:Buffer[]=[]
  let length=0
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    length+=Buffer.byteLength(chunk)
    if (length>512000) {
      req.resume()
      throw new RequestError('Request exceeds 512 KB.',413)
    }
    chunks.push(Buffer.from(chunk))
  }
  let parsed: unknown
  try { parsed=JSON.parse(Buffer.concat(chunks).toString()) } catch { throw new RequestError('Malformed JSON.') }
  return object(parsed)
}

const mime: Record<string,string>={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',html:'text/html; charset=utf-8'}
const digest=(text:string)=>createHash('sha256').update(text).digest()
export function application(options: {db:string; dist?:string; password?:string; username?:string; origin?:string; seedDemo?:boolean}) {
  const store=openStore(options.db,options.seedDemo)
  const service=createService(store)
  const visitors=new Map<string,{count:number;until:number}>()
  const expected=options.password?digest('Basic '+Buffer.from((options.username??'organizer')+':'+options.password).toString('base64')):null
  function send(res:ServerResponse,status:number,payload:unknown) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(payload))
  }
  const server=createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    const host=req.headers.host??''
    try {
      const url=new URL(req.url??'/','http://localhost')
      const path=url.pathname
      if (!options.origin) requireValue(/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host),'Use a loopback hostname.',403)
      const origin=req.headers.origin
      if (origin && req.method!=='GET' && req.method!=='HEAD')
        requireValue(origin===(options.origin??'http://'+host),'Origin is not allowed.',403)
      if (path==='/api/health'&&req.method==='GET') {
        send(res,200,{data:{status:'ok'}})
        return
      }
      const isPublic=path==='/api/lookup'||path==='/find'||path==='/find/'||path.startsWith('/assets/')
      if (!isPublic && expected && !timingSafeEqual(expected,digest(req.headers.authorization??''))) {
        res.setHeader('WWW-Authenticate','Basic realm="Shaadi Organizer", charset="UTF-8"')
        throw new RequestError('Organizer authentication is required.',401)
      }
      if (path==='/api/lookup'&&req.method==='POST') {
        const peer=req.socket.remoteAddress??'local'
        const forwarded=req.headers['x-forwarded-for']
        const client=typeof forwarded==='string'?forwarded.split(',').at(-1)!.trim():''
        const key=options.origin&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)&&isIP(client)?client:peer
        const now=Date.now()
        for (const [ip,entry] of visitors) if (entry.until<=now) visitors.delete(ip)
        const entry=visitors.get(key)??{count:0,until:now+60000}
        requireValue(entry.count<30&&visitors.size<10000,'Too many lookup requests. Try again in a minute.',429)
        entry.count++
        visitors.set(key,entry)
      }
      if (path.startsWith('/api/')) {
        let parts: string[]
        try { parts=path.slice(5).split('/').map(decodeURIComponent) } catch { throw new RequestError('Invalid route encoding.') }
        if (parts[0]==='report'&&parts.length===2&&req.method==='GET') {
          const csv=report(service.state(),parts[1])
          res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="shaadi-'+parts[1]+'.csv"'}).end(csv)
          return
        }
        const size:Record<string,number>={records: req.method==='POST'?2:3,compare:3,graph:2,explain:2}
        requireValue((size[parts[0]]??1)===parts.length,'Endpoint not found.',404)
        const input=(req.method==='POST'||req.method==='PUT'||req.method==='DELETE')?await body(req):{}
        send(res,200,{data:await service.dispatch(req.method??'GET',parts,input)})
        return
      }
      requireValue(req.method==='GET'||req.method==='HEAD','Endpoint not found.',404)
      requireValue(path==='/'||path==='/find'||path==='/find/'||/^\/assets\/[\w.-]+\.(js|css)$/.test(path),'Page not found.',404)
      const file=path.startsWith('/assets/')?path.slice(1):'index.html'
      const bytes=await readFile(resolve(options.dist??'dist',file)).catch(()=>null)
      requireValue(bytes,'Frontend build unavailable. Run npm run build.',503)
      res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
      res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)!]}).end(req.method==='HEAD'?undefined:bytes)
    } catch (error) {
      const handled=error instanceof RequestError
      if (!handled) console.error('Request failed:',error instanceof Error?error.name:'UnknownError')
      if (!res.headersSent) send(res,handled?error.status:500,{error:{message:handled?error.message:'Unexpected server error.',details:handled?error.details:undefined}})
    }
  })
  server.on('close',store.close)
  return server
}
