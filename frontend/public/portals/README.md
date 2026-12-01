# ManageIT portals (VS Code layout)

Open a portal folder to work on that product area. Screen logic lives next to the portal name; shared shell/auth/DB stay in `../app.js`.

```
portals/
  stock-it/              Stock-IT portal screens
  master/                Master portal screens
  admin/                 Admin portal screens
  reports/               Reports portal screens
  product-management/    Engineering BOM / products / Pastel (shared module)
```

## How scripts load

`index.html` loads shared libs (`icons`, `permissions`, `api`, `ui`, `excel-export`), then every `portals/**/*.js` screen file, then slim `app.js` (DB, auth, nav, import, init).

Portal scripts must load **before** `app.js` because `init()` runs at the end of `app.js`.

## Working on Reports

In VS Code Explorer open:

`frontend/public/portals/reports/`

| Screen (UI)        | File              |
|--------------------|-------------------|
| Dashboard          | `dashboard.js`    |
| Quick Actions      | `quick-actions.js`|
| KPI Reports        | `kpi.js`          |
| Import / Export    | `exports.js` (+ `../../excel-export.js`) |
| User Activity      | `user-activity.js`|
| Work Activity      | `work-activity.js`|

HTML markup for each page remains in `../index.html` (`#page-dashboard`, `#page-kpi`, …).

## Still in `app.js` (shared)

- Constants, `DB`, auth, portals/nav shell, `refreshPage`, selects
- Portal hub (`renderPortalHub`)
- Excel/CSV import modal + value rules
- `stockQty` / `stockOnHandItems` helpers (used across portals)
- `init()` / `setupUX()`

## Cross-portal modules

| Module | Path | Used by |
|--------|------|---------|
| Audit workflow | `stock-it/audit-workflow.js` | Stock-IT Audit + Reconciliation pages |
| Assets | `master/asset-management.js` | Master → Asset Management |
| Engineering | `product-management/engineering.js` | Master → Product Management; Stock-IT → BOM & Pastel |

Pointer stubs `stock-it/bom.js`, `stock-it/pastel.js`, and `master/product-management.js` document that relationship for Explorer.
