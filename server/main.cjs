const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {promisify}=require('node:util')
const {randomBytes,scrypt,timingSafeEqual,createHash}=require('node:crypto')
const derive=promisify(scrypt)
const {database}=require('./db.cjs')
const token=()=>randomBytes(32).toString('hex')
function makeServer(file,lan=null){
 const db=database(file),sessions=new Map(),attempts=new Map()
 if(db.integrity()!=='ok')throw Error('数据库检查失败')
 const html=fs.readFileSync(path.join(__dirname,'portal.html'))
 const handler=async(req,res)=>{
  const room=!!req.socket.encrypted
  const peer=req.socket.remoteAddress
  const host=room?lan.host:'127.0.0.1:'+server.address().port
  const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; img-src data:; media-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'")
  if(req.headers.host!==host||room&&!lan.allowed(peer))return send({},403)
  if(req.method==='GET'&&['/','/student','/teacher','/admin'].includes(req.url)){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)
  }
  if(req.method==='GET'&&req.url==='/status')return send({initialized:db.initialized(),local:!room})
  const native=room&&!req.headers.origin&&req.headers['x-astra-client']==='miniprogram'
  if(req.method!=='POST'||(!native&&req.headers.origin!==(room?'https://':'http://')+host)||req.headers['content-type']!=='application/json')return send({},403)
  let actor,operation
  try{
   let raw='';req.setEncoding('utf8')
   for await(const part of req){raw+=part;if(raw.length>1500000)return send({},413)}
   const a=JSON.parse(raw)
   if(!a||typeof a!=='object')return send({},400)
   const sid=req.headers.authorization,session=sessions.get(sid)
   const now=Date.now()
   for(const [k,v] of sessions)if(v.until<=now)sessions.delete(k)
   if(['/login','/register','/reapply'].includes(req.url)){
    const uid=typeof a.uid==='string'?a.uid.trim().toLowerCase():''
    if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(uid)||typeof a.password!=='string'||a.password.trim().length<10||a.password.length>128||!['student','teacher','admin'].includes(a.role))return send({error:'请检查账号、身份和密码格式'},400)
    const recent=(attempts.get(peer)||[]).filter(t=>t>now-60000)
    if(recent.length>=20)return send({error:'请求过于频繁，请稍后重试'},429)
    recent.push(now);attempts.set(peer,recent)
    if(req.url==='/register'){
     const name=typeof a.name==='string'?a.name.trim():''
     if(!name||name.length>24||/[\x00-\x1f]/.test(name))return send({error:'请填写 1–24 个字符的姓名'},400)
     const salt=token(),key=await derive(a.password,salt,64)
     const state=db.register(uid,name,a.role,salt,key.toString('hex'),!room)
     return send({state})
    }
    const record=db.account(uid),key=await derive(a.password,record?.salt||token(),64)
    if(!record||!timingSafeEqual(key,Buffer.from(record.digest,'hex'))){
     db.log('anonymous','login','','failed');return send({error:'账号或密码错误'},401)
    }
    const application=db.status(uid)
    if(application.role!==a.role)return send({error:'该账号不属于当前入口，请选择正确身份'},403)
    if(req.url==='/reapply'){
     if(typeof a.name!=='string'||!a.name.trim()||a.name.trim().length>24)return send({error:'请填写姓名'},400)
     db.reapply(uid,a.name.trim());return send({state:'pending'})
    }
    if(application.state==='rejected')return send({error:'申请未通过 · '+db.reason(uid),rejected:true},403)
    if(application.state!=='active')return send({error:application.state==='pending'?'注册申请正在等待管理员审核':'申请未通过，请联系管理员'},403)
    const view=db.request(uid,{op:'read'})
    if(view.role!==a.role)return send({error:'角色不匹配'},403)
    const id=token();sessions.set(id,{uid,room,until:Date.now()+1800000})
    db.log(uid,'login','','ok');return send({id})
   }
   if(!session||session.room!==room||!sessions.has(sid))return send({error:'请重新登录'},401)
   actor=session.uid
   if(req.url==='/revision')return send({rev:db.revision()})
   session.until=now+1800000
   if(req.url==='/change'){
    if(typeof a.old!=='string'||a.old.length>128||typeof a.password!=='string'||a.password.trim().length<10||a.password.length>128||a.password===a.old)return send({error:'新密码须为 10 至 128 位，不能与原密码相同'},400)
    if(session.failures>=5){sessions.delete(sid);return send({},401)}
    session.failures=(session.failures||0)+1
    const r=db.account(actor)
    if(!timingSafeEqual(await derive(a.old,r.salt,64),Buffer.from(r.digest,'hex')))return send({error:'原密码不正确'},400)
    const salt=token(),digest=await derive(a.password,salt,64)
    if(!sessions.has(sid))return send({},401)
    db.change(actor,r.digest,salt,digest.toString('hex'))
    for(const [k,v] of sessions)if(v.uid===actor)sessions.delete(k)
    return send({ok:true})
   }
   if(req.url==='/logout'){sessions.delete(sid);db.log(actor,'logout','','ok');return send({ok:true})}
   if(req.url!=='/api'||typeof a.op!=='string'||!/^[a-zA-Z]{1,20}$/.test(a.op))return send({},400)
   operation=a.op
   if(room&&a.file)return send({error:'仅支持文字资料'},400)
   const result=db.request(actor,a,req.headers['idempotency-key']||'',createHash('sha256').update(raw).digest('hex'),a.rev)
   if(['suspend','policy'].includes(operation)){
    for(const [k,v] of sessions)if(v.uid===result.members[a.id]?.id)sessions.delete(k)
   }

   send(result)
  }catch(e){
   if(actor&&operation)db.log(actor,operation,'','denied')
   send({error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'请求未完成，请检查参数或刷新'},400)
  }
 }
 const server=http.createServer(handler)
 server.initialized=db.initialized
 if(lan){
  const secure=require('node:https').createServer(lan.options,handler)
  server.secure=secure
  server.once('listening',()=>secure.listen(lan.port,lan.address))
  secure.on('error',()=>console.error('HTTPS listener unavailable'))
  server.on('close',()=>{secure.close();secure.closeAllConnections()})
 }
 const ticker=setInterval(()=>{try{db.settle()}catch{console.error('Exam settlement failed')}},1000)
 ticker.unref()
 server.on('close',()=>{clearInterval(ticker);db.close()})
 return server
}
if(require.main===module){
 const dir=path.join(process.env.LOCALAPPDATA||os.homedir(),'AstraLab33')
 fs.mkdirSync(dir,{recursive:true})
 require('./archive.cjs').archive(path.join(dir,'class.db'))
 const lan=process.argv.includes('--lan')?require('./lan.cjs').config():null
 const server=makeServer(path.join(dir,'class.db'),lan)
 if(lan)server.secure.once('listening',()=>console.log('LAN   https://'+lan.host))
 server.on('error',()=>{console.error('Local port unavailable. Check existing AstraLab window.');process.exitCode=1})
 server.listen(38134,'127.0.0.1',()=>{console.log('AstraLab   http://127.0.0.1:38134   Ctrl+C to stop')
  if(process.argv.includes('--browser'))require('node:child_process').execFile('explorer.exe',['http://127.0.0.1:38134/'+(server.initialized()?'student':'admin#register')])
 })
}
module.exports={makeServer}
