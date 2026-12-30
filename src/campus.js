const DISTRICTS = {
  buildings:['OSM建筑轮廓','#907d68'], grounds:['OSM场地要素','#65896c'],
  culture:['名称已查证','#ad8551'], dining:['名称已查证','#b47d59'],
  sport:['名称已查证','#688873'], service:['名称已查证','#7c86a0'], residence:['名称已查证','#a7675c'],
  gates:['校门入口','#b47745'], roads:['校外命名道路','#788477']
};
const rect=(w,d)=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
function footprint(id,name,district,outline,kind,extra={}){
  const xs=outline.map(p=>p[0]),zs=outline.map(p=>p[1]);
  return {id,name,district,outline,kind,x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,w:Math.max(...xs)-Math.min(...xs),d:Math.max(...zs)-Math.min(...zs),h:kind==='osm-building'?3.4:.1,angle:0,located:true,known:false,...extra};
}
const BUILDINGS=OSM_BUILDINGS.map((b,i)=>footprint(`building-${b.id}`,`建筑轮廓 ${String(i+1).padStart(2,'0')}`,'buildings',b.outline,'osm-building',{osmId:b.id,note:'建筑轮廓来自 OpenStreetMap；白灰立面、蓝灰玻璃、窗格分格与入口雨棚是本校公开实景图启发的视觉细节，楼名、层数与逐栋立面仍未核验。'}));
const GROUNDS=OSM_AREAS.map((a,i)=>{
  const type=a.type==='pitch'?(a.sport==='soccer'?'足球场地':a.sport==='basketball'?'篮球场地':a.sport==='tennis'?'网球场地':'运动场地'):a.type==='stadium'?'体育场轮廓':'绿地轮廓';
  return footprint(`area-${a.id}`,`${type} · OSM ${String(i+1).padStart(2,'0')}`,'grounds',a.outline,'osm-area',{osmId:a.id,osmType:a.type,sport:a.sport,note:`OpenStreetMap 标注为${type}；不代表校方正式名称。`});
});
const SITES=[...BUILDINGS,...GROUNDS];
const CATALOG=[
  {id:'catalog-library',name:'图书馆',district:'culture',photo:0},
  {id:'catalog-square',name:'诚信广场',district:'culture'},
  {id:'catalog-avenue',name:'金融大道',district:'culture'},
  {id:'catalog-main',name:'综合楼',district:'service'},
  {id:'catalog-canteen-1',name:'第一食堂',district:'dining'},
  {id:'catalog-canteen-2',name:'第二食堂',district:'dining'},
  {id:'catalog-gym',name:'第二体育馆',district:'sport'},
  {id:'catalog-dorm-9',name:'第九学生公寓',district:'residence'}
].map(p=>({...p,located:false,known:true,kind:'catalog',note:'名称可由公开资料核对；当前开放地图没有把该名称绑定到具体建筑，位置待校方地图或实地资料核实。'}));
const LANDMARKS=['area-1180650603','area-1180650602','area-1180650565','area-1180650564','area-1180650543'];
const GATES=CAMPUS_GATES.map(g=>({...g,district:'gates',x:g.position[0],z:g.position[1],w:4,d:4,known:true}));
function roadPlace(r,kind='osm-external-road'){
  const p=r.path[Math.floor(r.path.length/2)]||r.path[0],xs=r.path.map(a=>a[0]),zs=r.path.map(a=>a[1]);
  return {...r,district:'roads',kind,x:p[0],z:p[1],w:Math.max(...xs)-Math.min(...xs),d:Math.max(...zs)-Math.min(...zs),known:kind==='pending-road'};
}
const EXTERNAL_ROADS=OSM_EXTERNAL_ROADS.map(r=>roadPlace(r));
const PENDING_ROAD_PLACES=PENDING_ROADS.map(r=>roadPlace(r,'pending-road'));
const DIRECTORY=[...SITES,...CATALOG,...GATES,...EXTERNAL_ROADS,...PENDING_ROAD_PLACES];
const places=new Map(DIRECTORY.map(s=>[s.id,s]));
const photoLabels=['校园建筑群参考','广场与红顶楼群参考','玻璃幕墙楼体参考','校园庭院参考','室内中庭参考','体育场参考','校园建筑远景参考','实验/计算机空间参考'];
const photoReference={source:'中国高校之窗校园图集',url:'https://www.gx211.cn/news/20240306/n17096892176293.html',officialGallery:'https://zs.hrbfu.edu.cn/xyfc.htm',note:'照片仅用于色彩、窗格节奏、入口雨棚、玻璃中庭和运动场标线参考，不代表逐栋贴图或建筑名称对应。'};
function insidePolygon(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
