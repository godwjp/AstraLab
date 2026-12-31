const {DatabaseSync}=require('node:sqlite')
const {seed,act}=require('../miniprogram/core')
const {randomUUID}=require('node:crypto')
const lists=Object.keys(seed()).filter(k=>Array.isArray(seed()[k]))
const reverse=new Set(['attempts','exams','reports','visits','bookings','posts','logs'])
function database(path){
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=4000;
 CREATE TABLE IF NOT EXISTS applications(uid TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,stamp INTEGER NOT NULL,state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS accounts(uid TEXT PRIMARY KEY,salt TEXT NOT NULL,digest TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS receipts(uid TEXT, key TEXT, bodyHash TEXT, PRIMARY KEY(uid,key));
 CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY, actor TEXT, action TEXT,target TEXT,stamp INTEGER, result TEXT);
 CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY,stamp INTEGER,payload TEXT);`)
 const tables={}
 for(const k of lists){
  db.exec('CREATE TABLE IF NOT EXISTS '+k+'(pos INTEGER PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)))')
  tables[k]={read:db.prepare('SELECT doc FROM '+k+' ORDER BY pos'),put:db.prepare('INSERT OR REPLACE INTO '+k+' VALUES (?,?)'),cut:db.prepare('DELETE FROM '+k+' WHERE pos>=?')}
 }
 const meta=k=>db.prepare('SELECT value FROM metadata WHERE key=?').get(k)?.value
 const set=(k,v)=>db.prepare('INSERT OR REPLACE INTO metadata VALUES (?,?)').run(k,String(v))
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
 function load(){
  const old={},s=JSON.parse(meta('header'))
  for(const k of lists){
   const docs=tables[k].read.all().map(r=>r.doc)
   old[k]=docs;s[k]=docs.map(v=>JSON.parse(v));if(reverse.has(k))s[k].reverse()
  }
  return {old,s}
 }
 function save(s,old={}){
  const header={...s}
  for(const k of lists){
   delete header[k]
   const rows=reverse.has(k)?s[k].slice().reverse():s[k]
   rows.forEach((row,i)=>{const doc=JSON.stringify(row);if(doc!==old[k]?.[i])tables[k].put.run(i,doc)})
   if(old[k]?.length>rows.length)tables[k].cut.run(rows.length)
  }
  set('header',JSON.stringify(header));set('rev',Number(meta('rev')||0)+1)
 }
 if(!meta('header'))tx(()=>{save(seed(Date.now(),false));set('epoch',randomUUID())})
 const log=(uid,op,target,result)=>db.prepare('INSERT INTO audit(actor,action,target,stamp,result) VALUES (?,?,?,?,?)').run(uid,op,String(target??''),Date.now(),result)
 const account=uid=>db.prepare('SELECT * FROM accounts WHERE uid=?').get(uid)
 function initialized(){return !!meta('owner')}
 const status=uid=>db.prepare('SELECT state,role FROM applications WHERE uid=?').get(uid)
 function register(uid,name,role,salt,digest,local){
  return tx(()=>{
   const {s,old}=load()
   if(account(uid)||s.members.some(m=>m.id===uid))throw Error('该账号已被注册')
   const owner=role==='admin'&&!initialized()&&local
   const state=owner||role==='student'?'active':'pending'
   if(owner)set('owner',uid)
   db.prepare('INSERT INTO accounts VALUES(?,?,?)').run(uid,salt,digest)
   db.prepare('INSERT INTO applications VALUES(?,?,?,?,?)').run(uid,name,role,Date.now(),state)
   if(state==='active')s.members.push({id:uid,name,role,active:true})
   log(uid,'register',role,state);save(s,old)
   return state
  })
 }
 function change(uid,old,salt,digest){
  tx(()=>{
   if(account(uid)?.digest!==old)throw Error('请重新登录')
   db.prepare('UPDATE accounts SET digest=?,salt=? WHERE uid=?').run(digest,salt,uid)
   log(uid,'passwordChanged',uid,'ok')
  })
 }
 function reapply(uid,name){
  tx(()=>{
   if(status(uid)?.state!=='rejected')throw Error('当前状态不能重新申请')
   db.prepare("UPDATE applications SET name=?,state='pending',stamp=? WHERE uid=?").run(name,Date.now(),uid)
   set('rev',Number(meta('rev'))+1);log(uid,'reapply',uid,'pending')
  })
 }
 function settle(){
  const now=Date.now()
  if(!db.prepare("SELECT 1 FROM exams WHERE json_extract(doc,'$.done')=0 AND json_extract(doc,'$.until')<? LIMIT 1").get(now))return
  tx(()=>{
   const {old,s}=load()
   let changed=false;for(const e of s.exams.filter(e=>!e.done&&e.until<now)){
    const m=s.members.find(m=>m.id===e.uid)
    if(!m||m.role!=='student'||!m.active)continue
    changed=true;act(s,e.uid,{op:'finish',id:e.paper},now)
    log(e.uid,'autoFinish',e.paper,'ok')
   }
   if(changed)save(s,old)
  })
 }
 function request(uid,a,key,hash,rev){
  const {op}=a
  return tx(()=>{
   const {old,s}=load(),r=Number(meta('rev')),actor=s.members.find(m=>m.id===uid&&m.active)
   if(!actor)throw Error('账号不可用')
   let view
   if(op!=='read'){
    if(!/^[a-z0-9-]{20,64}$/i.test(key))throw Error('请求标识无效')
    const receipt=db.prepare('SELECT * FROM receipts WHERE uid=? AND key=?').get(uid,key)
    if(receipt&&receipt.bodyHash!==hash)throw Error('请求标识冲突')
    if(!receipt){
     if(a.epoch!==meta('epoch'))throw Error('数据已恢复，请刷新页面')
     if(['restore','backup','policy','suspend','closePaper','toggle','archive','favorite'].includes(op)&&rev!==r)throw Error('数据有更新，请刷新后重试')
     if(['enroll','policy'].includes(op))throw Error('请使用注册与审核流程')
     if(op==='reviewAccount'){
      if(actor.role!=='admin'||typeof a.account!=='string'||typeof a.accept!=='boolean')throw Error('没有审核权限')
      const row=db.prepare("SELECT * FROM applications WHERE uid=? AND state='pending'").get(a.account)
      if(!row)throw Error('此申请已处理，请刷新')
      if(!a.accept)set('reason:'+row.uid,String(a.reason||'请核对申请信息').slice(0,100))
      if(a.accept)s.members.push({id:row.uid,name:row.name,role:row.role,active:true})
      db.prepare('UPDATE applications SET state=? WHERE uid=?').run(a.accept?'active':'rejected',row.uid)
      log(uid,a.accept?'accountApproved':'accountRejected',row.uid,'ok')
     }else if(op==='restore'||op==='backup'){
      if(actor.role!=='admin')throw Error('没有操作权限')
      const {logs,members,snapshot,...business}=s
      if(op==='restore'){
       const row=db.prepare('SELECT payload FROM snapshots WHERE id=?').get(a.snapshotId)
       if(!row)throw Error('找不到快照')
       Object.assign(s,JSON.parse(row.payload));set('epoch',randomUUID())
      }
      db.prepare('INSERT INTO snapshots(stamp,payload) VALUES(?,?)').run(Date.now(),JSON.stringify(business))
      s.logs.unshift({name:actor.name,op,time:Date.now()})
     }else view=act(s,uid,a)
     log(uid,op,a.id,'ok')
     db.prepare('INSERT INTO receipts VALUES (?,?,?)').run(uid,key,hash)
     save(s,old)
    }
   }
   view=view||act(s,uid,{op:'read'})
   view.rev=Number(meta('rev'));view.epoch=meta('epoch')
   if(actor.role==='admin'){
    view.pending=db.prepare("SELECT uid,name,role,stamp FROM applications WHERE state='pending' ORDER BY stamp").all()
    view.snapshots=db.prepare('SELECT id,stamp FROM snapshots ORDER BY id DESC').all()
    view.logs=db.prepare('SELECT actor AS name,action AS op,target,stamp AS time,result FROM audit ORDER BY seq DESC LIMIT 100').all()
   }
   return view
  })
 }
 return {change,reapply,reason:uid=>meta('reason:'+uid),settle,request,register,status,initialized,account,log,revision:()=>Number(meta("rev")),close:()=>db.close(),integrity:()=>db.prepare('PRAGMA quick_check').get().quick_check}
}
module.exports={database}
