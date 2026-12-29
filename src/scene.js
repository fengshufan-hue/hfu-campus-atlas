function createScene(canvas,onPick){
  const T=THREE,scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.12,900);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
  scene.background=new T.Color('#c4d0c4');scene.fog=new T.FogExp2('#c4d0c4',.00135);
  const ambient=new T.HemisphereLight('#e9f1f1','#7e8173',1.42);
  const sun=new T.DirectionalLight('#fff0d5',2.2);sun.position.set(-150,210,120);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-210,right:210,top:210,bottom:-210,near:1,far:560});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00015;sun.shadow.normalBias=.2;scene.add(ambient,sun);

  const cache=new Map(),pickables=[];
  function mat(color,opts={}){
    const key=`${color}/${JSON.stringify(opts)}`;if(!cache.has(key))cache.set(key,new T.MeshStandardMaterial({color,roughness:.86,...opts}));return cache.get(key);
  }
  const groundMat=mat('#aebba6'),buildingMat=mat('#b9b4a5'),buildingTop=mat('#d2ccbc'),
    roadMat=mat('#767d79'),roadEdge=mat('#d6cfb8'),footwayMat=mat('#d7cfb5'),
    pitchMat=mat('#6d9568'),parkMat=mat('#90a985'),stadiumMat=mat('#9f5c4e'),
    basketballMat=mat('#ad8767'),tennisMat=mat('#c0ac72');
  const buildingTopMat=mat('#dad5c7');
  function shape(poly){return new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));}
  function addMesh(geo,material,id=null,shadow=true){
    const o=new T.Mesh(geo,material);o.castShadow=shadow;o.receiveShadow=true;
    if(id){o.userData.place=id;pickables.push(o);}scene.add(o);return o;
  }
  function slab(poly,y,material,id=null){const geo=new T.ShapeGeometry(shape(poly));geo.rotateX(-Math.PI/2);geo.translate(0,y,0);return addMesh(geo,material,id,false);}
  function solid(poly,y,height,material,id=null){const geo=new T.ExtrudeGeometry(shape(poly),{depth:height,bevelEnabled:false});geo.rotateX(-Math.PI/2);geo.translate(0,y,0);return addMesh(geo,material,id,true);}
  function line(a,b,width,y,material){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const geo=new T.BoxGeometry(length,.035,width);const o=addMesh(geo,material,null,false);
    o.position.set((a[0]+b[0])/2,y,(a[1]+b[1])/2);o.rotation.y=-Math.atan2(dz,dx);return o;
  }
  function center(poly){const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];}

  // The base is the mapped campus perimeter, not a guessed square lawn.
  solid(CAMPUS_OUTLINE,-.7,.68,groundMat);
  for(const road of OSM_ROADS){
    const width=road.type==='footway'||road.type==='path'?.62:1.35;
    for(let i=1;i<road.path.length;i++){
      line(road.path[i-1],road.path[i],width+1.05,.006,roadEdge);
      line(road.path[i-1],road.path[i],width,.028,road.type==='footway'||road.type==='path'?footwayMat:roadMat);
    }
  }
  function areaMaterial(a){
    if(a.type==='stadium')return stadiumMat;
    if(a.sport==='soccer')return pitchMat;
    if(a.sport==='basketball')return basketballMat;
    if(a.sport==='tennis')return tennisMat;
    return parkMat;
  }
  for(const s of SITES){
    if(s.kind==='osm-area'){
      slab(s.outline,.01,areaMaterial(s),s.id);
      const c=center(s.outline);line([c[0]-1.2,c[1]],[c[0]+1.2,c[1]],.08,.045,'#eee4c9');
    }else{
      // OSM gives footprint, not height. Keep the mass low and uniform rather than inventing floors.
      solid(s.outline,0,s.h,buildingMat,s.id);
      solid(s.outline,s.h,.09,buildingTop,null);
      const c=center(s.outline);line([c[0]-.7,c[1]],[c[0]+.7,c[1]],.055,s.h+.12,'#8d8b7c');
    }
  }
  // A very restrained boundary highlight makes the actual perimeter legible without inventing landscaping.
  for(let i=1;i<CAMPUS_OUTLINE.length;i++)line(CAMPUS_OUTLINE[i-1],CAMPUS_OUTLINE[i],.11,.045,'#758b6c');
  renderer.shadowMap.needsUpdate=true;

  const flakes=Float32Array.from({length:1800},()=> (Math.random()-.5)*70);
  const snowGeo=new T.BufferGeometry();snowGeo.setAttribute('position',new T.BufferAttribute(flakes,3));
  const snow=new T.Points(snowGeo,new T.PointsMaterial({color:'#f9fcff',size:.105,transparent:true,opacity:.78}));snow.visible=false;scene.add(snow);
  const [west,south,east,north]=CAMPUS_BOUNDS,cx=(west+east)/2,cz=(south+north)/2;
  const span=Math.max(east-west,north-south),overviewTarget={x:cx,y:0,z:cz,yaw:.38,pitch:.92,dist:Math.max(190,span*1.3)};
  let target={...overviewTarget},mode='air',flight=null,dirty=true,visible=true,isWinter=false,orbit=false,last=0;
  const keys=new Set(),pointers=new Map(),axes=[0,0],reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const aim=new T.Vector3(),position=new T.Vector3(),quat=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),raycaster=new T.Raycaster();
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;camera.aspect=w/h;renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2350000/(w*h))));renderer.setSize(w,h,false);dirty=true;}
  new ResizeObserver(resize).observe(canvas);resize();
  function pose(t){
    const isWalk=mode==='walk',w=canvas.clientWidth,h=canvas.clientHeight,fov=isWalk?70:w/h<.89?53:42;
    if(isWalk){position.set(t.x,1.68,t.z);quat.setFromEuler(euler.set(t.pitch,t.yaw,0,'YXZ'));}
    else{const d=t.dist*Math.max(1,1.08/(w/h||1)),c=Math.cos(t.pitch)*d;aim.set(t.x,t.y,t.z);position.set(t.x+Math.sin(t.yaw)*c,t.y+Math.sin(t.pitch)*d,t.z+Math.cos(t.yaw)*c);quat.setFromRotationMatrix(new T.Matrix4().lookAt(position,aim,camera.up));}
    return fov;
  }
  function move(t,m){const animate=!reduce.matches&&canvas.dataset.ready&&visible;flight=animate?{t:performance.now(),p:camera.position.clone(),q:camera.quaternion.clone(),fov:camera.fov}:null;mode=m;target=t;dirty=true;orbit=false;keys.clear();axes.fill(0);canvas.dataset.ready='moving';}
  function overview(){move({...overviewTarget},'air');}
  function blocked(x,z){return SITES.some(s=>s.kind==='osm-building'&&Math.abs(s.x-x)<Math.max(2,s.w*.5+1)&&Math.abs(s.z-z)<Math.max(2,s.d*.5+1)&&insidePolygon(x,z,s.outline));}
  function free(x,z){return insidePolygon(x,z,CAMPUS_OUTLINE)&&!blocked(x,z);}
  function safeStart(){
    for(let r=8;r<Math.max(east-west,north-south);r+=5)for(let a=0;a<24;a++){const x=cx+Math.cos(a*Math.PI/12)*r,z=cz+Math.sin(a*Math.PI/12)*r;if(free(x,z))return [x,z];}
    return [cx,cz];
  }
  function startWalk(){const [x,z]=safeStart();move({x,z,yaw:0,pitch:.02},'walk');}
  function focus(s,m='air'){
    if(!s){if(m==='walk')return startWalk();return overview();}
    if(m==='walk'){
      let [x,z]=[s.x,s.z+Math.max(5,s.d*.6+4)];
      if(!free(x,z)){const found=safeStart();[x,z]=found;}
      move({x,z,yaw:Math.atan2(x-s.x,z-s.z),pitch:.02},m);return;
    }
    const viewDist=Math.max(24,Math.max(s.w,s.d)*2.1);move({x:s.x,y:Math.max(.5,s.h*.7),z:s.z,yaw:.42,pitch:.38,dist:viewDist},m);
  }
  function zoom(k){if(mode==='walk')return;target.dist=T.MathUtils.clamp(target.dist*Math.exp(k),18,700);dirty=true;flight=null;}
  function season(winter){isWinter=winter;snow.visible=winter;scene.background.set(winter?'#c3d6e5':'#c4d0c4');scene.fog.color.copy(scene.background);scene.fog.density=winter?.0019:.00135;groundMat.color.set(winter?'#d6dfe0':'#aebba6');sun.color.set(winter?'#eef6ff':'#fff0d5');dirty=true;}
  function pick(e){const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);const hit=raycaster.intersectObjects(pickables,false)[0];if(hit)onPick(hit.object.userData.place);}
  canvas.addEventListener('pointerdown',e=>{orbit=false;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,d:0});});
  canvas.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.d+=Math.hypot(dx,dy);if(pointers.size===2){const other=[...pointers.values()].find(a=>a!==p);zoom(Math.log(Math.max(1,Math.hypot(p.x-other.x,p.y-other.y))/Math.max(1,Math.hypot(e.clientX-other.x,e.clientY-other.y))));}else if(p.d>3){target.yaw-=dx*.006;target.pitch=T.MathUtils.clamp(target.pitch+dy*(mode==='walk'?.0045:.005),mode==='walk'?-1.31:.1,mode==='walk'?1.31:1.46);flight=null;dirty=true;}p.x=e.clientX;p.y=e.clientY;});
  canvas.addEventListener('pointerup',e=>{const p=pointers.get(e.pointerId);if(p&&p.d<5&&pointers.size===1&&mode==='air')pick(e);pointers.delete(e.pointerId);});
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(T.MathUtils.clamp(e.deltaY*.0012,-.26,.26));},{passive:false});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.dispatchEvent(new Event('scene-failed'));});
  function moveWalk(dt){if(mode!=='walk'||flight)return;const key=(a,b)=>keys.has(a)||keys.has(b)?1:0,f=axes[1]+key('KeyW','ArrowUp')-key('KeyS','ArrowDown'),s=axes[0]+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft');if(!f&&!s)return;const k=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?11:5.7)/Math.max(1,Math.hypot(f,s)),x=target.x+k*(s*Math.cos(target.yaw)-f*Math.sin(target.yaw)),z=target.z+k*(-s*Math.sin(target.yaw)-f*Math.cos(target.yaw));if(free(x,target.z))target.x=x;if(free(target.x,z))target.z=z;dirty=true;}
  function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if(!visible)return;moveWalk(dt);if(orbit&&!flight){target.yaw+=dt*.118;dirty=true;}if(!dirty&&!flight&&!isWinter)return;camera.fov=pose(target);camera.position.copy(position);camera.quaternion.copy(quat);if(flight){const t=Math.min(1,(now-flight.t)/880),k=t*t*(3-2*t);camera.position.lerp(flight.p,1-k);camera.quaternion.slerp(flight.q,1-k);camera.fov+=(flight.fov-camera.fov)*(1-k);if(t===1)flight=null;}if(isWinter){snow.position.copy(camera.position);for(let i=1;i<flakes.length;i+=3){flakes[i]-=dt*2.7;if(flakes[i]<-38)flakes[i]+=76;}snowGeo.attributes.position.needsUpdate=true;}camera.updateProjectionMatrix();renderer.render(scene,camera);dirty=false;canvas.dataset.ready=flight?'moving':'ready';canvas.dataset.pose=[...camera.position.toArray(),...camera.quaternion.toArray()].map(n=>n.toFixed(3)).join(',');canvas.dataset.drawCalls=String(renderer.info.render.calls);}
  requestAnimationFrame(frame);
  return {focus,overview,startWalk,zoom,season,resize,setVisible(v){visible=v;dirty=true;if(v)resize();},setKey(k,down){if(down)keys.add(k);else keys.delete(k);},clear(){keys.clear();axes.fill(0);},joystick(x,y){axes[0]=x;axes[1]=y;},toggleOrbit(){orbit=!orbit;},isOrbiting(){return orbit;}};
}
