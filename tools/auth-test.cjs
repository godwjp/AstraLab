const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict')
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'astra-check-'))
const edge=require('child_process').spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-sync','--disable-gpu','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true})
let buf='',idx=0,sid
const wait=new Map()
edge.stdio[4].setEncoding('utf8').on('data',chunk=>{
 buf+=chunk;let p
 while((p=buf.indexOf('\0'))>=0){const v=JSON.parse(buf.slice(0,p));buf=buf.slice(p+1);if(wait.has(v.id)){wait.get(v.id)(v);wait.delete(v.id)}}
})
function send(method,params={},sessionId=sid){
 return new Promise((resolve,reject)=>{const id=++idx;wait.set(id,v=>v.error?reject(Error(v.error.message)):resolve(v.result));edge.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')})
}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
async function js(expression){
 const v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(v.exceptionDetails)throw Error(v.exceptionDetails.exception.description.slice(0,180))
 return v.result.value
}
const click=k=>js('document.querySelector(\'[data-key="'+k+'"]\').click()')
const fill=(k,v)=>js('(()=>{const el=document.querySelector("[name='+k+']");el.value='+JSON.stringify(v)+';el.dispatchEvent(new Event("input"))})()')
fs.mkdirSync('实测',{recursive:true})
async function snap(name,expected){
 await pause(140)
 assert(await js('document.body.innerText.includes('+JSON.stringify(expected)+')'),name)
 const {data}=await send('Page.captureScreenshot',{format:'png'})
 fs.writeFileSync('实测/'+name+'.png',Buffer.from(data,'base64'));console.log('PASS',name)
}
const timeout=setTimeout(()=>{edge.kill();process.exit(2)},80000)

const api=require('../server/main.cjs').makeServer(':memory:')
async function waitFor(check){
 for(let i=0;i<42;i++){if(await js(check))return;await pause(100)}
 throw Error('UI timeout: '+check)
}
async function run(){
 await new Promise(r=>api.listen(0,'127.0.0.1',r))
 const origin='http://127.0.0.1:'+api.address().port
 const tabs={}
 async function open(role,mobile=false){
  sid=undefined
  const {targetId}=await send('Target.createTarget',{url:'about:blank'})
  sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId
  tabs[role]=sid
  await send('Emulation.setDeviceMetricsOverride',{width:mobile?390:1250,height:mobile?840:870,deviceScaleFactor:1,mobile:false})
  await send('Page.navigate',{url:origin+'/'+role});await pause(420)
  await waitFor('!!document.querySelector(".enter")')
  await js('window.testPass=crypto.randomUUID();true')
 }
 async function register(uid,name){
  await js("document.querySelector('.swap').click()")
  await fill('uid',uid);await fill('name',name)
  await js("document.querySelector('[name=password]').value=testPass;document.querySelector('[name=confirm]').value=testPass;document.querySelector('.enter').click()")
  await waitFor('!document.querySelector("[name=confirm]")')
 }
 async function login(){
  await js("document.querySelector('[name=password]').value=testPass;document.querySelector('.enter').click()")
 }
 await open('student');await snap('学生登录','学生登录')
 await register('stu001','学生甲');await login()
 await waitFor("document.body.innerText.includes('课程中心')")
 assert(!await js("document.body.innerText.includes('切换演示')"))
 await click('task:0');await fill('text','提交实验报告，观察第一轮最大值归位。');await click('submit')
 await waitFor("document.body.innerText.includes('待批阅')")
 await open('teacher',true)
 await js("document.querySelector('.swap').click()");await snap('教师注册','教师注册');await js("document.querySelector('.swap').click()")
 await register('teach001','教师乙');await login()
 await waitFor("document.body.innerText.includes('正在等待')")
 await open('admin');await snap('管理员登录','管理员登录')
 await register('owner01','管理人员');await login()
 await waitFor("document.body.innerText.includes('教学数据中心')")
 await click('tab:2');await waitFor("document.body.innerText.includes('教师乙')")
 await snap('注册审核','待审核')
 await click('allow:teach001');await waitFor("document.body.innerText.includes('暂无待审核')")
 sid=tabs.teacher;await login()
 await waitFor("document.body.innerText.includes('教师工作台')")
 await click('batch');await click('review:0');await fill('score','93');await fill('note','批阅通过');await click('grade')
 await waitFor("document.body.innerText.includes('教师工作台')")
 sid=tabs.student;await click('tab:4');await waitFor("document.body.innerText.includes('93 分')")
 await js("document.querySelector('.toolrow button:last-child').click()");await pause(600)
 await waitFor('!!document.querySelector(".enter")')
 console.log('PASS student signup / teacher pending / admin approval / grade / logout')
}
run().catch(e=>{console.error(e.stack.slice(0,350));process.exitCode=1}).finally(()=>{clearTimeout(timeout);send('Browser.close').catch(()=>{});api.close();api.closeAllConnections();setTimeout(()=>edge.kill(),1500).unref()})
