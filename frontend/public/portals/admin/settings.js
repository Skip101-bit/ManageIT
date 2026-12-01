/* =============================================
 * ManageIT — Admin / System Settings
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// SETTINGS
// ============================================
async function saveSetting(key, value) {
  DB.settings[key] = value;
  if (isApiMode()) {
    try {
      const updated = await ManageITApi.updateSettings(DB.settings);
      DB.settings = updated;
      DB.cacheLocal();
    } catch (err) {
      DB.save();
      return toast(err.message || 'Failed to save setting to SQL', 'error');
    }
  } else {
    DB.save();
  }
  toast('Setting saved', 'success');
}

function resetToDemo() {
  localStorage.clear();
  DB.users = []; DB.jobs = []; DB.stock = []; DB.activity = [];
  DB.transactions = []; DB.storageLocations = []; DB.audits = []; DB.reconciliations = [];
  DB.assets = []; DB.assetMaintenance = [];
  DB.settings = {};
  DB.seed();
  toast('Demo data restored', 'success');
  refreshPage(qs('.page.active')?.id?.replace('page-','') || 'dashboard');
}

