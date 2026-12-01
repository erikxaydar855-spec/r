/* ITube Phase 5 - Baamboozle-style field: popup + seamless page updates.
   No change to server-side scoring, CSRF, player order or questions. */
(()=>{
  'use strict';
  if(!document.body.classList.contains('eg--field')) return;
  let busy=false;
  const playURL=()=>window.location.pathname+window.location.search;
  const select=(s,root=document)=>root.querySelector(s);
  const modalFocus=()=>{
    const modal=select('#eg-field-overlay');
    if(!modal)return;
    const first=select('.eg-answers button:not([disabled])',modal);
    (first||select('.eg-field-dialog',modal))?.focus({preventScroll:true});
  };
  const swapFromHTML=(html,url)=>{
    const parsed=new DOMParser().parseFromString(html,'text/html');
    const current=select('.eg-shell-play');
    const next=select('.eg-shell-play',parsed);
    if(!next||!current) return false; // final result page
    current.replaceWith(document.importNode(next,true));
    document.title=parsed.title||document.title;
    if(url)window.history.replaceState(null,'',url);
    modalFocus();
    return true;
  };
  const loadBoard=async(url)=>{
    const res=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{'Accept':'text/html'}});
    if(!res.ok)throw Error('O‘yin sahifasi yuklanmadi (HTTP '+res.status+')');
    const html=await res.text();
    if(!swapFromHTML(html,res.url)) window.location.assign(res.url);
  };
  const fail=(text)=>{
    const status=select('#eg-field-result')||select('#eg-feedback');
    if(status){status.textContent=text;status.className='eg-field-result is-visible is-wrong';}
    // The POST may have already committed: reload from server to avoid duplicate scoring.
    window.setTimeout(()=>window.location.assign(playURL()),1300);
  };
  document.addEventListener('submit',async(ev)=>{
    const form=ev.target;
    if(!(form instanceof HTMLFormElement)||
      !form.matches('form[action="/games/tile"],form[action="/games/answer"]'))return;
    ev.preventDefault();
    if(busy)return;
    busy=true;
    const answer=form.getAttribute('action')==='/games/answer';
    const submitter=ev.submitter;
    const data=new URLSearchParams(new FormData(form));
    if(submitter?.name)data.set(submitter.name,submitter.value);
    document.querySelectorAll('.eg-tile button,.eg-answers button').forEach(b=>b.disabled=true);
    if(answer&&submitter)submitter.classList.add('eg-picked-answer');
    try{
      const res=await fetch(form.action,{
        method:'POST',body:data,credentials:'same-origin',redirect:'follow',
        headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','Accept':answer?'application/json':'text/html'}
      });
      if(!res.ok)throw Error('Server xatosi: HTTP '+res.status);
      if(!answer){
        const page=await res.text();
        if(!swapFromHTML(page,res.url))window.location.assign(res.url);
      }else{
        const result=await res.json();
        if(result.ok!==true||typeof result.url!=='string')throw Error('Server noto‘g‘ri javob qaytardi');
        const message=select('#eg-field-result');
        if(message){
          message.textContent=result.correct?'✅ To‘g‘ri! Ball qo‘shildi.':'❌ Javob noto‘g‘ri. Navbat almashadi.';
          message.className='eg-field-result is-visible'+(result.correct?'':' is-wrong');
        }
        await new Promise(resolve=>window.setTimeout(resolve,720));
        select('#eg-field-overlay')?.classList.add('is-resolving');
        await new Promise(resolve=>window.setTimeout(resolve,260));
        await loadBoard(result.url);
      }
    }catch(err){fail(err instanceof Error?err.message:'Tarmoq xatosi');}
    finally{busy=false;}
  });
  modalFocus();
})();
