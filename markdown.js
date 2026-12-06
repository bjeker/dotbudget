// Markdown backup: export the whole budget to one readable file, and import it back.
const cellMd=v=>String(v??'').replace(/\|/g,'\\|').replace(/\s*[\r\n]+\s*/g,' ').trim();
const dollars=c=>(c/100).toFixed(2);
const tableMd=(head,rows)=>rows.length?`| ${head.join(' | ')} |\n|${head.map(()=>'---').join('|')}|\n${rows.map(r=>`| ${r.map(cellMd).join(' | ')} |`).join('\n')}\n`:'_None yet._\n';
const tagName=id=>S.accounts.find(a=>a.id===id)?.name||'';

function toMd(){
 const bw=S.biweekly.map(e=>[e.name,dollars(e.amt),e.date,tagName(e.tag)]);
 const mo=S.expenses.map(e=>[e.name,dollars(e.amt),e.day,tagName(e.tag)]);
 const inv=S.invest.map(e=>[e.name,dollars(e.amt),e.type==='espp'?'ESPP':'Investment',e.freq==='month'?'Monthly':'Every paycheck',tagName(e.tag)]);
 const periods=S.periods.map(p=>`### ${p.start} to ${p.end} · budget ${dollars(p.budget)}${p.extra?` · necessities left over ${dollars(p.extra)}`:''}\n\n`+
  tableMd(['Date','Name','Type','Amount'],[...p.tx].sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.date,t.name,t.type==='in'?'Income':'Expense',dollars(t.amt)]))).join('\n');
 return `# Dotbudget

Exported ${iso(new Date())}. Amounts are in dollars. A period is one paycheck (two weeks).

## Settings

- Free spending budget: ${dollars(S.budget)}
- Biweekly pay: ${dollars(S.pay)}
- Necessities budget: ${S.necBudget==null?'not set':dollars(S.necBudget)}
- Investing budget: ${S.invBudget==null?'not set':dollars(S.invBudget)}

## Account tags

${S.accounts.map(a=>`- ${a.name}`).join('\n')||'_None yet._'}

## Biweekly expenses

${tableMd(['Name','Amount','Due date (repeats every 2 weeks)','Account'],bw)}
## Monthly expenses

${tableMd(['Name','Amount','Due day of month','Account'],mo)}
## Investing

${tableMd(['Name','Amount','Category (ESPP or Investment)','How often (Every paycheck or Monthly)','Account'],inv)}
## Periods

${periods}`;
}

function fromMd(text){
 const N={budget:0,pay:0,necBudget:null,invBudget:null,theme:S.theme,view:0,accounts:[],expenses:[],biweekly:[],invest:[],periods:[]};
 const tag=name=>{name=name.trim();if(!name)return '';let a=N.accounts.find(a=>a.name.toLowerCase()===name.toLowerCase());
  if(!a){a={id:uid(),name,color:COLORS[N.accounts.length%COLORS.length]};N.accounts.push(a)}return a.id};
 const bad=(L,msg)=>{throw new Error(`Line ${L}: ${msg}`)};
 const money=(s,L,what)=>{const n=parseFloat(String(s).replace(/[$,\s]/g,'').replace(/[–−]/g,'-'));if(!isFinite(n))bad(L,`${what} "${s}" isn't a number.`);return Math.round(n*100)};
 const day=(s,L)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||isNaN(date(s)))bad(L,`"${s}" isn't a date. Use YYYY-MM-DD.`);return s};
 const cells=l=>l.replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(x=>x.trim().replace(/\\\|/g,'|'));
 let sec='',period=null,rows=0,seenBudget=false;
 text.replace(/\r/g,'').split('\n').forEach((raw,i)=>{
  const L=i+1,line=raw.trim();if(!line)return;let m;
  if(m=line.match(/^##\s+(.+)$/)){sec=m[1].toLowerCase();period=null;rows=0;return}
  if(m=line.match(/^###\s+(.+)$/)){
   if(sec!=='periods')return;
   const h=line.match(/^###\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\s*[·|-]?\s*budget\s+([^·]+?)\s*(?:·\s*necessities left over\s+(.+?))?\s*$/i);
   if(!h)bad(L,'a period heading should look like "### 2026-12-01 to 2026-12-14 · budget 350.00".');
   period={start:day(h[1],L),end:day(h[2],L),budget:money(h[3],L,'budget'),tx:[]};
   if(h[4])period.extra=money(h[4],L,'left over');
   N.periods.push(period);rows=0;return}
  if(sec==='settings'){
   if(!(m=line.match(/^[-*]\s*([^:]+):\s*(.*)$/)))return;
   const k=m[1].toLowerCase(),unset=/^(not set|none|)$/i.test(m[2].trim()),v=()=>money(m[2],L,m[1].trim());
   if(k.includes('free')){N.budget=v();seenBudget=true}
   else if(k.includes('pay'))N.pay=v();
   else if(k.includes('necess'))N.necBudget=unset?null:v();
   else if(k.includes('invest'))N.invBudget=unset?null:v();
   return}
  if(sec==='account tags'){if(m=line.match(/^[-*]\s+(.+)$/))tag(m[1]);return}
  if(!line.startsWith('|'))return;
  const c=cells(line);if(c.every(x=>/^:?-{2,}:?$/.test(x)))return;
  if(rows++===0)return; // header row
  const need=n=>{if(c.length<n)bad(L,`expected ${n} columns but found ${c.length}.`);if(!c[0])bad(L,'the name is empty.')};
  if(sec==='biweekly expenses'){need(3);N.biweekly.push({id:uid(),name:c[0],amt:money(c[1],L,'amount'),date:day(c[2],L),tag:tag(c[3]||'')})}
  else if(sec==='monthly expenses'){need(3);const d=+c[2];if(!(d>=1&&d<=31&&Number.isInteger(d)))bad(L,`due day "${c[2]}" should be 1 to 31.`);
   N.expenses.push({id:uid(),name:c[0],amt:money(c[1],L,'amount'),day:d,tag:tag(c[3]||'')})}
  else if(sec==='investing'){need(3);N.invest.push({id:uid(),name:c[0],amt:money(c[1],L,'amount'),type:/espp/i.test(c[2])?'espp':'investment',freq:/month/i.test(c[3]||'')?'month':'check',tag:tag(c[4]||'')})}
  else if(sec==='periods'){if(!period)bad(L,'this row is not under a period heading.');need(4);
   period.tx.push({id:uid(),date:day(c[0],L),name:c[1],type:/^in/i.test(c[2])?'in':'out',amt:money(c[3],L,'amount')})}
 });
 if(!N.periods.length)throw new Error('No periods found. Expected a "## Periods" section with headings like "### 2026-12-01 to 2026-12-14 · budget 350.00".');
 N.view=N.periods.length-1;
 if(!seenBudget)N.budget=N.periods[N.view].budget;
 N.periods[N.view].budget=N.budget;
 return N;
}

const dataSection=()=>`<h3><span>Backup</span></h3><div class="seg"><button type="button" class="btn alt" data-export>Export .md</button><button type="button" class="btn alt" data-import>Import .md</button></div>`;

function wireData(){
 dlg.querySelector('[data-export]').onclick=()=>{
  const a=document.createElement('a'),name=`Dotbudget-${iso(new Date())}.md`;
  a.href=URL.createObjectURL(new Blob([toMd()],{type:'text/markdown'}));a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  popup('Exported',`${name} was sent to your downloads.`)};
 dlg.querySelector('[data-import]').onclick=importSheet;
}

function importSheet(){
 sheet('Import Markdown',`<label>Choose a .md file<input type="file" name="file" accept=".md,.markdown,.txt,text/markdown,text/plain"></label><label>Or paste Markdown<textarea name="text" rows="7" aria-label="Markdown to import"></textarea></label><p>Importing replaces your budgets, transactions, expenses and tags. Appearance stays as it is. Export first if you want a backup.</p>`,
 v=>{
  const text=v.text.trim();
  if(!text){popup('Nothing to import','Choose a file or paste Markdown first.');return false}
  let N;try{N=fromMd(text)}catch(e){popup('Can’t import',e.message);return false}
  const n=N.periods.reduce((a,p)=>a+p.tx.length,0),x=N.expenses.length+N.biweekly.length+N.invest.length;
  popup('Replace your data?',`This brings in ${N.periods.length} period${N.periods.length===1?'':'s'}, ${n} transaction${n===1?'':'s'} and ${x} expense or investing item${x===1?'':'s'}, and replaces what you have now.`,'Replace',()=>{S=N;dlg.close();save()});
  return false});
 const f=dlg.querySelector('form');f.querySelector('[data-save]').textContent='Import';
 f.file.onchange=async()=>{const file=f.file.files[0];if(file)f.text.value=await file.text()};
}
