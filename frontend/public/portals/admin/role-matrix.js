/* =============================================
 * ManageIT — Admin / Role Permissions
 * permLevelBadge + renderRoleMatrix
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

function permLevelBadge(level) {
  const map = {
    Full: { cls: 'perm-full', label: 'Full' },
    View: { cls: 'perm-view', label: 'View' },
    CreateEdit: { cls: 'perm-edit', label: 'Edit' },
    Approve: { cls: 'perm-approve', label: 'Approve' },
    Request: { cls: 'perm-request', label: 'Request' },
    None: { cls: 'perm-none', label: 'None' }
  };
  const m = map[level] || { cls: 'perm-none', label: level || 'None' };
  return `<span class="perm-badge ${m.cls}">${m.label}</span>`;
}

function renderRoleMatrix() {
  const body = document.getElementById('roleMatrixBody');
  if (!body) return;
  const roles = ['admin', 'stockCapturer', 'approver', 'storeManager', 'auditor', 'viewer'];
  const labels = roles.map(r => ManageITPerms.ROLE_LABELS[r]);
  const functions = Object.keys(ManageITPerms.MATRIX.admin);

  body.innerHTML = functions.map(fn => {
    const display = fn.replace(/([A-Z])/g, ' $1').trim();
    const cells = roles.map(r => {
      const l = ManageITPerms.MATRIX[r][fn] || 'None';
      return `<td title="${l}">${permLevelBadge(l)}</td>`;
    }).join('');
    return `<tr><td><strong>${display}</strong></td>${cells}</tr>`;
  }).join('');

  const head = document.getElementById('roleMatrixHead');
  if (head) head.innerHTML = `<tr><th>Function</th>${labels.map(l => `<th>${l}</th>`).join('')}</tr>`;
}

