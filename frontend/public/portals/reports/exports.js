/* =============================================
 * ManageIT — Reports / Exports
 * Thin wrappers over excel-export.js
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// EXPORT (professional Excel via excel-export.js)
// ============================================
function exportCSV(type) {
  return exportExcel(type);
}

function exportAllData() {
  return exportAllExcel();
}

