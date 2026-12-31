const {topics}=require('./labs')
const {catalog}=require('./catalog')
function seed(now=Date.now()){
 return {version:2,...catalog(),org:{college:'计算机学院',major:'软件工程',group:'软件 01 班'},
 members:[],
 courses:[{title:'数据结构',status:'通过'}],
 tasks:topics.map(([title,desc],k)=>({title,desc,k,course:0,due:now+(7+k)*86400000,cap:30,guide:k*4,open:true})),
 reports:[],bookings:[],visits:[],favorites:[],posts:[],attempts:[],papers:[],exams:[],logs:[],snapshot:null}
}
function check(ok,msg='参数不正确'){if(!ok)throw Error(msg)}
function clean(x,min=1,max=100){check(typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max,'请输入 '+min+' 至 '+max+' 个字符');return x.trim()}
function num(v,limit){check(Number.isInteger(v)&&v>=0&&v<limit,'数字超出范围');return v}
function pick(arr,i){return arr[num(i,arr.length)]}
function sample(arr,n){let a=arr.slice();for(let j=0;j<n;j++){const k=j+Math.floor(Math.random()*(a.length-j));const t=a[j];a[j]=a[k];a[k]=t}return a.slice(0,n)}
// 身份由调用环境提供。前端传来的角色、姓名和班级不得作为权限凭据。
function attachment(file){
 if(!file)return null
 const name=clean(file.name,1,100),data=file.data
 check(typeof data==='string'&&data.length<=1400000&&/^data:(image\/(png|jpeg)|text\/plain|application\/pdf);base64,[A-Za-z0-9+/]+=*$/.test(data),'附件格式或大小不符')
 const b=Buffer.from(data.split(',')[1],'base64')
 check(b.length>0&&b.length<=1048576,'附件须在 1 MB 以内')
 const type=data.split(';')[0].slice(5)
 const magic={'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d'}
 if(magic[type])check(b.subarray(0,8).toString('hex').startsWith(magic[type]),'附件内容与类型不匹配')
 return {name,data}
}
function act(s,uid,a,now=Date.now()){
 const user=s.members.find(m=>m.id===uid)
 check(user&&user.active,'账号未开通或已停用')
 const {name,role}=user,T=role==='teacher',A=role==='admin',S=role==='student'
 const {op,id}=a,own=r=>r.uid===uid
 const rights={student:'book checkin submit resubmit saveDraft favorite visit ask answer start finish',teacher:'grade returnReport assign batch guide publish toggle notice reply question paper course group archive closePaper',admin:'org approve backup restore suspend enroll policy'}
 check(op==='read'||(op&&rights[role].split(' ').includes(op)),'没有操作权限')
 const available=t=>!t.group||t.group===user.group
 const task=()=>pick(s.tasks,id)
 const validTask=()=>{let t=task();check(available(t)&&t.open&&now<=t.due,'实验已关闭或截止');return t}
 const push=(arr,o)=>arr.unshift({uid,name,time:now,...o})
 const result=(qid,v)=>{
  const q=pick(s.qs,qid),answer=clean(v,1,80)
  if(q.opts.length)check(answer.split('').every(x=>/^[0-3]$/.test(x)&&q.opts[+x])&&new Set(answer).size===answer.length&&(q.kind==='多选'||answer.length===1),'选项无效')
  return {qid,choice:answer,ok:q.answer===answer,correct:q.answer,reason:q.reason,k:q.k}
 }
 switch(op){
 case 'read':break
 case 'book':{
  const t=validTask();check(!s.bookings.some(r=>own(r)&&r.task===id),'已预约')
  check(s.bookings.filter(r=>r.task===id).length<t.cap,'名额已满');push(s.bookings,{task:id,signed:0});break}
 case 'checkin':{
  validTask();const r=s.bookings.find(r=>own(r)&&r.task===id);check(r&&!r.signed,'请先预约，勿重复签到');r.signed=now;break}
 case 'submit':
  validTask();check(!s.reports.some(r=>own(r)&&r.task===id),'请勿重复提交')
  push(s.reports,{task:id,id:s.reports.length,text:clean(a.text,10,3000),score:null,file:attachment(a.file),history:[]});break
 case 'returnReport':{
  const r=s.reports.find(x=>x.id===id)
  check(r&&!r.redo&&r.score===null,'仅可退回待批报告')
  r.feedback=clean(a.note,2,300);r.redo=true;r.reviseBy=now+48*3600000;break}
 case 'resubmit':{
  const r=s.reports.find(x=>x.id===id&&own(x))
  check(r&&r.redo&&now<=r.reviseBy,'报告不可返修或已过期')
  const text=clean(a.text,10,3000),file=a.file===undefined?r.file:attachment(a.file)
  r.history=r.history||[];r.history.push({text:r.text,file:r.file,time:r.time,feedback:r.feedback})
  Object.assign(r,{text,file,time:now,redo:false,feedback:''});break}
 case 'assign':{
  const m=pick(s.members,id);check(m.role==='student')
  m.group=clean(a.group,1,32);break}
 case 'grade':case 'batch':{
  const ids=op==='grade'?[id]:a.ids
  check(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length,'请选择报告')
  const rows=ids.map(i=>s.reports.find(r=>r.id===i))
  check(rows.every(r=>r&&!r.redo&&r.score===null),'报告已批阅或不存在')
  const score=num(a.score,101),note=clean(a.note,2,300)
  rows.forEach(r=>Object.assign(r,{score,note,graded:now}));break}
 case 'publish':{
  const title=clean(a.title,2,40),g=pick(s.guides,a.guide);check(!g.hidden,"请先上架资料")
  check(pick(s.courses,a.course).status==='通过','请先审核课程')
  check(!s.tasks.some(t=>t.title===title),'实验重名')
  check(a.days>=1&&a.cap>=1)
  s.tasks.push({group:a.group?clean(a.group,1,32):'',course:a.course,title,desc:clean(a.desc,5,500),guide:a.guide,k:g.k,due:now+num(a.days,91)*86400000,cap:num(a.cap,201),open:true});break}
 case 'toggle':task().open=!task().open;break
 case 'guide':{
  pick(topics,a.k)
  const file=a.file||''
  if(file)check(typeof file==='string'&&/^cloud:\/\/[^\s]+\/resources\/[a-z0-9_.-]+$/i.test(file),'附件路径不合法')
  s.guides.push({k:a.k,title:clean(a.title,2,60),kind:'指导书',body:clean(a.body,5,5000),file});break}
 case 'archive':{const g=pick(s.guides,id);check(!s.tasks.some(t=>t.guide===id&&t.open),'开放实验正在使用');g.hidden=!g.hidden;break}
 case 'favorite':case 'visit':{
  check(!pick(s.guides,id).hidden)
  if(op==='visit')push(s.visits,{guide:id})
  else{const i=s.favorites.findIndex(r=>own(r)&&r.guide===id);if(i<0)push(s.favorites,{guide:id});else s.favorites.splice(i,1)}break}
 case 'notice':case 'ask':push(s.posts,{id:s.posts.length,notice:T,text:clean(a.text,2,500)});break
 case 'reply':{const p=s.posts.find(p=>p.id===id);check(p&&!p.notice&&!p.reply);p.reply=clean(a.text,2,500);break}
 case 'question':{
  pick(topics,a.k);const opts=a.opts.map(x=>clean(x,1,80));check(opts.length===3&&new Set(opts).size===3,'需三个不同选项')
  s.qs.push({k:a.k,title:clean(a.title,2,100),opts,kind:'单选',answer:String(num(a.correct,3)),reason:clean(a.reason,2,200)});break}
 case 'closePaper':{const p=pick(s.papers,id);p.closed=!p.closed;break}
 case 'paper':{
  const pool=s.qs.map((q,i)=>a.k===-1||a.k===q.k?i:-1).filter(i=>i>=0)
  check(a.count>=1&&a.count<=20&&a.count<=pool.length,'题数应为 1–20')
  s.papers.push({title:clean(a.title,2,40),ids:sample(pool,num(a.count,21)),minutes:num(a.minutes-1,120)+1});break}
 case 'answer':{
  check(!s.exams.some(e=>own(e)&&!e.done&&now<=e.until),'请先交卷')
  push(s.attempts,result(id,a.value));break}
 case 'start':{
  const p=pick(s.papers,id);check(!p.closed,"试卷已停止开考");check(!s.exams.some(e=>own(e)&&(e.paper===id||!e.done&&e.until>=now)),'已参加或有考试进行中')
  push(s.exams,{paper:id,done:false,until:now+p.minutes*60000});break}
 case 'saveDraft':{
  const e=s.exams.find(x=>own(x)&&x.paper===id)
  check(e&&!e.done&&now<=e.until,'考试已结束')
  check((e.seq||0)===a.seq,'另一窗口更新了答案，请刷新')
  const draft={}
  for(const i of pick(s.papers,id).ids)if(a.values[i])draft[i]=result(i,a.values[i]).choice
  e.draft=draft;e.seq=a.seq+1;break}
 case 'finish':{
  const e=s.exams.find(r=>own(r)&&r.paper===id);check(e&&!e.done,'不可重复交卷')
  const p=pick(s.papers,id),late=now>e.until
  const answers=late?e.draft||{}:a.values||{}
  if(!late&&e.seq)check(a.seq===e.seq,'答案版本已变化，请重新进入考试')
  const results=p.ids.map(i=>answers[i]?result(i,answers[i]):{qid:i,k:s.qs[i].k,choice:'',correct:s.qs[i].answer,reason:s.qs[i].reason,ok:false})
  Object.assign(e,{done:true,late,score:Math.round(100*results.filter(r=>r.ok).length/results.length),submitted:now})
  results.forEach(r=>push(s.attempts,{...r,paper:id}));break}
 case 'course':s.courses.push({title:clean(a.title,2,40),status:'待审'});break
 case 'approve':{const c=pick(s.courses,id);check(c.status==='待审');c.status=a.reject?'退回':'通过';break}
 case 'org':s.org={college:clean(a.college),major:clean(a.major),group:clean(a.group)};break
 case 'group':s.org.group=clean(a.group);break
 case 'enroll':{
  const code=clean(a.code,2,20);check(/^[a-zA-Z0-9_-]+$/.test(code)&&!s.members.some(m=>m.id===code),'请用唯一英文或数字编号')
  s.members.push({id:code,name:clean(a.name,1,24),role:'student',active:true});break}
 case 'suspend':case 'policy':{
  const m=pick(s.members,id);check(m.id!==uid&&m.role!=='admin'&&A,'无法操作此成员')
  if(op==='suspend')m.active=!m.active;else m.role=m.role==='student'?'teacher':'student';break}
 case 'backup':case 'restore':{
  const {logs,snapshot,members,...payload}=s
  if(op==='restore'){check(snapshot,'暂无备份');Object.assign(s,JSON.parse(snapshot.data))}
  s.snapshot={time:now,data:JSON.stringify(payload)};break}
 default:throw Error('无效操作')
 }
 if(!['read','saveDraft'].includes(op))s.logs.unshift({name,op,time:now})
 const view=arr=>S?arr.filter(own):arr
 return {name,role,uid,now,org:s.org,courses:s.courses,tasks:S?s.tasks.map(t=>available(t)?t:{restricted:true,open:false,title:'其他班级任务'}):s.tasks,guides:S?s.guides.map(g=>g.hidden?{k:g.k,title:'资料已归档',kind:g.kind,body:'暂不开放',hidden:true}:g):s.guides,
 qs:s.qs.map(({answer,reason,...q})=>q),papers:s.papers,reports:view(s.reports),attempts:view(s.attempts),exams:view(s.exams).map(({draft,...e})=>S?{...e,draft}:e),
 bookings:view(s.bookings),counts:s.tasks.map((t,i)=>S&&!available(t)?0:s.bookings.filter(b=>b.task===i).length),
 posts:s.posts.filter(p=>!S||own(p)||p.notice),visits:view(s.visits),favorites:s.favorites.filter(own),
 members:S?[]:s.members,logs:A?s.logs.slice(0,100):[],backup:A&&s.snapshot?s.snapshot.time:0}
}
module.exports={seed,act}
