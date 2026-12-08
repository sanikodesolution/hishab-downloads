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
const editDueDialog = $('edit-due-dialog');
const editDueForm = $('edit-due-form');
const editEntryDialog = $('edit-entry-dialog');
const editEntryForm = $('edit-entry-form');
const deleteDialog = $('delete-dialog');
let activeDueId;
let activePaymentId;
let editingDueId;
let editingEntryId;
let pendingDelete;
const entryTypeLabels = { income: 'Income', expense: 'Expense', loan: 'Loan', due: 'Due', payment: 'Payment' };
let filters = { from: '', to: '', query: '', type: '' };

function searchText(text) {
  return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function seedEntries() {
  const now = new Date();
  const date = offset => localDate(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - offset)));
  return [
    { id: 'sample-retainer', description: 'Monthly retainer', amount: 2450000, type: 'income', date: date(0) },
    { id: 'sample-supplies', description: 'Studio supplies', amount: 328000, type: 'expense', date: date(1) },
    { id: 'sample-deposit', description: 'Website project deposit', amount: 500000, type: 'income', date: date(2) },
    { id: 'sample-delivery', description: 'Equipment delivery', amount: 200000, type: 'expense', date: date(3) }
  ];
}

function seedDues() {
  const now = new Date();
  const priorMonth = localDate(new Date(now.getFullYear(), now.getMonth(), 0));
  return [
    { id: 'maya-studio', person: 'Maya Studio', kind: 'due', direction: 'collect',
      amount: 1200000, payments: [{ id: 'legacy-0', amount: 300000, date: priorMonth }] },
    { id: 'arif-hasan', person: 'Arif Hasan', kind: 'loan', direction: 'collect',
      amount: 800000, payments: [] },
    { id: 'paper-trail', person: 'Paper Trail', kind: 'due', direction: 'pay',
      amount: 350000, payments: [] },
    { id: 'nabila-khan', person: 'Nabila Khan', kind: 'loan', direction: 'pay',
      amount: 600000, payments: [{ id: 'legacy-0', amount: 100000, date: priorMonth }] }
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
  return entry && (entry.id === undefined || validId(entry.id))
    && typeof entry.description === 'string' && entry.description.trim().length > 0
    && entry.description.length <= 80 && validAmount(entry.amount)
    && ['income', 'expense'].includes(entry.type) && validDate(entry.date);
}

function paid(due) {
  return due.payments.reduce((total, payment) => total + payment.amount, 0);
}

function remaining(due) {
  return due.amount - paid(due);
}

function reportRemaining(due) {
  return due.amount - due.reportPaid;
}

function validId(id) {
  return typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id);
}

function paymentId(payment, index) {
  return payment.id ?? 'legacy-' + index;
}

function cashEntryId(entry, index) {
  return entry.id ?? 'legacy-entry-' + index;
}

function validDue(due) {
  return due && validId(due.id)
    && typeof due.person === 'string' && due.person.trim().length > 0 && due.person.length <= 80
    && ['loan', 'due'].includes(due.kind) && ['collect', 'pay'].includes(due.direction)
    && (due.date === undefined || validDate(due.date))
    && validAmount(due.amount) && Array.isArray(due.payments)
    && due.payments.every((payment, index) => payment && validId(paymentId(payment, index))
      && validAmount(payment.amount) && validDate(payment.date))
    && new Set(due.payments.map(paymentId)).size === due.payments.length
    && remaining(due) >= 0;
}

let entries = seedEntries();
let dues = seedDues();
function normalizeEntries(records) {
  if (!Array.isArray(records) || !records.every(validEntry)
    || new Set(records.map(cashEntryId)).size !== records.length) return null;
  return records.map((entry, index) => ({
    id: cashEntryId(entry, index), description: entry.description, amount: entry.amount, type: entry.type, date: entry.date
  }));
}

function normalizeDues(records) {
  if (!Array.isArray(records) || !records.every(validDue)
    || new Set(records.map(due => due.id)).size !== records.length) return null;
  return records.map(due => ({
    id: due.id, person: due.person, kind: due.kind, direction: due.direction, amount: due.amount, date: due.date,
    payments: due.payments.map((payment, index) => ({
      id: paymentId(payment, index), amount: payment.amount, date: payment.date
    }))
  }));
}

function loadDemo(raw) {
  const data = JSON.parse(raw);
  entries = normalizeEntries(Array.isArray(data) ? data : data?.entries) ?? seedEntries();
  dues = normalizeDues(data?.dues) ?? seedDues();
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
  row.id = 'cash-' + entry.id;
  row.tabIndex = -1;
  const icon = make('span', 'entry-icon', income ? '↙' : '↗');
  icon.setAttribute('aria-hidden', 'true');
  const description = make('div', '', '');
  description.append(
    make('strong', 'entry-desc', entry.description),
    make('small', 'entry-detail', (income ? 'Income' : 'Expense') + ' · ' + dayFormat.format(new Date(entry.date + 'T12:00:00')))
  );
  const actions = make('div', 'record-actions', '');
  actions.append(
    action('Edit', 'edit-entry', 'entry for ' + entry.description, () => openEntryEditor(entry.id)),
    action('Delete', 'delete-entry', 'entry for ' + entry.description, () => openEntryDelete(entry.id))
  );
  row.append(icon, description, make('strong', 'entry-amount', formatAmount(income ? entry.amount : -entry.amount)), actions);
  return row;
}

function action(label, className, context, callback) {
  const button = make('button', className, label);
  button.type = 'button';
  button.setAttribute('aria-label', label + ' ' + context);
  button.addEventListener('click', callback);
  return button;
}

function makeDueRow(due) {
  const balance = reportRemaining(due);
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
    make('span', 'due-totals', 'Total ' + formatAmount(due.amount) + ' · Paid ' + formatAmount(due.reportPaid))
  );
  const amount = make('div', 'due-amount', formatAmount(balance));
  amount.append(make('small', '', balance ? 'Remaining' : 'Settled'));
  row.append(detail, amount);

  const actions = make('div', 'record-actions', '');
  if (due.canRecordPayment) {
    actions.append(action('Record payment', 'record-payment', 'for ' + due.person, () => openPayment(due.id)));
  }
  actions.append(
    action('Edit', 'edit-due', 'entry for ' + due.person, () => openDueEditor(due.id)),
    action('Delete', 'delete-due', 'entry for ' + due.person, () => openDelete(due.id))
  );
  row.append(actions);
  if (due.payments.length) {
    const history = make('details', 'payment-history', '');
    history.open = Boolean(filters.from || filters.to || filters.query || filters.type === 'payment');
    const items = make('ul', '', '');
    for (const payment of [...due.payments].reverse()) {
      const label = dayFormat.format(new Date(payment.date + 'T12:00:00')) + ' · ' + formatAmount(payment.amount);
      const context = 'payment for ' + due.person + ' (' + label + ')';
      const item = make('li', 'payment-item', '');
      item.dataset.paymentId = payment.id;
      const paymentActions = make('span', 'payment-item-actions', '');
      paymentActions.append(
        action('Edit', 'edit-payment', context, () => openPayment(due.id, payment.id)),
        action('Delete', 'delete-payment', context, () => openDelete(due.id, payment.id))
      );
      item.append(make('span', 'payment-label', label), paymentActions);
      items.append(item);
    }
    history.append(make('summary', '', 'Payment history'), items);
    row.append(history);
  } else {
    row.append(make('span', 'payment-history', filters.from || filters.to ? 'No payments in this range' : 'No payments yet'));
  }
  return row;
}

function ledgerView() {
  const { from, to, query, type } = filters;
  const hasDateRange = Boolean(from || to);
  const terms = searchText(query);
  const filtered = Boolean(hasDateRange || terms || type);
  const inRange = date => Boolean(date) && (!from || date >= from) && (!to || date <= to);
  const matches = name => !terms || searchText(name).includes(terms);
  const cash = entries.filter(entry => (!type || entry.type === type) && matches(entry.description) && inRange(entry.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  const obligations = [];
  for (const due of dues) {
    if ((type && type !== due.kind && type !== 'payment') || !matches(due.person)) continue;
    const payments = due.payments.filter(payment => inRange(payment.date));
    if (!payments.length && (type === 'payment' || (hasDateRange && !inRange(due.date)))) continue;
    const reportPaid = paid({ payments: due.payments.filter(payment => !to || payment.date <= to) });
    obligations.push({ ...due, payments, reportPaid, canRecordPayment: remaining(due) > 0 });
  }
  const date = localDate();
  const cashFrom = filtered ? from : date.slice(0, 7) + '-01';
  const cashTo = filtered ? to : date.slice(0, 7) + '-31';
  const range = from && to ? from + ' to ' + to : from ? 'From ' + from : to ? 'Through ' + to : 'All dates';
  return { date, from, to, query, type, filtered, hasDateRange, range, cash, obligations,
    ...summarize(cash, obligations, cashFrom, cashTo) };
}

function summarize(cashEntries, obligations, from, to) {
  const inPeriod = date => (!from || date >= from) && (!to || date <= to);
  const totals = { income: 0, expense: 0 };
  for (const entry of cashEntries) {
    if (inPeriod(entry.date)) totals[entry.type] += entry.amount;
  }
  const balances = { collect: 0, pay: 0 };
  let openCount = 0;
  for (const due of obligations) {
    const balance = reportRemaining(due);
    balances[due.direction] += balance;
    if (balance > 0) openCount++;
    for (const payment of due.payments) {
      if (inPeriod(payment.date)) totals[due.direction === 'collect' ? 'income' : 'expense'] += payment.amount;
    }
  }
  return { totals, balances, openCount };
}

function render() {
  const { filtered, hasDateRange, type, range, to, cash, obligations, totals, balances, openCount } = ledgerView();
  $('month').textContent = filtered ? range : monthFormat.format(new Date());
  $('net-title').textContent = filtered ? 'Net cash for matching records' : 'Net cash this month';
  $('recent-title').textContent = filtered ? 'Matching income & expenses' : 'Recent entries';
  const balanceNote = 'Balances include all payments' + (to ? ' through ' + to + '.' : ' recorded to date.');
  $('due-note').textContent = type === 'payment' ? 'Payments are shown under their loan or due. ' + balanceNote
    : hasDateRange ? 'Loans and dues appear if their entry date or a payment falls in the range. ' + balanceNote
      : filtered ? balanceNote : 'Payments update the remaining balance and this month’s cash totals.';
  $('income').textContent = formatAmount(totals.income);
  $('expense').textContent = formatAmount(totals.expense);
  $('net').textContent = formatAmount(totals.income - totals.expense);
  $('entry-count').textContent = cash.length === 1 ? '1 entry' : cash.length + ' entries';
  $('entries').replaceChildren(...(cash.length ? cash.map(makeRow) : [make('li', 'due-note',
    filtered ? 'No matching income or expense entries.' : 'No income or expense entries yet.')]));
  $('to-collect').textContent = formatAmount(balances.collect);
  $('to-pay').textContent = formatAmount(balances.pay);
  $('due-count').textContent = openCount + ' open';
  $('due-list').replaceChildren(...(obligations.length ? obligations.map(makeDueRow) : [make('li', 'due-note',
    filtered ? 'No matching loans, dues or payments.' : 'No loans or dues yet.')]));
}

function applyFilters() {
  const from = $('filter-from').value;
  const to = $('filter-to').value;
  const query = $('filter-search').value.trim().replace(/\s+/g, ' ');
  const type = $('filter-type').value;
  $('filter-status').hidden = false;
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
    status('Enter valid dates with From on or before To. The previous filter still applies.', true, 'filter-status');
    return;
  }
  filters = { from, to, query, type };
  for (const id of ['due-status', 'entry-status', 'export-status']) $(id).hidden = true;
  status('');
  render();
  status(from || to || query || type ? 'Filters applied to the ledger and downloads.' : 'Filters cleared.', false, 'filter-status');
}

$('ledger-filter').addEventListener('submit', event => {
  event.preventDefault();
  applyFilters();
});

$('clear-filter').addEventListener('click', () => {
  $('ledger-filter').reset();
  applyFilters();
});

function status(text, error = false, id = 'form-status') {
  $(id).textContent = text;
  $(id).dataset.error = String(error);
}

function persist(ledger = { entries, dues }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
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
  const entryId = crypto.randomUUID();
  if (isObligation(type)) {
    const direction = fields.get('direction');
    if (!['collect', 'pay'].includes(direction)) {
      status('Choose To collect or To pay.', true);
      return;
    }
    due = { id: entryId, person: description, kind: type, direction, date, amount, payments: [] };
    if (!validDue(due)) return;
    dues.unshift(due);
  } else {
    const entry = { id: entryId, description, amount, type, date };
    if (!validEntry(entry)) return;
    entries.unshift(entry);
  }
  const saved = persist();
  render();
  resetEditor();
  const entryName = due ? (due.kind === 'loan' ? 'Loan' : 'Due') : 'Entry';
  const visible = $(due ? 'due-' + due.id : 'cash-' + entryId);
  status(entryName + (saved ? ' added.' : ' added for this session. Browser storage is unavailable.')
    + (visible ? '' : ' It is hidden by the active filters.'));
  if (due && visible) {
    const link = make('a', '', 'View ' + entryName.toLowerCase());
    link.href = '#due-' + due.id;
    $('form-status').append(' ', link);
  }
});

function reportDueChange(id, message, showHistory = false) {
  const saved = persist();
  render();
  $('due-status').hidden = false;
  status(message + (saved ? '' : ' Saved for this session.'), false, 'due-status');
  const row = $('due-' + id);
  if (showHistory && row) {
    const history = row.querySelector('details.payment-history');
    if (history) history.open = true;
  }
  (row || $('dues-title')).focus();
}

function openPayment(id, paymentId) {
  const due = dues.find(item => item.id === id);
  if (!due) return;
  const payment = due.payments.find(item => item.id === paymentId);
  if (paymentId ? !payment : remaining(due) <= 0) return;
  activeDueId = due.id;
  activePaymentId = paymentId;
  paymentForm.reset();
  status('', false, 'payment-status');
  $('payment-title').textContent = payment ? 'Edit payment' : 'Record payment';
  $('payment-summary').textContent = payment
    ? due.person + ' · Up to ' + formatAmount(remaining(due) + payment.amount)
    : (due.direction === 'collect' ? 'Collect from ' : 'Pay to ')
      + due.person + ' · ' + formatAmount(remaining(due)) + ' remaining';
  $('payment-amount').value = payment ? (payment.amount / 100).toFixed(2) : '';
  $('payment-date').max = localDate();
  $('payment-date').value = payment?.date || localDate();
  paymentDialog.showModal();
  $('payment-amount').focus();
}

paymentForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(paymentForm);
  const due = dues.find(item => item.id === activeDueId);
  const payment = due?.payments.find(item => item.id === activePaymentId);
  const amount = parseAmount(fields.get('amount'));
  const date = fields.get('date');
  if (!due || (activePaymentId && !payment)) {
    status('This entry or payment is no longer available.', true, 'payment-status');
    return;
  }
  const available = remaining(due) + (payment?.amount || 0);
  if (available <= 0) {
    status('This balance is already settled.', true, 'payment-status');
    return;
  }
  if (!validAmount(amount) || amount > available) {
    status('Enter an amount between ৳0.01 and ' + formatAmount(available) + '.', true, 'payment-status');
    return;
  }
  if (!validDate(date) || date > localDate()) {
    status('Choose today or an earlier payment date.', true, 'payment-status');
    return;
  }
  if (payment) {
    payment.amount = amount;
    payment.date = date;
  } else {
    due.payments.push({ id: crypto.randomUUID(), amount, date });
  }
  paymentDialog.close();
  reportDueChange(due.id, due.person + ' · '
    + (remaining(due) ? formatAmount(remaining(due)) + ' remaining.' : 'Settled.'), Boolean(payment));
});

$('cancel-payment').addEventListener('click', () => paymentDialog.close());

function openDueEditor(id) {
  const due = dues.find(item => item.id === id);
  if (!due) return;
  editingDueId = id;
  $('edit-person').value = due.person;
  $('edit-kind').value = due.kind;
  $('edit-direction').value = due.direction;
  $('edit-amount').value = (due.amount / 100).toFixed(2);
  $('edit-date').max = localDate();
  $('edit-date').value = due.date || '';
  $('edit-due-paid').textContent = paid(due)
    ? 'Already paid ' + formatAmount(paid(due)) + '. Changing direction also moves the recorded payments between income and expenses.'
    : '';
  status('', false, 'edit-due-status');
  editDueDialog.showModal();
  $('edit-person').focus();
}

editDueForm.addEventListener('submit', event => {
  event.preventDefault();
  const due = dues.find(item => item.id === editingDueId);
  if (!due) {
    status('This entry is no longer available.', true, 'edit-due-status');
    return;
  }
  const fields = new FormData(editDueForm);
  const person = fields.get('person').trim();
  const amount = parseAmount(fields.get('amount'));
  const date = fields.get('date') || undefined;
  if (!person || !validAmount(amount) || (date && (!validDate(date) || date > localDate()))) {
    status('Enter a name, a positive amount, and a valid date if provided.', true, 'edit-due-status');
    return;
  }
  if (amount < paid(due)) {
    status('Total must be at least ' + formatAmount(paid(due)) + ' to cover the recorded payments.', true, 'edit-due-status');
    return;
  }
  Object.assign(due, { person, amount, date, kind: fields.get('kind'), direction: fields.get('direction') });
  editDueDialog.close();
  reportDueChange(due.id, 'Entry updated. ' + formatAmount(remaining(due)) + ' remaining.');
});

$('cancel-edit-due').addEventListener('click', () => editDueDialog.close());

function reportEntryChange(id, message) {
  const saved = persist();
  render();
  $('entry-status').hidden = false;
  status(message + (saved ? '' : ' Saved for this session.'), false, 'entry-status');
  ($('cash-' + id) || $('recent-title')).focus();
}

function openEntryEditor(id) {
  const entry = entries.find(item => item.id === id);
  if (!entry) return;
  editingEntryId = id;
  $('edit-description').value = entry.description;
  $('edit-entry-type').value = entry.type;
  $('edit-entry-amount').value = (entry.amount / 100).toFixed(2);
  $('edit-entry-date').max = localDate();
  $('edit-entry-date').value = entry.date;
  status('', false, 'edit-entry-status');
  editEntryDialog.showModal();
  $('edit-description').focus();
}

editEntryForm.addEventListener('submit', event => {
  event.preventDefault();
  const entry = entries.find(item => item.id === editingEntryId);
  if (!entry) {
    status('This entry is no longer available.', true, 'edit-entry-status');
    return;
  }
  const fields = new FormData(editEntryForm);
  const changes = {
    description: fields.get('description').trim(),
    type: fields.get('type'),
    amount: parseAmount(fields.get('amount')),
    date: fields.get('date')
  };
  if (!validEntry(changes) || changes.date > localDate()) {
    status('Enter a description, a positive amount and today’s date or an earlier date.', true, 'edit-entry-status');
    return;
  }
  Object.assign(entry, changes);
  editEntryDialog.close();
  reportEntryChange(entry.id, 'Entry updated.');
});

$('cancel-edit-entry').addEventListener('click', () => editEntryDialog.close());

function confirmDelete(target, title, description) {
  pendingDelete = target;
  $('delete-title').textContent = title;
  $('delete-description').textContent = description;
  deleteDialog.showModal();
}

function openEntryDelete(entryId) {
  const entry = entries.find(item => item.id === entryId);
  if (!entry) return;
  confirmDelete({ entryId }, 'Delete entry?', 'Remove “' + entry.description + '” from the ledger?');
}

function openDelete(dueId, paymentId) {
  const due = dues.find(item => item.id === dueId);
  if (!due) return;
  const payment = due.payments.find(item => item.id === paymentId);
  if (paymentId && !payment) return;
  const description = payment
    ? 'Remove the ' + formatAmount(payment.amount) + ' payment for ' + due.person + '? The balance will be recalculated.'
    : 'Remove the entry for ' + due.person + (due.payments.length ? ' and all its recorded payments?' : '?');
  confirmDelete({ dueId, paymentId }, payment ? 'Delete payment?' : 'Delete entry?', description);
}

deleteDialog.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  const target = pendingDelete;
  pendingDelete = undefined;
  deleteDialog.close();
  if (event.submitter?.value !== 'delete' || !target) return;
  if (target.entryId) {
    if (!entries.some(entry => entry.id === target.entryId)) return;
    entries = entries.filter(entry => entry.id !== target.entryId);
    reportEntryChange(target.entryId, 'Entry deleted.');
    return;
  }
  const due = dues.find(item => item.id === target.dueId);
  if (!due) return;
  if (target.paymentId) {
    if (!due.payments.some(payment => payment.id === target.paymentId)) return;
    due.payments = due.payments.filter(payment => payment.id !== target.paymentId);
    reportDueChange(due.id, 'Payment deleted. ' + formatAmount(remaining(due)) + ' remaining.', true);
  } else {
    dues = dues.filter(item => item.id !== due.id);
    reportDueChange(due.id, 'Entry deleted.');
  }
});

$('reset-open').addEventListener('click', () => {
  resetDialog.returnValue = '';
  resetDialog.showModal();
});
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue !== 'reset') return;
  entries = seedEntries();
  dues = seedDues();
  $('due-status').hidden = true;
  $('entry-status').hidden = true;
  status('', false, 'due-status');
  status('', false, 'entry-status');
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
