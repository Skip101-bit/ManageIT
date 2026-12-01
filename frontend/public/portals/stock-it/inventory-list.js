/* =============================================
 * ManageIT — Stock-IT / Inventory List
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function renderInventoryList() {
  const q = val('invListSearch').toLowerCase();
  const cf = val('invListCatFilter');
  const items = DB.stock.filter(s =>
    (!q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q)) &&
    (!cf || s.stockCategory === cf)
  );
  const body = document.getElementById('invListTableBody');
  if (!body) return;
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="10">No inventory items found</td></tr>';
    return;
  }
  body.innerHTML = items.map(s => `
    <tr>
      <td><strong>${UI.esc(s.stockNumber)}</strong></td>
      <td>${UI.esc(s.partNumber || '—')}</td>
      <td>${UI.esc(s.partDescription)}</td>
      <td>${UI.esc(invLabel(s.stockCategory || '—'))}</td>
      <td class="${s.quantity < (DB.settings.lowStockThreshold||5) ? 'qty-low' : 'qty-ok'}">${s.quantity}</td>
      <td>${s.jobNumber ? `<span class="list-item-badge badge-user">${UI.esc(s.jobNumber)}</span>` : '—'}</td>
      <td>${UI.esc(s.storageLocation || '—')}</td>
      <td>${UI.esc(s.trayBin || '—')}</td>
      <td>${UI.esc(s.serialNumber || '—')}</td>
      <td><button class="btn btn-sm btn-outline" onclick="viewStockRegister('${s.id}')">Register</button></td>
    </tr>
  `).join('');
}

