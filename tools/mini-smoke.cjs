const assert=require('node:assert/strict'),https=require('node:https'),crypto=require('node:crypto'),fs=require('node:fs')
const tls=JSON.parse(fs.readFileSync(0,'utf8'))
const lan={host:'',port:0,address:'127.0.0.1',allowed:ip=>ip==='127.0.0.1',options:tls}
const api=require('../server/main.cjs').makeServer(':memory:',lan)
const once=require('node:events').once
const run=async()=>{
 const ready=once(api.secure,'listening')
 api.listen(0,'127.0.0.1');await ready
 lan.host='127.0.0.1:'+api.secure.address().port
 const base='http://127.0.0.1:'+api.address().port,secure='https://'+lan.host
 const refused=async headers=>new Promise((resolve,reject)=>{
  const r=https.request(secure+'/status',{ca:tls.cert,servername:"",headers},res=>{res.resume();resolve(res.statusCode)})
  r.on('error',reject);r.end()
 })
 assert.equal(await refused({}),200)
 assert.equal(await refused({host:lan.host+':'+api.address().port}),403)
 assert.equal(await refused({host:'invalid.example'}),403)
 console.log('PASS HTTPS host validation')
 require('../miniprogram/settings').apiBase=secure
 let def;global.Page=d=>def=d
 const pages=[]
 global.wx={request:o=>{
 assert(o.url.startsWith(secure+'/'))
 const req=https.request(o.url,{method:o.method,headers:o.header,ca:tls.cert},res=>{let raw='';res.on('data',s=>raw+=s);res.on('end',()=>o.success({data:JSON.parse(raw),statusCode:res.statusCode}))})
 req.on('error',e=>{console.log(e.code);o.fail()});req.end(JSON.stringify(o.data))
 },showToast:()=>{},pageScrollTo:()=>{},getStorageSync:()=>'',setStorageSync:()=>{}}
 require('../miniprogram/pages/home/index')
 const pwd=crypto.randomUUID()
 const first=await fetch(base+'/register',{method:'POST',headers:{'Content-Type':'application/json',origin:base},body:JSON.stringify({uid:'admin01',name:'Test',role:'admin',password:pwd})})
 assert.equal(first.status,200)
 async function page(role,uid){
 const p={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);cb?.()}}
 p.onLoad();p.data.entry=role;p.seq=0;pages.push(p)
 if(role!=='admin'){p.data.registering=true;p.form={uid,name:'Test',password:pwd,confirm:pwd};await p.authenticate();assert(!p.data.registering)}
 p.form={uid,password:pwd};await p.authenticate();return p
 }
 async function home(p){for(let i=0;i<80&&!p.data.tabs?.length;i++)await new Promise(r=>setTimeout(r,25));assert(p.data.logged&&p.data.tabs?.length);console.log('PASS',p.data.entry,'home')}
 const admin=await page('admin','admin01');await home(admin)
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
run().catch(e=>{console.error(e.name,e.code,e.stack.split('\n').filter(l=>l.includes('smoke')).slice(-3));process.exitCode=1}).finally(()=>{api.close();api.closeAllConnections();api.secure.closeAllConnections()})





