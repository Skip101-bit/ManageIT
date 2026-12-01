/* =============================================
 * ManageIT — Stock-IT / Low-stock alerts
 * Shared by Stock-IT home + Reports dashboard
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function renderLowStockAlerts() {
  const lowThreshold = DB.settings.lowStockThreshold || 5;
  const lowItems = DB.stock.filter(s => stockQty(s) > 0 && stockQty(s) < lowThreshold);
  const outItems = DB.stock.filter(s => stockQty(s) <= 0);
  const count = lowItems.length + outItems.length;
  const desc = count
    ? `${lowItems.length} low inventory · ${outItems.length} out of inventory (threshold: ${lowThreshold})`
    : '';

  ['homeLowStockAlert', 'dashboardLowStockAlert'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
      el.classList.remove('hidden');
      const titleEl = el.querySelector('[id$="LowStockTitle"]');
      const descEl = el.querySelector('[id$="LowStockDesc"]');
      if (titleEl) titleEl.textContent = `${count} item${count > 1 ? 's' : ''} need attention`;
      if (descEl) descEl.textContent = desc;
    } else {
      el.classList.add('hidden');
    }
  });
  if (count > 0 && typeof hydrateIcons === 'function') {
    hydrateIcons(document.getElementById('homeLowStockAlert'));
  }
}

