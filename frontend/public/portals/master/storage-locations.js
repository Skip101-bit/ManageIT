/* =============================================
 * ManageIT — Master / Storage Locations
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// STORAGE LOCATIONS
// ============================================
function renderStorageList() {
  const q = val('storageSearch').toLowerCase();
  const items = DB.storageLocations.filter(s => !q || s.name.toLowerCase().includes(q));
  document.getElementById('storageCount').textContent = items.length + ' records';
  const list = document.getElementById('storageList');
  if (!items.length) {
    list.innerHTML = emptyState('store', 'No locations found');
    return;
  }
  list.innerHTML = items.map(s => `
    <div class="list-item ${selectedStorageId === s.id ? 'selected' : ''}" onclick="selectStorage('${s.id}')">
      <div class="list-item-avatar list-item-avatar-icon">${icon('store', 18, '')}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${s.name}</div>
        <div class="list-item-secondary">${s.building || s.type || '—'}</div>
      </div>
    </div>
  `).join('');
}

function selectStorage(id) {
  selectedStorageId = id;
  const s = DB.storageLocations.find(x => x.id === id);
  if (!s) return;
  show(document.getElementById('storageFormContent'));
  hide(document.getElementById('storageFormEmpty'));
  document.getElementById('storageFormTitle').textContent = 'Edit Location';
  document.getElementById('storageFormBadge').textContent = 'EDIT';
  document.getElementById('storageFormBadge').className = 'form-mode-badge edit';
  setVal('fStorageName', s.name);
  setVal('fStorageDesc', s.description);
  setVal('fStorageBuilding', s.building);
  setVal('fStorageType', s.type);
  show(document.getElementById('storageDeleteBtn'));
  renderStorageList();
}

function storageForm() {
  selectedStorageId = null;
  show(document.getElementById('storageFormContent'));
  hide(document.getElementById('storageFormEmpty'));
  document.getElementById('storageFormTitle').textContent = 'Add Location';
  document.getElementById('storageFormBadge').textContent = 'NEW';
  document.getElementById('storageFormBadge').className = 'form-mode-badge add';
  ['fStorageName','fStorageDesc','fStorageBuilding'].forEach(id => setVal(id,''));
  setVal('fStorageType','');
  hide(document.getElementById('storageDeleteBtn'));
  renderStorageList();
}

function storageFormClear() {
  selectedStorageId = null;
  hide(document.getElementById('storageFormContent'));
  show(document.getElementById('storageFormEmpty'));
  renderStorageList();
}

function saveStorage() {
  const name = val('fStorageName');
  if (!name) return toast('Enter a location name', 'error');
  const data = { name, description: val('fStorageDesc'), building: val('fStorageBuilding'), type: val('fStorageType') || 'Other' };

  UI.withButtonLoading(document.getElementById('storageSaveBtn'), 'Saving…', async () => {
    if (isApiMode()) {
      if (selectedStorageId && isServerId(selectedStorageId)) {
        const updated = await ManageITApi.updateStorageLocation(selectedStorageId, data);
        const idx = DB.storageLocations.findIndex(s => s.id === selectedStorageId);
        if (idx >= 0) DB.storageLocations[idx] = updated;
        toast('Location updated', 'success');
      } else {
        const created = await ManageITApi.createStorageLocation(data);
        DB.storageLocations.push(created);
        toast('Location added', 'success');
      }
      DB.cacheLocal();
    } else if (selectedStorageId) {
      const idx = DB.storageLocations.findIndex(s => s.id === selectedStorageId);
      DB.storageLocations[idx] = { ...DB.storageLocations[idx], ...data };
      DB.save();
      toast('Location updated', 'success');
    } else {
      DB.storageLocations.push({ id: uid(), ...data });
      DB.save();
      toast('Location added', 'success');
    }
    refreshStorageSelects();
    renderStorageList();
  }).catch(err => toast(err.message || 'Failed to save location', 'error'));
}

function deleteStorageConfirm() {
  const s = DB.storageLocations.find(x => x.id === selectedStorageId);
  if (!s) return;
  confirm(
    'Delete Storage Location',
    `Are you sure you want to delete "${s.name}"? Inventory items linked to this location will keep the name until reassigned. This cannot be undone.`,
    'Delete',
    'btn-danger',
    async () => {
    if (isApiMode() && isServerId(selectedStorageId)) {
      try {
        await ManageITApi.deleteStorageLocation(selectedStorageId);
        DB.storageLocations = DB.storageLocations.filter(x => x.id !== selectedStorageId);
        DB.cacheLocal();
        selectedStorageId = null;
        storageFormClear();
        refreshStorageSelects();
        toast('Location deleted', 'success');
        return;
      } catch (err) {
        toast(err.message || 'Failed to delete location', 'error');
        return;
      }
    }
    DB.storageLocations = DB.storageLocations.filter(x => x.id !== selectedStorageId);
    DB.save(); selectedStorageId = null; storageFormClear();
    refreshStorageSelects(); toast('Location deleted', 'success');
    });
}

