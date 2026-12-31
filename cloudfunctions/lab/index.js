const cloud=require('wx-server-sdk')
const {act,seed}=require('./core')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
// members 由维护者登记。班级内只传业务编号，不把微信标识下发。
exports.main=async event=>{
 const id=cloud.getWXContext().OPENID
 if(!id)return {error:'缺少微信身份'}
 try{return await db.runTransaction(async tx=>{
  const {data:m}=await tx.collection('members').doc(id).get()
  if(!m||!m.code||!m.classId||!m.name||!['teacher','student','admin'].includes(m.role))return {error:'请先登记成员'}
  const ref=tx.collection('classes').doc(m.classId),{data:room}=await ref.get()
  const s=room.state||seed(Date.now(),false)
  if(s.version!==2)return {error:'请使用独立的二版班级'}
  const fresh=!s.members.some(u=>u.id===m.code)
  if(fresh)s.members.push({id:m.code,role:m.role,name:m.name,active:true})
  let data
  try{data=act(s,m.code,event)}catch(e){return {error:e.message}}
  if(fresh||event.op!=='read'){
   if(Buffer.byteLength(JSON.stringify(s))>750000)return {error:'演示班级容量不足'}
   await ref.update({data:{state:s}})
  }
  return {data}
 })}catch(e){return {error:'检查云环境、登记及班级文档'}}
}
