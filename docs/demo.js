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

function validEntry(entry) {
  return entry && typeof entry.description === 'string' && entry.description.trim().length > 0
    && entry.description.length <= 80 && Number.isSafeInteger(entry.amount)
    && entry.amount > 0 && entry.amount <= 9999999999
    && ['income', 'expense'].includes(entry.type) && /^\d{4}-\d{2}-\d{2}$/.test(entry.date);
}

let entries;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  entries = Array.isArray(saved) && saved.every(validEntry) ? saved : seedEntries();
} catch {
  entries = seedEntries();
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

function render() {
  const today = localDate();
  const month = today.slice(0, 7);
  const totals = { income: 0, expense: 0 };
  for (const entry of entries) {
    if (entry.date.startsWith(month)) totals[entry.type] += entry.amount;
  }
  $('month').textContent = monthFormat.format(new Date());
  $('income').textContent = formatAmount(totals.income);
  $('expense').textContent = formatAmount(totals.expense);
  $('net').textContent = formatAmount(totals.income - totals.expense);
  $('entry-count').textContent = entries.length === 1 ? '1 entry' : entries.length + ' entries';
  $('entries').replaceChildren(...[...entries].sort((a, b) => b.date.localeCompare(a.date)).map(makeRow));
}

function status(text, error = false) {
  $('form-status').textContent = text;
  $('form-status').dataset.error = String(error);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

function setDate() {
  dateInput.max = localDate();
  dateInput.value = dateInput.max;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(form);
  const description = fields.get('description').trim();
  const amountInput = fields.get('amount').trim();
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(amountInput);
  if (!description) {
    status('Enter a description.', true);
    $('description').focus();
    return;
  }
  const amount = match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : 0;
  if (!amount) {
    status('Enter a positive amount with up to two decimal places.', true);
    $('amount').focus();
    return;
  }
  const entry = { description, amount, type: fields.get('type'), date: fields.get('date') };
  if (!validEntry(entry) || entry.date > localDate()) {
    status('Choose today or an earlier date.', true);
    return;
  }
  entries.unshift(entry);
  const saved = persist();
  render();
  form.reset();
  setDate();
  status(saved ? 'Entry added.' : 'Entry added for this session. Browser storage is unavailable.');
});

$('reset-open').addEventListener('click', () => {
  resetDialog.returnValue = '';
  resetDialog.showModal();
});
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue !== 'reset') return;
  entries = seedEntries();
  const saved = persist();
  render();
  form.reset();
  setDate();
  status(saved ? 'Sample data restored.' : 'Sample data restored for this session.');
});

setDate();
render();
