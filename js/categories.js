// The categories tab: spending chart, pay, budgets and every recurring cost.
// It always shows the latest period.

const CATEGORY_COLORS = { free: '#d97757', nec: '#6a8caf', inv: '#7a9e7e' };

function renderCategories() {
  const last = S.periods.length - 1;
  const period = S.periods[last];
  const free = sumAmounts(period.tx.filter((t) => t.type === 'out'));
  const nec = necessitiesSpent();
  const inv = perPaycheck(S.invest);

  $('#cats').innerHTML = [
    '<div class="brand"><img src="icon.svg" alt="">Dotbudget</div>',
    spendingPanel(free, nec, inv),
    payCards(),
    budgetsPanel(period, totals(last), free, nec, inv),
    investingPanel(inv),
    biweeklyPanel(),
    monthlyPanel(),
    accountsPanel(),
    '<button class="ghost solo" data-tags>Manage account tags</button>',
  ].join('\n');
}

// ---- Spending chart ----

function spendingPanel(free, nec, inv) {
  const all = free + nec + inv;
  const parts = [
    ['Free spending', free, CATEGORY_COLORS.free],
    ['Necessities', nec, CATEGORY_COLORS.nec],
    ['Investing', inv, CATEGORY_COLORS.inv],
  ];

  // Donut slices as conic-gradient stops
  let at = 0;
  const gradient = all
    ? parts
        .map(([, value, color]) => {
          const from = at;
          at += (value / all) * 100;
          return `${color} ${from}% ${at}%`;
        })
        .join(',')
    : 'var(--line) 0 100%';

  const description = parts.map(([name, value]) => name + ' ' + formatMoney(value)).join(', ');
  const legend = parts
    .map(([name, value, color]) => {
      const percent = all ? Math.round((value / all) * 100) : 0;
      return `<p><i class="key" style="background:${color}"></i><span>${name}<br><b>${formatMoney(value)}</b></span>${percent}%</p>`;
    })
    .join('');

  const unused = S.pay - all;
  const payLine = S.pay ? remainderLine(unused < 0 ? 'Spending above pay' : 'Pay not yet spent', unused) : '';

  return `
    <div class="panel" style="margin:0 0 12px">
      <div class="head"><h2>Spending</h2><span class="sub">per paycheck</span></div>
      <div class="chart">
        <div class="donut" role="img" aria-label="${description}" style="background:conic-gradient(${gradient})">
          <div><span><b>${formatMoney(all)}</b>total</span></div>
        </div>
        <div class="legend">${legend}</div>
      </div>
      ${payLine}
    </div>`;
}

const remainderLine = (label, cents) =>
  `<div class="head sub" style="margin-top:6px"><span>${label}</span>` +
  `<span style="color:var(${cents < 0 ? '--red' : '--green'})">${formatMoney(cents)}</span></div>`;

// ---- Pay ----

function payCards() {
  return `
    <div class="cards">
      <button class="card" data-pay>
        <span class="sub">Biweekly pay ✎</span><strong>${formatMoney(S.pay)}</strong><small>Tap to edit</small>
      </button>
      <div class="card">
        <span class="sub">Monthly pay</span><strong>${formatMoney(S.pay * 2)}</strong>
        <small>2 checks · avg ${formatMoney(Math.round((S.pay * 26) / 12))}</small>
      </div>
    </div>`;
}

// ---- Budgets ----

function budgetsPanel(period, { carry, bal }, free, nec, inv) {
  const extra = necessitiesLeftover();
  const income = sumAmounts(period.tx.filter((t) => t.type === 'in'));

  // Explains how the free-spending balance is made up
  const signed = (cents) => `${cents < 0 ? '−' : '+'} ${formatMoney(Math.abs(cents))}`;
  let freeNote = `${formatMoney(period.budget)} budget`;
  if (extra) freeNote += ` ${signed(extra)} necessities left over`;
  if (carry) freeNote += ` ${signed(carry)} rolled over`;
  if (income) freeNote += ` + ${formatMoney(income)} income`;

  const necNote = S.necBudget == null ? '' : `Left over ${formatMoney(extra)} goes to free spending`;

  return `
    <div class="panel">
      <div class="head"><h2>Budgets</h2><span class="sub">per paycheck</span></div>
      ${budgetBar({ kind: 'free', name: 'Free spending', spent: free, budget: S.budget, note: freeNote, remaining: bal })}
      ${budgetBar({ kind: 'nec', name: 'Necessities', spent: nec, budget: S.necBudget, note: necNote })}
      ${budgetBar({ kind: 'inv', name: 'Investing', spent: inv, budget: S.invBudget })}
    </div>`;
}

// `remaining` overrides budget minus spent (free spending also counts income and carry-over)
function budgetBar({ kind, name, spent, budget, note, remaining }) {
  let percent = 0;
  if (budget > 0) percent = Math.min(100, (spent / budget) * 100);
  else if (spent > 0 && budget != null) percent = 100;

  const over = remaining != null ? remaining < 0 : budget != null && spent > budget;
  const overText = (cents) => `Over by ${formatMoney(cents)}`;
  const leftText = (cents) => `${formatMoney(cents)} left`;

  let status;
  if (remaining != null) status = remaining < 0 ? overText(-remaining) : leftText(remaining);
  else if (budget == null) status = 'Tap to set a budget';
  else status = budget - spent < 0 ? overText(spent - budget) : leftText(budget - spent);

  return `
    <button class="budget" data-budget="${kind}">
      <div class="head"><span>${name} ✎</span><b>${budget == null ? 'Not set' : formatMoney(budget)}</b></div>
      <div class="bar"><i style="width:${percent}%;background:${over ? 'var(--red)' : CATEGORY_COLORS[kind]}"></i></div>
      <small>${formatMoney(spent)} spent · ${status}</small>
      ${note ? `<small>${note}</small>` : ''}
    </button>`;
}

// ---- Recurring costs ----

// One tappable expense or investment. `dataName` tells main.js which editor to open.
const costRow = (item, dataName, when) =>
  `<button class="row" data-${dataName}="${item.id}">` +
  `<span>${escapeHtml(item.name)}<small>${when} ${tagHtml(item.tag)}</small></span>` +
  `<b>${formatMoney(item.amt)}</b></button>`;

function investingPanel(total) {
  const group = (type, heading) => {
    const items = S.invest.filter((item) => item.type === type);
    const rows = items
      .map((item) => costRow(item, 'inv', item.freq === 'month' ? 'Monthly' : 'Every paycheck'))
      .join('');
    return (
      `<h3><span>${heading}</span><span>${formatMoney(perPaycheck(items))} / paycheck</span></h3>` +
      rows +
      `<button class="ghost" data-newinv="${type}">+ Add ${type === 'espp' ? 'ESPP' : 'investment'}</button>`
    );
  };

  return `
    <div class="panel">
      <div class="head"><h2>Investing</h2><b>${formatMoney(total)}</b></div>
      ${group('espp', 'ESPP')}
      ${group('investment', 'Investments')}
    </div>`;
}

// The first date on or after today, stepping two weeks at a time
function nextDueDate(start) {
  const today = iso(new Date());
  let due = start;
  while (due < today) due = addDays(due, 14);
  return due;
}

// Optional: shows only a button until the first biweekly expense is added
function biweeklyPanel() {
  if (!S.biweekly.length) {
    return '<button class="ghost solo" data-newbw>+ Add biweekly expenses (optional)</button>';
  }
  const rows = [...S.biweekly]
    .sort((a, b) => nextDueDate(a.date).localeCompare(nextDueDate(b.date)))
    .map((item) => costRow(item, 'bw', 'Next ' + shortDate(nextDueDate(item.date))))
    .join('');
  return `
    <div class="panel">
      <div class="head"><h2>Biweekly expenses</h2><b>${formatMoney(sumAmounts(S.biweekly))}</b></div>
      ${rows}
      <button class="ghost" data-newbw>+ Add biweekly expense</button>
    </div>`;
}

function monthlyPanel() {
  const rows = [...S.expenses]
    .sort((a, b) => a.day - b.day)
    .map((item) => costRow(item, 'exp', 'Due ' + ordinal(item.day)))
    .join('');
  return `
    <div class="panel">
      <div class="head"><h2>Monthly expenses</h2><b>${formatMoney(sumAmounts(S.expenses))}</b></div>
      ${rows || '<div class="empty">No expenses yet.</div>'}
      <button class="btn" data-newexp>Add expense</button>
    </div>`;
}

// Monthly total drawn from each account
function accountsPanel() {
  const byAccount = {};
  const addToAccounts = (items, timesPerMonth) =>
    items.forEach((item) => {
      byAccount[item.tag] = (byAccount[item.tag] || 0) + item.amt * timesPerMonth(item);
    });
  addToAccounts(S.biweekly, () => 2);
  addToAccounts(S.expenses, () => 1);
  addToAccounts(S.invest, (item) => (item.freq === 'month' ? 1 : 2));

  if (!Object.keys(byAccount).length) return '';
  const rows = Object.entries(byAccount)
    .map(([id, cents]) => `<div class="row"><span>${tagHtml(id) || 'No account'}</span><b>${formatMoney(cents)}</b></div>`)
    .join('');
  return `
    <div class="panel">
      <div class="head"><h2>By account</h2><span class="sub">per month</span></div>
      ${rows}
    </div>`;
}
