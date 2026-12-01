/* =============================================
 * ManageIT — Admin / User Management
 * users / add-edit user
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// USER MANAGEMENT
// ============================================
function renderUserMgmtTable() {
  renderAdminUsersTable('userMgmtSearch', 'userMgmtRoleFilter', 'userMgmtTableBody');
}

function renderAdminUsersTable(searchId = 'adminUserSearch', roleId = null, bodyId = 'adminUsersTableBody') {
  const q = val(searchId).toLowerCase();
  const rf = roleId ? val(roleId) : '';
  let items = DB.users.filter(u =>
    (!q || u.firstName.toLowerCase().includes(q) || u.lastName.toLowerCase().includes(q) || u.salNumber.includes(q)) &&
    (!rf || u.role === rf)
  );
  const body = document.getElementById(bodyId);
  if (!body) return;
  if (!items.length) {
    body.innerHTML = '<tr class="table-empty"><td colspan="7">No users found</td></tr>';
    return;
  }
  body.innerHTML = items.map(u => `
    <tr>
      <td><strong>${u.salNumber}</strong></td>
      <td>${u.firstName} ${u.lastName}</td>
      <td><span class="list-item-badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}">${roleLabel(u.role)}</span></td>
      <td><span class="list-item-badge ${u.status === 'Active' ? 'badge-active' : 'badge-inactive'}">${u.status}</span></td>
      <td><span class="list-item-badge ${u.canAccessLms ? 'badge-active' : 'badge-inactive'}">${u.canAccessLms ? 'Yes' : 'No'}</span></td>
      <td>${fmtDate(u.createdAt)}</td>
      <td>
        <button class="btn btn-sm btn-outline" onclick="editUser('${u.id}')">Edit</button>
        ${u.id !== currentUser?.id ? `<button class="btn btn-sm btn-danger" style="margin-left:4px" onclick="deleteUserDirect('${u.id}')">Del</button>` : ''}
      </td>
    </tr>
  `).join('');
}

function editUser(id) {
  navTo('adduser');
  setTimeout(() => { selectUser(id); }, 50);
}

function deleteUserDirect(id) {
  const u = DB.users.find(x => x.id === id);
  if (!u) return;
  if (u.id === currentUser?.id) return toast('You cannot delete yourself', 'error');
  confirm('Delete User', `Delete user "${u.firstName} ${u.lastName} (SAL: ${u.salNumber})"?`, 'Delete', 'btn-danger', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      try {
        await ManageITApi.deleteUser(id);
        DB.users = DB.users.filter(x => x.id !== id);
        DB.cacheLocal();
        renderUserMgmtTable();
        renderAdminUsersTable();
        toast('User deleted', 'success');
        return;
      } catch (err) {
        toast(err.message || 'Failed to delete user', 'error');
        return;
      }
    }
    DB.users = DB.users.filter(x => x.id !== id);
    DB.save();
    renderUserMgmtTable();
    renderAdminUsersTable();
    toast('User deleted', 'success');
  });
}

function renderUserList() {
  const q = val('addUserSearch').toLowerCase();
  const items = DB.users.filter(u => !q || u.firstName.toLowerCase().includes(q) || u.lastName.toLowerCase().includes(q) || u.salNumber.includes(q));
  document.getElementById('addUserCount').textContent = items.length + ' records';
  document.getElementById('userList').innerHTML = items.length ? items.map(u => `
    <div class="list-item ${selectedUserId === u.id ? 'selected' : ''}" onclick="selectUser('${u.id}')">
      <div class="list-item-avatar">${initials(u.firstName, u.lastName)}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${u.firstName} ${u.lastName}</div>
        <div class="list-item-secondary">SAL: ${u.salNumber}${u.canAccessLms ? ' · LMS' : ''}</div>
      </div>
      <span class="list-item-badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}">${roleLabel(u.role)}</span>
    </div>
  `).join('') : emptyState('user', 'No users found');
}

function selectUser(id) {
  selectedUserId = id;
  const u = DB.users.find(x => x.id === id);
  if (!u) return;
  show(document.getElementById('userFormContent'));
  hide(document.getElementById('userFormEmpty'));
  document.getElementById('userFormTitle').textContent = 'Edit User';
  setVal('fUserFirstName', u.firstName);
  setVal('fUserLastName', u.lastName);
  setVal('fUserSal', u.salNumber);
  // Never echo stored password/hash into the field — leave blank to keep current
  setVal('fUserPassword', '');
  const pwdReq = document.getElementById('fUserPasswordRequired');
  if (pwdReq) pwdReq.classList.add('hidden');
  const pwdInput = document.getElementById('fUserPassword');
  if (pwdInput) pwdInput.placeholder = 'Leave blank to keep current';
  setVal('fUserRole', u.role);
  setVal('fUserStatus', u.status);
  const lmsChk = document.getElementById('fUserCanAccessLms');
  if (lmsChk) lmsChk.checked = !!u.canAccessLms;
  show(document.getElementById('userDeleteBtn'));
  renderUserList();
}

function userForm() {
  selectedUserId = null;
  show(document.getElementById('userFormContent'));
  hide(document.getElementById('userFormEmpty'));
  document.getElementById('userFormTitle').textContent = 'Add User';
  ['fUserFirstName','fUserLastName','fUserSal','fUserPassword'].forEach(id => setVal(id,''));
  setVal('fUserRole','viewer'); setVal('fUserStatus','Active');
  const pwdReq = document.getElementById('fUserPasswordRequired');
  if (pwdReq) pwdReq.classList.remove('hidden');
  const pwdInput = document.getElementById('fUserPassword');
  if (pwdInput) pwdInput.placeholder = 'Set password';
  const lmsChk = document.getElementById('fUserCanAccessLms');
  if (lmsChk) lmsChk.checked = false;
  hide(document.getElementById('userDeleteBtn'));
  renderUserList();
}

function userFormClear() {
  selectedUserId = null;
  hide(document.getElementById('userFormContent'));
  show(document.getElementById('userFormEmpty'));
  renderUserList();
}

function saveUser() {
  if (!ManageITPerms.canEdit('UserManagement')) return toast('You do not have permission to manage users.', 'error');
  UI.clearFormErrors(['fUserFirstName', 'fUserLastName', 'fUserSal', 'fUserPassword']);
  const requiredFields = [
    { id: 'fUserFirstName', message: 'Enter first name' },
    { id: 'fUserLastName', message: 'Enter last name' },
    { id: 'fUserSal', message: 'Enter SAL number' }
  ];
  // Password required only when creating; blank on edit means keep current
  if (!selectedUserId) requiredFields.push({ id: 'fUserPassword', message: 'Enter a password' });
  const valid = UI.validateRequired(requiredFields);
  if (!valid) return toast('Please fix the highlighted fields', 'error');

  const firstName = val('fUserFirstName');
  const lastName = val('fUserLastName');
  const sal = normalizeSalNumber(val('fUserSal'));
  const pwd = String(val('fUserPassword') || '').trim();
  const role = val('fUserRole');
  if (!isValidSalNumber(sal)) { UI.setFieldError('fUserSal', 'Enter a valid SAL number'); return toast('Enter a valid SAL number (letters, numbers, . _ - allowed, max 20 characters).', 'error'); }

  const canAccessLms = !!document.getElementById('fUserCanAccessLms')?.checked;
  const userPayload = {
    firstName, lastName, salNumber: sal,
    role, status: val('fUserStatus') || 'Active', canAccessLms
  };
  if (pwd) userPayload.password = pwd;

  const btn = document.getElementById('userSaveBtn');
  UI.withButtonLoading(btn, 'Saving…', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      if (DB.users.find(u => normalizeSalNumber(u.salNumber) === sal && u.id !== selectedUserId)) {
        toast(selectedUserId ? 'SAL number already used' : 'SAL number already exists', 'error');
        throw new Error('duplicate');
      }
      if (selectedUserId && isServerId(selectedUserId)) {
        const updated = await ManageITApi.updateUser(selectedUserId, userPayload);
        const idx = DB.users.findIndex(u => u.id === selectedUserId);
        if (idx >= 0) DB.users[idx] = updated;
        selectedUserId = updated.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit User', 'User Management', `Updated user ${firstName} ${lastName}`);
        toast('User updated', 'success');
      } else {
        if (!pwd) { UI.setFieldError('fUserPassword', 'Enter a password'); toast('Enter a password', 'error'); throw new Error('password'); }
        const created = await ManageITApi.createUser(userPayload);
        if (selectedUserId) {
          const idx = DB.users.findIndex(u => u.id === selectedUserId);
          if (idx >= 0) DB.users[idx] = created;
          else DB.users.push(created);
        } else {
          DB.users.push(created);
        }
        selectedUserId = created.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add User', 'User Management', `Created user ${firstName} ${lastName}`);
        toast('User added', 'success');
      }
      DB.cacheLocal();
      FormDirty.clear('userForm');
      setVal('fUserPassword', '');
      renderUserList();
      renderAdminUsersTable();
      return;
    }

    if (selectedUserId) {
      if (DB.users.find(u => u.salNumber === sal && u.id !== selectedUserId)) { toast('SAL number already used', 'error'); throw new Error('duplicate'); }
      const idx = DB.users.findIndex(u => u.id === selectedUserId);
      const prev = DB.users[idx];
      DB.users[idx] = {
        ...prev, firstName, lastName, salNumber: sal, role,
        status: val('fUserStatus'), canAccessLms,
        password: pwd || prev.password
      };
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit User', 'User Management', `Updated user ${firstName} ${lastName}`);
      toast('User updated', 'success');
    } else {
      if (DB.users.find(u => u.salNumber === sal)) { toast('SAL number already exists', 'error'); throw new Error('duplicate'); }
      DB.users.push({ id: uid(), firstName, lastName, salNumber: sal, password: pwd, role, status: val('fUserStatus') || 'Active', canAccessLms, createdAt: new Date().toISOString() });
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add User', 'User Management', `Created user ${firstName} ${lastName}`);
      toast('User added', 'success');
    }
    FormDirty.clear('userForm');
    setVal('fUserPassword', '');
    DB.save();
    renderUserList();
    renderAdminUsersTable();
  }).catch(err => { if (err.message !== 'duplicate' && err.message !== 'password') toast(err.message || 'Failed to save user', 'error'); });
}

function deleteUserConfirm() {
  const u = DB.users.find(x => x.id === selectedUserId);
  if (!u) return;
  if (u.id === currentUser?.id) return toast('You cannot delete yourself', 'error');
  confirm('Delete User', `Delete user "${u.firstName} ${u.lastName}"?`, 'Delete', 'btn-danger', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      try {
        await ManageITApi.deleteUser(selectedUserId);
        DB.users = DB.users.filter(x => x.id !== selectedUserId);
        DB.cacheLocal();
        selectedUserId = null;
        userFormClear();
        renderAdminUsersTable();
        toast('User deleted', 'success');
        return;
      } catch (err) {
        toast(err.message || 'Failed to delete user', 'error');
        return;
      }
    }
    DB.users = DB.users.filter(x => x.id !== selectedUserId);
    DB.save();
    selectedUserId = null;
    userFormClear();
    toast('User deleted', 'success');
  });
}

