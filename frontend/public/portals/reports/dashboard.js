/* =============================================
 * ManageIT — Reports / Dashboard
 * toggleActivityFeed + renderDashboard
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function toggleActivityFeed() {
  UI.activityExpanded = !UI.activityExpanded;
  const btn = document.getElementById('activityShowMoreBtn');
  if (btn) btn.textContent = UI.activityExpanded ? 'Show less activity' : 'Show more activity';
  renderDashboard();
}

function renderDashboard() {
  const lowThreshold = DB.settings.lowStockThreshold || 5;
  document.getElementById('statTotalStock').textContent = DB.stock.length;
  document.getElementById('statLowStock').textContent = DB.stock.filter(s => stockQty(s) > 0 && stockQty(s) < lowThreshold).length;
  const lowLabel = document.getElementById('statLowStockLabel');
  if (lowLabel) lowLabel.textContent = `Low Inventory Alerts (<${lowThreshold})`;
  document.getElementById('statActiveJobs').textContent = DB.jobs.filter(j => j.status === 'Active').length;
  document.getElementById('statTotalUsers').textContent = DB.users.length;
  document.getElementById('statOutOfStock').textContent = DB.stock.filter(s => stockQty(s) <= 0).length;
  document.getElementById('statStorageLocations').textContent = DB.storageLocations.length || DEFAULT_STORAGE_LOCATIONS.length;
  renderLowStockAlerts();

  const feed = document.getElementById('activityFeed'); activityFeed.innerHTML = '';
  const limit = UI.activityExpanded ? 50 : UI.activityLimit;
  const items = DB.activity.slice(0, limit);
  const meta = document.getElementById('activityFeedMeta');
  if (meta) meta.textContent = UI.activityExpanded ? `Showing ${items.length} events` : 'Last 10 events';
  const moreWrap = document.getElementById('activityShowMoreWrap');
  if (moreWrap) moreWrap.classList.toggle('hidden', DB.activity.length <= UI.activityLimit);

  if (!items.length) {
    feed.innerHTML = emptyState('inbox', 'No activity yet');
    return;
  }
  const dotClass = a => {
    const t = a.actionPerformed.toLowerCase();
    if (t.includes('login')) return 'login';
    if (t.includes('add') || t.includes('book in') || t.includes('create')) return 'add';
    if (t.includes('edit') || t.includes('update') || t.includes('transfer')) return 'edit';
    if (t.includes('delete') || t.includes('book out')) return 'delete';
    return 'default';
  };
  const actionIcon = a => {
    const t = a.actionPerformed.toLowerCase();
    if (t.includes('login')) return icon('key', 16, '');
    if (t.includes('book in')) return icon('download', 16, '');
    if (t.includes('book out')) return icon('upload', 16, '');
    if (t.includes('transfer')) return icon('refresh', 16, '');
    if (t.includes('add') || t.includes('create')) return icon('plus', 16, '');
    if (t.includes('delete')) return icon('trash', 16, '');
    if (t.includes('edit') || t.includes('update')) return icon('edit', 16, '');
    return icon('pin', 16, '');
  };
  feed.innerHTML = items.map(a => `
    <div class="activity-item">
      <div class="activity-dot ${dotClass(a)}" aria-hidden="true">${actionIcon(a)}</div>
      <div class="activity-info">
        <div class="activity-title">${UI.esc(a.userName)} — ${UI.esc(a.actionPerformed)}</div>
        <div class="activity-desc">${UI.esc(a.activityDescription)}</div>
      </div>
      <div class="activity-time">
        <div class="activity-time-relative">${UI.formatRelativeTime(a.timestamp)}</div>
        <div style="font-size:10px;color:var(--text-light)">${fmtDateTime(a.timestamp)}</div>
      </div>
    </div>
  `).join('');
}

