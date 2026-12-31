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

 if(!isOwner)return error('仅限项目所有者',403)
 const scope=event.scope
 if(!['ios','android','devtools','ohos','harmonyos'].includes(scope))return error('请使用手机微信',400)
 const key='qa_'+scope
 try{
  if(event.route==='/status'){
   const {data}=await db.collection(col).where({_id:key}).field({status:true,stamp:true}).get()
   return {statusCode:200,data:data.length?{status:data[0].status,stamp:data[0].stamp}:{status:'尚未运行'}}
  }
  if(event.route==='/begin'){
   const id=require('crypto').randomBytes(16).toString('hex')
   await db.collection(col).doc(key).set({data:{run:id,payload:'{}',stamp:Date.now(),status:'开始注册'}})
   return {statusCode:200,data:{id}}
  }
  return await db.runTransaction(async tx=>{
   const ref=tx.collection(col).doc(key),{data}=await ref.get()
   if(!data||data.run!==event.run)return error('验收已重新启动')
   const room=JSON.parse(data.payload)
   const response=await handle(room,event,OPENID,isOwner)
   const patch={stamp:Date.now(),status:String(event.step||'运行中').slice(0,40)}
   if(response.statusCode===200||response.statusCode===401||response.countAttempt)patch.payload=JSON.stringify(room)
   if(event.route==='/logout'&&response.statusCode===200&&room.sessions.length===0){
    const r=room.state.reports[0]
    if(r&&r.score===95&&r.history.length===1&&room.state.bookings[0].signed&&room.users.length===3&&room.users.every(u=>u.state==='active')){
     patch.status='三端验收完成 · 95 分 · 返修 1 次'
     patch.payload='{}'
    }
   }
   await ref.update({data:patch})
   return {statusCode:response.statusCode,data:response.data}
  })
 }catch(e){return error('验收数据库暂不可用')}
}
