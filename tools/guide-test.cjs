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
fs.mkdirSync('说明书配图',{recursive:true})
async function snap(name,expected){
 await pause(140)
 assert(await js('document.body.innerText.includes('+JSON.stringify(expected)+')'),name)
 const {data}=await send('Page.captureScreenshot',{format:'png'})
 fs.writeFileSync('说明书配图/'+name+'.png',Buffer.from(data,'base64'));console.log('PASS',name)
}
const timeout=setTimeout(()=>{edge.kill();process.exit(2)},130000)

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
 await open('student',true);await snap('学生登录','学生登录')
 await register('stu001','学生甲');await login()
 await waitFor("document.body.innerText.includes('课程中心')")
 assert(!await js("document.body.innerText.includes('切换演示')"))
 await snap('学生首页','课程中心')
 await click('studio');await click('play:0')
 for(let j=0;j<4;j++)await click('next')
 await snap('算法推演','冒泡排序')
 await click('tab:0');await waitFor("!!document.querySelector('[data-key=studio]')")
 await click('task:0');await click('book');await waitFor("!!document.querySelector('[data-key=checkin]')")
 await click('checkin');await waitFor("document.body.innerText.includes('签到成功')")
 await fill('text','初始序列为 5、2、4、1、3。首轮比较 4 次，得到 2、4、1、3、5。只在左值较大时交换，保持等值元素原有顺序。')
 await js("const orig=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type!=='file')return orig.call(this);const dt=new DataTransfer();dt.items.add(new File(['12345'],'steps.txt',{type:'text/plain'}));this.files=dt.files;this.onchange()};true")
 await click('attach');await waitFor("document.body.innerText.includes('steps.txt')")
 await pause(1600);await snap('实验提交','提交报告');await click('submit')
 await waitFor("document.body.innerText.includes('待批阅')")
 await open('teacher',true)
 await js("document.querySelector('.swap').click()");await snap('教师注册','教师注册');await js("document.querySelector('.swap').click()")
 await register('teach001','教师乙');await login()
 await waitFor("document.body.innerText.includes('正在等待')")
 await open('admin',true);await snap('管理员登录','管理员登录')
 await register('owner01','管理人员');await login()
 await waitFor("document.body.innerText.includes('教学数据中心')")
 await click('tab:2');await waitFor("document.body.innerText.includes('教师乙')")
 await snap('注册审核','待审核')
 await click('allow:teach001');await waitFor("document.body.innerText.includes('暂无待审核')")
 sid=tabs.teacher;await login()
 await waitFor("document.body.innerText.includes('教师工作台')")
 await click('batch');await click('review:0');await waitFor("document.body.innerText.includes('12345')")
 await fill('note','请补充比较次数');await click('returnReport')
 await waitFor("document.body.innerText.includes('教师工作台')")
 sid=tabs.student;await click('tab:4');await waitFor("document.body.innerText.includes('待返修')")
 await click('review:0');await snap('返修意见','请补充比较次数');await fill('text','完成全部四轮比较，共比较十次，最终得到升序序列。');await click('resubmit')
 await waitFor("document.body.innerText.includes('待批阅')")
 sid=tabs.teacher;await click('tab:0');await pause(350);await click('batch');await click('review:0');await waitFor("document.body.innerText.includes('历史版本')")
 await fill('score','93');await fill('note','首轮正确，请补充完整排序的比较次数。');await snap('教师批阅','确认批阅');await click('grade')
 await waitFor("document.body.innerText.includes('教师工作台')")
 sid=tabs.student;await click('tab:4');await waitFor("document.body.innerText.includes('93 分')")
 await click('review:0');await snap('学生反馈','首轮正确')
 await click('tab:2');await waitFor("document.body.innerText.includes('题库')")
 await click('bank:0');await click('quiz:0');await click('choice:0:1');await click('answer')
 await waitFor("document.body.innerText.includes('正确答案')");await snap('答题解析','正确答案')
 await click('tab:2');await waitFor("!!document.querySelector('[data-key=wrong]')");await click('wrong');await click('quiz:0');await click('choice:0:0');await click('answer')
 await waitFor("document.body.innerText.includes('回答正确')");await snap('错题订正','回答正确')
 sid=tabs.teacher;await click('tab:0');await pause(300);await click('analysis');await snap('成绩分布','成绩分布')
 await click('tab:2');await waitFor("!!document.querySelector('[data-key=paper]')")
 await click('paper');await fill('title','自动交卷测试');await fill('minutes','1');await fill('count','3');await click('paperSave')
 await waitFor("document.body.innerText.includes('自动交卷测试')");sid=tabs.student
 await click('tab:2');await waitFor("document.body.innerText.includes('自动交卷测试')")
 await click('exam:0');await click('start');await waitFor("!!document.querySelector('.remaining')")
 await js("(()=>{const e=document.querySelector('[name^=q],[data-key^=choice]');if(e.tagName==='INPUT'){e.value='3';e.dispatchEvent(new Event('input'))}else e.click()})()")
 await waitFor("document.body.innerText.includes('已同步')")
 await snap('限时考试','剩余时间')
 await js('sessionStorage.removeItem(Object.keys(sessionStorage).find(k=>k.includes(":exam:")));true')
 await click('tab:2');await pause(350);await click('exam:0')
 assert(await js("!!document.querySelector('.btn.good')||Array.from(document.querySelectorAll('input')).some(e=>e.value==='3')"))
 console.log('PASS server draft restored')
 await send('Page.bringToFront')
 await pause(61500)
 await waitFor("document.body.innerText.includes('到时自动交卷')")
 await snap('自动交卷','到时自动交卷')
 await js("document.querySelector('.toolrow button:last-child').click()");await pause(600)
 await waitFor('!!document.querySelector(".enter")')
 console.log('PASS student signup / teacher pending / admin approval / grade / logout')
}
run().catch(e=>{console.error(e.stack.slice(0,350));process.exitCode=1}).finally(()=>{clearTimeout(timeout);send('Browser.close').catch(()=>{});api.close();api.closeAllConnections();setTimeout(()=>edge.kill(),1500).unref()})
