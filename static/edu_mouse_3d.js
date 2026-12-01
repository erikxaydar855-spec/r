// ITube Phase 5 v7 — six-hole Three.js arcade with head-contact toy mallet and orbiting stars.
// Uses a playful toy mallet and a dodging mouse; no textures or model licenses required.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js';

const stage=document.getElementById('eg-mouse-three-stage');
const land=stage?.closest('.eg-mouse-land');
const status=document.getElementById('eg-mouse-stage-status');
if(stage && land){
  let renderer, scene, camera;
  const world=new THREE.Group();
  const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
  const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x);};
  const easeOut=(x)=>1-Math.pow(1-clamp(x),3);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const lowMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Six distinct holes (two staggered rows). Select per round, not per click.
  const holes=[
    {x:-2.85,z:-1.55},{x:0,z:-1.65},{x:2.85,z:-1.55},
    {x:-2.85,z:1.60},{x:0,z:1.48},{x:2.85,z:1.60}
  ];
  const gameId=stage.dataset.runId||'local';
  let round=Number(stage.dataset.round)||1;
  function pickHole(){
    const key='itube.mouse6.'+gameId;
    let previous=null;
    try{previous=JSON.parse(sessionStorage.getItem(key)||'null');}catch(_){/* private browsing may block storage */}
    if(previous && previous.round===round && Number.isInteger(previous.index) && previous.index>=0 && previous.index<holes.length){
      return previous.index; // refreshing one question should not teleport the mouse
    }
    let index=Math.floor(Math.random()*holes.length);
    if(previous && Number.isInteger(previous.index) && index===previous.index){
      index=(index+1+Math.floor(Math.random()*(holes.length-1)))%holes.length;
    }
    try{sessionStorage.setItem(key,JSON.stringify({round,index}));}catch(_){/* in-memory fallback */}
    return index;
  }
  let activeHoleIndex=pickHole();
  let targetHole=holes[activeHoleIndex];
  let halo=null,rimLamp=null,resizeObserver=null;
  const mouseRoot=new THREE.Group();
  const head=new THREE.Group();
  const tool=new THREE.Group();
  const sparks=new THREE.Group();
  const phantoms=[];
  let action=null, actionPromise=null, actionCompleted=false, lastActionCorrect=false, request=0, destroyed=false;
  const shadowMat=new THREE.MeshStandardMaterial({color:0x4c4248,roughness:1});
  const groundMat=new THREE.MeshStandardMaterial({color:0x789b70,roughness:1});
  const furMain=new THREE.MeshStandardMaterial({color:0x938d85,roughness:1});
  const furLight=new THREE.MeshStandardMaterial({color:0xc6c0b4,roughness:1});
  const earMat=new THREE.MeshStandardMaterial({color:0xb7a99d,roughness:.9});
  const innerEarMat=new THREE.MeshStandardMaterial({color:0xc3818a,roughness:.9});
  const pink=new THREE.MeshStandardMaterial({color:0xca8491,roughness:.52});
  const obsidian=new THREE.MeshPhysicalMaterial({color:0x131525,roughness:.08,clearcoat:1,clearcoatRoughness:.06});
  const noseMat=new THREE.MeshPhysicalMaterial({color:0xab6b76,roughness:.32,clearcoat:.35});
  const whiskerMat=new THREE.MeshStandardMaterial({color:0x5a5057,roughness:1});
  const metal=new THREE.MeshStandardMaterial({color:0xd1dee9,metalness:.74,roughness:.21});
  const gold=new THREE.MeshStandardMaterial({color:0xe2b768,metalness:.67,roughness:.28});
  const wood=new THREE.MeshStandardMaterial({color:0x965a35,roughness:.6});
  // Reusable soft 3D arcade stars, with per-star material for independent shimmer.
  const starPalette=[0xffe06c,0xffb64b,0xfff6ba,0xffffff,0xf9cb63,0xffd77c];
  function ellipse(parent,mat,pos,scale,segments=32){
    const m=new THREE.Mesh(new THREE.SphereGeometry(1,segments,20),mat);
    m.position.set(...pos);m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function tube(parent,points,radius,mat){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const m=new THREE.Mesh(new THREE.TubeGeometry(curve,16,radius,5,false),mat);
    m.castShadow=true;parent.add(m);return m;
  }
  function makeTuft(x,z,height,seed){
    for(let k=0;k<4;k++){
      const angle=(seed*2.7+k*1.57), dx=Math.cos(angle)*(.13+k*.025),dz=Math.sin(angle)*(.13+k*.025);
      const points=[[x,0,z],[x+dx*.3,height*.6,z+dz*.2],[x+dx,height,z+dz]];
      tube(world,points,.007,new THREE.MeshStandardMaterial({color:k%2?0x5a8652:0x8caf71,roughness:1}));
    }
  }
  function furStrands(group,centre,scale,count,seed){
    // Small geometry lines on the surfaces catch directional light as individual fine hairs.
    let state=seed>>>0;const random=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
    const pts=[];
    for(let i=0;i<count;i++){
      const theta=random()*Math.PI*2, v=random()*2-1, s=Math.sqrt(1-v*v);
      const nx=Math.cos(theta)*s,ny=v,nz=Math.sin(theta)*s;
      const x=centre[0]+nx*scale[0],y=centre[1]+ny*scale[1],z=centre[2]+nz*scale[2];
      if(ny<-.45)continue;
      pts.push(x,y,z,x+nx*(.032+random()*.039),y+ny*.035+.011,z+nz*.045);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    const lines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xbcb5a9,transparent:true,opacity:.42,depthWrite:false}));
    group.add(lines);
  }
  function addMouse(){
    // Tactile 3D model: separate body, head, facial geometry, ears, whiskers and tail.
    ellipse(mouseRoot,furMain,[0,.63,-.2],[.59,.56,.86]);
    ellipse(mouseRoot,furLight,[0,.55,.43],[.32,.32,.19]);
    tube(mouseRoot,[[0,.38,-.94],[.30,.34,-1.29],[.55,.54,-1.47],[.41,.78,-1.73]],.073,pink);
    for(const x of [-.35,.35]){
      ellipse(mouseRoot,furMain,[x,.17,.56],[.17,.12,.29]);
      ellipse(mouseRoot,furMain,[x,.2,-.54],[.16,.14,.28]);
    }
    ellipse(head,furMain,[0,1.14,.28],[.59,.53,.52]);
    for(const side of [-1,1]){
      const ear=ellipse(head,earMat,[side*.45,1.59,.08],[.3,.39,.155]);
      ear.rotation.z=side*.27;
      const inside=ellipse(head,innerEarMat,[side*.45,1.59,.203],[.225,.295,.073]);inside.rotation.z=side*.27;
      ellipse(head,furLight,[side*.22,.95,.7],[.27,.22,.26]);
      ellipse(head,obsidian,[side*.235,1.205,.755],[.102,.133,.055],24);
      ellipse(head,new THREE.MeshBasicMaterial({color:0xffffff}),[side*.215,1.26,.809],[.026,.033,.009],16);
      for(let i=0;i<3;i++){
        const yy=.95+(i-1)*.075;
        tube(head,[[side*.2,yy,.89],[side*.61,yy+(i-1)*.09,.92],[side*(1.03+i*.03),yy+(i-1)*.13,.89]],.008,whiskerMat);
      }
    }
    ellipse(head,noseMat,[0,.98,.98],[.16,.103,.11]);
    tube(head,[[0,.92,.999],[0,.86,1.002],[-.1,.82,.975]],.011,whiskerMat);
    tube(head,[[0,.86,1.002],[.10,.82,.975]],.011,whiskerMat);
    furStrands(mouseRoot,[0,.63,-.2],[.59,.56,.86],650,742314);
    furStrands(head,[0,1.14,.28],[.59,.53,.52],720,916241);
    mouseRoot.add(head);
    mouseRoot.scale.setScalar(.72);
    mouseRoot.position.set(targetHole.x,-1.48,targetHole.z-.12);
    world.add(mouseRoot);
  }
  function addMallet(){
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(.09,.115,1.36,20),wood);
    handle.position.y=-.07;handle.castShadow=true;tool.add(handle);
    // Horizontal soft-face practice mallet, not a sharp implement.
    const headMesh=new THREE.Mesh(new THREE.CylinderGeometry(.26,.27,.81,32),metal);
    headMesh.rotation.z=Math.PI/2;headMesh.position.y=-.76;headMesh.castShadow=true;tool.add(headMesh);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(.255,.025,9,38),gold);rim.position.set(.36,-.76,0);rim.rotation.y=Math.PI/2;tool.add(rim);
    const rim2=rim.clone();rim2.position.x=-.36;tool.add(rim2);
    for(let j=0;j<4;j++){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.105,.012,6,30),gold);
      ring.position.y=-.35+j*.14;ring.rotation.x=Math.PI/2;tool.add(ring);
    }
    world.add(tool);
  }
  function addEnvironment(){
    scene.background=new THREE.Color(0xb7d3e5);
    scene.fog=new THREE.Fog(0xb7d3e5,15,29);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),groundMat);
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;world.add(floor);
    const holeDark=new THREE.MeshStandardMaterial({color:0x18151b,roughness:1,side:THREE.DoubleSide});
    const edge=new THREE.MeshStandardMaterial({color:0x775642,roughness:1});
    const lightEdge=new THREE.MeshStandardMaterial({color:0xa1805d,roughness:1});
    const grassMat=new THREE.MeshStandardMaterial({color:0x8fb87d,roughness:1});
    const rockMat=new THREE.MeshStandardMaterial({color:0xaaa19b,roughness:1});
    for(let h=0;h<holes.length;h++){
      const spot=holes[h];
      // Real 3D torus rims and dark hole discs. No fake painted holes.
      const dark=new THREE.Mesh(new THREE.CircleGeometry(.77,56),holeDark);
      dark.rotation.x=-Math.PI/2;dark.position.set(spot.x,.012,spot.z+.14);world.add(dark);
      const rim=new THREE.Mesh(new THREE.TorusGeometry(.79,.16,12,64),edge);
      rim.rotation.x=Math.PI/2;rim.position.set(spot.x,.09,spot.z+.14);
      rim.scale.y=.78;rim.receiveShadow=true;rim.castShadow=true;world.add(rim);
      const lip=new THREE.Mesh(new THREE.TorusGeometry(.90,.037,8,64),lightEdge);
      lip.rotation.x=Math.PI/2;lip.position.set(spot.x,.08,spot.z+.14);
      lip.scale.y=.79;world.add(lip);
      // Irregular grass and stones distinguish all six holes at a glance.
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4+.15*h, r=1.05+(i%3)*.085;
        const g=ellipse(world,grassMat,[spot.x+Math.cos(a)*r,.016,spot.z+.14+Math.sin(a)*r],[.11,.04,.075],12);
        g.castShadow=false;
      }
      for(let i=0;i<3;i++){
        const a=(h*1.97+i*2.25);
        makeTuft(spot.x+Math.cos(a)*1.35,spot.z+.14+Math.sin(a)*1.27,.13+.045*i,h*13+i);
      }
      for(let i=0;i<4;i++){
        const a=h*1.56+i*1.4,r=1.1+.11*(i%3);
        const rock=ellipse(world,rockMat,[spot.x+Math.cos(a)*r,.04,spot.z+.14+Math.sin(a)*r],[.07,.04,.055],12);
        rock.castShadow=false;
      }
    }
    // A slight highlight shows the active position without giving a text hint.
    halo=new THREE.Mesh(new THREE.RingGeometry(.95,1.09,56),new THREE.MeshBasicMaterial({color:0xffe9a1,side:THREE.DoubleSide,transparent:true,opacity:.26,depthWrite:false}));
    halo.rotation.x=-Math.PI/2;halo.position.set(targetHole.x,.021,targetHole.z+.14);halo.userData.isHalo=true;
    world.add(halo);
    const key=new THREE.DirectionalLight(0xffe3bd,3.2);
    key.position.set(-4,9,7);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-9;key.shadow.bias=-.0015;scene.add(key);
    scene.add(new THREE.HemisphereLight(0xf1faff,0x485a43,2.2));
    const fill=new THREE.DirectionalLight(0x8cb8ff,1.35);fill.position.set(6,5,-5);scene.add(fill);
    rimLamp=new THREE.PointLight(0xffd992,10,7);rimLamp.position.set(targetHole.x-1,3,targetHole.z+2);scene.add(rimLamp);
    // Six individual five-point stars orbit above the mouse's head after a correct answer.
    // These are non-injury reward effects (no flash, blood, or scary reaction).
    const starShape=new THREE.Shape();
    for(let p=0;p<10;p++){
      const angle=-Math.PI/2+p*Math.PI/5;
      const r=p%2===0?.14:.068;
      const x=Math.cos(angle)*r,y=Math.sin(angle)*r;
      if(p===0)starShape.moveTo(x,y);else starShape.lineTo(x,y);
    }
    starShape.closePath();
    const starGeo=new THREE.ShapeGeometry(starShape);
    for(let i=0;i<6;i++){
      const star=new THREE.Mesh(starGeo,new THREE.MeshBasicMaterial({
        color:starPalette[i],side:THREE.DoubleSide,transparent:true,opacity:0,
        depthWrite:false,depthTest:true
      }));
      star.userData.angle=i*Math.PI*2/6;
      star.renderOrder=3;
      sparks.add(star);
    }
    sparks.position.set(targetHole.x,1.45,targetHole.z+.42);
    sparks.visible=false;world.add(sparks);
  }
  function resize(){
    if(!renderer||destroyed)return;
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    renderer.setSize(w,h,false);camera.aspect=w/h;
    // Frame all six holes on both mobile and desktop, while retaining useful 3D depth.
    if(w<640){
      camera.fov=42;camera.position.set(0,7.25,10.4);camera.lookAt(0,.35,.05);
    }else{
      camera.fov=38;camera.position.set(0,5.65,8.9);camera.lookAt(0,.45,0);
    }
    camera.updateProjectionMatrix();
  }
  function tick(now){
    if(destroyed)return;
    const t=now/1000;
    const hx=targetHole.x,hz=targetHole.z;
    // Mouse's crown is ~1.23 world units above the grass when fully visible.
    // The mallet head is built at local y=-.76 with radius .26.
    const idleX=hx+1.48,idleY=2.55,idleZ=hz+.70;
    const hitX=hx+.14,hitY=2.11,hitZ=hz+.24;
    let mouseY=.03,hammerX=idleX,hammerY=idleY,hammerZ=idleZ;
    let hammerRotate=-.67,starOpacity=0,starSpin=0,headWobble=0,mouseBounce=0;
    const current=action;
    if(!current){
      // Correct: stay visible after the stars, right until the next question.
      // Wrong or timed out: hide in the hole and remain hidden.
      mouseY=actionCompleted?(lastActionCorrect?.03:-1.52)
        :-1.52+1.55*easeOut((now-(window.__itubeMouseMount||now))/730);
      if(!actionCompleted)mouseY+=Math.sin(t*3)*.014;
    }else{
      const elapsed=(now-current.start)/1000;
      if(current.correct){
        // Five-second question has finished. No mouse retreat on correct answers.
        // Lift the soft toy mallet, swing precisely onto the mouse's forehead,
        // hold a brief contact, then retract as stars circle above the head.
        const raise=smooth(elapsed/.40);
        const swing=smooth((elapsed-.39)/.48);
        const retract=smooth((elapsed-1.13)/.50);
        hammerX=lerp(idleX,hitX,swing);
        hammerX=lerp(hammerX,idleX,retract);
        hammerY=idleY+.44*raise-(idleY+.44-hitY)*swing;
        hammerY=lerp(hammerY,idleY,retract);
        hammerZ=lerp(idleZ,hitZ,swing);
        hammerZ=lerp(hammerZ,idleZ,retract);
        hammerRotate=-.67-.24*raise+.54*swing-.30*retract;
        // Very small playful bounce; the mouse stays above its hole.
        const bump=smooth((elapsed-.85)/.07)*(1-smooth((elapsed-1.20)/.32));
        mouseBounce=-.095*bump;
        headWobble=bump*Math.sin((elapsed-.85)*21)*.12;
        // Stars start at contact and remain visible long enough to be appreciated.
        const starAppear=smooth((elapsed-.86)/.16);
        const starFade=1-smooth((elapsed-2.45)/.48);
        starOpacity=starAppear*starFade;
        starSpin=Math.max(0,elapsed-.86)*5.3;
        mouseY=.03+mouseBounce;
      }else{
        // Incorrect answer or timeout: no mallet strike, no stars, just retreat.
        mouseY=.03-1.57*smooth((elapsed-.08)/.87);
        hammerY=idleY+Math.sin(elapsed*3)*.055;
      }
      const required=current.correct?3.02:1.68;
      if(elapsed>=required){
        actionCompleted=true;
        lastActionCorrect=current.correct;
        action=null;actionPromise=null;
        current.resolve?.();
      }
    }
    mouseRoot.position.y=mouseY;
    head.rotation.y=Math.sin(t*1.65)*.035;
    head.rotation.z=Math.sin(t*1.83)*.014+headWobble;
    tool.position.set(hammerX,hammerY+(!current?Math.sin(t*2.1)*.07:0),hammerZ);
    tool.rotation.set(.06,-.20,hammerRotate);
    sparks.visible=starOpacity>.012;
    for(const p of sparks.children){
      const a=p.userData.angle+starSpin;
      p.position.set(Math.cos(a)*.55,Math.sin(a)*.22,Math.sin(a)*.075);
      p.rotation.z=-starSpin*.45;
      p.scale.setScalar(1+.11*Math.sin(t*9+p.userData.angle));
      p.material.opacity=starOpacity*(.80+.20*Math.sin(t*6+p.userData.angle));
    }
    // Preserve subtle scene movement on all six target positions.
    if(!lowMotion){world.rotation.y=Math.sin(t*.24)*.007;}
    renderer.render(scene,camera);
    request=requestAnimationFrame(tick);
  }
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.8));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.12;
    stage.appendChild(renderer.domElement);
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(37,1,.1,55);
    scene.add(world);addEnvironment();addMouse();addMallet();
    resize();window.addEventListener('resize',resize,{passive:true});
    if(window.ResizeObserver){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);}
    window.__itubeMouseMount=performance.now();
    tick(performance.now());
    land.classList.add('is-three-ready');
    if(status){status.textContent='✨ 6 ta 3D teshik tayyor · sichqonchani kuzating';status.classList.add('is-ready');}
    const dispose3d=()=>{
      if(destroyed)return;
      destroyed=true;
      cancelAnimationFrame(request);
      if(resizeObserver)resizeObserver.disconnect();
      window.removeEventListener('resize',resize);
      renderer.dispose();
    };
    // The canvas, scene, mouse and mallet stay mounted between questions.
    // Only the active target and 3D character positions are updated.
    const setRound=(nextNumber)=>{
      const n=Number(nextNumber);
      if(!Number.isInteger(n)||n<1)return false;
      if(n===round)return true;
      if(action)return false;
      round=n;
      activeHoleIndex=pickHole();
      targetHole=holes[activeHoleIndex];
      stage.dataset.round=String(n);
      mouseRoot.position.set(targetHole.x,-1.52,targetHole.z-.12);
      head.rotation.set(0,0,0);
      if(halo)halo.position.set(targetHole.x,.021,targetHole.z+.14);
      if(rimLamp)rimLamp.position.set(targetHole.x-1,3,targetHole.z+2);
      sparks.position.set(targetHole.x,1.45,targetHole.z+.42);
      sparks.visible=false;
      actionCompleted=false;
      lastActionCorrect=false;
      actionPromise=null;
      window.__itubeMouseMount=performance.now();
      return true;
    };
    window.ITubeMouse3D={
      setRound,
      dispose:dispose3d,
      playResult(correct){
        if(action)return actionPromise; // never skip the same strike on repeated calls
        actionPromise=new Promise(resolve=>{
          actionCompleted=false;
          lastActionCorrect=false;
          action={correct:!!correct,start:performance.now(),resolve};
        });
        return actionPromise;
      },
      getActiveHole(){return activeHoleIndex+1;},
      getHoleCount(){return holes.length;}
    };
    window.addEventListener('pagehide',dispose3d,{once:true});
  }catch(err){
    if(status){status.textContent='3D ishlamadi: oddiy animatsiya ishlaydi';status.classList.add('is-error');}
    if(renderer){try{renderer.dispose();}catch(_){}}
    console.warn('ITube 3D scene fallback:',err);
  }
}
