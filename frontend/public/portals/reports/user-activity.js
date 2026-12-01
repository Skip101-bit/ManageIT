/* =============================================
 * ManageIT — Reports / User Activity
 * renderActivityTable
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// ACTIVITY / WORK ACTIVITY TABLES
// ============================================
function renderActivityTable() {
  const q = val('activitySearch').toLowerCase();
  const items = DB.activity.filter(a => !q || a.userName.toLowerCase().includes(q) || a.actionPerformed.toLowerCase().includes(q) || a.activityDescription.toLowerCase().includes(q));
  const body = document.getElementById('activityTableBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="5">No activity records</td></tr>';
    return;
  }
  body.innerHTML = items.map(a => `
    <tr>
      <td>${fmtDateTime(a.timestamp)}</td>
      <td>${a.userName}</td>
      <td>${a.actionPerformed}</td>
      <td>${a.screenVisited}</td>
      <td>${a.activityDescription}</td>
    </tr>
  `).join('');
}

