/* Adapts the V6.2 read-only response to the existing itinerary and expense views. */
const CASharedRead = (() => {
  const missing = '—';
  const format = new Intl.NumberFormat('zh-TW', {maximumFractionDigits: 12});
  const amount = value => Number.isFinite(value) ? format.format(value) : missing;
  const nt = value => Number.isFinite(value) ? 'NT$ ' + amount(value) : missing;
  const net = value => value == null ? '結算資料未齊' : value === 0 ? '已結清'
    : (value > 0 ? '應收 +' : '應付 ') + amount(value);
  const ids = ['m1', 'm2', 'm3', 'm4'];
  const nullable = value => value === null || Number.isFinite(value);
  const amounts = values => values && ids.every(id => nullable(values[id]));
  const moneyFields = obj => obj && amounts(obj.spent) && amounts(obj.settlement);
  const dayKey = /^Day(?:[1-9]|1[0-3])$/;

  function validateHealth(health) {
    if (health?.service !== 'CA2027-V7' || health.stage !== 'shared-read' ||
        !Array.isArray(health.members) || health.members.some(m => !ids.includes(m.id) || typeof m.label !== 'string')) {
      throw Error('這個端點尚未部署 V7 共用資料唯讀版本。');
    }
    return health;
  }

  function validate(snapshot) {
    const meta = snapshot?.meta;
    const data = snapshot?.data;
    const ledger = data?.legacyExpenses;
    const bad = () => { throw Error('共用資料格式不符，請檢查 V7 部署版本。'); };
    if (!meta?.sharedReadOnly || !/^\d{4}-\d\d-\d\d$/.test(meta.startDate) ||
        !Array.isArray(meta.members) || meta.members.length !== ids.length ||
        !ids.every(id => meta.members.some(m => m.id === id && typeof m.label === 'string')) ||
        !meta.days || !data?.planner || !Array.isArray(ledger?.rows) ||
        !moneyFields(ledger) || !nullable(ledger.totalTwd)) bad();
    for (const [day, info] of Object.entries(meta.days)) {
      if (!dayKey.test(day) || !info || typeof info.display !== 'string') bad();
    }
    for (const [day, plans] of Object.entries(data.planner)) {
      if (!Object.hasOwn(meta.days, day) || !Array.isArray(plans) || plans.some(p =>
        p.day !== day || !['早','午','晚'].includes(p.slot) || typeof p.title !== 'string')) bad();
    }
    if (ledger.rows.some(r => !moneyFields(r) || typeof r.title !== 'string' ||
        !nullable(r.twd) || !nullable(r.cad) || !(r.payer === null || ids.includes(r.payer)))) bad();
    return snapshot;
  }

  function project(snapshot) {
    const {meta, data} = snapshot;
    const days = Object.keys(meta.days).sort((a,b) => Number(a.slice(3)) - Number(b.slice(3)))
      .map(dayKey => ({dayKey, stay:meta.days[dayKey].stay || '', extra:[], cost:''}));
    plannerMap = data.planner;
    cache.itinerary = {days, byKey:Object.fromEntries(days.map(day => [day.dayKey, day]))};
    const ledger = data.legacyExpenses;
    cache.expenses = {
      totalTwd: ledger.totalTwd,
      memberStats: Object.fromEntries(meta.members.map(m => [m.label, {spent:ledger.spent[m.id], settle:ledger.settlement[m.id]}])),
      items: ledger.rows.map(row => ({...row, payer:row.payer ? V7.label(row.payer) : ''}))
    };
  }

  function rowDetails(row) {
    const rows = V7.meta().members.map(m =>
      `<div class="v7-set-row"><span>${esc(m.label)}<small>個人花費 ${nt(row.spent[m.id])}</small></span><b>${net(row.settlement[m.id])}</b></div>`
    ).join('');
    return `<details class="shared-row-detail"><summary>查看分帳明細</summary>${rows}</details>`;
  }

  function settlement() {
    if (!V7.isMember()) return;
    const ledger = V7.sharedSnapshot().data.legacyExpenses;
    const body = document.getElementById('v7-detail-body');
    document.getElementById('v7-detail-title').textContent = '旅費分帳與結算';
    body.innerHTML = '<div class="v7-note">依原試算表的個人花費及結算欄加總。金額以新台幣顯示。</div><div class="v7-set-group">' +
      V7.meta().members.map(m => `<div class="v7-set-row"><span><b>${esc(m.label)}</b><small>個人花費 ${nt(ledger.spent[m.id])}</small></span><b>${net(ledger.settlement[m.id])}</b></div>`).join('') + '</div>';
    const dialog = document.getElementById('v7-detail');
    dialog.classList.add('open');
    document.body.style.overflow = 'hidden';
    dialog.querySelector('.form-close').focus();
  }

  return {validateHealth, validate, project, amount, nt, net, rowDetails, settlement};
})();
