/* =============================================
 * ManageIT — Stock-IT / Inventory Transactions
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// TRANSACTIONS (Book In / Out / Transfer)
// ============================================

// Tracks which stock item ID is currently bound to each transaction panel
const txSelectedIds = { bookin: null, bookout: null, transfer: null, relocation: null, adjustment: null };
let transferReverse = false;

function txCommentValue(fieldId) {
  return val(fieldId).trim();
}

function requireTransferComment() {
  UI.clearFormErrors(['trFComment']);
  const comment = txCommentValue('trFComment');
  if (!comment) {
    UI.setFieldError('trFComment', 'Comment/reason is required for job transfers');
    toast('Enter a comment/reason for this transfer', 'error');
    return null;
  }
  return comment;
}

function txQtyDisplay(t) {
  if (t.type === 'Relocation') return String(t.quantity);
  if (t.qtyBefore != null && t.qtyAfter != null) {
    const diff = t.qtyAfter - t.qtyBefore;
    if (diff === 0) return '0';
    return `${diff > 0 ? '+' : ''}${Math.abs(diff)}`;
  }
  const outbound = t.type === 'Book Out' || t.type === 'Transfer OUT';
  return `${outbound ? '-' : '+'}${t.quantity}`;
}

function txQtyColor(t) {
  if (t.type === 'Relocation') return 'var(--text)';
  if (t.qtyBefore != null && t.qtyAfter != null) {
    const diff = t.qtyAfter - t.qtyBefore;
    if (diff < 0) return 'var(--danger)';
    if (diff > 0) return '#27ae60';
    return 'var(--text-muted)';
  }
  return (t.type === 'Book Out' || t.type === 'Transfer OUT') ? 'var(--danger)' : '#27ae60';
}

function setTransactionTab(tab) {
  const panelMap = { receipt: 'txReceipt', relocation: 'txRelocation', transfer: 'txTransfer', adjustment: 'txAdjustment', history: 'txHistory', bookin: 'txReceipt' };
  const tabMap   = { receipt: 'tabReceipt', relocation: 'tabRelocation', transfer: 'tabTransfer', adjustment: 'tabAdjustment', history: 'tabHistory' };
  Object.keys(panelMap).forEach(k => {
    const panel = document.getElementById(panelMap[k]);
    const tabBtn = document.getElementById(tabMap[k]);
    if (panel) panel.classList.add('hidden');
    if (tabBtn) tabBtn.classList.remove('active');
  });
  const key = tab === 'bookin' ? 'receipt' : tab;
  const panel = document.getElementById(panelMap[key]);
  const tabBtn = document.getElementById(tabMap[key]);
  if (panel) panel.classList.remove('hidden');
  if (tabBtn) tabBtn.classList.add('active');
  if (key === 'history') renderTxHistory();
  else renderTransactionLists();
}

function renderTransactionLists() {
  renderBookInList(); renderTransferList(); renderRelocationList(); renderAdjustmentList();
}

// ---- Shared helpers ----
// Chromium steps a focused number input on mouse wheel, so scrolling past a quantity field silently changes it.
document.addEventListener('wheel', e => {
  const t = e.target;
  if (t instanceof HTMLInputElement && t.type === 'number' && t === document.activeElement) t.blur();
}, { passive: true });

function txStatusBar(elId, item, mode = 'bookin') {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!item) { el.style.display = 'none'; return; }
  const low = DB.settings.lowStockThreshold || 5;
  const isLow = item.quantity < low;
  const bgColor = mode === 'bookin' ? '#e8f8f0' : isLow ? '#fdf0ef' : '#e8f8f0';
  const borderColor = mode === 'bookin' ? '#27ae60' : isLow ? 'var(--danger)' : '#27ae60';
  el.style.display = 'block';
  el.style.background = bgColor;
  el.style.borderColor = borderColor;
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
      <div><span style="color:var(--text-muted)">Inventory #</span> <strong>${item.stockNumber}</strong></div>
      ${item.jobNumber ? `<div><span style="color:var(--text-muted)">Allocated to job</span> <strong style="color:var(--blue)">${UI.esc(item.jobNumber)}</strong></div>` : ''}
      <div><span style="color:var(--text-muted)">Current Qty</span> <strong style="color:${isLow ? 'var(--danger)' : '#27ae60'}">${item.quantity}</strong></div>
      <div><span style="color:var(--text-muted)">Location</span> <strong>${item.storageLocation || '—'}</strong></div>
      ${item.trayBin ? `<div><span style="color:var(--text-muted)">Bin</span> <strong>${item.trayBin}</strong></div>` : ''}
      <button class="btn btn-outline btn-sm" style="margin-left:auto" onclick="viewStockRegister('${item.id}')">${iconLabel('history', 'Register', 14)}</button>
    </div>`;
}

// ---- BOOK IN ----
function renderBookInList() {
  const q = val('biSearch').toLowerCase();
  const cf = val('biCatFilter');
  const items = DB.stock.filter(s =>
    (!q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q)) &&
    (!cf || s.stockCategory === cf)
  );
  document.getElementById('biCount').textContent = items.length + ' records';
  const catClass = stockCategoryClass;
  document.getElementById('biList').innerHTML = items.length ? items.map(s => `
    <div class="list-item ${txSelectedIds.bookin === s.id ? 'selected' : ''}" onclick="biSelectStock('${s.id}')">
      <div class="list-item-avatar" style="font-size:11px">${s.stockNumber.slice(-4)}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${s.stockNumber}</div>
        <div class="list-item-secondary">${s.partDescription} — Qty: <strong>${s.quantity}</strong></div>
      </div>
      <span class="stock-badge ${catClass(s.stockCategory)}">${normaliseStockCategory(s.stockCategory) || s.stockCategory || '—'}</span>
    </div>
  `).join('') : emptyState('package', 'No items — new stock number will create a new record');
}

function biSelectStock(id) {
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  txSelectedIds.bookin = id;
  setVal('biFStockNum', s.stockNumber);
  setVal('biFPartNum', s.partNumber);
  setVal('biFPartDesc', s.partDescription);
  setVal('biFSerial', s.serialNumber);
  refreshSerialSelect('biFSerial', s.serialNumber);
  setVal('biFCategory', s.stockCategory);
  setVal('biFStoreLoc', s.storageLocation);
  setVal('biFTrayBin', s.trayBin);
  setVal('biFJobNum', s.jobNumber);
  setVal('biFJobCat', s.jobCategory);
  txStatusBar('biStatusBar', s, 'bookin');
  renderBookInList();
}

// Auto-lookup when user types a stock number (e.g. barcode scan)
function biLookupStock() {
  const num = val('biFStockNum').trim();
  if (!num) { txSelectedIds.bookin = null; txStatusBar('biStatusBar', null); renderBookInList(); return; }
  const s = DB.stock.find(x => x.stockNumber === num);
  if (s) {
    txSelectedIds.bookin = s.id;
    setVal('biFPartNum', s.partNumber);
    setVal('biFPartDesc', s.partDescription);
    setVal('biFSerial', s.serialNumber);
    refreshSerialSelect('biFSerial', s.serialNumber);
    setVal('biFCategory', s.stockCategory);
    setVal('biFStoreLoc', s.storageLocation);
    setVal('biFTrayBin', s.trayBin);
    setVal('biFJobNum', s.jobNumber);
    setVal('biFJobCat', s.jobCategory);
    txStatusBar('biStatusBar', s, 'bookin');
  } else {
    txSelectedIds.bookin = null;
    const el = document.getElementById('biStatusBar');
    el.style.display = 'block';
    el.style.background = '#fff3e0';
    el.style.borderColor = 'var(--warning)';
    el.innerHTML = `<span class="icon-inline" style="color:var(--warning)">${icon('warning', 16, '')}<span>Stock number not found — a <strong>new stock record</strong> will be created on Book-In.</span></span>`;
  }
  renderBookInList();
  updateTxSteps('bi', num ? 2 : 1);
}

function setBookInMode(mode) {
  bookInMode = mode;
  document.getElementById('biModeGeneral').classList.toggle('active', mode === 'general');
  document.getElementById('biModeJob').classList.toggle('active', mode === 'job');
  document.getElementById('biModeLabel').textContent = mode === 'job' ? 'Job allocation mode' : 'Production / Service Inventory mode';
  qsa('.bi-job-field').forEach(el => el.style.display = mode === 'job' ? '' : 'none');
}

function updateTxSteps(prefix, step) {
  [1, 2, 3].forEach(n => {
    document.getElementById(`${prefix}Step${n}`)?.classList.toggle('active', n === step);
  });
}

function submitBookIn() {
  if (!ManageITPerms.canEdit('StockReceiving')) return toast('You do not have permission to book in stock.', 'error');
  UI.clearFormErrors(['biFStockNum', 'biFQty']);
  const stockNum = val('biFStockNum');
  const qty = parseInt(val('biFQty')) || 0;
  if (!stockNum) { UI.setFieldError('biFStockNum', 'Enter or scan an inventory number'); return toast('Enter an Inventory Number', 'error'); }
  if (qty < 1) { UI.setFieldError('biFQty', 'Enter a valid quantity'); return toast('Enter a valid quantity', 'error'); }
  updateTxSteps('bi', 3);

  const btn = document.getElementById('biSubmitBtn');
  UI.withButtonLoading(btn, 'Booking in…', async () => {
  // Use bound ID if available, otherwise look up by stock number
  let item = txSelectedIds.bookin ? DB.stock.find(s => s.id === txSelectedIds.bookin) : null;
  if (!item) item = DB.stock.find(s => s.stockNumber === stockNum);

  const qtyBefore = item ? item.quantity : 0;
  const isNewStock = !item;

  if (item) {
    item.quantity += qty;
    if (val('biFStoreLoc')) item.storageLocation = val('biFStoreLoc');
    if (val('biFTrayBin')) item.trayBin = val('biFTrayBin');
    if (val('biFPartNum')) item.partNumber = val('biFPartNum');
    if (val('biFPartDesc')) item.partDescription = val('biFPartDesc');
  } else {
    item = {
      id: uid(), stockNumber: stockNum, partNumber: val('biFPartNum'),
      partDescription: val('biFPartDesc') || stockNum, serialNumber: val('biFSerial'),
      quantity: qty, stockCategory: val('biFCategory') || 'Production Inventory',
      storageLocation: val('biFStoreLoc'), trayBin: val('biFTrayBin'),
      poNumber: val('biFPoNum'), jobNumber: val('biFJobNum'), jobCategory: val('biFJobCat'),
      createdAt: new Date().toISOString()
    };
    DB.stock.push(item);
  }

  const tx = {
    id: uid(), type: 'Receipt',
    stockItemId: item.id, stockNumber: stockNum,
    partNumber: item.partNumber, partDescription: item.partDescription,
    quantity: qty, qtyBefore, qtyAfter: item.quantity,
    storageLocation: val('biFStoreLoc') || item.storageLocation,
    poNumber: val('biFPoNum'), jobNumber: val('biFJobNum'),
    comment: txCommentValue('biFComment'),
    userName: currentUser.firstName + ' ' + currentUser.lastName,
    timestamp: new Date().toISOString()
  };

  if (isApiMode()) {
    await persistStockItem(item, isNewStock);
    await persistTransaction(tx);
    DB.transactions.unshift(tx);
    DB.cacheLocal();
  } else {
    DB.transactions.unshift(tx);
    DB.save();
  }

  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Receipt', 'Inventory Transactions',
    `Received ${qty} x ${stockNum} (bal: ${qtyBefore} → ${item.quantity})`, stockNum, qty);
  UI.showTxSuccess('biSuccessBanner', `<strong>${UI.esc(stockNum)}</strong> · Qty now <strong>${item.quantity}</strong>${val('biFStoreLoc') ? ' · ' + UI.esc(val('biFStoreLoc')) : ''}${val('biFTrayBin') ? ' · Bin ' + UI.esc(val('biFTrayBin')) : ''}`);

  txSelectedIds.bookin = item.id;
  txStatusBar('biStatusBar', item, 'bookin');
  setVal('biFQty', '');
  setVal('biFComment', '');
  updateTxSteps('bi', 1);
  renderBookInList();
  });
}

// ---- BOOK OUT ----
function renderBookOutList() {
  const q = val('boSearch').toLowerCase();
  const cf = val('boCatFilter');
  const items = DB.stock.filter(s =>
    (!q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q)) &&
    (!cf || s.stockCategory === cf)
  );
  document.getElementById('boCount').textContent = items.length + ' records';
  const catClass = stockCategoryClass;
  const low = DB.settings.lowStockThreshold || 5;
  document.getElementById('boList').innerHTML = items.length ? items.map(s => `
    <div class="list-item ${txSelectedIds.bookout === s.id ? 'selected' : ''}" onclick="boSelectStock('${s.id}')">
      <div class="list-item-avatar" style="font-size:11px">${s.stockNumber.slice(-4)}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${s.stockNumber}</div>
        <div class="list-item-secondary">${s.partDescription} — Avail: <strong class="${s.quantity < low ? 'qty-low' : 'qty-ok'}">${s.quantity}</strong></div>
      </div>
      <span class="stock-badge ${catClass(s.stockCategory)}">${normaliseStockCategory(s.stockCategory) || s.stockCategory || '—'}</span>
    </div>
  `).join('') : emptyState('package', 'No stock available');
}

function boSelectStock(id) {
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  txSelectedIds.bookout = id;
  setVal('boFStockNum', s.stockNumber);
  setVal('boFPartNum', s.partNumber);
  setVal('boFPartDesc', s.partDescription);
  setVal('boFSerial', s.serialNumber);
  refreshSerialSelect('boFSerial', s.serialNumber);
  setVal('boFStoreLoc', s.storageLocation);
  setVal('boFTrayBin', s.trayBin);
  txStatusBar('boStatusBar', s, 'bookout');
  renderBookOutList();
}

// Auto-lookup when typing / scanning
function boLookupStock() {
  const num = val('boFStockNum').trim();
  if (!num) { txSelectedIds.bookout = null; txStatusBar('boStatusBar', null); renderBookOutList(); return; }
  const s = DB.stock.find(x => x.stockNumber === num);
  if (s) {
    txSelectedIds.bookout = s.id;
    setVal('boFPartNum', s.partNumber);
    setVal('boFPartDesc', s.partDescription);
    setVal('boFSerial', s.serialNumber);
    refreshSerialSelect('boFSerial', s.serialNumber);
    setVal('boFStoreLoc', s.storageLocation);
    setVal('boFTrayBin', s.trayBin);
    txStatusBar('boStatusBar', s, 'bookout');
  } else {
    txSelectedIds.bookout = null;
    const el = document.getElementById('boStatusBar');
    el.style.display = 'block';
    el.style.background = '#fdf0ef';
    el.style.borderColor = 'var(--danger)';
    el.innerHTML = `<span class="icon-inline" style="color:var(--danger)">${icon('x', 16, '')}<span>Stock number "<strong>${num}</strong>" not found in register.</span></span>`;
  }
  renderBookOutList();
}

// Warn if qty entered exceeds available
function boValidateQty() {
  const item = txSelectedIds.bookout ? DB.stock.find(s => s.id === txSelectedIds.bookout) : null;
  if (!item) return;
  const qty = parseInt(val('boFQty')) || 0;
  if (qty > item.quantity) toast(`Only ${item.quantity} available`, 'warning');
}

function setBookOutMode(mode) {
  bookOutMode = mode;
  document.getElementById('boModeGeneral').classList.toggle('active', mode === 'general');
  document.getElementById('boModeJob').classList.toggle('active', mode === 'job');
  document.getElementById('boModeLabel').textContent = mode === 'job' ? 'Job allocation mode' : 'Production / Service Inventory mode';
  qsa('.bo-job-field').forEach(el => el.style.display = mode === 'job' ? '' : 'none');
}

function submitBookOut() {
  if (!ManageITPerms.canEdit('StockIssuing')) return toast('You do not have permission to book out stock.', 'error');
  UI.clearFormErrors(['boFStockNum', 'boFQty']);
  const stockNum = val('boFStockNum');
  const qty = parseInt(val('boFQty')) || 0;
  if (!stockNum) { UI.setFieldError('boFStockNum', 'Select or enter a stock number'); return toast('Select or enter a Stock Number', 'error'); }
  if (qty < 1) { UI.setFieldError('boFQty', 'Enter a valid quantity'); return toast('Enter a valid quantity', 'error'); }
  updateTxSteps('bo', 3);

  const btn = document.getElementById('boSubmitBtn');
  UI.withButtonLoading(btn, 'Booking out…', async () => {
  let item = txSelectedIds.bookout ? DB.stock.find(s => s.id === txSelectedIds.bookout) : null;
  if (!item) item = DB.stock.find(s => s.stockNumber === stockNum);
  if (!item) { toast('Stock item not found in register', 'error'); throw new Error('not found'); }
  if (item.quantity < qty) { toast(`Insufficient stock — only ${item.quantity} available`, 'error'); throw new Error('insufficient'); }

  const qtyBefore = item.quantity;
  item.quantity -= qty;

  const tx = {
    id: uid(), type: 'Book Out',
    stockItemId: item.id, stockNumber: item.stockNumber,
    partNumber: item.partNumber, partDescription: item.partDescription,
    quantity: qty, qtyBefore, qtyAfter: item.quantity,
    storageLocation: item.storageLocation,
    jobNumber: val('boFJobNum'), jobCategory: val('boFJobCat'),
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

  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Book Out', 'Inventory Transactions',
    `Booked out ${qty} x ${item.stockNumber} (bal: ${qtyBefore} → ${item.quantity})`, item.stockNumber, qty);
  UI.showTxSuccess('boSuccessBanner', `<strong>${UI.esc(item.stockNumber)}</strong> · Remaining <strong>${item.quantity}</strong>`);

  txStatusBar('boStatusBar', item, 'bookout');
  setVal('boFQty', '');
  updateTxSteps('bo', 1);
  renderBookOutList();
  }).catch(err => { if (!['not found', 'insufficient'].includes(err.message)) toast(err.message, 'error'); });
}

// ---- RELOCATION ----
function renderRelocationList() {
  const q = val('relSearch').toLowerCase();
  const items = DB.stock.filter(s =>
    s.quantity > 0 && (!q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q))
  );
  const countEl = document.getElementById('relCount');
  if (countEl) countEl.textContent = items.length + ' records';
  const list = document.getElementById('relList');
  if (!list) return;
  list.innerHTML = items.length ? items.map(s => `
    <div class="list-item ${txSelectedIds.relocation === s.id ? 'selected' : ''}" onclick="relSelectStock('${s.id}')">
      <div class="list-item-info">
        <div class="list-item-primary">${s.stockNumber}</div>
        <div class="list-item-secondary">${s.partDescription} · ${s.storageLocation || '—'} · Qty ${s.quantity}</div>
      </div>
    </div>
  `).join('') : emptyState('store', 'No inventory available to relocate');
}

function relSelectStock(id) {
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  txSelectedIds.relocation = id;
  setVal('relFStockNum', s.stockNumber);
  setVal('relFPartDesc', s.partDescription);
  setVal('relFFromLoc', s.storageLocation);
  setVal('relFFromBin', s.trayBin);
  txStatusBar('relStatusBar', s, 'bookin');
  renderRelocationList();
}

function relLookupStock() {
  const num = val('relFStockNum').trim();
  if (!num) { txSelectedIds.relocation = null; txStatusBar('relStatusBar', null); renderRelocationList(); return; }
  const s = DB.stock.find(x => x.stockNumber === num && x.quantity > 0);
  if (s) {
    txSelectedIds.relocation = s.id;
    setVal('relFPartDesc', s.partDescription);
    setVal('relFFromLoc', s.storageLocation);
    setVal('relFFromBin', s.trayBin);
    txStatusBar('relStatusBar', s, 'bookin');
  } else {
    txSelectedIds.relocation = null;
    txStatusBar('relStatusBar', null);
    toast('Inventory item not found or has zero quantity', 'error');
  }
  renderRelocationList();
}

async function submitRelocation() {
  if (!ManageITPerms.canEdit('StockTransfer')) return toast('You do not have permission to relocate inventory.', 'error');
  const toLoc = val('relFToLoc');
  const qty = parseInt(val('relFQty')) || 0;
  if (!toLoc) return toast('Select a destination location', 'error');
  if (qty < 1) return toast('Enter a valid quantity', 'error');
  let item = txSelectedIds.relocation ? DB.stock.find(s => s.id === txSelectedIds.relocation) : null;
  if (!item) item = DB.stock.find(s => s.stockNumber === val('relFStockNum').trim() && s.quantity > 0);
  if (!item) return toast('Inventory item not found', 'error');
  if (item.quantity < qty) return toast(`Insufficient quantity — only ${item.quantity} available`, 'error');

  const fromLoc = item.storageLocation;
  const fromBin = item.trayBin;
  item.storageLocation = toLoc;
  if (val('relFToBin')) item.trayBin = val('relFToBin');

  const tx = {
    id: uid(), type: 'Relocation',
    stockItemId: item.id, stockNumber: item.stockNumber,
    partDescription: item.partDescription, quantity: qty,
    qtyBefore: item.quantity, qtyAfter: item.quantity,
    storageLocation: toLoc, jobNumber: item.jobNumber || '—',
    transferFrom: `${fromLoc || '—'}${fromBin ? ' / ' + fromBin : ''}`,
    comment: txCommentValue('relFComment'),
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
  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Relocation', 'Inventory Transactions',
    `Relocated ${qty} x ${item.stockNumber} to ${toLoc}`, item.stockNumber, qty);
  toast(`Relocated to ${toLoc}`, 'success');
  setVal('relFQty', ''); setVal('relFToBin', ''); setVal('relFComment', '');
  renderRelocationList();
}

// ---- TRANSFER ----
function renderTransferList() {
  const jobList = document.getElementById('trDestJobList');
  if (jobList) jobList.innerHTML = DB.jobs.map(j => `<option value="${UI.esc(j.jobNumber)}">${UI.esc(j.jobDescription || '')} · ${UI.esc(j.status || '')}</option>`).join('');
  const q = val('trSearch').toLowerCase();
  const items = DB.stock.filter(s =>
    s.quantity > 0 &&
    (!q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q))
  );
  document.getElementById('trCount').textContent = items.length + ' records';
  document.getElementById('trList').innerHTML = items.length ? items.map(s => `
    <div class="list-item ${txSelectedIds.transfer === s.id ? 'selected' : ''}" onclick="trSelectStock('${s.id}')">
      <div class="list-item-avatar" style="font-size:11px">${s.stockNumber.slice(-4)}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${s.stockNumber}${s.jobNumber ? ` <span style="color:var(--blue);font-size:11px">[${s.jobNumber}]</span>` : ''}</div>
        <div class="list-item-secondary">${s.partDescription} — Avail: <strong>${s.quantity}</strong></div>
      </div>
    </div>
  `).join('') : emptyState('package', 'No stock with qty &gt; 0');
}

function trSelectStock(id) {
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  txSelectedIds.transfer = id;
  setVal('trFSource', s.stockNumber);
  setVal('trFPartNum', s.partNumber);
  setVal('trFPartDesc', s.partDescription);
  setVal('trFSerial', s.serialNumber);
  refreshSerialSelect('trFSerial', s.serialNumber);
  setVal('trFJobCat', s.jobCategory);
  txStatusBar('trStatusBar', s, 'bookout');
  renderTransferList();
}

function trLookupStock() {
  const num = val('trFSource').trim();
  if (!num) { txSelectedIds.transfer = null; txStatusBar('trStatusBar', null); renderTransferList(); return; }
  const s = DB.stock.find(x => x.stockNumber === num && x.quantity > 0);
  if (s) {
    txSelectedIds.transfer = s.id;
    setVal('trFPartNum', s.partNumber);
    setVal('trFPartDesc', s.partDescription);
    setVal('trFSerial', s.serialNumber);
    refreshSerialSelect('trFSerial', s.serialNumber);
    setVal('trFJobCat', s.jobCategory);
    txStatusBar('trStatusBar', s, 'bookout');
  } else {
    txSelectedIds.transfer = null;
    const el = document.getElementById('trStatusBar');
    el.style.display = 'block';
    el.style.background = '#fdf0ef';
    el.style.borderColor = 'var(--danger)';
    el.innerHTML = `<span class="icon-inline" style="color:var(--danger)">${icon('x', 16, '')}<span>Stock number "<strong>${num}</strong>" not found or has zero quantity.</span></span>`;
  }
  renderTransferList();
}

function setTransferMode(mode) {
  transferMode = mode;
  document.getElementById('trModeGeneral')?.classList.toggle('active', mode === 'general');
  document.getElementById('trModeJobJob')?.classList.toggle('active', mode === 'jobtojob');
  updateTransferModeLabel();
}

function toggleTransferReverse() {
  transferReverse = !!document.getElementById('trReverseToggle')?.checked;
  updateTransferModeLabel();
}

function updateTransferModeLabel() {
  const el = document.getElementById('trModeLabel');
  if (!el) return;
  if (transferReverse) {
    el.textContent = transferMode === 'jobtojob' ? 'Reverse: Job → Job (return)' : 'Reverse: Job → Inventory';
  } else if (transferMode === 'jobtojob') {
    el.textContent = 'Job → Job allocation';
  } else {
    el.textContent = 'Inventory → Job allocation';
  }
}

async function submitTransfer() {
  if (transferReverse) return submitReverseTransfer();
  if (!ManageITPerms.canEdit('StockTransfer')) return toast('You do not have permission to transfer stock.', 'error');
  const comment = requireTransferComment();
  if (!comment) return;
  const destJob = val('trFDestJob').trim();
  const qty = parseInt(val('trFQty')) || 0;
  if (qty < 1) return toast('Enter a valid quantity to transfer', 'error');
  if (!destJob) return toast('Enter a destination job number', 'error');

  // Get source item by bound ID first, fallback to stock number
  let srcItem = txSelectedIds.transfer ? DB.stock.find(s => s.id === txSelectedIds.transfer) : null;
  if (!srcItem) srcItem = DB.stock.find(s => s.stockNumber === val('trFSource').trim() && s.quantity > 0);
  if (!srcItem) return toast('Source stock item not found or has no stock', 'error');
  if (srcItem.quantity < qty) return toast(`Insufficient stock — only ${srcItem.quantity} available`, 'error');

  const srcQtyBefore = srcItem.quantity;
  srcItem.quantity -= qty;

  // Find or create destination:
  // Match: same stockNumber + same jobNumber, OR same partNumber + same jobNumber
  let destItem = DB.stock.find(s =>
    s.id !== srcItem.id &&
    s.stockNumber === srcItem.stockNumber &&
    s.jobNumber === destJob
  ) || DB.stock.find(s =>
    s.id !== srcItem.id &&
    s.partNumber === srcItem.partNumber && s.partNumber &&
    s.jobNumber === destJob
  );

  const destQtyBefore = destItem ? destItem.quantity : 0;
  let destIsNew = false;

  if (destItem) {
    destItem.quantity += qty;
  } else {
    destIsNew = true;
    // Create allocated stock entry at destination job
    destItem = {
      id: uid(),
      stockNumber: srcItem.stockNumber,
      partNumber: srcItem.partNumber,
      partDescription: srcItem.partDescription,
      serialNumber: srcItem.serialNumber,
      quantity: qty,
      stockCategory: normaliseStockCategory(srcItem.stockCategory) || 'Production Inventory',
      storageLocation: srcItem.storageLocation,
      trayBin: srcItem.trayBin,
      poNumber: srcItem.poNumber,
      jobNumber: destJob,
      jobCategory: val('trFJobCat') || srcItem.jobCategory,
      createdAt: new Date().toISOString()
    };
    DB.stock.push(destItem);
  }

  const txRef = uid();
  const txOut = {
    id: uid(), linkedRef: txRef, type: 'Transfer OUT',
    stockItemId: srcItem.id, stockNumber: srcItem.stockNumber,
    partNumber: srcItem.partNumber, partDescription: srcItem.partDescription,
    quantity: qty, qtyBefore: srcQtyBefore, qtyAfter: srcItem.quantity,
    storageLocation: srcItem.storageLocation, jobNumber: srcItem.jobNumber || '—',
    transferTo: destJob, comment,
    userName: currentUser.firstName + ' ' + currentUser.lastName,
    timestamp: new Date().toISOString()
  };
  const txIn = {
    id: uid(), linkedRef: txRef, type: 'Transfer IN',
    stockItemId: destItem.id, stockNumber: destItem.stockNumber,
    partNumber: destItem.partNumber, partDescription: destItem.partDescription,
    quantity: qty, qtyBefore: destQtyBefore, qtyAfter: destItem.quantity,
    storageLocation: destItem.storageLocation, jobNumber: destJob,
    transferFrom: srcItem.jobNumber || srcItem.stockNumber, comment,
    userName: currentUser.firstName + ' ' + currentUser.lastName,
    timestamp: new Date().toISOString()
  };

  if (isApiMode()) {
    await persistStockItem(srcItem, false);
    await persistStockItem(destItem, destIsNew);
    await persistTransaction(txOut);
    await persistTransaction(txIn);
    DB.transactions.unshift(txIn, txOut);
    DB.cacheLocal();
  } else {
    DB.transactions.unshift(txOut, txIn);
    DB.save();
  }

  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Transfer', 'Inventory Transactions',
    `Transferred ${qty} x ${srcItem.stockNumber} → job ${destJob} (src bal: ${srcQtyBefore}→${srcItem.quantity})`,
    srcItem.stockNumber, qty);
  toast(`Transferred ${qty} x ${srcItem.stockNumber} to job ${destJob}`, 'success');

  txStatusBar('trStatusBar', srcItem, 'bookout');
  setVal('trFQty', ''); setVal('trFComment', '');
  renderTransferList();
}

async function submitReverseTransfer() {
  if (!ManageITPerms.canEdit('StockTransfer')) return toast('You do not have permission to transfer inventory.', 'error');
  const comment = requireTransferComment();
  if (!comment) return;
  const qty = parseInt(val('trFQty')) || 0;
  if (qty < 1) return toast('Enter a valid quantity to transfer', 'error');

  let srcItem = txSelectedIds.transfer ? DB.stock.find(s => s.id === txSelectedIds.transfer) : null;
  if (!srcItem) srcItem = DB.stock.find(s => s.stockNumber === val('trFSource').trim() && s.quantity > 0);
  if (!srcItem) return toast('Source inventory item not found', 'error');
  if (!srcItem.jobNumber && transferMode === 'general') return toast('Reverse transfer requires job-allocated source inventory', 'error');
  if (srcItem.quantity < qty) return toast(`Insufficient quantity — only ${srcItem.quantity} available`, 'error');
  const destJob = val('trFDestJob').trim();
  if (transferMode === 'jobtojob' && !destJob) return toast('Enter a destination job number', 'error');

  const srcQtyBefore = srcItem.quantity;
  srcItem.quantity -= qty;

  let destItem;
  if (transferMode === 'jobtojob') {
    destItem = DB.stock.find(s => s.id !== srcItem.id && s.stockNumber === srcItem.stockNumber && s.jobNumber === destJob);
    if (destItem) destItem.quantity += qty;
    else {
      destItem = { ...srcItem, id: uid(), quantity: qty, jobNumber: destJob, createdAt: new Date().toISOString() };
      DB.stock.push(destItem);
    }
  } else {
    destItem = DB.stock.find(s =>
      s.id !== srcItem.id && s.stockNumber === srcItem.stockNumber &&
      (!s.jobNumber || s.jobNumber === '') && isActiveStockCategory(s.stockCategory)
    );
    if (destItem) {
      destItem.quantity += qty;
    } else {
      destItem = {
        id: uid(), stockNumber: srcItem.stockNumber, partNumber: srcItem.partNumber,
        partDescription: srcItem.partDescription, serialNumber: srcItem.serialNumber,
        quantity: qty, stockCategory: normaliseStockCategory(srcItem.stockCategory) || 'Production Inventory',
        storageLocation: srcItem.storageLocation, trayBin: srcItem.trayBin,
        poNumber: srcItem.poNumber, jobNumber: '', jobCategory: '',
        createdAt: new Date().toISOString()
      };
      DB.stock.push(destItem);
    }
  }

  const tx = {
    id: uid(), type: 'Transfer (Reverse)',
    stockItemId: srcItem.id, stockNumber: srcItem.stockNumber,
    partDescription: srcItem.partDescription, quantity: qty,
    qtyBefore: srcQtyBefore, qtyAfter: srcItem.quantity,
    storageLocation: destItem.storageLocation, jobNumber: destItem.jobNumber || '—',
    transferFrom: srcItem.jobNumber || srcItem.stockNumber, comment,
    userName: currentUser.firstName + ' ' + currentUser.lastName,
    timestamp: new Date().toISOString()
  };

  if (isApiMode()) {
    await persistStockItem(srcItem, false);
    await persistStockItem(destItem, false);
    await persistTransaction(tx);
    DB.transactions.unshift(tx);
    DB.cacheLocal();
  } else {
    DB.transactions.unshift(tx);
    DB.save();
  }
  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Transfer (Reverse)', 'Inventory Transactions',
    `Returned ${qty} x ${srcItem.stockNumber} from job to inventory`, srcItem.stockNumber, qty);
  toast(`Reverse transfer complete — ${qty} x ${srcItem.stockNumber}`, 'success');
  setVal('trFQty', ''); setVal('trFComment', '');
  renderTransferList();
}

// ---- ADJUSTMENT ----
function renderAdjustmentList() {
  const q = val('adjSearch').toLowerCase();
  const items = DB.stock.filter(s =>
    !q || s.stockNumber.toLowerCase().includes(q) || s.partDescription.toLowerCase().includes(q)
  );
  const countEl = document.getElementById('adjCount');
  if (countEl) countEl.textContent = items.length + ' records';
  const list = document.getElementById('adjList');
  if (!list) return;
  list.innerHTML = items.length ? items.map(s => `
    <div class="list-item ${txSelectedIds.adjustment === s.id ? 'selected' : ''}" onclick="adjSelectStock('${s.id}')">
      <div class="list-item-info">
        <div class="list-item-primary">${s.stockNumber}</div>
        <div class="list-item-secondary">${s.partDescription} · Qty ${s.quantity}</div>
      </div>
    </div>
  `).join('') : emptyState('edit', 'No inventory items found');
}

function adjSelectStock(id) {
  const s = DB.stock.find(x => x.id === id);
  if (!s) return;
  txSelectedIds.adjustment = id;
  setVal('adjFStockNum', s.stockNumber);
  setVal('adjFPartDesc', s.partDescription);
  setVal('adjFCurrentQty', String(s.quantity));
  setVal('adjFNewQty', String(s.quantity));
  updateAdjustmentPreview();
  txStatusBar('adjStatusBar', s, 'bookin');
  renderAdjustmentList();
}

function adjLookupStock() {
  const num = val('adjFStockNum').trim();
  if (!num) {
    txSelectedIds.adjustment = null;
    txStatusBar('adjStatusBar', null);
    setVal('adjFPartDesc', ''); setVal('adjFCurrentQty', ''); setVal('adjFNewQty', ''); setVal('adjFVariance', '');
    renderAdjustmentList();
    return;
  }
  const s = DB.stock.find(x => x.stockNumber === num);
  if (s) {
    txSelectedIds.adjustment = s.id;
    setVal('adjFPartDesc', s.partDescription);
    setVal('adjFCurrentQty', String(s.quantity));
    setVal('adjFNewQty', String(s.quantity));
    updateAdjustmentPreview();
    txStatusBar('adjStatusBar', s, 'bookin');
  } else {
    txSelectedIds.adjustment = null;
    txStatusBar('adjStatusBar', null);
    toast('Inventory item not found', 'error');
  }
  renderAdjustmentList();
}

function updateAdjustmentPreview() {
  const current = parseInt(val('adjFCurrentQty')) || 0;
  const next = val('adjFNewQty') === '' ? null : parseInt(val('adjFNewQty'));
  if (next == null || Number.isNaN(next)) {
    setVal('adjFVariance', '—');
    return;
  }
  const diff = next - current;
  setVal('adjFVariance', diff === 0 ? 'No change' : `${diff > 0 ? '+' : ''}${diff}`);
}

async function submitAdjustment() {
  if (!ManageITPerms.canView('StockAdjustments')) return toast('You do not have permission for inventory adjustments.', 'error');
  UI.clearFormErrors(['adjFStockNum', 'adjFNewQty']);
  const stockNum = val('adjFStockNum').trim();
  const newQty = parseInt(val('adjFNewQty'));
  if (!stockNum) { UI.setFieldError('adjFStockNum', 'Select or enter an inventory number'); return toast('Enter an inventory number', 'error'); }
  if (Number.isNaN(newQty) || newQty < 0) { UI.setFieldError('adjFNewQty', 'Enter a valid quantity'); return toast('Enter a valid new quantity', 'error'); }

  let item = txSelectedIds.adjustment ? DB.stock.find(s => s.id === txSelectedIds.adjustment) : null;
  if (!item) item = DB.stock.find(s => s.stockNumber === stockNum);
  if (!item) return toast('Inventory item not found', 'error');

  const qtyBefore = item.quantity;
  const diff = newQty - qtyBefore;
  if (diff === 0) return toast('New quantity matches current quantity — no adjustment needed', 'warning');

  const comment = txCommentValue('adjFComment');
  const description = comment || `Inventory adjustment ${item.stockNumber}: ${diff > 0 ? '+' : ''}${diff}`;

  if (ManageITPerms.isRequestOnly('StockAdjustments')) {
    submitPendingApproval({
      type: 'Adjustment',
      stockNumber: item.stockNumber,
      description,
      quantityChange: diff,
      payload: { stockId: item.id, physicalQty: newQty, stockNumber: item.stockNumber, comment }
    });
    setVal('adjFComment', '');
    return;
  }
  if (!ManageITPerms.canEdit('StockAdjustments') && !ManageITPerms.canFull('StockAdjustments')) {
    return toast('You cannot apply adjustments directly.', 'error');
  }

  item.quantity = newQty;
  const tx = {
    id: uid(), type: 'Adjustment',
    stockItemId: item.id, stockNumber: item.stockNumber,
    partDescription: item.partDescription, quantity: Math.abs(diff),
    qtyBefore, qtyAfter: newQty,
    storageLocation: item.storageLocation, comment,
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

  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Adjustment', 'Inventory Transactions',
    `Adjusted ${item.stockNumber} by ${diff > 0 ? '+' : ''}${diff} (${qtyBefore} → ${newQty})`, item.stockNumber, diff);
  toast(`Adjusted ${item.stockNumber} (${diff > 0 ? '+' : ''}${diff})`, 'success');
  setVal('adjFCurrentQty', String(newQty));
  setVal('adjFNewQty', String(newQty));
  setVal('adjFVariance', 'No change');
  setVal('adjFComment', '');
  txStatusBar('adjStatusBar', item, 'bookin');
  renderAdjustmentList();
}

function renderTxHistory() {
  const q = val('txHistSearch').toLowerCase();
  const tf = val('txHistTypeFilter');
  const items = DB.transactions.filter(t =>
    (!q || t.stockNumber?.toLowerCase().includes(q) || t.userName?.toLowerCase().includes(q) || t.jobNumber?.toLowerCase().includes(q) || t.comment?.toLowerCase().includes(q)) &&
    (!tf || t.type === tf || t.type.startsWith(tf) || (tf === 'Receipt' && t.type === 'Book In') || (tf === 'Transfer' && t.type.startsWith('Transfer')) || (tf === 'Adjustment' && t.type === 'Adjustment'))
  );
  const body = document.getElementById('txHistoryBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="12">No transactions found</td></tr>';
    return;
  }
  const displayType = t => t.type === 'Book In' ? 'Receipt' : invLabel(t.type);
  const typeColor = t => ({
    'Receipt': 'badge-active', 'Book In': 'badge-active', 'Book Out': 'badge-inactive',
    'Relocation': 'badge-user', 'Transfer IN': 'badge-user', 'Transfer OUT': 'badge-inactive',
    'Transfer (Reverse)': 'badge-user', Transfer: 'badge-user', Adjustment: 'badge-user'
  }[t] || 'badge-user');
  body.innerHTML = items.map(t => `
    <tr>
      <td style="white-space:nowrap">${fmtDateTime(t.timestamp)}</td>
      <td><span class="list-item-badge ${typeColor(t.type)}">${displayType(t)}</span></td>
      <td><strong>${t.stockNumber || '—'}</strong></td>
      <td>${t.partDescription || '—'}</td>
      <td><strong style="color:${txQtyColor(t)}">${txQtyDisplay(t)}</strong></td>
      <td style="color:var(--text-muted)">${t.qtyBefore ?? '—'}</td>
      <td><strong>${t.qtyAfter ?? '—'}</strong></td>
      <td>${t.storageLocation || '—'}</td>
      <td>${t.jobNumber || '—'}</td>
      <td style="max-width:180px;white-space:normal">${UI.esc(t.comment || '—')}</td>
      <td>${t.userName}</td>
      <td>${t.stockItemId ? `<button class="btn btn-outline btn-sm" onclick="viewStockRegister('${t.stockItemId}')" title="Register">${icon('history', 14, '')}</button>` : ''}</td>
    </tr>
  `).join('');
}

