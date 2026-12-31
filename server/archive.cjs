const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite')
function check(file){
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Archive integrity check failed')
  for(const table of ['accounts','metadata','audit','snapshots','reports','members'])db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get()
  if(!db.prepare("SELECT 1 FROM accounts WHERE uid=(SELECT value FROM metadata WHERE key='owner')").get())throw Error('Administrator missing')
 }finally{db.close()}
}
function archive(file,forced=false){
 if(!fs.existsSync(file))return
 const folder=path.join(path.dirname(file),'archives')
 fs.mkdirSync(folder,{recursive:true})
 const now=new Date().toISOString().replace(/[:.]/g,'-')
 const target=path.join(folder,(forced?'manual-'+now:'startup-'+now.slice(0,10))+'.db')
 if(fs.existsSync(target))return
 const db=new DatabaseSync(file)
 try{
  if(!db.prepare("SELECT 1 FROM accounts WHERE uid=(SELECT value FROM metadata WHERE key='owner')").get())return
  db.prepare('VACUUM INTO ?').run(target+'.partial')
 }finally{db.close()}
 check(target+'.partial')
 fs.renameSync(target+'.partial',target)
 return target
}
module.exports={archive,check}
if(require.main===module){
 const file=path.join(process.env.LOCALAPPDATA||require('node:os').homedir(),'AstraLab33','class.db')
 console.log(archive(file,true)?'Verified archive created in AstraLab33/archives.':'No initialized database found.')
}
