const fs=require('fs')
const read=p=>fs.readFileSync(p,'utf8'),asset=p=>fs.readFileSync('miniprogram/assets/'+p,'base64')
for(const target of ['classroom','lab'])for(const m of ['labs','cases','catalog','core'])fs.copyFileSync('miniprogram/'+m+'.js','cloudfunctions/'+target+'/'+m+'.js')
let portal="const mods={},require=s=>mods[s];"
for(const m of ['labs','scene','ui'])portal+="mods['./"+m+"']=(()=>{const module={};"+read('miniprogram/'+m+'.js')+";return module.exports})();"
portal+="function noop(){};"
const videos={}
for(let i=0;i<10;i++)videos['/assets/unit'+i+'.mp4']='data:video/mp4;base64,'+asset('unit'+i+'.mp4')
portal+='const ui=mods["./ui"],videos='+JSON.stringify(videos)+';'

const template=read('tools/web.html').replace('/*desktop*/',()=>read('tools/desktop.css')+read('tools/auth.css')).replace('/*connect*/',()=>read('tools/connect.js'))
const html=template.replace('/*theme*/',()=>read('miniprogram/pages/home/index.wxss')).replace('/*modules*/',()=>portal).replaceAll('ORBIT_DATA',asset('orbit.png'))
fs.writeFileSync('server/portal.html',html)
fs.copyFileSync('tools/entry.html','星轨实验室.html')
