
const {topics,defaults,modes,trace}=require('./labs')
const key='astralab-v3'
const roles={admin:'管理员',student:'学生',teacher:'教师'}
const date=t=>{const d=new Date(t);return (d.getMonth()+1)+'月'+d.getDate()+'日 '+d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')}
const pct=(n,m)=>m?Math.round(100*n/m)+'%':'—'
const labels='ABCD'
const ans=(q,v)=>!v?'未答':q.opts.length?v.split('').map(i=>q.opts[i]).join('、'):v
function client(io){
 let previous='',d,uid='',page='',id=0,tab=0,f={},timer=null,steps=[],pos=0,busy=false,last=null,selected=[],delay=1000
 const local=false
 const scope=()=>[d?.epoch||'default',uid].join(':')
 const examKey=()=>[scope(),'exam',id,d.exams.find(e=>e.paper===id)?.until].join(':')
 let queue=Promise.resolve(),offset=0
 function values(){return Object.fromEntries(d.papers[id].ids.map(i=>[i,f['q'+i]||'']))}
 function saveExam(){
  if(page!=='exam')return
  const e=d.exams.find(r=>r.paper===id)
  if(!e||e.done)return
  io.draft?.(examKey(),JSON.stringify(f))
  const data=values(),n=id
  io.sync?.('正在保存')
  queue=queue.then(async()=>{
   const fresh=await io.remote({op:'saveDraft',id:n,values:data,seq:e.seq||0})
   const saved=fresh.exams.find(x=>x.paper===n)
   Object.assign(e,saved)
   if(page==='exam'&&id===n)io.sync?.('已同步')
  }).catch(()=>io.sync?.('未同步，请检查网络或重新进入'))
 }
 function stop(){clearInterval(timer);timer=null}
 function go(p='',i=0){stop();page=p;id=i;f={};selected=[];last=null;pos=0
  if(p==='play'){f.raw=defaults[i];f.target='3';f.mode=0;steps=trace(i)}
  if(p==='task')f.text=io.draft?.(scope()+'-task-'+i)||''
  if(p==='exam'){
   const e=d.exams.find(e=>e.paper===i&&!e.done)
   if(e){if(e.draft)for(const [j,v] of Object.entries(e.draft))f['q'+j]=v
   else try{f=JSON.parse(io.draft?.(examKey())||'{}')}catch{}}
  }
  if(p==='review'){const r=d.reports.find(x=>x.id===i);if(r?.redo)f.text=r.text}
  if(p==='publish'){f.guide=d.guides.findIndex(g=>!g.hidden);f.course=0}
  if(p==='paper')f.k=-1
  if(p==='guideForm'||p==='question')f.k=0
 }
 async function call(a={op:'read'},after){
  if(busy)return
  busy=true
  try{
   let next
   await queue;next=await io.remote(a);offset=next.now-Date.now()
   if(d&&d.role!==next.role){tab=0;go()}
   d=next;uid=d.uid
   if(after)after()
   render()
  }catch(e){io.toast(e.message||'请重试');if(!d)io.show({nodes:[{type:'btn',style:'primary',title:'重新连接',action:'refresh'}],tabs:[]})}
  finally{busy=false}
 }
 function render(){
  const nodes=[],add=(type,title='',action='',sub='',ex={})=>nodes.push({type,title,action,sub,...ex})
  const h=x=>add('heading',x),text=x=>add('copy',x),row=(x,k='',s='',tag='')=>add('row',x,k,s,{tag})
  const btn=(x,k,style='primary')=>add('btn',x,k,'',{style})
  const field=(x,k,multi=false,limit=80)=>add('field',x,k,'',{multi,limit,value:f[k]||''})
  const chips=items=>add('chips','','','',{items:items.map(([label,action,on])=>({label,action,on:!!on}))})
  const stats=items=>add('stats','','','',{items})
  const {role,tasks,guides,reports,bookings,org,courses,posts,exams,papers,attempts,qs,members}=d
  const S=role==='student',T=role==='teacher',A=role==='admin'
  const tabs=A?['总览','组织','审核','日志','我的']:['实验台','资料','练习','消息','我的']
  const pending=reports.filter(r=>r.score===null&&!r.redo)
  const wrong=[],seen=new Set()
  for(const r of attempts)if(!seen.has(r.qid)){seen.add(r.qid);if(!r.ok)wrong.push(r.qid)}
  const topic=(key='k')=>chips(topics.map(([x],i)=>[x,'pick:'+key+':'+i,f[key]===i]))
  const state=t=>!t.open?'已关闭':t.due<d.now?'已截止':'开放中'
  const reportRow=r=>row(tasks[r.task].title,'review:'+r.id,r.name+' · '+date(r.time),r.redo?'待返修':r.score===null?'待批阅':r.score+' 分')
  const list=arr=>{if(!arr.length)text('暂无记录');arr.forEach(reportRow)}
  const resource=(g,i)=>row(g.title,'guide:'+i,g.kind+' · '+topics[g.k][0],g.hidden?'已归档':d.favorites.some(r=>r.guide===i)?'已收藏':'查看')
  const attach=()=>{if(io.attach)btn(f.file?'已选择 '+f.file.name+' · 更换':'添加附件 · 图片 / PDF / TXT（1 MB）','attach','soft')}
  const mark=()=>{field('分数 0–100','score',false,3);field('评语','note',true,300);btn('确认批阅','grade')}
  const showQ=(i,exam=false)=>{
   const q=qs[i],key='q'+i;h(q.kind+' · '+(i+1));text(q.title)
   if(!q.opts.length)field('填写数字',key)
   else q.opts.forEach((x,j)=>btn(labels[j]+'　'+x,'choice:'+i+':'+j,(f[key]||'').includes(String(j))?'good':'soft'))
   if(!exam){
    if(!last)btn('提交答案','answer')
    else{text((last.ok?'回答正确':'正确答案　'+ans(q,last.correct))+'\n'+last.reason);btn('下一题','quiz:'+((i+1)%qs.length))}
   }
  }
  if(page)btn('‹  返回','back','link')
  if(!page&&tab===0){
   const next=tasks.findIndex((t,i)=>state(t)==='开放中'&&!reports.some(r=>r.task===i))
   add('hero',A?'教学数据中心':T?'教师工作台':next<0?'实验回顾':tasks[next].title,A?'tab:2':T?'publish':next<0?'play:0':'task:'+next,A?'课程审核  →':T?'发布实验  +':'进入实验  →',{eyebrow:'ASTRALAB   /   '+org.group})
   if(A){
    stats([[members.length,'班级成员'],[courses.length,'课程'],[reports.length,'报告']])
    row('注册审核','tab:2','教师与管理员账号申请',(d.pending||[]).length+' 待审')
    row('组织与成员','tab:1',org.college+' · '+org.major,'权限')
    row('教学概览','analysis','实验成绩和题目掌握情况','统计')
    row('数据备份与恢复','backup',d.snapshots?d.snapshots.length+' 个版本':d.backup?date(d.backup):'无快照','管理')
    row('操作日志','tab:3','最近 100 条')
   }else{
    stats([[tasks.filter(t=>!t.restricted).length,'实验总数'],[S?pct(reports.filter(r=>!tasks[r.task].restricted).length,tasks.filter(t=>!t.restricted).length):pending.length,S?'提交进度':'待批阅'],[pct(attempts.filter(x=>x.ok).length,attempts.length),'练习正确率']])
    if(S){
     row('算法实验室','studio','自定义输入 · 单步回放 · 变速播放','10 项')
     row('待办清单','todo','预约、签到与考试','查看')
    }else{
     row('批阅中心','batch','逐份查看或批量评分',pending.length+' 份')
     row('教学管理','manage','课程 · 学生 · 班级','管理')
     row('成绩与学情','analysis','知识点掌握情况 · 导出 CSV','分析')
    }
    const notice=posts.find(p=>p.notice);if(notice)row('班级通知','tab:3',notice.text)
    h('课程中心')
    courses.forEach((c,j)=>{if(c.status==='通过'){
     add('section',c.title)
     tasks.forEach((t,i)=>{if(t.restricted||t.course!==j)return
      const r=reports.find(r=>r.task===i)
      row(t.title,'task:'+i,(t.group?t.group+' · ':'')+date(t.due)+' 截止',S&&r?r.redo?'待返修':r.score===null?'待批阅':r.score+' 分':state(t))
     })
    }})
   }
  }else if(!page&&tab===4){
   h(d.name+' · '+roles[role]);text(org.college+' / '+org.major+' / '+org.group+'\n'+('账号　'+uid))
   btn('刷新数据','refresh','soft')
   if(!A){row('学习分析','analysis','报告成绩与练习正确率');if(S){row('收藏夹','favorites');row('学习记录','history')}h('实验报告');list(reports)}
  }else if(!page&&A&&tab===2){
   h('注册审核')
   if(!d.pending?.length)text('暂无待审核的账号')
   for(const p of d.pending||[]){
    row(p.name+' · '+roles[p.role],'',p.uid+'　'+date(p.stamp),'待审核')
    chips([['通过','allow:'+p.uid],['拒绝','deny:'+p.uid]])
   }
   h('课程审核');courses.forEach((c,i)=>{row(c.title,'','',c.status);if(c.status==='待审')chips([['通过','approve:'+i],['退回','reject:'+i]])})
  }else if(!page&&A&&tab===3){
   h('操作日志');if(!d.logs.length)text('暂无操作');d.logs.forEach(r=>row(r.name+' · '+r.op,'',date(r.time)+(r.target?' · '+r.target:''),r.result||''))
  }else if(page==='manage'||(!page&&A&&tab===1)){
   h('组织管理');text(org.college+' / '+org.major+' / '+org.group)
   if(A){field('学院','college');field('专业','major')}
   field('班级名称','group');btn('保存组织信息',A?'org':'group')
   if(T){h('课程管理');courses.forEach(c=>row(c.title,'','',c.status));field('新课程名称','title');btn('提交审核','course')}
   h('学生分班');field('输入分班名称，再点击对应学生下的分配按钮','targetGroup',false,32);h('成员管理');members.forEach((m,i)=>{
    row(m.name,'',m.id+' · '+roles[m.role],m.active?'正常':'已停用')
    if(m.role==='student')btn('分配班级 · '+m.name+'（'+(m.group||'未分班')+'）','assign:'+i,'soft')
    if(m.id!==uid&&m.role!=='admin'&&A)chips([[m.active?'停用':'启用','suspend:'+i]])
   })
  }else if(page==='backup'){
   h('班级快照')
   if(d.snapshots){
    text('保留历次业务快照，恢复前自动留档。成员、凭据与操作日志不参与回滚。')
    btn('创建班级快照','backupSave')
    d.snapshots.forEach(r=>row('版本 #'+r.id,'confirm:'+r.id,date(r.stamp),'恢复'))
   }else{text('保留一个业务快照。成员权限和日志独立保留。恢复时将当前数据与快照互换，可再次恢复撤回。\n'+(d.backup?date(d.backup):'还没有备份'))
   btn('创建快照并替换上次备份','backupSave')
   if(d.backup)btn('恢复班级数据','confirm','bad')}
  }else if(page==='confirm'){
   text(d.snapshots?'确认恢复到版本 #'+id+'？当前业务会先自动备份。':'确认交换当前班级数据与备份？');btn('确认恢复','restore','bad')
  }else if(!page&&tab===1){
   h('资料库');if(T)btn('新增 / 上传资料','guideForm')
   field('按标题搜索','search');btn('搜索','search','soft')
   chips(['全部','指导书','视频','案例'].map((x,i)=>[x,'pick:type:'+i,(f.type||0)===i]))
   let count=0;guides.forEach((g,i)=>{if((T||!g.hidden)&&(!f.type||g.kind===['','指导书','视频','案例'][f.type])&&g.title.includes(f.query||'')){resource(g,i);count++}})
   if(!count)text('没有匹配的资料')
  }else if(!page&&tab===2){
   h('练习与考试')
   if(T){btn('随机组卷','paper');btn('新增单选题','question','soft')}
   else row('错题再练','wrong','每题以最近一次作答为准',wrong.length+' 题')
   papers.forEach((p,i)=>{const e=exams.find(e=>e.paper===i);row(p.title,S?'exam:'+i:'results:'+i,p.ids.length+' 题 · '+p.minutes+' 分钟',T?p.closed?'已停考':'成绩':!e?p.closed?'已停考':'开考':e.done?e.score+' 分':'继续')})
   h('题库 · '+qs.length+' 题');topics.forEach(([x],i)=>row(x,'bank:'+i,'单选 / 多选 / 判断 / 填空',qs.filter(q=>q.k===i).length+' 题'))
  }else if(!page&&tab===3){
   h('通知与答疑');field(T?'班级公告':'向老师提问','text',true,500);btn(T?'发布公告':'提交问题',T?'notice':'ask')
   posts.forEach(p=>{row(p.text,T&&!p.notice&&!p.reply?'reply:'+p.id:'',p.name+' · '+date(p.time),p.notice?'公告':p.reply?'已回复':'待回复');if(p.reply)text('教师回复　'+p.reply)})
  }else if(page==='reply'){text(posts.find(p=>p.id===id).text);field('回复内容','text',true,500);btn('回复学生','replySave')
  }else if(page==='todo'){
   h('待办清单');tasks.forEach((t,i)=>{if(state(t)==='开放中'&&!reports.some(r=>r.task===i)){const b=bookings.find(r=>r.task===i);row(t.title,'task:'+i,date(t.due),!b?'待预约':b.signed?'待提交':'待签到')}})
   papers.forEach((p,i)=>{if(!exams.some(e=>e.paper===i&&e.done))row(p.title,'exam:'+i,'考试')})
   if(nodes.length===2)text('当前没有待办')
  }else if(page==='studio'){
   h('算法实验室');topics.forEach(([x,,cost],i)=>row(x,'play:'+i,cost,'开始'))
  }else if(page==='play'){
   const [title,desc,cost]=topics[id];h(title);text(desc)
   const cur=steps[pos];add('scene',cur.msg,'','',{parts:require('./scene')(cur)})
   add('section',(pos+1)+' / '+steps.length+'　·　'+cost)
   chips([['上一步','prev'],[timer?'暂停':'播放','auto',!!timer],['下一步','next'],['重置','reset']])
   chips([['0.5×','speed:2000',delay===2000],['1×','speed:1000',delay===1000],['2×','speed:500',delay===500]])
   if(modes[id].length)chips(modes[id].map((x,i)=>[x,'mode:'+i,i===f.mode]))
   field('自定义输入 · 空格分隔，2–7 个 0 至 99 的整数','raw')
   if(id===3||id===5)field(id===3?'查找目标':'插入值','target')
   btn('应用输入','apply');if(S)btn('配套练习','bank:'+id,'soft')
  }else if(page==='task'){
   const t=tasks[id],r=reports.find(x=>x.task===id),b=bookings.find(x=>x.task===id)
   h(t.title);text(t.desc+'\n'+date(t.due)+' 截止　·　'+state(t))
   stats([[d.counts[id],'已预约'],[t.cap,'容量'],[reports.filter(x=>x.task===id).length,'已提交']])
   resource(guides[t.guide],t.guide);btn('交互实验','play:'+t.k,'soft')
   if(T){btn(t.open?'关闭实验':'重新开放','toggle');h('预约名单');bookings.filter(x=>x.task===id).forEach(x=>row(x.name,'',date(x.time),x.signed?'已签到':'未签到'));h('报告');list(reports.filter(x=>x.task===id))}
   else if(r)reportRow(r)
   else if(state(t)==='开放中'){
    if(!b)btn('预约实验','book');else if(!b.signed)btn('实验签到','checkin');else text('签到成功　'+date(b.signed))
    field('实验报告 · 至少 10 字，自动存草稿','text',true,3000);attach();btn('提交报告','submit')
   }
  }else if(page==='guide'){
   const g=guides[id];h(g.title);if(g.video)add('video',g.video)
   text(g.body);if(g.file)btn('打开云附件','download')
   btn('打开交互实验','play:'+g.k);if(S)btn(d.favorites.some(r=>r.guide===id)?'取消收藏':'收藏资料','favorite','soft')
   else btn(g.hidden?'重新上架':'归档资料','archive','soft')
  }else if(page==='favorites'){
   h('我的收藏');d.favorites.forEach(r=>{const g=guides[r.guide];if(!g.hidden)resource(g,r.guide)});if(nodes.length===2)text('暂无收藏')
  }else if(page==='history'){
   h('资料访问');d.visits.slice(0,30).forEach(v=>row(guides[v.guide].title,'',date(v.time)))
   h('作答记录');attempts.slice(0,40).forEach(a=>row(qs[a.qid].title,'quiz:'+a.qid,date(a.time),a.ok?'正确':'错误'))
  }else if(page==='review'){
   const r=reports.find(x=>x.id===id);h(tasks[r.task].title);text(r.name+' · '+date(r.time)+'\n'+r.text)
   if(r.file&&io.attach)add('attachment',r.file.name,'','',{file:r.file})
   if(r.score!==null){h('成绩　'+r.score+' / 100');text(r.note)}
   else if(r.redo){
    text('返修意见　'+r.feedback+'\n请于 '+date(r.reviseBy)+' 前重交')
    if(S){field('修改报告 · 未重新选择附件时保留原附件','text',true,3000);attach();btn('提交修订稿','resubmit')}
   }else if(T){mark();btn('按评语退回修改 · 限 48 小时','returnReport','soft')}else text('等待教师批阅')
   if(r.history?.length){h('历史版本');r.history.forEach((v,i)=>{text('第 '+(i+1)+' 稿 · '+date(v.time)+'\n'+v.text+'\n教师意见　'+v.feedback);if(v.file&&io.attach)add('attachment',v.file.name,'','',{file:v.file})})}
  }else if(page==='batch'){
   h('批阅中心');pending.forEach(r=>{row(r.name+' · '+tasks[r.task].title,'review:'+r.id,r.text);btn(selected.includes(r.id)?'已选择':'选入本批','select:'+r.id,selected.includes(r.id)?'good':'soft')})
   if(pending.length){h('统一评分 · 已选 '+selected.length+' 份');mark()}else text('暂无待阅报告')
  }else if(page==='publish'){
   h('发布实验');field('实验标题','title');field('实验要求','desc',true,500);field('几天后截止（1–90）','days');field('容量（1–200）','cap')
   field('指定班级 · 留空面向全体','group',false,32);h('所属课程');chips(courses.flatMap((c,i)=>c.status==='通过'?[[c.title,'pick:course:'+i,i===f.course]]:[]))
   h('配套资料');chips(guides.flatMap((g,i)=>g.hidden?[]:[[g.title,'pick:guide:'+i,i===f.guide]]))
   btn('发布到班级','publishSave')
  }else if(page==='guideForm'){
   h('新增指导书');topic();field('标题','title');field('正文','body',true,5000)
   btn(io.server?'导入本地 TXT':'上传 PDF 附件','upload','soft');if(f.file)text('附件已就绪')
   btn('保存资料','guideSave')
  }else if(page==='bank'||page==='wrong'){
   h(page==='wrong'?'错题再练':topics[id][0])
   if(page==='wrong'&&!wrong.length)text('没有待复习的错题')
   qs.forEach((q,i)=>{if(page==='wrong'?wrong.includes(i):q.k===id)row(q.title,S?'quiz:'+i:'',q.kind,S?wrong.includes(i)?'复习':seen.has(i)?'已掌握':'未作答':attempts.filter(a=>a.qid===i).length+' 次')})
  }else if(page==='quiz')showQ(id)
  else if(page==='question'){
   h('新增单选题');topic();field('题干','title');for(const k of 'ABC')field('选项 '+k,k)
   field('正确项 A/B/C','letter');field('解析','reason',true,200);btn('保存题目','questionSave')
  }else if(page==='paper'){
   h('随机组卷');field('试卷名称','title');field('题数（1–20）','count');field('时长（1–120 分钟）','minutes')
   btn('全部知识点','pick:k:-1',f.k===-1?'good':'soft');topic();btn('发布试卷','paperSave')
  }else if(page==='exam'){
   const p=papers[id],e=exams.find(r=>r.paper===id);h(p.title)
   if(!e&&p.closed)text('试卷已停止开考');else if(!e){text(p.ids.length+' 题 · '+p.minutes+' 分钟。到时按服务端最后同步的答案自动交卷。请确认同步状态。');btn('开始考试','start')}
   else if(e.done){h(e.score+' 分');text(e.late?'到时自动交卷 · 已按同步答案评分':'已交卷');attempts.filter(a=>a.paper===id).forEach(a=>{const q=qs[a.qid];text(q.title+'\n作答　'+ans(q,a.choice)+'\n答案　'+ans(q,a.correct)+'\n'+a.reason)})}
   else{add('clock','考试截止 '+date(e.until),'','',{until:e.until-offset});p.ids.forEach(i=>showQ(i,true));btn('确认交卷','finish')}
  }else if(page==='results'){
   h(papers[id].title);btn(papers[id].closed?'恢复开考':'停止新开考','closePaper','soft');exams.filter(e=>e.paper===id).forEach(e=>row(e.name,'',date(e.time),e.done?e.score+' 分':'未交卷'))
  }else if(page==='analysis'){
   h('成绩与学情');const graded=reports.filter(r=>r.score!==null)
   stats([[graded.length,'已评分'],[graded.length?(graded.reduce((a,b)=>a+b.score,0)/graded.length).toFixed(1):'—','报告平均分'],[attempts.length,'作答次数']])
   if(!S)btn('导出班级成绩 CSV','export')
   if(!S){
    h('学生进度')
    members.filter(m=>m.role==='student').forEach(m=>{
     const done=reports.filter(r=>r.uid===m.id).length,rs=attempts.filter(r=>r.uid===m.id)
     row(m.name,'','已提交 '+done+' / '+tasks.length+' · 练习 '+rs.length+' 次',pct(rs.filter(r=>r.ok).length,rs.length))
    })
   }
   h('成绩分布')
   const bins=[0,60,70,80,90,101]
   const dist=bins.slice(1).map((hi,i)=>({name:bins[i]+'–'+(hi-1),count:graded.filter(r=>r.score>=bins[i]&&r.score<hi).length}))
   if(io.attach)add('distribution','','','',{dist});else dist.forEach(b=>row(b.name+' 分','','',b.count+' 人次'))
   if(!S){
    h('班级完成情况')
    const students=members.filter(m=>m.role==='student'&&m.active)
    for(const group of new Set(students.map(m=>m.group||''))){
     const ids=students.filter(m=>(m.group||'')===group).map(m=>m.id)
     const idsTasks=tasks.flatMap((t,i)=>!t.group||t.group===group?[i]:[])
     const n=reports.filter(r=>ids.includes(r.uid)&&idsTasks.includes(r.task)).length
     row(group||'未分班','',ids.length+' 名学生 · '+n+' 份报告',pct(n,ids.length*idsTasks.length))
    }
   }
   h('知识点正确率');topics.forEach(([x],i)=>{const set=attempts.filter(r=>r.k===i);row(x,'',set.length+' 次作答',pct(set.filter(a=>a.ok).length,set.length))})
   h('考试成绩');exams.filter(e=>e.done).forEach(e=>row(papers[e.paper].title,'',e.name,e.score+' 分'))
   h('实验成绩');list(graded)
  }
  const screen=[uid,tab,page,id].join('/')
  io.show({nodes,tabs,tab,page,name:d.name,org:d.org.group,uid:d.uid,role:roles[role],room:!!d.room,online:!local,reset:screen!==previous})
  previous=screen
 }
 function tap(k){
  if(!k||busy)return
  const [op,v,z]=k.split(':'),i=Number(v)
  const send=(action,params={},after=()=>go())=>call({op:action,id,...params},()=>{after();io.toast('已保存')})
  function apply(){const next=trace(id,f.raw,f.mode,Number(f.target));steps=next;pos=0}
  function auto(){timer=setInterval(()=>{pos++;if(pos>=steps.length-1){stop();pos=steps.length-1}render()},delay)}
  try{
   switch(op){
    case 'refresh':return call({op:'read'},()=>{if(page==='exam')go('exam',id)})
    case 'back':go();break
    case 'tab':tab=i;go();return call()
    case 'pick':f[v]=Number(z);break
    case 'search':f.query=(f.search||'').trim();break
    case 'select':selected=selected.includes(i)?selected.filter(x=>x!==i):[...selected,i];break
    case 'guide':if(d.role==='student')return call({op:'visit',id:i},()=>go('guide',i));go('guide',i);break
    case 'upload':return io.upload((body,file)=>{if(body)f.body=body;if(file)f.file=file;render()})
    case 'download':return io.download(d.guides[id].file)
    case 'apply':stop();apply();break
    case 'mode':stop();f.mode=i;apply();break
    case 'next':stop();pos=Math.min(pos+1,steps.length-1);break
    case 'prev':stop();pos=Math.max(0,pos-1);break
    case 'reset':stop();pos=0;break
    case 'auto':if(timer)stop();else{if(pos===steps.length-1)pos=0;auto()}break
    case 'speed':delay=i;if(timer){stop();auto()}break
    case 'book':case 'checkin':case 'favorite':case 'start':return send(op,{},()=>{})
    case 'attach':{const form=f;return io.attach(file=>{if(f===form){f.file=file;render()}})}
    case 'assign':return send(op,{id:i,group:f.targetGroup},()=>{})
    case 'returnReport':return send(op,{note:f.note})
    case 'resubmit':return send(op,{text:f.text,file:f.file})
    case 'submit':return send(op,{text:f.text,file:f.file},()=>{io.draft?.(scope()+'-task-'+id,'');go()})
    case 'grade':return send(page==='batch'?'batch':'grade',{ids:selected,score:/^\d+$/.test(f.score||'')?Number(f.score):-1,note:f.note})
    case 'publishSave':return send('publish',{...f,days:Number(f.days),cap:Number(f.cap)})
    case 'guideSave':return send('guide',f)
    case 'paperSave':return send('paper',{...f,count:Number(f.count),minutes:Number(f.minutes)})
    case 'questionSave':return send('question',{...f,opts:[f.A,f.B,f.C],correct:f.letter&&f.letter.length===1?'ABC'.indexOf(f.letter.toUpperCase()):-1})
    case 'choice':{
     if(last)return
     const a=f['q'+i]||''
     f['q'+i]=d.qs[i].kind==='多选'?a.includes(z)?a.replace(z,''):(a+z).split('').sort().join(''):z;saveExam()
     break}
    case 'answer':if(last)return;return call({op,id,value:f['q'+id]},()=>last=d.attempts[0])
    case 'finish':{const n=id;return queue.then(()=>{if(page!=='exam'||id!==n)return;const e=d.exams.find(r=>r.paper===id);if(e.done)return;return send(op,{values:values(),seq:e.seq||0},()=>{io.draft?.(examKey(),'');f={}})})}
    case 'allow':case 'deny':{const reason=op==='deny'&&io.reason?io.reason():'';if(reason===null)return;return send('reviewAccount',{account:v,accept:op==='allow',reason},()=>{})}
    case 'approve':case 'reject':return send('approve',{id:i,reject:op==='reject'})
    case 'suspend':case 'policy':return send(op,{id:i},()=>{})
    case 'org':case 'group':case 'enroll':case 'course':case 'ask':case 'notice':return send(op,f)
    case 'replySave':return send('reply',f)
    case 'backupSave':return send('backup')
    case 'closePaper':case 'restore':return send(op,{snapshotId:id});case 'toggle':case 'archive':return send(op)
    case 'export':{
     const data=[['姓名','类型','名称','分数'],...d.reports.map(r=>[r.name,'实验',d.tasks[r.task].title,r.redo?'待返修':r.score===null?'待批阅':r.score]),...d.exams.map(e=>[e.name,'考试',d.papers[e.paper].title,e.done?e.score:'未交'])];return io.export('\ufeff'+data.map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replace(/"/g,'""')+'"').join(',')).join('\r\n'))}
    default:go(op,i||0)
   }
   render()
  }catch(e){io.toast(e.message)}
 }
 return {start:()=>call(),tap,stop,input:(k,v)=>{f[k]=v;saveExam();if(k==='text'&&page==='task')io.draft?.(scope()+'-task-'+id,v)}}
}
module.exports={client,key}
