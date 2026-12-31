// 在同一个坐标系中安排节点与边，供小程序和浏览器渲染。
module.exports=function layout(cur){
 const {values,edges,hot}=cur,parts=[]
 function part(kind,label,x,y,css=''){parts.push({kind,label:String(label),css:'left:'+x+'px;top:'+y+'px;'+css})}
 const color=i=>hot.includes(i)?'#ff9259':'#506de5'
 if(edges){
  const coords=edges[0].length===3?[[150,24],[42,94],[258,94],[150,168]]:[[150,24],[80,90],[220,90],[38,166],[111,166],[189,166],[262,166]]
  for(const [u,v,w] of edges){
   const [x,y]=coords[u],[a,b]=coords[v],dx=a-x,dy=b-y
   part('edge','',x,y,'width:'+Math.sqrt(dx*dx+dy*dy)+'px;transform:rotate('+Math.atan2(dy,dx)+'rad);')
   if(w!==undefined)part('weight',w,(x+a)/2,(y+b)/2)
  }
  values.forEach((v,i)=>part('vertex',v,...coords[i],'background:'+color(i)))
 }else{
  const gap=286/values.length,max=Math.max(1,...values.filter(Number.isFinite))
  if(!values.length)part('weight','空',150,90)
  values.forEach((v,i)=>{const x=7+gap*(i+.5),h=34+(typeof v==='number'?v/max*95:0)
   part('stick',v,x,151-h,'height:'+h+'px;width:'+Math.min(42,gap*.84)+'px;background:'+color(i));part('index',i,x,170)})
 }
 return parts
}
