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
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{alert('Could not save on this device.')}render()};

const net=p=>p.tx.reduce((a,t)=>a+(t.type==='in'?t.amt:-t.amt),0);
// Carry is computed, so edits to an old period flow into every later one.
function totals(i){let carry=0,r;S.periods.forEach((p,k)=>{if(k>i)return;r={carry,bal:p.budget+carry+net(p)};carry=r.bal});return r}
const end=i=>S.periods[i+1]?addDays(S.periods[i+1].start,-1):addDays(S.periods[i].start,13);

const DOTS=['1101011001011000110101100011','0101001101010010100100101010','1001011100010010010101101011','1101011001011010110100100001'];
$('#dots').innerHTML=DOTS.join('').split('').map(v=>`<i class="${v==='1'?'on':''}"></i>`).join('');

function render(){
 const i=S.view,p=S.periods[i],{carry,bal}=totals(i),last=i===S.periods.length-1;
 $('#period').textContent=`Period ${dm(p.start)} – ${dm(end(i))}`;
 $('#status').textContent=bal<0?'Over budget':'Left to spend';
 const [n,c]=fmt(Math.abs(bal)).slice(1).split('.');
 $('#big').innerHTML=`<span class="s">${bal<0?'–':''}$</span><span class="n">${n}</span><span class="c">.${c}</span>`;
 const len=$('#big .n').textContent.length;$('#big .n').style.fontSize=len>7?'44px':len>5?'60px':'72px';
 const tx=[...p.tx].reverse().sort((a,b)=>b.date.localeCompare(a.date));
 $('#recent').innerHTML=tx.slice(0,3).map(t=>`<div class="line"><span>${esc(t.name)}</span><span>${fmt(t.amt)}</span></div>`).join('')||'<div class="line"><span>No transactions yet</span></div>';
 $('#which').textContent=last?'This period':'Past period';
 $('#carry').innerHTML=`<div class="day mono"><span>Budget ${fmt(p.budget)}</span><span>Rolled over ${fmt(carry)}</span></div>`;
 $('#carry').hidden=i===0;
 let html='',day;
 for(const t of tx){
  if(t.date!==day){day=t.date;const sum=tx.filter(x=>x.date===day).reduce((a,x)=>a+(x.type==='in'?x.amt:-x.amt),0);
   html+=`<div class="day mono"><span>${date(day).toLocaleDateString('en-GB',{weekday:'short'})} ${date(day).getDate()} ${date(day).toLocaleDateString('en-US',{month:'short'})}</span><span>${fmt(sum)}</span></div>`}
  html+=`<button class="row" data-tx="${t.id}"><span>${esc(t.name)}</span><b>${fmt(t.amt)}<span class="${t.type==='in'?'up':'down'}">${t.type==='in'?'↑':'↓'}</span></b></button>`}
 $('#list').innerHTML=html||'<div class="empty">Tap + to add a transaction.</div>';
 renderCats();
}

const ord=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
function renderCats(){
 const total=S.expenses.reduce((a,e)=>a+e.amt,0),month=S.pay*2,acc={};
 S.expenses.forEach(e=>acc[e.account]=(acc[e.account]||0)+e.amt);
 $('#cats').innerHTML=`<div class="brand"><img src="icon.svg" alt="">dotbudget</div>
 <div class="cards"><button class="card" data-pay><span class="sub">Biweekly pay ✎</span><strong>${fmt(S.pay)}</strong><small>Tap to edit</small></button>
 <div class="card"><span class="sub">Monthly pay</span><strong>${fmt(month)}</strong><small>2 checks · avg ${fmt(Math.round(S.pay*26/12))}</small></div></div>
 <div class="panel"><div class="head"><h2>Monthly expenses</h2><b>${fmt(total)}</b></div>
 <div class="head sub" style="margin-top:6px"><span>Left after expenses</span><span style="color:var(${month-total<0?'--red':'--green'})">${fmt(month-total)}</span></div>
 ${[...S.expenses].sort((a,b)=>a.day-b.day).map(e=>`<button class="row" data-exp="${e.id}"><span>${esc(e.name)}<small>Due ${ord(e.day)} · ${esc(e.account)}</small></span><b>${fmt(e.amt)}</b></button>`).join('')||'<div class="empty">No expenses yet.</div>'}
 <button class="btn" data-newexp>Add expense</button></div>
 ${S.expenses.length?`<div class="panel"><h2>By account</h2>${Object.entries(acc).map(([k,v])=>`<div class="row"><span>${esc(k)}</span><b>${fmt(v)}</b></div>`).join('')}</div>`:''}`;
}

const dlg=$('#dlg');
function sheet(title,body,onSave,onDelete){
 dlg.innerHTML=`<form><h2>${title}</h2>${body}${onSave?'<button class="btn">Save</button>':''}${onDelete?'<button type="button" class="btn danger" data-del>Delete</button>':''}<button type="button" class="btn alt" data-close>Cancel</button></form>`;
 const f=dlg.querySelector('form');
 f.onsubmit=e=>{e.preventDefault();if(onSave&&onSave(Object.fromEntries(new FormData(f)))!==false){dlg.close();save()}};
 f.querySelector('[data-close]').onclick=()=>dlg.close();
 if(onDelete)f.querySelector('[data-del]').onclick=()=>{if(confirm('Delete this?')){onDelete();dlg.close();save()}};
 dlg.showModal();
}
const field=(label,name,val='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(val)}" required ${attrs}></label>`;
const money=(label,name,c,min='0.01')=>field(label,name,c==null?'':(c/100).toFixed(2),`type="number" step="0.01" min="${min}" inputmode="decimal"`);

function editTx(id){
 const p=S.periods[S.view],t=p.tx.find(x=>x.id===id);
 const today=iso(new Date()),lo=p.start,hi=end(S.view),def=today<lo?lo:today>hi?hi:today;
 sheet(t?'Edit transaction':'New transaction',field('Name','name',t?.name)+money('Amount','amt',t?.amt)+
 `<label>Type<select name="type"><option value="out">Expense</option><option value="in" ${t?.type==='in'?'selected':''}>Income</option></select></label>`+
 field('Date','date',t?.date||def,`type="date" min="${lo}" max="${hi}"`),
 v=>{const n={...v,id:t?.id||uid(),amt:cents(v.amt)};t?Object.assign(t,n):p.tx.push(n)},
 t&&(()=>p.tx=p.tx.filter(x=>x!==t)));
}
function editExp(id){
 const e=S.expenses.find(x=>x.id===id);
 sheet(e?'Edit expense':'New expense',field('What is it','name',e?.name)+money('How much','amt',e?.amt)+
 field('Due day of month (1–31)','day',e?.day,'type="number" min="1" max="31" inputmode="numeric"')+
 field('From which account','account',e?.account,'list="accts"')+`<datalist id="accts">${[...new Set(S.expenses.map(x=>x.account))].map(a=>`<option value="${esc(a)}">`).join('')}</datalist>`,
 v=>{const n={...v,id:e?.id||uid(),amt:cents(v.amt),day:+v.day};e?Object.assign(e,n):S.expenses.push(n)},
 e&&(()=>S.expenses=S.expenses.filter(x=>x!==e)));
}
$('#add').onclick=()=>editTx();
$('#settings').onclick=()=>sheet('Settings',money('Biweekly start budget','budget',S.budget,'0')+'<label>Applies to the current period and all new ones. Past periods keep their budget.</label>',
 v=>{S.budget=cents(v.budget);S.periods.at(-1).budget=S.budget});
$('#period').onclick=()=>{
 sheet('Periods',S.periods.map((p,i)=>`<button type="button" class="row" data-view="${i}"><span>${dm(p.start)} – ${dm(end(i))}${i===S.view?' •':''}</span><b>${fmt(totals(i).bal)}</b></button>`).reverse().join('')+'<button type="button" class="btn" data-new>New period</button>');
 dlg.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{S.view=+b.dataset.view;dlg.close();save()});
 dlg.querySelector('[data-new]').onclick=()=>{
  const i=S.periods.length-1,prev=S.periods[i],bal=totals(i).bal;
  dlg.close();
  sheet('New period',field('Start date','start',addDays(prev.start,14),`type="date" min="${addDays([prev.start,...prev.tx.map(t=>t.date)].sort().at(-1),1)}"`)+
  `<div class="row"><span>Start budget</span><b>${fmt(S.budget)}</b></div><div class="row"><span>Rolled over</span><b>${fmt(bal)}</b></div><div class="row"><span>New balance</span><b>${fmt(S.budget+bal)}</b></div>`,
  v=>{S.periods.push({start:v.start,budget:S.budget,tx:[]});S.view=S.periods.length-1});
 };
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.tx)editTx(d.tx);
 if(d.exp)editExp(d.exp);
 if('newexp' in d)editExp();
 if('pay' in d)sheet('Biweekly pay',money('Take-home per paycheck','pay',S.pay,'0'),v=>{S.pay=cents(v.pay)});
 if(d.tab){$('#home').style.display=d.tab==='home'?'flex':'none';$('#cats').hidden=d.tab!=='cats';
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b));scrollTo(0,0)}
});
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
