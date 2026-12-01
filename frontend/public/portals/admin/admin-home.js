/* =============================================
 * ManageIT — Admin / Admin Home
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// ADMIN HOME
// ============================================
function renderAdminHome() {
  document.getElementById('adminStatUsers').textContent = DB.users.length;
  document.getElementById('adminStatActiveUsers').textContent = DB.users.filter(u => u.status === 'Active').length;
  document.getElementById('adminStatActivity').textContent = DB.activity.length;
  const dateEl = document.getElementById('adminHomeDate');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  if (typeof hydrateIcons === 'function') hydrateIcons(document.getElementById('page-adminhome'));
}

