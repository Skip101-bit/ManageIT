/* =============================================
 * ManageIT — Master / Master Home
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// MASTER HOME
// ============================================
function renderMasterHome() {
  document.getElementById('masterStatJobs').textContent = DB.jobs.length;
  document.getElementById('masterStatStock').textContent = DB.stock.length;
  document.getElementById('masterStatStorage').textContent = DB.storageLocations.length || DEFAULT_STORAGE_LOCATIONS.length;
  document.getElementById('masterStatAssets').textContent = (DB.assets || []).length;
  document.getElementById('masterStatProducts').textContent = (DB.products || []).length;
  const dateEl = document.getElementById('masterHomeDate');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  if (typeof hydrateIcons === 'function') hydrateIcons(document.getElementById('page-masterhome'));
}

