const {handle}=require('../cloudfunctions/classroom/service')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
async function run(){
 const room={},pwd=crypto.randomUUID(),pages=[]
 let def;global.Page=d=>def=d
 require('../miniprogram/settings').cloudEnv='local-test'
 global.wx={cloud:{init:()=>{},callFunction:async({name,data})=>{
  assert.equal(name,'classroom');if(data.route==='/health')return {result:{statusCode:200,data:{ready:true}}}
  return {result:await handle(room,JSON.parse(JSON.stringify(data)),'test',true)}
 }},showToast:()=>{},pageScrollTo:()=>{},getStorageSync:()=>'',setStorageSync:()=>{}}
 require('../miniprogram/pages/home/index')
 const register=async(uid,owner)=>handle(room,{route:'/register',data:{role:'admin',uid,name:'Test',password:pwd}},owner?'test':'other',owner)
 assert.equal((await register('admin02',false)).data.state,'pending')
 assert.equal((await register('admin01',true)).data.state,'active')
 async function page(role,uid){
 const p={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);cb?.()}}
 p.onLoad();p.data.entry=role;p.seq=0;pages.push(p)
 if(role!=='admin'){p.data.registering=true;p.form={uid,name:'Test',password:pwd,confirm:pwd};await p.authenticate();assert(!p.data.registering)}
 p.form={uid,password:pwd};await p.authenticate();return p
 }
 async function home(p){for(let i=0;i<80&&!p.data.tabs?.length;i++)await new Promise(r=>setTimeout(r,25));assert(p.data.logged&&p.data.tabs?.length);console.log('PASS',p.data.entry,'home')}
 const admin=await page('admin','admin01');await home(admin)
 assert.equal((await handle(room,{route:'/api',data:{op:'read'},sid:admin.sid},'other',false)).statusCode,401)
 assert(!JSON.stringify(await admin.request('/api',{op:'read'})).includes('digest'))
 const teacher=await page('teacher','teacher01');assert(!teacher.data.logged&&teacher.data.authMsg.includes('等待'));console.log('PASS teacher pending')
 const act=async(p,a)=>{const {rev,epoch}=await p.request('/api',{op:'read'});return p.request('/api',{...a,rev,epoch})}
 await act(admin,{op:'reviewAccount',account:'teacher01',accept:true,reason:''})
 teacher.form={uid:'teacher01',password:pwd};await teacher.authenticate();await home(teacher)
 const student=await page('student','student01');await home(student)
 await act(student,{op:'book',id:0});await act(student,{op:'checkin',id:0})
 const submitted=await act(student,{op:'submit',id:0,text:'Testing bubble sort report'})
 assert.equal(submitted.reports.length,1)
 await act(teacher,{op:'grade',id:submitted.reports[0].id,score:95,note:'ok'})
 assert.equal((await student.request('/api',{op:'read'})).reports[0].score,95)
 console.log('PASS book checkin submit grade feedback')
 for(const p of pages)await p.signOut()
 console.log('PASS logout')
}
run().catch(e=>{console.error(e.message,e.stack.split('\n').slice(-3));process.exit(1)})
