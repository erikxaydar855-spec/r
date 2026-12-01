// ITube Phase 5 — Tug-of-war Three.js scene and no-reload server-backed gameplay.
// Personal/student scores and correct answers remain authoritative in PostgreSQL.
// The scene uses original geometric characters (no downloaded character models).
(() => {
  'use strict';
  const stage = document.getElementById('eg-rope-three-stage');
  const arena = document.querySelector('.eg-rope-arena');
  if (!stage || !arena) return;

  const runPage = new URL(location.href);
  runPage.searchParams.delete('pull');
  runPage.searchParams.delete('hit');
  const fallbackUrl = runPage.toString();
  let busy = false;
  let timerDeadlineHandled = 0;
  let game3d = null;
  let destroyed = false;
  const lowMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ease = t => {t = clamp(t, 0, 1); return t*t*(3-2*t);};
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const q = (sel) => document.querySelector(sel);
  const putFeedback = (message, good) => {
    const f = q('#eg-feedback');
    if (!f) return;
    f.className = 'eg-feedback';
    f.textContent = message;
    void f.offsetWidth;
    f.className = 'eg-feedback is-visible ' + (good ? 'is-good' : 'is-bad');
  };
  const setDisabled = on => document.querySelectorAll('.eg-answers button').forEach(b => b.disabled = on);

  async function nextPage(url) {
    const response = await fetch(url, {method:'GET', credentials:'same-origin', cache:'no-store', headers:{Accept:'text/html'}});
    if (!response.ok) throw Error('O‘yin sahifasi yuklanmadi: ' + response.status);
    const html = await response.text();
    return new DOMParser().parseFromString(html, 'text/html');
  }
  function updateFromPage(doc) {
    const nextArena = doc.querySelector('.eg-rope-arena');
    if (!nextArena) return false; // finished: show the separate results screen once
    const newHeader = doc.querySelector('.eg-scorebar');
    if (!newHeader) throw Error('Natijalar sarlavhasi topilmadi');
    q('.eg-scorebar')?.replaceWith(document.importNode(newHeader, true));
    const newQuestion = doc.querySelector('#eg-current-question');
    const oldQuestion = q('#eg-current-question');
    if (newQuestion && oldQuestion) oldQuestion.replaceWith(document.importNode(newQuestion, true));
    else if (newQuestion) q('.eg-rope-arena')?.insertAdjacentElement('afterend', document.importNode(newQuestion, true));
    else oldQuestion?.remove();
    const scoreText = doc.querySelector('#eg-rope-caption');
    if (scoreText && q('#eg-rope-caption')) q('#eg-rope-caption').textContent = scoreText.textContent;
    arena.dataset.ropePercent = nextArena.dataset.ropePercent || '50';
    timerDeadlineHandled = 0;
    return true;
  }
  async function handleSubmission(form, button) {
    if (busy) return;
    busy = true;
    setDisabled(true);
    button.classList.add('eg-picked-answer');
    const data = new URLSearchParams(new FormData(form));
    data.set(button.name, button.value);
    try {
      const response = await fetch(form.action, {
        method:'POST', credentials:'same-origin',
        headers:{Accept:'application/json', 'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
        body:data
      });
      if (!response.ok) throw Error('Javob qabul qilinmadi: HTTP ' + response.status);
      if (!response.headers.get('content-type')?.includes('application/json'))
        throw Error('O‘yin holati o‘zgargan. Sahifani qayta sinxronlang.');
      const result = await response.json();
      if (!result.ok || typeof result.url !== 'string') throw Error('Server javobi noto‘g‘ri');
      putFeedback(result.correct ? '⭐ Ajoyib! Arqon tortildi!' : 'Keyingi imkoniyat!', result.correct);
      const doc = await nextPage(result.url);
      const nextArena = doc.querySelector('.eg-rope-arena');
      const targetPercent = nextArena ? Number(nextArena.dataset.ropePercent) : Number(arena.dataset.ropePercent);
      if (game3d) await game3d.play(!!result.correct, Number(result.player), targetPercent);
      else {
        if (result.correct) {
          arena.dataset.pull = String(result.player);
          arena.classList.remove('eg-rope-arena--pull');
          void arena.offsetWidth;
          arena.classList.add('eg-rope-arena--pull');
          const oldMarker = q('.eg-rope-marker'), oldTape = q('.eg-rope-tape');
          if (oldMarker) oldMarker.style.left = `${targetPercent}%`;
          if (oldTape) oldTape.style.left = `${targetPercent}%`;
        }
        await sleep(result.correct ? 1250 : 580);
      }
      if (destroyed) return;
      if (!nextArena) {
        location.assign(result.url); // only once, at the end of the whole game
        return;
      }
      updateFromPage(doc);
      history.replaceState(null, '', fallbackUrl);
    } catch (error) {
      putFeedback('Aloqa xatosi. Yangilash orqali natijani tekshiring.', false);
      console.warn('ITube rope response:', error);
      // Don't resubmit automatically: the server may have already committed the score.
      const f = q('#eg-feedback');
      if (f) {
        const retry = document.createElement('button');
        retry.type = 'button'; retry.className = 'eg-rope-resync'; retry.textContent = 'Natijani yangilash';
        retry.addEventListener('click', async () => {
          try {
            const doc = await nextPage(fallbackUrl);
            if (!updateFromPage(doc)) {location.assign(fallbackUrl); return;}
            busy = false; setDisabled(false);
            f.className = 'eg-feedback';
          } catch(e) {console.warn('Resync failed',e);}
        }, {once:true});
        f.appendChild(document.createElement('div')).appendChild(retry);
      }
      return;
    } finally {
      if (!destroyed && !q('.eg-rope-resync')) {busy = false; setDisabled(false);}
    }
  }
  document.addEventListener('submit', ev => {
    const form = ev.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('.eg-answers[action="/games/answer"]')) return;
    ev.preventDefault();
    const button = ev.submitter;
    if (!button || !button.name || !button.value) return;
    handleSubmission(form, button);
  });

  const timerId = setInterval(async () => {
    if (destroyed) return;
    const el = q('#eg-timer');
    if (!el) return;
    const deadline = Number(el.dataset.deadline);
    if (!deadline) return;
    const sec = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    el.textContent = sec+' s';
    el.classList.toggle('is-urgent', sec<=3);
    if (sec !== 0 || busy || timerDeadlineHandled === deadline) return;
    timerDeadlineHandled = deadline;
    busy = true; setDisabled(true);
    try {
      const doc = await nextPage(fallbackUrl); // server updates an expired round
      if (game3d) await game3d.play(false, 0, Number(arena.dataset.ropePercent));
      if (!updateFromPage(doc)) {location.assign(fallbackUrl); return;}
    } catch(err) {console.warn('ITube rope timeout refresh:',err);}
    finally {busy=false;setDisabled(false);}
  }, 180);
  window.addEventListener('pagehide', () => {destroyed=true;clearInterval(timerId);game3d?.dispose?.();},{once:true});

  // AJAX works even if WebGL or the CDN isn't available. Original SVG remains as fallback.
  // One authoritative 3D displacement is shared by the rope, both players,
  // their grip points and the red flag. No independent shake/teleport offsets.
  async function initScene() {
    let THREE;
    try { THREE = await import('https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'); }
    catch (err) { console.warn('Three.js unavailable; keeping illustrated fallback',err); return; }
    if (destroyed) return;

    const ropeY=1.38, ropeZ=.70;
    // Database rope = -5..+5, rendered RopePercent = 50 + rope * 9.
    // One correct answer therefore moves the entire contest by 0.45 scene units.
    const positionFromPercent = p => clamp((p-50)*.05,-2.25,2.25);
    let shift=positionFromPercent(Number(stage.dataset.percent||50));
    let action=null, raf=0, observer=null, renderer=null;
    const group=new THREE.Group(), players=[];
    const meshMats=[];
    const material=(color,roughness=.76,metalness=0)=>{
      const m=new THREE.MeshStandardMaterial({color,roughness,metalness});
      meshMats.push(m);return m;
    };
    const skin=material(0xe5a783),skinLight=material(0xf4bf96),
      blush=material(0xd98481),white=material(0xffffff),
      dark=material(0x28314b),black=material(0x101827),
      iris=material(0x343a46),teeth=material(0xfffdf4),
      blue=material(0x3266d7),orange=material(0xf1844b),
      navy=material(0x33466e),pants2=material(0x51577d),
      blueShoe=material(0x23395b),shoeSole=material(0xe2e8f4),
      hair1=material(0x39291f),hair2=material(0x5d3a2e),
      hairBand=material(0xf1c451),wood=material(0x8d6b4a),
      earth=material(0xc9b38b),grass=material(0x75ba80,1),
      brightGrass=material(0x9acb86,1),shadowDark=material(0x6c8d73,1),
      ropeA=material(0xb48b54,.94),ropeB=material(0xe0c398,.94),
      red=material(0xdf4b40),chalk=material(0xffffff),cloudMat=material(0xeef8fa,1);
    const sphereGeometry=new THREE.SphereGeometry(1,28,20);
    const cylinderGeometry=new THREE.CylinderGeometry(1,1,1,14);
    const up=new THREE.Vector3(0,1,0);
    function sphere(parent,m,x,y,z,sx,sy,sz){
      const o=new THREE.Mesh(sphereGeometry,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);
      o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
    }
    function cylinder(parent,m,r1,r2,height,x,y,z){
      const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,height,14),m);
      o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
    }
    function armTube(parent,m,r){
      const o=new THREE.Mesh(cylinderGeometry,m);
      o.userData.radius=r;parent.add(o);o.castShadow=true;return o;
    }
    function alignTube(o,first,last){
      const a=new THREE.Vector3(...first),b=new THREE.Vector3(...last),d=b.clone().sub(a),length=d.length();
      o.position.copy(a).addScaledVector(d,.5);
      o.scale.set(o.userData.radius,Math.max(.001,length),o.userData.radius);
      o.quaternion.setFromUnitVectors(up,d.normalize());
    }
    function line(parent,coords,m,r=.018){
      const points=coords.map(p=>new THREE.Vector3(...p));
      const curve=new THREE.CatmullRomCurve3(points);
      const o=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(6,points.length*5),r,6,false),m);
      parent.add(o);return o;
    }
    function player(gender,team){
      const inward=team===1?1:-1,away=-inward;
      const baseX=team===1?-2.45:2.45;
      const uniform=team===1?blue:orange;
      const hair=team===1?hair1:hair2;
      const root=new THREE.Group();group.add(root);
      root.position.x=baseX+shift;
      const hips=sphere(root,pants2,0,1.00,-.15,.32,.26,.27);
      // The upper body hinges around the hips, not around the ground.
      const upper=new THREE.Group();upper.position.set(0,1.07,-.14);root.add(upper);
      sphere(upper,uniform,0,.40,0,.40,.54,.30);
      sphere(upper,uniform,0,.78,.01,.36,.21,.30);
      sphere(upper,skin,0,.91,.02,.15,.14,.14);
      const head=new THREE.Group();head.position.set(0,1.22,.055);upper.add(head);
      sphere(head,skinLight,0,0,0,.36,.41,.33);
      for(const ear of [-1,1])sphere(head,skin,ear*.34,0,-.015,.07,.10,.09);
      for(const ex of [-.14,.14]){
        sphere(head,white,ex,.045,.313,.083,.098,.047);
        sphere(head,iris,ex,.040,.353,.052,.059,.025);
        sphere(head,white,ex-.016,.066,.370,.018,.021,.008);
        sphere(head,blush,ex*1.56,-.13,.275,.08,.05,.025);
      }
      sphere(head,skin,0,-.09,.347,.07,.07,.07);
      line(head,[[-.10,-.20,.283],[-.045,-.222,.305],[.05,-.224,.305],[.105,-.195,.285]],hair,.012);
      sphere(head,hair,0,.29,-.065,.375,.19,.32);
      // Distinct hairstyles respond to the student's stored avatar/gender value.
      const code=(gender||'neutral').toLowerCase();
      if(code==='girl'){
        sphere(head,hair,-.31,-.18,-.10,.15,.34,.20);
        sphere(head,hair,.31,-.18,-.10,.15,.34,.20);
        sphere(head,hair,0,.26,.12,.36,.12,.26);
        sphere(head,hairBand,0,.365,-.03,.38,.048,.32);
        const leftPony=sphere(head,hair,-.35,-.35,-.22,.16,.28,.16);
        const rightPony=sphere(head,hair,.35,-.35,-.22,.16,.28,.16);
        head.userData.ponies=[leftPony,rightPony];
      }else if(code==='boy'){
        for(let i=0;i<4;i++)sphere(head,hair,-.25+i*.17,.39,-.01,.12,.105,.14);
        sphere(head,hair,0,.29,.23,.35,.095,.10);
      }else{
        sphere(head,hairBand,0,.37,-.03,.36,.06,.32);
      }
      // Shoes/legs and fully articulated arms are updated from explicit joints.
      const legs=[];
      for(const side of [-1,1]){
        const thigh=armTube(root,pants2,.17),knee=sphere(root,pants2,0,0,0,.17,.18,.17),
          calf=armTube(root,skin,.115),shoe=sphere(root,blueShoe,0,.12,.12,.20,.13,.33);
        sphere(shoe,shoeSole,0,-.61,.03,1,.22,.83);
        legs.push({side,thigh,knee,calf,shoe});
      }
      const arms=[];
      for(const side of [-1,1]){
        const upperArm=armTube(root,skinLight,.122),foreArm=armTube(root,skinLight,.105),
          elbowJoint=sphere(root,skin,0,0,0,.12,.12,.12),
          palm=sphere(root,skinLight,0,0,0,.13,.12,.14),
          cuff=sphere(root,uniform,0,0,0,.18,.15,.17),
          thumb=sphere(root,skin,0,0,0,.072,.075,.07);
        arms.push({side,upperArm,foreArm,elbowJoint,palm,cuff,thumb});
      }
      const kid={root,upper,head,legs,arms,away,inward,baseX,team,gender:code};
      players.push(kid);return kid;
    }
    const rope=new THREE.Group();group.add(rope);
    function createRope(){
      // Braided strands form one taut cable. The central red marker is fixed
      // TO THE ROPE; the white ground line is fixed to the ground.
      for(let strand=0;strand<4;strand++){
        const points=[];
        for(let i=0;i<=200;i++){
          const t=i/200,theta=i*.24+strand*Math.PI/2;
          points.push([ -4.05+8.10*t,ropeY+.035*Math.cos(theta),ropeZ+.035*Math.sin(theta)]);
        }
        line(rope,points,strand%2?ropeB:ropeA,.029);
      }
      for(const cx of [-1.70,1.70]){
        for(let k=0;k<2;k++){
          const band=new THREE.Mesh(new THREE.TorusGeometry(.073,.025,9,18),wood);
          band.rotation.y=Math.PI/2;band.position.set(cx+k*.085,ropeY,ropeZ);rope.add(band);
        }
      }
      const flag=new THREE.Group();flag.position.set(0,ropeY+.02,ropeZ);rope.add(flag);
      sphere(flag,red,0,0,0,.08,.115,.08);
      const cloth=new THREE.Mesh(new THREE.PlaneGeometry(.52,.26),new THREE.MeshStandardMaterial({color:0xe74942,side:THREE.DoubleSide,roughness:.7}));
      cloth.position.set(.1,.25,0);cloth.rotation.z=-.10;flag.add(cloth);
      line(flag,[[0,.06,0],[0,.41,0]],dark,.018);
      return flag;
    }
    const ropeFlag=createRope();
    let scene,camera;
    function makeArena(){
      scene.background=new THREE.Color(0xbbddf2);
      scene.fog=new THREE.Fog(0xbbddf2,13,30);
      const field=new THREE.Mesh(new THREE.PlaneGeometry(150,150),grass);
      field.rotation.x=-Math.PI/2;field.position.y=-.095;field.receiveShadow=true;group.add(field);
      const lane=new THREE.Mesh(new THREE.PlaneGeometry(11.7,3.25),earth);
      lane.rotation.x=-Math.PI/2;lane.position.set(0,-.081,.3);lane.receiveShadow=true;group.add(lane);
      // Fixed chalk centre line makes every pull perceptible.
      const center=new THREE.Mesh(new THREE.PlaneGeometry(.075,3.3),chalk);
      center.rotation.x=-Math.PI/2;center.position.set(0,-.073,.3);group.add(center);
      for(let i=-5;i<=5;i++){
        const mark=new THREE.Mesh(new THREE.PlaneGeometry(.026,.25),chalk);
        mark.rotation.x=-Math.PI/2;mark.position.set(i*.45,-.07,1.78);group.add(mark);
      }
      for(const x of [-7.7,7.7]){
        cylinder(group,wood,.15,.24,1.75,x,.84,-4.1);
        sphere(group,brightGrass,x,2.25,-4.1,.95,1.1,.85);
        sphere(group,grass,x-.32,2.34,-3.77,.65,.65,.51);
      }
      for(let i=0;i<4;i++){
        const x=(i-1.5)*3.6,cloud=new THREE.Group();cloud.position.set(x,4.15+(i%2)*.45,-8);group.add(cloud);
        sphere(cloud,cloudMat,-.35,0,0,.59,.25,.27).castShadow=false;
        sphere(cloud,cloudMat,.16,.04,0,.7,.3,.28).castShadow=false;
      }
      scene.add(new THREE.HemisphereLight(0xf5faff,0x59755c,1.75));
      const sun=new THREE.DirectionalLight(0xfff5df,2.7);sun.position.set(-3.5,8,7);
      sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
      sun.shadow.camera.left=-10;sun.shadow.camera.right=10;
      sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;
      sun.shadow.bias=-.0016;scene.add(sun);
    }
    function characterPose(kid,visualShift,pull,winner,phase,time){
      // Both players translate by the exact same amount as the rope.
      // This is what the previous implementation failed to do.
      kid.root.position.x=kid.baseX+visualShift;
      const active=!!action && action.correct;
      const winnerHere=active && kid.team===winner;
      const stress=active?Math.sin(Math.PI*phase):0;
      const tension=stress*(winnerHere?1:.76);
      const breathe=lowMotion?0:Math.sin(time*2.3+kid.team)*.013;
      const lean=.125+tension*(winnerHere?.17:.075);
      kid.upper.rotation.z=-kid.away*lean;
      kid.upper.position.y=1.07+breathe-.015*tension;
      kid.head.rotation.z=kid.away*.025+(lowMotion?0:Math.sin(time*1.9+kid.team)*.015);
      if(kid.head.userData.ponies){
        kid.head.userData.ponies.forEach((p,i)=>{p.rotation.z=(i?1:-1)*(.06+.06*tension);});
      }
      // Rope hand grips are defined in rope-space (same displacement).
      // Both wrists follow the cable exactly, while elbow/shoulder use IK-like joints.
      const a=kid.upper.rotation.z,c=Math.cos(a),s=Math.sin(a);
      kid.arms.forEach((arm,index)=>{
        const side=arm.side;
        const shX=side*.265,shY=.78;
        const shoulder=[shX*c-shY*s,1.07+shX*s+shY*c,-.13+(side===1?.06:-.06)];
        const handX=kid.inward*(.67+(index===1?.22:0));
        const grip=[handX,ropeY,(index===1?ropeZ+.045:ropeZ-.045)];
        // Elbows are pulled OUTWARDS and DOWNWARDS, giving a bent-arm grip.
        const elbow=[
          (shoulder[0]+grip[0])*.5-kid.inward*(.23+.06*tension),
          (shoulder[1]+grip[1])*.5-.14-.04*tension,
          (shoulder[2]+grip[2])*.5-.055
        ];
        alignTube(arm.upperArm,shoulder,elbow);
        alignTube(arm.foreArm,elbow,grip);
        arm.elbowJoint.position.set(...elbow);
        arm.palm.position.set(...grip);
        arm.cuff.position.set(...shoulder);
        arm.thumb.position.set(handX,ropeY-.075,grip[2]+.096);
        arm.palm.rotation.x=-.22;
      });
      kid.legs.forEach((leg,i)=>{
        const side=leg.side;
        const stagger=active?(winnerHere?.08:.17)*Math.sin(phase*Math.PI*2+i*Math.PI):0;
        const lift=active && !winnerHere?Math.max(0,Math.sin(phase*Math.PI*2+i*Math.PI))*.09:0;
        const footX=side*.24+kid.away*.10+stagger;
        const hip=[side*.20,.93,-.13];
        const knee=[side*.23+kid.away*.055,.53,.11+stagger*.2];
        const ankle=[footX,.17+lift,.20];
        alignTube(leg.thigh,hip,knee);alignTube(leg.calf,knee,ankle);
        leg.knee.position.set(...knee);
        leg.shoe.position.set(footX,.1+lift,.30);
      });
    }
    function animate(timeMs){
      if(destroyed)return;
      const time=timeMs*.001;
      let winner=0,phase=0;
      if(action){
        const a=action;phase=clamp((timeMs-a.started)/a.duration,0,1);
        winner=a.winner;
        if(a.correct){
          // Weight shift: brace -> pull/slip -> recover.
          const p=ease(clamp((phase-.10)/.78,0,1));
          shift=a.from+(a.to-a.from)*p;
        }
        if(phase>=1){
          shift=a.correct?a.to:shift;
          action=null;a.resolve();
        }
      }
      rope.position.x=shift;
      rope.rotation.z=0; // hands and rope must stay aligned
      for(const kid of players)characterPose(kid,shift,0,winner,phase,time);
      renderer.render(scene,camera);
      raf=requestAnimationFrame(animate);
    }
    function resize(){
      if(!renderer||!camera)return;
      const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
      renderer.setSize(w,h,false);camera.aspect=w/h;
      camera.fov=w<640?43:34;
      camera.position.set(0,w<640?4.7:4.55,w<640?17:13.2);
      camera.lookAt(0,1.34,0);camera.updateProjectionMatrix();
    }
    try{
      renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
      stage.prepend(renderer.domElement);
      scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,.1,65);
      scene.add(group);makeArena();
      player(stage.dataset.avatar1||'neutral',1);
      player(stage.dataset.avatar2||'neutral',2);
      resize();window.addEventListener('resize',resize,{passive:true});
      if('ResizeObserver' in window){observer=new ResizeObserver(resize);observer.observe(stage);}
      raf=requestAnimationFrame(animate);
      stage.classList.add('is-three-ready');arena.classList.add('is-rope-three-ready');
      game3d={
        play(correct,player,targetPercent){
          if(action)return action.promise;
          const from=shift;
          const to=positionFromPercent(Number.isFinite(targetPercent)?targetPercent:50);
          const duration=correct?(lowMotion?650:2000):(lowMotion?250:530);
          let resolveDone;
          const promise=new Promise(resolve=>{resolveDone=resolve;});
          action={from,to,started:performance.now(),duration,correct,winner:player===1?1:2,resolve:resolveDone,promise};
          return promise;
        },
        dispose(){cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);renderer?.dispose();for(const m of meshMats)m.dispose();}
      };
    }catch(err){
      try{renderer?.dispose();}catch(_){}
      console.warn('ITube 3D rope fallback:',err);
    }
  }
  initScene();
})();
