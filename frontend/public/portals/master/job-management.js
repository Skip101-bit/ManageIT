/* =============================================
 * ManageIT — Master / Job Management
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// JOB MANAGEMENT
// ============================================
function clearJobFilters() {
  setVal('jobSearch', '');
  setVal('jobTypeFilter', '');
  renderJobList();
}

function renderJobList() {
  const q = val('jobSearch').toLowerCase();
  const typeF = val('jobTypeFilter');
  const total = DB.jobs.length;
  let items = DB.jobs.filter(j =>
    (!q || j.jobNumber.toLowerCase().includes(q) || j.jobDescription.toLowerCase().includes(q)) &&
    (!typeF || j.jobType === typeF)
  );
  document.getElementById('jobCount').textContent = items.length + ' records';
  const list = document.getElementById('jobList');
  if (!total) {
    list.innerHTML = UI.emptyListState('clipboard', 'jobs', 'jobForm', '+ Add Job');
    return;
  }
  if (!items.length) {
    list.innerHTML = UI.noResultsState('clipboard', 'clearJobFilters');
    return;
  }
  const statusColor = s => ({ Active: 'badge-active', 'On Hold': 'badge-user', Completed: 'badge-admin', Cancelled: 'badge-inactive' }[s] || 'badge-inactive');
  list.innerHTML = items.map(j => `
    <div class="list-item ${selectedJobId === j.id ? 'selected' : ''}" role="option" aria-selected="${selectedJobId === j.id}" tabindex="0" data-id="${UI.esc(j.id)}" onclick="selectJob('${UI.esc(j.id)}')" onkeydown="if(event.key==='Enter')selectJob('${UI.esc(j.id)}')">
      <div class="list-item-avatar" title="${UI.esc(UI.jobTypeDescription(j.jobType) || j.jobType)}">${UI.esc(j.jobType || '?')}</div>
      <div class="list-item-info">
        <div class="list-item-primary">${UI.esc(j.jobNumber)}</div>
        <div class="list-item-secondary">${UI.esc(j.jobDescription)}</div>
      </div>
      <span class="list-item-badge ${statusColor(j.status)}">${UI.esc(j.status)}</span>
    </div>
  `).join('');
}

function selectJob(id) {
  if (selectedJobId === id) return;
  FormDirty.guard('jobForm', () => applySelectJob(id));
}

function applySelectJob(id) {
  selectedJobId = id;
  const job = DB.jobs.find(j => j.id === id);
  if (!job) return;
  FormDirty.clear('jobForm');
  show(document.getElementById('jobFormContent'));
  hide(document.getElementById('jobFormEmpty'));
  document.getElementById('jobFormTitle').textContent = 'Edit Job';
  document.getElementById('jobFormSub').textContent = job.jobNumber;
  document.getElementById('jobFormBadge').textContent = 'EDIT';
  document.getElementById('jobFormBadge').className = 'form-mode-badge edit';
  setVal('fJobNumber', job.jobNumber);
  setVal('fJobType', job.jobType || normaliseJobLetter(job.category) || '');
  setVal('fJobDesc', job.jobDescription || '');
  setVal('fJobOrderConf', job.orderConfirmation || '');
  setVal('fJobStatus', job.status || 'Active');
  show(document.getElementById('jobDeleteBtn'));
  renderJobList();
  UI.scrollToPanel('jobFormPanel');
}

function jobForm(mode) {
  FormDirty.guard('jobForm', () => {
    selectedJobId = null;
    FormDirty.clear('jobForm');
    show(document.getElementById('jobFormContent'));
    hide(document.getElementById('jobFormEmpty'));
    document.getElementById('jobFormTitle').textContent = 'Add Job';
    document.getElementById('jobFormSub').textContent = 'Fill in the details below';
    document.getElementById('jobFormBadge').textContent = 'NEW';
    document.getElementById('jobFormBadge').className = 'form-mode-badge add';
    ['fJobNumber','fJobDesc','fJobOrderConf'].forEach(id => setVal(id,''));
    setVal('fJobType',''); setVal('fJobStatus','Active');
    hide(document.getElementById('jobDeleteBtn'));
    renderJobList();
    UI.scrollToPanel('jobFormPanel');
    document.getElementById('fJobNumber')?.focus();
  });
}

function jobFormClear() {
  selectedJobId = null;
  FormDirty.clear('jobForm');
  hide(document.getElementById('jobFormContent'));
  show(document.getElementById('jobFormEmpty'));
  renderJobList();
}

async function saveJob() {
  UI.clearFormErrors(['fJobNumber', 'fJobType', 'fJobDesc']);
  const valid = UI.validateRequired([
    { id: 'fJobNumber', message: 'Enter a job number' },
    { id: 'fJobType', message: 'Select a job category' },
    { id: 'fJobDesc', message: 'Enter a job description' }
  ]);
  if (!valid) return toast('Please fix the highlighted fields', 'error');

  const jobNumber = val('fJobNumber');
  const jobType = normaliseJobLetter(val('fJobType')) || val('fJobType');
  const jobDesc = val('fJobDesc');
  const jobPayload = {
    jobNumber,
    jobType,
    jobDescription: jobDesc,
    orderConfirmation: val('fJobOrderConf'),
    category: '',
    status: val('fJobStatus') || 'Active'
  };

  const btn = document.getElementById('jobSaveBtn');
  await UI.withButtonLoading(btn, 'Saving…', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      // Imported rows may still have client UUIDs — treat those as creates, not updates
      if (selectedJobId && isServerId(selectedJobId)) {
        const updated = await ManageITApi.updateJob(selectedJobId, jobPayload);
        const idx = DB.jobs.findIndex(j => j.id === selectedJobId);
        if (idx >= 0) DB.jobs[idx] = updated;
        selectedJobId = updated.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit Job', 'Job Management', `Updated job ${jobNumber}`);
        toast('Job updated successfully', 'success');
      } else {
        if (DB.jobs.find(j => j.jobNumber === jobNumber && j.id !== selectedJobId)) {
          toast('Job number already exists', 'error');
          throw new Error('duplicate');
        }
        const created = await ManageITApi.createJob(jobPayload);
        if (selectedJobId) {
          const idx = DB.jobs.findIndex(j => j.id === selectedJobId);
          if (idx >= 0) DB.jobs[idx] = created;
          else DB.jobs.push(created);
        } else {
          DB.jobs.push(created);
        }
        selectedJobId = created.id;
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add Job', 'Job Management', `Created job ${jobNumber}`);
        toast('Job added successfully', 'success');
      }
      DB.cacheLocal();
      FormDirty.clear('jobForm');
      renderJobList();
      renderJobStockTable();
      return;
    }

    if (selectedJobId) {
      const idx = DB.jobs.findIndex(j => j.id === selectedJobId);
      DB.jobs[idx] = { ...DB.jobs[idx], ...jobPayload };
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Edit Job', 'Job Management', `Updated job ${jobNumber}`);
      toast('Job updated successfully', 'success');
    } else {
      if (DB.jobs.find(j => j.jobNumber === jobNumber)) return toast('Job number already exists', 'error');
      DB.jobs.push({ id: uid(), ...jobPayload, createdAt: new Date().toISOString() });
      DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Add Job', 'Job Management', `Created job ${jobNumber}`);
      toast('Job added successfully', 'success');
    }
    FormDirty.clear('jobForm');
    DB.save();
    renderJobList();
    renderJobStockTable();
  }).catch(err => { if (err.message !== 'duplicate') toast(err.message || 'Failed to save job', 'error'); });
}

function deleteJobConfirm() {
  const job = DB.jobs.find(j => j.id === selectedJobId);
  if (!job) return;
  confirm('Delete Job', `Are you sure you want to delete job "${job.jobNumber} — ${job.jobDescription}"? This cannot be undone.`, 'Delete', 'btn-danger', async () => {
    if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
      try {
        await ManageITApi.deleteJob(selectedJobId);
        DB.jobs = DB.jobs.filter(j => j.id !== selectedJobId);
        DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Delete Job', 'Job Management', `Deleted job ${job.jobNumber}`);
        DB.cacheLocal();
        selectedJobId = null;
        jobFormClear();
        toast('Job deleted', 'success');
        return;
      } catch (err) {
        toast(err.message || 'Failed to delete job', 'error');
        return;
      }
    }
    DB.jobs = DB.jobs.filter(j => j.id !== selectedJobId);
    DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Delete Job', 'Job Management', `Deleted job ${job.jobNumber}`);
    DB.save(); selectedJobId = null; jobFormClear(); toast('Job deleted', 'success');
  });
}

