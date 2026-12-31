// 每次变换保存独立快照。图和树的高亮节点表示当前访问位置。
const topics=[
 ['冒泡排序','比较相邻元素，左大右小才交换。每轮将最大值移到右端。','O(n²)','等值元素不交换，保持稳定','已排序数组仍比较 n(n−1)/2 次','逆序输入的交换次数达到最大'],
 ['快速排序','末元素作基准。将较小值移到左段，基准归位后分别处理两侧。','平均 O(n log n)，最坏 O(n²)','基准的最终下标划分两段','升序输入配合末尾基准会产生极端不平衡','相等元素较多时可改用三路划分'],
 ['归并排序','递归平分区间，再从两个有序子段中取较小值。相等时先取左段。','O(n log n)','合并两个有序段只需线性扫描','合并两个有序成绩表时只比较两表首项','相同成绩先取左表可以保留原始顺序'],
 ['二分查找','先排序，维护闭区间。取下中点，排除不可能包含目标的半区。','查询 O(log n)，预排序 O(n log n)','未命中时左界超过右界','在偶数序列中查找奇数会以区间为空结束','重复值存在时普通二分未必返回首个匹配'],
 ['栈与队列','从左到右加入元素。栈从右侧弹出，队列从左侧取出。','单次栈操作 O(1)，数组移首 O(n)','栈后进先出，队列先进先出','编辑器撤销操作应先撤销最近一次修改','打印任务按到达顺序处理时使用队列'],
 ['单链表','维护头节点和 next 指针。在中间位置插入节点，再删除指定位置的节点。','按位置定位 O(n)，已知前驱改链 O(1)','删除时让前驱跳过目标','头插时新节点先指向原头，再更新头指针','移除尾节点后前驱的 next 应为空'],
 ['二叉树遍历','按层序填充完全二叉树。分别在访问左右子树前、中、后输出根节点。','O(n)','前序根在前，中序根居中，后序根在后','前序适合先处理父目录再进入子目录','删除目录时应先按后序处理所有子项'],
 ['图的遍历','将输入作为节点标签。沿二叉树边并补一条 2–3 边，按编号升序访问邻居。','邻接表 O(V + E)','访问标记阻止回路重复入队','广度优先按层找到无权网络的最少边数','深度优先在无路可走时退回上一分支'],
 ['最短路径','输入五个非负边权，依次对应 AB、AC、BC、BD、CD。每轮选距离最小的未确定点并松弛。','朴素选点 O(V²)','非负边权保证确定的距离不会再缩短','直达路线费用高时中转可能更便宜','两条等长最短路径可以只保留首个前驱'],
 ['哈希表','表长为 7，起点为键除以 7 的余数。发生冲突时向后线性探测并循环回绕。','低负载平均 O(1)，最坏 O(n)','不同键可以有相同的初始槽位','键 1 和 8 冲突，后者依次寻找后继空槽','键 6 和 13 冲突，后者从槽 6 回到槽 0']
]
const defaults=['5 2 4 1 3','6 1 4 2 5 3','6 2 4 3 1','1 3 5 7 9','4 2 7','1 3 5 7','1 2 3 4 5 6 7','1 2 3 4 5 6','4 1 2 3 8','1 8 15 6 13']
const modes=[[],[],[],[],['栈','队列'],[],['前序','中序','后序'],['BFS','DFS'],[],[]]
function trace(k,raw=defaults[k],mode=0,target=3){
 const a=raw.trim().split(/[，,\s]+/).map(Number),n=a.length,out=[]
 if(!raw.trim()||n<2||n>7||a.some(x=>!Number.isInteger(x)||x<0||x>99)||k===8&&n!==5||k===7&&n<3)throw Error('输入 2–7 个 0 至 99 的整数，图至少 3 个，最短路径恰好 5 个')
 if(!Number.isInteger(target)||target<0||target>99)throw Error('目标应为 0 至 99 的整数')
 const snap=(msg,values=a,hot=[],extra={})=>out.push({msg,values:values.slice(),hot,...extra})
 const swap=(i,j)=>{const t=a[i];a[i]=a[j];a[j]=t}
 if(k<4)snap('原始序列')
 if(k===0){
  for(let m=n-1;m>0;m--)for(let i=0;i<m;i++){
   const x=a[i],y=a[i+1];if(x>y)swap(i,i+1)
   snap(x+(x>y?' > ':' ≤ ')+y+(x>y?'　交换':'　保持'),a,[i,i+1])
  }
 }
 if(k===1){
  function sort(l,r){
   if(l>=r)return
   const pivot=a[r];let p=l
   snap('分区 '+(l+1)+' 至 '+(r+1)+'，基准 '+pivot,a,[r])
   for(let j=l;j<r;j++){const x=a[j];if(x<pivot)swap(p++,j);snap(x+(x<pivot?' 移入左区':' 留在右区'),a,[j,r])}
   swap(p,r);snap('基准 '+pivot+' 归位',a,[p]);sort(l,p-1);sort(p+1,r)
  }sort(0,n-1)
 }
 if(k===2){
  function sort(l,r){
   if(r-l<2)return
   const m=(l+r)>>1
   snap('拆分 '+a.slice(l,m).join(' ')+' ｜ '+a.slice(m,r).join(' '),a,[l,m])
   sort(l,m);sort(m,r)
   let i=l,j=m;const b=[]
   while(i<m||j<r)b.push(j===r||i<m&&a[i]<=a[j]?a[i++]:a[j++])
   a.splice(l,b.length,...b);snap('合并 '+b.join(' '),a,b.map((_,i)=>i+l))
  }sort(0,n)
 }
 if(k<3)snap('排序完成')
 if(k===3){
  a.sort((x,y)=>x-y);let l=0,r=n-1
  while(l<=r){const m=(l+r)>>1;snap('区间 ['+l+', '+r+']，中点值 '+a[m]+'，目标 '+target,a,[m])
   if(a[m]===target){snap('命中下标 '+m,a,[m]);return out}
   if(a[m]<target)l=m+1;else r=m-1
  }snap('区间为空，目标不存在')
 }
 if(k===4){let b=[];for(const x of a){b.push(x);snap('加入 '+x,b,[b.length-1])}
  while(b.length){const v=mode?b.shift():b.pop();snap((mode?'出队 ':'弹栈 ')+v,b)}}
 if(k===5){
  const head={};let p=head
  for(const x of a){p.next={x};p=p.next}
  function list(msg){let b=[],q=head;while(q.next){q=q.next;b.push(q.x)}snap(msg+'　'+b.join(' → ')+' → ∅',b)}
  list('初始');p=head;for(let i=0;i<Math.floor(n/2);i++)p=p.next
  p.next={x:target,next:p.next};list('插入 '+target);p.next.next=p.next.next.next;list('删除插入点的后继')
 }
 if(k===6||k===7){
  const edges=[],seen=[],adj=a.map(()=>[])
  function edge(i,j){edges.push([i,j]);adj[i].push(j);adj[j].push(i)}
  for(let i=1;i<n;i++)edge((i-1)>>1,i)
  if(k===7)edge(1,2)
  adj.forEach(v=>v.sort((x,y)=>x-y))
  function visit(i){seen.push(i);snap((modes[k][mode])+'　'+seen.map(j=>a[j]).join(' → '),a,[i],{edges})}
  function tree(i){if(i>=n)return;if(mode===0)visit(i);tree(i*2+1);if(mode===1)visit(i);tree(i*2+2);if(mode===2)visit(i)}
  function dfs(i){visit(i);adj[i].forEach(j=>{if(!seen.includes(j))dfs(j)})}
  if(k===6)tree(0);else if(mode)dfs(0);else{let q=[0];while(q.length){const i=q.shift();visit(i);for(const j of adj[i])if(!seen.includes(j)&&!q.includes(j))q.push(j)}}
 }
 if(k===8){
  const edges=[[0,1],[0,2],[1,2],[1,3],[2,3]].map(([i,j],z)=>[i,j,a[z]])
  const d=[0,Infinity,Infinity,Infinity],via=[-1],done=[],names=['A','B','C','D']
  function step(msg,hot){snap(msg,names.map((x,i)=>x+' '+(isFinite(d[i])?d[i]:'∞')),hot,{edges})}
  for(let z=0;z<4;z++){
   let u=-1;for(let i=0;i<4;i++)if(!done.includes(i)&&(u<0||d[i]<d[u]))u=i
   done.push(u);step('确定 '+names[u]+' 的距离 '+d[u],[u])
   for(const [x,y,w] of edges){if(x!==u&&y!==u)continue;const v=x===u?y:x
    if(d[v]>d[u]+w){d[v]=d[u]+w;via[v]=u;step(names[u]+' → '+names[v]+' 更新为 '+d[v],[u,v])}}
  }
  const path=[];for(let i=3;i>=0;i=via[i])path.unshift(i)
  step(path.map(i=>names[i]).join(' → ')+'　最短距离 '+d[3],path)
 }
 if(k===9){
  const b=Array(7).fill('·')
  for(const x of a){let i=x%7;while(b[i]!=='·'&&b[i]!==x){snap('槽 '+i+' 冲突，继续探测',b,[i]);i=(i+1)%7}
   const same=b[i]===x;b[i]=x;snap(x+(same?' 已存在于槽 ':' 放入槽 ')+i,b,[i])}
 }
 return out
}
module.exports={topics,trace,defaults,modes}
