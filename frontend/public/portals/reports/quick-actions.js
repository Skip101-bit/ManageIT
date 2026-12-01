/* =============================================
 * ManageIT — Reports / Quick Actions
 * UI is in index.html; shortcuts call enterPortal(...).
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// No dedicated render function historically — hydrate icons when opened.
function renderQuickActions() {
  if (typeof hydrateIcons === 'function') hydrateIcons(document.getElementById('page-quickactions'));
}
