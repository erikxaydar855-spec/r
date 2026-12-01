(()=>{
'use strict';
const q=(s)=>document.querySelector(s);
const timer=q('#eg-timer');
const mouseArena=q('#eg-mouse-arena');
const isMouse=!!mouseArena;
const forms=Array.from(document.querySelectorAll('.eg-answers'));
const feedback=q('#eg-feedback');
let locked=false, navigating=false;
const sleep=(ms)=>new Promise(resolve=>window.setTimeout(resolve,ms));
const disableAnswers=()=>{for(const f of forms){f.classList.add('is-busy');for(const b of f.querySelectorAll('button'))b.disabled=true;}};
const go=(url)=>{if(navigating)return;navigating=true;window.location.assign(url);};
// v6 Mouse SPA: retain the WebGL canvas for every question; backend remains authoritative.
if(isMouse){
  const stage=q('#eg-mouse-three-stage');
  const runID=stage?.dataset.runId;
  const gameURL='/games/play?run='+encodeURIComponent(runID||'');
  let waiting=false,finished=false,connectionLost=false;
  let activeDeadline=Number(q('#eg-timer')?.dataset.deadline||0);
  const setLock=(value)=>{
    for(const form of document.querySelectorAll('form.eg-answers')){
      form.classList.toggle('is-busy',value);
      for(const button of form.querySelectorAll('button'))button.disabled=value;
    }
  };
  const report=(message,good)=>{
    if(!feedback)return;
    feedback.textContent=message;
    feedback.className='eg-feedback is-visible '+(good?'is-good':'is-bad');
  };
  const animate=async(correct)=>{
    const scene=window.ITubeMouse3D;
    if(correct)mouseArena.classList.add('is-strike');
    try{
      if(scene&&typeof scene.playResult==='function'){
        await Promise.race([scene.playResult(!!correct),sleep(3400)]);
      }else{await sleep(2700);}
    }finally{mouseArena.classList.remove('is-strike');}
  };
  const celebrate=()=>{
    const confetti=q('#eg-confetti');
    if(!confetti||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const colors=['#ee7b5d','#568df3','#f0c257','#8d63df','#56bda2'];
    for(let i=0;i<48;i++){
      const p=document.createElement('i');
      p.style.setProperty('--x',Math.round(Math.random()*100)+'%');
      p.style.setProperty('--delay',(Math.random()*1.8).toFixed(2)+'s');
      p.style.setProperty('--duration',(2.2+Math.random()*2.2).toFixed(2)+'s');
      p.style.setProperty('--color',colors[i%colors.length]);
      confetti.appendChild(p);
    }
  };
  const syncNext=async()=>{
    // GET checks timeouts and returns a fresh CSRF token/question from the server.
    // It is fetched in the background. We never replace the scene or navigate.
    const res=await fetch(gameURL,{method:'GET',credentials:'same-origin',cache:'no-store',headers:{'Accept':'text/html'}});
    if(!res.ok)throw new Error('O‘yin holatini olishda xatolik: '+res.status);
    const doc=new DOMParser().parseFromString(await res.text(),'text/html');
    const result=doc.querySelector('.eg-result');
    if(result){
      const oldShell=q('.eg-shell-play');
      const newShell=doc.querySelector('.eg-shell-play');
      if(!oldShell||!newShell)throw new Error('Yakuniy natija sahifasi topilmadi');
      window.ITubeMouse3D?.dispose?.();
      oldShell.replaceWith(document.importNode(newShell,true));
      document.body.className=doc.body.className;
      document.title=doc.title;
      finished=true;
      celebrate();
      return;
    }
    const oldQ=q('#eg-current-question'),newQ=doc.querySelector('#eg-current-question');
    const oldScore=q('.eg-scorebar'),newScore=doc.querySelector('.eg-scorebar');
    if(!oldQ||!newQ||!oldScore||!newScore)throw new Error('Yangi savol topilmadi');
    const number=Number.parseInt(newQ.querySelector('.eg-question-top span')?.textContent||'',10);
    if(!Number.isInteger(number)||number<1)throw new Error('Savol raqami noto‘g‘ri');
    const timerNext=newScore.querySelector('#eg-timer');
    if(!timerNext)throw new Error('Savol taymeri topilmadi');
    // Import only the updated questions and scores, leave the Three.js canvas mounted.
    oldScore.replaceWith(document.importNode(newScore,true));
    oldQ.replaceWith(document.importNode(newQ,true));
    activeDeadline=Number(timerNext.dataset.deadline)||0;
    if(stage){
      stage.dataset.round=String(number);
      window.ITubeMouse3D?.setRound?.(number);
    }
    if(feedback){feedback.textContent='';feedback.className='eg-feedback';}
  };
  const fatal=(err)=>{
    console.error('ITube Mouse SPA:',err);
    connectionLost=true;
    report('Ulanishda xatolik. Natijalar serverda saqlanadi. Qayta ulanishni bosing.',false);
    if(feedback){
      const a=document.createElement('a');
      a.href=gameURL;a.textContent=' ↻ Qayta ulanish';
      a.className='eg-reconnect';
      feedback.appendChild(a);
    }
  };
  const endStep=async(correct,message)=>{
    report(message,correct);
    await animate(correct);
    await syncNext();
  };
  document.addEventListener('submit',async(e)=>{
    const form=e.target?.closest?.('form.eg-answers');
    if(!form)return;
    e.preventDefault();
    if(waiting||finished||connectionLost)return;
    const submitter=e.submitter||form.querySelector('button[name="answer"]');
    if(!submitter?.name)return;
    waiting=true;setLock(true);submitter.classList.add('eg-picked-answer');
    try{
      const data=new URLSearchParams(new FormData(form));
      data.set(submitter.name,submitter.value);
      const res=await fetch(form.action,{method:'POST',body:data,credentials:'same-origin',redirect:'follow',headers:{'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}});
      if(!res.ok||!res.headers.get('content-type')?.includes('application/json')){
        // An expired answer may be redirected by the server: reconcile by GET.
        await syncNext();
      }else{
        const reply=await res.json();
        if(!reply?.ok)throw new Error('Javob tasdiqlanmadi');
        await endStep(!!reply.correct,reply.correct?'✨ Ajoyib! To‘g‘ri javob!':'🐭 Sichqoncha yashirindi!');
      }
    }catch(err){
      // Do not resend a POST: the first answer may already be committed.
      try{await syncNext();}catch(syncError){fatal(syncError);}
    }finally{waiting=false;if(!finished&&!connectionLost)setLock(false);}
  });
  const tick=()=>{
    if(waiting||finished||connectionLost||!activeDeadline)return;
    const display=q('#eg-timer');
    if(!display)return;
    const remaining=Math.max(0,Math.ceil((activeDeadline-Date.now())/1000));
    display.textContent=remaining+' s';
    display.classList.toggle('is-urgent',remaining<=3);
    if(remaining>0)return;
    waiting=true;setLock(true);
    (async()=>{
      try{await endStep(false,'⏱ 5 soniya tugadi! Sichqoncha yashirindi.');}
      catch(err){fatal(err);}
      finally{waiting=false;if(!finished&&!connectionLost)setLock(false);}
    })();
  };
  tick();window.setInterval(tick,150);
  return;
}
if(timer){
  const deadline=Number(timer.dataset.deadline);
  const refresh=()=>{
    if(locked||navigating)return;
    const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    timer.textContent=seconds+' s';timer.classList.toggle('is-urgent',seconds<=3);
    if(seconds===0){
      locked=true;disableAnswers();
      const url=window.location.pathname+window.location.search.replace(/([&?])(hit|pull)=[^&]+/g,'');
      if(isMouse){
        if(feedback){feedback.textContent='⏱ Vaqt tugadi! Sichqoncha teshikka yashirindi.';feedback.className='eg-feedback is-visible is-bad';}
        const scene=window.ITubeMouse3D;
        if(scene&&typeof scene.playResult==='function'){
          Promise.race([scene.playResult(false),sleep(1200)]).then(()=>go(url),()=>go(url));
        }else{window.setTimeout(()=>go(url),650);}
      }else{go(url);}
    }
  };
  refresh();window.setInterval(refresh,150);
}
for(const form of forms){
  form.addEventListener('submit',async(e)=>{
    if(!window.fetch||!window.FormData||!window.URLSearchParams)return;
    e.preventDefault();
    if(locked)return;
    const submitter=e.submitter;
    if(!submitter||!submitter.name)return;
    locked=true;disableAnswers();
    const data=new URLSearchParams(new FormData(form));data.set(submitter.name,submitter.value);
    submitter.classList.add('eg-picked-answer');
    try{
      const res=await fetch(form.action,{method:'POST',body:data,credentials:'same-origin',headers:{'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},redirect:'follow'});
      if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('Javobni qayta tekshiring');
      const result=await res.json();
      if(!result.ok||typeof result.url!=='string')throw Error('Javob topilmadi');
      if(feedback){feedback.textContent=result.correct?'✨ Ajoyib, to‘g‘ri javob!':'🐭 Sichqoncha qochib qoldi!';feedback.className='eg-feedback is-visible '+(result.correct?'is-good':'is-bad');}
      if(isMouse){
        const started=performance.now();
        if(result.correct)mouseArena.classList.add('is-strike');
        // A single server-accepted answer triggers exactly one complete 3D animation.
        // If the 3D library is blocked, retain a full-length CSS fallback instead.
        try{const scene=window.ITubeMouse3D;if(scene&&typeof scene.playResult==='function')await Promise.race([scene.playResult(!!result.correct),sleep(3000)]);}catch(_){}
        await sleep(Math.max(0,3000-(performance.now()-started)));
        const next=new URL(result.url,window.location.origin);next.searchParams.delete('hit');
        go(next.pathname+next.search+next.hash);
        return;
      }
      if(result.correct){
        const rope=q('.eg-rope-arena');if(rope){rope.dataset.pull=String(result.player);rope.classList.add('eg-rope-arena--pull');}
      }
      await sleep(result.correct?850:550);
      go(result.url);
    }catch(err){
      if(feedback){feedback.textContent='Server javobini tekshiring. Sahifa yangilanmoqda…';feedback.className='eg-feedback is-visible is-bad';}
      await sleep(700);
      go(window.location.pathname+window.location.search);
    }
  });
}
const confetti=q('#eg-confetti');
if(confetti&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
 const colors=['#ee7b5d','#568df3','#f0c257','#8d63df','#56bda2'];
 for(let i=0;i<48;i++){
  const particle=document.createElement('i');
  particle.style.setProperty('--x',Math.round(Math.random()*100)+'%');
  particle.style.setProperty('--delay',(Math.random()*1.8).toFixed(2)+'s');
  particle.style.setProperty('--duration',(2.2+Math.random()*2.2).toFixed(2)+'s');
  particle.style.setProperty('--color',colors[i%colors.length]);
  confetti.appendChild(particle);
 }
}
const selected=q('.eg-tile--selected');
if(selected){const target=q('#eg-current-question');if(target&&window.innerWidth<720){window.setTimeout(()=>target.scrollIntoView({block:'start',behavior:'smooth'}),250);}}
})();
