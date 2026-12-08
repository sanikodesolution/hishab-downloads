'use strict';

const STORAGE_KEY = 'hishab-browser-demo-v1';
const money = new Intl.NumberFormat('en-BD', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const monthFormat = new Intl.DateTimeFormat('en-BD', { month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('en-BD', { day: 'numeric', month: 'short' });
const $ = id => document.getElementById(id);
const form = $('entry-form');
const dateInput = $('date');
const resetDialog = $('reset-dialog');
const paymentDialog = $('payment-dialog');
const paymentForm = $('payment-form');
let activeDueId;

function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function seedEntries() {
  const now = new Date();
  const date = offset => localDate(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - offset)));
  return [
    { description: 'Monthly retainer', amount: 2450000, type: 'income', date: date(0) },
    { description: 'Studio supplies', amount: 328000, type: 'expense', date: date(1) },
    { description: 'Website project deposit', amount: 500000, type: 'income', date: date(2) },
    { description: 'Equipment delivery', amount: 200000, type: 'expense', date: date(3) }
  ];
}

function seedDues() {
  const now = new Date();
  const priorMonth = localDate(new Date(now.getFullYear(), now.getMonth(), 0));
  return [
    { id: 'maya-studio', person: 'Maya Studio', kind: 'due', direction: 'collect',
      amount: 1200000, payments: [{ amount: 300000, date: priorMonth }] },
    { id: 'arif-hasan', person: 'Arif Hasan', kind: 'loan', direction: 'collect',
      amount: 800000, payments: [] },
    { id: 'paper-trail', person: 'Paper Trail', kind: 'due', direction: 'pay',
      amount: 350000, payments: [] },
    { id: 'nabila-khan', person: 'Nabila Khan', kind: 'loan', direction: 'pay',
      amount: 600000, payments: [{ amount: 100000, date: priorMonth }] }
  ];
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return localDate(new Date(value + 'T12:00:00')) === value;
}

function validAmount(amount) {
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 9999999999;
}

function validEntry(entry) {
  return entry && typeof entry.description === 'string' && entry.description.trim().length > 0
    && entry.description.length <= 80 && validAmount(entry.amount)
    && ['income', 'expense'].includes(entry.type) && validDate(entry.date);
}

function paid(due) {
  return due.payments.reduce((total, payment) => total + payment.amount, 0);
}

function remaining(due) {
  return due.amount - paid(due);
}

function validDue(due) {
  return due && typeof due.id === 'string' && /^[a-z0-9-]{1,64}$/.test(due.id)
    && typeof due.person === 'string' && due.person.trim().length > 0 && due.person.length <= 80
    && ['loan', 'due'].includes(due.kind) && ['collect', 'pay'].includes(due.direction)
    && (due.date === undefined || validDate(due.date))
    && validAmount(due.amount) && Array.isArray(due.payments)
    && due.payments.every(payment => payment && validAmount(payment.amount) && validDate(payment.date))
    && remaining(due) >= 0;
}

let entries = seedEntries();
let dues = seedDues();
function loadDemo(raw) {
  const data = JSON.parse(raw);
  const oldEntries = Array.isArray(data) ? data : data?.entries;
  entries = Array.isArray(oldEntries) && oldEntries.every(validEntry) ? oldEntries : seedEntries();
  const oldDues = data?.dues;
  dues = Array.isArray(oldDues) && oldDues.length > 0 && oldDues.every(validDue)
    && new Set(oldDues.map(due => due.id)).size === oldDues.length ? oldDues : seedDues();
}

try {
  loadDemo(localStorage.getItem(STORAGE_KEY));
} catch {
  // Keep the initial sample data when the browser cannot read storage.
}

function parseAmount(input) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(input.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : 0;
}

function formatAmount(amount) {
  return (amount < 0 ? '−' : '') + '৳' + money.format(Math.abs(amount) / 100);
}

function make(tag, className, content) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function makeRow(entry) {
  const row = make('li', 'entry', '');
  const income = entry.type === 'income';
  row.dataset.type = entry.type;
  const icon = make('span', 'entry-icon', income ? '↙' : '↗');
  icon.setAttribute('aria-hidden', 'true');
  const description = make('div', '', '');
  description.append(
    make('strong', 'entry-desc', entry.description),
    make('small', 'entry-detail', (income ? 'Income' : 'Expense') + ' · ' + dayFormat.format(new Date(entry.date + 'T12:00:00')))
  );
  row.append(icon, description, make('strong', 'entry-amount', formatAmount(income ? entry.amount : -entry.amount)));
  return row;
}

function makeDueRow(due) {
  const balance = remaining(due);
  const row = make('li', 'due-row', '');
  row.id = 'due-' + due.id;
  row.tabIndex = -1;
  const type = due.kind === 'loan' ? (due.direction === 'collect' ? 'Loan lent' : 'Loan borrowed') : 'Due';
  const direction = due.direction === 'collect' ? 'To collect' : 'To pay';
  const dateLabel = due.date ? ' · ' + dayFormat.format(new Date(due.date + 'T12:00:00')) : '';
  const detail = make('div', '', '');
  detail.append(
    make('strong', 'due-person', due.person),
    make('span', 'due-totals', type + ' · ' + direction + dateLabel),
    make('span', 'due-totals', 'Total ' + formatAmount(due.amount) + ' · Paid ' + formatAmount(paid(due)))
  );
  const amount = make('div', 'due-amount', formatAmount(balance));
  amount.append(make('small', '', balance ? 'Remaining' : 'Settled'));
  row.append(detail, amount);

  if (due.payments.length) {
    const history = make('details', 'payment-history', '');
    const items = make('ul', '', '');
    for (const payment of [...due.payments].reverse()) {
      items.append(make('li', '', dayFormat.format(new Date(payment.date + 'T12:00:00')) + ' · ' + formatAmount(payment.amount)));
    }
    history.append(make('summary', '', 'Payment history'), items);
    row.append(history);
  } else {
    row.append(make('span', 'payment-history', 'No payments yet'));
  }
  if (balance) {
    const button = make('button', 'record-payment', 'Record payment');
    button.type = 'button';
    button.setAttribute('aria-label', 'Record payment for ' + due.person);
    button.addEventListener('click', () => openPayment(due.id));
    row.append(button);
  }
  return row;
}

function render() {
  const today = localDate();
  const month = today.slice(0, 7);
  const totals = { income: 0, expense: 0 };
  for (const entry of entries) {
    if (entry.date.startsWith(month)) totals[entry.type] += entry.amount;
  }
  const balances = { collect: 0, pay: 0 };
  let openCount = 0;
  for (const due of dues) {
    const balance = remaining(due);
    balances[due.direction] += balance;
    if (balance > 0) openCount++;
    for (const payment of due.payments) {
      if (payment.date.startsWith(month)) totals[due.direction === 'collect' ? 'income' : 'expense'] += payment.amount;
    }
  }
  $('month').textContent = monthFormat.format(new Date());
  $('income').textContent = formatAmount(totals.income);
  $('expense').textContent = formatAmount(totals.expense);
  $('net').textContent = formatAmount(totals.income - totals.expense);
  $('entry-count').textContent = entries.length === 1 ? '1 entry' : entries.length + ' entries';
  $('entries').replaceChildren(...[...entries].sort((a, b) => b.date.localeCompare(a.date)).map(makeRow));
  $('to-collect').textContent = formatAmount(balances.collect);
  $('to-pay').textContent = formatAmount(balances.pay);
  $('due-count').textContent = openCount + ' open';
  $('due-list').replaceChildren(...dues.map(makeDueRow));
}

function status(text, error = false, id = 'form-status') {
  $(id).textContent = text;
  $(id).dataset.error = String(error);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries, dues }));
    return true;
  } catch {
    return false;
  }
}

function setDate() {
  dateInput.max = localDate();
  dateInput.value = dateInput.max;
}

function isObligation(type) {
  return type === 'loan' || type === 'due';
}

function refreshEditor() {
  const showDirection = isObligation(form.elements.type.value);
  $('entry-direction').hidden = !showDirection;
  $('entry-direction').disabled = !showDirection;
  $('description-label').textContent = showDirection ? 'Person or business' : 'Description';
  $('description').placeholder = showDirection ? 'e.g. Maya Studio' : 'e.g. Studio supplies';
}

function resetEditor() {
  form.reset();
  setDate();
  refreshEditor();
}

form.addEventListener('change', refreshEditor);

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(form);
  const type = fields.get('type');
  const description = fields.get('description').trim();
  if (!description) {
    status(isObligation(type) ? 'Enter a person or business.' : 'Enter a description.', true);
    $('description').focus();
    return;
  }
  const amount = parseAmount(fields.get('amount'));
  if (!amount) {
    status('Enter a positive amount with up to two decimal places.', true);
    $('amount').focus();
    return;
  }
  const date = fields.get('date');
  if (!validDate(date) || date > localDate()) {
    status('Choose today or an earlier date.', true);
    return;
  }
  let due;
  if (isObligation(type)) {
    const direction = fields.get('direction');
    if (!['collect', 'pay'].includes(direction)) {
      status('Choose To collect or To pay.', true);
      return;
    }
    due = { id: crypto.randomUUID(), person: description, kind: type, direction, date, amount, payments: [] };
    if (!validDue(due)) return;
    dues.unshift(due);
  } else {
    const entry = { description, amount, type, date };
    if (!validEntry(entry)) return;
    entries.unshift(entry);
  }
  const saved = persist();
  render();
  resetEditor();
  const entryName = due ? (due.kind === 'loan' ? 'Loan' : 'Due') : 'Entry';
  status(entryName + (saved ? ' added.' : ' added for this session. Browser storage is unavailable.'));
  if (due) {
    const link = make('a', '', 'View ' + entryName.toLowerCase());
    link.href = '#due-' + due.id;
    $('form-status').append(' ', link);
  }
});

function openPayment(id) {
  const due = dues.find(item => item.id === id);
  if (!due || remaining(due) <= 0) return;
  activeDueId = due.id;
  paymentForm.reset();
  status('', false, 'payment-status');
  $('payment-summary').textContent = (due.direction === 'collect' ? 'Collect from ' : 'Pay to ')
    + due.person + ' · ' + formatAmount(remaining(due)) + ' remaining';
  paymentDialog.showModal();
  $('payment-amount').focus();
}

paymentForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(paymentForm);
  const due = dues.find(item => item.id === activeDueId);
  const amount = parseAmount(fields.get('amount'));
  if (!due || remaining(due) <= 0) {
    status('This balance is already settled.', true, 'payment-status');
    return;
  }
  if (!validAmount(amount) || amount > remaining(due)) {
    status('Enter an amount between ৳0.01 and ' + formatAmount(remaining(due)) + '.', true, 'payment-status');
    return;
  }
  due.payments.push({ amount, date: localDate() });
  const saved = persist();
  paymentDialog.close();
  render();
  $('due-status').hidden = false;
  status(due.person + ' · ' + (remaining(due) ? formatAmount(remaining(due)) + ' remaining.' : 'Settled.')
    + (saved ? '' : ' Saved for this session.'), false, 'due-status');
  (document.querySelector('#due-' + due.id + ' .record-payment') || $('due-' + due.id)).focus();
});

$('cancel-payment').addEventListener('click', () => paymentDialog.close());

$('reset-open').addEventListener('click', () => {
  resetDialog.returnValue = '';
  resetDialog.showModal();
});
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue !== 'reset') return;
  entries = seedEntries();
  dues = seedDues();
  $('due-status').hidden = true;
  status('', false, 'due-status');
  const saved = persist();
  render();
  resetEditor();
  status(saved ? 'Sample data restored.' : 'Sample data restored for this session.');
});

window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || event.key !== STORAGE_KEY) return;
  try {
    loadDemo(event.newValue);
    render();
  } catch {
    // Ignore malformed data from another tab.
  }
});

resetEditor();
render();
