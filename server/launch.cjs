const http=require('node:http')
const base='http://127.0.0.1:38134'
function start(){
 const p=require('node:child_process').spawn(process.execPath,[require.resolve('./main.cjs'),'--browser'],{stdio:'inherit'})
 p.on('exit',c=>process.exitCode=c??1)
}
const req=http.get(base+'/status',r=>{
 let str='';r.on('data',x=>str+=x)
 r.on('end',()=>{
  try{
   const s=JSON.parse(str)
   if(s.local===true&&typeof s.initialized==='boolean'){
    require('node:child_process').execFile('explorer.exe',[base+(s.initialized?'/student':'/admin#register')]);return
   }
  }catch{}
  console.error('Another application is using port 38134.');process.exitCode=1
 })
})
req.setTimeout(3000,()=>req.destroy())
req.on('error',start)
