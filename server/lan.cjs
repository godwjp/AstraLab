const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
function config(){
 const dir=path.join(process.env.LOCALAPPDATA||os.homedir(),'AstraLab33')
 const {address,hostname}=JSON.parse(fs.readFileSync(path.join(dir,'lan.json'),'utf8'))
 const iface=Object.values(os.networkInterfaces()).flat().find(x=>x.address===address&&x.family==='IPv4'&&!x.internal)
 if(!iface||!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)||!/^[-a-zA-Z0-9.]+$/.test(hostname))throw Error('Check lan.json')
 const ip=s=>s.split('.').reduce((p,v)=>(p<<8)|Number(v),0)
 const allowed=client=>(ip(address)&ip(iface.netmask))===(ip(client)&ip(iface.netmask))
 return {address,port:38135,host:hostname+':38135',allowed,options:{key:fs.readFileSync(path.join(dir,'key.pem')),cert:fs.readFileSync(path.join(dir,'cert.pem'))}}
}
module.exports={config}
