// Orbit view of free spending: one ring per day, newest closest to the center; each planet is a purchase.
(()=>{
const g=$('#graph'),box=$('#orbit'),info=$('#ginfo');
let days=[],day=null,pick=null;
function build(){
 const p=S.periods[S.view],tx=p.tx.filter(t=>t.type==='out');
 days=[...new Set(tx.map(t=>t.date))].sort().reverse().map(d=>{const items=tx.filter(t=>t.date===d).sort((a,b)=>b.amt-a.amt);
  return {d,items,sum:total(items),label:date(d).toLocaleDateString('en-US',{weekday:'short'}).toUpperCase()+' '+date(d).getDate()}});
 $('#gtitle').textContent=`Free spending · ${dm(p.start)} – ${dm(end(S.view))}`;
 day=pick=null;draw();
}
const at=(deg,r)=>[Math.cos(deg*Math.PI/180)*r,Math.sin(deg*Math.PI/180)*r].map(n=>+n.toFixed(1));
const cut=s=>esc(s.length>12?s.slice(0,11)+'…':s);
const node=(attr,label,inner,on)=>`<g class="node" role="button" tabindex="0" aria-label="${esc(label)}" aria-pressed="${!!on}" ${attr}>${inner}</g>`;
function draw(){
 const all=days.reduce((a,x)=>a+x.sum,0),n=days.length,gap=n>1?Math.min(55,95/(n-1)):0;
 const tight=n>3,max=Math.max(1,...days.flatMap(x=>x.items.map(t=>t.amt)));
 const radius=k=>n===1?125:75+k*gap;
 let rings='',planets='',labels='';
 days.forEach((x,k)=>{const r=radius(k),on=day===k,dim=day!=null&&!on;
  rings+=`<circle class="ring ${on?'lit':''}" r="${r}"/>`+node(`data-day="${k}"`,`${x.label}, ${fmt(x.sum)}`,`<circle class="hit" r="${r}"/>`,on);
  // with many days the labels would collide, so only the ends and the selection are named
  if(!tight||on||(day==null&&(k===0||k===n-1)))labels+=`<g class="tag-day" opacity="${dim?.35:1}"><rect x="-25" y="${-r-8}" width="50" height="16" rx="8"/><text y="${-r+4}">${x.label}</text></g>`;
  const m=x.items.length;
  x.items.forEach((t,j)=>{const base=-90+(j+1)*360/(m+1)+(k%2)*35,px=0,py=0,sel=pick===t.id;
   const size=(tight?4:7)+Math.sqrt(t.amt/max)*(tight?6:12),named=sel||(!tight&&m<7)||(on&&m<9);
   planets+=node(`data-tx-id="${t.id}" data-a="${base}" data-r="${r}" data-k="${k}"`,`${t.name} ${fmt(t.amt)}, ${x.label}`,`<g class="pop" style="animation-delay:${(k+j)*35}ms" opacity="${dim?.25:1}"><circle cx="${px}" cy="${py}" r="${Math.max(size,13)}" fill="transparent"/><circle cx="${px}" cy="${py}" r="${size}" class="planet ${sel?'sel':''}"/>${named?`<text class="name" x="${px}" y="${py+size+13}">${cut(t.name)}</text>`:''}</g>`,sel)});
 });
 const t=days.flatMap(x=>x.items).find(t=>t.id===pick),focus=t?{v:t.amt,l:cut(t.name)}:day!=null?{v:days[day].sum,l:days[day].label}:{v:all,l:'spent'};
 box.innerHTML=`<svg viewBox="-195 -195 390 390">${rings}${labels}${node('data-reset',`${focus.l} ${fmt(focus.v)}`,`<circle class="core" r="52"/><text y="1" class="sum" ${focus.v>=1e7?'style="font-size:13px"':''}>${fmt(focus.v)}</text><text y="19" class="dim">${focus.l}</text>`)}${planets}</svg>`;
 place();
 const shown=day==null?days:[days[day]];
 info.innerHTML=shown.map(x=>`<div class="day mono"><span>${x.label}</span><span>${fmt(x.sum)}</span></div>${x.items.map(t=>`<button class="row ${pick===t.id?'hit':''}" data-tx-id="${t.id}"><span>${esc(t.name)}</span><b>${fmt(t.amt)}</b></button>`).join('')}`).join('')||'<div class="empty">No free spending this period yet.</div>';
}
// spin = what your finger adds (all rings together); drift = the idle orbit, faster on inner rings
let spin=0,drift=0,vel=0,drag=null,dragged=false,raf,last=0;
const calm=matchMedia('(prefers-reduced-motion: reduce)');
function place(){for(const el of box.querySelectorAll('[data-a]')){const [x,y]=at(+el.dataset.a+spin+drift*Math.max(.35,1-el.dataset.k*.18),+el.dataset.r);el.setAttribute('transform',`translate(${x} ${y})`)}}
function frame(now){
 if(!g.open)return;const dt=Math.min(50,now-last||16);last=now;
 if(!drag){spin+=vel*dt;vel*=Math.pow(.997,dt);if(Math.abs(vel)<.002)vel=0;
  // hold still while something is selected or focused, so it can be read
  if(!calm.matches&&!pick&&day==null&&!box.querySelector(':focus-visible'))drift+=dt*.006}
 place();raf=requestAnimationFrame(frame);
}
const angle=e=>{const r=box.querySelector('svg').getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI};
box.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;drag={a:angle(e),t:e.timeStamp,x:e.clientX,y:e.clientY};dragged=false;vel=0});
addEventListener('pointermove',e=>{if(!drag||!e.isPrimary)return;
 if(!dragged&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return;
 const a=angle(e),d=((a-drag.a+540)%360)-180,dt=Math.max(8,e.timeStamp-drag.t);
 dragged=true;spin+=d;vel=Math.max(-1,Math.min(1,d/dt));drag.a=a;drag.t=e.timeStamp;place()});
const release=e=>{if(drag&&(e.timeStamp-drag.t>80||calm.matches))vel=0;drag=null};
addEventListener('pointerup',release);addEventListener('pointercancel',release);
// a spin must not count as a tap
g.addEventListener('click',e=>{if(dragged&&box.contains(e.target)){e.stopImmediatePropagation();dragged=false}},true);
function tap(e){
 const el=e.target.closest('[data-day],[data-tx-id],[data-reset]');if(!el)return;
 const fromOrbit=box.contains(el);
 let sel;
 if(el.dataset.txId){const id=el.dataset.txId;pick=pick===id?null:id;day=pick?days.findIndex(x=>x.items.some(t=>t.id===id)):null;sel=`[data-tx-id="${id}"]`}
 else if(el.dataset.day){const k=+el.dataset.day;day=day===k&&!pick?null:k;pick=null;sel=`[data-day="${k}"]`}
 else{day=pick=null;sel='[data-reset]'}
 draw();
 if(fromOrbit&&el.dataset.txId)window.meow?.();
 if(e.type==='keydown')box.querySelector(sel)?.focus();
}
g.addEventListener('click',tap);
box.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tap(e)}});
$('#gclose').onclick=()=>g.close();
$('#barcode').onclick=()=>{spin=drift=vel=last=0;dragged=false;build();g.showModal();g.scrollTop=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)};
})();
