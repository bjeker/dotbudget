// Backup: export the whole budget to one readable Markdown file, and import it back.
// The wording of headings and table columns is the file format, so importing depends on it.

// ---- Export ----

const markdownCell = (value) =>
  String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s*[\r\n]+\s*/g, ' ')
    .trim();

const plainDollars = (cents) => (cents / 100).toFixed(2);

function markdownTable(headings, rows) {
  if (!rows.length) return '_None yet._\n';
  const header = `| ${headings.join(' | ')} |`;
  const divider = `|${headings.map(() => '---').join('|')}|`;
  const body = rows.map((row) => `| ${row.map(markdownCell).join(' | ')} |`).join('\n');
  return `${header}\n${divider}\n${body}\n`;
}

const tagName = (id) => S.accounts.find((a) => a.id === id)?.name || '';

function periodMarkdown(period) {
  const leftOver = period.extra ? ` · necessities left over ${plainDollars(period.extra)}` : '';
  const heading = `### ${period.start} to ${period.end} · budget ${plainDollars(period.budget)}${leftOver}`;
  const rows = [...period.tx]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [t.date, t.name, t.type === 'in' ? 'Income' : 'Expense', plainDollars(t.amt)]);
  return `${heading}\n\n${markdownTable(['Date', 'Name', 'Type', 'Amount'], rows)}`;
}

function toMarkdown() {
  const biweekly = S.biweekly.map((e) => [e.name, plainDollars(e.amt), e.date, tagName(e.tag)]);
  const monthly = S.expenses.map((e) => [e.name, plainDollars(e.amt), e.day, tagName(e.tag)]);
  const investing = S.invest.map((e) => [
    e.name,
    plainDollars(e.amt),
    e.type === 'espp' ? 'ESPP' : 'Investment',
    e.freq === 'month' ? 'Monthly' : 'Every paycheck',
    tagName(e.tag),
  ]);
  const optional = (cents) => (cents == null ? 'not set' : plainDollars(cents));

  return `# Dotbudget

Exported ${iso(new Date())}. Amounts are in dollars. A period is one paycheck (two weeks).

## Settings

- Free spending budget: ${plainDollars(S.budget)}
- Biweekly pay: ${plainDollars(S.pay)}
- Necessities budget: ${optional(S.necBudget)}
- Investing budget: ${optional(S.invBudget)}

## Account tags

${S.accounts.map((a) => `- ${a.name}`).join('\n') || '_None yet._'}

## Biweekly expenses

${markdownTable(['Name', 'Amount', 'Due date (repeats every 2 weeks)', 'Account'], biweekly)}
## Monthly expenses

${markdownTable(['Name', 'Amount', 'Due day of month', 'Account'], monthly)}
## Investing

${markdownTable(['Name', 'Amount', 'Category (ESPP or Investment)', 'How often (Every paycheck or Monthly)', 'Account'], investing)}
## Periods

${S.periods.map(periodMarkdown).join('\n')}`;
}

// ---- Import ----

// Far larger than years of budgeting, but stops a huge file from freezing the app
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_CENTS = 1e14;

// Turns Markdown back into app data. Throws an Error with a line number if something is wrong.
function fromMarkdown(text) {
  const data = {
    budget: 0,
    pay: 0,
    necBudget: null,
    invBudget: null,
    theme: S.theme, // appearance is not part of the backup
    view: 0,
    accounts: [],
    expenses: [],
    biweekly: [],
    invest: [],
    periods: [],
  };

  let lineNumber = 0;
  const fail = (message) => {
    throw new Error(`Line ${lineNumber}: ${message}`);
  };

  const parseMoney = (value, what) => {
    const number = parseFloat(String(value).replace(/[$,\s]/g, '').replace(/[–−]/g, '-'));
    if (!isFinite(number)) fail(`${what} "${value}" isn't a number.`);
    if (Math.abs(number * 100) > MAX_IMPORT_CENTS) fail(`${what} "${value}" is too large.`);
    return Math.round(number * 100);
  };

  const parseDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || isNaN(date(value))) fail(`"${value}" isn't a date. Use YYYY-MM-DD.`);
    return value;
  };

  const tag = (name) => {
    name = name.trim();
    if (!name) return '';
    let account = data.accounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (!account) {
      account = { id: uid(), name, color: TAG_COLORS[data.accounts.length % TAG_COLORS.length] };
      data.accounts.push(account);
    }
    return account.id;
  };

  // Splits a table row, respecting escaped pipes
  const tableCells = (line) =>
    line
      .replace(/^\||\|$/g, '')
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim().replace(/\\\|/g, '|'));

  let section = '';
  let period = null;
  let tableRows = 0;
  let foundBudget = false;

  // "### 2026-12-01 to 2026-12-14 · budget 350.00 · necessities left over 10.00"
  function readPeriodHeading(line) {
    // Collapsing runs of spaces first keeps this pattern fast on hostile input
    const match = line.replace(/\s+/g, ' ').match(
      /^###\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\s*[·|-]?\s*budget\s+([^·]+?)\s*(?:·\s*necessities left over\s+(.+?))?\s*$/i,
    );
    if (!match) fail('a period heading should look like "### 2026-12-01 to 2026-12-14 · budget 350.00".');
    const [, start, end, budget, leftOver] = match;
    period = { start: parseDate(start), end: parseDate(end), budget: parseMoney(budget, 'budget'), tx: [] };
    if (leftOver) period.extra = parseMoney(leftOver, 'left over');
    data.periods.push(period);
    tableRows = 0;
  }

  // "- Biweekly pay: 2100.00"
  function readSetting(line) {
    const match = line.replace(/\s+/g, ' ').match(/^[-*]\s*([^:]+):\s*(.*)$/);
    if (!match) return;
    const [, label, value] = match;
    const key = label.toLowerCase();
    const unset = /^(not set|none|)$/i.test(value.trim());
    const amount = () => parseMoney(value, label.trim());

    if (key.includes('free')) {
      data.budget = amount();
      foundBudget = true;
    } else if (key.includes('pay')) data.pay = amount();
    else if (key.includes('necess')) data.necBudget = unset ? null : amount();
    else if (key.includes('invest')) data.invBudget = unset ? null : amount();
  }

  function readTableRow(line) {
    const cells = tableCells(line);
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) return; // divider row
    if (tableRows++ === 0) return; // header row

    const need = (count) => {
      if (cells.length < count) fail(`expected ${count} columns but found ${cells.length}.`);
      if (!cells[0]) fail('the name is empty.');
    };

    if (section === 'biweekly expenses') {
      need(3);
      const [name, amount, due, account = ''] = cells;
      data.biweekly.push({ id: uid(), name, amt: parseMoney(amount, 'amount'), date: parseDate(due), tag: tag(account) });
    } else if (section === 'monthly expenses') {
      need(3);
      const [name, amount, due, account = ''] = cells;
      const day = +due;
      if (!(day >= 1 && day <= 31 && Number.isInteger(day))) fail(`due day "${due}" should be 1 to 31.`);
      data.expenses.push({ id: uid(), name, amt: parseMoney(amount, 'amount'), day, tag: tag(account) });
    } else if (section === 'investing') {
      need(3);
      const [name, amount, category, frequency = '', account = ''] = cells;
      data.invest.push({
        id: uid(),
        name,
        amt: parseMoney(amount, 'amount'),
        type: /espp/i.test(category) ? 'espp' : 'investment',
        freq: /month/i.test(frequency) ? 'month' : 'check',
        tag: tag(account),
      });
    } else if (section === 'periods') {
      if (!period) fail('this row is not under a period heading.');
      need(4);
      const [day, name, type, amount] = cells;
      period.tx.push({
        id: uid(),
        date: parseDate(day),
        name,
        type: /^in/i.test(type) ? 'in' : 'out',
        amt: parseMoney(amount, 'amount'),
      });
    }
  }

  text
    .replace(/\r/g, '')
    .split('\n')
    .forEach((rawLine, i) => {
      lineNumber = i + 1;
      const line = rawLine.trim();
      if (!line) return;

      const sectionHeading = line.match(/^##\s+(.+)$/);
      if (sectionHeading) {
        section = sectionHeading[1].toLowerCase();
        period = null;
        tableRows = 0;
      } else if (/^###\s+(.+)$/.test(line)) {
        if (section === 'periods') readPeriodHeading(line);
      } else if (section === 'settings') {
        readSetting(line);
      } else if (section === 'account tags') {
        const bullet = line.match(/^[-*]\s+(.+)$/);
        if (bullet) tag(bullet[1]);
      } else if (line.startsWith('|')) {
        readTableRow(line);
      }
    });

  if (!data.periods.length) {
    throw new Error(
      'No periods found. Expected a "## Periods" section with headings like "### 2026-12-01 to 2026-12-14 · budget 350.00".',
    );
  }
  data.view = data.periods.length - 1;
  if (!foundBudget) data.budget = data.periods[data.view].budget;
  data.periods[data.view].budget = data.budget;
  return data;
}

// ---- Screens ----

const backupSection = () => `
  <h3><span>Backup</span></h3>
  <div class="seg">
    <button type="button" class="btn alt" data-export>Export .md</button>
    <button type="button" class="btn alt" data-import>Import .md</button>
  </div>`;

function wireBackupButtons() {
  sheetDialog.querySelector('[data-export]').onclick = downloadBackup;
  sheetDialog.querySelector('[data-import]').onclick = openImport;
}

function downloadBackup() {
  const name = `Dotbudget-${iso(new Date())}.md`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([toMarkdown()], { type: 'text/markdown' }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  popup('Exported', `${name} was sent to your downloads.`);
}

function openImport() {
  const body = `
    <label>Choose a .md file<input type="file" name="file" accept=".md,.markdown,.txt,text/markdown,text/plain"></label>
    <label>Or paste Markdown<textarea name="text" rows="7" aria-label="Markdown to import"></textarea></label>
    <p>Importing replaces your budgets, transactions, expenses and tags. Appearance stays as it is. Export first if you want a backup.</p>`;

  // Always returns false: the sheet stays open until the replacement is confirmed
  sheet('Import Markdown', body, (values) => {
    confirmImport(values.text.trim());
    return false;
  });

  const form = sheetDialog.querySelector('form');
  form.querySelector('[data-save]').textContent = 'Import';
  form.file.onchange = async () => {
    const file = form.file.files[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      form.file.value = '';
      popup('File too large', 'A Dotbudget backup is much smaller than this.');
      return;
    }
    form.text.value = await file.text();
  };
}

function confirmImport(text) {
  if (!text) {
    popup('Nothing to import', 'Choose a file or paste Markdown first.');
    return;
  }

  if (text.length > MAX_IMPORT_BYTES) {
    popup('Can’t import', 'This is much larger than a Dotbudget backup.');
    return;
  }

  let data;
  try {
    data = fromMarkdown(text);
  } catch (error) {
    popup('Can’t import', error.message);
    return;
  }

  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const periods = plural(data.periods.length, 'period');
  const transactions = plural(data.periods.reduce((sum, p) => sum + p.tx.length, 0), 'transaction');
  const items = data.expenses.length + data.biweekly.length + data.invest.length;
  const recurring = `${items} expense or investing item${items === 1 ? '' : 's'}`;

  popup(
    'Replace your data?',
    `This brings in ${periods}, ${transactions} and ${recurring}, and replaces what you have now.`,
    'Replace',
    () => {
      S = data;
      sheetDialog.close();
      save();
    },
  );
}
