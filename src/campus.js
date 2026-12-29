// Local design coordinates, not survey data. Positive Z is up in the plan.
const DISTRICTS = {
  culture:['校园中心','#b58343'], academic:['教学科研','#648599'],
  residence:['学生公寓','#aa665b'], dining:['生活服务','#bb875b'],
  sport:['运动场馆','#6a8b73'], service:['行政服务','#818aa6'], gate:['校门与服务','#848779']
};
const CAMPUS_BOUNDS = [-170,-148,167,151];
const ROADS = [
  {p:[[48,-144],[48,144]],w:11}, {p:[[-158,-43],[158,-43]],w:7},
  {p:[[-156,66],[159,66]],w:7}, {p:[[-55,-141],[-55,141]],w:5},
  {p:[[110,-141],[110,141]],w:5}, {p:[[-157,-44],[-157,129]],w:4}
];
const WALKS = [
  [[0,-11],[0,62]], [[-53,34],[48,34]], [[-146,68],[-146,139]],
  [[-67,68],[-67,139]], [[-149,-137],[-66,-137]], [[48,-122],[151,-122]],
  [[50,90],[148,90]], [[-144,-36],[-70,-36]]
];
const rect = (w,d) => [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
const wing = (w,d) => [[-w*.5,-d*.43],[w*.5,-d*.43],[w*.5,d*.16],[w*.22,d*.16],[w*.22,d*.53],[-w*.22,d*.53],[-w*.22,d*.16],[-w*.5,d*.16]];
const court = (w,d) => [[-w*.5,-d*.5],[w*.5,-d*.5],[w*.5,d*.5],[w*.21,d*.5],[w*.21,-d*.06],[-w*.21,-d*.06],[-w*.21,d*.5],[-w*.5,d*.5]];
const chamfer = (w,d) => [[-w*.38,-d*.5],[w*.38,-d*.5],[w*.5,-d*.28],[w*.5,d*.28],[w*.38,d*.5],[-w*.38,d*.5],[-w*.5,d*.28],[-w*.5,-d*.28]];
function site(id,name,district,x,z,w,d,h,kind='flat',options={}){
  const {angle=0,shape=rect,known=false,note='',photo=null,entry=null,view=null}=options;
  const outline=shape(w,d).map(([u,v])=>[x+u*Math.cos(angle)+v*Math.sin(angle),z-u*Math.sin(angle)+v*Math.cos(angle)]);
  return {id,name,district,x,z,w,d,h,kind,angle,outline,known,note,photo,entry,view};
}
const SITES = [
  site('library','图书馆','culture',0,-23,76,23,19,'library',{shape:wing,known:true,photo:0,entry:[-9,15],view:[-.34,.27,74],note:'沿宽台阶看向拱形玻璃中庭，石材翼楼由竖向窗带和深窗肋组成。'}),
  site('square','诚信广场','culture',0,36,35,32,1,'plaza',{shape:chamfer,known:true,photo:1,entry:[-15,44],view:[-.81,.39,69],note:'沿广场中轴望向图书馆。从这里可以转入金融大道。'}),
  site('teaching','教学楼','academic',77,16,63,18,18,'tower',{angle:-Math.PI/2,shape:court,photo:4,entry:[54,14],view:[-1.11,.28,75],note:'参考校园实拍的暖色立面与红顶塔楼，位置及构造为示意。'}),
  ...[
    ['east-1','东一',132,19,29,19,15,'court'],['east-2','东二',135,49,26,17,13,'terrace'],
    ['east-3','东三',134,-17,30,17,15,'wing'],['east-4','东四',78,-28,26,17,14,'terrace'],
    ['south-1','南一',78,-78,33,23,17,'court'],['south-2','南二',136,-86,32,21,15,'wing'],
    ['north-1','北一',83,90,31,20,16,'terrace'],['north-2','北二',137,116,29,20,14,'court']
  ].map(([id,n,x,z,w,d,h,kind])=>site(id,`教学科研楼·${n}`,'academic',x,z,w,d,h,kind,{shape:kind==='court'?court:kind==='wing'?wing:rect})),
  site('canteen-1','第一食堂','dining',-28,-71,34,21,12,'terrace',{known:true,shape:chamfer}),
  site('canteen-2','第二食堂','dining',-34,87,28,21,12,'wing',{known:true,shape:wing}),
  site('gym','第二体育馆','sport',4,-117,51,29,13,'vault',{known:true,shape:chamfer}),
  site('admin','综合楼','service',14,98,36,24,17,'court',{known:true,shape:court}),
  site('student-service','学生服务楼·示意','service',-30,120,31,20,12,'terrace',{shape:wing}),
  site('sports-school','体育教学楼·示意','sport',-43,-131,26,17,11,'terrace'),
  site('gate-east','校门服务点·东侧','gate',68,136,18,11,6,'gable'),
  site('gate-north','校门服务点·西侧','gate',33,136,16,10,6,'gable'),
  ...Array.from({length:18},(_,i)=>{
    const n=i+1,row=Math.floor(i/3),col=i%3,x=[-136,-105,-76][col]+(row%2)*2,z=[81,106,131,-61,-89,-117][row];
    return site(`dorm-${n}`,n===9?'第九学生公寓':`学生公寓·示意${String(n).padStart(2,'0')}`,'residence',x,z,22+(n%3)*1.5,12,16+(n%4)*1.5,n%3===0?'gable':'residence',{
      known:n===9,shape:n%4===0?chamfer:rect, angle:n%4===1?Math.PI/12:0
    });
  }),
  site('field','运动场','sport',-111,9,77,91,0,'track',{shape:chamfer,known:true,photo:3,entry:[-72,46],view:[-.57,.63,106],note:'从高处俯看跑道与内场，或切到地面沿场边漫游。'})
];
const AVENUE=site('avenue','金融大道','culture',48,22,10,56,0,'route',{known:true,photo:2,entry:[42,60],view:[.03,.31,94],note:'校园主轴的体验视角。道路与楼宇之间的距离不用于实际导航。'});
const LANDMARKS=['library','square','avenue','field','teaching'];
const places=new Map([...SITES,AVENUE].map(s=>[s.id,s]));
const photoLabels=['图书馆','广场与红顶楼群','校园建筑群','运动场','柱廊建筑','室内中庭','庭院','自习空间'];

function insidePolygon(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}
