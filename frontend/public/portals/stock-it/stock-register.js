/* =============================================
 * ManageIT — Stock-IT / Stock Register
 * Modal register per item
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// STOCK REGISTER (per-item transaction history)
// ============================================
let registerStockId = null;

function viewStockRegister(stockId) {
  const item = DB.stock.find(s => s.id === stockId);
  if (!item) return toast('Stock item not found', 'error');
  registerStockId = stockId;

  document.getElementById('regModalTitle').textContent = `Stock Register — ${item.stockNumber}`;
  document.getElementById('regModalSub').textContent =
    `${item.partDescription}  ·  ${item.stockCategory}  ·  ${item.storageLocation || 'No location'}`;

  // Summary strip
  const txForItem = DB.transactions.filter(t => t.stockItemId === stockId);
  const totalIn  = txForItem.filter(t => t.type === 'Book In' || t.type === 'Transfer IN').reduce((s,t) => s + t.quantity, 0);
  const totalOut = txForItem.filter(t => t.type === 'Book Out' || t.type === 'Transfer OUT').reduce((s,t) => s + t.quantity, 0);
  const low = DB.settings.lowStockThreshold || 5;

  document.getElementById('regSummaryStrip').innerHTML = [
    { label: 'Current Balance', value: item.quantity, color: item.quantity < low ? 'var(--danger)' : '#27ae60' },
    { label: 'Total Booked In', value: totalIn, color: '#27ae60' },
    { label: 'Total Booked Out', value: totalOut, color: 'var(--danger)' },
    { label: 'Transactions', value: txForItem.length, color: 'var(--navy)' },
  ].map(s => `
    <div style="flex:1;text-align:center;padding:14px 10px;border-right:1px solid var(--border)">
      <div style="font-size:22px;font-weight:800;color:${s.color}">${s.value}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${s.label}</div>
    </div>
  `).join('');

  renderRegisterTable(stockId, txForItem);
  document.getElementById('stockRegisterModal').classList.add('open');
}

function renderRegisterTable(stockId, txList) {
  const body = document.getElementById('regTableBody');
  // Sort oldest first for ledger view (running balance makes sense chronologically)
  const sorted = [...(txList || DB.transactions.filter(t => t.stockItemId === stockId))]
    .sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));

  if (!sorted.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="8">No transactions for this stock item yet</td></tr>';
    return;
  }

  const typeColor = t => ({
    'Book In': 'badge-active', 'Book Out': 'badge-inactive',
    'Transfer IN': 'badge-user', 'Transfer OUT': 'badge-inactive'
  }[t] || 'badge-user');

  body.innerHTML = sorted.map(t => `
    <tr>
      <td style="white-space:nowrap">${fmtDateTime(t.timestamp)}</td>
      <td><span class="list-item-badge ${typeColor(t.type)}">${t.type}</span></td>
      <td><strong style="color:${t.type === 'Book Out' || t.type === 'Transfer OUT' ? 'var(--danger)' : '#27ae60'}">
        ${t.type === 'Book Out' || t.type === 'Transfer OUT' ? '−' : '+'}${t.quantity}
      </strong></td>
      <td><strong>${t.qtyAfter ?? '—'}</strong></td>
      <td>${t.storageLocation || '—'}</td>
      <td>${t.jobNumber || (t.transferTo ? '→ ' + t.transferTo : t.transferFrom ? '← ' + t.transferFrom : '—')}</td>
      <td>${t.poNumber || '—'}</td>
      <td>${t.userName}</td>
    </tr>
  `).join('');
}

function closeRegisterModal() {
  document.getElementById('stockRegisterModal').classList.remove('open');
}

function exportRegisterCSV() {
  if (!registerStockId) return;
  const item = DB.stock.find(s => s.id === registerStockId);
  const rows = DB.transactions
    .filter(t => t.stockItemId === registerStockId)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .map(t => ({
      timestamp: t.timestamp,
      type: t.type === 'Book In' ? 'Receipt' : t.type,
      quantity: t.quantity,
      qtyAfter: t.qtyAfter ?? '',
      storageLocation: t.storageLocation || '',
      jobNumber: t.jobNumber || '',
      poNumber: t.poNumber || '',
      comment: t.comment || '',
      userName: t.userName
    }));

  if (typeof ExcelJS !== 'undefined' && typeof ManageITExcel !== 'undefined') {
    const workbook = new ExcelJS.Workbook();
    ManageITExcel.buildSheet(workbook, {
      sheet: 'Item Register',
      title: `Inventory Register — ${item?.stockNumber || 'Item'}`,
      columns: [
        { header: 'Date / Time', key: 'timestamp', width: 20, format: 'datetime' },
        { header: 'Type', key: 'type', width: 16 },
        { header: 'Quantity', key: 'quantity', width: 12 },
        { header: 'Balance After', key: 'qtyAfter', width: 14 },
        { header: 'Location', key: 'storageLocation', width: 24 },
        { header: 'Job', key: 'jobNumber', width: 14 },
        { header: 'PO Ref', key: 'poNumber', width: 14 },
        { header: 'Comment', key: 'comment', width: 24 },
        { header: 'User', key: 'userName', width: 18 }
      ]
    }, rows);
    ManageITExcel.downloadWorkbook(workbook, `ManageIT_Register_${item?.stockNumber || 'item'}`).then(() => toast('Register exported', 'success'));
    return;
  }

  const csvRows = [['Date/Time','Type','Qty','Balance After','Location','Job/Transfer','PO Ref','Comment','User']];
  rows.forEach(t => csvRows.push([
    fmtDateTime(t.timestamp), t.type, t.quantity, t.qtyAfter,
    t.storageLocation, t.jobNumber, t.poNumber, t.comment, t.userName
  ]));
  const csv = csvRows.map(r => r.map(c => `"${(c||'').toString().replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `register_${item?.stockNumber || 'unknown'}.csv`;
  a.click();
  toast('Register exported', 'success');
}

