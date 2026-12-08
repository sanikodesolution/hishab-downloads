'use strict';

const exportStatus = $('export-status');
let pdfLibrary;

function exportSnapshot() {
  const view = ledgerView();
  const period = view.hasDateRange ? (view.from || 'start') + '_to_' + (view.to || 'latest') : view.date;
  const suffix = (view.type ? '-' + view.type : '') + (view.query ? '-search' : '');
  return {
    ...view,
    filename: 'Hishab-ledger-' + period + suffix,
    cash: view.cash.map(entry => ({ ...entry })),
    obligations: view.obligations.map((due, index) => ({
      ...due, ref: String(index + 1), payments: due.payments.map(payment => ({ ...payment }))
    }))
  };
}

function directionName(direction) {
  return direction === 'collect' ? 'To collect' : 'To pay';
}

function cashType(type) {
  return type === 'income' ? 'Income' : 'Expense';
}

function decimal(amount) {
  return (amount / 100).toFixed(2);
}

function csvCell(value) {
  const text = String(value);
  const safe = /^[\t\r\n]|^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function ledgerCsv(snapshot) {
  const rows = [['Record', 'ID', 'Parent ID', 'Date', 'Description or party', 'Direction', 'Amount (BDT)', 'Paid (BDT)', 'Remaining (BDT)']];
  for (const entry of snapshot.cash) {
    rows.push([cashType(entry.type), entry.id, '', entry.date, entry.description, '', decimal(entry.amount), '', '']);
  }
  for (const due of snapshot.obligations) {
    const type = due.kind === 'loan' ? 'Loan' : 'Due';
    const direction = directionName(due.direction);
    if (snapshot.type !== 'payment') {
      rows.push([type, due.id, '', due.date ?? '', due.person, direction,
        decimal(due.amount), decimal(due.reportPaid), decimal(reportRemaining(due))]);
    }
    for (const payment of due.payments) {
      rows.push(['Payment', due.id + '/' + payment.id, due.id, payment.date, due.person,
        direction, decimal(payment.amount), '', '']);
    }
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function downloadExport(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function exportFeedback(message, error = false) {
  exportStatus.hidden = false;
  status(message, error, 'export-status');
}

$('download-csv').addEventListener('click', () => {
  const snapshot = exportSnapshot();
  downloadExport(new Blob([ledgerCsv(snapshot)], { type: 'text/csv;charset=utf-8' }),
    snapshot.filename + '.csv');
  exportFeedback('CSV downloaded.');
});

function loadPdfLibrary() {
  if (!pdfLibrary) {
    pdfLibrary = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('vendor/jspdf.umd.min.js', document.baseURI);
      script.onload = () => window.jspdf?.jsPDF ? resolve(window.jspdf.jsPDF) : reject(Error('PDF library unavailable'));
      script.onerror = () => {
        script.remove();
        reject(Error('Could not load PDF library'));
      };
      document.head.append(script);
    }).catch(error => {
      pdfLibrary = undefined;
      throw error;
    });
  }
  return pdfLibrary;
}

function pdfSections(snapshot) {
  const sections = [
    {
      title: 'Income and expenses',
      columns: [['Date', 75], ['Type', 76], ['Description', 272], ['Amount', 100]],
      rows: snapshot.cash.map(entry => [entry.date, cashType(entry.type), entry.description, formatAmount(entry.amount)])
    },
    {
      title: 'Loans and dues',
      columns: [['Ref', 26], ['Date', 63], ['Party', 105], ['Type / direction', 93],
        ['Total', 77], ['Paid', 75], ['Remaining', 84]],
      rows: snapshot.obligations.map(due => [
        due.ref, due.date ?? '', due.person, (due.kind === 'loan' ? 'Loan' : 'Due') + ' / ' + directionName(due.direction),
        formatAmount(due.amount), formatAmount(due.reportPaid), formatAmount(reportRemaining(due))
      ])
    },
    {
      title: 'Payments',
      columns: snapshot.type === 'payment'
        ? [['Date', 78], ['Party', 244], ['Direction', 101], ['Amount', 100]]
        : [['Ref', 34], ['Date', 78], ['Party', 210], ['Direction', 101], ['Amount', 100]],
      rows: snapshot.obligations.flatMap(due => due.payments.map(payment => [
        ...(snapshot.type === 'payment' ? [] : [due.ref]), payment.date, due.person,
        directionName(due.direction), formatAmount(payment.amount)
      ]))
    }
  ];
  if (snapshot.type === 'income' || snapshot.type === 'expense') return sections.slice(0, 1);
  if (snapshot.type === 'loan' || snapshot.type === 'due') return sections.slice(1);
  if (snapshot.type === 'payment') return sections.slice(2);
  return sections;
}

function reportLines(context, value, maxWidth) {
  const lines = [];
  let line = '';
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const word of value.split(/\s+/)) {
    const combined = line ? line + ' ' + word : word;
    if (context.measureText(combined).width <= maxWidth) {
      line = combined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const { segment } of segmenter.segment(word)) {
      if (line && context.measureText(line + segment).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += segment;
    }
  }
  lines.push(line);
  return lines;
}

function ledgerPdf(JsPdf, snapshot) {
  const width = 595;
  const height = 842;
  const margin = 36;
  const lineHeight = 14;
  const bottom = height - 51;
  const doc = new JsPdf({ format: [width, height], unit: 'pt', compress: true });
  doc.setProperties({ title: 'Hishab ledger export' });
  const { totals, balances } = snapshot;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  context.scale(2, 2);
  context.textBaseline = 'top';
  const fontFamily = '"Nirmala UI", "Noto Sans Bengali", system-ui, sans-serif';
  const ink = '#21332a';
  const green = '#24563f';
  const muted = '#52675b';
  let page = 0;
  let y = 0;

  function text(value, x, top, size, bold = false, color = ink, maxWidth) {
    context.font = (bold ? '700 ' : '400 ') + size + 'px ' + fontFamily;
    context.fillStyle = color;
    if (maxWidth === undefined) context.fillText(value, x, top);
    else context.fillText(value, x, top, maxWidth);
  }

  function rule(top) {
    context.fillStyle = '#dbe5d9';
    context.fillRect(margin, top, width - 2 * margin, 1);
  }

  function nextPage() {
    page++;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    text('Hishab', margin, 35, 24, true, green);
    text('Ledger export · BDT · ' + snapshot.range + ' · Exported ' + snapshot.date, margin, 66, 10, false, muted);
    y = 91;
    if (snapshot.type || snapshot.query) {
      const labels = [];
      if (snapshot.type) labels.push('Entry type: ' + entryTypeLabels[snapshot.type]);
      if (snapshot.query) labels.push('Search: ' + snapshot.query);
      context.font = '400 10px ' + fontFamily;
      for (const line of reportLines(context, labels.join(' · '), width - 2 * margin)) {
        text(line, margin, y, 10, false, muted);
        y += 14;
      }
      y += 8;
    }
    if (page !== 1) return;
    text(snapshot.filtered ? 'Cash for matching records' : 'Cash this month', margin, y, 10, true, green);
    text('Income ' + formatAmount(totals.income) + '   Expenses ' + formatAmount(totals.expense)
      + '   Net ' + formatAmount(totals.income - totals.expense), margin, y + 16, 10, false, ink, width - 2 * margin);
    y += 40;
    if (snapshot.type === 'income' || snapshot.type === 'expense') return;
    text('Outstanding balances' + (snapshot.to ? ' through ' + snapshot.to : ''), margin, y, 10, true, green);
    text('To collect ' + formatAmount(balances.collect) + '   To pay ' + formatAmount(balances.pay),
      margin, y + 16, 10, false, ink, width - 2 * margin);
    y += 44;
    if (snapshot.hasDateRange) {
      const note = snapshot.type === 'payment' ? 'Only payments in the date range are listed.'
        : 'Loans and dues are included when the entry or a payment falls in the range.';
      text(note, margin, y, 9, false, muted);
      text('Paid and remaining balances include payments ' + (snapshot.to ? 'through ' + snapshot.to : 'recorded to date') + '.',
        margin, y + 14, 9, false, muted);
      y += 38;
    }
  }

  function finishPage() {
    rule(height - 45);
    text('Hishab browser demo', margin, height - 33, 9, false, muted);
    text('Page ' + page, width - margin - 45, height - 33, 9, false, muted);
    if (page > 1) doc.addPage([width, height]);
    doc.addImage(canvas.toDataURL('image/jpeg', 0.91), 'JPEG', 0, 0, width, height);
  }

  function sectionHeader(section, continued = false) {
    text(section.title + (continued ? ' (continued)' : ''), margin, y, 14, true, green);
    y += 21;
    context.fillStyle = '#e8f2e4';
    context.fillRect(margin, y, width - 2 * margin, 21);
    let x = margin;
    for (const [label, columnWidth] of section.columns) {
      text(label, x + 4, y + 5, 9, true, green, columnWidth - 8);
      x += columnWidth;
    }
    y += 21;
  }

  nextPage();
  for (const section of pdfSections(snapshot)) {
    if (y + 65 > bottom) {
      finishPage();
      nextPage();
    }
    sectionHeader(section);
    if (!section.rows.length) {
      text('No records', margin + 4, y + 5, 10, false, muted);
      y += 24;
    }
    for (const row of section.rows) {
      context.font = '400 10px ' + fontFamily;
      const cells = row.map((cell, i) => reportLines(context, cell, section.columns[i][1] - 8));
      const rowHeight = Math.max(...cells.map(lines => lines.length)) * lineHeight + 8;
      if (y + rowHeight > bottom) {
        finishPage();
        nextPage();
        sectionHeader(section, true);
      }
      let x = margin;
      cells.forEach((lines, i) => {
        lines.forEach((line, n) => text(line, x + 4, y + 4 + n * lineHeight, 10));
        x += section.columns[i][1];
      });
      y += rowHeight;
      rule(y);
    }
    y += 22;
  }
  finishPage();
  return doc.output('blob');
}

$('download-pdf').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const snapshot = exportSnapshot();
  exportFeedback('Preparing PDF…');
  try {
    const JsPdf = await loadPdfLibrary();
    downloadExport(ledgerPdf(JsPdf, snapshot), snapshot.filename + '.pdf');
    exportFeedback('PDF downloaded.');
  } catch {
    exportFeedback('Could not create the PDF. Try again.', true);
  } finally {
    button.disabled = false;
  }
});
