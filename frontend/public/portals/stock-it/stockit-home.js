/* =============================================
 * ManageIT — Stock-IT / Home
 * renderStockITHome / renderHome
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function renderStockITHome() {
  renderLowStockAlerts();
  const dateEl = document.getElementById('stockitHomeDate');
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }
  if (typeof hydrateIcons === 'function') hydrateIcons(document.getElementById('page-stockithome'));
}

function renderHome() { renderStockITHome(); }

