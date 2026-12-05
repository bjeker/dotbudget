const $=s=>document.querySelector(s), KEY='dotbudget.v1';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const date=s=>new Date(s+'T12:00');
const addDays=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return iso(d)};
const dm=s=>s.slice(8)+'.'+s.slice(5,7);
const fmt=c=>(c<0?'–':'')+'$'+(Math.abs(c)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const cents=v=>Math.round(parseFloat(v)*100)||0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

// Seeded from the reference screenshot. All money is stored in cents.
const seed=()=>({budget:35000,pay:0,expenses:[],view:0,periods:[{start:'2026-12-01',budget:35000,tx:[
 {id:'b',name:'Start',amt:153607,type:'out',date:'2026-12-01'},
 {id:'a',name:'Start Fix',amt:35000,type:'out',date:'2026-12-01'}]}]});
let S;try{S=JSON.parse(localStorage.getItem(KEY))}catch{}
S=S||seed();
const COLORS=['#fadec9','#d3e5ef','#dbeddb','#e8deee','#fdecc8','#f5e0e9','#e3e2e0'];
(function migrate(){
 S.invest=S.invest||[];if(S.necBudget===undefined)S.necBudget=null;if(S.invBudget===undefined)S.invBudget=null;
 S.expenses=S.expenses||[];S.biweekly=S.biweekly||[];S.accounts=S.accounts||[];
 S.periods.forEach((p,i)=>{if(!p.end)p.end=S.periods[i+1]&&S.periods[i+1].start>p.start?addDays(S.periods[i+1].start,-1):addDays(p.start,13)});
 S.expenses.forEach(e=>{if(e.account!==undefined){e.tag=tagFor(e.account);delete e.account}});
})();
function tagFor(name){name=name.trim();if(!name)return '';let a=S.accounts.find(a=>a.name.toLowerCase()===name.toLowerCase());
 if(!a){a={id:uid(),name,color:COLORS[S.accounts.length%COLORS.length]};S.accounts.push(a)}return a.id}
const tagHtml=id=>{const a=S.accounts.find(a=>a.id===id);return a?`<span class="tag" style="background:${a.color}">${esc(a.name)}</span>`:''};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{popup('Could not save','This device is blocking storage, so changes will be lost when you close the app.')}render()};

const net=p=>p.tx.reduce((a,t)=>a+(t.type==='in'?t.amt:-t.amt),0);
// Carry is computed, so edits to an old period flow into every later one.
function totals(i){let carry=0,r;S.periods.forEach((p,k)=>{if(k>i)return;r={carry,bal:p.budget+(p.extra||0)+carry+net(p)};carry=r.bal});return r}
const end=i=>S.periods[i].end;

const DOTS=['1101011001011000110101100011','0101001101010010100100101010','1001011100010010010101101011','1101011001011010110100100001'];
$('#dots').innerHTML=DOTS.join('').split('').map(v=>`<i class="${v==='1'?'on':''}"></i>`).join('');

const darkQuery=matchMedia('(prefers-color-scheme: dark)');
function applyTheme(){const dark=S.theme==='dark'||((S.theme||'system')==='system'&&darkQuery.matches);
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name=theme-color]').content=dark?'#1b1a18':'#f0eee6'}
darkQuery.addEventListener('change',applyTheme);
const themePicker=()=>`<label>Appearance</label><div class="seg">${['light','dark','system'].map(v=>`<label><input type="radio" name="theme" value="${v}" ${(S.theme||'system')===v?'checked':''}><span>${v[0].toUpperCase()+v.slice(1)}</span></label>`).join('')}</div>`;
const total=l=>l.reduce((a,e)=>a+e.amt,0);
// all budget figures are per paycheck; a month counts as two paychecks
const necSpent=()=>total(S.biweekly)+Math.round(total(S.expenses)/2);
const leftover=()=>S.necBudget==null?0:S.necBudget-necSpent();
const perCheck=l=>Math.round(l.reduce((a,e)=>a+(e.freq==='month'?e.amt/2:e.amt),0));
function render(){
 applyTheme();
 // only the latest period tracks the live leftover; earlier ones keep what they had
 S.periods.at(-1).extra=leftover();
 try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
 const i=S.view,p=S.periods[i],{carry,bal}=totals(i),last=i===S.periods.length-1;
 $('#period').textContent=`Period ${dm(p.start)} – ${dm(end(i))}`;
 $('#status').textContent=bal<0?'Over budget':'Left to spend';
 const [n,c]=fmt(Math.abs(bal)).slice(1).split('.');
 $('#big').innerHTML=`<span class="s">${bal<0?'–':''}$</span><span class="n">${n}</span><span class="c">.${c}</span>`;
 const len=$('#big .n').textContent.length;$('#big .n').style.fontSize=len>7?'44px':len>5?'60px':'72px';
 const tx=[...p.tx].reverse().sort((a,b)=>b.date.localeCompare(a.date));
 $('#recent').innerHTML=tx.slice(0,3).map(t=>`<div class="line"><span>${esc(t.name)}</span><span>${fmt(t.amt)}</span></div>`).join('')||'<div class="line"><span>No transactions yet</span></div>';
 $('#which').textContent=last?'This period':'Past period';
 const line=(a,v)=>`<div class="day mono" style="margin-top:12px"><span>${a}</span><span>${fmt(v)}</span></div>`;
 $('#carry').innerHTML=line('Budget',p.budget)+(p.extra?line('Necessities left over',p.extra):'')+(i?line('Rolled over',carry):'');
 $('#carry').hidden=i===0&&!p.extra;
 let html='',day;
 for(const t of tx){
  if(t.date!==day){day=t.date;const sum=tx.filter(x=>x.date===day).reduce((a,x)=>a+(x.type==='in'?x.amt:-x.amt),0);
   html+=`<div class="day mono"><span>${date(day).toLocaleDateString('en-GB',{weekday:'short'})} ${date(day).getDate()} ${date(day).toLocaleDateString('en-US',{month:'short'})}</span><span>${fmt(sum)}</span></div>`}
  html+=`<button class="row" data-tx="${t.id}"><span>${esc(t.name)}</span><b>${fmt(t.amt)}<span class="${t.type==='in'?'up':'down'}">${t.type==='in'?'↑':'↓'}</span></b></button>`}
 $('#list').innerHTML=html||'<div class="empty">Tap + to add a transaction.</div>';
 renderCats();
}

const ord=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
const short=s=>date(s).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const nextDue=s=>{const t=iso(new Date());while(s<t)s=addDays(s,14);return s};
const left=(label,v)=>`<div class="head sub" style="margin-top:6px"><span>${label}</span><span style="color:var(${v<0?'--red':'--green'})">${fmt(v)}</span></div>`;
const CAT={free:'#d97757',nec:'#6a8caf',inv:'#7a9e7e'};
const status=(budget,spent)=>budget==null?'Tap to set a budget':budget-spent<0?`Over by ${fmt(spent-budget)}`:`${fmt(budget-spent)} left`;
function budgetRow(kind,name,spent,budget,color,note,remain){
 const pct=budget>0?Math.min(100,spent/budget*100):spent>0&&budget!=null?100:0,over=remain!=null?remain<0:budget!=null&&spent>budget;
 return `<button class="budget" data-budget="${kind}"><div class="head"><span>${name} ✎</span><b>${budget==null?'Not set':fmt(budget)}</b></div>
 <div class="bar"><i style="width:${pct}%;background:${over?'var(--red)':color}"></i></div><small>${fmt(spent)} spent · ${remain!=null?(remain<0?`Over by ${fmt(-remain)}`:`${fmt(remain)} left`):status(budget,spent)}</small>${note?`<small>${note}</small>`:''}</button>`;
}
function renderCats(){
 const i=S.periods.length-1,p=S.periods[i],{carry,bal}=totals(i);
 const free=total(p.tx.filter(t=>t.type==='out')),income=total(p.tx.filter(t=>t.type==='in'));
 const nec=necSpent(),inv=perCheck(S.invest),all=free+nec+inv,extra=leftover();
 let at=0;const parts=[['Free spending',free,CAT.free],['Necessities',nec,CAT.nec],['Investing',inv,CAT.inv]];
 const grad=all?parts.map(([,v,c])=>{const from=at;at+=v/all*100;return `${c} ${from}% ${at}%`}).join(','):'var(--line) 0 100%';
 const row=(e,kind,when)=>`<button class="row" data-${kind}="${e.id}"><span>${esc(e.name)}<small>${when} ${tagHtml(e.tag)}</small></span><b>${fmt(e.amt)}</b></button>`;
 const group=(type,label)=>{const l=S.invest.filter(e=>e.type===type);return `<h3><span>${label}</span><span>${fmt(perCheck(l))} / paycheck</span></h3>${l.map(e=>row(e,'inv',e.freq==='month'?'Monthly':'Every paycheck')).join('')}<button class="ghost" data-newinv="${type}">+ Add ${type==='espp'?'ESPP':'investment'}</button>`};
 const acc={},addAcc=(l,m)=>l.forEach(e=>acc[e.tag]=(acc[e.tag]||0)+e.amt*m(e));
 addAcc(S.biweekly,()=>2);addAcc(S.expenses,()=>1);addAcc(S.invest,e=>e.freq==='month'?1:2);
 const unused=S.pay-all;
 $('#cats').innerHTML=`<div class="brand"><img src="icon.svg" alt="">dotbudget</div>
 <div class="panel" style="margin:0 0 12px"><div class="head"><h2>Spending</h2><span class="sub">per paycheck</span></div>
 <div class="chart"><div class="donut" role="img" aria-label="${parts.map(([n,v])=>n+' '+fmt(v)).join(', ')}" style="background:conic-gradient(${grad})"><div><span><b>${fmt(all)}</b>total</span></div></div>
 <div class="legend">${parts.map(([n,v,c])=>`<p><i class="key" style="background:${c}"></i><span>${n}<br><b>${fmt(v)}</b></span>${all?Math.round(v/all*100):0}%</p>`).join('')}</div></div>
 ${S.pay?left(unused<0?'Spending above pay':'Pay not yet spent',unused):''}</div>
 <div class="cards"><button class="card" data-pay><span class="sub">Biweekly pay ✎</span><strong>${fmt(S.pay)}</strong><small>Tap to edit</small></button>
 <div class="card"><span class="sub">Monthly pay</span><strong>${fmt(S.pay*2)}</strong><small>2 checks · avg ${fmt(Math.round(S.pay*26/12))}</small></div></div>
 <div class="panel"><div class="head"><h2>Budgets</h2><span class="sub">per paycheck</span></div>
 ${budgetRow('free','Free spending',free,S.budget,CAT.free,`${fmt(p.budget)} budget${extra?` ${extra<0?'−':'+'} ${fmt(Math.abs(extra))} necessities left over`:''}${carry?` ${carry<0?'−':'+'} ${fmt(Math.abs(carry))} rolled over`:''}${income?` + ${fmt(income)} income`:''}`,bal)}
 ${budgetRow('nec','Necessities',nec,S.necBudget,CAT.nec,S.necBudget==null?'':`Left over ${fmt(extra)} goes to free spending`)}
 ${budgetRow('inv','Investing',inv,S.invBudget,CAT.inv)}</div>
 <div class="panel"><div class="head"><h2>Investing</h2><b>${fmt(inv)}</b></div>${group('espp','ESPP')}${group('investment','Investments')}</div>
 ${S.biweekly.length?`<div class="panel"><div class="head"><h2>Biweekly expenses</h2><b>${fmt(total(S.biweekly))}</b></div>
 ${[...S.biweekly].sort((a,b)=>nextDue(a.date).localeCompare(nextDue(b.date))).map(e=>row(e,'bw','Next '+short(nextDue(e.date)))).join('')}
 <button class="ghost" data-newbw>+ Add biweekly expense</button></div>`:'<button class="ghost solo" data-newbw>+ Add biweekly expenses (optional)</button>'}
 <div class="panel"><div class="head"><h2>Monthly expenses</h2><b>${fmt(total(S.expenses))}</b></div>
 ${[...S.expenses].sort((a,b)=>a.day-b.day).map(e=>row(e,'exp','Due '+ord(e.day))).join('')||'<div class="empty">No expenses yet.</div>'}
 <button class="btn" data-newexp>Add expense</button></div>
 ${Object.keys(acc).length?`<div class="panel"><div class="head"><h2>By account</h2><span class="sub">per month</span></div>${Object.entries(acc).map(([k,v])=>`<div class="row"><span>${tagHtml(k)||'No account'}</span><b>${fmt(v)}</b></div>`).join('')}</div>`:''}
 <button class="ghost solo" data-tags>Manage account tags</button>`;
}
function editBudget(kind){
 const [title,key]={free:['Free spending','budget'],nec:['Necessities','necBudget'],inv:['Investing','invBudget']}[kind];
 sheet(title+' budget',money('Amount per paycheck','v',S[key],'0')+(kind==='free'?'<p>This is the start budget on the home page.</p>':kind==='nec'?'<p>Biweekly expenses plus half of monthly expenses count against this. The difference is added to free spending, or taken from it if you go over.</p>':''),
 v=>{S[key]=cents(v.v);if(kind==='free')S.periods.at(-1).budget=S.budget});
}
function editInv(id,type){
 const e=S.invest.find(x=>x.id===id),t=e?.type||type;
 const opt=(v,l,c)=>`<option value="${v}" ${v===c?'selected':''}>${l}</option>`;
 sheet(e?'Edit investing':'New investing',field('What is it','name',e?.name||(t==='espp'?'ESPP':''))+money('How much','amt',e?.amt)+
 `<label>Category<select name="type">${opt('espp','ESPP',t)}${opt('investment','Investments',t)}</select></label><label>How often<select name="freq">${opt('check','Every paycheck',e?.freq)}${opt('month','Monthly',e?.freq)}</select></label>`+tagPicker(e?.tag),
 v=>{const tag=v.newtag.trim()?tagFor(v.newtag):v.tag||'';delete v.newtag;const n={...v,tag,id:e?.id||uid(),amt:cents(v.amt)};e?Object.assign(e,n):S.invest.push(n)},
 e&&(()=>S.invest=S.invest.filter(x=>x!==e)));
}

const dlg=$('#dlg'),pop=$('#pop');
function popup(title,msg,ok,onOk){
 pop.innerHTML=`<form method="dialog"><h2>${title}</h2><p>${esc(msg)}</p>${ok?`<button type="button" class="btn warn" data-ok>${ok}</button>`:''}<button class="btn alt">${ok?'Cancel':'OK'}</button></form>`;
 if(ok)pop.querySelector('[data-ok]').onclick=()=>{pop.close();onOk()};
 if(!pop.open)pop.showModal();
}
// tapping the backdrop cancels; both press and release must be outside, so text selection drags don't close it
for(const d of [dlg,pop]){let out=false;
 const outside=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};
 d.addEventListener('pointerdown',e=>out=outside(e));
 d.addEventListener('click',e=>{if(out&&outside(e))d.close();out=false});
}
// keep popups above the on-screen keyboard
const vv=window.visualViewport;
function fit(){const r=document.documentElement.style;r.setProperty('--kb',Math.max(0,innerHeight-vv.height-vv.offsetTop)+'px');r.setProperty('--vh',vv.height+'px');reveal()}
function reveal(){const a=document.activeElement;if(a&&a.closest('dialog')&&a.matches('input,select'))a.scrollIntoView({block:'center'})}
if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);fit()}
document.addEventListener('focusin',()=>setTimeout(reveal,300));
function sheet(title,body,onSave,onDelete){
 dlg.innerHTML=`<form><h2>${title}</h2>${body}${onSave?'<button class="btn">Save</button>':''}${onDelete?'<button type="button" class="btn danger" data-del>Delete</button>':''}<button type="button" class="btn alt" data-close>Cancel</button></form>`;
 const f=dlg.querySelector('form');
 f.onsubmit=e=>{e.preventDefault();if(onSave&&onSave(Object.fromEntries(new FormData(f)))!==false){dlg.close();save()}};
 f.querySelector('[data-close]').onclick=()=>dlg.close();
 if(onDelete)f.querySelector('[data-del]').onclick=()=>popup('Delete this?','This can’t be undone.','Delete',()=>{onDelete();dlg.close();save()});
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
const field=(label,name,val='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(val)}" required ${attrs}></label>`;
const money=(label,name,c,min='0.01')=>field(label,name,c==null?'':(c/100).toFixed(2),`type="number" step="0.01" min="${min}" inputmode="decimal"`);

function editTx(id){
 const p=S.periods[S.view],t=p.tx.find(x=>x.id===id);
 const def=iso(new Date());
 sheet(t?'Edit transaction':'New transaction',field('Name','name',t?.name)+money('Amount','amt',t?.amt)+
 `<label>Type<select name="type"><option value="out">Expense</option><option value="in" ${t?.type==='in'?'selected':''}>Income</option></select></label>`+
 field('Date','date',t?.date||def,'type="date"'),
 v=>{const n={...v,id:t?.id||uid(),amt:cents(v.amt)};t?Object.assign(t,n):p.tx.push(n)},
 t&&(()=>p.tx=p.tx.filter(x=>x!==t)));
}
const tagPicker=sel=>`<label>Account</label><div class="tags">${S.accounts.map(a=>`<label><input type="radio" name="tag" value="${a.id}" ${a.id===sel?'checked':''}><span class="tag" style="background:${a.color}">${esc(a.name)}</span></label>`).join('')}</div><input name="newtag" placeholder="${S.accounts.length?'Or create a new tag':'Create a tag, e.g. Checking'}" aria-label="New account tag">`;
function editExp(id,biweekly){
 const key=biweekly?'biweekly':'expenses',e=S[key].find(x=>x.id===id);
 sheet(`${e?'Edit':'New'} ${biweekly?'biweekly':'monthly'} expense`,field('What is it','name',e?.name)+money('How much','amt',e?.amt)+
 (biweekly?field('A due date (repeats every 2 weeks)','date',e?.date||iso(new Date()),'type="date"'):field('Due day of month (1–31)','day',e?.day,'type="number" min="1" max="31" inputmode="numeric"'))+tagPicker(e?.tag),
 v=>{const tag=v.newtag.trim()?tagFor(v.newtag):v.tag;
  if(!tag){popup('Pick an account','Choose an account tag or create a new one.');return false}
  delete v.newtag;const n={...v,tag,id:e?.id||uid(),amt:cents(v.amt)};if(!biweekly)n.day=+v.day;e?Object.assign(e,n):S[key].push(n)},
 e&&(()=>S[key]=S[key].filter(x=>x!==e)));
}
function manageTags(){
 sheet('Account tags',S.accounts.map(a=>`<button type="button" class="row" data-edittag="${a.id}"><span>${tagHtml(a.id)}</span><span class="sub">Edit</span></button>`).join('')||'<p>Tags are created when you add an expense.</p>');
 dlg.querySelectorAll('[data-edittag]').forEach(b=>b.onclick=()=>{const a=S.accounts.find(x=>x.id===b.dataset.edittag);
  sheet('Edit tag',field('Name','name',a.name),v=>{const n=v.name.trim();
   if(!n||S.accounts.some(x=>x!==a&&x.name.toLowerCase()===n.toLowerCase())){popup('Name unavailable','Use a name that no other tag has.');return false}a.name=n},
  ()=>{S.accounts=S.accounts.filter(x=>x!==a);[...S.expenses,...S.biweekly,...S.invest].forEach(e=>{if(e.tag===a.id)e.tag=''})});
 });
}
function editDates(){
 const p=S.periods[S.view];
 sheet('Period dates',field('Start date','start',p.start,'type="date"')+field('End date','end',p.end,'type="date"')+'<p>These only label the period. Transactions and balances stay as they are.</p>',
 v=>{if(v.end<v.start){popup('Check the dates','The end date is before the start date.');return false}Object.assign(p,v)});
 const f=dlg.querySelector('form');f.start.onchange=()=>{if(f.start.value)f.end.value=addDays(f.start.value,13)};
}
$('#add').onclick=()=>editTx();
$('#settings').onclick=()=>{sheet('Settings',themePicker()+money('Biweekly start budget','budget',S.budget,'0')+'<label>Applies to the current period and all new ones. Past periods keep their budget.</label>',
 v=>{S.budget=cents(v.budget);S.periods.at(-1).budget=S.budget});
 // appearance applies on tap, without needing Save
 dlg.querySelectorAll('[name=theme]').forEach(r=>r.onchange=()=>{S.theme=r.value;save()});
};
$('#period').onclick=()=>{
 sheet('Periods',S.periods.map((p,i)=>`<button type="button" class="row" data-view="${i}"><span>${dm(p.start)} – ${dm(end(i))}${i===S.view?' •':''}</span><b>${fmt(totals(i).bal)}</b></button>`).reverse().join('')+'<button type="button" class="btn" data-new>New period</button><button type="button" class="btn alt" data-dates>Edit dates of shown period</button>');
 dlg.querySelector('[data-dates]').onclick=editDates;
 dlg.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{S.view=+b.dataset.view;dlg.close();save()});
 dlg.querySelector('[data-new]').onclick=()=>{
  const i=S.periods.length-1,prev=S.periods[i],bal=totals(i).bal;
  dlg.close();
  sheet('New period',field('Start date','start',addDays(prev.end,1),'type="date"')+
  `<div class="row"><span>Start budget</span><b>${fmt(S.budget)}</b></div><div class="row"><span>Necessities left over</span><b>${fmt(leftover())}</b></div><div class="row"><span>Rolled over</span><b>${fmt(bal)}</b></div><div class="row"><span>New balance</span><b>${fmt(S.budget+leftover()+bal)}</b></div>`,
  v=>{S.periods.push({start:v.start,end:addDays(v.start,13),budget:S.budget,tx:[]});S.view=S.periods.length-1});
 };
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.tx)editTx(d.tx);
 if(d.exp)editExp(d.exp);
 if('newexp' in d)editExp();
 if(d.bw)editExp(d.bw,true);
 if('newbw' in d)editExp(null,true);
 if('tags' in d)manageTags();
 if(d.budget)editBudget(d.budget);
 if(d.inv)editInv(d.inv);
 if(d.newinv)editInv(null,d.newinv);
 if('pay' in d)sheet('Biweekly pay',money('Take-home per paycheck','pay',S.pay,'0'),v=>{S.pay=cents(v.pay)});
 if(d.tab){$('#home').style.display=d.tab==='home'?'flex':'none';$('#cats').hidden=d.tab!=='cats';
  document.querySelectorAll('nav [data-tab]').forEach(x=>x.classList.toggle('active',x===b));scrollTo(0,0)}
});
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
