// The home tab: today's date, the receipt, and the list of transactions.

// Draws the decorative barcode once. Each digit is the width of one bar.
(function drawBarcode() {
  let x = 0;
  let bars = '';
  for (const width of '31121311221132112131122311213112213') {
    bars += `<rect x="${x}" width="${width}" height="10"/>`;
    x += +width + 1 + (x % 3 === 0);
  }
  $('#barcode').innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${x} 10" preserveAspectRatio="none">${bars}</svg>`;
})();

const receiptLine = (label, value) => `<div class="rl"><span>${label}</span><span>${value}</span></div>`;

// Redraws everything that depends on the data
function render() {
  applyTheme();
  renderToday();

  // Only the latest period follows the live leftover; earlier ones keep what they had
  S.periods.at(-1).extra = necessitiesLeftover();
  try {
    persist();
  } catch {}

  const period = S.periods[S.view];
  // Newest first; entries added later come first within a day
  const transactions = [...period.tx].reverse().sort((a, b) => b.date.localeCompare(a.date));

  renderReceipt(period, transactions);
  renderTransactionList(transactions);
  renderCategories();
}

function renderToday() {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
  const day = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  $('#today').innerHTML = weekday + '<br>' + day;
}

function renderReceipt(period, transactions) {
  const { bal } = totals(S.view);
  const dates = `${monthDay(period.start)} – ${monthDay(periodEnd(S.view))}`;

  $('#period').textContent = `Period ${dates}`;
  $('#meta').textContent = dates;
  $('#status').textContent = bal < 0 ? 'Over budget' : 'Left to spend';
  $('#big').textContent = formatMoney(bal);

  // The two most recent transactions, without the $ sign
  const recent = transactions
    .slice(0, 2)
    .map((t) => {
      const amount = formatMoney(t.amt).replace('$', '');
      return receiptLine(escapeHtml(t.name), (t.type === 'in' ? '+' : '') + amount);
    })
    .join('');
  $('#recent').innerHTML = recent || receiptLine('No transactions yet', '');
}

function renderTransactionList(transactions) {
  const isLatest = S.view === S.periods.length - 1;
  $('#which').textContent = isLatest ? 'This period' : 'Past period';

  let html = '';
  let currentDay;
  for (const t of transactions) {
    if (t.date !== currentDay) {
      currentDay = t.date;
      html += dayHeading(currentDay, periodNet({ tx: transactions.filter((x) => x.date === currentDay) }));
    }
    const direction = t.type === 'in' ? 'up' : 'down';
    const arrow = t.type === 'in' ? '↑' : '↓';
    html +=
      `<button class="row" data-tx="${t.id}"><span>${escapeHtml(t.name)}</span>` +
      `<b>${formatMoney(t.amt)}<span class="${direction}">${arrow}</span></b></button>`;
  }
  $('#list').innerHTML = html || '<div class="empty">Tap + to add a transaction.</div>';
}

// For example "Sat 5 Dec" with that day's net on the right
function dayHeading(day, net) {
  const weekday = date(day).toLocaleDateString('en-GB', { weekday: 'short' });
  const month = date(day).toLocaleDateString('en-US', { month: 'short' });
  return `<div class="day mono"><span>${weekday} ${date(day).getDate()} ${month}</span><span>${formatMoney(net)}</span></div>`;
}
