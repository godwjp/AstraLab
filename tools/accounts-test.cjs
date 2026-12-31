const {test}=require('node:test'),assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {makeServer}=require('../server/main.cjs')
const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'astra32-')),'test.db')
let host,server
async function start(){
 server=makeServer(file)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 host='http://127.0.0.1:'+server.address().port
}
function close(){return new Promise(r=>server.close(r))}
async function post(url,a={},id='',key=randomUUID()){
 const r=await fetch(host+url,{method:'POST',headers:{origin:host,'content-type':'application/json',authorization:id,'idempotency-key':key},body:JSON.stringify(a)})
 return {code:r.status,...await r.json()}
}
test('三端账号',async t=>{
 await start()
 try{
 const accounts={},records={}
 const api=(uid,a,key)=>post('/api',a,accounts[uid],key)
 const read=uid=>api(uid,{op:'read'})
 const cmd=async(uid,op,args={})=>{const {epoch,rev}=await read(uid);return api(uid,{op,epoch,rev,...args})}
 const register=(uid,role)=>post('/register',records[uid]={uid,name:uid,role,password:randomUUID()})
 const login=async uid=>{const res=await post('/login',records[uid]);if(res.id)accounts[uid]=res.id;return res.code}
 await t.test('匿名不能读取，账户初始为空',async()=>{
  assert.equal((await read('none')).code,401)
  assert.equal((await register('stu01','student')).state,'active')
  assert.equal(await login('stu01'),200)
  assert.equal((await register('faculty','teacher')).state,'pending')
  assert.equal(await login('faculty'),403)
 })
 await t.test('重复注册、错角色、错密码均拒绝',async()=>{
  assert.equal((await post('/register',{...records.stu01,uid:'STU01'})).code,400)
  assert.equal((await post('/login',{...records.stu01,role:'admin'})).code,403)
  assert.equal((await post('/login',{...records.stu01,password:randomUUID()})).code,401)
 })
 await t.test('并发初始管理员只有一位立即生效',async()=>{
  const rows=await Promise.all([register('owner01','admin'),register('owner02','admin')])
  assert.equal(rows.filter(r=>r.state==='active').length,1)
  const first=rows[0].state==='active'?'owner01':'owner02'
  await login(first);accounts.owner=accounts[first];records.owner=records[first]
  const d=await read('owner')
  assert.equal(d.members.length,2);assert.equal(d.pending.length,2)
 })
 await t.test('越权审核与绕过审批被拒',async()=>{
  for(const op of ['reviewAccount','enroll','policy'])assert.equal((await cmd('stu01',op,{account:'faculty',accept:true})).code,400)
  assert.equal((await cmd('owner','reviewAccount',{account:'faculty',accept:true})).code,200)
  assert.equal(await login('faculty'),200)
  const second=(await read('owner')).pending[0].uid
  await cmd('owner','reviewAccount',{account:second,accept:false})
  assert.equal(await login(second),403)
  const row=await register('newadmin','admin')
  assert.equal(row.state,'pending')
  await cmd('owner','reviewAccount',{account:'newadmin',accept:true})
  assert.equal(await login('newadmin'),200)
 })
 await t.test('教师不能停用学生，拒绝后学生仍可读取本人页面',async()=>{
  assert.equal((await cmd('faculty','suspend',{id:0})).code,400)
  assert.equal((await read('stu01')).code,200)
 })
 await t.test('停用撤销会话，重新登录被拒',async()=>{
  await cmd('owner','suspend',{id:0});assert.equal((await read('stu01')).code,401)
  assert.equal(await login('stu01'),400);await cmd('owner','suspend',{id:0})
 })
 await t.test('重启保留账户，注销后失效',async()=>{
  await close();await start();assert.equal((await read('owner')).code,401)
  for(const uid of ['owner','faculty','stu01'])assert.equal(await login(uid),200)
  await post('/logout',{},accounts.stu01);assert.equal((await read('stu01')).code,401)
  const {archive,check}=require('../server/archive.cjs');check(archive(file))
 })
 }finally{await close()}
})
