// Every add / edit form. Each one builds a sheet and says what Save and Delete do.

// ---- Transactions ----

function editTransaction(id) {
  const period = S.periods[S.view];
  const existing = period.tx.find((t) => t.id === id);
  const today = iso(new Date());

  const body =
    field('Name', 'name', existing?.name) +
    moneyField('Amount', 'amt', existing?.amt) +
    `<label>Type<select name="type">
      <option value="out">Expense</option>
      <option value="in" ${existing?.type === 'in' ? 'selected' : ''}>Income</option>
    </select></label>` +
    field('Date', 'date', existing?.date || today, 'type="date"');

  const onSave = (values) => {
    const updated = { ...values, id: existing?.id || uid(), amt: toCents(values.amt) };
    if (existing) Object.assign(existing, updated);
    else period.tx.push(updated);
  };
  const onDelete = existing && (() => (period.tx = period.tx.filter((t) => t !== existing)));

  sheet(existing ? 'Edit transaction' : 'New transaction', body, onSave, onDelete);
}

// ---- Account tags ----

const tagHtml = (id) => {
  const account = S.accounts.find((a) => a.id === id);
  return account ? `<span class="tag" style="background:${account.color}">${escapeHtml(account.name)}</span>` : '';
};

// Pick an existing tag, or type the name of a new one
function tagPicker(selectedId) {
  const options = S.accounts
    .map(
      (a) =>
        `<label><input type="radio" name="tag" value="${a.id}" ${a.id === selectedId ? 'checked' : ''}>` +
        `<span class="tag" style="background:${a.color}">${escapeHtml(a.name)}</span></label>`,
    )
    .join('');
  const placeholder = S.accounts.length ? 'Or create a new tag' : 'Create a tag, e.g. Checking';
  return (
    `<label>Account</label><div class="tags">${options}</div>` +
    `<input name="newtag" placeholder="${placeholder}" aria-label="New account tag">`
  );
}

function manageTags() {
  const rows = S.accounts
    .map(
      (a) =>
        `<button type="button" class="row" data-edittag="${a.id}">` +
        `<span>${tagHtml(a.id)}</span><span class="sub">Edit</span></button>`,
    )
    .join('');
  sheet('Account tags', rows || '<p>Tags are created when you add an expense.</p>');

  sheetDialog.querySelectorAll('[data-edittag]').forEach((button) => {
    button.onclick = () => editTag(button.dataset.edittag);
  });
}

function editTag(id) {
  const account = S.accounts.find((a) => a.id === id);

  const onSave = (values) => {
    const name = values.name.trim();
    const taken = S.accounts.some((a) => a !== account && a.name.toLowerCase() === name.toLowerCase());
    if (!name || taken) {
      popup('Name unavailable', 'Use a name that no other tag has.');
      return false;
    }
    account.name = name;
  };
  const onDelete = () => {
    S.accounts = S.accounts.filter((a) => a !== account);
    [...S.expenses, ...S.biweekly, ...S.invest].forEach((item) => {
      if (item.tag === account.id) item.tag = '';
    });
  };

  sheet('Edit tag', field('Name', 'name', account.name), onSave, onDelete);
}

// ---- Biweekly and monthly expenses ----

function editExpense(id, isBiweekly) {
  const listName = isBiweekly ? 'biweekly' : 'expenses';
  const existing = S[listName].find((e) => e.id === id);

  const whenField = isBiweekly
    ? field('A due date (repeats every 2 weeks)', 'date', existing?.date || iso(new Date()), 'type="date"')
    : field('Due day of month (1–31)', 'day', existing?.day, 'type="number" min="1" max="31" inputmode="numeric"');
  const body =
    field('What is it', 'name', existing?.name) +
    moneyField('How much', 'amt', existing?.amt) +
    whenField +
    tagPicker(existing?.tag);

  const onSave = (values) => {
    const tag = values.newtag.trim() ? tagFor(values.newtag) : values.tag;
    if (!tag) {
      popup('Pick an account', 'Choose an account tag or create a new one.');
      return false;
    }
    delete values.newtag;
    const updated = { ...values, tag, id: existing?.id || uid(), amt: toCents(values.amt) };
    if (!isBiweekly) updated.day = +values.day;
    if (existing) Object.assign(existing, updated);
    else S[listName].push(updated);
  };
  const onDelete = existing && (() => (S[listName] = S[listName].filter((e) => e !== existing)));

  const title = `${existing ? 'Edit' : 'New'} ${isBiweekly ? 'biweekly' : 'monthly'} expense`;
  sheet(title, body, onSave, onDelete);
}

// ---- Investing ----

function editInvestment(id, newType) {
  const existing = S.invest.find((item) => item.id === id);
  const type = existing?.type || newType;
  const option = (value, label, current) =>
    `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`;

  const body =
    field('What is it', 'name', existing?.name || (type === 'espp' ? 'ESPP' : '')) +
    moneyField('How much', 'amt', existing?.amt) +
    `<label>Category<select name="type">
      ${option('espp', 'ESPP', type)}${option('investment', 'Investments', type)}
    </select></label>` +
    `<label>How often<select name="freq">
      ${option('check', 'Every paycheck', existing?.freq)}${option('month', 'Monthly', existing?.freq)}
    </select></label>` +
    tagPicker(existing?.tag);

  const onSave = (values) => {
    const tag = values.newtag.trim() ? tagFor(values.newtag) : values.tag || '';
    delete values.newtag;
    const updated = { ...values, tag, id: existing?.id || uid(), amt: toCents(values.amt) };
    if (existing) Object.assign(existing, updated);
    else S.invest.push(updated);
  };
  const onDelete = existing && (() => (S.invest = S.invest.filter((item) => item !== existing)));

  sheet(existing ? 'Edit investing' : 'New investing', body, onSave, onDelete);
}

// ---- Budgets and pay ----

const BUDGETS = {
  free: { title: 'Free spending', key: 'budget', note: 'This is the start budget on the home page.' },
  nec: {
    title: 'Necessities',
    key: 'necBudget',
    note: 'Biweekly expenses plus half of monthly expenses count against this. The difference is added to free spending, or taken from it if you go over.',
  },
  inv: { title: 'Investing', key: 'invBudget' },
};

// kind is 'free', 'nec' or 'inv'
function editBudget(kind) {
  const { title, key, note } = BUDGETS[kind];
  const body = moneyField('Amount per paycheck', 'v', S[key], '0') + (note ? `<p>${note}</p>` : '');

  sheet(title + ' budget', body, (values) => {
    S[key] = toCents(values.v);
    if (kind === 'free') S.periods.at(-1).budget = S.budget;
  });
}

function editPay() {
  sheet('Biweekly pay', moneyField('Take-home per paycheck', 'pay', S.pay, '0'), (values) => {
    S.pay = toCents(values.pay);
  });
}

// ---- Settings ----

function openSettings() {
  const body =
    themePicker() +
    moneyField('Biweekly start budget', 'budget', S.budget, '0') +
    '<label>Applies to the current period and all new ones. Past periods keep their budget.</label>' +
    backupSection();

  // Nothing here takes effect until Save is tapped
  sheet('Settings', body, (values) => {
    S.theme = values.theme || S.theme;
    S.budget = toCents(values.budget);
    S.periods.at(-1).budget = S.budget;
  });
  wireBackupButtons();
}

// ---- Periods ----

function openPeriods() {
  const rows = S.periods
    .map(
      (period, i) =>
        `<button type="button" class="row" data-view="${i}">` +
        `<span>${monthDay(period.start)} – ${monthDay(periodEnd(i))}${i === S.view ? ' •' : ''}</span>` +
        `<b>${formatMoney(totals(i).bal)}</b></button>`,
    )
    .reverse() // newest first
    .join('');
  const buttons =
    '<button type="button" class="btn" data-new>New period</button>' +
    '<button type="button" class="btn alt" data-dates>Edit dates of shown period</button>';
  sheet('Periods', rows + buttons);

  sheetDialog.querySelector('[data-dates]').onclick = editPeriodDates;
  sheetDialog.querySelector('[data-new]').onclick = newPeriod;
  sheetDialog.querySelectorAll('[data-view]').forEach((button) => {
    button.onclick = () => {
      S.view = +button.dataset.view;
      sheetDialog.close();
      save();
    };
  });
}

function newPeriod() {
  const last = S.periods.length - 1;
  const previous = S.periods[last];
  const rolledOver = totals(last).bal;
  const summaryRow = (label, cents) => `<div class="row"><span>${label}</span><b>${formatMoney(cents)}</b></div>`;

  const body =
    field('Start date', 'start', addDays(previous.end, 1), 'type="date"') +
    summaryRow('Start budget', S.budget) +
    summaryRow('Necessities left over', necessitiesLeftover()) +
    summaryRow('Rolled over', rolledOver) +
    summaryRow('New balance', S.budget + necessitiesLeftover() + rolledOver);

  sheetDialog.close();
  sheet('New period', body, (values) => {
    S.periods.push({ start: values.start, end: addDays(values.start, 13), budget: S.budget, tx: [] });
    S.view = S.periods.length - 1;
  });
}

function editPeriodDates() {
  const period = S.periods[S.view];
  const body =
    field('Start date', 'start', period.start, 'type="date"') +
    field('End date', 'end', period.end, 'type="date"') +
    '<p>These only label the period. Transactions and balances stay as they are.</p>';

  sheet('Period dates', body, (values) => {
    if (values.end < values.start) {
      popup('Check the dates', 'The end date is before the start date.');
      return false;
    }
    Object.assign(period, values);
  });

  // Changing the start suggests a two-week period
  const form = sheetDialog.querySelector('form');
  form.start.onchange = () => {
    if (form.start.value) form.end.value = addDays(form.start.value, 13);
  };
}
