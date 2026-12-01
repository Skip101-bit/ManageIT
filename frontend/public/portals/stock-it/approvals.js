/* =============================================
 * ManageIT — Stock-IT / Approvals
 * Pending approval workflow
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// PENDING APPROVALS (Request → Approve workflow)
// ============================================
function submitPendingApproval(entry) {
  if (!DB.pendingApprovals) DB.pendingApprovals = [];
  const item = {
    id: uid(),
    type: entry.type,
    status: 'Pending',
    stockNumber: entry.stockNumber || '',
    description: entry.description || '',
    quantityChange: entry.quantityChange || 0,
    requestedBy: currentUser.firstName + ' ' + currentUser.lastName,
    requestedAt: new Date().toISOString(),
    payloadJson: JSON.stringify(entry.payload || {})
  };
  DB.pendingApprovals.unshift(item);
  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Request Approval', entry.type,
    item.description, item.stockNumber, item.quantityChange);
  DB.save();
  toast('Submitted for approval', 'success');
  renderApprovalsTable();
}

function renderApprovalsTable() {
  const body = document.getElementById('approvalsTableBody');
  if (!body) return;
  const pending = (DB.pendingApprovals || []).filter(p => p.status === 'Pending');
  document.getElementById('approvalsPendingCount').textContent = pending.length;
  if (!pending.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="7">No pending approvals</td></tr>';
    return;
  }
  const canAct = ManageITPerms.hasAnyApprovePermission();
  body.innerHTML = pending.map(p => `
    <tr>
      <td>${fmtDateTime(p.requestedAt)}</td>
      <td><span class="list-item-badge badge-user">${UI.esc(p.type)}</span></td>
      <td><strong>${UI.esc(p.stockNumber)}</strong></td>
      <td>${UI.esc(p.description)}</td>
      <td>${p.quantityChange > 0 ? '+' : ''}${p.quantityChange}</td>
      <td>${UI.esc(p.requestedBy)}</td>
      <td>${canAct ? `
        <button class="btn btn-sm btn-primary" onclick="approvePending('${p.id}')">Approve</button>
        <button class="btn btn-sm btn-outline" style="margin-left:4px" onclick="rejectPending('${p.id}')">Reject</button>
      ` : '—'}</td>
    </tr>
  `).join('');
}

function approvePending(id) {
  const permMap = { Adjustment: 'StockAdjustments', StockTake: 'StockTake', AuditAdjustment: 'AuditAdjustments' };
  const p = (DB.pendingApprovals || []).find(x => x.id === id);
  if (!p || p.status !== 'Pending') return;
  const code = permMap[p.type] || 'StockAdjustments';
  if (!ManageITPerms.canApprove(code)) return toast('You cannot approve this item.', 'error');

  let payload = {};
  try { payload = JSON.parse(p.payloadJson || '{}'); } catch (e) {}

  (async () => {
    try {
      if (p.type === 'Adjustment' && payload.stockId) {
        const item = DB.stock.find(s => s.id === payload.stockId);
        if (item) {
          const qtyBefore = item.quantity;
          item.quantity = payload.physicalQty ?? (item.quantity + p.quantityChange);
          const tx = {
            id: uid(), type: 'Adjustment', stockItemId: item.id, stockNumber: item.stockNumber,
            partDescription: item.partDescription, quantity: Math.abs(p.quantityChange),
            qtyBefore, qtyAfter: item.quantity,
            storageLocation: item.storageLocation, comment: payload.comment || p.description || '',
            userName: currentUser.firstName + ' ' + currentUser.lastName,
            timestamp: new Date().toISOString()
          };
          if (isApiMode()) {
            await persistStockItem(item, false);
            await persistTransaction(tx);
            DB.transactions.unshift(tx);
            DB.cacheLocal();
          } else {
            DB.transactions.unshift(tx);
            DB.save();
          }
        }
      }

      p.status = 'Approved';
      p.approvedBy = currentUser.firstName + ' ' + currentUser.lastName;
      p.resolvedAt = new Date().toISOString();
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Approve', 'Approvals', `Approved ${p.type} for ${p.stockNumber}`, p.stockNumber);
      if (!isApiMode()) DB.save();
      else DB.cacheLocal();
      toast('Approved', 'success');
      renderApprovalsTable();
    } catch (err) {
      toast(err.message || 'Failed to approve', 'error');
    }
  })();
}

function rejectPending(id) {
  const p = (DB.pendingApprovals || []).find(x => x.id === id);
  if (!p || p.status !== 'Pending') return;
  p.status = 'Rejected';
  p.resolvedAt = new Date().toISOString();
  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Reject', 'Approvals', `Rejected ${p.type} for ${p.stockNumber}`, p.stockNumber);
  DB.save();
  toast('Rejected', 'success');
  renderApprovalsTable();
}

