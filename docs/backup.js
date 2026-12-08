'use strict';

const backupFormat = 'hishab-browser-backup';
const backupVersion = 1;
const backupFile = $('backup-file');
const chooseBackup = $('choose-backup');
const restoreDialog = $('restore-dialog');
let pendingRestore;

function backupFeedback(message, error = false) {
  $('backup-status').hidden = false;
  status(message, error, 'backup-status');
}

$('download-backup').addEventListener('click', () => {
  const backup = { format: backupFormat, version: backupVersion, entries, dues };
  const json = new Blob([JSON.stringify(backup, null, 2) + '\n'], { type: 'application/json' });
  downloadExport(json, 'Hishab-backup-' + localDate() + '.json');
  backupFeedback('JSON backup downloaded.');
});

chooseBackup.addEventListener('click', () => backupFile.click());

backupFile.addEventListener('change', async () => {
  const file = backupFile.files[0];
  backupFile.value = '';
  if (!file) return;
  chooseBackup.disabled = true;
  $('backup-status').hidden = true;
  try {
    const backup = JSON.parse(await file.text());
    if (backup?.format !== backupFormat) {
      backupFeedback('Choose a JSON backup downloaded from the Hishab browser preview.', true);
      return;
    }
    if (backup.version !== backupVersion) {
      backupFeedback('This backup version is unsupported.', true);
      return;
    }
    const restoredEntries = normalizeEntries(backup.entries);
    const restoredDues = normalizeDues(backup.dues);
    if (!restoredEntries || !restoredDues) {
      backupFeedback('This backup contains invalid or incomplete ledger records. The current ledger was kept.', true);
      return;
    }

    pendingRestore = { entries: restoredEntries, dues: restoredDues };
    const payments = restoredDues.reduce((count, due) => count + due.payments.length, 0);
    $('restore-counts').textContent = 'This backup contains ' + restoredEntries.length + ' income/expense, '
      + restoredDues.length + ' loan/due, and ' + payments + ' payment records.';
    restoreDialog.returnValue = '';
    chooseBackup.disabled = false;
    restoreDialog.showModal();
  } catch {
    backupFeedback('Could not read this JSON backup. The current ledger was kept.', true);
  } finally {
    chooseBackup.disabled = false;
  }
});

restoreDialog.addEventListener('close', () => {
  const ledger = pendingRestore;
  pendingRestore = undefined;
  if (restoreDialog.returnValue !== 'restore' || !ledger) return;
  if (!persist(ledger)) {
    backupFeedback('Could not save the backup in this browser. The current ledger was kept.', true);
    return;
  }

  ({ entries, dues } = ledger);
  $('ledger-filter').reset();
  applyFilters();
  $('filter-status').hidden = true;
  backupFeedback('Ledger restored from JSON backup.');
});
