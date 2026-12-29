function createScene(canvas, onPick) {
  const T=THREE, scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.15,1100);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  scene.background=new T.Color('#b6c8c0');
  scene.fog=new T.FogExp2('#b6c8c0',.00076);
  const ambient=new T.HemisphereLight('#e5f2fc','#99987a',1.44);
  const sun=new T.DirectionalLight('#fff0d4',2.55);
  sun.position.set(-118,170,102);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-209,right:209,top:193,bottom:-193,near:1,far:530});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00015;sun.shadow.normalBias=.22;
  scene.add(ambient,sun);

  const cache=new Map(), buckets=new Map(), pickables=[];
  const boxGeo=new T.BoxGeometry(), crownGeo=new T.IcosahedronGeometry(1,1), trunkGeo=new T.CylinderGeometry(.68,1,1,7);
  let seed=33921;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function material(color){
    if(typeof color!=='string') return color;
    if(!cache.has(color))cache.set(color,new T.MeshStandardMaterial({color,roughness:.83}));
    return cache.get(color);
  }
  const groundMaterial=material('#849878'), greenMaterial=material('#748b66');
  const needles=['#4f6c55','#607f5b','#739164','#577259'].map(material);
  function texture(paint){
    const c=document.createElement('canvas');c.width=c.height=128;
    paint(c.getContext('2d'));const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
  }
  const glass=new T.MeshStandardMaterial({roughness:.56,metalness:.17,map:texture(c=>{
    const g=c.createLinearGradient(0,0,9,128);g.addColorStop(0,'#83a0a9');g.addColorStop(.55,'#4e737e');g.addColorStop(1,'#2c4955');
    c.fillStyle=g;c.fillRect(0,0,128,128);c.fillStyle='#cee1de48';c.fillRect(0,14,128,2);c.fillStyle='#273e4550';c.fillRect(0,109,128,11);
  })});
  const stone=new T.MeshStandardMaterial({roughness:.91,map:texture(c=>{
    c.fillStyle='#d5d0bf';c.fillRect(0,0,128,128);
    for(let i=0;i<8600;i++){c.fillStyle=i%3?'#746d5525':'#fff6df77';c.fillRect(rand()*128,rand()*128,1+rand()*2,1);}
    c.fillStyle='#a8a394';c.fillRect(0,0,128,1);c.fillRect(0,0,1,128);
  })});
  stone.map.wrapS=stone.map.wrapT=T.RepeatWrapping;stone.map.repeat.set(.25,.46);stone.map.anisotropy=4;
  function instance(geo,x,y,z,w,h,d,color,angle=0,shadow=true){
    const mat=material(color), key=`${geo.id}/${mat.id}/${shadow}`;
    if(!buckets.has(key))buckets.set(key,{geo,mat,shadow,matrices:[]});
    const tm=new T.Matrix4().makeRotationY(angle);
    tm.scale(new T.Vector3(w,h,d));tm.setPosition(x,y,z);
    buckets.get(key).matrices.push(tm);
  }
  const box=(x,y,z,w,h,d,color,a=0,shadow=true)=>instance(boxGeo,x,y+h/2,z,w,h,d,color,a,shadow);
  function polygonShape(poly){return new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));}
  function mesh(geo,mat,id,shadow=true){
    const object=new T.Mesh(geo,material(mat));object.castShadow=shadow;object.receiveShadow=true;
    if(id){object.userData.place=id;pickables.push(object);}
    scene.add(object);return object;
  }
  function slab(poly,y,mat,id){
    const geo=new T.ShapeGeometry(polygonShape(poly));geo.rotateX(-Math.PI/2);
    const obj=mesh(geo,mat,id,false);obj.position.y=y;return obj;
  }
  function solid(poly,y,height,mat,id){
    const geo=new T.ExtrudeGeometry(polygonShape(poly),{depth:height,bevelEnabled:false});
    geo.rotateX(-Math.PI/2);geo.translate(0,y,0);
    return mesh(geo,mat,id);
  }
  function local(s,u,v){const c=Math.cos(s.angle),a=Math.sin(s.angle);return [s.x+u*c+v*a,s.z-u*a+v*c];}
  function localBox(s,u,v,y,w,h,d,m){const [x,z]=local(s,u,v);box(x,y,z,w,h,d,m,s.angle);}
  function localOutline(s,w,d){return rect(w,d).map(([u,v])=>local(s,u,v));}
  function stripe(a,b,width,y,mat){
    const vx=b[0]-a[0],vz=b[1]-a[1];
    box((a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(vx,vz),.025,width,mat,-Math.atan2(vz,vx),false);
  }
  function tube(points,radius,mat){
    const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
    mesh(new T.TubeGeometry(curve,Math.max(14,points.length*2),radius,6,false),mat,null,false);
  }

  box(0,-4,0,1800,3.8,1800,'#aab8a3',0,false);
  solid(chamfer(346,306),-.82,.78,groundMaterial);
  const lawns=[[-92,114,124,65],[-111,-91,93,76],[118,22,82,71],[115,-83,85,58],[-1,39,65,57]];
  for(const [x,z,w,d] of lawns)slab(chamfer(w,d).map(([a,b])=>[a+x,b+z]),-.02,greenMaterial);
  for(const [i,{p,w}] of ROADS.entries()){
    stripe(...p,w+2.6,.005+i*.006,'#dcd5bd');stripe(...p,w,.046+i*.009,'#626b69');
    if(w>8) for(let z=-137;z<137;z+=7)stripe([p[0][0],z],[p[0][0],z+3.1],.13,.065,'#e6d9ac');
  }
  for(const [i,path] of WALKS.entries())stripe(...path,path[0][0]===0?13:2.8,-.012+i*.004,'#c7c1aa');
  for(const z of [-43,66])for(let x=43.6;x<=52.4;x+=1.24)stripe([x,z-2],[x,z+2],.54,.116,'#e0dbca');

  function facade(s,color,trim,{spacing=3.1,band=false,skipFront=false}={}){
    const poly=s.outline;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      if(length<3 || (skipFront&&i===0))continue;
      const angle=-Math.atan2(dz,dx),nx=dz/length,nz=-dx/length,count=Math.max(1,Math.floor((length-1.6)/spacing));
      function part(t,y,w,h,d,offset,m){box(a[0]+dx*t+nx*offset,y,a[1]+dz*t+nz*offset,w,h,d,m,angle);}
      part(.5,.4,length,.43,.24,.05,trim);
      for(let y=1.48;y+1.85<s.h-.22;y+=3.05){
        if(band)part(.5,y-.23,length,.17,.22,.11,trim);
        for(let j=0;j<count;j++){
          const t=(j+.5)/count,w=Math.min(spacing*.67,1.9);
          part(t,y-.11,w+.22,1.71,.19,.075,trim);
          part(t,y,w,1.47,.07,.186,(i+j+Math.round(y))%10===0?'#ab9578':glass);
          part(t,y,.075,1.48,.055,.232,'#8e9c99');
          part(t,y-.78,w+.38,.09,.27,.17,color);
          part(t,y+.79,w+.31,.075,.22,.16,trim);
          part(t,y-.14,w+.3,.1,.34,.15,color);
        }
      }
      if(s.district==='academic')for(let j=1;j<count;j+=2)part(j/count,.6,.18,s.h-.86,.33,.2,trim);
    }
  }
  function entry(s,width,depth,wall,front=s.d/2){
    localBox(s,0,front+.18,0,width+2.1,5.15,.42,wall);
    localBox(s,0,front+.43,.27,width,4.42,.12,glass);
    for(let j=-2;j<=2;j++)localBox(s,j*width*.19,front+.54,.25,.11,4.44,.14,'#b9bdb2');
    // Make the entrance read as a recessed double-door vestibule, not a blank glass panel.
    localBox(s,0,front+.62,3.64,width*.77,.12,.13,'#d6d1c2');
    localBox(s,-width*.27,front+.63,1.84,width*.25,3.58,.14,'#40585b');
    localBox(s,width*.27,front+.63,1.84,width*.25,3.58,.14,'#40585b');
    for(const side of [-1,1]){
      localBox(s,side*width*.045,front+.72,1.6,.065,1.06,.12,'#d4c9a7');
      localBox(s,side*width*.045,front+.70,2.2,.16,.1,.11,'#d4c9a7');
    }
    localBox(s,0,front+depth*.46,4.55,width+1.9,.45,depth,wall);
    localBox(s,0,front+depth*.46,4.81,width+2.35,.12,depth+.22,'#b9b5a8');
    for(let a of [-1,1])localBox(s,a*(width*.52+.48),front+depth*.77,0,.37,4.55,.37,wall);
    for(let a of [-.28,0,.28])localBox(s,a*width,front+depth*.46,4.735,.24,.09,.2,'#f2dfae');
    for(let j=0;j<3;j++)localBox(s,0,front+depth*.53+j*.42,.015,width+2.9+j*.45,(3-j)*.16,depth*.77+j*.83,'#b3b0a1');
  }
  function label(s,text,u,v,y,w){
    const c=document.createElement('canvas');c.width=512;c.height=100;
    const ctx=c.getContext('2d');ctx.fillStyle='#283e39';ctx.fillRect(0,0,512,100);ctx.strokeStyle='#c2ab7b';ctx.lineWidth=6;ctx.strokeRect(4,4,504,92);
    ctx.fillStyle='#faf0d7';ctx.font=`600 ${text.length>6?48:57}px Microsoft YaHei`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,51,486);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const obj=mesh(new T.PlaneGeometry(w,w/5.12),new T.MeshBasicMaterial({map}),null,false);
    const [x,z]=local(s,u,v);obj.position.set(x,y,z);obj.rotation.y=s.angle;
  }
  function roofPlant(s,wall,trim){
    if(s.h<12||!['flat','court','residence'].includes(s.kind))return;
    const hash=[...s.id].reduce((n,c)=>n+c.charCodeAt(0),0);
    if(hash%3===1)return;
    const u=(hash%2?-.24:.24)*s.w,v=-s.d*.16,w=Math.min(7.2,s.w*.25),d=Math.min(4.8,s.d*.26);
    localBox(s,u,v,s.h+.78,w,1.16,d,wall);
    localBox(s,u,v,s.h+1.39,w+.28,.12,d+.28,trim);
    const units=hash%2?2:3;
    for(let i=0;i<units;i++){
      const x=u-w*.32+i*w*.32;
      localBox(s,x,v+d*.54,s.h+.73,.13,.72,.12,'#88928e');
    }
    for(let i=0;i<2;i++){
      const x=u+(i?1:-1)*w*.27;
      localBox(s,x,v+d*.04,s.h+1.62,Math.min(1.8,w*.24),.34,Math.min(1.45,d*.26),'#aab4af');
    }
  }
  function roofFromStrips(s,halfW,halfD,h,rise,round,mat){
    const vertices=[],segments=round?14:2;
    for(let i=0;i<=segments;i++){
      const t=i/segments,u=(t*2-1)*halfW,y=h+rise*(round?Math.sqrt(Math.max(0,1-(2*t-1)**2)):1-Math.abs(2*t-1));
      for(const v of [-halfD,halfD]){const [x,z]=local(s,u,v);vertices.push(x,y,z);}
    }
    const idx=[];
    for(let i=0;i<segments;i++){
      const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(idx);geo.computeVertexNormals();
    mesh(geo,new T.MeshStandardMaterial({color:mat,roughness:round?.43:.82,side:T.DoubleSide}),s.id);
    for(const v of [-halfD,halfD]){
      const section=[];
      for(let i=0;i<=segments;i++){
        const t=i/segments,[x,z]=local(s,(t*2-1)*halfW,v);
        section.push([x,h+rise*(round?Math.sqrt(Math.max(0,1-(2*t-1)**2)):1-Math.abs(2*t-1)),z]);
      }
      const cap=new T.BufferGeometry();
      const pos=section.flat(),ix=[];
      for(let i=1;i<segments;i++)ix.push(0,i,i+1);
      cap.setAttribute('position',new T.Float32BufferAttribute(pos,3));cap.setIndex(ix);cap.computeVertexNormals();
      mesh(cap,new T.MeshStandardMaterial({color:mat,roughness:.62,side:T.DoubleSide}));
    }
    if(round)for(let v=-halfD+.4;v<=halfD+.1;v+=Math.max(2.4,halfD/3)){
      const points=[];
      for(let j=0;j<=16;j++){const a=j*Math.PI/16,[x,z]=local(s,Math.cos(a)*halfW,v);points.push([x,h+Math.sin(a)*rise+.075,z]);}
      tube(points,.105,'#ddd8c9');
    }
  }
  function library(s){
    const limestone=stone, fin='#e3decb', cap='#a8aaa4';
    solid(s.outline,0,s.h,limestone,s.id);
    solid(s.outline,s.h,.39,fin);
    const f=s.d*.16;
    for(const side of [-1,1]){
      localBox(s,side*25,f+.09,1.1,24.3,17.05,.17,glass);
      for(let j=0;j<9;j++)localBox(s,side*(14.2+j*2.85),f+.35,.25,j%3===0?1.12:.53,18.75,1.05,fin);
      for(let j=1;j<5;j++)localBox(s,side*25,f+.22,j*3.48,24.3,.14,.12,'#8c9a9c');
      localBox(s,side*36.5,-3.3,19.36,5.2,.56,13.4,cap);
    }
    const atrium=s.d*.53;
    localBox(s,0,atrium+.04,.3,30.2,18.55,.16,glass);
    for(let k=-8;k<=8;k++)localBox(s,k*1.77,atrium+.22,1.2,k%4===0?.19:.084,17.9,.21,'#b1bdbb');
    for(let j=1;j<=6;j++)localBox(s,0,atrium+.22,j*2.95,30.4,.11,.14,'#96a5a4');
    roofFromStrips(s,13,9.3,s.h+.4,4.5,true,'#71919a');
    entry(s,14.4,3.8,fin,atrium);
    label(s,'图书馆',0,atrium+3.81,5.45,7.3);
    for(let i=0;i<7;i++)localBox(s,0,atrium+3.4+i*.45,.032,17+i*.7,(7-i)*.12,.55,'#c0bdad');
  }
  function building(s){
    const palette={academic:['#d4c2aa','#cbb49a','#e3d8c3'],residence:['#cbb398','#ac7965','#e3d3b6'],dining:['#dbb794','#b27959','#ecd6b6'],sport:['#bdc9b0','#8c9c8b','#dce0cc'],service:['#d2c9b9','#9e9c9b','#e2daca'],gate:['#c0c4ae','#949c8a','#dfd8bf']};
    const [wall,trim,light]=palette[s.district];
    solid(s.outline,0,.47,trim,s.id);solid(s.outline,.47,s.h-.47,wall,s.id);
    solid(s.outline,s.h,.35,light);
    facade(s,light,trim,{spacing:s.district==='residence'?2.9:3.55,band:s.district==='residence'||s.kind==='terrace'});
    if(s.kind==='gable')roofFromStrips({...s,angle:s.angle+Math.PI/2},s.d*.55,s.w*.515,s.h+.36,s.d*.21,false,'#974f43');
    if(s.kind==='vault')roofFromStrips(s,s.w*.39,s.d*.44,s.h+.38,4.1,true,'#859b91');
    if(s.kind==='tower'){
      localBox(s,0,-1,s.h,13.4,6.6,11.3,light);
      localBox(s,0,-1,s.h+6.6,14.3,.45,12.2,trim);
      const [x,z]=local(s,0,-1);
      const pyramid=mesh(new T.ConeGeometry(9.4,4.5,4,1,false,Math.PI/4), '#a85846',s.id);
      pyramid.position.set(x,s.h+9.25,z);pyramid.rotation.y=s.angle;
      for(let j=-2;j<=2;j++)localBox(s,j*2.2,4.68,s.h+.95,1.2,4.2,.22,glass);
    }
    if(s.kind==='terrace'||s.kind==='wing'||s.kind==='residence'){
      const raised=s.kind==='terrace'?s.w*.63:s.w*.33;
      localBox(s,-s.w*.13,-s.d*.13,s.h+.35,raised,s.kind==='terrace'?2.25:.85,s.d*.45,wall);
      localBox(s,-s.w*.13,-s.d*.13,s.h+(s.kind==='terrace'?2.6:1.2),raised+.5,.18,s.d*.47,light);
      if(s.kind==='terrace')for(let u=-s.w*.36;u<s.w*.23;u+=2.65)localBox(s,u,s.d*.095,s.h+.7,1.55,1.2,.19,glass);
    }
    roofPlant(s,wall,light);
    if(s.kind==='court'||s.kind==='tower')entry(s,Math.min(11,s.w*.32),2.6,light,-s.d*.06);
    else entry(s,Math.min(9,s.w*.33),2.15,light,s.kind==='wing'?s.d*.53:s.d*.5);
    if(s.district==='residence')for(let y=3.4;y<s.h-.7;y+=3.05){
      for(const u of [-s.w*.25,s.w*.25]){
        const front=s.d*.5+.44,bw=s.w*.29;
        localBox(s,u,front,y,bw,.17,.92,light);
        localBox(s,u,front+.43,y+.56,bw,.12,.11,trim);
        localBox(s,u-bw*.49,front+.43,y+.27,.11,.56,.12,trim);
        localBox(s,u+bw*.49,front+.43,y+.27,.11,.56,.12,trim);
        for(let post=-3;post<=3;post++)localBox(s,u+bw*post/6,front+.43,y+.28,.045,.48,.085,'#e5dfcf');
      }
    }
    if(s.known||s.id==='teaching'){
      const face=s.kind==='court'||s.kind==='tower'?-s.d*.06:s.kind==='wing'?s.d*.53:s.d*.5;
      label(s,s.name,0,face+.69,5.48,Math.min(10,s.w*.46));
    }
  }
  const oval=(x,z,w,d,n=64)=>Array.from({length:n},(_,i)=>[x+Math.cos(i/n*Math.PI*2)*w/2,z+Math.sin(i/n*Math.PI*2)*d/2]);
  function circle(x,z,w,d,y,mat,id){return slab(oval(x,z,w,d),y,mat,id);}
  function ring(x,z,w,d,width,y,mat){
    const path=polygonShape(oval(x,z,w,d));
    path.holes.push(new T.Path(oval(x,z,w-width*2,d-width*2).map(([a,b])=>new T.Vector2(a,-b))));
    const geo=new T.ShapeGeometry(path);geo.rotateX(-Math.PI/2);geo.translate(0,y,0);mesh(geo,mat,null,false);
  }
  function track(s){
    const {x,z,w,d}=s;
    circle(x,z,w,d,.061,'#9b5548',s.id);
    for(let i=0;i<7;i++)ring(x,z,w-1.3-i*2.5,d-1.3-i*2.5,.12,.099,'#e9dbc7');
    circle(x,z,w-18.6,d-18.6,.111,'#699065');
    for(let i=0;i<12;i++)box(x,.118,z+(i-5.5)*4.3,42,.012,4.3,i%2?'#6c935f':'#729b66',0,false);
    for(const a of [-1,1]){
      stripe([x-21,z+a*25.8],[x+21,z+a*25.8],.18,.153,'#f1e7d2');
      stripe([x+a*21,z-25.8],[x+a*21,z+25.8],.18,.153,'#f1e7d2');
      box(x,0,z+a*24.5,7.1,2.4,.1,'#e9e9dd');box(x,0,z+a*24.5,6.7,2.15,.16,'#7c9a70');
    }
    stripe([x-21,z],[x+21,z],.18,.153,'#f1e7d2');
    ring(x,z,12.3,12.3,.18,.170,'#f1e7d2');
    for(let i=0;i<5;i++)box(x-41-i*1.16,0,z,1.16,.52+i*.51,44,i%2?'#899d94':'#b2b5a0');
  }
  function plaza(s){
    solid(s.outline,.018,.14,'#d4c8ae',s.id);
    ring(s.x,s.z,23,23,.65,.195,'#a59882');
    circle(s.x,s.z,7.5,7.5,.21,'#86938a');circle(s.x,s.z,6.4,6.4,.242,'#bcb99f');
    box(0,.19,36,3.7,1.45,2.8,'#676b60');
    const bronze=new T.MeshStandardMaterial({color:'#bb8b52',roughness:.33,metalness:.47});
    for(const k of [-1,1]){
      const ring=mesh(new T.TorusGeometry(2.48,.25,12,56),bronze);
      ring.position.set(k*.85,4,36);ring.rotation.set(k*.13,k*.56,k*.14);
    }
  }
  for(const s of SITES){
    if(s.kind==='library')library(s);else if(s.kind==='track')track(s);else if(s.kind==='plaza')plaza(s);else building(s);
  }

  function tree(x,z,h){
    instance(trunkGeo,x,h*.24,z,.135,h*.48,.135,'#675b49');
    for(let i=0;i<4;i++){
      const theta=rand()*6.28,spread=(i?rand()*.19:0)*h;
      instance(crownGeo,x+Math.cos(theta)*spread,h*(.58+rand()*.23),z+Math.sin(theta)*spread,h*(.18+rand()*.08),h*(.21+rand()*.07),h*(.17+rand()*.09),needles[Math.floor(rand()*needles.length)],theta);
    }
  }
  function light(x,z){
    instance(trunkGeo,x,1.66,z,.073,3.32,.073,'#43524d');
    box(x,3.28,z,.45,.16,.28,'#626755');box(x,3.235,z,.35,.075,.22,'#f8deb4');
  }
  for(let z=-129;z<141;z+=10.5)if(Math.abs(z+43)>7&&Math.abs(z-66)>7)for(const x of [39.8,56.2])tree(x,z,5.6+rand()*2.2);
  for(const z of [1,12,23,50,59])for(const x of [-18,18]){
    box(x,.02,z,7,.34,4.5,'#b9b59f');box(x,.35,z,6.7,.08,4.19,'#697d55');
    tree(x,z,5.5+rand()*2);
    for(let j=0;j<10;j++)instance(crownGeo,x+(rand()-.5)*5.7,.49,z+(rand()-.5)*3.3,.19,.13,.19,j%4?'#bfb890':'#b77565',0,false);
  }
  for(let i=0;i<174;i++){
    const x=-171+rand()*342,z=-149+rand()*297, near=SITES.some(s=>Math.abs(x-s.x)<s.w*.56+3&&Math.abs(z-s.z)<s.d*.57+4);
    if(near||Math.abs(x-48)<10||Math.abs(x+55)<5||Math.abs(x-110)<5||Math.abs(z+43)<7||Math.abs(z-66)<7||Math.abs(x)<22&&z>-34&&z<66)continue;
    tree(x,z,4.7+rand()*3.9);
  }
  for(let z=-121;z<128;z+=19)for(const x of [41.2,54.8])light(x,z);
  for(let j=0;j<21;j++){
    const x=j<10?-11+rand()*22:40+rand()*3,z=j<10?-.5+rand()*53:-32+rand()*113;
    for(const dx of [-.117,.117])box(x+dx,.04,z,.13,.79,.146,'#41494d');
    box(x,.83,z,.39,.61,.23,['#b86f58','#e7ddc5','#637787','#657661'][j%4]);
    instance(crownGeo,x,1.56,z,.142,.16,.143,'#bd977c');
  }
  for(const {geo,mat,shadow,matrices} of buckets.values()){
    const m=new T.InstancedMesh(geo,mat,matrices.length);matrices.forEach((v,i)=>m.setMatrixAt(i,v));
    m.castShadow=shadow;m.receiveShadow=true;scene.add(m);
  }
  renderer.shadowMap.needsUpdate=true;

  const flakes=Float32Array.from({length:2100},()=> (rand()-.5)*76);
  const snowGeo=new T.BufferGeometry();snowGeo.setAttribute('position',new T.BufferAttribute(flakes,3));
  const snow=new T.Points(snowGeo,new T.PointsMaterial({color:'#f9fcff',size:.105,transparent:true,opacity:.81}));
  snow.visible=false;scene.add(snow);

  const overviewTarget={x:0,y:0,z:12,yaw:.33,pitch:.98,dist:502};
  let target={...overviewTarget},mode='air',flight=null,dirty=true,visible=true,isWinter=false,orbit=false,last=0,walkPlace='library';
  const keys=new Set(), pointers=new Map(), axes=[0,0], reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const aim=new T.Vector3(), position=new T.Vector3(), quat=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
  const raycaster=new T.Raycaster();
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2350000/(w*h))));renderer.setSize(w,h,false);dirty=true;
  }
  new ResizeObserver(resize).observe(canvas);resize();
  function pose(t){
    const isWalk=mode==='walk', w=canvas.clientWidth,h=canvas.clientHeight;
    const fov=isWalk?70:w/h<.89?53:42;
    if(isWalk){position.set(t.x,1.68,t.z);quat.setFromEuler(euler.set(t.pitch,t.yaw,0,'YXZ'));}
    else{
      const d=t.dist*Math.max(1,1.08/(w/h||1)), c=Math.cos(t.pitch)*d;
      aim.set(t.x,t.y,t.z);position.set(t.x+Math.sin(t.yaw)*c,t.y+Math.sin(t.pitch)*d,t.z+Math.cos(t.yaw)*c);
      quat.setFromRotationMatrix(new T.Matrix4().lookAt(position,aim,camera.up));
    }
    return fov;
  }
  function move(t,m){
    const animate=!reduce.matches&&canvas.dataset.ready&&visible;
    flight=animate?{t:performance.now(),p:camera.position.clone(),q:camera.quaternion.clone(),fov:camera.fov}:null;
    mode=m;target=t;dirty=true;orbit=false;keys.clear();axes.fill(0);canvas.dataset.ready='moving';
  }
  function overview(){move({...overviewTarget},'air');}
  function free(x,z){
    const [west,south,east,north]=CAMPUS_BOUNDS;
    return x>west+1&&x<east&&z>south+1&&z<north-1&&!SITES.some(s=>s.h>4&&Math.abs(s.x-x)<Math.max(s.w,s.d)*.79&&Math.abs(s.z-z)<Math.max(s.w,s.d)*.79&&[[0,0],[-.38,0],[.38,0],[0,-.38],[0,.38]].some(([u,v])=>insidePolygon(x+u,z+v,s.outline)));
  }
  function focus(s, m='air'){
    if(!s){if(m==='walk')s=places.get(walkPlace);else return overview();}
    walkPlace=s.id;
    if(m==='walk'){
      let [x,z]=s.entry||local(s,0,s.d/2+6);
      if(!free(x,z)){for(let i=0;i<12;i++){const a=i*Math.PI/6,xx=s.x+Math.sin(a)*(s.w*.55+7),zz=s.z+Math.cos(a)*(s.d*.55+7);if(free(xx,zz)){x=xx;z=zz;break;}}}
      move({x,z,yaw:Math.atan2(x-s.x,z-s.z),pitch:s.h>10?.13:.018},m);return;
    }
    const [yaw,pitch,dist]=s.view||[s.angle+.42,.42,Math.max(40,Math.max(s.w,s.d)*1.61)];
    move({x:s.x,y:Math.max(1,s.h*.47),z:s.z,yaw,pitch,dist},m);
  }
  function zoom(k){
    if(mode==='walk')return;
    target.dist=T.MathUtils.clamp(target.dist*Math.exp(k),17,650);dirty=true;flight=null;
  }
  function season(winter){
    isWinter=winter;snow.visible=winter;
    scene.background.set(winter?'#c3d6e5':'#b6c8c0');scene.fog.color.copy(scene.background);scene.fog.density=winter?.0017:.00076;
    groundMaterial.color.set(winter?'#dce4e7':'#849878');greenMaterial.color.set(winter?'#c5d4d7':'#748b66');
    needles.forEach((m,i)=>m.color.set((winter?['#a2b2ad','#a4b9b6','#c1ccca','#94a7ac']:['#4f6c55','#607f5b','#739164','#577259'])[i]));
    sun.color.set(winter?'#eef6ff':'#fff0d4');dirty=true;
  }
  function pick(e){
    const b=canvas.getBoundingClientRect();raycaster.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);
    const hit=raycaster.intersectObjects(pickables,false)[0];if(hit)onPick(hit.object.userData.place);
  }
  canvas.addEventListener('pointerdown',e=>{
    orbit=false;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,d:0});
  });
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;p.d+=Math.hypot(dx,dy);
    if(pointers.size===2){
      const other=[...pointers.values()].find(a=>a!==p);zoom(Math.log(Math.max(1,Math.hypot(p.x-other.x,p.y-other.y))/Math.max(1,Math.hypot(e.clientX-other.x,e.clientY-other.y))));
    }else if(p.d>3){
      target.yaw-=dx*.006;
      target.pitch=T.MathUtils.clamp(target.pitch+dy*(mode==='walk'?.0045:.005),mode==='walk'?-1.31:.10,mode==='walk'?1.31:1.46);flight=null;dirty=true;
    }
    p.x=e.clientX;p.y=e.clientY;
  });
  canvas.addEventListener('pointerup',e=>{const p=pointers.get(e.pointerId);if(p&&p.d<5&&pointers.size===1&&mode==='air')pick(e);pointers.delete(e.pointerId);});
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(T.MathUtils.clamp(e.deltaY*.0012,-.26,.26));},{passive:false});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.dispatchEvent(new Event('scene-failed'));});
  function moveWalk(dt){
    if(mode!=='walk'||flight)return;
    const key=(a,b)=>keys.has(a)||keys.has(b)?1:0;
    const f=axes[1]+key('KeyW','ArrowUp')-key('KeyS','ArrowDown'),s=axes[0]+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft');
    if(!f&&!s)return;
    const k=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?11:5.7)/Math.max(1,Math.hypot(f,s));
    const x=target.x+k*(s*Math.cos(target.yaw)-f*Math.sin(target.yaw)),z=target.z+k*(-s*Math.sin(target.yaw)-f*Math.cos(target.yaw));
    if(free(x,target.z))target.x=x;if(free(target.x,z))target.z=z;dirty=true;
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,(now-last)/1000);last=now;
    if(!visible)return;
    moveWalk(dt);
    if(orbit&&!flight){target.yaw+=dt*.118;dirty=true;}
    if(!dirty&&!flight&&!isWinter)return;
    camera.fov=pose(target);camera.position.copy(position);camera.quaternion.copy(quat);
    if(flight){
      const t=Math.min(1,(now-flight.t)/880),k=t*t*(3-2*t);
      camera.position.lerp(flight.p,1-k);camera.quaternion.slerp(flight.q,1-k);camera.fov+=(flight.fov-camera.fov)*(1-k);
      if(t===1)flight=null;
    }
    if(isWinter){snow.position.copy(camera.position);for(let i=1;i<flakes.length;i+=3){flakes[i]-=dt*2.7;if(flakes[i]<-38)flakes[i]+=76;}snowGeo.attributes.position.needsUpdate=true;}
    camera.updateProjectionMatrix();renderer.render(scene,camera);dirty=false;
    canvas.dataset.ready=flight?'moving':'ready';canvas.dataset.pose=[...camera.position.toArray(),...camera.quaternion.toArray()].map(n=>n.toFixed(3)).join(',');
    canvas.dataset.drawCalls=String(renderer.info.render.calls);
  }
  requestAnimationFrame(frame);
  return {focus,overview,zoom,season,resize,setVisible(v){visible=v;dirty=true;if(v)resize();},setKey(k,down){if(down)keys.add(k);else keys.delete(k);},clear(){keys.clear();axes.fill(0);},joystick(x,y){axes[0]=x;axes[1]=y;},toggleOrbit(){orbit=!orbit;},isOrbiting(){return orbit;}};
}
