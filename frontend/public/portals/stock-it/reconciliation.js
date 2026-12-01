/* =============================================
 * ManageIT — Stock-IT / Inventory Reconciliation
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// RECONCILIATION
// ============================================
function runReconciliation() {
  reconcileData = DB.stock.map(s => ({
    ...s,
    physicalQty: s.quantity, // In a real app this would come from physical count input
    diff: 0
  }));
  renderReconcileTable();
}

function renderReconcileTable() {
  const q = val('reconcileSearch').toLowerCase();
  const items = reconcileData.filter(s => !q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q));
  const body = document.getElementById('reconcileTableBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="8">No data — click Run Reconciliation</td></tr>';
    return;
  }
  body.innerHTML = items.map((s, i) => {
    const diff = s.physicalQty - s.quantity;
    const diffClass = diff > 0 ? 'positive' : diff < 0 ? 'negative' : 'zero';
    return `
      <tr>
        <td><strong>${s.stockNumber}</strong></td>
        <td>${s.partDescription}</td>
        <td><span class="stock-badge ${stockCategoryClass(s.stockCategory)}">${UI.esc(normaliseStockCategory(s.stockCategory) || s.stockCategory || '—')}</span></td>
        <td>${s.quantity}</td>
        <td><input type="number" class="form-input" style="width:80px;padding:4px 8px" value="${s.physicalQty}" min="0" onchange="updatePhysicalQty(${i},this.value)" /></td>
        <td class="reconcile-diff ${diffClass}">${diff > 0 ? '+' : ''}${diff}</td>
        <td>${diff === 0 ? statusBadge('match', 'Match') : diff > 0 ? statusBadge('surplus', 'Surplus') : statusBadge('shortage', 'Shortage')}</td>
        <td>${diff !== 0 ? `<button class="btn btn-sm btn-primary" onclick="applyReconcile(${i})">Apply</button>` : '—'}</td>
      </tr>
    `;
  }).join('');
}

function updatePhysicalQty(idx, newVal) {
  if (reconcileData[idx]) reconcileData[idx].physicalQty = parseInt(newVal) || 0;
  renderReconcileTable();
}

function applyReconcile(idx) {
  if (!ManageITPerms.canView('StockAdjustments')) return toast('You do not have permission for stock adjustments.', 'error');
  const r = reconcileData[idx];
  if (!r) return;
  const item = DB.stock.find(s => s.id === r.id);
  if (!item) return;
  const diff = r.physicalQty - item.quantity;
  if (ManageITPerms.isRequestOnly('StockAdjustments')) {
    submitPendingApproval({
      type: 'Adjustment',
      stockNumber: r.stockNumber,
      description: `Stock adjustment ${r.stockNumber}: ${diff > 0 ? '+' : ''}${diff}`,
      quantityChange: diff,
      payload: { stockId: r.id, physicalQty: r.physicalQty, stockNumber: r.stockNumber }
    });
    return;
  }
  if (!ManageITPerms.canEdit('StockAdjustments') && !ManageITPerms.canFull('StockAdjustments')) {
    return toast('You cannot apply adjustments directly.', 'error');
  }
  const systemQty = item.quantity;
  item.quantity = r.physicalQty;
  r.quantity = r.physicalQty;

  const tx = {
    id: uid(), type: 'Adjustment', stockItemId: item.id, stockNumber: item.stockNumber,
    partDescription: item.partDescription, quantity: Math.abs(diff),
    qtyBefore: systemQty, qtyAfter: item.quantity,
    storageLocation: item.storageLocation,
    userName: currentUser.firstName + ' ' + currentUser.lastName,
    timestamp: new Date().toISOString()
  };
  const recon = {
    stockNumber: r.stockNumber,
    partDescription: r.partDescription,
    systemQty,
    physicalQty: r.physicalQty,
    variance: diff,
    status: 'Reconciled',
    reconciledAt: new Date().toISOString()
  };

  (async () => {
    try {
      if (isApiMode()) {
        await persistStockItem(item, false);
        await persistTransaction(tx);
        const savedRecon = await ManageITApi.createReconciliation(recon);
        DB.transactions.unshift(tx);
        if (!DB.reconciliations) DB.reconciliations = [];
        DB.reconciliations.unshift(savedRecon);
        DB.cacheLocal();
      } else {
        DB.transactions.unshift(tx);
        if (!DB.reconciliations) DB.reconciliations = [];
        DB.reconciliations.unshift({ id: uid(), ...recon });
        DB.save();
      }
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Reconcile', 'Stock Reconciliation', `Adjusted ${r.stockNumber} by ${diff > 0 ? '+' : ''}${diff}`, r.stockNumber, diff);
      toast(`Reconciled ${r.stockNumber} (adjusted ${diff > 0 ? '+' : ''}${diff})`, 'success');
      renderReconcileTable();
    } catch (err) {
      item.quantity = systemQty;
      r.quantity = systemQty;
      toast(err.message || 'Failed to reconcile', 'error');
    }
  })();
}

