const {client,key}=require('../../ui')
const {apiBase,cloudEnv}=require('../../settings')
Page({
 data:{nodes:[],entry:'student',entries:[{role:'student',title:'学生'},{role:'teacher',title:'教师'},{role:'admin',title:'管理员'}],logged:false,registering:false,blank:''},
 onLoad(){this.form={};this.seq=0;
 if(cloudEnv&&!apiBase){
  this.setData({authMsg:'正在连接教学云服务…'})
  this.request('/health',{}).then(r=>{
   if(wx.getDeviceInfo && wx.getDeviceInfo().platform==='devtools'&&r.isOwner&&typeof r.activeAdmins==='number'&&!this.data.logged&&!this.data.registering&&!this.data.loading){
    this.setData({authMsg:'云服务已连接 · 已启用管理员 '+r.activeAdmins+' · '+(r.signedIn?'当前微信有有效管理员会话':'当前微信无有效管理员会话')})
    return
   }
   if(!this.data.logged&&!this.data.registering&&!this.data.loading)
    this.setData({authMsg:r.isOwner&&r.activeAdmins===0?'云服务已连接 · 请在管理员端注册首位管理员':'云服务已连接'})
  }).catch(()=>this.setData({authMsg:'暂时无法连接教学云服务，请稍后重试'}))
 }
 if(!apiBase&&!cloudEnv)this.setData({authMsg:wx.getAccountInfoSync().miniProgram.appId==='YOUR_APPID'?'正式账号已连接，等待配置教学服务。':'请切换到星轨实验室正式 AppID。'})},
 selectEntry(e){this.setData({entry:e.currentTarget.dataset.role,authMsg:''})},
 authInput(e){this.form[e.currentTarget.dataset.key]=e.detail.value},
 switchAuth(){this.form={};this.setData({registering:!this.data.registering,authMsg:'',userId:'',blank:''})},
 request(route,data){
  if(cloudEnv&&!apiBase){
   if(!this.cloudReady){
    if(!wx.cloud) return Promise.reject(Error('请升级微信后重试'))
    wx.cloud.init({env:cloudEnv,traceUser:false})
    this.cloudReady=true
   }
   const requestId=Date.now()+'-'+(++this.seq)+'-'+Math.random().toString(36).slice(2)+'-wx'
   return wx.cloud.callFunction({name:'classroom',data:{route,data,sid:this.sid||'',requestId}})
    .catch(()=>{throw Error('无法连接教学云服务，请检查网络或云环境')})
    .then(({result:r})=>{
     if(!r||!r.data) throw Error('教学云服务响应异常')
     if(r.statusCode===401&&this.data.logged)this.clearLogin()
     if(r.statusCode!==200)throw Error(r.data.error||'操作未完成')
     return r.data
    })
  }
  if(!apiBase.startsWith('https://'))return Promise.reject(Error('请配置 HTTPS 账号服务'))
  const header={'Content-Type':'application/json','X-Astra-Client':'miniprogram','Authorization':this.sid||'','Idempotency-Key':Date.now()+'-'+(++this.seq)+'-'+Math.random().toString(36).slice(2)+'-wx'}
  return new Promise((ok,no)=>wx.request({url:apiBase+route,method:'POST',header,data,success:r=>{
   if(r.statusCode===401&&this.data.logged)this.clearLogin()
   if(r.statusCode!==200)return no(Error(r.data.error||'请求失败'))
   ok(r.data)
  },fail:()=>no(Error('请检查服务地址与网络'))}))
 },
 async authenticate(){
  if(this.data.loading)return
  this.seq=0
  this.setData({loading:true})
  try{
   const registering=this.data.registering,{name,uid,password,confirm}=this.form
   if(registering&&password!==confirm)throw Error('两次密码不一致')
   const r=await this.request(registering?'/register':'/login',{role:this.data.entry,name,uid,password})
   this.form={uid}
   if(registering){this.setData({registering:false,userId:uid,blank:'',authMsg:r.state==='active'?'注册成功，请登录':'请等待管理员审核'});return}
   this.sid=r.id;this.setData({logged:true,authMsg:''});this.startApp()
  }catch(e){this.setData({authMsg:e.message})}finally{this.setData({loading:false})}
 },
 clearLogin(){this.ui?.stop();this.sid=null;this.form={};this.setData({logged:false,nodes:[],userId:'',blank:''})},
 async signOut(){try{await this.request('/logout',{})}finally{this.clearLogin()}},
 startApp(){
  let rev,epoch
  this.ui=client({
   server:true,
   toast:title=>wx.showToast({title,icon:'none'}),
   draft:(k,v)=>v===undefined?wx.getStorageSync(key+k):wx.setStorageSync(key+k,v),
   export:csv=>wx.getFileSystemManager().writeFile({filePath:wx.env.USER_DATA_PATH+'/scores.csv',data:csv,encoding:'utf8',success:()=>wx.showModal({title:'成绩已导出至小程序目录',content:'是否将 CSV 文本复制到剪贴板？',success:r=>{if(r.confirm)wx.setClipboardData({data:csv})}}),fail:()=>wx.showToast({title:'保存失败',icon:'none'})}),
   upload:cb=>wx.chooseMessageFile({count:1,type:'file',extension:['txt'],success:r=>{
    if(r.tempFiles[0].size<=20000)wx.getFileSystemManager().readFile({filePath:r.tempFiles[0].path,encoding:'utf8',success:f=>cb(f.data)})
   }}),
   show:v=>this.setData(v,()=>v.reset&&wx.pageScrollTo({scrollTop:0,duration:0})),
   remote:async a=>{const v=await this.request('/api',{...a,rev,epoch});rev=v.rev;epoch=v.epoch;return v}
  })
  this.ui.start()
 },
 onHide(){this.ui?.stop()},
 onUnload(){this.ui?.stop()},
 tap(e){this.ui.tap(e.currentTarget.dataset.key)},
 input(e){this.ui.input(e.currentTarget.dataset.key,e.detail.value)}
})
