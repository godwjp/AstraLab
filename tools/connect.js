const online=true,tokenName='astralab32.session'
const names={student:'学生',teacher:'教师',admin:'管理员'}
const namesEn={student:'STUDENT',teacher:'FACULTY',admin:'ADMIN'}
const features={student:['进入你的实验台','查阅课程资料、提交报告，跟踪每一次练习。'],teacher:['管理你的课堂','发布实验、批阅报告，了解班级学习进度。'],admin:['管理教学平台','审核成员与课程，管理权限、日志和备份。']}
const endSession=()=>{sessionStorage.removeItem(tokenName);location.reload()}
async function post(route,body,key){
 const headers={'Content-Type':'application/json','Authorization':sessionStorage.getItem(tokenName)||''}
 if(key)headers['Idempotency-Key']=key
 const response=await fetch(route,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout?.(10000)})
 const data=await response.json()
 if(response.status===401&&route!=='/login')endSession()
 if(!response.ok)throw Object.assign(Error(data.error||'请求未完成'),{rejected:data.rejected})
 return data
}
let revision,epoch
async function remote(a){
 const payload={...a,rev:revision,epoch},key=crypto.randomUUID()
 let v
 try{v=await post('/api',payload,key)}catch(e){
  if(e.name!=='TimeoutError'&&e.name!=='TypeError')throw e
  v=await post('/api',payload,key)
 }
 revision=v.rev;epoch=v.epoch
 return v
}
const pathRole=()=>Object.hasOwn(names,location.pathname.slice(1))?location.pathname.slice(1):'student'
function access(status,register=false,notice='',prev=''){
 const role=pathRole(),first=role==='admin'&&!status.initialized&&status.local
 document.querySelector('.auth')?.remove()
 document.title=names[role]+'端 · 星轨实验室'
 const overlay=add(document.body,'auth '+role)
 const wrap=add(overlay,'access')
 const side=add(wrap,'intro')
 add(side,'identity','◉　AstraLab')
 add(side,'orb','','','img').src='data:image/png;base64,ORBIT_DATA'
 add(side,'kicker','星轨实验室　 /　 '+namesEn[role])
 add(side,'welcome',features[role][0])
 add(side,'desc',features[role][1])
 const panel=add(wrap,'formbox')
 const nav=add(panel,'roles')
 for(const [r,x] of Object.entries(names)){
  const link=add(nav,r===role?'chosen':'',x+'端','','a')
  link.href='/'+r+(register?'#register':'')
 }
 add(panel,'welcome',names[role]+(register?'注册':'登录'))
 const hint=first?'在本机注册首位管理员，注册后即可登录。':role==='student'?'注册后即可登录，查看课程与实验。':'注册后须由管理员审核通过才能登录。'
 add(panel,'desc',register||first?hint:'请使用已注册的'+names[role]+'账号。')
 function input(title,key,type,placeholder,max){
  const label=add(panel,'inputLabel',title,'','label')
  const el=add(label,'','','','input');el.type=type;el.name=key;el.placeholder=placeholder;el.maxLength=max
  el.autocomplete=key==='uid'?'username':key==='name'?'name':register?'new-password':'current-password'
  return el
 }
 const uid=input('账号','uid','text','3–24 位字母、数字、下划线或短横线',24)
 uid.value=prev
 const name=register&&input('姓名','name','text','请输入姓名',24)
 const password=input('密码','password','password','至少 10 个字符',128)
 const confirm=register&&input('确认密码','confirm','password','请再次输入密码',128)
 const msg=add(panel,'feedback ok',notice);msg.setAttribute('role','status')
 const button=add(panel,'enter',register?(first||role==='student'?'完成注册':'提交申请'):'登录','','button')
 const toggle=add(panel,'swap',register?'已有账号？返回登录':'还没有账号？注册'+names[role]+'账号','','button')
 toggle.onclick=()=>{history.replaceState(null,'',location.pathname+(register?'':'#register'));access(status,!register)}
 button.onclick=async()=>{
  if(button.disabled)return
  button.disabled=true;msg.textContent=''
  try{
   const account=uid.value.trim().toLowerCase()
   if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(account))throw Error('账号以字母或数字开头，长度为 3–24 位')
   if(register&&!name.value.trim())throw Error('请填写姓名')
   if(password.value.trim().length<10)throw Error('密码至少需要 10 个字符')
   if(register&&password.value!==confirm.value)throw Error('两次密码不一致')
   const result=await post(register?'/register':'/login',{uid:account,name:register?name.value:undefined,role,password:password.value})
   if(register){
    if(first)status.initialized=true
    history.replaceState(null,'','/'+role)
    return access(status,false,result.state==='active'?'注册成功，请登录':'申请已提交，请等待管理员审核',account)
   }
   history.replaceState(null,'','/'+role)
   sessionStorage.setItem(tokenName,result.id);overlay.remove();await app.start()
  }catch(e){msg.className='feedback';msg.textContent=e.message
   if(e.rejected){
    const account=uid.value.trim(),newName=prompt(e.message+'。填写更正后的姓名并确认，重新提交原角色申请。')
    if(newName)try{await post('/reapply',{uid:account,password:password.value,name:newName,role});msg.textContent='已重新提交，请等待审核'}catch(err){msg.textContent=err.message}
   }
  }finally{button.disabled=false}
 }
 panel.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')button.click()}
}
async function launch(){
 try{
  const status=await (await fetch('/status')).json()
  if(sessionStorage.getItem(tokenName)){
   const d=await remote({op:'read'})
   if(d.role===pathRole()&&!location.hash)return app.start()
   await post('/logout',{});sessionStorage.removeItem(tokenName)
  }
  access(status,location.hash==='#register')
 }catch(e){root.textContent='请确认星轨服务正在运行，然后刷新页面。'}
}
setInterval(async()=>{
 const el=document.querySelector('#sync')
 if(!el||document.hidden||revision===undefined)return
 try{const v=await post('/revision',{});el.textContent=v.rev===revision?'刷新数据':'有更新 · 点击刷新'}catch{el.textContent='连接中断 · 重试'}
},4500)

function changePassword(){
 const dlg=add(document.body,'login','','','dialog')
 const old=add(dlg,'area small','','','input'),next=add(dlg,'area small','','','input'),confirm=add(dlg,'area small','','','input')
 ;[old,next,confirm].forEach((el,i)=>{el.type='password';el.placeholder=['原密码','新密码，至少 10 位','确认新密码'][i];el.maxLength=128})
 const error=add(dlg,'feedback')
 add(dlg,'btn primary','保存并重新登录','','button').onclick=async()=>{
  if(next.value!==confirm.value){error.textContent='新密码不一致';return}
  try{await post('/change',{old:old.value,password:next.value});endSession()}catch(e){error.textContent=e.message}
 }
 add(dlg,'btn soft','取消','','button').onclick=()=>dlg.close()
 dlg.onclose=()=>dlg.remove();dlg.showModal()
}