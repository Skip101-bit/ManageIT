/* =============================================
   ManageIT — app.js
   Storage Management Systems (PTY) Ltd
============================================= */

'use strict';

// ============================================
// CONSTANTS
// ============================================
const JOB_TYPES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const INVENTORY_CATEGORIES = ['Production Inventory', 'Service Inventory', 'Legacy Inventory'];
/** Job Category = letter codes A–Z (formerly labelled Job Type). */
const JOB_CATEGORIES = JOB_TYPES;
const STOCK_CATEGORIES = INVENTORY_CATEGORIES;
/** Part / BOM disciplines (master list; editable via settings.disciplines). */
const DEFAULT_DISCIPLINES = ['Mechanical', 'C&I', 'Electrical', 'Structural', 'Hydraulic', 'Pneumatic', 'Other'];
const DEFAULT_STORAGE_LOCATIONS = [
  'Production Hanel 1 (105 Workshop)',
  'Production Hanel 2 (105 Workshop)',
  'Production Workshop Shelves (105 Workshop)',
  'Production Stock Pending Valuation',
  'Roboware Hanel 1 (107 Workshop)',
  'Service Stock Storage (107 Storage)',
  'Service Stock Pending Valuation (107 Storage)'
];

function normaliseStockCategory(raw) {
  const r = String(raw || '').trim().toLowerCase();
  if (!r) return '';
  if (r === 'legacy inventory' || r.includes('legacy') || r === 'dismissed' || r.includes('dismiss')) return 'Legacy Inventory';
  if (r === 'service inventory' || r === 'service' || (r.includes('service') && !r.includes('production'))) return 'Service Inventory';
  if (r === 'production inventory' || r === 'production' || r.includes('general') || r.includes('job-specific') || r === 'job' || r === 'general stock') return 'Production Inventory';
  if (INVENTORY_CATEGORIES.includes(String(raw || '').trim())) return String(raw).trim();
  if (/^\d{2}\s/.test(String(raw || '').trim())) return 'Production Inventory';
  return '';
}

/** Normalise a job letter-category (A–Z). Legacy Production/Service values are ignored. */
function normaliseJobLetter(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/production|service|legacy|inventory/i.test(s)) return '';
  if (/^[A-Za-z]$/.test(s)) return s.toUpperCase();
  // Spreadsheet may say "Category A" / "Type B"
  const m = s.match(/(?:^|\b)([A-Za-z])(?:\b|$)/);
  if (m && JOB_TYPES.includes(m[1].toUpperCase())) return m[1].toUpperCase();
  return '';
}

/** @deprecated inventory-style job category — prefer normaliseJobLetter for jobs */
const normaliseJobCategory = normaliseStockCategory;

function getDisciplines() {
  const custom = DB.settings && Array.isArray(DB.settings.disciplines) ? DB.settings.disciplines : null;
  const list = (custom && custom.length ? custom : DEFAULT_DISCIPLINES).map(d => String(d || '').trim()).filter(Boolean);
  return list.length ? [...new Set(list)] : [...DEFAULT_DISCIPLINES];
}

function stockCategoryClass(c) {
  const n = normaliseStockCategory(c) || c;
  return ({ 'Production Inventory': 'stock-production', 'Service Inventory': 'stock-service', 'Legacy Inventory': 'stock-legacy' }[n] || '');
}

function isActiveStockCategory(c) {
  return normaliseStockCategory(c) !== 'Legacy Inventory';
}

// ============================================
// DATABASE (API + localStorage cache)
// ============================================
const DB = {
  users: [],
  jobs: [],
  stock: [],
  activity: [],
  transactions: [],
  storageLocations: [],
  audits: [],
  reconciliations: [],
  pendingApprovals: [],
  auditSessions: [],
  reconHistory: [],
  serialNumbers: [],
  assets: [],
  assetMaintenance: [],
  bomLines: [],
  pastelTimeline: [],
  pastelChecks: [],
  pastelUpdates: [],
  jobCardLines: [],
  stockChecks: [],
  bomHistory: [],
  products: [],
  productBomLines: [],
  settings: {},
  useApi: false,
  _syncTimer: null,
  _loading: false,
  _apiReady: false,
  _apiAvailable: false,

  configure() {
    const cfg = window.ManageITConfig || {};
    this.useApi = cfg.useApi !== false;
    ManageITApi.configure(cfg);
  },

  async checkApi() {
    if (!this.useApi) return false;
    const health = await ManageITApi.checkHealth();
    return health.ok && health.databaseConnected;
  },

  applyState(data) {
    if (!data) return;
    ['users','jobs','stock','activity','transactions','storageLocations','audits','reconciliations','pendingApprovals','auditSessions','reconHistory','serialNumbers','assets','assetMaintenance'].forEach(k => {
      if (Array.isArray(data[k])) this[k] = data[k];
    });
    let keepEngineering = false;
    ['bomLines','pastelTimeline','pastelChecks','pastelUpdates','jobCardLines','stockChecks','bomHistory','products','productBomLines'].forEach(k => {
      if (!Array.isArray(data[k])) return;
      if (!data[k].length && Array.isArray(this[k]) && this[k].length) { keepEngineering = true; return; }
      this[k] = data[k];
    });
    if (keepEngineering) this.scheduleSync();
    this.normalizeCategories();
    this.normalizeUsers();
    if (data.settings && typeof data.settings === 'object') this.settings = data.settings;
  },

  async loadFromApi() {
    const data = await ManageITApi.bootstrap();
    this.applyState(data);
    this.cacheLocal();
    return true;
  },

  cacheLocal() {
    const keys = ['users','jobs','stock','activity','transactions','storageLocations','audits','reconciliations','pendingApprovals','auditSessions','reconHistory','serialNumbers','assets','assetMaintenance','bomLines','pastelTimeline','pastelChecks','pastelUpdates','jobCardLines','stockChecks','bomHistory','products','productBomLines','settings'];
    keys.forEach(k => {
      try { localStorage.setItem('manageit_' + k, JSON.stringify(this[k])); } catch(e) {}
    });
  },

  load() {
    const keys = ['users','jobs','stock','activity','transactions','storageLocations','audits','reconciliations','pendingApprovals','auditSessions','reconHistory','serialNumbers','assets','assetMaintenance','bomLines','pastelTimeline','pastelChecks','pastelUpdates','jobCardLines','stockChecks','bomHistory','products','productBomLines','settings'];
    keys.forEach(k => {
      try {
        const raw = localStorage.getItem('manageit_' + k);
        if (raw) this[k] = JSON.parse(raw);
      } catch(e) {}
    });
    this.normalizeCategories();
    this.normalizeUsers();
  },

  normalizeUsers() {
    if (!Array.isArray(this.users)) return;
    this.users = this.users.map(u => {
      let can = u.canAccessLms;
      if (can === true || can === 1 || can === '1' || can === 'true') can = true;
      else if (can === false || can === 0 || can === '0' || can === 'false') can = false;
      else can = u.role === 'admin'; // legacy records: admins keep LMS until an admin sets the flag
      return { ...u, canAccessLms: !!can };
    });
  },

  normalizeCategories() {
    if (Array.isArray(this.jobs)) {
      this.jobs = this.jobs.map(j => {
        const letter = normaliseJobLetter(j.jobType) || normaliseJobLetter(j.category) || j.jobType || 'A';
        return {
          ...j,
          jobType: letter,
          // Legacy inventory-style category no longer used on jobs
          category: j.category && !normaliseStockCategory(j.category) ? '' : (j.category || '')
        };
      });
    }
    if (Array.isArray(this.stock)) {
      this.stock = this.stock.map(s => ({
        ...s,
        stockCategory: normaliseStockCategory(s.stockCategory) || s.stockCategory || 'Production Inventory',
        // Job Category on stock is letter A–Z (aligned with jobs); drop legacy Production/Service values
        jobCategory: normaliseJobLetter(s.jobCategory) || ''
      }));
    }
  },

  save() {
    this.cacheLocal();
    if (this.useApi && this._apiReady) this.scheduleSync();
  },

  scheduleSync() {
    clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => this.syncToApi(), (window.ManageITConfig?.syncDebounceMs) || 800);
  },

  buildSyncPayload() {
    return {
      users: this.users,
      jobs: this.jobs,
      stock: this.stock,
      activity: this.activity,
      transactions: this.transactions,
      storageLocations: this.storageLocations,
      audits: this.audits,
      reconciliations: this.reconciliations,
      pendingApprovals: this.pendingApprovals,
      auditSessions: this.auditSessions,
      reconHistory: this.reconHistory,
      serialNumbers: this.serialNumbers,
      assets: this.assets,
      assetMaintenance: this.assetMaintenance,
      bomLines: this.bomLines,
      pastelTimeline: this.pastelTimeline,
      pastelChecks: this.pastelChecks,
      pastelUpdates: this.pastelUpdates,
      jobCardLines: this.jobCardLines,
      stockChecks: this.stockChecks,
      bomHistory: this.bomHistory,
      products: this.products,
      productBomLines: this.productBomLines,
      settings: this.settings
    };
  },

  async syncToApi() {
    if (!this.useApi || !this._apiReady || !ManageITApi.getToken()) return;
    try {
      await ManageITApi.sync(this.buildSyncPayload());
      showConnectionStatus('connected');
    } catch (e) {
      if (ManageITApi.getToken() && this._apiAvailable) {
        showConnectionStatus('connected');
        UI.toastWithAction('Could not sync to SQL Server. Changes saved locally.', 'error', 'Retry', () => this.syncToApi());
      } else {
        showConnectionStatus('offline');
      }
    }
  },

  async initData() {
    this.configure();
    this.load();
    if (this.useApi) {
      this._apiAvailable = await this.checkApi();
      if (this._apiAvailable && ManageITApi.getToken()) {
        try {
          await this.loadFromApi();
          this._apiReady = true;
          showConnectionStatus('connected');
          if (!this.users.length) this.seed();
          return;
        } catch (e) {
          ManageITApi.clearToken();
          this._apiReady = false;
          showConnectionStatus('available');
        }
      } else if (this._apiAvailable) {
        showConnectionStatus('available');
      } else {
        showConnectionStatus('offline');
      }
    }
    this._apiReady = false;
    this.seed();
  },

  seed() {
    // Seed admin user
    if (!this.users.length) {
      this.users = [
        { id: uid(), salNumber: '10001', firstName: 'Admin', lastName: 'User', password: 'admin123', role: 'admin', status: 'Active', canAccessLms: true, createdAt: new Date().toISOString() },
        { id: uid(), salNumber: '10002', firstName: 'John', lastName: 'Smith', password: 'pass123', role: 'stockCapturer', status: 'Active', canAccessLms: false, createdAt: new Date().toISOString() },
        { id: uid(), salNumber: '10003', firstName: 'Sarah', lastName: 'Johnson', password: 'pass123', role: 'approver', status: 'Active', canAccessLms: false, createdAt: new Date().toISOString() },
        { id: uid(), salNumber: '10004', firstName: 'Mike', lastName: 'Williams', password: 'pass123', role: 'storeManager', status: 'Active', canAccessLms: false, createdAt: new Date().toISOString() },
        { id: uid(), salNumber: '10005', firstName: 'Lisa', lastName: 'Brown', password: 'pass123', role: 'auditor', status: 'Active', canAccessLms: false, createdAt: new Date().toISOString() },
        { id: uid(), salNumber: '10006', firstName: 'Tom', lastName: 'Davis', password: 'pass123', role: 'viewer', status: 'Active', canAccessLms: false, createdAt: new Date().toISOString() },
      ];
    }
    if (!this.storageLocations.length) {
      this.storageLocations = DEFAULT_STORAGE_LOCATIONS.map(name => ({
        id: uid(), name, description: '', building: name.match(/\(([^)]+)\)/)?.[1] || '', type: name.includes('Hanel') ? 'Hanel' : name.includes('Shelf') || name.includes('Shelves') ? 'Shelf' : 'Other'
      }));
    }
    if (!this.jobs.length) {
      this.jobs = [
        { id: uid(), jobNumber: 'JOB-001', jobDescription: 'Racking Installation - Site A', jobType: 'A', orderConfirmation: 'OC-2024-001', category: '', status: 'Active', createdAt: new Date().toISOString() },
        { id: uid(), jobNumber: 'JOB-002', jobDescription: 'Service & Maintenance - Warehouse B', jobType: 'B', orderConfirmation: 'OC-2024-002', category: '', status: 'Active', createdAt: new Date().toISOString() },
        { id: uid(), jobNumber: 'JOB-003', jobDescription: 'Vertical Storage Project', jobType: 'C', orderConfirmation: 'OC-2024-003', category: '', status: 'On Hold', createdAt: new Date().toISOString() },
      ];
    }
    if (!this.stock.length) {
      this.stock = [
        { id: uid(), stockNumber: 'STK-001', partNumber: 'PN-4512', partDescription: 'Steel Bracket 200mm', serialNumber: '', quantity: 45, stockCategory: 'Production Inventory', storageLocation: 'Production Hanel 1 (105 Workshop)', trayBin: 'A1', poNumber: 'PO-2024-001', jobNumber: '', jobCategory: '', createdAt: new Date().toISOString() },
        { id: uid(), stockNumber: 'STK-002', partNumber: 'PN-7834', partDescription: 'Drive Belt Assembly', serialNumber: 'SN-001234', quantity: 3, stockCategory: 'Service Inventory', storageLocation: 'Service Stock Storage (107 Storage)', trayBin: 'B2', poNumber: 'PO-2024-002', jobNumber: '', jobCategory: '', createdAt: new Date().toISOString() },
        { id: uid(), stockNumber: 'STK-003', partNumber: 'PN-1122', partDescription: 'Control Panel Unit', serialNumber: 'SN-CP-001', quantity: 2, stockCategory: 'Production Inventory', storageLocation: 'Roboware Hanel 1 (107 Workshop)', trayBin: 'C1', poNumber: 'PO-2024-003', jobNumber: 'JOB-001', jobCategory: 'A', createdAt: new Date().toISOString() },
        { id: uid(), stockNumber: 'STK-004', partNumber: 'PN-9900', partDescription: 'Hydraulic Seal Kit', serialNumber: '', quantity: 12, stockCategory: 'Service Inventory', storageLocation: 'Service Stock Storage (107 Storage)', trayBin: 'B4', poNumber: 'PO-2024-004', jobNumber: '', jobCategory: '', createdAt: new Date().toISOString() },
        { id: uid(), stockNumber: 'STK-005', partNumber: 'PN-3300', partDescription: 'Motor 1.5kW', serialNumber: 'SN-MTR-007', quantity: 1, stockCategory: 'Production Inventory', storageLocation: 'Production Workshop Shelves (105 Workshop)', trayBin: 'D3', poNumber: 'PO-2024-005', jobNumber: '', jobCategory: '', createdAt: new Date().toISOString() },
      ];
    }
    if (!this.activity.length) {
      this.logActivity('System', 'Initialized', 'App', 'ManageIT initialized with demo data');
    }
    if (!this.settings.company) {
      this.settings = {
        company: 'Storage Management Systems (PTY) Ltd',
        lowStockThreshold: 5,
        lowStockAlert: true,
        activityLog: true,
        disciplines: [...DEFAULT_DISCIPLINES]
      };
    } else if (!Array.isArray(this.settings.disciplines) || !this.settings.disciplines.length) {
      this.settings.disciplines = [...DEFAULT_DISCIPLINES];
    }
    if (!this.assets.length) {
      this.assets = [
        { id: uid(), assetNumber: 'AST-001', assetName: 'Toyota Forklift 2.5T', description: 'Warehouse forklift — production area', category: 'Vehicle', subCategory: 'Forklift', manufacturer: 'Toyota', model: '8FG25', serialNumber: 'FL-88291', assetTag: 'TAG-001', status: 'In Use', condition: 'Good', storageLocation: 'Production Workshop Shelves (105 Workshop)', jobNumber: 'JOB-001', assignedTo: 'Mike Williams', department: 'Warehouse', purchaseDate: '2022-03-15', purchaseCost: 285000, currentValue: 210000, warrantyExpiry: '2025-03-15', nextInspectionDue: '2026-08-01', maintenanceIntervalDays: 90, depreciationYears: 7, notes: '', createdAt: new Date().toISOString() },
        { id: uid(), assetNumber: 'AST-002', assetName: 'Hanel Storage Unit Controller', description: 'Vertical lift module controller — Hanel 1', category: 'Warehouse Equipment', subCategory: '', manufacturer: 'Hanel', model: 'Rotomat', serialNumber: 'HN-4402', assetTag: 'TAG-002', status: 'Active', condition: 'Excellent', storageLocation: 'Production Hanel 1 (105 Workshop)', jobNumber: '', assignedTo: '', department: 'Production', purchaseDate: '2020-06-01', purchaseCost: 450000, currentValue: 320000, warrantyExpiry: '2023-06-01', lastInspectionDate: '2025-07-01', nextInspectionDue: '2026-07-15', maintenanceIntervalDays: 180, depreciationYears: 10, notes: 'Annual service contract with OEM', createdAt: new Date().toISOString() },
        { id: uid(), assetNumber: 'AST-003', assetName: 'DeWalt Impact Driver Set', description: 'Portable power tools — service team', category: 'Tool', manufacturer: 'DeWalt', model: 'DCK266D2', serialNumber: 'DW-99102', assetTag: 'TAG-003', status: 'Active', condition: 'Fair', storageLocation: 'Service Stock Storage (107 Storage)', jobNumber: '', assignedTo: 'John Smith', department: 'Service', purchaseDate: '2024-01-10', purchaseCost: 4500, currentValue: 3200, nextInspectionDue: '2026-09-01', maintenanceIntervalDays: 365, notes: '', createdAt: new Date().toISOString() }
      ];
    }
    if (!this.assetMaintenance.length && this.assets.length) {
      this.assetMaintenance = [
        { id: uid(), assetId: this.assets[0].id, assetNumber: this.assets[0].assetNumber, assetName: this.assets[0].assetName, maintenanceType: 'Preventive', status: 'Scheduled', scheduledDate: '2026-08-15', vendor: 'Toyota Service', description: 'Quarterly forklift service', nextDueDate: '2026-11-15', notes: '', createdAt: new Date().toISOString() },
        { id: uid(), assetId: this.assets[1].id, assetNumber: this.assets[1].assetNumber, assetName: this.assets[1].assetName, maintenanceType: 'Inspection', status: 'Completed', scheduledDate: '2025-07-01', completedDate: '2025-07-01', performedBy: 'OEM Technician', vendor: 'Hanel SA', cost: 8500, description: 'Annual inspection and calibration', partsUsed: 'Filters, lubricants', nextDueDate: '2026-07-01', notes: 'Passed — no issues', createdAt: new Date().toISOString() }
      ];
    }
    this.save();
  }
};

// ============================================
// APP STATE
// ============================================
let currentUser = null;
let selectedJobId = null;
let selectedStockId = null;
let selectedUserId = null;
let selectedStorageId = null;
let bookInMode = 'general';
let bookOutMode = 'general';
let transferMode = 'general';
let reconcileData = [];
let confirmCallback = null;

// ============================================
// UTILITIES
// ============================================
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
    d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
}

function initials(first, last) {
  return ((first?.[0] || '') + (last?.[0] || '')).toUpperCase() || '?';
}

function qs(selector, ctx = document) { return ctx.querySelector(selector); }
function qsa(selector, ctx = document) { return [...ctx.querySelectorAll(selector)]; }
function show(el) { if (el) el.classList.remove('hidden'); }
function hide(el) { if (el) el.classList.add('hidden'); }
function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v ?? ''; }
/** Set a <select> value, adding the value as an option first if it is not listed, so saving the form does not silently clear it. */
function setSelectValueKeep(id, v, label) {
  const el = document.getElementById(id);
  if (!el) return;
  const value = v ?? '';
  if (el.tagName === 'SELECT') [...el.options].filter(o => o.dataset.kept && o.value !== value).forEach(o => o.remove());
  if (value && el.tagName === 'SELECT' && ![...el.options].some(o => o.value === value)) {
    const opt = document.createElement('option');
    opt.dataset.kept = '1';
    opt.value = value;
    opt.textContent = label || `${value} (not in list)`;
    el.appendChild(opt);
  }
  el.value = value;
}
function getText(id) { return val(id); }

/** Normalize SAL for lookup (trim, remove whitespace). Matches dbo.Users.SALNumber VARCHAR(20). */
function normalizeSalNumber(sal) {
  return (sal || '').trim().replace(/\s+/g, '');
}

/** Allow alphanumeric SAL codes with common separators (real ERP users are not always numeric-only). */
function isValidSalNumber(sal) {
  const normalized = normalizeSalNumber(sal);
  return normalized.length >= 1 && normalized.length <= 20 && /^[A-Za-z0-9._-]+$/.test(normalized);
}

// Shared stock qty helpers (used by Stock-IT, Reports, audit-workflow, excel-export)
function stockQty(s) {
  const n = Number(s?.quantity);
  return Number.isFinite(n) ? n : 0;
}

function stockOnHandItems() {
  return DB.stock.filter(s => stockQty(s) > 0);
}

// ============================================
// TOAST
// ============================================
function emptyState(iconName, message) {
  return `<div class="list-empty"><div class="list-empty-icon">${icon(iconName, 40, '')}</div>${message}</div>`;
}

function statusBadge(kind, label) {
  const iconName = kind === 'match' ? 'check' : kind === 'surplus' ? 'arrow-up' : 'arrow-down';
  return `<span class="status-badge status-${kind}">${iconLabel(iconName, label, 14)}</span>`;
}

function toast(msg, type = 'info', duration = 3500) {
  const iconNames = { success: 'check', error: 'x', warning: 'warning', info: 'info' };
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="toast-icon" aria-hidden="true">${icon(iconNames[type] || 'info', 18, '')}</span><span class="toast-msg">${UI.esc(msg)}</span>`;
  c.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, duration);
}

// ============================================
// CONFIRM MODAL
// ============================================
function confirm(title, msg, okLabel, okClass, cb) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = msg;
  const btn = document.getElementById('confirmOkBtn');
  btn.textContent = okLabel || 'Delete';
  btn.className = `btn ${okClass || 'btn-danger'}`;
  confirmCallback = cb;
  UI._confirmReturnFocus = document.activeElement;
  document.getElementById('confirmModal').classList.add('open');
  UI.trapFocusInModal();
}
function closeConfirm() {
  document.getElementById('confirmModal').classList.remove('open');
  confirmCallback = null;
  if (UI._confirmReturnFocus?.focus) UI._confirmReturnFocus.focus();
}
document.getElementById('confirmOkBtn').addEventListener('click', () => {
  if (confirmCallback) confirmCallback();
  closeConfirm();
});

// ============================================
// ACTIVITY LOGGING
// ============================================
function isApiMode() {
  return DB.useApi && DB._apiReady && ManageITApi.getToken();
}

function stockPayloadFromItem(s) {
  return {
    stockNumber: s.stockNumber,
    stockCategory: s.stockCategory,
    partNumber: s.partNumber,
    serialNumber: s.serialNumber,
    partDescription: s.partDescription,
    quantity: s.quantity,
    poNumber: s.poNumber,
    storageLocation: s.storageLocation,
    trayBin: s.trayBin,
    jobNumber: s.jobNumber,
    jobCategory: s.jobCategory
  };
}

function isServerId(id) {
  return id && /^\d+$/.test(String(id));
}

async function persistStockItem(item, isNew) {
  if (!isApiMode()) return item;
  const payload = stockPayloadFromItem(item);
  if (isNew || !isServerId(item.id)) {
    const created = await ManageITApi.createStock(payload);
    Object.assign(item, created);
    const idx = DB.stock.findIndex(s => s.stockNumber === item.stockNumber && !isServerId(s.id));
    if (idx >= 0) DB.stock[idx] = created;
  } else {
    const updated = await ManageITApi.updateStock(item.id, payload);
    Object.assign(item, updated);
  }
  return item;
}

async function persistTransaction(tx) {
  if (!isApiMode()) return tx;
  const payload = {
    stockItemId: tx.stockItemId,
    stockNumber: tx.stockNumber,
    partDescription: tx.partDescription,
    type: tx.type,
    quantity: tx.quantity,
    qtyBefore: tx.qtyBefore,
    qtyAfter: tx.qtyAfter,
    storageLocation: tx.storageLocation,
    jobNumber: tx.jobNumber,
    transferTo: tx.transferTo,
    transferFrom: tx.transferFrom,
    poNumber: tx.poNumber,
    comment: tx.comment || '',
    userName: tx.userName,
    timestamp: tx.timestamp
  };
  const saved = await ManageITApi.createTransaction(payload);
  Object.assign(tx, saved);
  return tx;
}

DB.logActivity = function(userName, action, screen, description, stockNum = '', qty = '') {
  if (!this.settings.activityLog && this.settings.activityLog !== undefined) return;
  const entry = {
    id: uid(),
    userName,
    actionPerformed: action,
    screenVisited: screen,
    activityDescription: description,
    stockNumber: stockNum,
    quantity: String(qty),
    timestamp: new Date().toISOString()
  };
  this.activity.unshift(entry);
  if (isApiMode()) {
    ManageITApi.createActivity(entry).then(saved => {
      if (saved?.id) entry.id = saved.id;
      this.cacheLocal();
    }).catch(() => this.scheduleSync());
  } else {
    this.save();
  }
};

// ============================================
// AUTH
// ============================================
ManageITApi.setUnauthorizedHandler((message) => {
  handleSessionExpired(message);
});

function showConnectionStatus(mode) {
  let el = document.getElementById('apiStatusBadge');
  if (!el) {
    const header = document.querySelector('.app-header-user');
    if (header) {
      el = document.createElement('span');
      el.id = 'apiStatusBadge';
      el.className = 'api-status-badge';
      header.insertBefore(el, header.firstChild);
    }
  }
  UI.updateConnectionIndicators(mode);
}

function handleSessionExpired(message) {
  ManageITApi.clearToken();
  sessionStorage.removeItem('manageit_session');
  DB._apiReady = false;
  currentUser = null;
  document.getElementById('screen-app')?.classList.remove('active');
  document.getElementById('screen-login')?.classList.add('active');
  showConnectionStatus(DB._apiAvailable ? 'available' : 'offline');
  if (message) toast(message, 'error');
}

function roleLabel(code) {
  return ManageITPerms.ROLE_LABELS[ManageITPerms.normalizeRole(code)] || code;
}

function applyLoggedInUI(user, permissions, roleDisplayName) {
  currentUser = user;
  ManageITPerms.load(user, permissions);
  sessionStorage.setItem('manageit_session', JSON.stringify({ id: user.id, role: user.role }));
  document.getElementById('headerUserName').textContent = user.firstName + ' ' + user.lastName;
  document.getElementById('headerUserSal').textContent = 'SAL ' + user.salNumber;
  document.getElementById('headerAvatar').textContent = initials(user.firstName, user.lastName);
  const badge = document.getElementById('headerRoleBadge');
  badge.textContent = roleDisplayName || ManageITPerms.getRoleLabel();
  badge.className = 'app-header-badge ' + ManageITPerms.roleBadgeClass();
  document.getElementById('homeUserName').textContent = user.firstName;
  ManageITPerms.applyNav();
  refreshLmsPortalCard();
  document.getElementById('screen-login').classList.remove('active');
  document.getElementById('screen-app').classList.add('active');
}

const BRANDS = {
  sms: { mark: 'Manage', accent: 'IT', company: 'Storage Management Systems (PTY) Ltd', title: 'ManageIT — Storage Management Systems' },
  lms: { mark: 'L', accent: 'MS', company: 'Liquid Management Systems', title: 'LMS — Liquid Management Systems' }
};

function setBrand(id) {
  const brand = BRANDS[id] ? id : 'sms';
  if (brand === 'lms' && !loginLmsAllowed) return;
  const info = BRANDS[brand];
  document.documentElement.dataset.brand = brand;
  sessionStorage.setItem('manageit_brand', brand);
  document.title = info.title;
  document.querySelectorAll('[data-brand-mark]').forEach(el => { el.textContent = info.mark; });
  document.querySelectorAll('[data-brand-accent]').forEach(el => { el.textContent = info.accent; });
  document.querySelectorAll('[data-brand-company]').forEach(el => { el.textContent = info.company; });
  document.querySelectorAll('.login-brand').forEach(btn => {
    const on = btn.dataset.brand === brand;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

let loginLmsAllowed = false;
let loginLmsCheckTimer = null;

function setLoginLmsVisible(allowed) {
  loginLmsAllowed = !!allowed;
  const lmsBtn = document.getElementById('brandLms');
  const brands = document.getElementById('loginBrands');
  if (lmsBtn) {
    lmsBtn.classList.toggle('hidden', !loginLmsAllowed);
    lmsBtn.setAttribute('aria-hidden', loginLmsAllowed ? 'false' : 'true');
  }
  if (brands) brands.classList.toggle('sms-only', !loginLmsAllowed);
  if (!loginLmsAllowed && document.documentElement.dataset.brand === 'lms') setBrand('sms');
}

async function refreshLoginLmsVisibility() {
  const sal = normalizeSalNumber(val('loginSal') || '');
  if (!sal || !isValidSalNumber(sal)) {
    setLoginLmsVisible(false);
    return;
  }
  const localUser = DB.users.find(u => u.salNumber === sal && u.status === 'Active');
  const localAllowed = !!(localUser && localUser.canAccessLms);
  if (DB.useApi && DB._apiAvailable) {
    const apiAllowed = await ManageITApi.checkLmsAccess(sal);
    if (apiAllowed !== null) {
      setLoginLmsVisible(apiAllowed);
      return;
    }
  }
  setLoginLmsVisible(localAllowed);
}

function scheduleLoginLmsVisibility() {
  clearTimeout(loginLmsCheckTimer);
  loginLmsCheckTimer = setTimeout(() => { refreshLoginLmsVisibility(); }, 250);
}

setLoginLmsVisible(false);
setBrand('sms');

function finishLogin(user, permissions, roleDisplayName) {
  if (user.status === 'Inactive') return toast('This account is inactive. Contact your administrator.', 'error');
  const brand = document.documentElement.dataset.brand || 'sms';
  if (brand === 'lms' && !user.canAccessLms) {
    setBrand('sms');
    setLoginLmsVisible(false);
    return toast('You do not have access to LMS. Contact your administrator.', 'error');
  }
  applyLoggedInUI(user, permissions, roleDisplayName);
  applyPortalUI();
  DB.logActivity(user.firstName + ' ' + user.lastName, 'Login', 'Login', 'User logged in successfully');
  if (brand === 'lms') {
    sessionStorage.setItem('manageit_can_access_lms', '1');
    location.href = '/lms/';
    return;
  }
  sessionStorage.removeItem('manageit_can_access_lms');
  navTo('home');
}

async function login() {
  const sal = val('loginSal');
  const pwd = val('loginPassword');
  UI.clearFormErrors(['loginSal', 'loginPassword']);
  if (!sal) { UI.setFieldError('loginSal', 'Enter your SAL number'); return toast('Please enter your SAL number.', 'error'); }
  if (!pwd) { UI.setFieldError('loginPassword', 'Enter your password'); return toast('Please enter your password.', 'error'); }
  const salNormalized = normalizeSalNumber(sal);
  if (!isValidSalNumber(salNormalized)) {
    UI.setFieldError('loginSal', 'Enter a valid SAL number');
    return toast('Enter a valid SAL number (letters, numbers, . _ - allowed, max 20 characters).', 'error');
  }
  const brand = document.documentElement.dataset.brand || 'sms';

  if (DB.useApi && DB._apiAvailable) {
    const btn = document.getElementById('loginBtn');
    await UI.withButtonLoading(btn, 'Signing in…', async () => {
      const data = await ManageITApi.login(salNormalized, pwd, brand);
      if (!data.success) throw new Error(data.message || 'Login failed');
      ManageITApi.setToken(data.token);
      DB._apiReady = true;
      try {
        await DB.loadFromApi();
        showConnectionStatus('connected');
      } catch (e) {
        ManageITApi.clearToken();
        DB._apiReady = false;
        throw new Error('Login succeeded but could not load data. Please try again.');
      }
      finishLogin(data.user, data.permissions, data.roleDisplayName);
    }).catch(err => toast(err.message || 'Login failed', 'error'));
    return;
  }

  const user = DB.users.find(u => u.salNumber === salNormalized);
  if (!user) return toast('SAL number not found. Please try again.', 'error');
  if (user.password !== pwd) return toast('Incorrect password. Please try again.', 'error');
  finishLogin(user, null, null);
}

function logout() {
  confirm('Logout', 'Are you sure you want to logout?', 'Logout', 'btn-danger', () => {
    if (currentUser) DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Logout', 'App', 'User logged out');
    sessionStorage.removeItem('manageit_session');
    sessionStorage.removeItem('manageit_can_access_lms');
    ManageITApi.clearToken();
    DB._apiReady = false;
    currentUser = null;
    document.getElementById('screen-app').classList.remove('active');
    document.getElementById('screen-login').classList.add('active');
    setVal('loginSal', '');
    setVal('loginPassword', '');
    setLoginLmsVisible(false);
    setBrand('sms');
    showConnectionStatus(DB._apiAvailable ? 'available' : 'offline');
  });
}

// Login on Enter key
document.getElementById('loginPassword').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
document.getElementById('loginSal').addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('loginPassword').focus(); });
document.getElementById('loginSal').addEventListener('input', scheduleLoginLmsVisibility);
document.getElementById('loginSal').addEventListener('blur', () => { refreshLoginLmsVisibility(); });
document.getElementById('loginBtn').addEventListener('click', login);

// ============================================
// PORTALS
// Screen modules live under frontend/public/portals/<portal>/ — see portals/README.md
// ============================================
let activePortal = null;

const PORTAL_PAGES = {
  stockit: ['stockithome', 'inventorylist', 'jobstock', 'transactions', 'audit', 'reconciliation', 'bom', 'pastel', 'approvals'],
  master: ['masterhome', 'jobmanagement', 'generalstock', 'productmanagement', 'addstorage', 'assetmanagement'],
  admin: ['adminhome', 'adminusers', 'settings', 'rolematrix', 'usermanagement', 'adduser'],
  reports: ['dashboard', 'quickactions', 'kpi', 'exports', 'useractivity', 'workactivity']
};

const PORTAL_LANDING = { stockit: 'stockithome', master: 'masterhome', admin: 'adminhome', reports: 'dashboard' };

function invLabel(text) {
  if (!text) return text;
  return String(text).replace(/\bStock\b/g, 'Inventory');
}

function portalForPage(pageId) {
  for (const [portal, pages] of Object.entries(PORTAL_PAGES)) {
    if (pages.includes(pageId)) return portal;
  }
  return null;
}

function triggerSidebarNavEnter(sidebar) {
  if (!sidebar) return;
  sidebar.classList.remove('sidebar-nav-enter', 'sidebar-nav-done');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sidebar.classList.add('sidebar-nav-enter');
      window.clearTimeout(sidebar._navEnterTimer);
      sidebar._navEnterTimer = window.setTimeout(() => {
        sidebar.classList.add('sidebar-nav-done');
      }, 900);
    });
  });
}

function applyPortalUI() {
  const sidebar = document.getElementById('sidebar');
  const header = document.getElementById('sidebarPortalHeader');
  const isHub = !activePortal;
  document.body.classList.toggle('portal-hub', isHub);
  document.body.classList.toggle('portal-active', !isHub);
  if (sidebar) sidebar.classList.toggle('portal-visible', !isHub);
  if (sidebar && !isHub) {
    triggerSidebarNavEnter(sidebar);
  } else if (sidebar) {
    sidebar.classList.remove('sidebar-nav-enter', 'sidebar-nav-done');
    window.clearTimeout(sidebar._navEnterTimer);
  }
  if (header) header.classList.toggle('hidden', isHub);
  qsa('.portal-nav').forEach(el => el.classList.add('hidden'));
  if (activePortal) {
    const nav = document.getElementById('nav-portal-' + activePortal);
    if (nav) {
      nav.classList.remove('hidden');
      nav.classList.remove('portal-nav-animate');
      requestAnimationFrame(() => {
        nav.classList.add('portal-nav-animate');
      });
    }
    const titles = { stockit: 'Stock-IT', master: 'Master', admin: 'Admin', reports: 'Reports' };
    const titleEl = document.getElementById('sidebarPortalTitle');
    if (titleEl) titleEl.textContent = titles[activePortal] || activePortal;
  }
}

function enterPortal(portalId, landingPage) {
  activePortal = portalId;
  applyPortalUI();
  navTo(landingPage || PORTAL_LANDING[portalId] || 'home', null, true);
}

function exitPortal() {
  activePortal = null;
  applyPortalUI();
  navTo('home', null, true);
}

function userCanAccessLms(user = currentUser) {
  if (!user) return false;
  if (user.canAccessLms === true || user.canAccessLms === 1 || user.canAccessLms === '1') return true;
  if (user.canAccessLms === false || user.canAccessLms === 0 || user.canAccessLms === '0') return false;
  return user.role === 'admin';
}

function refreshLmsPortalCard() {
  const card = document.getElementById('portalCardLms');
  if (!card) return;
  card.classList.toggle('hidden', !userCanAccessLms());
}

function openLmsPortal() {
  if (!userCanAccessLms()) {
    return toast('You do not have access to LMS. Contact your administrator.', 'error');
  }
  sessionStorage.setItem('manageit_can_access_lms', '1');
  sessionStorage.setItem('manageit_brand', 'lms');
  if (currentUser) {
    DB.logActivity(
      currentUser.firstName + ' ' + currentUser.lastName,
      'Open LMS',
      'Portals',
      'Opened LMS Scope of Work from ManageIT portals'
    );
  }
  location.href = '/lms/';
}

// ============================================
// NAVIGATION
// ============================================
function navTo(pageId, navEl, skipPortalInfer) {
  if (pageId === 'jobcard') pageId = 'bom';
  UI.toggleMobileSidebar(false);

  const pagePerms = {
    usermanagement: 'UserManagement', adduser: 'UserManagement', adminusers: 'UserManagement',
    settings: 'SystemSettings', adminhome: 'UserManagement',
    kpi: 'ViewReports', exports: 'ExportReports', useractivity: 'ViewReports', workactivity: 'ViewReports',
    transactions: 'TransactionHistory', generalstock: 'StockNumber', inventorylist: 'StockNumber',
    stockithome: 'StockNumber', jobstock: 'StockNumber',
    bom: 'StockNumber', pastel: 'StockNumber', productmanagement: 'StockNumber',
    reconciliation: 'StockAdjustments', audit: 'StockTake', addstorage: 'StockLocation',
    assetmanagement: 'AssetManagement',
    approvals: 'StockAdjustments', rolematrix: 'UserManagement'
  };
  const pagePermAny = {
    adminhome: ['UserManagement', 'SystemSettings'],
    masterhome: ['StockNumber', 'StockLocation', 'AssetManagement']
  };
  const requiredAny = pagePermAny[pageId];
  if (requiredAny && currentUser && !requiredAny.some(code => ManageITPerms.canView(code))) {
    toast('You do not have permission to access this page.', 'error');
    return;
  }
  const required = pagePerms[pageId];
  if (required && !requiredAny && currentUser && !ManageITPerms.canView(required)) {
    toast('You do not have permission to access this page.', 'error');
    return;
  }
  if (pageId === 'approvals' && currentUser && !ManageITPerms.hasAnyApprovePermission()) {
    toast('You do not have approval permissions.', 'error');
    return;
  }

  if (pageId === 'home') {
    activePortal = null;
    applyPortalUI();
  } else if (!skipPortalInfer) {
    const portal = portalForPage(pageId);
    if (portal && portal !== activePortal) {
      activePortal = portal;
      applyPortalUI();
    }
  }

  // Hide all pages
  qsa('.page').forEach(p => p.classList.remove('active'));
  qsa('.nav-item').forEach(n => n.classList.remove('active'));
  qsa('.nav-subitem').forEach(n => n.classList.remove('active'));

  // Show target page
  const page = document.getElementById('page-' + pageId);
  if (page) page.classList.add('active');

  // Mark nav active
  const navItem = qs(`[data-page="${pageId}"]`);
  if (navItem) navItem.classList.add('active');

  // Update header title
  const titles = {
    home: 'ManageIT Portals', stockithome: 'Stock-IT Home', dashboard: 'Dashboard', quickactions: 'Quick Actions',
    jobmanagement: 'Job Management', assetmanagement: 'Asset Management', generalstock: 'Inventory Management', inventorylist: 'Inventory List',
    jobstock: 'Allocated Inventory', reconciliation: 'Inventory Reconciliation',
    bom: 'BOM', pastel: 'Pastel Alignment', productmanagement: 'Product Management',
    addstorage: 'Storage Locations', transactions: 'Inventory Transactions',
    audit: 'Inventory Audit', usermanagement: 'User Management',
    adduser: 'Add / Edit User', kpi: 'KPI Reports', exports: 'Export Reports',
    useractivity: 'User Activity', workactivity: 'Work Activity',
    masterhome: 'Master Registers',
    adminhome: 'Admin Dashboard', adminusers: 'User Management', settings: 'System Settings',
    approvals: 'Pending Approvals', rolematrix: 'Role Permissions'
  };
  document.getElementById('headerTitle').textContent = titles[pageId] || pageId;

  // Refresh page data
  refreshPage(pageId);
}

function toggleSubMenu(key, el) {
  const sub = document.getElementById('sub-' + key);
  const isOpen = sub.classList.contains('open');
  // Close all
  qsa('.nav-submenu').forEach(s => s.classList.remove('open'));
  qsa('.nav-item').forEach(n => n.classList.remove('open'));
  if (!isOpen) {
    sub.classList.add('open');
    el.classList.add('open');
  }
}

function refreshPage(pageId) {
  switch(pageId) {
    case 'home': renderPortalHub(); break;
    case 'stockithome': renderStockITHome(); break;
    case 'inventorylist': renderInventoryList(); break;
    case 'dashboard': renderDashboard(); break;
    case 'quickactions': if (typeof renderQuickActions === 'function') renderQuickActions(); break;
    case 'jobmanagement': renderJobList(); break;
    case 'generalstock': renderStockList(); ManageITPerms.applyStockFormFields(); break;
    case 'jobstock': renderJobStockTable(); break;
    case 'transactions': renderTransactionLists(); if (typeof initSerialDropdowns === 'function') initSerialDropdowns(); break;
    case 'reconciliation': if (window.AuditWF) AuditWF.renderReconPage(); break;
    case 'bom': if (window.Engineering) Engineering.renderBom(); break;
    case 'pastel': if (window.Engineering) Engineering.renderPastel(); break;
    case 'productmanagement': if (window.Engineering) Engineering.renderProducts(); break;
    case 'audit': if (window.AuditWF) AuditWF.renderAuditPage(); break;
    case 'addstorage': renderStorageList(); break;
    case 'assetmanagement': renderAssetManagementPage(); break;
    case 'usermanagement': renderUserMgmtTable(); break;
    case 'adduser': renderUserList(); break;
    case 'kpi': refreshKPIs(); break;
    case 'useractivity': renderActivityTable(); break;
    case 'workactivity': renderWorkActivityTable(); break;
    case 'masterhome': renderMasterHome(); break;
    case 'adminhome': renderAdminHome(); break;
    case 'adminusers': renderAdminUsersTable(); break;
    case 'approvals': renderApprovalsTable(); break;
    case 'rolematrix': renderRoleMatrix(); break;
    case 'settings': break;
  }
}

// ============================================
// POPULATE SELECT OPTIONS
// ============================================
function populateSelects() {
  qsa('#fJobType, #trFJobType').forEach(sel => { sel.innerHTML = UI.jobTypeOptions(); });
  const jtFilter = document.getElementById('jobTypeFilter');
  if (jtFilter) jtFilter.innerHTML = '<option value="">All Categories</option>' + JOB_TYPES.map(t => `<option value="${UI.esc(t)}">${UI.esc(UI.jobTypeLabel(t))}</option>`).join('');

  // Job Category (A–Z) on stock / transaction forms
  const catOpts = '<option value="">Select category…</option>' + JOB_CATEGORIES.map(c => `<option value="${UI.esc(c)}">${UI.esc(c)}</option>`).join('');
  qsa('#fJobCatStock, #biFJobCat, #boFJobCat, #trFJobCat').forEach(sel => { sel.innerHTML = catOpts; });

  // BOM / product discipline master
  const discOpts = getDisciplines().map(d => `<option value="${UI.esc(d)}">${UI.esc(d)}</option>`).join('');
  qsa('#bomDiscipline, #productBomDiscipline').forEach(sel => {
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = discOpts;
    if (cur && [...sel.options].some(o => o.value === cur)) sel.value = cur;
  });

  // Stock / inventory categories
  const stockCatOpts = STOCK_CATEGORIES.map(c => `<option value="${UI.esc(c)}">${UI.esc(c)}</option>`).join('');
  const stockCatFilterOpts = '<option value="">All Categories</option>' + stockCatOpts;
  const stockCatFormOpts = '<option value="">Select category…</option>' + stockCatOpts;
  qsa('#invListCatFilter, #stockCategoryFilter, #biCatFilter').forEach(sel => { sel.innerHTML = stockCatFilterOpts; });
  qsa('#fStockCategory').forEach(sel => { sel.innerHTML = stockCatFormOpts; });
  qsa('#biFCategory').forEach(sel => { sel.innerHTML = stockCatOpts; });

  // Storage locations
  refreshStorageSelects();
}

function refreshStorageSelects() {
  const locs = DB.storageLocations.length ? DB.storageLocations.map(l => l.name) : DEFAULT_STORAGE_LOCATIONS;
  const unique = [...new Set(locs.filter(Boolean))];
  const opts = '<option value="">Select location…</option>' + unique.map(l => `<option value="${UI.esc(l)}">${UI.esc(l)}</option>`).join('');
  qsa('#fStorageLocation, #biFStoreLoc, #relFToLoc').forEach(sel => {
    const cur = sel.value;
    sel.innerHTML = opts;
    if (cur) setSelectValueKeep(sel.id, cur);
  });
}

// ============================================
// PORTAL HUB (ManageIT home)
// Screen renders live under portals/<portal>/
// ============================================
function renderPortalHub() {
  const dateEl = document.getElementById('homeDate');
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }
  refreshLmsPortalCard();
  if (typeof hydrateIcons === 'function') hydrateIcons(document.getElementById('page-home'));
  ManageITPerms.applyNav();
}

// ============================================
// INIT
// ============================================
function setupUX() {
  UI.setupModalA11y();
  UI.applyTableDensity();
  UI.setupBarcodeField('biFStockNum');
  UI.setupBarcodeField('boFStockNum');
  FormDirty.watch('jobForm', ['fJobNumber', 'fJobType', 'fJobDesc', 'fJobOrderConf', 'fJobStatus']);
  FormDirty.watch('stockForm', ['fStockNumber', 'fPartDesc', 'fStockCategory', 'fPartNumber', 'fSerialNumber', 'fQty', 'fPoNumber', 'fStorageLocation', 'fTrayBin', 'fStockJobNum', 'fJobCatStock']);
  FormDirty.watch('userForm', ['fUserFirstName', 'fUserLastName', 'fUserSal', 'fUserPassword', 'fUserRole', 'fUserStatus']);
  document.getElementById('biFStockNum')?.addEventListener('input', () => updateTxSteps('bi', val('biFStockNum') ? 2 : 1));
  document.getElementById('biFQty')?.addEventListener('input', () => updateTxSteps('bi', val('biFQty') ? 2 : (val('biFStockNum') ? 2 : 1)));
  document.getElementById('boFStockNum')?.addEventListener('input', () => updateTxSteps('bo', val('boFStockNum') ? 2 : 1));
  document.getElementById('boFQty')?.addEventListener('input', () => updateTxSteps('bo', val('boFQty') ? 2 : (val('boFStockNum') ? 2 : 1)));
}

window.enterPortal = enterPortal;
window.exitPortal = exitPortal;
window.openLmsPortal = openLmsPortal;
window.invLabel = invLabel;

async function init() {
  showAppLoader(true);
  await DB.initData();
  if (typeof refreshLoginLmsVisibility === 'function') refreshLoginLmsVisibility();
  if (window.Engineering && typeof Engineering.ensure === 'function') Engineering.ensure();
  populateSelects();
  setupUX();
  if (typeof initSerialDropdowns === 'function') initSerialDropdowns();

  // Apply settings to inputs
  if (DB.settings.company) setVal('settingCompany', DB.settings.company);
  if (DB.settings.lowStockThreshold) setVal('settingLowStock', DB.settings.lowStockThreshold);
  const lsa = document.getElementById('settingLowStockAlert');
  if (lsa) lsa.checked = DB.settings.lowStockAlert !== false;
  const ala = document.getElementById('settingActivityLog');
  if (ala) ala.checked = DB.settings.activityLog !== false;

  // Hide job fields in book-in/out initially
  setBookInMode('general');
  applyPortalUI();

  // Restore session when token is valid (validated via /api/auth/me)
  if (ManageITApi.getToken() && DB._apiReady) {
    try {
      const profile = await ManageITApi.me();
      const user = profile.user || profile;
      if (user.status === 'Inactive') {
        handleSessionExpired('This account is inactive. Contact your administrator.');
        showAppLoader(false);
        return;
      }
      applyLoggedInUI(user, profile.permissions, profile.roleDisplayName);
      applyPortalUI();
      navTo('home');
      showAppLoader(false);
      return;
    } catch (e) {
      handleSessionExpired('Session expired. Please sign in again.');
      showAppLoader(false);
      return;
    }
  }
  applyPortalUI();
  showAppLoader(false);
}

function showAppLoader(show) {
  let el = document.getElementById('appLoader');
  if (!el) {
    el = document.createElement('div');
    el.id = 'appLoader';
    el.className = 'app-loader';
    el.innerHTML = '<div class="app-loader-spinner"></div><div class="app-loader-text">Loading ManageIT…</div>';
    document.body.appendChild(el);
  }
  el.classList.toggle('visible', show);
}

// ============================================
// IMPORT (Excel / CSV)
// ============================================

let importState = {
  type: 'stock',      // 'stock' | 'jobs' | 'users' | 'storage' | 'assets'
  rawRows: [],
  headers: [],
  mapping: {},
  rowInfo: [],
  selected: new Set(),
  step: 1,
  lockType: false
};

const IMPORT_TYPE_LABELS = {
  stock: 'Inventory Items',
  jobs: 'Jobs',
  users: 'Users',
  storage: 'Storage Locations',
  assets: 'Assets'
};

// Field definitions for each import type.
// type + max mirror the SQL column definitions so Excel and SQL accept the same values.
const IMPORT_FIELDS = {
  stock: [
    { key: 'stockNumber',    label: 'Inventory Number',  required: true,  max: 30,  aliases: ['inventory number','inventory #','inventory no','stock number','stock #','stock no','stocknumber','stock_number','item number','item no','code','inventory code','item code'] },
    { key: 'partNumber',     label: 'Part Number',       required: false, max: 50,  aliases: ['part number','part #','part no','partnumber','part_number','part num'] },
    { key: 'partDescription',label: 'Part Description',  required: false, max: 255, aliases: ['description','part description','desc','part desc','item description','part name'] },
    { key: 'serialNumber',   label: 'Serial Number',     required: false, max: 50,  aliases: ['serial','serial number','serial no','serialnumber','serial_number','s/n'] },
    { key: 'quantity',       label: 'Quantity',          required: false, type: 'int', aliases: ['quantity','qty','amount','stock qty','quantity on hand','qoh','unposted','on hand','onhand'] },
    { key: 'stockCategory',  label: 'Stock Category',    required: false, max: 30,  aliases: ['stock category','stock type','category','type','cat','group'] },
    { key: 'storageLocation',label: 'Storage Location',  required: false, max: 100, aliases: ['storage location','location','store','storage','bin location','warehouse'] },
    { key: 'trayBin',        label: 'Tray / Bin',        required: false, max: 50,  aliases: ['tray / bin','tray/bin','tray bin','traybin','tray','bin','bin number','tray number','slot'] },
    { key: 'poNumber',       label: 'PO Number',         required: false, max: 50,  aliases: ['po number','po#','purchase order','po','order number','po no'] },
    { key: 'jobNumber',      label: 'Job Number',        required: false, max: 30,  aliases: ['job number','job#','job no','job','job num'] },
    { key: 'jobCategory',    label: 'Job Category',      required: false, max: 1,   aliases: ['job category','job cat','job type category','job type','jobcategory'] },
  ],
  jobs: [
    { key: 'jobNumber',      label: 'Job Number',        required: true,  max: 30,  aliases: ['job number','job#','job no','job','job num','job_number'] },
    { key: 'jobDescription', label: 'Job Description',   required: true,  max: 255, aliases: ['job description','description','desc','job name','title','job desc'] },
    { key: 'jobType',        label: 'Job Category',      required: false, max: 1,   aliases: ['job category','job type','job cat','jobcategory','jobtype','category code','type','category'] },
    { key: 'orderConfirmation',label: 'Order Confirmation',required: false,max: 100, aliases: ['order confirmation','order conf','oc','order ref','reference','order number'] },
    { key: 'status',         label: 'Status',            required: false, max: 20,  aliases: ['status','job status','state'] },
  ],
  users: [
    { key: 'salNumber',      label: 'SAL Number',        required: true,  type: 'sal', max: 20, aliases: ['sal number','sal#','sal no','sal no.','sal','employee number','emp no','staff number','employee #','salnumber'] },
    { key: 'firstName',      label: 'First Name',        required: true,  max: 50,  aliases: ['first name','firstname','first','given name','full name','fullname','employee name'] },
    { key: 'lastName',       label: 'Last Name',         required: false, max: 50,  aliases: ['last name','lastname','surname','last','family name'] },
    { key: 'password',       label: 'Password',          required: false, type: 'raw', max: 255, aliases: ['password','pass','pwd'] },
    { key: 'role',           label: 'Role',              required: false, max: 30,  aliases: ['role','user role','access','level','user type'] },
    { key: 'status',         label: 'Status',            required: false, max: 20,  aliases: ['status','active','state'] },
    { key: 'canAccessLms',   label: 'LMS Access',        required: false, max: 10,  aliases: ['lms','lms access','can access lms','canaccesslms','scope of work'] },
  ],
  storage: [
    { key: 'name',           label: 'Location Name',     required: true,  max: 100, aliases: ['location name','location','name','storage location','store','warehouse'] },
    { key: 'description',    label: 'Description',       required: false, max: 255, aliases: ['description','desc','details','notes'] },
    { key: 'building',       label: 'Building / Area',   required: false, max: 100, aliases: ['building','building / area','area','zone','section'] },
    { key: 'type',           label: 'Type',              required: false, max: 50,  aliases: ['type','location type','storage type','hanel','shelf','rack'] },
  ],
  assets: [
    { key: 'assetNumber',    label: 'Asset Number',      required: true,  max: 30,  aliases: ['asset number','asset #','asset no','assetnumber','asset_number','tag number'] },
    { key: 'assetName',      label: 'Asset Name',        required: true,  max: 255, aliases: ['asset name','equipment name','name','title'] },
    { key: 'description',    label: 'Description',       required: false, max: 500, aliases: ['description','desc','details','notes'] },
    { key: 'category',       label: 'Category',          required: false, max: 50,  aliases: ['category','asset category','asset type','type'] },
    { key: 'manufacturer',   label: 'Manufacturer',      required: false, max: 100, aliases: ['manufacturer','make','brand','vendor'] },
    { key: 'model',          label: 'Model',             required: false, max: 100, aliases: ['model','model number','model no'] },
    { key: 'serialNumber',   label: 'Serial Number',     required: false, max: 80,  aliases: ['serial','serial number','serial no','s/n'] },
    { key: 'assetTag',       label: 'Asset Tag',         required: false, max: 50,  aliases: ['asset tag','tag','barcode','qr'] },
    { key: 'status',         label: 'Status',            required: false, max: 20,  aliases: ['status','asset status','state'] },
    { key: 'condition',      label: 'Condition',         required: false, max: 20,  aliases: ['condition','asset condition'] },
    { key: 'storageLocation',label: 'Location',          required: false, max: 100, aliases: ['location','storage location','storage','warehouse','site'] },
    { key: 'jobNumber',      label: 'Job Number',        required: false, max: 30,  aliases: ['job number','job','allocated job'] },
    { key: 'assignedTo',     label: 'Assigned To',       required: false, max: 100, aliases: ['assigned to','custodian','owner','assigned'] },
    { key: 'department',     label: 'Department',        required: false, max: 100, aliases: ['department','dept','division'] },
    { key: 'purchaseDate',   label: 'Purchase Date',     required: false, type: 'date', aliases: ['purchase date','acquired','date purchased'] },
    { key: 'purchaseCost',   label: 'Purchase Cost',     required: false, type: 'decimal', aliases: ['purchase cost','cost','purchase price'] },
    { key: 'currentValue',   label: 'Current Value',     required: false, type: 'decimal', aliases: ['current value','book value','net value','value'] },
    { key: 'warrantyExpiry', label: 'Warranty Expiry',   required: false, type: 'date', aliases: ['warranty expiry','warranty','warranty end'] },
    { key: 'nextInspectionDue', label: 'Next Inspection', required: false, type: 'date', aliases: ['next inspection','inspection due','next inspection due'] },
  ]
};

// ============================================
// IMPORT VALUE RULES (shared by Excel + SQL)
// Text may only contain letters, digits, spaces and . , - _ / ( ) & # ' + : %
// Numbers accept Excel's comma decimal (1234,56) and store SQL's dot form (1234.56)
// ============================================
const IMPORT_TEXT_ALLOWED = /^[\p{L}\p{N} .,\-_\/()&#'+:%=]*$/u;

function importCleanText(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

function importSanitizeText(raw) {
  let text = importCleanText(raw);
  if (!text) return '';
  if (!IMPORT_TEXT_ALLOWED.test(text)) {
    text = text.replace(/[^\p{L}\p{N} .,\-_\/()&#'+:%=@]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  return text;
}

function importNormalizeNumber(raw) {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw === 'number') return isFinite(raw) ? { ok: true, value: raw } : { ok: false };

  let s = String(raw).trim();
  if (!s) return { ok: true, value: null };

  // Excel / sheet placeholders for blank — not real numbers
  if (/^[-–—−]+$/.test(s) || /^(n\/?a|null|none|blank|#n\/a)$/i.test(s)) {
    return { ok: true, value: null };
  }

  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/[R$€£]/gi, '').replace(/[\s\u00A0]/g, '');
  if (s.endsWith('-')) { negative = true; s = s.slice(0, -1); }
  if (s.startsWith('-') || s.startsWith('−')) { negative = true; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  s = s.trim();
  if (!s) return { ok: true, value: null };

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  if (hasComma && hasDot) {
    const decSep = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const thouSep = decSep === ',' ? '.' : ',';
    s = s.split(thouSep).join('');
    s = s.split(decSep).join('.');
  } else if (hasComma) {
    const parts = s.split(',');
    const thousands = parts.length > 2 ||
      (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && /^\d+$/.test(parts[0]));
    s = thousands ? parts.join('') : parts.join('.');
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false };
  const n = parseFloat(s);
  if (!isFinite(n)) return { ok: false };
  return { ok: true, value: negative ? -n : n };
}

function importIsoDate(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Safe merge for import updates: empty / null source cells do not wipe existing values.
 * Numeric keys only apply when the spreadsheet provided a real number (not blank).
 */
function importMergeUpdate(existing, patch, { numericKeys = [] } = {}) {
  const out = { ...existing };
  Object.keys(patch).forEach(key => {
    const v = patch[key];
    if (numericKeys.includes(key)) {
      if (v === null || v === undefined || v === '') return;
      out[key] = v;
      return;
    }
    if (v === null || v === undefined) return;
    if (typeof v === 'string' && !String(v).trim()) return;
    out[key] = v;
  });
  return out;
}

function importNormalizeDate(raw) {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (raw instanceof Date) return isNaN(raw) ? { ok: false } : { ok: true, value: importIsoDate(raw) };

  if (typeof raw === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + raw * 86400000);
    return isNaN(d) ? { ok: false } : { ok: true, value: importIsoDate(d) };
  }

  const s = String(raw).trim();
  if (!s) return { ok: true, value: null };

  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d) ? { ok: false } : { ok: true, value: importIsoDate(d) };
  }
  m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
  if (m) {
    const d = new Date(+m[3], +m[2] - 1, +m[1]);
    return isNaN(d) ? { ok: false } : { ok: true, value: importIsoDate(d) };
  }
  const parsed = new Date(s);
  return isNaN(parsed) ? { ok: false } : { ok: true, value: importIsoDate(parsed) };
}

function parseSpreadsheetSheet(sheet) {
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!matrix.length) return { rows: [], headers: [], headerRowIndex: 0 };

  const norm = cell => String(cell || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const headerKeywords = [
    'code', 'description', 'desc', 'unposted', 'onhand', 'quantity', 'qty', 'group', 'unit', 'cost', 'value',
    'jobnumber', 'job', 'salnumber', 'sal', 'firstname', 'lastname', 'partnumber', 'inventorynumber', 'stocknumber',
    'location', 'locationname', 'role', 'password', 'status', 'category', 'assetnumber', 'assetname', 'assettag',
    'manufacturer', 'model', 'traybin', 'tray', 'bin', 'ponumber', 'orderconfirmation', 'building', 'department',
    'assignedto', 'condition', 'serialnumber', 'discipline', 'source', 'countedqty'
  ];
  const idKeys = new Set([
    'code', 'stocknumber', 'inventorynumber', 'jobnumber', 'salnumber', 'sal',
    'locationname', 'location', 'assetnumber', 'partnumber', 'itemcode', 'stockcode'
  ]);
  const descKeys = [
    'description', 'desc', 'firstname', 'fullname', 'assetname', 'lastname', 'partdescription', 'name'
  ];
  let headerIdx = -1;
  let bestScore = 0;

  matrix.forEach((row, i) => {
    const cells = row.map(norm).filter(Boolean);
    if (!cells.length) return;
    const hasCode = cells.some(c => idKeys.has(c) || [...idKeys].some(k => c.includes(k) && c.length <= k.length + 4));
    const hasDesc = cells.some(c => descKeys.some(k => c === k || c.includes(k)));
    const score = cells.filter(c => headerKeywords.some(k => c === k || c.includes(k))).length;
    if ((hasCode || hasDesc) && score > bestScore) {
      bestScore = score;
      headerIdx = i;
    }
  });

  if (headerIdx < 0) {
    headerIdx = matrix.findIndex(row => {
      const cells = row.map(norm);
      return cells.some(c => idKeys.has(c) || c.includes('number')) &&
        cells.some(c => descKeys.some(k => c === k || c.includes(k)));
    });
  }
  if (headerIdx < 0) headerIdx = 0;

  const headers = matrix[headerIdx].map((h, i) => {
    const label = String(h || '').trim();
    return label || `Column_${i + 1}`;
  });

  const rows = [];
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const obj = {};
    headers.forEach((h, j) => { obj[h] = matrix[i][j] ?? ''; });
    if (Object.values(obj).every(v => String(v ?? '').trim() === '')) continue;
    rows.push(obj);
  }
  return { rows, headers, headerRowIndex: headerIdx };
}

function importSkipStockRow(values, row) {
  const code = String(values.stockNumber || '').trim();
  const desc = String(values.partDescription || '').trim();
  const rowText = Object.values(row || {}).map(v => String(v ?? '').trim()).filter(Boolean).join(' ');
  const allText = [code, desc, rowText].filter(Boolean).join(' ');

  if (!allText) return true;
  if (/^prepared by\b/i.test(allText) || /inventory valuation/i.test(allText)) return true;
  if (/^total\b/i.test(code) || /^total\b/i.test(desc)) return true;
  if (/inventory category/i.test(allText)) return true;
  if (code.toLowerCase() === 'code' && !desc) return true;
  return false;
}

function importValidateRow(row, fields, mapping) {
  const values = {};
  const issues = [];

  fields.forEach(f => {
    const header = mapping[f.key];
    const raw = header ? row[header] : '';
    const type = f.type || 'text';

    if (type === 'int' || type === 'decimal') {
      const res = importNormalizeNumber(raw);
      if (!res.ok) { issues.push(`${f.label}: not a valid number`); values[f.key] = null; return; }
      values[f.key] = res.value === null ? null : (type === 'int' ? Math.round(res.value) : res.value);
      return;
    }

    if (type === 'date') {
      const res = importNormalizeDate(raw);
      if (!res.ok) { issues.push(`${f.label}: not a valid date`); values[f.key] = null; return; }
      values[f.key] = res.value;
      return;
    }

    if (type === 'digits') {
      const digits = String(raw ?? '').replace(/[\s\u00A0]/g, '');
      if (digits && !/^\d+$/.test(digits)) { issues.push(`${f.label}: digits only`); }
      values[f.key] = digits;
    } else if (type === 'sal') {
      const sal = normalizeSalNumber(String(raw ?? ''));
      if (sal && !isValidSalNumber(sal)) { issues.push(`${f.label}: use letters/numbers (e.g. SAL10002), max 20 chars`); }
      values[f.key] = sal;
    } else if (type === 'raw') {
      values[f.key] = String(raw ?? '').trim();
    } else {
      values[f.key] = importSanitizeText(raw);
    }

    const value = values[f.key];
    if (f.max && value && value.length > f.max) issues.push(`${f.label}: longer than ${f.max} characters`);
    if (f.required && !value) issues.push(`${f.label} is required`);
  });

  fields.forEach(f => {
    if (!f.required) return;
    if ((f.type === 'int' || f.type === 'decimal') && (values[f.key] === null || values[f.key] === undefined)) {
      issues.push(`${f.label} is required`);
    }
  });

  if (importState.type === 'stock' && importSkipStockRow(values, row)) {
    return { valid: false, skipped: true, issues: [], values };
  }

  if (importState.type === 'stock' && values.stockNumber && !values.partDescription) {
    values.partDescription = values.stockNumber;
  }

  return { valid: issues.length === 0, issues, values };
}

function openImportModal(type = 'stock') {
  if (type === 'assets' && currentUser && !ManageITPerms.canEdit('AssetManagement')) {
    return toast('You do not have permission to import assets.', 'error');
  }
  importState = { type, rawRows: [], headers: [], mapping: {}, rowInfo: [], selected: new Set(), step: 1, lockType: true };
  setImportType(type);
  document.querySelectorAll('input[name="importType"]').forEach(r => r.checked = r.value === type);
  const typePicker = document.getElementById('importTypePicker');
  if (typePicker) typePicker.classList.toggle('hidden', true);
  showImportStep(1);
  document.getElementById('importFileName').textContent = '';
  document.getElementById('importFileInput').value = '';
  document.getElementById('importModal').classList.add('open');
  document.getElementById('importNextBtn').classList.remove('hidden');
  document.getElementById('importNextBtn').disabled = true;
  document.getElementById('importRunBtn').classList.add('hidden');
  document.getElementById('importModalTitle').innerHTML = iconLabel('upload', `Import ${IMPORT_TYPE_LABELS[type] || type}`);
}

function openImportModalGeneral() {
  importState = { type: 'stock', rawRows: [], headers: [], mapping: {}, rowInfo: [], selected: new Set(), step: 1, lockType: false };
  setImportType('stock');
  document.querySelectorAll('input[name="importType"]').forEach(r => r.checked = r.value === 'stock');
  const typePicker = document.getElementById('importTypePicker');
  if (typePicker) typePicker.classList.remove('hidden');
  showImportStep(1);
  document.getElementById('importFileName').textContent = '';
  document.getElementById('importFileInput').value = '';
  document.getElementById('importModal').classList.add('open');
  document.getElementById('importNextBtn').classList.remove('hidden');
  document.getElementById('importNextBtn').disabled = true;
  document.getElementById('importRunBtn').classList.add('hidden');
  document.getElementById('importModalTitle').innerHTML = iconLabel('upload', 'Import Data');
}

function closeImportModal() {
  document.getElementById('importModal').classList.remove('open');
}

function setImportType(type) {
  importState.type = type;
}

function showImportStep(step) {
  importState.step = step;
  document.getElementById('importStep1').classList.toggle('hidden', step !== 1);
  document.getElementById('importStep2').classList.toggle('hidden', step !== 2);
  document.getElementById('importStep3').classList.toggle('hidden', step !== 3);
  const nextBtn = document.getElementById('importNextBtn');
  const runBtn = document.getElementById('importRunBtn');
  if (step === 1) { nextBtn.classList.remove('hidden'); runBtn.classList.add('hidden'); }
  if (step === 2) { nextBtn.classList.add('hidden'); runBtn.classList.remove('hidden'); }
  if (step === 3) { nextBtn.classList.add('hidden'); runBtn.classList.add('hidden'); }
}

function importGoBack() {
  showImportStep(1);
  document.getElementById('importNextBtn').classList.remove('hidden');
  document.getElementById('importNextBtn').disabled = importState.rawRows.length === 0;
}

function handleImportDrop(event) {
  event.preventDefault();
  document.getElementById('importDropzone').style.borderColor = 'var(--border)';
  const file = event.dataTransfer.files[0];
  if (file) processImportFile(file);
}

function handleImportFile(input) {
  if (input.files[0]) processImportFile(input.files[0]);
}

function processImportFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  document.getElementById('importFileName').innerHTML = iconLabel('file', file.name);
  const reader = new FileReader();

  reader.onload = function(e) {
    try {
      let rows = [];
      if (ext === 'json') {
        const parsed = JSON.parse(e.target.result);
        rows = Array.isArray(parsed) ? parsed : (parsed.data || parsed.rows || parsed.items || [parsed]);
        rows = rows.filter(r => r && typeof r === 'object');
        if (!rows.length) return toast('JSON file has no importable rows', 'error');
        importState.rawRows = rows;
        importState.headers = Object.keys(rows[0]);
      } else {
        let workbook;
        const readOpts = { type: ext === 'csv' || ext === 'txt' ? 'string' : 'array', cellDates: true };
        if (ext === 'tsv') readOpts.FS = '\t';
        if (ext === 'csv' || ext === 'txt' || ext === 'tsv') {
          workbook = XLSX.read(e.target.result, { ...readOpts, type: 'string' });
        } else {
          workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true });
        }
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const parsed = parseSpreadsheetSheet(sheet);
        rows = parsed.rows;
        if (!rows.length) return toast('File is empty or has no data rows', 'error');
        importState.rawRows = rows;
        importState.headers = parsed.headers;
        importState.headerRowIndex = parsed.headerRowIndex ?? 0;
      }

      document.getElementById('importNextBtn').disabled = false;
      const sage = importState.type === 'stock' ? detectSageInventoryMapping(importState.headers) : null;
      const previewMap = sage || autoDetectMapping(IMPORT_FIELDS[importState.type] || [], importState.headers);
      const matched = Object.keys(previewMap || {}).length;
      toast(
        sage
          ? `Sage export loaded — ${importState.rawRows.length} rows (Code / Description / Unposted)`
          : matched
            ? `File loaded — ${importState.rawRows.length} rows, ${matched} headings matched automatically`
            : `File loaded — ${importState.rawRows.length} rows, ${importState.headers.length} columns`,
        'success'
      );
    } catch(err) {
      toast('Failed to read file: ' + err.message, 'error');
    }
  };

  if (ext === 'json') reader.readAsText(file);
  else if (ext === 'csv' || ext === 'txt' || ext === 'tsv') reader.readAsText(file);
  else reader.readAsArrayBuffer(file);
}

function importNext() {
  if (!importState.rawRows.length) return toast('Please select a file first', 'error');
  buildMappingUI();
  showImportStep(2);
}

function detectSageInventoryMapping(headers) {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const byNorm = {};
  headers.forEach(h => {
    const n = norm(h);
    if (n && !byNorm[n]) byNorm[n] = h;
  });
  if (!byNorm.code || !byNorm.description) return null;

  const mapping = {
    stockNumber: byNorm.code,
    partDescription: byNorm.description
  };
  if (byNorm.unposted) mapping.quantity = byNorm.unposted;
  else if (byNorm.onhand) mapping.quantity = byNorm.onhand;
  else if (byNorm.quantity) mapping.quantity = byNorm.quantity;
  else if (byNorm.qty) mapping.quantity = byNorm.qty;
  if (byNorm.group) mapping.stockCategory = byNorm.group;
  return mapping;
}

function autoDetectMapping(fields, headers) {
  const normalise = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normHeaders = headers.map(h => ({ raw: h, norm: normalise(h) })).filter(h => h.norm);
  const candidates = [];

  fields.forEach(f => {
    const labelN = normalise(f.label);
    const aliasNs = [...new Set([f.label, ...(f.aliases || [])].map(normalise).filter(Boolean))];
    normHeaders.forEach(h => {
      let score = 0;
      if (h.norm === labelN) score = 100;
      else if (aliasNs.includes(h.norm)) score = 85;
      else {
        for (const a of aliasNs) {
          if (a.length < 4) continue;
          if (h.norm.startsWith(a) || h.norm.endsWith(a)) {
            score = Math.max(score, 45 + Math.min(a.length, 25));
          } else if (a.length >= 6 && h.norm.includes(a)) {
            score = Math.max(score, 35);
          }
        }
      }
      if (score > 0) {
        candidates.push({
          key: f.key,
          header: h.raw,
          headerNorm: h.norm,
          score,
          required: !!f.required,
          aliasLen: Math.max(...aliasNs.filter(a => a === h.norm || h.norm.includes(a)).map(a => a.length), 0)
        });
      }
    });
  });

  candidates.sort((a, b) =>
    b.score - a.score ||
    (b.required ? 1 : 0) - (a.required ? 1 : 0) ||
    b.aliasLen - a.aliasLen ||
    b.headerNorm.length - a.headerNorm.length
  );

  const mapping = {};
  const usedHeaders = new Set();
  const usedFields = new Set();
  candidates.forEach(c => {
    if (usedFields.has(c.key) || usedHeaders.has(c.headerNorm)) return;
    mapping[c.key] = c.header;
    usedFields.add(c.key);
    usedHeaders.add(c.headerNorm);
  });
  return mapping;
}

function buildMappingUI() {
  const fields = IMPORT_FIELDS[importState.type];
  importState.mapping = autoDetectMapping(fields, importState.headers);

  const sageMapping = importState.type === 'stock' ? detectSageInventoryMapping(importState.headers) : null;
  if (sageMapping) {
    importState.mapping = { ...importState.mapping, ...sageMapping };
    importState.sageFormat = true;
  } else {
    importState.sageFormat = false;
  }

  const requiredOk = fields.filter(f => f.required).every(f => importState.mapping[f.key]);
  const mappedPairs = fields
    .filter(f => importState.mapping[f.key])
    .map(f => `${importState.mapping[f.key]} → ${f.label}`);
  importState.autoMapped = requiredOk && mappedPairs.length > 0;

  const blankOpt = '<option value="">— skip this field —</option>';
  const typeLabel = IMPORT_TYPE_LABELS[importState.type] || 'rows';

  document.getElementById('importSheetInfo').textContent =
    `${importState.rawRows.length} rows · ${importState.headers.length} columns detected` +
    (importState.sageFormat
      ? ' · Sage inventory export detected'
      : (importState.autoMapped ? ` · ${mappedPairs.length} headings matched automatically` : ''));

  const mappingSelects = fields.map(f => `
    <div class="form-group">
      <label class="form-label" style="${f.required ? 'color:var(--navy)' : ''}">
        ${f.label}${f.required ? ' <span class="required">*</span>' : ''}
      </label>
      <select class="form-select" id="mapField_${f.key}" style="font-size:12px" onchange="importMappingChanged()">
        ${blankOpt}${importState.headers.map(h =>
          `<option value="${UI.esc(h)}" ${importState.mapping[f.key] === h ? 'selected' : ''}>${UI.esc(h)}</option>`
        ).join('')}
      </select>
    </div>
  `).join('');

  document.getElementById('importMappingGrid').innerHTML = importState.sageFormat
    ? `<div class="import-sage-banner">
        Sage inventory export — columns mapped automatically
        <span class="import-sage-cols">Code → Inventory Number · Description → Part Description · Unposted → Quantity</span>
      </div>`
    : (importState.autoMapped
      ? `<div class="import-sage-banner">
          Headings mapped automatically for ${UI.esc(typeLabel)}
          <span class="import-sage-cols">${mappedPairs.map(p => UI.esc(p)).join(' · ')}</span>
        </div>${mappingSelects}`
      : mappingSelects);

  const hideInvalid = document.getElementById('importHideInvalid');
  if (hideInvalid) hideInvalid.checked = !!(importState.sageFormat || importState.autoMapped);

  importRevalidate();
}

function importCollectMapping() {
  const fields = IMPORT_FIELDS[importState.type];
  const mapping = {};
  fields.forEach(f => {
    const sel = document.getElementById('mapField_' + f.key);
    const value = sel ? sel.value : importState.mapping[f.key];
    if (value) mapping[f.key] = value;
  });
  return mapping;
}

function importMappingChanged() {
  importRevalidate();
}

// Re-check every row against the shared Excel/SQL rules, then pre-select the valid ones
function importRevalidate() {
  const fields = IMPORT_FIELDS[importState.type];
  importState.mapping = importCollectMapping();
  importState.rowInfo = importState.rawRows.map(row => importValidateRow(row, fields, importState.mapping));
  importState.selected = new Set();
  importState.rowInfo.forEach((info, i) => { if (info.valid) importState.selected.add(i); });

  const validCount = importState.rowInfo.filter(i => i.valid).length;
  const infoEl = document.getElementById('importSheetInfo');
  if (infoEl && (importState.sageFormat || importState.autoMapped) && validCount > 0) {
    const label = IMPORT_TYPE_LABELS[importState.type] || 'rows';
    infoEl.textContent = `${validCount} ${label.toLowerCase()} ready to import`;
  }

  const runBtn = document.getElementById('importRunBtn');
  if (runBtn && (importState.sageFormat || importState.autoMapped) && validCount > 0) {
    runBtn.innerHTML = iconLabel('upload', `Import ${validCount} items`);
  }

  renderImportPreview();
}

function renderImportPreview() {
  const fields = IMPORT_FIELDS[importState.type].filter(f => importState.mapping[f.key]);
  const info = importState.rowInfo || [];
  const hideInvalid = document.getElementById('importHideInvalid')?.checked;

  document.getElementById('importPreviewCount').textContent = importState.rawRows.length;

  const head = document.getElementById('importPreviewHead');
  const body = document.getElementById('importPreviewBody');
  if (!head || !body) return;

  head.innerHTML = '<tr>' +
    '<th class="import-check-col"><input type="checkbox" id="importSelectAllBox" onchange="importSelectAll(this.checked)" title="Select all valid rows" /></th>' +
    '<th class="import-row-col">Row</th>' +
    fields.map(f => `<th>${UI.esc(f.label)}</th>`).join('') +
    '<th>Status</th></tr>';

  const rows = importState.rawRows
    .map((row, idx) => ({ row, idx }))
    .filter(({ idx }) => {
      const ri = info[idx];
      if (ri?.skipped) return false;
      if (hideInvalid && !ri?.valid) return false;
      return true;
    });

  if (!rows.length) {
    body.innerHTML = `<tr><td colspan="${fields.length + 3}" class="import-empty">No rows to show</td></tr>`;
    updateImportSelectionUI();
    return;
  }

  body.innerHTML = rows.map(({ idx }) => {
    const rowInfo = info[idx] || { valid: false, issues: ['Not validated'], values: {} };
    const checked = importState.selected.has(idx) ? 'checked' : '';
    const cells = fields.map(f => {
      const v = rowInfo.values[f.key];
      return `<td>${UI.esc(v === null || v === undefined ? '' : v)}</td>`;
    }).join('');
    const status = rowInfo.valid
      ? '<span class="import-status-ok">Ready</span>'
      : rowInfo.skipped
        ? ''
        : `<span class="import-status-bad">${UI.esc(rowInfo.issues.join('; ') || 'Invalid row')}</span>`;
    return `<tr class="${rowInfo.valid ? '' : 'import-row-invalid'}">
      <td class="import-check-col"><input type="checkbox" ${checked} ${rowInfo.valid ? '' : 'disabled'} onchange="importToggleRow(${idx}, this.checked)" /></td>
      <td class="import-row-col">${(importState.headerRowIndex ?? 0) + idx + 2}</td>
      ${cells}
      <td>${status}</td>
    </tr>`;
  }).join('');

  updateImportSelectionUI();
}

function importToggleRow(idx, checked) {
  if (checked) importState.selected.add(idx);
  else importState.selected.delete(idx);
  updateImportSelectionUI();
}

function importSelectAll(checked) {
  importState.selected = new Set();
  if (checked) {
    importState.rowInfo.forEach((info, i) => { if (info.valid) importState.selected.add(i); });
  }
  renderImportPreview();
}

function updateImportSelectionUI() {
  const skippedCount = importState.rowInfo.filter(i => i.skipped).length;
  const validCount = importState.rowInfo.filter(i => i.valid).length;
  const invalidCount = importState.rowInfo.length - validCount - skippedCount;
  const selected = importState.selected.size;

  const countEl = document.getElementById('importSelectedCount');
  if (countEl) {
    if (importState.sageFormat && validCount > 0 && invalidCount === 0) {
      countEl.textContent = `${selected} of ${validCount} items ready`;
    } else {
      countEl.textContent = `${selected} of ${validCount} selected` +
        (skippedCount ? ` · ${skippedCount} header rows ignored` : '') +
        (invalidCount ? ` · ${invalidCount} need attention` : '');
    }
  }

  const allBox = document.getElementById('importSelectAllBox');
  if (allBox) {
    allBox.checked = validCount > 0 && selected === validCount;
    allBox.indeterminate = selected > 0 && selected < validCount;
  }

  const runBtn = document.getElementById('importRunBtn');
  if (runBtn) runBtn.disabled = selected === 0;
}

function runImport() {
  runImportAsync().catch(err => toast(err.message || 'Import failed', 'error'));
}

async function runImportAsync() {
  const fields = IMPORT_FIELDS[importState.type];
  const mapping = importState.mapping || {};

  // Validate required fields are mapped
  const missing = fields.filter(f => f.required && !mapping[f.key]).map(f => f.label);
  if (missing.length) return toast(`Map required fields: ${missing.join(', ')}`, 'error');

  const chosen = [...importState.selected].filter(i => importState.rowInfo[i]?.valid).sort((a, b) => a - b);
  if (!chosen.length) return toast('Select at least one row to import', 'error');

  const dupMode = val('importDupMode');
  let added = 0, updated = 0, skipped = 0, errors = 0;

  chosen.forEach(idx => {
    try {
      const rowValues = importState.rowInfo[idx].values;
      const get = key => {
        const v = rowValues[key];
        return v === null || v === undefined ? '' : v;
      };

      if (importState.type === 'stock') {
        const stockNumber = get('stockNumber');
        if (!stockNumber) { errors++; return; }
        const existing = DB.stock.find(s => s.stockNumber === stockNumber);
        const catRaw = normaliseCategory(get('stockCategory'));
        const jobCatRaw = normaliseJobLetter(get('jobCategory'));
        const patch = {
          stockNumber,
          partNumber:      get('partNumber'),
          partDescription: get('partDescription'),
          serialNumber:    get('serialNumber'),
          quantity:        rowValues.quantity,
          stockCategory:   catRaw,
          storageLocation: get('storageLocation'),
          trayBin:         get('trayBin'),
          poNumber:        get('poNumber'),
          jobNumber:       get('jobNumber'),
          jobCategory:     jobCatRaw,
        };
        if (existing) {
          if (dupMode === 'skip') { skipped++; return; }
          if (dupMode === 'update') {
            // Empty cells keep existing Tray/Bin, qty, category, etc. (safe round-trip)
            Object.assign(existing, importMergeUpdate(existing, patch, { numericKeys: ['quantity'] }));
            if (!existing.partDescription) existing.partDescription = existing.stockNumber;
            updated++;
            return;
          }
          // dupMode === 'add' creates another row (override off)
        }
        DB.stock.push({
          id: uid(),
          stockNumber,
          partNumber: get('partNumber'),
          partDescription: get('partDescription') || stockNumber,
          serialNumber: get('serialNumber'),
          quantity: rowValues.quantity ?? 0,
          stockCategory: catRaw || 'Production Inventory',
          storageLocation: get('storageLocation'),
          trayBin: get('trayBin'),
          poNumber: get('poNumber'),
          jobNumber: get('jobNumber'),
          jobCategory: jobCatRaw || '',
          createdAt: new Date().toISOString()
        });
        added++;

      } else if (importState.type === 'jobs') {
        const jobNumber = String(get('jobNumber') || '').trim();
        if (!jobNumber) { errors++; return; }
        const existing = DB.jobs.find(j => j.jobNumber === jobNumber);
        const jobTypeRaw = normaliseJobLetter(get('jobType'));
        const statusRaw = normaliseStatus(get('status'));
        const patch = {
          jobNumber,
          jobDescription:    String(get('jobDescription') || '').trim(),
          jobType:           jobTypeRaw,
          orderConfirmation: String(get('orderConfirmation') || '').trim(),
          status:            statusRaw,
        };
        if (existing) {
          if (dupMode === 'skip') { skipped++; return; }
          if (dupMode === 'update') {
            Object.assign(existing, importMergeUpdate(existing, patch));
            if (!existing.jobDescription) existing.jobDescription = existing.jobNumber;
            if (!existing.jobType) existing.jobType = 'A';
            if (!existing.status) existing.status = 'Active';
            updated++;
            return;
          }
          // dupMode === 'add' falls through to create another row
        }
        DB.jobs.push({
          id: uid(),
          jobNumber,
          jobDescription: String(get('jobDescription') || jobNumber).trim(),
          jobType: jobTypeRaw || 'A',
          orderConfirmation: String(get('orderConfirmation') || '').trim(),
          category: '',
          status: statusRaw || 'Active',
          createdAt: new Date().toISOString()
        });
        added++;

      } else if (importState.type === 'users') {
        let salNumber = normalizeSalNumber(get('salNumber'));
        let firstName = String(get('firstName') || '').trim();
        let lastName  = String(get('lastName') || '').trim();
        if (firstName && !lastName && /\s/.test(firstName)) {
          const parts = firstName.split(/\s+/);
          firstName = parts[0];
          lastName = parts.slice(1).join(' ');
        }
        if (!salNumber || !firstName) { errors++; return; }
        if (!isValidSalNumber(salNumber)) { errors++; return; }
        const existing = DB.users.find(u => normalizeSalNumber(u.salNumber) === salNumber);
        const lmsRaw = String(get('canAccessLms') || '').trim().toLowerCase();
        const pwd = String(get('password') || '').trim();
        const roleRaw = get('role') ? normaliseRole(get('role')) : '';
        const statusRaw = normaliseStatus(get('status'));
        const patch = {
          salNumber, firstName,
          lastName,
          role: roleRaw,
          status: statusRaw,
        };
        if (lmsRaw) {
          if (['1', 'true', 'yes', 'y'].includes(lmsRaw)) patch.canAccessLms = true;
          else if (['0', 'false', 'no', 'n'].includes(lmsRaw)) patch.canAccessLms = false;
        }
        // Password only when spreadsheet cell is present/non-empty — never blank on re-import
        if (pwd) patch.password = pwd;
        if (existing) {
          if (dupMode === 'skip') { skipped++; return; }
          if (dupMode === 'update') {
            Object.assign(existing, importMergeUpdate(existing, patch));
            if (!existing.role) existing.role = 'viewer';
            if (!existing.status) existing.status = 'Active';
            updated++;
            return;
          }
        }
        DB.users.push({
          id: uid(),
          salNumber, firstName, lastName: lastName || '',
          role: roleRaw || 'viewer',
          status: statusRaw || 'Active',
          canAccessLms: patch.canAccessLms === true,
          password: pwd || 'changeme',
          createdAt: new Date().toISOString()
        });
        added++;

      } else if (importState.type === 'storage') {
        const name = get('name');
        if (!name) { errors++; return; }
        const existing = DB.storageLocations.find(s => s.name.toLowerCase() === name.toLowerCase());
        const patch = {
          name,
          description: get('description'),
          building: get('building'),
          type: get('type'),
        };
        if (existing) {
          if (dupMode === 'skip') { skipped++; return; }
          if (dupMode === 'update') {
            Object.assign(existing, importMergeUpdate(existing, patch));
            if (!existing.type) existing.type = 'Other';
            updated++;
            return;
          }
        }
        DB.storageLocations.push({
          id: uid(),
          name,
          description: get('description'),
          building: get('building'),
          type: get('type') || 'Other'
        });
        added++;

      } else if (importState.type === 'assets') {
        const assetNumber = get('assetNumber');
        if (!assetNumber) { errors++; return; }
        if (!DB.assets) DB.assets = [];
        const existing = DB.assets.find(a => a.assetNumber === assetNumber);
        const patch = {
          assetNumber,
          assetName: get('assetName'),
          description: get('description'),
          category: get('category'),
          manufacturer: get('manufacturer'),
          model: get('model'),
          serialNumber: get('serialNumber'),
          assetTag: get('assetTag'),
          status: get('status'),
          condition: get('condition'),
          storageLocation: get('storageLocation'),
          jobNumber: get('jobNumber'),
          assignedTo: get('assignedTo'),
          department: get('department'),
          purchaseDate: rowValues.purchaseDate,
          purchaseCost: rowValues.purchaseCost,
          currentValue: rowValues.currentValue,
          warrantyExpiry: rowValues.warrantyExpiry,
          nextInspectionDue: rowValues.nextInspectionDue,
        };
        if (existing) {
          if (dupMode === 'skip') { skipped++; return; }
          if (dupMode === 'update') {
            Object.assign(existing, importMergeUpdate(existing, patch, {
              numericKeys: ['purchaseCost', 'currentValue']
            }));
            if (!existing.assetName) existing.assetName = existing.assetNumber;
            if (!existing.status) existing.status = 'Active';
            if (!existing.condition) existing.condition = 'Good';
            updated++;
            return;
          }
        }
        DB.assets.push({
          id: uid(),
          assetNumber,
          assetName: get('assetName') || assetNumber,
          description: get('description'),
          category: get('category'),
          manufacturer: get('manufacturer'),
          model: get('model'),
          serialNumber: get('serialNumber'),
          assetTag: get('assetTag'),
          status: get('status') || 'Active',
          condition: get('condition') || 'Good',
          storageLocation: get('storageLocation'),
          jobNumber: get('jobNumber'),
          assignedTo: get('assignedTo'),
          department: get('department'),
          purchaseDate: rowValues.purchaseDate ?? null,
          purchaseCost: rowValues.purchaseCost ?? null,
          currentValue: rowValues.currentValue ?? null,
          warrantyExpiry: rowValues.warrantyExpiry ?? null,
          nextInspectionDue: rowValues.nextInspectionDue ?? null,
          notes: '',
          createdAt: new Date().toISOString()
        });
        added++;
      }
    } catch(e) { errors++; }
  });

  DB.save();
  if (DB.useApi && DB._apiReady && ManageITApi.getToken()) {
    clearTimeout(DB._syncTimer);
    try {
      await DB.syncToApi();
      // Reload so imported UUID rows get server IDs — fixes blank save after import
      await DB.loadFromApi();
    } catch (e) {
      toast('Imported locally but could not save to server — click Retry in the status bar', 'error');
    }
  }

  DB.logActivity(currentUser.firstName + ' ' + currentUser.lastName, 'Import', 'Import', `Imported ${importState.type}: ${added} added, ${updated} updated, ${skipped} skipped, ${errors} errors`);

  // Show result
  const total = added + updated;
  const resultEl = document.getElementById('importResultIcon');
  resultEl.dataset.icon = errors > 0 && total === 0 ? 'x' : 'check';
  resultEl.dataset.iconSize = '48';
  hydrateIcons(resultEl.parentElement);
  const notSelected = importState.rowInfo.length - chosen.length;
  document.getElementById('importResultTitle').textContent = total > 0 ? `Import complete!` : 'Nothing imported';
  document.getElementById('importResultDetail').innerHTML =
    `<strong>${added}</strong> records added &nbsp;·&nbsp; <strong>${updated}</strong> updated &nbsp;·&nbsp; <strong>${skipped}</strong> duplicates skipped &nbsp;·&nbsp; <strong>${errors}</strong> errors` +
    (notSelected > 0 ? `<div style="margin-top:6px">${notSelected} row${notSelected === 1 ? '' : 's'} were not selected or failed validation</div>` : '');
  showImportStep(3);

  // Refresh relevant pages
  renderStockList(); renderJobList(); renderUserList(); renderAdminUsersTable(); renderStorageList();
  if (typeof renderAssetManagementPage === 'function') renderAssetManagementPage();
  refreshStorageSelects();
  refreshKPIs(); renderDashboard();
  toast(`Import complete — ${added} added, ${updated} updated`, total > 0 ? 'success' : 'warning');
}

// Normalise helpers
function normaliseCategory(raw) {
  return normaliseStockCategory(raw);
}
function normaliseStatus(raw) {
  const r = (raw || '').toLowerCase();
  if (r.includes('active') || r === '1' || r === 'yes' || r === 'true') return 'Active';
  if (r.includes('hold')) return 'On Hold';
  if (r.includes('complet')) return 'Completed';
  if (r.includes('cancel')) return 'Cancelled';
  if (r.includes('inactiv') || r === '0' || r === 'no' || r === 'false') return 'Inactive';
  return '';
}
function normaliseRole(raw) {
  if (!raw && raw !== 0) return 'viewer';
  if (typeof ManageITPerms !== 'undefined' && ManageITPerms.normalizeRole) {
    const mapped = ManageITPerms.normalizeRole(String(raw).trim());
    if (mapped && ManageITPerms.ROLE_LABELS && ManageITPerms.ROLE_LABELS[mapped]) return mapped;
  }
  const r = String(raw || '').toLowerCase().trim();
  if (r.includes('admin') || r === '1') return 'admin';
  if (r.includes('captur') || r.includes('stock')) return 'stockCapturer';
  if (r.includes('approv')) return 'approver';
  if (r.includes('store') || r.includes('manager')) return 'storeManager';
  if (r.includes('audit')) return 'auditor';
  if (r.includes('view') || r === 'user' || r === '0') return 'viewer';
  return 'viewer';
}

// Download import template (headers only — no sample rows)
async function downloadImportTemplate(type) {
  const t = type || importState?.type || 'stock';
  if (typeof ManageITExcel !== 'undefined') {
    const ok = await ManageITExcel.downloadTemplate(t);
    if (ok) return;
  }
  const templates = {
    stock: [['Inventory Number','Part Number','Part Description','Serial Number','Stock Category','Quantity','Storage Location','Tray / Bin','PO Number','Job Number','Job Category']],
    jobs:  [['Job Number','Job Description','Job Category','Order Confirmation','Status']],
    users: [['SAL Number','First Name','Last Name','Password','Role','Status','LMS Access']],
    bom:   [['Part Number','Description','Qty','Discipline','Source']],
    storage: [['Location Name','Description','Building / Area','Type']],
    assets: [['Asset Number','Asset Name','Description','Category','Manufacturer','Model','Serial Number','Asset Tag','Status','Condition','Location','Job Number','Assigned To','Department','Purchase Date','Purchase Cost','Current Value','Warranty Expiry','Next Inspection']],
  };
  const rows = templates[t] || templates.stock;
  const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ManageIT_${t}_Template.csv`;
  a.click();
  toast('Download Template — column headings only, ready to fill in', 'info');
}

init();
