# Stock-IT ↔ BOM — remaining scope

Status after the Nov 2026 backlog pass: core BOM upload/check/allocate, product BOMs, Pastel alignment, discipline master list, and import/export templates are in place. The items below are the larger Stock-IT ↔ BOM integration still outstanding.

## Done in this pass (high-value / already close)

- Discipline master list (`DB.settings.disciplines`, default Mechanical / C&I / Electrical / …) wired into BOM + Product Management selects.
- BOM **Download template** + Excel/CSV template (`ManageIT_BOM_Template`) aligned with Inventory-style templates.
- Demo product BOM `DEMO-HNL-CI` (C&I + AutoCAD lines, including `NEW-PART-NOT-ON-MASTER`) seeded in local/demo Engineering data only — not written into production SQL tables beyond the existing EngineeringDocs JSON blob when sync runs.
- Job Category A–Z, SAL `SALxxx` support, import/override fixes that BOM workflows depend on.

## Remaining (large development)

1. **True job BOM lifecycle in Stock-IT**
   - Persist allocated BOM quantities as first-class stock movements with full audit trail (not only Engineering JSON + ad-hoc allocate).
   - Partial issue / staged pick lists from BOM lines.
   - Reservation vs free-stock rules when multiple jobs share a part.

2. **Master ↔ BOM two-way sync**
   - Propose master part creates from unidentified BOM lines with draft approval.
   - Push PN updates from Parts Library / Inventor / AutoCAD rules into master without manual re-import.
   - Conflict UI when BOM qty and master free stock diverge after receiving.

3. **CAD / Parts Library connectors**
   - Direct Inventor / AutoCAD / Parts Library export hooks (today: file upload only).
   - Discipline-aware PN update locations enforced in those tools, not only documented in UI copy.

4. **SQL-first Engineering model**
   - Engineering data is currently a JSON document (`EngineeringDocs`). Normalise Products / ProductBomLines / BomLines / BomHistory into relational tables with APIs if multi-user concurrency and reporting become required.

5. **Reporting**
   - Job BOM shortage report, discipline burn-down, and Pastel vs BOM variance exports beyond the current on-screen checks.

## Out of scope / do not half-build

- Live ERP/Pastel write-back.
- Automatic CAD file parsing beyond spreadsheet BOM exports.
- Writing demo BOM rows into live production `StockItems` / `Jobs` SQL outside Engineering demo seed.

## Assumption

Treat Engineering JSON + product BOMs as the engineering source of truth until a dedicated SQL schema is approved.