for(const [name,value] of Object.entries(require('stream/web'))){
 if(!(name in globalThis))globalThis[name]=value
}
const cloud=require('wx-server-sdk')
const {createHash}=require('crypto')
const {handle}=require('./service')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database(),col='astralab_private'
const owner='YOUR_OWNER_HASH'
const error=(error,statusCode=503)=>({statusCode,data:{error}})
exports.main=async event=>{
 const {OPENID,APPID}=cloud.getWXContext()
 if(!OPENID||APPID!=='YOUR_APPID')return error('请使用正式小程序',403)
 const isOwner=createHash('sha256').update('astralab-owner:'+OPENID).digest('hex')===owner
 try{
  if(event.route==='/health'){
   const ref=db.collection(col).doc('classroom')
   let {data}=await db.collection(col).where({_id:'classroom'}).limit(1).field({_id:true}).get()
   if(!data.length&&isOwner){
    await db.collection(col).add({data:{_id:'classroom',payload:'{}'}})
   }
   if(!data.length&&!isOwner)return error('等待班级初始化')
   if(!isOwner)return {statusCode:200,data:{ready:true,isOwner:false}}
   const {data:doc}=await ref.get()
   const {users=[],sessions=[],state={}}=JSON.parse(doc.payload)
   const admins=users.filter(u=>u.role==='admin'&&u.state==='active'&&
    (state.members||[]).some(m=>m.id===u.uid&&m.role==='admin'&&m.active))
   const signedIn=admins.some(u=>sessions.some(s=>s.uid===u.uid&&s.until>Date.now()&&s.who===createHash('sha256').update(OPENID).digest('hex')))
   return {statusCode:200,data:{ready:true,isOwner,activeAdmins:admins.length,signedIn}}
  }
  if(!['/login','/register','/api','/logout'].includes(event.route))return error('未知请求',400)
  return await db.runTransaction(async tx=>{
   const ref=tx.collection(col).doc('classroom')
   const {data}=await ref.get()
   if(!data||!data.payload)return error('请先配置班级管理员')
   const room=JSON.parse(data.payload)
   const response=await handle(room,event,OPENID,isOwner)
   if(response.statusCode===200||response.statusCode===401||response.countAttempt){
    const payload=JSON.stringify(room)
    if(Buffer.byteLength(payload)>800000)return error('班级容量不足，请联系管理员')
    await ref.update({data:{payload}})
   }
   return {statusCode:response.statusCode,data:response.data}
  })
 }catch(e){return error('教学数据库暂不可用')}
}
