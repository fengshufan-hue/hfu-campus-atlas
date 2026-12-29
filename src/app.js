const $=q=>document.querySelector(q);
const app=$('#app'),canvas=$('#v'),atlas=$('#atlas'),panel=$('#explorer'),modal=$('#modal');
const modeButtons=[...document.querySelectorAll('[data-mode]')];
const state={mode:'air',selected:null,all:false,district:'all',query:'',winter:false,ready:false};
const modeCopy={air:['三维总览','拖动旋转 · 滚轮缩放 · 点选建筑'],map:['二维总图','拖动平移 · 滚轮或双指缩放'],walk:['步行漫游','WASD / 摇杆移动 · 拖动转向']};
let scene=null, mapView=null, galleryIndex=0, returnFocus=null;

function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function searchResults(){
  const q=state.query.trim().toLowerCase();
  const pool=q?[...SITES,AVENUE]:state.all?SITES:LANDMARKS.map(id=>places.get(id));
  return pool.filter(s=>(state.district==='all'||s.district===state.district)&&(!q||`${s.name} ${DISTRICTS[s.district][0]}`.toLowerCase().includes(q)));
}
function renderList(){
  const search=Boolean(state.query.trim()),entries=searchResults(),list=$('#maplist');
  $('#highlights').setAttribute('aria-pressed',String(!state.all));$('#source').setAttribute('aria-pressed',String(state.all));
  $('#mapfilters').hidden=!(state.all||search);
  for(const b of $('#mapfilters').children)b.setAttribute('aria-pressed',String(b.dataset.district===state.district));
  $('#list-label').textContent=search?'搜索结果':state.all?'全校点位':'校园地标';
  $('#mapcount').textContent=`${entries.length} 个点位`;
  const fragment=document.createDocumentFragment();
  for(const s of entries){
    const b=node('button','place');b.type='button';b.dataset.place=s.id;b.setAttribute('aria-current',String(state.selected===s.id));
    if(s.photo!==null){const img=node('img','thumb');img.src=photos[s.photo];img.alt='';b.append(img);}
    else {const dot=node('span','district-dot');dot.style.setProperty('--district',DISTRICTS[s.district][1]);b.append(dot);}
    const meta=node('span');meta.append(node('b',null,s.name),node('small',null,DISTRICTS[s.district][0]+(s.known?'':' · 示意')));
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
  meta.append(node('span','flag',s?(s.known?'名称有参考':'示意点位'):'全校总览'),node('span',null,s?DISTRICTS[s.district][0]:'38 个目录点位 · 5 个推荐地标'));
  const title=node('h3',null,s?.name||'哈尔滨金融学院');
  const description=node('p',null,s?.note|| (s?'建筑外观与位置为艺术示意，不用于校内实地导航。':'从诚信广场转入金融大道，或用地图寻找教学楼、宿舍和运动场。'));
  const act=(id,text,fn,primary=false)=>{const b=node('button',primary?'primary':null,text);b.id=id;b.onclick=fn;actions.append(b);return b;};
  if(state.mode==='map')act('fly',s?'在 3D 中查看':'回到 3D 鸟瞰',()=>setMode('air',{overview:!s}),true).disabled=!scene;
  else if(state.mode==='walk')act('enter','返回鸟瞰',()=>setMode('air'),true);
  else if(s)act('enter','步行到这里',()=>setMode('walk'),true).disabled=!scene;
  else act('start-tour','从图书馆开始',()=>select('library'),true).disabled=!scene;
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
    if(walking&&!s){state.selected='library';scene?.focus(places.get('library'),'walk');}
    else if(overview||!s)scene?.overview();
    else scene?.focus(s,mode);
  }
  renderList();renderDetail();
}
function select(id){
  const s=places.get(id);if(!s)return;
  state.selected=id;
  if(state.mode==='map')mapView.ensureSelection(s);else scene?.focus(s,state.mode);
  if(state.mode!=='map')$('#scene-label').textContent=s.name;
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
  const outline=(w,d,x=0,z=0)=>chamfer(w,d).map(([a,b])=>[a+x,b+z]);
  const defs=shape('defs',{},svg),grid=shape('pattern',{id:'grid',width:10,height:10,patternUnits:'userSpaceOnUse'},defs);
  shape('path',{d:'M0 10V0H10',stroke:'#9ba98f','stroke-width':'.24',fill:'none',opacity:.45},grid);
  shape('rect',{x:-1200,y:-1200,width:2400,height:2400,fill:'#d9dfcf'},svg);
  shape('rect',{x:-1200,y:-1200,width:2400,height:2400,fill:'url(#grid)'},svg);
  shape('polygon',{points:poly(outline(350,310)),fill:'#aabc9d',stroke:'#8c9f85','stroke-width':1},svg);
  shape('polygon',{points:poly(outline(346,306)),fill:'#e5e9d8',stroke:'#f9faef','stroke-width':1.2},svg);
  for(const [x,z,w,d] of [[-98,108,119,63],[-110,-91,100,86],[113,16,96,98],[110,-85,94,58],[0,38,77,57]]){
    shape('polygon',{points:poly(outline(w,d,x,z)),fill:'#cfdcc2'},svg);
  }
  for(const {p,w} of ROADS){
    shape('polyline',{points:poly(p),fill:'none',stroke:'#c7c6ae','stroke-width':w+1.6},svg);
    shape('polyline',{points:poly(p),fill:'none',stroke:'#f5f2e7','stroke-width':w},svg);
  }
  for(const p of WALKS)shape('polyline',{points:poly(p),fill:'none',stroke:'#d6c9ad','stroke-width':p[0][0]===0?8:2},svg);
  for(let z=-129;z<137;z+=10.5)if(Math.abs(z+43)>7&&Math.abs(z-66)>7)for(const x of [40,56])shape('circle',{cx:x,cy:-z,r:1.55,fill:'#91aa81',stroke:'#e9ecd8','stroke-width':'.4'},svg);
  for(const z of [1,12,23,50,59])for(const x of [-18,18])shape('circle',{cx:x,cy:-z,r:2.6,fill:'#8da67e',stroke:'#f0f0dd','stroke-width':'.65'},svg);
  for(const [x,z,t] of [[-108,146,'生活区'],[-111,-141,'生活区'],[124,140,'教学区'],[123,-109,'教学区']]){
    shape('text',{x,y:-z,'text-anchor':'middle',class:'atlas-label'},svg).textContent=t;
  }
  const markers=new Map(),important=new Set(['library','square','teaching','canteen-1','canteen-2','gym','field','dorm-9','admin']);
  const route=shape('g',{class:'mapmark','data-place':'avenue',role:'button',tabindex:'0','aria-label':AVENUE.name},svg);markers.set('avenue',route);
  shape('path',{d:'M48 51V-61',stroke:'#a68a58','stroke-width':3,'stroke-dasharray':'2 2',fill:'none',class:'outline'},route);
  shape('path',{d:'M48 51V-61',stroke:'transparent','stroke-width':9,fill:'none'},route);
  shape('text',{x:58,y:4,transform:'rotate(-90 58 4)',class:'atlas-name'},route).textContent=AVENUE.name;
  for(const s of SITES){
    const g=shape('g',{class:'mapmark','data-place':s.id,role:'button',tabindex:'0','aria-label':s.name},svg);markers.set(s.id,g);
    const color=DISTRICTS[s.district][1];
    if(s.kind==='track'){
      shape('ellipse',{cx:s.x,cy:-s.z,rx:s.w/2,ry:s.d/2,fill:'#b57465',class:'outline'},g);
      for(let i=1;i<=3;i++)shape('ellipse',{cx:s.x,cy:-s.z,rx:s.w/2-i*1.72,ry:s.d/2-i*1.72,fill:'none',stroke:'#f3d9bd','stroke-width':'.47'},g);
      shape('ellipse',{cx:s.x,cy:-s.z,rx:s.w/2-9,ry:s.d/2-9,fill:'#96ad83'},g);
      shape('rect',{x:s.x-20,y:-s.z-25,width:40,height:50,fill:'none',stroke:'#dae5ce','stroke-width':'.5'},g);
      shape('path',{d:`M${s.x-20} ${-s.z}h40`,stroke:'#dae5ce','stroke-width':'.5'},g);
      shape('circle',{cx:s.x,cy:-s.z,r:5,fill:'none',stroke:'#dae5ce','stroke-width':'.5'},g);
    }else{
      shape('polygon',{points:poly(s.outline.map(([x,z])=>[x+1.2,z-1.6])),fill:'#52694f',opacity:'.22'},g);
      shape('polygon',{points:poly(s.outline),fill:color,class:'outline'},g);
      if(s.kind==='plaza')for(const r of [10.5,5.1])shape('circle',{cx:s.x,cy:-s.z,r,stroke:'#e8d1ad',fill:'none','stroke-width':'.68'},g);
      if(s.kind==='library'||s.kind==='vault')shape('rect',{x:s.x-s.w*.17,y:-s.z-s.d*.27,width:s.w*.34,height:s.d*.54,rx:1,fill:'#a6afb0',opacity:'.83'},g);
      if(s.kind==='gable')shape('polyline',{points:poly([[s.x-s.w*.36,s.z],[s.x+s.w*.36,s.z]]),stroke:'#efc7a6','stroke-width':'.75'},g);
    }
    if(important.has(s.id))shape('text',{x:s.x,y:-s.z+(s.kind==='track'?-.7:s.d*.66+2),'text-anchor':'middle',class:'atlas-name'},g).textContent=s.name;
  }
  const compass=node('span','map-north');compass.setAttribute('aria-hidden','true');compass.append(node('b',null,'↑'),node('small',null,'图示北'));host.append(compass);
  const viewport={x:0,y:0,z:1};
  let base={w:378,h:335}, touch=null;
  const contacts=new Map();
  function resize(){
    const r=svg.getBoundingClientRect();if(!r.width||!r.height)return;
    const aspect=r.width/r.height;base={w:Math.max(378,334*aspect),h:Math.max(334,378/aspect)};draw();
  }
  function draw(){
    const w=base.w/viewport.z,h=base.h/viewport.z;
    viewport.x=Math.min(157,Math.max(-157,viewport.x));viewport.y=Math.min(140,Math.max(-140,viewport.y));
    svg.setAttribute('viewBox',`${viewport.x-w/2} ${viewport.y-h/2} ${w} ${h}`);
  }
  function zoom(k,client){
    const old=viewport.z;viewport.z=Math.max(.85,Math.min(5,old*Math.exp(k)));
    if(client){const r=svg.getBoundingClientRect(),nx=(client[0]-r.left)/r.width-.5,ny=(client[1]-r.top)/r.height-.5;
      viewport.x+=nx*base.w*(1/old-1/viewport.z);viewport.y+=ny*base.h*(1/old-1/viewport.z);}
    draw();
  }
  function reset(){Object.assign(viewport,{x:0,y:0,z:1});resize();}
  function ensureSelection(s){
    if(!s)return;const w=base.w/viewport.z,h=base.h/viewport.z;
    if(Math.abs(s.x-viewport.x)>w*.45||Math.abs(-s.z-viewport.y)>h*.43){viewport.x=s.x;viewport.y=-s.z;draw();}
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
  foot.append(prev,node('span',null,`${photo.alt} · 中国高校之窗`),next);container.replaceChildren(photo,foot);
}
function helpPanel(){
  const container=showDialog('操作说明与资料来源');container.className='modal-info';
  container.innerHTML='<p><b>3D 鸟瞰：</b>拖动旋转、滚轮或双指缩放；点击建筑或点位列表可定位。数字 1–5 跳转到推荐地标。</p><p><b>校园地图：</b>可平移、缩放、按分区筛选，也可以直接搜索楼名。选中后点「在 3D 中查看」进入同一地点。</p><p><b>步行漫游：</b>用 WASD、方向键或屏幕摇杆移动，Shift 加速，拖动画面转向。</p><p>建筑、道路与方位是概念示意，不可用于实地导航。实拍引用自<a href="https://www.gx211.cn/news/20240306/n17096892176293.html" target="_blank" rel="noopener noreferrer">中国高校之窗</a>，版权归原权利人；网页打开不需要联网。</p><div class="actions"><button id="orbit">自动环视</button><button id="full">全屏</button></div>';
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
