const test=require('node:test'),assert=require('node:assert/strict')
const {seed,act}=require('../miniprogram/core')
function init(){
 const s=seed()
 s.members=['teacher','student','student','admin'].map((role,i)=>({id:String(i),name:'成员'+i,role,active:true}))
 return (u,op,p={},time=Date.now())=>act(s,String(u),{op,id:0,...p},time)
}
const text='第一轮结果分析，记录最大值的位置。'
test('分班后只能向指定班级发布并提交',()=>{
 const a=init();a(0,'assign',{id:1,group:'一班'})
 a(0,'publish',{title:'分班任务',guide:0,course:0,days:2,cap:4,desc:text,group:'一班'})
 assert(a(2,'read').tasks[10].restricted);assert.throws(()=>a(2,'submit',{id:10,text}))
 assert.equal(a(1,'submit',{id:10,text}).reports.length,1)
})
test('附件隔离、退回、返修与原稿留存',()=>{
 const a=init(),file={name:'log.txt',data:'data:text/plain;base64,QUJD'}
 a(1,'submit',{text,file})
 assert.equal(a(2,'read').reports.length,0)
 a(0,'returnReport',{note:'补充首轮结果'})
 assert.throws(()=>a(0,'grade',{note:'评分',score:99}))
 assert.throws(()=>a(2,'resubmit',{text}))
 const r=a(1,'resubmit',{text:text+'修改'}).reports[0]
 assert.equal(r.history[0].file.data,file.data);assert.equal(r.history[0].text,text)
 assert.equal(a(0,'grade',{note:'通过',score:90}).reports[0].score,90)
})
test('伪装图像和超时返修被拒绝',()=>{
 const a=init();assert.throws(()=>a(1,'submit',{text,file:{name:'img.png',data:'data:image/png;base64,QUJD'}}))
 a(1,'submit',{text});a(0,'returnReport',{note:'修改'})
 assert.throws(()=>a(1,'resubmit',{text},Date.now()+49*3600000))
})
test('草稿冲突拒绝、到时按之前答案判分、禁止重交',()=>{
 const a=init();const p=a(0,'paper',{title:'测试',count:20,k:0,minutes:1}).papers[0]
 a(1,'start',{},1000)
 const values={0:'0'}
 a(1,'saveDraft',{values,seq:0},1100)
 assert.throws(()=>a(1,'saveDraft',{values,seq:0},1200))
 assert.equal(a(0,'read').exams[0].draft,undefined)
 const r=a(1,'finish',{values:{0:'1'}},62000)
 assert.equal(r.exams[0].score,5);assert.equal(r.attempts.length,p.ids.length)
 assert.throws(()=>a(1,'finish',{values},63000))
})
test('拒绝原因、重新申请、改密及旧会话撤销',async()=>{
 const server=require('../server/main.cjs').makeServer(':memory:')
 const secret=require('node:crypto').randomUUID
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const origin='http://127.0.0.1:'+server.address().port
 async function post(path,body,session=''){
  const r=await fetch(origin+'/'+path,{method:'POST',headers:{'content-type':'application/json',origin,authorization:session,'idempotency-key':secret()},body:JSON.stringify(body)})
  return {status:r.status,...await r.json()}
 }
 try{
  const u={role:'admin',uid:'admin',name:'管理员',password:secret()},t={role:'teacher',uid:'teacher',name:'教师',password:secret()}
  await post('register',u);await post('register',t)
  const admin=(await post('login',u)).id
  const {epoch}=await post('api',{op:'read'},admin)
  const cmd={op:'reviewAccount',account:t.uid,epoch,reason:'姓名不符',accept:false}
  await post('api',cmd,admin)
  assert.match((await post('login',t)).error,/姓名不符/)
  assert.equal((await post('reapply',{...t,name:'新姓名'})).state,'pending')
  await post('api',{...cmd,accept:true},admin)
  const id=(await post('login',t)).id,password=secret()
  assert.equal((await post('change',{old:t.password,password},id)).status,200)
  assert.equal((await post('api',{op:'read'},id)).status,401)
  assert.equal((await post('login',t)).status,401)
  assert.equal((await post('login',{...t,password})).status,200)
 }finally{server.close();server.closeAllConnections()}
})