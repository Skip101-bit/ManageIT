/* =============================================
 * ManageIT — Master / Inventory Management
 * generalstock
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// STOCK MANAGEMENT
// ============================================
function clearStockFilters() {
  setVal('stockSearch', '');
  setVal('stockCategoryFilter', '');
  renderStockList();
}

function renderStockList() {
  const q = val('stockSearch').toLowerCase();
  const catF = val('stockCategoryFilter');
  const total = DB.stock.length;
  let items = DB.stock.filter(s =>
    (!q || s.stockNumber.toLowerCase().includes(q) || (s.partDescription || '').toLowerCase().includes(q) || (s.partNumber || '').toLowerCase().includes(q)) &&
    (!catF || s.stockCategory === catF)
  );
  document.getElementById('stockCount').textContent = items.length + ' records';
  const list = document.getElementById('stockList');
  const catClass = stockCategoryClass;
  if (!total) {
    list.innerHTML = UI.emptyListState('package', 'inventory items', 'stockForm', '+ Add Inventory Item');
    return;
  }
  if (!items.length) {
    list.innerHTML = UI.noResultsState('package', 'clearStockFilters');
    return;
  }
  list.innerHTML = items.map(s => `
    <div class="list-item ${selectedStockId === s.id ? 'selected' : ''}" role="option" aria-selected="${selectedStockId === s.id}" tabindex="0" onclick="selectStock('${UI.esc(s.id)}')">
      <div class="list-item-avatar" style="font-size:11px">${UI.esc(s.stockNumber.slice(-4))}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${UI.esc(s.stockNumber)}${s.jobNumber ? ` <span style="color:var(--blue);font-size:11px">[${UI.esc(s.jobNumber)}]</span>` : ''} — ${UI.esc(s.partDescription)}</div>
        <div class="list-item-secondary">${UI.esc(s.partNumber || '—')} &nbsp;·&nbsp; Qty: <strong class="${s.quantity < (DB.settings.lowStockThreshold||5) ? 'qty-low' : 'qty-ok'}">${s.quantity}</strong></div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0">
        <span class="stock-badge ${catClass(s.stockCategory)}">${UI.esc(normaliseStockCategory(s.stockCategory) || s.stockCategory || '—')}</span>
        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;font-size:10px" onclick="event.stopPropagation();viewStockRegister('${UI.esc(s.id)}')" title="Register">${icon('history', 14, '')}</button>
      </div>
    </div>
  `).join('');
}

function selectStock(id) {
  if (selectedStockId === id) return;
  FormDirty.guard('stockForm', () => applySelectStock(id));
}

function applySelectStock(id) {
  selectedStockId = id;
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  FormDirty.clear('stockForm');
  show(document.getElementById('stockFormContent'));
  hide(document.getElementById('stockFormEmpty'));
  document.getElementById('stockFormTitle').textContent = 'Edit Inventory Item';
  document.getElementById('stockFormSub').textContent = s.stockNumber;
  document.getElementById('stockFormBadge').textContent = 'EDIT';
  document.getElementById('stockFormBadge').className = 'form-mode-badge edit';
  setSelectValueKeep('fStockCategory', s.stockCategory);
  setVal('fStockNumber', s.stockNumber);
  setVal('fPartNumber', s.partNumber);
  setVal('fSerialNumber', s.serialNumber);
  setVal('fPartDesc', s.partDescription);
  setVal('fQty', s.quantity);
  setVal('fPoNumber', s.poNumber);
  setSelectValueKeep('fStorageLocation', s.storageLocation);
  setVal('fTrayBin', s.trayBin);
  setVal('fStockJobNum', s.jobNumber);
  setSelectValueKeep('fJobCatStock', s.jobCategory);
  show(document.getElementById('stockDeleteBtn'));
  renderStockList();
  UI.scrollToPanel('stockFormPanel');
}

function stockForm(mode) {
  FormDirty.guard('stockForm', () => {
    selectedStockId = null;
    FormDirty.clear('stockForm');
    show(document.getElementById('stockFormContent'));
    hide(document.getElementById('stockFormEmpty'));
    document.getElementById('stockFormTitle').textContent = 'Add Inventory Item';
    document.getElementById('stockFormSub').textContent = 'Fill in the details below';
    document.getElementById('stockFormBadge').textContent = 'NEW';
    document.getElementById('stockFormBadge').className = 'form-mode-badge add';
    ['fStockCategory','fStockNumber','fPartNumber','fSerialNumber','fPartDesc','fPoNumber','fStorageLocation','fTrayBin','fStockJobNum','fJobCatStock'].forEach(id => setVal(id,''));
    setVal('fQty', 0);
    hide(document.getElementById('stockDeleteBtn'));
    renderStockList();
    UI.scrollToPanel('stockFormPanel');
    document.getElementById('fStockNumber')?.focus();
  });
}

function stockFormClear() {
  selectedStockId = null;
  hide(document.getElementById('stockFormContent'));
  show(document.getElementById('stockFormEmpty'));
  renderStockList();
}

async function saveStock() {
  if (!ManageITPerms.canEdit('StockNumber')) return toast('You have view-only access to inventory master data.', 'error');
  UI.clearFormErrors(['fStockNumber', 'fPartDesc', 'fStockCategory']);
  const valid = UI.validateRequired([
    { id: 'fStockNumber', message: 'Enter an inventory number' },
    { id: 'fPartDesc', message: 'Enter a part description' },
    { id: 'fStockCategory', message: 'Select a category' }
  ]);
  if (!valid) return toast('Please fix the highlighted fields', 'error');

  const stockNumber = val('fStockNumber');
  const partDesc = val('fPartDesc');
  const qtyRaw = val('fQty');
  const qty = qtyRaw === '' || qtyRaw == null ? 0 : (parseInt(qtyRaw, 10) || 0);
  const cat = val('fStockCategory');
  const stockPayload = {
    stockNumber, stockCategory: cat, partNumber: val('fPartNumber'),
    serialNumber: val('fSerialNumber'), partDescription: partDesc,
    quantity: qty, poNumber: val('fPoNumber'), storageLocation: val('fStorageLocation'),
    trayBin: val('fTrayBin'), jobNumber: val('fStockJobNum'),
    jobCategory: normaliseJobLetter(val('fJobCatStock')) || ''
  };

  const btn = document.getElementById('stockSaveBtn');
  await UI.withButtonLoading(btn, 'Saving…', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      if (selectedStockId && isServerId(selectedStockId)) {
        const updated = await ManageITApi.updateStock(selectedStockId, stockPayload);
        const idx = DB.stock.findIndex(s => s.id === selectedStockId);
        if (idx >= 0) DB.stock[idx] = updated;
        selectedStockId = updated.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit Stock', 'General Stock Management', `Updated stock ${stockNumber}`, stockNumber, qty);
        toast('Inventory item updated', 'success');
      } else {
        if (DB.stock.find(s => s.stockNumber === stockNumber && s.id !== selectedStockId)) {
          toast('Inventory number already exists', 'error');
          throw new Error('duplicate');
        }
        const created = await ManageITApi.createStock(stockPayload);
        if (selectedStockId) {
          const idx = DB.stock.findIndex(s => s.id === selectedStockId);
          if (idx >= 0) DB.stock[idx] = created;
          else DB.stock.push(created);
        } else {
          DB.stock.push(created);
        }
        selectedStockId = created.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add Stock', 'General Stock Management', `Added stock ${stockNumber}`, stockNumber, qty);
        toast('Inventory item added', 'success');
      }
      DB.cacheLocal();
      FormDirty.clear('stockForm');
      // Master → BOM: refresh matching PN display fields (never BOM qty)
      if (window.Engineering && stockPayload.partNumber) {
        const r = Engineering.refreshBomFromMaster(stockPayload.partNumber, stockPayload);
        if (r.bom || r.product) {
          DB.save();
          toast(`BOM display updated for ${stockPayload.partNumber} (${r.bom + r.product} line${r.bom + r.product === 1 ? '' : 's'}).`, 'info');
        }
        Engineering.warnPartShortage?.(stockPayload.partNumber, qty);
      }
      renderStockList();
      return;
    }

    if (selectedStockId) {
      const idx = DB.stock.findIndex(s => s.id === selectedStockId);
      DB.stock[idx] = { ...DB.stock[idx], ...stockPayload };
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit Stock', 'General Stock Management', `Updated stock ${stockNumber}`, stockNumber, qty);
      toast('Inventory item updated (saved locally)', 'success');
    } else {
      if (DB.stock.find(s => s.stockNumber === stockNumber)) { toast('Inventory number already exists', 'error'); throw new Error('duplicate'); }
      DB.stock.push({ id: uid(), ...stockPayload, createdAt: new Date().toISOString() });
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add Stock', 'General Stock Management', `Added stock ${stockNumber}`, stockNumber, qty);
      toast('Inventory item added (saved locally)', 'success');
    }
    FormDirty.clear('stockForm');
    if (window.Engineering && stockPayload.partNumber) {
      const r = Engineering.refreshBomFromMaster(stockPayload.partNumber, stockPayload);
      if (r.bom || r.product) {
        toast(`BOM display updated for ${stockPayload.partNumber} (${r.bom + r.product} line${r.bom + r.product === 1 ? '' : 's'}).`, 'info');
      }
      Engineering.warnPartShortage?.(stockPayload.partNumber, qty);
    }
    DB.save();
    renderStockList();
  }).catch(err => { if (err.message !== 'duplicate') toast(err.message || 'Failed to save stock', 'error'); });
}

function deleteStockConfirm() {
  const s = DB.stock.find(x => x.id === selectedStockId);
  if (!s) return;
  confirm('Delete Stock Item', `Delete stock item "${s.stockNumber} — ${s.partDescription}"?`, 'Delete', 'btn-danger', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      try {
        await ManageITApi.deleteStock(selectedStockId);
        DB.stock = DB.stock.filter(x => x.id !== selectedStockId);
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Delete Stock', 'General Stock', `Deleted ${s.stockNumber}`);
        DB.cacheLocal();
        selectedStockId = null;
        stockFormClear();
        toast('Stock item deleted', 'success');
        return;
      } catch (err) {
        toast(err.message || 'Failed to delete stock item', 'error');
        return;
      }
    }
    DB.stock = DB.stock.filter(x => x.id !== selectedStockId);
    DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Delete Stock', 'General Stock', `Deleted ${s.stockNumber}`);
    DB.save(); selectedStockId = null; stockFormClear(); toast('Stock item deleted', 'success');
  });
}

