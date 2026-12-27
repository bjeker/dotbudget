// The saved data, and every calculation made from it.
//
// S (kept in localStorage) looks like this:
//   budget               free-spending budget per paycheck
//   pay                  take-home pay per paycheck
//   necBudget, invBudget necessities and investing budgets (null = not set)
//   theme                'light' | 'dark' | 'pastel' | 'system'
//   view                 index of the period shown on the home tab
//   periods              [{ start, end, budget, extra, tx: [{ id, name, amt, type: 'in' | 'out', date }] }]
//   accounts             [{ id, name, color }]                  account tags
//   biweekly             [{ id, name, amt, date, tag }]         bills due every 2 weeks
//   expenses             [{ id, name, amt, day, tag }]          monthly bills
//   invest               [{ id, name, amt, type: 'espp' | 'investment', freq: 'check' | 'month', tag }]

const STORAGE_KEY = 'dotbudget.v1';
const TAG_COLORS = ['#fadec9', '#d3e5ef', '#dbeddb', '#e8deee', '#fdecc8', '#f5e0e9', '#e3e2e0'];

// The data a first-time user starts with
const seed = () => ({
  budget: 35000,
  pay: 0,
  expenses: [],
  view: 0,
  periods: [
    {
      start: '2026-12-01',
      budget: 35000,
      tx: [
        { id: 'b', name: 'Start', amt: 153607, type: 'out', date: '2026-12-01' },
        { id: 'a', name: 'Start Fix', amt: 35000, type: 'out', date: '2026-12-01' },
      ],
    },
  ],
});

let S;
try {
  S = JSON.parse(localStorage.getItem(STORAGE_KEY));
} catch {}
S = S || seed();

// ---- Account tags ----

// Returns the id of the tag with this name (ignoring case), creating it if needed
function tagFor(name) {
  name = name.trim();
  if (!name) return '';
  let account = S.accounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (!account) {
    account = { id: uid(), name, color: TAG_COLORS[S.accounts.length % TAG_COLORS.length] };
    S.accounts.push(account);
  }
  return account.id;
}

// ---- Upgrade data saved by older versions ----

(function migrate() {
  S.invest = S.invest || [];
  if (S.necBudget === undefined) S.necBudget = null;
  if (S.invBudget === undefined) S.invBudget = null;
  S.expenses = S.expenses || [];
  S.biweekly = S.biweekly || [];
  S.accounts = S.accounts || [];

  // Periods once had no end date: end the day before the next one, or after two weeks
  S.periods.forEach((period, i) => {
    if (period.end) return;
    const next = S.periods[i + 1];
    period.end = next && next.start > period.start ? addDays(next.start, -1) : addDays(period.start, 13);
  });

  // Expenses once stored the account as plain text
  S.expenses.forEach((expense) => {
    if (expense.account !== undefined) {
      expense.tag = tagFor(expense.account);
      delete expense.account;
    }
  });
})();

// ---- Saving ----

// Writes to storage without reporting errors or redrawing
function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(S));
}

// Call after any change
function save() {
  try {
    persist();
  } catch {
    popup('Could not save', 'This device is blocking storage, so changes will be lost when you close the app.');
  }
  render();
}

// ---- Calculations ----

// Income minus spending for one period
const periodNet = (period) => period.tx.reduce((sum, t) => sum + (t.type === 'in' ? t.amt : -t.amt), 0);

// Balance of period i, and what was carried into it.
// Carry is worked out each time, so editing an old period flows into every later one.
function totals(i) {
  let carry = 0;
  let result;
  S.periods.forEach((period, k) => {
    if (k > i) return;
    result = { carry, bal: period.budget + (period.extra || 0) + carry + periodNet(period) };
    carry = result.bal;
  });
  return result;
}

const periodEnd = (i) => S.periods[i].end;

// Budgets are per paycheck, and a month counts as two paychecks
const necessitiesSpent = () => sumAmounts(S.biweekly) + Math.round(sumAmounts(S.expenses) / 2);

// Unused necessities budget (negative if overspent); it goes to free spending
const necessitiesLeftover = () => (S.necBudget == null ? 0 : S.necBudget - necessitiesSpent());

// Investing cost per paycheck: monthly items count half
const perPaycheck = (items) =>
  Math.round(items.reduce((sum, item) => sum + (item.freq === 'month' ? item.amt / 2 : item.amt), 0));
