/* =============================================
 * ManageIT — Reports / Work Activity
 * renderWorkActivityTable
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function renderWorkActivityTable() {
  const q = val('workActivitySearch').toLowerCase();
  const items = DB.activity.filter(a => !a.actionPerformed.includes('Login') && !a.actionPerformed.includes('Logout') &&
    (!q || a.userName.toLowerCase().includes(q) || a.actionPerformed.toLowerCase().includes(q) || a.stockNumber?.toLowerCase().includes(q))
  );
  const body = document.getElementById('workActivityTableBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="6">No work activity</td></tr>';
    return;
  }
  body.innerHTML = items.map(a => `
    <tr>
      <td>${fmtDateTime(a.timestamp)}</td>
      <td>${a.userName}</td>
      <td>${a.actionPerformed}</td>
      <td>${a.stockNumber || '—'}</td>
      <td>${a.activityDescription}</td>
      <td>${a.quantity || '—'}</td>
    </tr>
  `).join('');
}

