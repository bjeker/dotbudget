// Starts the app: connects the buttons, draws the screen and registers the service worker.

$('#add').onclick = () => editTransaction();
$('#settings').onclick = openSettings;
$('#period').onclick = openPeriods;

function showTab(button) {
  const tab = button.dataset.tab;
  $('#home').hidden = tab !== 'home';
  $('#cats').hidden = tab !== 'cats';
  document.querySelectorAll('nav [data-tab]').forEach((b) => b.classList.toggle('active', b === button));
  scrollTo(0, 0);
}

// Lists are redrawn often, so one listener handles their buttons by data- attribute
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;

  if (data.tx) editTransaction(data.tx);

  if (data.exp) editExpense(data.exp);
  if ('newexp' in data) editExpense();
  if (data.bw) editExpense(data.bw, true);
  if ('newbw' in data) editExpense(null, true);

  if (data.inv) editInvestment(data.inv);
  if (data.newinv) editInvestment(null, data.newinv);

  if (data.budget) editBudget(data.budget);
  if ('pay' in data) editPay();
  if ('tags' in data) manageTags();

  if (data.tab) showTab(button);
});

render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
