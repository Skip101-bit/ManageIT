/* =============================================
 * ManageIT — Stock-IT / Allocated Inventory
 * jobstock
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// JOB SPECIFIC STOCK TABLE
// ============================================
function renderJobStockTable() {
  const q = val('jobStockSearch').toLowerCase();
  const jobF = val('jobStockJobFilter');

  // Populate job filter
  const jf = document.getElementById('jobStockJobFilter');
  const curVal = jf.value;
  const jobsByNumber = new Map(DB.jobs.map(j => [j.jobNumber, j]));
  const filterJobs = [...new Set(DB.jobs.map(j => j.jobNumber)
    .concat(DB.stock.map(s => (s.jobNumber || '').trim()).filter(Boolean)))];
  jf.innerHTML = '<option value="">All Jobs</option>' + filterJobs.map(n => `<option value="${UI.esc(n)}">${UI.esc(n)}${jobsByNumber.has(n) ? '' : ' (not in Job Management)'}</option>`).join('');
  jf.value = curVal;

  let items = DB.stock.filter(s => s.jobNumber && s.jobNumber.trim() &&
    (!q || s.stockNumber.toLowerCase().includes(q) || (s.partDescription || '').toLowerCase().includes(q) || s.jobNumber.toLowerCase().includes(q)) &&
    (!jobF || s.jobNumber === jobF)
  );
  const body = document.getElementById('jobStockTableBody');
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="9">No allocated inventory found</td></tr>';
    return;
  }
  const statusBadge = job => {
    if (!job) return '<span class="list-item-badge badge-inactive" title="This job number is not on Job Management (Master portal)">Not in Job Management</span>';
    const cls = { Active: 'badge-active', 'On Hold': 'badge-user', Completed: 'badge-admin', Cancelled: 'badge-inactive' }[job.status] || 'badge-inactive';
    return `<span class="list-item-badge ${cls}">${UI.esc(job.status || '—')}</span>`;
  };
  body.innerHTML = items.map(s => {
    const job = jobsByNumber.get(s.jobNumber);
    return `
    <tr>
      <td><strong>${UI.esc(s.stockNumber)}</strong></td>
      <td>${UI.esc(s.partNumber || '—')}</td>
      <td>${UI.esc(s.partDescription || '—')}</td>
      <td><span class="list-item-badge badge-user">${UI.esc(s.jobNumber)}</span></td>
      <td>${statusBadge(job)}</td>
      <td>${UI.esc((job && job.jobType) || s.jobCategory || '—')}</td>
      <td class="${s.quantity < (DB.settings.lowStockThreshold||5) ? 'qty-low' : 'qty-ok'}">${s.quantity}</td>
      <td>${UI.esc(s.storageLocation || '—')}</td>
      <td>${UI.esc(s.trayBin || '—')}</td>
    </tr>`;
  }).join('');
}

