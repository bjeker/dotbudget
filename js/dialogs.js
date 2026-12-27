// The two dialogs (bottom sheet and popup) and the form fields used inside them.

const sheetDialog = $('#dlg');
const popupDialog = $('#pop');

// A warning with an OK button, or a confirmation when `actionLabel` is given
function popup(title, message, actionLabel, onAction) {
  popupDialog.innerHTML = `
    <form method="dialog">
      <h2>${title}</h2>
      <p>${escapeHtml(message)}</p>
      <div class="actions">
        <button class="btn alt">${actionLabel ? 'Cancel' : 'OK'}</button>
        ${actionLabel ? `<button type="button" class="btn warn" data-ok>${actionLabel}</button>` : ''}
      </div>
    </form>`;
  if (actionLabel) {
    popupDialog.querySelector('[data-ok]').onclick = () => {
      popupDialog.close();
      onAction();
    };
  }
  if (!popupDialog.open) popupDialog.showModal();
}

// A bottom sheet holding a form.
// onSave receives the form values; returning false keeps the sheet open.
function sheet(title, body, onSave, onDelete) {
  sheetDialog.innerHTML = `
    <form>
      <h2>${title}</h2>
      ${body}
      <div class="actions">
        <button type="button" class="btn alt" data-close>Cancel</button>
        ${onDelete ? '<button type="button" class="btn danger" data-del>Delete</button>' : ''}
        ${onSave ? '<button class="btn" data-save>Save</button>' : ''}
      </div>
    </form>`;

  const form = sheetDialog.querySelector('form');
  form.onsubmit = (event) => {
    event.preventDefault();
    if (onSave && onSave(Object.fromEntries(new FormData(form))) !== false) {
      sheetDialog.close();
      save();
    }
  };
  form.querySelector('[data-close]').onclick = () => sheetDialog.close();
  if (onDelete) {
    form.querySelector('[data-del]').onclick = () =>
      popup('Delete this?', 'This can’t be undone.', 'Delete', () => {
        onDelete();
        sheetDialog.close();
        save();
      });
  }

  if (!sheetDialog.open) sheetDialog.showModal();
  sheetDialog.scrollTop = 0;
}

// ---- Form fields ----

const field = (label, name, value = '', attributes = '') =>
  `<label>${label}<input name="${name}" value="${escapeHtml(value)}" required ${attributes}></label>`;

const moneyField = (label, name, cents, min = '0.01') =>
  field(
    label,
    name,
    cents == null ? '' : (cents / 100).toFixed(2),
    `type="number" step="0.01" min="${min}" inputmode="decimal"`,
  );

// ---- Closing by tapping outside ----

// Both the press and the release must be outside, so dragging to select text doesn't close it
for (const dialog of [sheetDialog, popupDialog]) {
  let pressedOutside = false;
  const isOutside = (event) => {
    const box = dialog.getBoundingClientRect();
    const { target, clientX: x, clientY: y } = event;
    return target === dialog && (x < box.left || x > box.right || y < box.top || y > box.bottom);
  };
  dialog.addEventListener('pointerdown', (event) => (pressedOutside = isOutside(event)));
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && isOutside(event)) dialog.close();
    pressedOutside = false;
  });
}

// ---- Keeping fields visible above the on-screen keyboard ----

const viewport = window.visualViewport;

function revealFocusedField() {
  const active = document.activeElement;
  if (active && active.closest('dialog') && active.matches('input,select')) {
    active.scrollIntoView({ block: 'center' });
  }
}

function fitToKeyboard() {
  const style = document.documentElement.style;
  const keyboardHeight = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
  style.setProperty('--kb', keyboardHeight + 'px');
  style.setProperty('--vh', viewport.height + 'px');
  revealFocusedField();
}

if (viewport) {
  viewport.addEventListener('resize', fitToKeyboard);
  viewport.addEventListener('scroll', fitToKeyboard);
  fitToKeyboard();
}
// The delay gives the keyboard time to open
document.addEventListener('focusin', () => setTimeout(revealFocusedField, 300));
