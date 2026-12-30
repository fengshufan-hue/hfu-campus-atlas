const $=q=>document.querySelector(q);
const app=$('#app'),canvas=$('#v'),atlas=$('#atlas'),panel=$('#explorer'),modal=$('#modal');
const modeButtons=[...document.querySelectorAll('[data-mode]')];
const state={mode:'air',selected:null,all:false,district:'all',query:'',winter:false,ready:false};
const modeCopy={air:['三维总览','拖动旋转 · 滚轮缩放 · 点选地图要素'],map:['二维总图','拖动平移 · 滚轮或双指缩放'],walk:['步行漫游','WASD / 摇杆移动 · 拖动转向']};
let scene=null, mapView=null, galleryIndex=0, returnFocus=null;

function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function placeStatus(s){
  if(!s)return '公开地图轮廓';
  if(s.kind==='gate')return ' · 落点待核';
  if(s.kind==='osm-external-road')return ' · OSM命名道路';
  if(s.kind==='pending-road')return ' · 用户提示 · 待核';
  if(s.located&&s.kind==='osm-building')return ' · 楼高示意';
  if(s.located&&s.kind==='osm-area')return ' · OSM轮廓';
  return s.located?'':' · 位置待核';
}
function searchResults(){
  const q=state.query.trim().toLowerCase();
  const all=DIRECTORY,pool=q?all:state.all?all:LANDMARKS.map(id=>places.get(id));
  return pool.filter(s=>(state.district==='all'||s.district===state.district)&&(!q||`${s.name} ${DISTRICTS[s.district]?.[0]||''}`.toLowerCase().includes(q)));
}
function renderList(){
  const search=Boolean(state.query.trim()),entries=searchResults(),list=$('#maplist');
  $('#highlights').setAttribute('aria-pressed',String(!state.all));$('#source').setAttribute('aria-pressed',String(state.all));
  $('#source').lastElementChild.textContent=String(DIRECTORY.length);
  $('#mapfilters').hidden=!(state.all||search);
  for(const b of $('#mapfilters').children)b.setAttribute('aria-pressed',String(b.dataset.district===state.district));
  $('#list-label').textContent=search?'搜索结果':state.all?'全校条目':'已标注地图要素';
  $('#mapcount').textContent=`${entries.length} 个点位`;
  const fragment=document.createDocumentFragment();
  for(const s of entries){
    const b=node('button','place');b.type='button';b.dataset.place=s.id;b.setAttribute('aria-current',String(state.selected===s.id));
    if(s.photo!==null&&s.photo!==undefined){const img=node('img','thumb');img.src=photos[s.photo];img.alt='';b.append(img);}
    else {const dot=node('span','district-dot');dot.style.setProperty('--district',DISTRICTS[s.district]?.[1]||'#788477');b.append(dot);}
    const meta=node('span'),status=placeStatus(s);
    meta.append(node('b',null,s.name),node('small',null,(DISTRICTS[s.district]?.[0]||'地图要素')+status));
    b.append(meta,node('span','arr','›'));fragment.append(b);
  }
  if(!entries.length)fragment.append(node('p','empty','未找到匹配点位，试试楼名或分区。'));
  list.replaceChildren(fragment);
  mapView?.decorate(search||state.district!=='all'?new Set(entries.map(s=>s.id)):null,state.selected);
}
function syncSelection(){
  for(const row of $('#maplist').querySelectorAll('[data-place]'))row.setAttribute('aria-current',String(row.dataset.place===state.selected));
  mapView?.select(state.selected);
}
function renderDetail(){
  const box=$('#detail'),s=places.get(state.selected),meta=node('div','meta'),actions=node('div','actions');
  const flag=s?.kind==='gate'?'公开门名':s?.kind==='pending-road'?'用户提示':s?.kind==='osm-external-road'?'OSM道路':s?(s.located?'OSM地图要素':'名称已查证'):'公开地图轮廓';
  meta.append(node('span','flag',flag),node('span',null,s?(DISTRICTS[s.district]?.[0]||'地图要素'):`${BUILDINGS.length} 栋未命名轮廓 · ${CATALOG.length} 个位置待核名称`));
  const title=node('h3',null,s?.name||'哈尔滨金融学院');
   const description=node('p',null,s?.note||'校园边界、已标注建筑与道路轮廓来自 OpenStreetMap；窗格、玻璃、入口和运动场标线参考本校公开实景图，楼高与立面仍是视觉示意，目录名称暂未与地图坐标对应。');
  const act=(id,text,fn,primary=false)=>{const b=node('button',primary?'primary':null,text);b.id=id;b.onclick=fn;actions.append(b);return b;};
   if(state.mode==='map')act('fly',s?.located?'在 3D 中查看':s?'位置待校核':'回到 3D 鸟瞰',()=>setMode('air',{overview:!s?.located}),true).disabled=!scene||Boolean(s&&!s.located);
  else if(state.mode==='walk')act('enter','返回鸟瞰',()=>setMode('air'),true);
  else if(s?.located)act('enter','步行到这里',()=>setMode('walk'),true).disabled=!scene;
  else if(s)act('enter','位置待校核',()=>{},true).disabled=true;
  else act('start-tour','查看地图轮廓',()=>select(LANDMARKS[0]),true).disabled=!scene;
  if(s?.photo!==null&&s?.photo!==undefined)act('photo','校园实拍',()=>gallery(s.photo));
  else if(!s)act('photo','校园实拍',()=>gallery(0));
  box.replaceChildren(meta,title,description,actions);
}
function setSheet(open){panel.classList.toggle('open',open);$('#sheet').setAttribute('aria-expanded',String(open));$('#sheet').textContent=open?'收起':'点位';}
function setMode(mode,{overview=false}={}){
  if(mode!=='map'&&!scene&&state.ready)mode='map';
  state.mode=mode;app.dataset.mode=mode;
  modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  const inMap=mode==='map', walking=mode==='walk';
  atlas.hidden=!inMap;canvas.hidden=inMap||(!scene&&state.ready);$('#fallback').hidden=Boolean(scene)||inMap||!state.ready;
  $('#joy').hidden=!walking;$('#weather').disabled=inMap||!scene;$('#plus').disabled=walking;$('#minus').disabled=walking;
  $('#scene-label').textContent=mode!=='map'&&state.selected?places.get(state.selected)?.name:modeCopy[mode][0];
  $('#hint').textContent=modeCopy[mode][1];
  if(inMap){scene?.setVisible(false);if(!mapView)mapView=createAtlas(atlas,select);mapView.ensureSelection(places.get(state.selected));}
  else{
    const s=places.get(state.selected);scene?.setVisible(true);
    if(walking&&(!s||!s.located)){state.selected=null;scene?.startWalk();}
    else if(overview||!s||!s.located)scene?.overview();
    else scene?.focus(s,mode);
  }
  renderList();renderDetail();
}
function select(id){
  const s=places.get(id);if(!s)return;
  state.selected=id;
  if(state.mode==='map')mapView.ensureSelection(s);else if(s.located)scene?.focus(s,state.mode);
  if(state.mode!=='map'&&s.located)$('#scene-label').textContent=s.name;
  syncSelection();renderDetail();
}
function goHome(){
  state.selected=null;syncSelection();
  if(state.mode==='map'){mapView.reset();renderDetail();}else setMode('air',{overview:true});
}

function createAtlas(host,onSelect){
  const NS='http://www.w3.org/2000/svg';
  const shape=(tag,attrs,parent)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
  const svg=shape('svg',{class:'campus-map',role:'group','aria-label':'校园平面图，使用 Tab 选择建筑'},host);
  const coord=([x,z])=>`${x},${-z}`,poly=p=>p.map(coord).join(' ');
  const defs=shape('defs',{},svg),grid=shape('pattern',{id:'grid',width:10,height:10,patternUnits:'userSpaceOnUse'},defs);
  shape('path',{d:'M0 10V0H10',stroke:'#9ba98f','stroke-width':'.24',fill:'none',opacity:.45},grid);
  shape('rect',{x:-1200,y:-1200,width:2400,height:2400,fill:'#d9dfcf'},svg);
  shape('rect',{x:-1200,y:-1200,width:2400,height:2400,fill:'url(#grid)'},svg);
  shape('polygon',{points:poly(CAMPUS_OUTLINE),fill:'#e5e9d8',stroke:'#586f51','stroke-width':2.1},svg);
  const markers=new Map(),important=new Set(LANDMARKS);
  for(const r of OSM_ROADS){
    const width=(r.type==='footway'||r.type==='path') ? 0.62 : r.type==='unclassified' ? 1.55 : 1.15;
    shape('polyline',{points:poly(r.path),fill:'none',stroke:'#c6bda9','stroke-width':width+1.05,'stroke-linecap':'round','stroke-linejoin':'round'},svg);
    shape('polyline',{points:poly(r.path),fill:'none',stroke:r.type==='footway'?'#f4eddb':'#8d8c7d','stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round'},svg);
  }
  const roadPoint=r=>r.path[Math.floor(r.path.length/2)]||r.path[0];
  for(const r of OSM_EXTERNAL_ROADS){
    const g=shape('g',{class:'mapmark external-road-mark','data-place':r.id,role:'button',tabindex:'0','aria-label':r.name},svg);markers.set(r.id,g);
    shape('polyline',{points:poly(r.path),fill:'none',stroke:'#d6d0bd','stroke-width':5.6,'stroke-linecap':'round','stroke-linejoin':'round'},g);
    shape('polyline',{points:poly(r.path),fill:'none',stroke:'#737d78','stroke-width':3.1,'stroke-linecap':'round','stroke-linejoin':'round'},g);
    const [x,z]=roadPoint(r);shape('text',{x:x+2,y:-z-3,class:'road-label'},g).textContent=r.name;
  }
  for(const r of PENDING_ROADS){
    const g=shape('g',{class:'mapmark pending-road-mark','data-place':r.id,role:'button',tabindex:'0','aria-label':r.label},svg);markers.set(r.id,g);
    shape('polyline',{points:poly(r.path),fill:'none',stroke:'#bc8b52','stroke-width':2.6,'stroke-dasharray':'6 4','stroke-linecap':'round','stroke-linejoin':'round'},g);
    const [x,z]=roadPoint(r);shape('text',{x:x+2,y:-z-4,class:'road-label pending-label'},g).textContent=r.label;
  }
  for(const g of CAMPUS_GATES){
    const [x,z]=g.position,group=shape('g',{class:'mapmark gate-mark','data-place':g.id,role:'button',tabindex:'0','aria-label':g.label},svg);markers.set(g.id,group);
    shape('circle',{cx:x,cy:-z,r:3.3,fill:'#b47745',stroke:'#fff8df','stroke-width':1.3},group);
    shape('path',{d:`M${x-2.2} ${-z+1.1}V${-z-2.2}H${x+2.2}V${-z+1.1}`,fill:'none',stroke:'#fff8df','stroke-width':1.1},group);
    shape('text',{x:x+5,y:-z-5,class:'road-label gate-label'},group).textContent=g.label;
  }
  for(const s of SITES){
    const g=shape('g',{class:'mapmark','data-place':s.id,role:'button',tabindex:'0','aria-label':s.name},svg);markers.set(s.id,g);
    const color=DISTRICTS[s.district][1];
    shape('polygon',{points:poly(s.outline.map(([x,z])=>[x+.7,z-1])),fill:'#52694f',opacity:'.2'},g);
    shape('polygon',{points:poly(s.outline),fill:color,class:'outline'},g);
    if(important.has(s.id))shape('text',{x:s.x,y:-s.z,'text-anchor':'middle',class:'atlas-name'},g).textContent=s.name;
  }
  const compass=node('span','map-north');compass.append(node('b',null,'↑'),node('small',null,'图示北'));host.append(compass);
  const attribution=node('small','map-attribution','© OpenStreetMap contributors · ODbL 1.0');host.append(attribution);
  const note=node('small','map-note','金融大道：校内官方名称 · 金融路：用户提示，位置待核');host.append(note);
  const extraPoints=[...OSM_EXTERNAL_ROADS,...PENDING_ROADS].flatMap(r=>r.path),viewPoints=[...CAMPUS_OUTLINE,...extraPoints,...CAMPUS_GATES.map(g=>g.position)];
  const xs=viewPoints.map(p=>p[0]),zs=viewPoints.map(p=>p[1]),viewBounds=[Math.min(...xs)-18,Math.min(...zs)-18,Math.max(...xs)+18,Math.max(...zs)+18];
  const centerX=(viewBounds[0]+viewBounds[2])/2,centerZ=(viewBounds[1]+viewBounds[3])/2;
  const viewport={x:centerX,y:-centerZ,z:1};
  let base={w:378,h:335}, touch=null;
  const contacts=new Map();
  function resize(){
    const r=svg.getBoundingClientRect();if(!r.width||!r.height)return;
    const aspect=r.width/r.height;base={w:Math.max(378,334*aspect),h:Math.max(334,378/aspect)};draw();
  }
  function draw(){
    const w=base.w/viewport.z,h=base.h/viewport.z;
     viewport.x=Math.min(viewBounds[2],Math.max(viewBounds[0],viewport.x));viewport.y=Math.min(-viewBounds[1],Math.max(-viewBounds[3],viewport.y));
    svg.setAttribute('viewBox',`${viewport.x-w/2} ${viewport.y-h/2} ${w} ${h}`);
  }
  function zoom(k,client){
    const old=viewport.z;viewport.z=Math.max(.85,Math.min(5,old*Math.exp(k)));
    if(client){const r=svg.getBoundingClientRect(),nx=(client[0]-r.left)/r.width-.5,ny=(client[1]-r.top)/r.height-.5;
      viewport.x+=nx*base.w*(1/old-1/viewport.z);viewport.y+=ny*base.h*(1/old-1/viewport.z);}
    draw();
  }
  function reset(){Object.assign(viewport,{x:centerX,y:-centerZ,z:1});resize();}
   function ensureSelection(s){
     if(!s)return;const p=s.position||s.path?.[Math.floor(s.path.length/2)]||[s.x,s.z],w=base.w/viewport.z,h=base.h/viewport.z;
     if(Math.abs(p[0]-viewport.x)>w*.45||Math.abs(-p[1]-viewport.y)>h*.43){viewport.x=p[0];viewport.y=-p[1];draw();}
  }
  function choose(target){const place=target?.closest('[data-place]');if(place)onSelect(place.dataset.place);}
  svg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(e.target);}});
  svg.addEventListener('pointerdown',e=>{
    svg.setPointerCapture(e.pointerId);contacts.set(e.pointerId,[e.clientX,e.clientY]);
    if(!touch)touch={dist:0,target:e.target};else touch.dist=10;
  });
  svg.addEventListener('pointermove',e=>{
    const prev=contacts.get(e.pointerId);if(!prev||!touch)return;
    const dx=e.clientX-prev[0],dy=e.clientY-prev[1];touch.dist+=Math.hypot(dx,dy);
    if(contacts.size===2){
      const other=[...contacts.entries()].find(([id])=>id!==e.pointerId)[1];
      zoom(Math.log(Math.max(1,Math.hypot(e.clientX-other[0],e.clientY-other[1]))/Math.max(1,Math.hypot(prev[0]-other[0],prev[1]-other[1]))),[(e.clientX+other[0])/2,(e.clientY+other[1])/2]);
    }else if(touch.dist>4){const r=svg.getBoundingClientRect();viewport.x-=dx*base.w/viewport.z/r.width;viewport.y-=dy*base.h/viewport.z/r.height;draw();}
    contacts.set(e.pointerId,[e.clientX,e.clientY]);
  });
  svg.addEventListener('pointerup',e=>{if(contacts.delete(e.pointerId)&&!contacts.size){if(touch?.dist<5)choose(touch.target);touch=null;}});
  svg.addEventListener('pointercancel',e=>{contacts.delete(e.pointerId);if(!contacts.size)touch=null;});
  svg.addEventListener('wheel',e=>{e.preventDefault();zoom(-Math.max(-.24,Math.min(.24,e.deltaY*.0012)),[e.clientX,e.clientY]);},{passive:false});
  new ResizeObserver(resize).observe(svg);resize();
  function selected(id){for(const [key,g] of markers){g.classList.toggle('selected',key===id);g.setAttribute('aria-pressed',String(key===id));}}
  return {zoom,reset,ensureSelection,select:selected,decorate(matching,id){for(const [key,g] of markers)g.classList.toggle('dim',Boolean(matching&&!matching.has(key)));selected(id);}};
}

function showDialog(title){
  if(!modal.open)returnFocus=document.activeElement;
  $('#modal-title').textContent=title;scene?.clear();
  if(!modal.open)modal.showModal();return $('#modal-body');
}
function gallery(i){
  galleryIndex=(i+photos.length)%photos.length;
  const container=showDialog(`校园实拍 · ${galleryIndex+1} / ${photos.length}`),photo=node('img','gallery-image');
  photo.src=photos[galleryIndex];photo.alt=photoLabels[galleryIndex];
  const foot=node('div','gallery-foot'),prev=node('button',null,'← 上一张'),next=node('button',null,'下一张 →');
  prev.onclick=()=>{gallery(galleryIndex-1);$('#modal-body button')?.focus();};next.onclick=()=>{gallery(galleryIndex+1);$('#modal-body button:last-child')?.focus();};
   foot.append(prev,node('span',null,`${photo.alt} · ${photoReference.source}`),next);container.replaceChildren(photo,foot);
}
function helpPanel(){
  const container=showDialog('操作说明与资料来源');container.className='modal-info';
   container.innerHTML='<p><b>3D 鸟瞰：</b>拖动旋转、滚轮或双指缩放；点击地图要素或点位列表可定位。</p><p><b>照片增强：</b>白灰立面、蓝灰玻璃、窗格分格、入口雨棚、屋顶色带和运动场标线参考本校公开实景图。它们是照片启发的视觉细节，不是逐栋照片贴图，也不代表建筑名称已经和 OSM 轮廓对应。</p><p><b>校园地图：</b>校区边界、内部路径、建筑/场地轮廓和校外命名道路来自 OpenStreetMap。地图标出了公开资料中的“学院北门”，但门点坐标仍待核；“金融大道”是校方公告确认的校内主干道。</p><p><b>金融路说明：</b>你提到的校外“金融路”目前没有在本次 OSM 宽范围数据或校方命名公告中核实，因此页面只用橙色虚线标为“用户提示 / 待核”，不把它当官方道路，也不允许步行导航。公滨路、德强路、电碳路、哈成路等灰色道路是 OSM 已命名的校外道路。</p><p><b>步行漫游：</b>用 WASD、方向键或屏幕摇杆移动，Shift 加速，拖动画面转向。仅用于浏览，不可替代校内导航。</p><p>数据来源：<a href="https://www.openstreetmap.org/way/705295154" target="_blank" rel="noopener noreferrer">OpenStreetMap 校园要素</a>及<a href="https://api.openstreetmap.org/api/0.6/map?bbox=126.720,45.705,126.755,45.735" target="_blank" rel="noopener noreferrer">周边道路数据</a>，© OpenStreetMap contributors · ODbL 1.0。门名参考<a href="https://zs.hrbfu.edu.cn/xyfc.htm" target="_blank" rel="noopener noreferrer">哈尔滨金融学院校园风采</a>；实景参考另来自<a href="https://www.gx211.cn/news/20240306/n17096892176293.html" target="_blank" rel="noopener noreferrer">中国高校之窗图集</a>，版权归原权利人；网页运行不需要联网。</p><div class="actions"><button id="orbit">自动环视</button><button id="full">全屏</button></div>';
  $('#orbit').disabled=state.mode!=='air'||!scene;
  if(scene?.isOrbiting())$('#orbit').textContent='停止环视';
  $('#orbit').onclick=()=>{scene?.toggleOrbit();modal.close();};
  $('#full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setImmersive(true);}modal.close();};
}
function setImmersive(on){app.classList.toggle('immersive',on);$('#restore').hidden=!on;}
function sceneFailed(){
  scene?.setVisible(false);scene=null;state.ready=true;$('#loading').hidden=true;
  $('#air').disabled=$('#walk').disabled=true;$('#fallback').src=photos[0];setMode('map');
  $('#hint').textContent='此设备无法显示 3D · 可继续使用校园地图';
}
for(const [id,title] of [['all','全部'],...Object.entries(DISTRICTS).map(([k,v])=>[k,v[0]])]){
  const b=node('button',null,title);b.dataset.district=id;b.onclick=()=>{state.district=id;renderList();};$('#mapfilters').append(b);
}
$('#maplist').addEventListener('click',e=>{const b=e.target.closest('[data-place]');if(b)select(b.dataset.place);});
$('#mapsearch').addEventListener('input',e=>{state.query=e.target.value;renderList();});
$('#highlights').onclick=()=>{state.all=false;state.query='';state.district='all';$('#mapsearch').value='';renderList();};
$('#source').onclick=()=>{state.all=true;renderList();};
$('#sheet').onclick=()=>setSheet(!panel.classList.contains('open'));
$('#home').onclick=goHome;
$('#plus').onclick=()=>state.mode==='map'?mapView.zoom(.24):scene?.zoom(-.18);
$('#minus').onclick=()=>state.mode==='map'?mapView.zoom(-.24):scene?.zoom(.18);
$('#hide').onclick=()=>setImmersive(true);$('#restore').onclick=()=>setImmersive(false);
$('#help').onclick=helpPanel;$('#close').onclick=()=>modal.close();
modal.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus();$('#modal-body').className='';});
$('#weather').onclick=()=>{state.winter=!state.winter;$('#weather').textContent=state.winter?'飘雪':'晴夏';$('#weather').setAttribute('aria-pressed',String(state.winter));scene?.season(state.winter);};
for(const b of modeButtons)b.onclick=()=>setMode(b.dataset.mode);
const keySet=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']);
window.addEventListener('keydown',e=>{
  if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('input,textarea'))return;
  if(e.key==='Escape')setImmersive(false);
  if(/^[1-5]$/.test(e.key))select(LANDMARKS[Number(e.key)-1]);
  if(state.mode==='walk'&&keySet.has(e.code)){e.preventDefault();scene?.setKey(e.code,true);}
});
window.addEventListener('keyup',e=>scene?.setKey(e.code,false));window.addEventListener('blur',()=>scene?.clear());
const joy=$('#joy');
function joyMove(e){
  if(!joy.hasPointerCapture(e.pointerId))return;const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,limit=r.width*.31,d=Math.max(limit,Math.hypot(x,y));
  scene?.joystick(x/d,-y/d);joy.firstElementChild.style.transform=`translate(${limit*x/d}px,${limit*y/d}px)`;
}
joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);joyMove(e);};joy.onpointermove=joyMove;
joy.onlostpointercapture=()=>{scene?.joystick(0,0);joy.firstElementChild.style.transform='';};
canvas.addEventListener('scene-failed',sceneFailed);
try{
  scene=createScene(canvas,select);state.ready=true;setMode('air');
  const check=()=>{if(canvas.dataset.ready==='ready'||!scene)$('#loading').hidden=true;else requestAnimationFrame(check);};requestAnimationFrame(check);
}catch(error){console.warn('3D unavailable',error);sceneFailed();}
