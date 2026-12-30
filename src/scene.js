function createScene(canvas,onPick){
  const T=THREE,scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.12,900);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
  scene.background=new T.Color('#c4d0c4');scene.fog=new T.FogExp2('#c4d0c4',.0012);
  const ambient=new T.HemisphereLight('#e9f1f1','#7e8173',1.5);
  const sun=new T.DirectionalLight('#fff0d5',2.35);sun.position.set(-150,210,120);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-210,right:210,top:210,bottom:-210,near:1,far:560});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00015;sun.shadow.normalBias=.2;scene.add(ambient,sun);

  const cache=new Map(),pickables=[];
  function mat(color,opts={}){const key=`${color}/${JSON.stringify(opts)}`;if(!cache.has(key))cache.set(key,new T.MeshStandardMaterial({color,roughness:.86,...opts}));return cache.get(key);}
  const groundMat=mat('#aebba6'),buildingMats=[mat('#d8d5c8'),mat('#c5c9bf'),mat('#e3ded0'),mat('#bfc9c5'),mat('#d1c5b5')],
    buildingTops=[mat('#eee9dc'),mat('#dfe3d9'),mat('#f0e8d5'),mat('#cbd8d5'),mat('#c98d69')],
     windowMat=mat('#294a52',{roughness:.24,metalness:.08}),glassMat=mat('#6c969d',{roughness:.18,metalness:.12}),glassBrightMat=mat('#9fc0c0',{roughness:.16,metalness:.1}),
     frameMat=mat('#f2efe5',{roughness:.62}),bandMat=mat('#a7aaa0',{roughness:.6}),plinthMat=mat('#7f8881'),roofMat=mat('#a86753',{roughness:.78}),roofLightMat=mat('#c38b69',{roughness:.72}),
     roadMat=mat('#767d79'),roadEdge=mat('#d6cfb8'),footwayMat=mat('#d7cfb5'),externalRoadMat=mat('#6d7672',{transparent:true,opacity:.48}),externalRoadEdge=mat('#e2dbc8',{transparent:true,opacity:.42}),pendingRoadMat=mat('#b17a45',{transparent:true,opacity:.82}),gateMat=mat('#a86e3e'),pitchMat=mat('#6d9568'),parkMat=mat('#90a985'),
     stadiumMat=mat('#a95c4d'),basketballMat=mat('#ad8767'),tennisMat=mat('#c0ac72'),markingMat=mat('#f4ead1',{roughness:.8});
  const unitBox=new T.BoxGeometry(1,1,1);
  function shape(poly){return new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));}
  function addMesh(geo,material,id=null,shadow=true){const o=new T.Mesh(geo,material);o.castShadow=shadow;o.receiveShadow=true;if(id){o.userData.place=id;pickables.push(o);}scene.add(o);return o;}
  function slab(poly,y,material,id=null){const geo=new T.ShapeGeometry(shape(poly));geo.rotateX(-Math.PI/2);geo.translate(0,y,0);return addMesh(geo,material,id,false);}
  function solid(poly,y,height,material,id=null){const geo=new T.ExtrudeGeometry(shape(poly),{depth:height,bevelEnabled:false});geo.rotateX(-Math.PI/2);geo.translate(0,y,0);return addMesh(geo,material,id,true);}
   function line(a,b,width,y,material){const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<.03)return null;const geo=new T.BoxGeometry(length,.035,width);const o=addMesh(geo,material,null,false);o.position.set((a[0]+b[0])/2,y,(a[1]+b[1])/2);o.rotation.y=-Math.atan2(dz,dx);return o;}
   function textSprite(text,color='#41584d',background='#f8f5e5'){
     const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle=background;ctx.globalAlpha=.9;ctx.roundRect(4,4,504,88,14);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle=color;ctx.font='bold 30px Microsoft YaHei, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,48);const tex=new T.CanvasTexture(c);tex.needsUpdate=true;const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false}));sprite.scale.set(Math.max(10,text.length*1.8),2.35,1);return sprite;
   }
  function center(poly){const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];}
  function bounds(poly){const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);return {minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};}
  function area(poly){let n=0;for(let i=1;i<poly.length;i++)n+=poly[i-1][0]*poly[i][1]-poly[i][0]*poly[i-1][1];return Math.abs(n/2);}
  function cleanPoly(poly){return poly.length>1&&poly[0][0]===poly.at(-1)[0]&&poly[0][1]===poly.at(-1)[1]?poly.slice(0,-1):poly;}
   function heightOf(s){return T.MathUtils.clamp(4.9+Math.sqrt(Math.max(1,area(s.outline)))*.48,5.4,12.8);}
   const detailBoxes={windows:[],glazing:[],frames:[],bands:[],canopies:[],pillars:[],balconies:[],rails:[],stairs:[],roofRibs:[],plinths:[]};
  function queueBox(bucket,x,y,z,sx,sy,sz,rotation=0){detailBoxes[bucket].push({x,y,z,sx,sy,sz,rotation});}
  function flush(bucket,material,shadow=false){const list=detailBoxes[bucket];if(!list.length)return;const mesh=new T.InstancedMesh(unitBox,material,list.length);mesh.castShadow=shadow;mesh.receiveShadow=true;const dummy=new T.Object3D();list.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.rotation.set(0,b.rotation,0);dummy.scale.set(b.sx,b.sy,b.sz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);}
  function edgeData(a,b,c){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,nd=Math.hypot(mx-c[0],mz-c[1])||1;return {dx,dz,len,mx,mz,nx:(mx-c[0])/nd,nz:(mz-c[1])/nd,rotation:-Math.atan2(dz,dx)};}
   function roofCap(poly,y,material,scale=1.025){
     const c=center(poly),q=poly.map(([x,z])=>[c[0]+(x-c[0])*scale,c[1]+(z-c[1])*scale]);
     const geo=new T.ExtrudeGeometry(shape(q),{depth:.16,bevelEnabled:true,bevelSegments:2,bevelSize:.07,bevelThickness:.05});geo.rotateX(-Math.PI/2);geo.translate(0,y,0);return addMesh(geo,material,null,true);
   }
   function facadeDetail(s,index,h){
     const poly=cleanPoly(s.outline),c=center(poly),style=(index*7+Math.round(area(poly)*1.7))%6,floors=Math.max(3,Math.min(7,Math.round(h/1.72))),gap=(h-.98)/floors;let longest=null;
     for(let i=0;i<poly.length;i++){
       const a=poly[i],b=poly[(i+1)%poly.length],e=edgeData(a,b,c);if(!longest||e.len>longest.len)longest={a,b,e};if(e.len<1.1)continue;
       queueBox('plinths',e.mx+e.nx*.05,.27,e.mz+e.nz*.05,e.len,.3,.14,e.rotation);
       const count=Math.max(1,Math.min(10,Math.floor(e.len/1.72))),wide=style===1||style===2||style===5;
       for(let floor=0;floor<floors;floor++){
         const y=.82+floor*gap;if(y>h-.28)continue;
         for(let col=0;col<count;col++){
           const t=(col+.5)/count,px=a[0]+(b[0]-a[0])*t+e.nx*.09,pz=a[1]+(b[1]-a[1])*t+e.nz*.09,width=Math.min(.82,e.len/count*.57),winH=Math.min(.7,gap*.56);
           queueBox(wide?'glazing':'windows',px,y,pz,width*(wide?1.22:1),winH,.065,e.rotation);
           queueBox('frames',px-Math.cos(e.rotation)*width*.49,y,pz-Math.sin(e.rotation)*width*.49,.045,winH+.08,.09,e.rotation);
           queueBox('frames',px+Math.cos(e.rotation)*width*.49,y,pz+Math.sin(e.rotation)*width*.49,.045,winH+.08,.09,e.rotation);
         }
         if(floor<floors-1)queueBox('bands',e.mx+e.nx*.075,y+gap*.5,e.mz+e.nz*.075,e.len,.055,.09,e.rotation);
       }
       if(e.len>4&&style!==4){const fins=Math.min(8,Math.max(1,Math.floor(e.len/2.7)));for(let fin=1;fin<fins;fin++){const t=fin/fins;queueBox('frames',a[0]+(b[0]-a[0])*t+e.nx*.12,h*.5,a[1]+(b[1]-a[1])*t+e.nz*.12,.085,h-.36,.12,e.rotation);}}
       if((style===3||style===5)&&e.len>6&&i%2===0){const by=.9+Math.min(floors-1,2)*gap,bx=e.mx+e.nx*.23,bz=e.mz+e.nz*.23;queueBox('balconies',bx,by,bz,Math.min(4.8,e.len*.42),.12,.6,e.rotation);queueBox('rails',bx,by+.62,bz,.055,.08,.66,e.rotation);for(const side of [-1,1])queueBox('rails',bx+Math.cos(e.rotation)*Math.min(2.1,e.len*.18)*side,by+.33,bz+Math.sin(e.rotation)*Math.min(2.1,e.len*.18)*side,.07,.65,.07,e.rotation);}
     }
     if(longest&&longest.len>4){
       const e=longest.e,rot=e.rotation,ex=e.mx+e.nx*.25,ez=e.mz+e.nz*.25,entryW=Math.min(4.2,e.len*.3),cy=Math.min(2.8,h-.5);
       queueBox('canopies',ex,cy,ez,entryW,.16,.92,rot);queueBox('pillars',ex-Math.cos(rot)*entryW*.34,1.25,ez-Math.sin(rot)*entryW*.34,.11,2.35,.11,rot);queueBox('pillars',ex+Math.cos(rot)*entryW*.34,1.25,ez+Math.sin(rot)*entryW*.34,.11,2.35,.11,rot);
       for(let stair=0;stair<3;stair++)queueBox('stairs',ex+e.nx*(.64+stair*.2),.12+stair*.055,ez+e.nz*(.64+stair*.2),entryW*.82,.11,.32,rot);
       if(style===1||style===2){queueBox('glazing',ex,e.first?1.55:1.55,ez+e.nx*.08,Math.min(3.2,entryW*.78),1.35,.08,rot);}
       const roofMaterial=style===0||style===3?roofMat:roofLightMat;roofCap(poly,h+.08,roofMaterial,1.025);
       queueBox('roofRibs',e.mx+e.nx*.03,h+.34,e.mz+e.nz*.03,Math.min(7,e.len*.46),.18,.34,rot);
       if(style===4||index%9===0)queueBox('roofRibs',ex,h+.72,ez,Math.min(2.8,entryW*.56),1.05,.84,rot);
     }else roofCap(poly,h+.08,roofMat,1.02);
   }
  function flatBox(x,z,w,d,y,material){const o=addMesh(new T.BoxGeometry(w,.035,d),material,null,false);o.position.set(x,y,z);return o;}
   function areaDetail(s){
    const b=bounds(s.outline),c=center(s.outline),w=b.maxX-b.minX,d=b.maxZ-b.minZ;
    if(s.osmType==='stadium'){
      const ring=new T.Mesh(new T.RingGeometry(.67,.94,72),stadiumMat);ring.rotation.x=-Math.PI/2;ring.scale.set(w*.47/.94,1,d*.47/.94);ring.position.set(c[0],.055,c[1]);ring.receiveShadow=true;scene.add(ring);const fw=w*.48,fd=d*.48;flatBox(c[0],c[1],fw,fd,.07,pitchMat);line([c[0]-fw/2,c[1]-fd/2],[c[0]+fw/2,c[1]-fd/2],.045,.105,markingMat);line([c[0]+fw/2,c[1]-fd/2],[c[0]+fw/2,c[1]+fd/2],.045,.105,markingMat);line([c[0]+fw/2,c[1]+fd/2],[c[0]-fw/2,c[1]+fd/2],.045,.105,markingMat);line([c[0]-fw/2,c[1]+fd/2],[c[0]-fw/2,c[1]-fd/2],.045,.105,markingMat);line([c[0],c[1]-fd/2],[c[0],c[1]+fd/2],.045,.105,markingMat);line([c[0]-fw*.16,c[1]-fd/2],[c[0]-fw*.16,c[1]+fd/2],.03,.106,markingMat);line([c[0]+fw*.16,c[1]-fd/2],[c[0]+fw*.16,c[1]+fd/2],.03,.106,markingMat);
    }else if(s.sport==='soccer'){
      const fw=w*.72,fd=d*.72;flatBox(c[0],c[1],fw,fd,.055,pitchMat);line([c[0]-fw/2,c[1]-fd/2],[c[0]+fw/2,c[1]-fd/2],.035,.09,markingMat);line([c[0]+fw/2,c[1]-fd/2],[c[0]+fw/2,c[1]+fd/2],.035,.09,markingMat);line([c[0]+fw/2,c[1]+fd/2],[c[0]-fw/2,c[1]+fd/2],.035,.09,markingMat);line([c[0]-fw/2,c[1]+fd/2],[c[0]-fw/2,c[1]-fd/2],.035,.09,markingMat);line([c[0],c[1]-fd/2],[c[0],c[1]+fd/2],.035,.09,markingMat);
    }else if(s.sport==='basketball'||s.sport==='tennis'){
      const cw=w*.74,cd=d*.74,mark=markingMat;flatBox(c[0],c[1],cw,cd,.065,s.sport==='basketball'?basketballMat:tennisMat);line([c[0]-cw/2,c[1]-cd/2],[c[0]+cw/2,c[1]-cd/2],.03,.1,mark);line([c[0]+cw/2,c[1]-cd/2],[c[0]+cw/2,c[1]+cd/2],.03,.1,mark);line([c[0]+cw/2,c[1]+cd/2],[c[0]-cw/2,c[1]+cd/2],.03,.1,mark);line([c[0]-cw/2,c[1]+cd/2],[c[0]-cw/2,c[1]-cd/2],.03,.1,mark);line([c[0]-cw/2,c[1]],[c[0]+cw/2,c[1]],.03,.105,mark);
     }
   }

   solid(CAMPUS_OUTLINE,-.7,.68,groundMat);
   for(const road of OSM_ROADS){const width=road.type==='footway'||road.type==='path'?.62:1.35;for(let i=1;i<road.path.length;i++){line(road.path[i-1],road.path[i],width+1.05,.006,roadEdge);line(road.path[i-1],road.path[i],width,.028,road.type==='footway'||road.type==='path'?footwayMat:roadMat);}}
   for(const road of OSM_EXTERNAL_ROADS){
     for(let i=1;i<road.path.length;i++){line(road.path[i-1],road.path[i],3.8,.015,externalRoadEdge);line(road.path[i-1],road.path[i],2.45,.045,externalRoadMat);}
     const p=road.path[Math.floor(road.path.length/2)]||road.path[0],label=textSprite(road.name);label.position.set(p[0],.8,p[1]);scene.add(label);
   }
   for(const road of PENDING_ROADS){
     for(let i=1;i<road.path.length;i+=2)line(road.path[i-1],road.path[i],2.5,.06,pendingRoadMat);
     const p=road.path[Math.floor(road.path.length/2)]||road.path[0],label=textSprite(road.label,'#875c32','#fff0d1');label.position.set(p[0],.95,p[1]);scene.add(label);
   }
   for(const gate of CAMPUS_GATES){
     const [x,z]=gate.position,pillarA=addMesh(new T.CylinderGeometry(.72,.86,3.8,8),gateMat,gate.id,true),pillarB=addMesh(new T.CylinderGeometry(.72,.86,3.8,8),gateMat,null,true),beam=addMesh(new T.BoxGeometry(4.8,.46,.62),gateMat,null,true);
     pillarA.position.set(x-1.75,1.9,z);pillarB.position.set(x+1.75,1.9,z);beam.position.set(x,3.55,z);
     const label=textSprite(gate.label,'#7b4d2d','#fff8df');label.position.set(x,5.7,z);scene.add(label);
   }
   function areaMaterial(a){if(a.type==='stadium')return stadiumMat;if(a.sport==='soccer')return pitchMat;if(a.sport==='basketball')return basketballMat;if(a.sport==='tennis')return tennisMat;return parkMat;}
  SITES.forEach((s,index)=>{if(s.kind==='osm-area'){slab(s.outline,.01,areaMaterial(s),s.id);areaDetail(s);}else{const h=heightOf(s);solid(s.outline,0,h,buildingMats[index%buildingMats.length],s.id);solid(s.outline,h,.08,buildingTops[index%buildingTops.length],null);facadeDetail(s,index,h);}});
   flush('windows',windowMat);flush('glazing',glassMat);flush('frames',frameMat);flush('bands',bandMat);flush('canopies',frameMat,true);flush('pillars',plinthMat,true);flush('balconies',glassBrightMat,true);flush('rails',frameMat,true);flush('stairs',plinthMat,true);flush('roofRibs',roofMat,true);flush('plinths',plinthMat,true);
  for(let i=1;i<CAMPUS_OUTLINE.length;i++)line(CAMPUS_OUTLINE[i-1],CAMPUS_OUTLINE[i],.11,.045,'#758b6c');renderer.shadowMap.needsUpdate=true;

  const flakes=Float32Array.from({length:1800},()=> (Math.random()-.5)*70),snowGeo=new T.BufferGeometry();snowGeo.setAttribute('position',new T.BufferAttribute(flakes,3));const snow=new T.Points(snowGeo,new T.PointsMaterial({color:'#f9fcff',size:.105,transparent:true,opacity:.78}));snow.visible=false;scene.add(snow);
    const [west,south,east,north]=CAMPUS_BOUNDS,cx=(west+east)/2,cz=(south+north)/2,span=Math.max(east-west,north-south),overviewTarget={x:cx,y:.5,z:cz,yaw:.38,pitch:.74,dist:Math.max(190,span*1.3)};let target={...overviewTarget},mode='air',flight=null,dirty=true,visible=true,isWinter=false,orbit=false,last=0;
  const keys=new Set(),pointers=new Map(),axes=[0,0],reduce=matchMedia('(prefers-reduced-motion: reduce)'),aim=new T.Vector3(),position=new T.Vector3(),quat=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),raycaster=new T.Raycaster();
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;camera.aspect=w/h;renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2350000/(w*h))));renderer.setSize(w,h,false);dirty=true;}new ResizeObserver(resize).observe(canvas);resize();
  function pose(t){const isWalk=mode==='walk',w=canvas.clientWidth,h=canvas.clientHeight,fov=isWalk?70:w/h<.89?53:42;if(isWalk){position.set(t.x,1.68,t.z);quat.setFromEuler(euler.set(t.pitch,t.yaw,0,'YXZ'));}else{const d=t.dist*Math.max(1,1.08/(w/h||1)),c=Math.cos(t.pitch)*d;aim.set(t.x,t.y,t.z);position.set(t.x+Math.sin(t.yaw)*c,t.y+Math.sin(t.pitch)*d,t.z+Math.cos(t.yaw)*c);quat.setFromRotationMatrix(new T.Matrix4().lookAt(position,aim,camera.up));}return fov;}
  function move(t,m){const animate=!reduce.matches&&canvas.dataset.ready&&visible;flight=animate?{t:performance.now(),p:camera.position.clone(),q:camera.quaternion.clone(),fov:camera.fov}:null;mode=m;target=t;dirty=true;orbit=false;keys.clear();axes.fill(0);canvas.dataset.ready='moving';}
  function overview(){move({...overviewTarget},'air');}function blocked(x,z){return SITES.some(s=>s.kind==='osm-building'&&Math.abs(s.x-x)<Math.max(2,s.w*.5+1)&&Math.abs(s.z-z)<Math.max(2,s.d*.5+1)&&insidePolygon(x,z,s.outline));}function free(x,z){return insidePolygon(x,z,CAMPUS_OUTLINE)&&!blocked(x,z);}
  function safeStart(){for(let r=8;r<Math.max(east-west,north-south);r+=5)for(let a=0;a<24;a++){const x=cx+Math.cos(a*Math.PI/12)*r,z=cz+Math.sin(a*Math.PI/12)*r;if(free(x,z))return [x,z];}return [cx,cz];}function startWalk(){const [x,z]=safeStart();move({x,z,yaw:0,pitch:.02},'walk');}
  function focus(s,m='air'){if(!s){if(m==='walk')return startWalk();return overview();}if(m==='walk'){let [x,z]=[s.x,s.z+Math.max(5,s.d*.6+4)];if(!free(x,z)){const found=safeStart();[x,z]=found;}move({x,z,yaw:Math.atan2(x-s.x,z-s.z),pitch:.02},m);return;}const viewDist=Math.max(24,Math.max(s.w,s.d)*2.1);move({x:s.x,y:Math.max(.5,heightOf(s)*.7),z:s.z,yaw:.42,pitch:.38,dist:viewDist},m);}
  function zoom(k){if(mode==='walk')return;target.dist=T.MathUtils.clamp(target.dist*Math.exp(k),18,700);dirty=true;flight=null;}function season(winter){isWinter=winter;snow.visible=winter;scene.background.set(winter?'#c3d6e5':'#c4d0c4');scene.fog.color.copy(scene.background);scene.fog.density=winter?.0019:.0012;groundMat.color.set(winter?'#d6dfe0':'#aebba6');sun.color.set(winter?'#eef6ff':'#fff0d5');dirty=true;}
  function pick(e){const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);const hit=raycaster.intersectObjects(pickables,false)[0];if(hit)onPick(hit.object.userData.place);}
  canvas.addEventListener('pointerdown',e=>{orbit=false;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,d:0});});canvas.addEventListener('pointermove',e=>{const p=pointers.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.d+=Math.hypot(dx,dy);if(pointers.size===2){const other=[...pointers.values()].find(a=>a!==p);zoom(Math.log(Math.max(1,Math.hypot(p.x-other.x,p.y-other.y))/Math.max(1,Math.hypot(e.clientX-other.x,e.clientY-other.y))));}else if(p.d>3){target.yaw-=dx*.006;target.pitch=T.MathUtils.clamp(target.pitch+dy*(mode==='walk'?.0045:.005),mode==='walk'?-1.31:.1,mode==='walk'?1.31:1.46);flight=null;dirty=true;}p.x=e.clientX;p.y=e.clientY;});canvas.addEventListener('pointerup',e=>{const p=pointers.get(e.pointerId);if(p&&p.d<5&&pointers.size===1&&mode==='air')pick(e);pointers.delete(e.pointerId);});for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>pointers.delete(e.pointerId));canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(T.MathUtils.clamp(e.deltaY*.0012,-.26,.26));},{passive:false});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.dispatchEvent(new Event('scene-failed'));});
  function moveWalk(dt){if(mode!=='walk'||flight)return;const key=(a,b)=>keys.has(a)||keys.has(b)?1:0,f=axes[1]+key('KeyW','ArrowUp')-key('KeyS','ArrowDown'),s=axes[0]+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft');if(!f&&!s)return;const k=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?11:5.7)/Math.max(1,Math.hypot(f,s)),x=target.x+k*(s*Math.cos(target.yaw)-f*Math.sin(target.yaw)),z=target.z+k*(-s*Math.sin(target.yaw)-f*Math.cos(target.yaw));if(free(x,target.z))target.x=x;if(free(target.x,z))target.z=z;dirty=true;}
  function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if(!visible)return;moveWalk(dt);if(orbit&&!flight){target.yaw+=dt*.118;dirty=true;}if(!dirty&&!flight&&!isWinter)return;camera.fov=pose(target);camera.position.copy(position);camera.quaternion.copy(quat);if(flight){const t=Math.min(1,(now-flight.t)/880),k=t*t*(3-2*t);camera.position.lerp(flight.p,1-k);camera.quaternion.slerp(flight.q,1-k);camera.fov+=(flight.fov-camera.fov)*(1-k);if(t===1)flight=null;}if(isWinter){snow.position.copy(camera.position);for(let i=1;i<flakes.length;i+=3){flakes[i]-=dt*2.7;if(flakes[i]<-38)flakes[i]+=76;}snowGeo.attributes.position.needsUpdate=true;}camera.updateProjectionMatrix();renderer.render(scene,camera);dirty=false;canvas.dataset.ready=flight?'moving':'ready';canvas.dataset.pose=[...camera.position.toArray(),...camera.quaternion.toArray()].map(n=>n.toFixed(3)).join(',');canvas.dataset.drawCalls=String(renderer.info.render.calls);}
  requestAnimationFrame(frame);return {focus,overview,startWalk,zoom,season,resize,setVisible(v){visible=v;dirty=true;if(v)resize();},setKey(k,down){if(down)keys.add(k);else keys.delete(k);},clear(){keys.clear();axes.fill(0);},joystick(x,y){axes[0]=x;axes[1]=y;},toggleOrbit(){orbit=!orbit;},isOrbiting(){return orbit;}};
}
