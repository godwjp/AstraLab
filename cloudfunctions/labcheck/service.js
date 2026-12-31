const {act,seed}=require('./core')
const crypto=require('crypto')
const derive=require('util').promisify(crypto.scrypt)
const token=()=>crypto.randomBytes(32).toString('hex')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const ok=data=>({statusCode:200,data})
const fail=(error,statusCode=400,countAttempt=false)=>({statusCode,data:{error},countAttempt})
exports.handle=async(room,event,openid,owner)=>{
 const {route,data:a,sid,requestId}=event
 if(!a||typeof a!=='object'||!openid||JSON.stringify(a).length>150000)return fail('无效请求')
 const now=Date.now(),who=hash(openid)
 if(!room.state)Object.assign(room,{state:seed(now,false),users:[],sessions:[],rev:1,epoch:token(),attempts:[],receipts:[],snapshots:[],audit:[]})
 const {state:s,users}=room
 room.sessions=room.sessions.filter(t=>t.until>now)
 if(route==='/register'||route==='/login'){
  const uid=typeof a.uid==='string'?a.uid.trim().toLowerCase():''
  if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(uid)||!['teacher','admin','student'].includes(a.role)||typeof a.password!=='string'||a.password.trim().length<10||a.password.length>128)return fail('请检查账号、角色和密码格式')
  room.attempts=room.attempts.filter(t=>now-t.time<60000)
  if(room.attempts.filter(t=>t.who===who||t.uid===uid).length>=20)return fail('请求过于频繁',429)
  room.attempts.push({time:now,who,uid})
  const u=users.find(x=>x.uid===uid)
  if(route==='/register'){
   const name=typeof a.name==='string'?a.name.trim():''
   if(!name||name.length>24||/[\x00-\x1f]/.test(name)||u||s.members.some(x=>x.id===uid))return fail('姓名不正确或账号已存在',400,true)
   const active=a.role==='student'||(owner&&a.role==='admin'&&!users.some(x=>x.role==='admin'&&x.state==='active'))
   const state=active?'active':'pending',salt=token()
   users.push({name,uid,role:a.role,state,stamp:now,salt,digest:(await derive(a.password,salt,64)).toString('hex')})
   if(active)s.members.push({id:uid,name,role:a.role,active:true})
   room.rev++
   return ok({state})
  }
  const key=await derive(a.password,u?u.salt:token(),64)
  if(!u||!crypto.timingSafeEqual(key,Buffer.from(u.digest,'hex'))||u.role!==a.role)return fail('账号、身份或密码错误',401)
  if(u.state!=='active')return fail(u.state==='pending'?'正在等待管理员审核':'申请未通过',403,true)
  if(!s.members.some(x=>x.id===uid&&x.active))return fail('账号已停用',403,true)
  const id=token()
  room.sessions=room.sessions.filter(t=>t.uid!==uid||t.who!==who)
  room.sessions.push({who,uid,id:hash(id),until:now+1800000})
  return ok({id})
 }
 const session=typeof sid==='string'&&room.sessions.find(t=>t.id===hash(sid)&&t.who===who)
 if(!session)return fail('请重新登录',401)
 if(route==='/logout'){room.sessions=room.sessions.filter(t=>t!==session);return ok({ok:true})}
 const {uid}=session,actor=s.members.find(m=>m.id===uid&&m.active)
 if(!actor)return fail('账号不可用',401)
 if(route!=='/api'||typeof a.op!=='string'||a.file)return fail('请求不支持')
 const {op}=a
 let view
 try{
  if(op!=='read'){
   if(typeof requestId!=='string'||!/^[-a-z0-9]{20,64}$/i.test(requestId))return fail('请求标识无效')
   const receipt=room.receipts.find(x=>x.uid===uid&&x.requestId===requestId),body=hash(JSON.stringify(a))
   if(receipt&&receipt.body!==body)return fail('请求冲突')
   if(!receipt){
    if(a.epoch!==room.epoch||a.rev!==room.rev)return fail('数据已更新，请刷新后重试')
    if(['policy','enroll'].includes(op))return fail('请使用审核流程')
    if(['backup','restore','reviewAccount'].includes(op)&&actor.role!=='admin')return fail('无权限',403)
    if(op==='reviewAccount'){
     const row=users.find(x=>x.uid===a.account&&x.state==='pending')
     if(!row||typeof a.accept!=='boolean')return fail('请检查审核申请')
     row.state=a.accept?'active':'rejected'
     if(a.accept)s.members.push({id:row.uid,name:row.name,role:row.role,active:true})
    }else if(op==='backup'||op==='restore'){
     const {logs,members,snapshot,...payload}=s
     if(op==='restore'){
      const saved=room.snapshots.find(x=>x.id===a.snapshotId)
      if(!saved)return fail('未找到备份')
      Object.assign(s,JSON.parse(JSON.stringify(saved.payload)))
      room.epoch=token()
     }
     room.snapshots.unshift({id:room.rev,stamp:now,payload:JSON.parse(JSON.stringify(payload))})
    }else view=act(s,uid,a)
    room.receipts.push({uid,requestId,body})
    room.audit.unshift({name:actor.name,op,time:now,result:'ok'})
    room.rev++
   }
  }
  view=view||act(s,uid,{op:'read'})
  session.until=now+1800000
  if(actor.role==='admin'){
   view.pending=users.filter(x=>x.state==='pending').map(({uid,name,role,stamp})=>({uid,name,role,stamp}))
   view.snapshots=room.snapshots.map(({id,stamp})=>({id,stamp}))
   view.logs=room.audit.slice(0,100)
  }
  return ok({...view,epoch:room.epoch,rev:room.rev})
 }catch(e){return fail(e.message)}
}
