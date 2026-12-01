/* =============================================
 * ManageIT — Stock-IT / Inventory Audit (legacy table)
 * Legacy demo audit; live audit UI is audit-workflow.js
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// AUDIT
// ============================================
function startAudit() {
  if (!ManageITPerms.canEdit('StockTake') && !ManageITPerms.canFull('StockTake')) {
    return toast('You do not have permission to run a stock take.', 'error');
  }
  const items = DB.stock.slice(0, 10);
  (async () => {
    try {
      for (const s of items) {
        const audited = Math.max(0, s.quantity + Math.floor(Math.random() * 3) - 1);
        const audit = {
          auditDate: new Date().toISOString(),
          stockNumber: s.stockNumber,
          partDescription: s.partDescription,
          systemQty: s.quantity,
          auditedQty: audited,
          result: audited === s.quantity ? 'Match' : audited > s.quantity ? 'Surplus' : 'Shortage',
          auditedBy: currentUser.firstName + ' ' + currentUser.lastName
        };
        if (isApiMode()) {
          const saved = await ManageITApi.createAudit(audit);
          DB.audits.unshift(saved);
        } else {
          DB.audits.unshift({ id: uid(), ...audit });
        }
      }
      if (isApiMode()) DB.cacheLocal();
      else DB.save();
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Audit', 'Inventory Audit', `Ran inventory audit on ${items.length} items`);
      renderAuditTable();
      toast(`Audit complete — ${items.length} items audited`, 'success');
    } catch (err) {
      toast(err.message || 'Failed to save audit to SQL', 'error');
    }
  })();
}

function renderAuditTable() {
  const items = DB.audits.slice(0, 50);
  const matched = items.filter(a => a.result === 'Match').length;
  const unmatched = items.filter(a => a.result !== 'Match').length;
  document.getElementById('auditMatched').textContent = matched;
  document.getElementById('auditUnmatched').textContent = unmatched;
  document.getElementById('auditPct').textContent = items.length ? Math.round(matched/items.length*100) + '%' : '—';

  const body = document.getElementById('auditTableBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="7">No audit records — run an audit first</td></tr>';
    return;
  }
  body.innerHTML = items.map(a => `
    <tr>
      <td>${fmtDateTime(a.auditDate)}</td>
      <td>${a.stockNumber}</td>
      <td>${a.partDescription}</td>
      <td>${a.systemQty}</td>
      <td>${a.auditedQty}</td>
      <td>${a.result === 'Match' ? statusBadge('match', 'Match') : a.result === 'Surplus' ? statusBadge('surplus', 'Surplus') : statusBadge('shortage', 'Shortage')}</td>
      <td>${a.auditedBy}</td>
    </tr>
  `).join('');
}

