/* =============================================
 * ManageIT — Reports / KPI Reports
 * Extracted from app.js for VS Code portal folders.
 * ============================================= */

// ============================================
// KPI REPORTS
// ============================================
// stockQty / stockOnHandItems live in app.js (shared helpers)

const KPI_TX_GROUPS = {
  Receipt: t => t.type === 'Receipt' || t.type === 'Book In',
  'Book Out': t => t.type === 'Book Out',
  Transfer: t => t.type === 'Transfer' || t.type === 'Transfer OUT' || t.type === 'Transfer (Reverse)',
  Relocation: t => t.type === 'Relocation',
  Adjustment: t => t.type === 'Adjustment'
};

function refreshKPIs() {
  document.getElementById('kpiTotalItems').textContent = DB.stock.length;
  document.getElementById('kpiBookIns').textContent = DB.transactions.filter(KPI_TX_GROUPS.Receipt).length;
  document.getElementById('kpiBookOuts').textContent = DB.transactions.filter(KPI_TX_GROUPS['Book Out']).length;
  document.getElementById('kpiTransfers').textContent = DB.transactions.filter(KPI_TX_GROUPS.Transfer).length;

  const onHand = stockOnHandItems();

  // Category donut: items with qty > 0 only; slices sized by item count
  const catItems = {};
  const catUnits = {};
  STOCK_CATEGORIES.forEach(c => { catItems[c] = 0; catUnits[c] = 0; });
  onHand.forEach(s => {
    const c = normaliseStockCategory(s.stockCategory);
    if (!(c in catItems)) return;
    catItems[c] += 1;
    catUnits[c] += stockQty(s);
  });
  const catColors = ['#3860b2','#27ae60','#e67e22'];
  const fmtN = n => Number(n).toLocaleString('en-ZA');
  const plural = (n, word) => `${fmtN(n)} ${word}${n === 1 ? '' : 's'}`;
  const totalItems = Object.values(catItems).reduce((a,b) => a+b, 0);
  const totalUnits = Object.values(catUnits).reduce((a,b) => a+b, 0);
  const excluded = DB.stock.length - onHand.length;
  const catShown = STOCK_CATEGORIES.map((c,i) => ({ c, color: catColors[i] })).filter(x => catItems[x.c] > 0);
  document.getElementById('kpiCategoryChart').innerHTML = totalItems ? `
    <div style="position:relative;width:120px;height:120px;flex-shrink:0">
      ${renderDonutSVG(catShown.map(x => catItems[x.c]), catShown.map(x => x.color))}
    </div>
    <div class="donut-legend">
      ${catShown.map(({ c, color }) => `
        <div class="donut-legend-item">
          <div class="donut-dot" style="background:${color}"></div>
          <span>${UI.esc(c)}: <strong>${plural(catItems[c], 'item')}</strong> · ${plural(catUnits[c], 'unit')}</span>
        </div>
      `).join('')}
      <div class="kpi-chart-caption">Items with stock (qty &gt; 0) · slices by item count · total ${plural(totalUnits, 'unit')} on hand${excluded ? ` · ${plural(excluded, 'item')} with 0 qty excluded` : ''}</div>
    </div>
  ` : '<div class="list-empty">No inventory with quantity on hand</div>';

  // Location bar chart: same rule (items with qty > 0)
  const locCounts = {};
  const locUnits = {};
  onHand.forEach(s => {
    if (!s.storageLocation) return;
    locCounts[s.storageLocation] = (locCounts[s.storageLocation] || 0) + 1;
    locUnits[s.storageLocation] = (locUnits[s.storageLocation] || 0) + stockQty(s);
  });
  const topLocs = Object.entries(locCounts).sort((a,b) => b[1]-a[1]).slice(0,7);
  const maxLoc = topLocs[0]?.[1] || 1;
  document.getElementById('kpiLocationChart').innerHTML = topLocs.length ? topLocs.map(([name,cnt]) => `
    <div class="bar-row" title="${UI.esc(name)}: ${plural(cnt, 'item')} · ${plural(locUnits[name], 'unit')}">
      <div class="bar-label">${UI.esc(name.split('(')[0].trim())}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(cnt/maxLoc*100)}%"></div></div>
      <div class="bar-val">${cnt}</div>
    </div>
  `).join('') + '<div class="kpi-chart-caption">Items with stock (qty &gt; 0)</div>' : '<div class="list-empty">No inventory with quantity on hand</div>';

  // Job type bar chart
  const jtCounts = {};
  DB.jobs.forEach(j => { jtCounts[j.jobType] = (jtCounts[j.jobType] || 0) + 1; });
  const topJT = Object.entries(jtCounts).sort((a,b) => b[1]-a[1]).slice(0,8);
  const maxJT = topJT[0]?.[1] || 1;
  document.getElementById('kpiJobTypeChart').innerHTML = topJT.length ? topJT.map(([t,cnt]) => `
    <div class="bar-row">
      <div class="bar-label">${UI.esc(t)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(cnt/maxJT*100)}%"></div></div>
      <div class="bar-val">${cnt}</div>
    </div>
  `).join('') : '<div class="list-empty">No jobs</div>';

  // Transaction activity last 30 days
  const now = Date.now();
  const days30 = 30 * 24 * 60 * 60 * 1000;
  const txTypes = ['Receipt','Transfer','Relocation','Adjustment'];
  const txColors = ['#27ae60','#e67e22','#3860b2','#8e44ad'];
  const txCounts = txTypes.map(t => DB.transactions.filter(x => KPI_TX_GROUPS[t](x) && (now - new Date(x.timestamp).getTime()) < days30).length);
  const maxTx = Math.max(...txCounts, 1);
  document.getElementById('kpiTxChart').innerHTML = txTypes.map((t,i) => `
    <div class="bar-row">
      <div class="bar-label">${t}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(txCounts[i]/maxTx*100)}%;background:${txColors[i]}"></div></div>
      <div class="bar-val">${txCounts[i]}</div>
    </div>
  `).join('');
}

function renderDonutSVG(values, colors) {
  const total = values.reduce((a,b) => a+b, 0) || 1;
  const r = 50, cx = 60, cy = 60, stroke = 22;
  let cumulative = 0;
  const segments = values.map((v, i) => {
    const pct = v / total;
    if (pct >= 0.9999) return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colors[i]}" opacity="0.85"/>`;
    const start = cumulative;
    cumulative += pct;
    const startAngle = start * 2 * Math.PI - Math.PI/2;
    const endAngle = cumulative * 2 * Math.PI - Math.PI/2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const large = pct > 0.5 ? 1 : 0;
    return `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${colors[i]}" opacity="0.85"/>`;
  });
  return `<svg viewBox="0 0 120 120" width="120" height="120">
    ${segments.join('')}
    <circle cx="${cx}" cy="${cy}" r="${stroke}" fill="white"/>
    <text x="${cx}" y="${cy+5}" text-anchor="middle" font-size="14" font-weight="bold" fill="#23344f">${total}</text>
  </svg>`;
}

