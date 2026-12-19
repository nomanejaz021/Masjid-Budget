/* Masjid Budget — UI */
(function () {
  'use strict';
  const C = window.Core;
  const KEY = 'masjid_budget_v1';
  const $ = (s, r) => (r || document).querySelector(s);

  /* ================= storage ================= */
  function mergeDefaults(d) {
    const def = C.makeDefaultDB();
    d.settings = Object.assign({}, def.settings, d.settings || {});
    d.categories = d.categories && d.categories.length ? d.categories : def.categories;
    d.recurring = d.recurring || [];
    d.tx = d.tx || [];
    return d;
  }
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
    if (raw) {
      try {
        const o = JSON.parse(raw);
        if (C.validateImport(o)) return mergeDefaults(o);
      } catch (e) { /* fallthrough */ }
      try { localStorage.setItem(KEY + '_corrupt_' + Date.now(), raw); } catch (e) { /* ignore */ }
    }
    return C.makeDefaultDB();
  }
  let db = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch (e) { toast(t('storageFail')); return false; }
  }

  /* ================= state ================= */
  const S = {
    view: 'home',
    f: { period: 'month', from: '', to: '', type: 'all', cat: 'all', status: 'all', q: '' },
    repLang: null,
    unlocked: false,
    day: C.today(),
    pdf: null,
    installEvt: null,
  };
  const lang = () => db.settings.lang === 'en' ? 'en' : 'ur';
  const t = (k, p, L) => window.I18N.t(k, p, L || lang());

  /* ================= helpers ================= */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const fmt = (n) => nf.format(C.round2(n));
  const money = (n, cls) => `<span class="num ${cls || ''}">Rs&nbsp;${fmt(n)}</span>`;
  const locale = (L) => (L === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB');
  function dObj(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
  const fdate = (s, L) => dObj(s).toLocaleDateString(locale(L || lang()), { day: 'numeric', month: 'short', year: 'numeric' });
  const fday = (s, L) => dObj(s).toLocaleDateString(locale(L || lang()), { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const fmonth = (ym, L) => dObj(ym + '-01').toLocaleDateString(locale(L || lang()), { month: 'long', year: 'numeric' });
  const fmonthShort = (ym, L) => dObj(ym + '-01').toLocaleDateString(locale(L || lang()), { month: 'short' });
  function hijri(s, L) {
    try { return new Intl.DateTimeFormat(L === 'ur' ? 'ur-PK-u-ca-islamic-nu-latn' : 'en-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(dObj(s)); }
    catch (e) { return ''; }
  }
  const getRange = () => C.resolvePeriod(S.f.period, S.f.from, S.f.to);
  function periodLabel(r, L) {
    if (!r.from && !r.to) return t('p_all', null, L);
    if (r.from && r.to) {
      if (r.from.slice(0, 7) === r.to.slice(0, 7) && r.from.endsWith('-01') && r.to === C.monthEnd(r.to.slice(0, 7))) return fmonth(r.from.slice(0, 7), L);
      if (r.from.endsWith('-01-01') && r.to.endsWith('-12-31') && r.from.slice(0, 4) === r.to.slice(0, 4)) return r.from.slice(0, 4);
      return `${fdate(r.from, L)} — ${fdate(r.to, L)}`;
    }
    return r.from ? `${t('from', null, L)} ${fdate(r.from, L)}` : `${t('to', null, L)} ${fdate(r.to, L)}`;
  }
  const mosqueName = (L) => (L === 'ur' ? (db.settings.nameUr || db.settings.nameEn) : (db.settings.nameEn || db.settings.nameUr)) || 'Masjid';
  const cat = (id) => db.categories.find((c) => c.id === id);
  const catName = (id, L) => { const c = cat(id); return c ? (c[L || lang()] || c.en || c.ur) : '—'; };
  const catColor = (id) => (cat(id) || {}).color || '#64748b';
  const catsOf = (type) => db.categories.filter((c) => c.type === type);
  const PALETTE = ['#0f766e', '#16a34a', '#65a30d', '#0891b2', '#f59e0b', '#dc2626', '#ea580c', '#7c3aed', '#db2777', '#2563eb', '#854d0e', '#475569'];

  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>`; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600);
  }
  function ask(msg, okLabel, danger) {
    return new Promise((res) => {
      const o = document.createElement('div'); o.className = 'ovl';
      o.innerHTML = `<div class="sheet"><p style="margin:0 0 16px;font-size:16px">${esc(msg)}</p>
        <div class="row"><button class="btn sp" data-k="0">${t('cancel')}</button>
        <button class="btn sp ${danger ? 'dng' : 'pri'}" data-k="1">${esc(okLabel || t('ok'))}</button></div></div>`;
      o.addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]');
        if (b || e.target === o) { o.remove(); res(!!b && b.dataset.k === '1'); }
      });
      document.body.appendChild(o);
    });
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function shareBlob(blob, name, mime) {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); } catch (e) { /* cancelled */ }
      return true;
    }
    return false;
  }
  const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch (e) { return false; } };

  /* ================= chrome ================= */
  function applyLang() {
    const L = lang();
    document.documentElement.lang = L;
    document.documentElement.dir = L === 'ur' ? 'rtl' : 'ltr';
    document.title = L === 'ur' ? 'مسجد بجٹ' : 'Masjid Budget';
  }
  function renderChrome() {
    const L = lang();
    $('#top').innerHTML = `<div class="logo"><img src="icon-192.png" alt=""></div>
      <div class="ttl"><b>${esc(mosqueName(L))}</b><small>${t('appSub')}</small></div>
      <button class="chip-btn" data-a="lang">${L === 'ur' ? 'English' : 'اردو'}</button>`;
    const items = [['home', '🏠'], ['entries', '📒'], ['report', '📊'], ['auto', '🔁'], ['settings', '⚙️']];
    $('#nav').innerHTML = items.map(([k, ic]) => `<button data-a="nav" data-v="${k}" class="${S.view === k ? 'on' : ''}"><span class="ic">${ic}</span>${t('nav_' + k)}</button>`).join('');
    $('#fab').hidden = S.view === 'settings';
  }
  function render() {
    applyLang(); renderChrome();
    const v = { home: viewHome, entries: viewEntries, report: viewReport, auto: viewAuto, settings: viewSettings }[S.view];
    $('#view').innerHTML = v();
    afterRender();
  }
  function afterRender() { /* hook for future */ }
  function go(v) { S.view = v; render(); window.scrollTo(0, 0); }

  /* ================= shared widgets ================= */
  function periodBar() {
    const f = S.f; const L = lang();
    const opts = ['month', 'lastmonth', 'year', 'lastyear', 'all', 'custom'].map((p) => `<option value="${p}" ${f.period === p ? 'selected' : ''}>${t('p_' + p)}</option>`).join('');
    return `<div class="card"><div class="filters">
      <label class="f ${f.period === 'custom' ? '' : 'full'}" style="margin:0"><span>${t('period')}</span><select data-f="period">${opts}</select></label>
      ${f.period === 'custom' ? `<label class="f" style="margin:0"><span>${t('from')}</span><input type="date" data-f="from" value="${esc(f.from)}"></label>
      <label class="f" style="margin:0"><span>${t('to')}</span><input type="date" data-f="to" value="${esc(f.to)}"></label>` : ''}
      <div class="full sm mut">📅 ${esc(periodLabel(getRange(), L))}</div></div></div>`;
  }
  function txRow(x, opts) {
    opts = opts || {};
    const L = lang();
    const main = esc(catName(x.catId));
    const sub = [x.party, x.note].filter(Boolean).map(esc).join(' · ');
    const tags = (x.status === 'pending' ? `<span class="tag pend">${t(x.type === 'in' ? 'pendingIn' : 'pendingOut')}</span>` : '') + (x.auto ? `<span class="tag auto">${t('auto')}</span>` : '');
    return `<div class="item ${x.type}" data-a="edit" data-id="${x.id}" style="cursor:pointer">
      <span class="dot" style="background:${catColor(x.catId)}"></span>
      <div class="mid"><b>${main}${tags}</b><span class="sm mut">${opts.showDate ? esc(fdate(x.date, L)) + (sub ? ' · ' : '') : ''}${sub}</span></div>
      <div class="amt">${x.type === 'in' ? '+' : '−'} ${money(x.amount)}</div>
      ${x.status === 'pending' ? `<button class="btn sm pri" data-a="confirm" data-id="${x.id}" title="${t('confirmOne')}">✔</button>` : ''}
    </div>`;
  }
  const stat = (label, val, cls) => `<div class="stat ${cls || ''}"><small>${label}</small><b>${money(val)}</b></div>`;

  /* ================= HOME ================= */
  function viewHome() {
    const L = lang(); const range = getRange(); const s = C.summary(db, range);
    const bal = C.balanceNow(db);
    const allPend = db.tx.filter((x) => x.status === 'pending');
    let h = '';
    const needBackup = db.tx.length > 0 && (!db.settings.lastBackup || daysBetween(db.settings.lastBackup, C.today()) >= 30);
    if (needBackup) h += `<div class="banner red"><b>💾 ${t('backupDue')}</b><div class="sm" style="margin:4px 0 8px">${t('backupDueText')}</div><button class="btn sm pri" data-a="backup">${t('backupNow')}</button></div>`;
    h += `<div class="hero"><small>${t('balanceNow')}</small><div class="big">${money(bal)}</div><small>${t('asOf')} ${esc(fdate(C.today(), L))}</small></div>`;
    if (allPend.length) {
      const pi = C.sumCents(allPend.filter((x) => x.type === 'in')) / 100;
      const po = C.sumCents(allPend.filter((x) => x.type === 'out')) / 100;
      h += `<div class="banner"><b>⏳ ${t('pendingTitle', { n: allPend.length })}</b>
        <div class="sm" style="margin:4px 0 8px">${t('pendingText')} ${pi ? `${t('toReceive')}: ${money(pi)}` : ''} ${po ? ` · ${t('toPay')}: ${money(po)}` : ''}</div>
        <div class="row wrap"><button class="btn sm pri" data-a="confirmall" data-scope="all">${t('confirmAll')}</button><button class="btn sm" data-a="gopending">${t('review')}</button></div></div>`;
    }
    h += periodBar();
    h += `<div class="grid g2 g4" style="margin-bottom:12px">${stat(t('opening'), s.opening)}${stat(t('income'), s.income, 'in')}${stat(t('expense'), s.expense, 'out')}${stat(t('closing'), s.closing, 'warn')}</div>`;
    h += `<h2>${t('quickAdd')}</h2><div class="quick">
      <button class="btn" data-a="quick" data-type="in" data-cat="c_friday"><span class="ic">🕌</span>${t('q_friday')}</button>
      <button class="btn" data-a="quick" data-type="in" data-cat="c_box"><span class="ic">📦</span>${t('q_box')}</button>
      <button class="btn" data-a="quick" data-type="in" data-cat="c_donation"><span class="ic">🤲</span>${t('q_donation')}</button>
      <button class="btn" data-a="quick" data-type="out" data-cat="c_electric"><span class="ic">💡</span>${t('q_bill')}</button>
      <button class="btn" data-a="quick" data-type="out" data-cat="c_maint"><span class="ic">🛠️</span>${t('q_repair')}</button></div>`;
    h += `<h2>${t('last6')}</h2><div class="card">${chart6()}</div>`;
    h += `<div class="grid cols2"><div class="card"><h3>${t('incomeBy')}</h3>${catBars(s.incomeByCat, s.income)}</div><div class="card"><h3>${t('expenseBy')}</h3>${catBars(s.expenseByCat, s.expense)}</div></div>`;
    const recent = C.filterTx(db, {}, null, catName).slice(0, 6);
    h += `<h2>${t('recent')}</h2><div class="card">${recent.length ? recent.map((x) => txRow(x, { showDate: true })).join('') : emptyBox(t('noEntries'), '📒')}</div>`;
    return h;
  }
  const emptyBox = (m, ic) => `<div class="empty"><span class="ic">${ic || '📭'}</span>${esc(m)}</div>`;
  function catBars(list, total) {
    if (!list.length) return `<div class="mut sm">${t('noData')}</div>`;
    return list.map((x) => `<div style="margin-bottom:10px"><div class="row sm"><span class="dot" style="background:${catColor(x.catId)}"></span><span class="sp">${esc(catName(x.catId))}</span><b>${money(x.amount)}</b></div>
      <div class="bar"><i style="width:${Math.max(2, x.pct).toFixed(1)}%;background:${catColor(x.catId)}"></i></div></div>`).join('');
  }
  function chart6() {
    const cur = C.today().slice(0, 7); const L = lang();
    const ms = []; for (let i = 5; i >= 0; i--) ms.push(C.addMonths(cur, -i));
    const data = ms.map((m) => C.summary(db, { from: `${m}-01`, to: C.monthEnd(m) }));
    const max = Math.max(1, ...data.map((d) => Math.max(d.income, d.expense)));
    const W = 340, H = 150, base = 120, gw = W / 6;
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${t('last6')}">`;
    data.forEach((d, i) => {
      const x0 = i * gw + gw / 2;
      const hi = (d.income / max) * 100, ho = (d.expense / max) * 100;
      svg += `<rect x="${x0 - 17}" y="${base - hi}" width="16" height="${Math.max(hi, d.income ? 2 : 0)}" rx="3" fill="#0f766e"/>`;
      svg += `<rect x="${x0 + 1}" y="${base - ho}" width="16" height="${Math.max(ho, d.expense ? 2 : 0)}" rx="3" fill="#ea580c"/>`;
      svg += `<text x="${x0}" y="${base + 16}" font-size="11" text-anchor="middle" fill="#62736b">${esc(fmonthShort(ms[i], L))}</text>`;
    });
    svg += `<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#e2e8e5"/></svg>`;
    return svg + `<div class="row sm" style="justify-content:center;gap:16px"><span><span class="dot" style="display:inline-block;background:#0f766e"></span> ${t('income')}</span><span><span class="dot" style="display:inline-block;background:#ea580c"></span> ${t('expense')}</span></div>`;
  }
  function daysBetween(a, b) { return Math.round((dObj(b) - dObj(a)) / 86400000); }

  /* ================= ENTRIES ================= */
  function filterBlock() {
    const f = S.f;
    const catOpts = `<option value="all">${t('all')}</option>` + ['in', 'out'].map((ty) => `<optgroup label="${t(ty === 'in' ? 'income' : 'expense')}">${catsOf(ty).map((c) => `<option value="${c.id}" ${f.cat === c.id ? 'selected' : ''}>${esc(catName(c.id))}</option>`).join('')}</optgroup>`).join('');
    return `<div class="card"><div class="filters">
      <label class="f" style="margin:0"><span>${t('type')}</span><select data-f="type">${['all', 'in', 'out'].map((v) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${t(v === 'all' ? 'all' : v === 'in' ? 'income' : 'expense')}</option>`).join('')}</select></label>
      <label class="f" style="margin:0"><span>${t('category')}</span><select data-f="cat">${catOpts}</select></label>
      <label class="f" style="margin:0"><span>${t('status')}</span><select data-f="status">${[['all', 'all'], ['confirmed', 'st_confirmed'], ['pending', 'st_pending']].map(([v, k]) => `<option value="${v}" ${f.status === v ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></label>
      <label class="f" style="margin:0"><span>${t('search')}</span><input type="search" data-f="q" value="${esc(f.q)}" placeholder="${t('searchPh')}"></label></div></div>`;
  }
  function viewEntries() {
    return periodBar() + filterBlock() + `<div id="list">${listHtml()}</div>`;
  }
  function listHtml() {
    const range = getRange();
    const list = C.filterTx(db, S.f, range, catName);
    if (!list.length) return emptyBox(t('noEntries'), '📒');
    const conf = list.filter((x) => x.status === 'confirmed');
    const tin = C.sumCents(conf.filter((x) => x.type === 'in')) / 100;
    const tout = C.sumCents(conf.filter((x) => x.type === 'out')) / 100;
    const pend = list.filter((x) => x.status === 'pending');
    let h = `<div class="grid g3" style="margin-bottom:12px">${stat(t('income'), tin, 'in')}${stat(t('expense'), tout, 'out')}${stat(t('net'), tin - tout, 'warn')}</div>`;
    if (pend.length) h += `<div class="row" style="margin-bottom:10px"><span class="sm mut sp">⏳ ${t('pendingTitle', { n: pend.length })}</span><button class="btn sm pri" data-a="confirmall" data-scope="list">${t('confirmAllListed')}</button></div>`;
    let last = '';
    h += '<div class="card">';
    for (const x of list) {
      if (x.date !== last) { last = x.date; h += `<div class="dayhd">${esc(fday(x.date))}</div>`; }
      h += txRow(x);
    }
    return h + `</div><div class="sm mut" style="text-align:center">${t('count', { n: list.length })}</div>`;
  }

  /* ================= REPORT (screen) ================= */
  function viewReport() {
    const L = lang(); const range = getRange(); const s = C.summary(db, range);
    let h = periodBar() + filterBlock();
    h += `<div class="card"><h3>${t('reportPeriod')}: ${esc(periodLabel(range, L))}</h3>
      <div class="grid g2 g4">${stat(t('opening'), s.opening)}${stat(t('income'), s.income, 'in')}${stat(t('expense'), s.expense, 'out')}${stat(t('closing'), s.closing, 'warn')}</div>
      ${s.pendingCount ? `<div class="sm mut" style="margin-top:8px">⏳ ${t('pendingNote', { n: s.pendingCount })}</div>` : ''}</div>`;
    const tbl = (list, total) => list.length ? `<table class="t"><tbody>${list.map((x) => `<tr><td><span class="dot" style="display:inline-block;background:${catColor(x.catId)};margin-inline-end:6px"></span>${esc(catName(x.catId))}</td><td class="n">${money(x.amount)}</td><td class="n mut">${x.pct.toFixed(1)}%</td></tr>`).join('')}<tr><td class="b">${t('total')}</td><td class="n b">${money(total)}</td><td></td></tr></tbody></table>` : `<div class="mut sm">${t('noData')}</div>`;
    h += `<div class="grid cols2"><div class="card"><h3>${t('incomeBy')}</h3>${tbl(s.incomeByCat, s.income)}</div><div class="card"><h3>${t('expenseBy')}</h3>${tbl(s.expenseByCat, s.expense)}</div></div>`;
    const mo = C.monthly(db, range);
    if (mo.length > 1) h += `<div class="card"><h3>${t('monthly')}</h3><div style="overflow:auto"><table class="t"><thead><tr><th>${t('month')}</th><th class="n">${t('income')}</th><th class="n">${t('expense')}</th><th class="n">${t('closing')}</th></tr></thead><tbody>${mo.map((m) => `<tr><td>${esc(fmonth(m.ym))}</td><td class="n">${money(m.income)}</td><td class="n">${money(m.expense)}</td><td class="n">${money(m.closing)}</td></tr>`).join('')}</tbody></table></div></div>`;
    h += `<div class="card"><h3>📄 ${t('makePdf')}</h3>
      <label class="f"><span>${t('reportLang')}</span><select data-f="repLang"><option value="ur" ${(S.repLang || L) === 'ur' ? 'selected' : ''}>اردو</option><option value="en" ${(S.repLang || L) === 'en' ? 'selected' : ''}>English</option></select></label>
      <div class="grid g2"><button class="btn pri" data-a="preview" data-kind="board">🪧 ${t('boardPdf')}</button><button class="btn" data-a="preview" data-kind="detail">📑 ${t('detailPdf')}</button></div>
      <div class="sm mut" style="margin:8px 0">${t('boardHint')}</div>
      <button class="btn block" data-a="csv">⬇️ ${t('csvExport')}</button></div>`;
    return h;
  }

  /* ================= REPORT (pages for preview / PDF) ================= */
  const slug = (s) => String(s || 'Masjid').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Masjid';
  function buildPages(kind, L) {
    const range = getRange(); const s = C.summary(db, range);
    const rows = C.filterTx(db, { type: S.f.type, cat: S.f.cat, status: 'confirmed' }, range, catName).reverse();
    const per = periodLabel(range, L);
    const hij = db.settings.showHijri && range.from && range.to ? `${hijri(range.from, L)} — ${hijri(range.to, L)}` : '';
    const generated = t('generated', { d: fdate(C.today(), L) }, L);
    const pages = [];
    const shell = (inner, cls) => `<section class="rp ${cls || ''}" lang="${L}" dir="${L === 'ur' ? 'rtl' : 'ltr'}">${inner}<div class="foot"><span>${esc(mosqueName(L))} · ${esc(generated)}</span><span class="pg"></span></div></section>`;
    const stats = `<div class="stats"><div><small>${t('opening', null, L)}</small><b>${money(s.opening)}</b></div><div class="i"><small>${t('income', null, L)}</small><b>${money(s.income)}</b></div><div class="o"><small>${t('expense', null, L)}</small><b>${money(s.expense)}</b></div><div class="c"><small>${t('closing', null, L)}</small><b>${money(s.closing)}</b></div></div>`;
    const catTbl = (list, total, cls) => `<h4 class="${cls}">${t(cls === 'o' ? 'expenseBy' : 'incomeBy', null, L)}</h4><table class="w"><tbody>${list.length ? list.map((x) => `<tr><td><span class="dotc" style="background:${catColor(x.catId)}"></span>${esc(catName(x.catId, L))}</td><td class="n">${money(x.amount)}</td></tr>`).join('') : `<tr><td colspan="2">${t('noData', null, L)}</td></tr>`}<tr class="tot"><td>${t('total', null, L)}</td><td class="n">${money(total)}</td></tr></tbody></table>`;
    const summaryPage = shell(`<div class="band"><div class="bis">بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ</div><h1>${esc(mosqueName(L))}</h1><h2>${t('stmtTitle', null, L)}</h2><div class="per">${esc(per)}</div>${hij ? `<div style="font-size:14px;margin-top:4px;opacity:.9">${esc(hij)}</div>` : ''}</div><div class="gold"></div>
      <div class="body">${stats}<div class="two"><div>${catTbl(s.incomeByCat, s.income, 'i')}</div><div>${catTbl(s.expenseByCat, s.expense, 'o')}</div></div>
      ${s.pendingCount ? `<div class="note">⏳ ${t('pdfPending', { n: s.pendingCount, a: fmt(s.pendingIn), b: fmt(s.pendingOut) }, L)}</div>` : ''}</div>
      <div class="sign"><div>${t('treasurer', null, L)}</div><div>${t('president', null, L)}</div></div>`, kind === 'board' ? 'big' : '');
    pages.push(summaryPage);
    if (kind === 'detail') {
      const mini = (title) => `<div class="mini"><span>${esc(mosqueName(L))}</span><span>${esc(title)} · ${esc(per)}</span></div>`;
      const mo = C.monthly(db, range);
      if (mo.length > 1) {
        for (let i = 0; i < mo.length; i += 26) {
          const chunk = mo.slice(i, i + 26);
          pages.push(shell(`${mini(t('monthly', null, L))}<div class="body"><table><colgroup><col><col><col><col><col></colgroup><thead><tr><th>${t('month', null, L)}</th><th class="n">${t('opening', null, L)}</th><th class="n">${t('income', null, L)}</th><th class="n">${t('expense', null, L)}</th><th class="n">${t('closing', null, L)}</th></tr></thead><tbody>${chunk.map((m) => `<tr class="r"><td>${esc(fmonth(m.ym, L))}</td><td class="n">${money(m.opening)}</td><td class="n">${money(m.income)}</td><td class="n">${money(m.expense)}</td><td class="n">${money(m.closing)}</td></tr>`).join('')}</tbody></table></div>`));
        }
      }
      const tin = C.sumCents(rows.filter((x) => x.type === 'in')) / 100;
      const tout = C.sumCents(rows.filter((x) => x.type === 'out')) / 100;
      const head = `<colgroup><col style="width:124px"><col style="width:178px"><col><col style="width:96px"><col style="width:96px"></colgroup><thead><tr><th>${t('date', null, L)}</th><th>${t('category', null, L)}</th><th>${t('details', null, L)}</th><th class="n">${t('income', null, L)}</th><th class="n">${t('expense', null, L)}</th></tr></thead>`;
      const descOf = (x) => [x.party, x.note].filter(Boolean).join(' — ');
      const rowH = (x) => (descOf(x).length > 30 || catName(x.catId, L).length > 22 ? 46 : 32);   // estimated px height of a row
      const BUDGET = 880;                                       // px available for rows on one page
      const chunks = []; let cur = [], used = 0;
      for (const x of rows) { const h = rowH(x); if (used + h > BUDGET && cur.length) { chunks.push(cur); cur = []; used = 0; } cur.push(x); used += h; }
      if (cur.length) chunks.push(cur);
      if (chunks.length) { const last = chunks[chunks.length - 1]; const usedLast = last.reduce((acc, x) => acc + rowH(x), 0); if (usedLast + 34 > BUDGET && last.length > 1) chunks.push([last.pop()]); }
      const totalRow = `<tr class="tot"><td colspan="3">${t('total', null, L)} (${rows.length})</td><td class="n"><span class="num">${fmt(tin)}</span></td><td class="n"><span class="num">${fmt(tout)}</span></td></tr>`;
      if (!rows.length) pages.push(shell(`${mini(t('transactions', null, L))}<div class="body"><div class="note">${t('noData', null, L)}</div></div>`));
      else {
        chunks.forEach((chunk, ci) => {
          const lastPage = ci === chunks.length - 1;
          const body = chunk.map((x) => `<tr class="r"><td>${esc(fdate(x.date, L))}</td><td><div class="dc">${esc(catName(x.catId, L))}</div></td><td><div class="dc">${esc(descOf(x))}</div></td><td class="n">${x.type === 'in' ? `<span class="num">${fmt(x.amount)}</span>` : ''}</td><td class="n">${x.type === 'out' ? `<span class="num">${fmt(x.amount)}</span>` : ''}</td></tr>`).join('');
          pages.push(shell(`${mini(t('transactions', null, L))}<div class="body"><table style="table-layout:fixed">${head}<tbody>${body}${lastPage ? totalRow : ''}</tbody></table></div>`));
        });
      }
    }
    return pages.map((p, i) => p.replace('<span class="pg"></span>', `<span class="num pgn">${i + 1} / ${pages.length}</span>`));
  }

  async function makePdf(pages) {
    if (!window.jspdf || !window.html2canvas) throw new Error('pdf libs missing');
    try { await Promise.all([document.fonts.load('400 16px Naskh'), document.fonts.load('700 16px Naskh'), document.fonts.load('400 16px Inter'), document.fonts.load('700 16px Inter')]); await document.fonts.ready; } catch (e) { /* ignore */ }
    const stage = document.createElement('div'); stage.className = 'stage'; stage.innerHTML = pages.join('');
    document.body.appendChild(stage);
    try {
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
      const els = stage.querySelectorAll('.rp');
      for (let i = 0; i < els.length; i++) {
        const canvas = await window.html2canvas(els[i], { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
        if (i > 0) pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      }
      return pdf.output('blob');
    } finally { stage.remove(); }
  }

  function openPreview(kind) {
    const L = S.repLang || lang();
    const pages = buildPages(kind, L);
    const range = getRange();
    const name = `${slug(db.settings.nameEn)}_${kind === 'board' ? 'Notice' : 'Statement'}_${range.from || 'start'}_${range.to || 'end'}.pdf`;
    const job = { blob: null, name, err: false }; S.pdf = job;
    openModal(`<div class="hd"><h3>${t(kind === 'board' ? 'boardPdf' : 'detailPdf')}</h3><button class="x" data-a="close">✕</button></div>
      <div class="pv" id="pv"><div class="inner" id="pvin">${pages.join('')}</div></div>
      <div class="row wrap" style="margin-top:12px"><button class="btn pri sp" id="pdfDl" data-a="pdfdl" disabled>⏳ ${t('preparing')}</button>${canShareFiles() ? `<button class="btn sp" id="pdfSh" data-a="pdfshare" disabled>📤 ${t('share')}</button>` : ''}</div>
      <div class="sm mut" style="margin-top:8px">${t('pdfHint')}</div>`, true);
    fitPreview();
    setTimeout(async () => {
      try { job.blob = await makePdf(pages); } catch (e) { job.err = true; console.error(e); }
      if (S.pdf !== job) return;
      const b = $('#pdfDl'); if (!b) return;
      if (job.err) { b.textContent = '⚠️ ' + t('pdfFail'); return; }
      b.disabled = false; b.textContent = '⬇️ ' + t('download');
      const sh = $('#pdfSh'); if (sh) sh.disabled = false;
    }, 60);
  }
  function fitPreview() {
    const pv = $('#pv'); const inner = $('#pvin'); if (!pv || !inner) return;
    const sc = Math.min(1, (pv.clientWidth - 16) / 794);
    inner.style.transform = `scale(${sc})`;
    inner.style.height = 'auto';
    pv.style.height = Math.ceil(inner.scrollHeight * sc + 16) + 'px';
  }
  window.addEventListener('resize', fitPreview);

  function exportCSV() {
    const L = lang(); const range = getRange();
    const list = C.filterTx(db, { type: S.f.type, cat: S.f.cat, status: 'all' }, range, catName).reverse();
    const rows = [[t('date'), t('type'), t('category'), t('party'), t('note'), t('amount'), t('status')]];
    list.forEach((x) => rows.push([x.date, t(x.type === 'in' ? 'income' : 'expense'), catName(x.catId), x.party || '', x.note || '', x.amount, t(x.status === 'confirmed' ? 'st_confirmed' : 'st_pending')]));
    const s = C.summary(db, range);
    rows.push([], [t('opening'), '', '', '', '', s.opening], [t('income'), '', '', '', '', s.income], [t('expense'), '', '', '', '', s.expense], [t('closing'), '', '', '', '', s.closing]);
    downloadBlob(new Blob([C.toCSV(rows)], { type: 'text/csv;charset=utf-8' }), `${slug(db.settings.nameEn)}_${range.from || 'start'}_${range.to || 'end'}.csv`);
    void L;
  }

  /* ================= AUTO / RECURRING ================= */
  function viewAuto() {
    const L = lang();
    let h = `<div class="banner"><b>🔁 ${t('autoTitle')}</b><div class="sm" style="margin-top:4px">${t('autoText')}</div></div>
      <div class="row wrap" style="margin-bottom:10px"><button class="btn pri" data-a="radd" data-type="in" data-cat="c_rent">🏪 ${t('addRent')}</button><button class="btn" data-a="radd" data-type="out" data-cat="c_salary">👤 ${t('addSalary')}</button><button class="btn" data-a="radd" data-type="out" data-cat="">＋ ${t('addRecurring')}</button></div>`;
    const sec = (type) => {
      const list = db.recurring.filter((r) => r.type === type);
      return `<h2>${t(type === 'in' ? 'autoIncome' : 'autoExpense')}</h2><div class="card">${list.length ? list.map((r) => `<div class="item ${r.type}" style="${r.active ? '' : 'opacity:.55'}">
        <span class="dot" style="background:${catColor(r.catId)}"></span>
        <div class="mid" data-a="redit" data-id="${r.id}" style="cursor:pointer"><b>${esc(r.title || catName(r.catId))}${r.party ? ' · ' + esc(r.party) : ''}</b>
        <span class="sm mut">${esc(catName(r.catId))} · ${t('everyMonth', { d: r.day })} · ${t(r.autoConfirm ? 'autoConfirmed' : 'needsConfirm')}</span></div>
        <div class="amt">${money(r.amount)}</div>
        <button class="btn sm" data-a="rtoggle" data-id="${r.id}">${r.active ? t('pause') : t('resume')}</button></div>`).join('') : emptyBox(t('noRecurring'), '🔁')}</div>`;
    };
    void L;
    return h + sec('in') + sec('out');
  }
  function openRecurringForm(id, preset) {
    const r = id ? db.recurring.find((x) => x.id === id) : null;
    const d = r || { type: preset.type, catId: preset.catId || '', title: '', party: '', amount: '', day: 1, startMonth: C.today().slice(0, 7), endMonth: '', active: true, autoConfirm: preset.type === 'out' };
    if (!d.catId) d.catId = (catsOf(d.type)[0] || {}).id;
    openModal(`<div class="hd"><h3>${t(r ? 'editRecurring' : 'newRecurring')}</h3><button class="x" data-a="close">✕</button></div>
      <form data-form="rec" data-id="${r ? r.id : ''}" novalidate>
      <input type="hidden" name="type" value="${d.type}">
      <div class="seg" style="margin-bottom:12px">${['in', 'out'].map((ty) => `<button type="button" class="${ty} ${d.type === ty ? 'on' : ''}" data-a="rtype" data-v="${ty}">${t(ty === 'in' ? 'income' : 'expense')}</button>`).join('')}</div>
      <label class="f"><span>${t('category')}</span><select name="catId">${catOptions(d.type, d.catId)}</select></label>
      <label class="f"><span>${t('recTitle')}</span><input type="text" name="title" value="${esc(d.title)}" maxlength="60" placeholder="${t('recTitlePh')}"></label>
      <label class="f"><span id="partyLbl">${t(d.type === 'in' ? 'tenant' : 'payee')}</span><input type="text" name="party" value="${esc(d.party)}" maxlength="60"></label>
      <div class="grid g2"><label class="f"><span>${t('amount')}</span><input class="amt" inputmode="decimal" name="amount" value="${d.amount}" autocomplete="off"></label>
      <label class="f"><span>${t('dayOfMonth')}</span><input type="number" name="day" min="1" max="31" value="${d.day}"></label></div>
      <div class="grid g2"><label class="f"><span>${t('startMonth')}</span><input type="month" name="startMonth" value="${d.startMonth}"></label>
      <label class="f"><span>${t('endMonth')}</span><input type="month" name="endMonth" value="${d.endMonth || ''}"></label></div>
      <label class="chk"><input type="checkbox" name="autoConfirm" ${d.autoConfirm ? 'checked' : ''}><span>${t('autoConfirmLbl')}</span></label>
      <div class="hint">${t('recHint')}</div>
      <div id="formErr" class="sm neg" style="margin-bottom:8px"></div>
      <div class="row"><button class="btn pri sp" type="submit">${t('save')}</button>${r ? `<button type="button" class="btn dng" data-a="rdel" data-id="${r.id}">🗑️ ${t('delete')}</button>` : ''}</div></form>`);
  }
  async function saveRecurring(form) {
    const fd = new FormData(form); const id = form.dataset.id;
    const type = fd.get('type'); const catId = fd.get('catId');
    const amount = C.parseAmount(fd.get('amount'));
    const day = parseInt(C.normDigits(fd.get('day')), 10);
    const startMonth = fd.get('startMonth'); const endMonth = fd.get('endMonth') || null;
    const errs = [];
    if (!(amount > 0)) errs.push('amount');
    if (!(day >= 1 && day <= 31)) errs.push('day');
    if (!/^\d{4}-\d{2}$/.test(startMonth || '')) errs.push('startMonth');
    if (endMonth && (!/^\d{4}-\d{2}$/.test(endMonth) || endMonth < startMonth)) errs.push('endMonth');
    markErrors(form, errs);
    if (errs.length) { $('#formErr').textContent = t('fixRed'); return; }
    const data = { type, catId, title: String(fd.get('title') || '').trim(), party: String(fd.get('party') || '').trim(), amount, day, startMonth, endMonth, autoConfirm: !!fd.get('autoConfirm') };
    if (id) Object.assign(db.recurring.find((x) => x.id === id), data);
    else db.recurring.push(Object.assign({ id: C.uid(), active: true, skip: [] }, data));
    const n = C.autoPost(db); save(); closeModal(); render();
    toast(n ? t('savedAuto', { n }) : t('saved'));
  }

  /* ================= SETTINGS ================= */
  function viewSettings() {
    const s = db.settings; const L = lang();
    const catRow = (c) => `<div class="item"><span class="dot" style="background:${c.color}"></span><div class="mid"><b>${esc(c.en)}</b><span class="sm mut">${esc(c.ur)}</span></div><button class="btn sm" data-a="cedit" data-id="${c.id}">✏️</button><button class="btn sm dng" data-a="cdel" data-id="${c.id}">🗑️</button></div>`;
    return `<div class="card"><h3>🕌 ${t('mosqueInfo')}</h3>
      <label class="f"><span>${t('nameEn')}</span><input type="text" data-s="nameEn" value="${esc(s.nameEn)}" maxlength="60"></label>
      <label class="f"><span>${t('nameUr')}</span><input type="text" data-s="nameUr" value="${esc(s.nameUr)}" maxlength="60" dir="rtl"></label>
      <label class="f"><span>${t('openingBal')}</span><input class="amt" inputmode="decimal" data-s="openingBalance" value="${s.openingBalance}"></label>
      <div class="sm mut" style="margin:-6px 0 10px">${t('openingHint')}</div>
      <label class="chk"><input type="checkbox" data-s="showHijri" ${s.showHijri ? 'checked' : ''}><span>${t('showHijri')}</span></label></div>
    <div class="card"><h3>🏷️ ${t('categories')}</h3>
      <div class="dayhd">${t('income')}</div>${catsOf('in').map(catRow).join('')}
      <div class="dayhd">${t('expense')}</div>${catsOf('out').map(catRow).join('')}
      <button class="btn block" style="margin-top:10px" data-a="cadd">＋ ${t('addCategory')}</button></div>
    <div class="card"><h3>💾 ${t('backupTitle')}</h3><div class="sm mut" style="margin-bottom:8px">${t('backupText')}${s.lastBackup ? ` ${t('lastBackup')}: ${esc(fdate(s.lastBackup, L))}` : ''}</div>
      <div class="grid g2"><button class="btn pri" data-a="backup">⬇️ ${t('backupNow')}</button><button class="btn" data-a="restore">⬆️ ${t('restore')}</button>${canShareFiles() ? `<button class="btn" data-a="backupshare">📤 ${t('share')}</button>` : ''}</div>
      <input type="file" id="restoreFile" accept="application/json,.json" hidden></div>
    <div class="card"><h3>🔒 ${t('security')}</h3>
      ${s.pinHash ? `<div class="grid g2"><button class="btn" data-a="lockNow">🔒 ${t('lockNow')}</button><button class="btn dng" data-a="rmpin">${t('removePin')}</button></div>` : `<button class="btn block" data-a="setpin">🔢 ${t('setPin')}</button>`}
      <div class="sm mut" style="margin-top:8px">${t('pinHint')}</div></div>
    ${S.installEvt ? `<div class="card"><button class="btn gold block" data-a="install">📲 ${t('installApp')}</button></div>` : ''}
    <div class="card"><h3>⚠️ ${t('danger')}</h3><button class="btn dng block" data-a="reset">${t('resetAll')}</button></div>
    <div class="sm mut" style="text-align:center;margin-bottom:20px">${t('dataLocal')}</div>`;
  }
  function openCatForm(id) {
    const c = id ? cat(id) : null;
    openModal(`<div class="hd"><h3>${t(c ? 'editCategory' : 'addCategory')}</h3><button class="x" data-a="close">✕</button></div>
      <form data-form="cat" data-id="${c ? c.id : ''}" novalidate>
      ${c ? '' : `<label class="f"><span>${t('type')}</span><select name="type"><option value="in">${t('income')}</option><option value="out">${t('expense')}</option></select></label>`}
      <label class="f"><span>${t('nameEn')}</span><input type="text" name="en" value="${esc(c ? c.en : '')}" maxlength="60"></label>
      <label class="f"><span>${t('nameUr')}</span><input type="text" name="ur" dir="rtl" value="${esc(c ? c.ur : '')}" maxlength="60"></label>
      <div id="formErr" class="sm neg" style="margin-bottom:8px"></div>
      <button class="btn pri block" type="submit">${t('save')}</button></form>`);
  }
  function saveCat(form) {
    const fd = new FormData(form); const id = form.dataset.id;
    let en = String(fd.get('en') || '').trim(); let ur = String(fd.get('ur') || '').trim();
    if (!en && !ur) { markErrors(form, ['en', 'ur']); $('#formErr').textContent = t('nameNeeded'); return; }
    if (!en) en = ur; if (!ur) ur = en;
    if (id) { const c = cat(id); c.en = en; c.ur = ur; }
    else db.categories.push({ id: 'c_' + C.uid(), type: fd.get('type'), en, ur, color: PALETTE[db.categories.length % PALETTE.length] });
    save(); closeModal(); render(); toast(t('saved'));
  }

  /* ================= MODAL / FORMS ================= */
  function openModal(html, wide) {
    const m = $('#modal'); m.innerHTML = `<div class="sheet ${wide ? 'wide' : ''}">${html}</div>`; m.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.body.style.overflow = ''; S.pdf = null; }
  function markErrors(form, names) {
    form.querySelectorAll('.err').forEach((e) => e.classList.remove('err'));
    names.forEach((n) => { const el = form.querySelector(`[name="${n}"]`); if (el) el.classList.add('err'); });
  }
  const catOptions = (type, sel) => catsOf(type).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(catName(c.id))}</option>`).join('');

  function openTxForm(id, preset) {
    const x = id ? db.tx.find((e) => e.id === id) : null;
    preset = preset || {};
    const type = x ? x.type : (preset.type || 'in');
    let catId = x ? x.catId : (preset.catId && cat(preset.catId) ? preset.catId : (catsOf(type)[0] || {}).id);
    const c0 = cat(catId);
    const date = x ? x.date : (c0 && c0.friday ? C.lastFriday() : C.today());
    const d = x || { amount: '', party: '', note: '', status: 'confirmed' };
    openModal(`<div class="hd"><h3>${t(x ? 'editEntry' : 'newEntry')}</h3><button class="x" data-a="close">✕</button></div>
      <form data-form="tx" data-id="${x ? x.id : ''}" data-touched="${x ? 1 : 0}" novalidate>
      <input type="hidden" name="type" value="${type}">
      <div class="seg" style="margin-bottom:12px">${['in', 'out'].map((ty) => `<button type="button" class="${ty} ${type === ty ? 'on' : ''}" data-a="settype" data-v="${ty}">${t(ty === 'in' ? 'income' : 'expense')}</button>`).join('')}</div>
      <label class="f"><span>${t('category')}</span><select name="catId">${catOptions(type, catId)}</select></label>
      <label class="f"><span>${t('amount')} (Rs)</span><input class="amt" inputmode="decimal" name="amount" value="${d.amount}" autocomplete="off" placeholder="0"></label>
      <label class="f"><span>${t('date')}</span><input type="date" name="date" value="${date}"></label>
      <div class="hint" id="friHint" hidden></div>
      <label class="f"><span id="partyLbl">${t(type === 'in' ? 'donor' : 'payee')}</span><input type="text" name="party" value="${esc(d.party)}" maxlength="60"></label>
      <label class="f"><span>${t('note')}</span><textarea name="note" rows="2" maxlength="200">${esc(d.note)}</textarea></label>
      <label class="chk"><input type="checkbox" name="confirmed" ${d.status === 'confirmed' ? 'checked' : ''}><span id="stLbl">${t(type === 'in' ? 'receivedLbl' : 'paidLbl')}</span></label>
      <div id="formErr" class="sm neg" style="margin-bottom:8px"></div>
      <div class="row wrap"><button class="btn pri sp" type="submit">${t('save')}</button>${x ? `<button type="button" class="btn dng" data-a="del" data-id="${x.id}">🗑️ ${t('delete')}</button>` : `<button class="btn sp" type="submit" data-more="1">${t('saveAdd')}</button>`}</div></form>`);
    updateFriHint();
    setTimeout(() => { const a = $('#modal [name=amount]'); if (a && !x) a.focus(); }, 80);
  }
  function updateFriHint() {
    const f = $('#modal form[data-form=tx]'); if (!f) return;
    const c = cat(f.elements.catId.value); const dt = f.elements.date.value; const h = $('#friHint');
    if (c && c.friday && C.isValidDate(dt) && !C.isFriday(dt)) { h.hidden = false; h.innerHTML = `⚠️ ${t('notFriday')} <button type="button" class="btn sm" data-a="setfri">${t('setFriday')}</button>`; }
    else h.hidden = true;
  }
  async function saveTx(form, more) {
    const fd = new FormData(form); const id = form.dataset.id;
    const obj = { type: fd.get('type'), catId: fd.get('catId'), amount: fd.get('amount'), date: fd.get('date'), party: String(fd.get('party') || '').trim(), note: String(fd.get('note') || '').trim(), status: fd.get('confirmed') ? 'confirmed' : 'pending' };
    const v = C.validateTx(obj);
    markErrors(form, v.errors.map((e) => (e === 'cat' ? 'catId' : e)));
    if (!v.ok) { $('#formErr').textContent = t('fixRed'); return; }
    obj.amount = v.amount;
    const c = cat(obj.catId);
    if (c && c.friday && !C.isFriday(obj.date) && !(await ask(t('askNotFriday'), t('saveAnyway')))) return;
    if (C.findDuplicate(db, obj, id) && !(await ask(t('askDuplicate'), t('saveAnyway')))) return;
    if (obj.date > C.today() && obj.status === 'confirmed' && !(await ask(t('askFuture'), t('saveAnyway')))) return;
    if (id) Object.assign(db.tx.find((e) => e.id === id), obj, { updated: Date.now() });
    else db.tx.push(Object.assign({ id: C.uid(), created: Date.now(), updated: Date.now() }, obj));
    if (!save()) return;
    toast(t('saved'));
    if (more && !id) { openTxForm(null, { type: obj.type, catId: obj.catId }); render(); }
    else { closeModal(); render(); }
  }
  async function deleteTx(id) {
    const x = db.tx.find((e) => e.id === id); if (!x) return;
    if (!(await ask(t('askDelete'), t('delete'), true))) return;
    if (x.recId) { const r = db.recurring.find((q) => q.id === x.recId); if (r) { r.skip = r.skip || []; if (!r.skip.includes(x.recMonth)) r.skip.push(x.recMonth); } }
    db.tx = db.tx.filter((e) => e.id !== id); save(); closeModal(); render(); toast(t('deleted'));
  }

  /* ================= PIN ================= */
  async function hashPin(pin, salt) {
    const data = salt + ':' + pin;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (let i = 0; i < data.length; i++) h = ((h << 5) + h + data.charCodeAt(i)) | 0; return 'x' + h;
  }
  function showLock() {
    const L = lang(); const el = $('#lock'); el.hidden = false; $('#app').hidden = true;
    el.innerHTML = `<div class="box"><img src="icon-192.png" alt=""><h3 style="margin:10px 0 0">${esc(mosqueName(L))}</h3><div class="mut sm">${t('enterPin')}</div>
      <input type="password" id="pinIn" inputmode="numeric" maxlength="8" autocomplete="off">
      <div id="pinErr" class="neg sm" style="min-height:22px"></div>
      <button class="btn pri block" id="pinOk">${t('unlock')}</button>
      <button class="btn sm" style="margin-top:12px;border:0;background:none;color:var(--mut)" id="pinForgot">${t('forgotPin')}</button></div>`;
    const tryUnlock = async () => {
      const v = $('#pinIn').value;
      if (await hashPin(v, db.settings.pinSalt) === db.settings.pinHash) { S.unlocked = true; el.hidden = true; el.innerHTML = ''; $('#app').hidden = false; render(); }
      else { $('#pinErr').textContent = t('wrongPin'); $('#pinIn').value = ''; }
    };
    $('#pinOk').onclick = tryUnlock;
    $('#pinIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryUnlock(); });
    $('#pinForgot').onclick = async () => {
      if (await ask(t('forgotPinText'), t('continue'), true) && await ask(t('resetSure'), t('eraseAll'), true)) { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } location.reload(); }
    };
    setTimeout(() => $('#pinIn') && $('#pinIn').focus(), 100);
  }
  function openPinForm() {
    openModal(`<div class="hd"><h3>${t('setPin')}</h3><button class="x" data-a="close">✕</button></div>
      <form data-form="pin" novalidate>
      <label class="f"><span>${t('newPin')}</span><input type="password" name="p1" inputmode="numeric" maxlength="8" autocomplete="off"></label>
      <label class="f"><span>${t('repeatPin')}</span><input type="password" name="p2" inputmode="numeric" maxlength="8" autocomplete="off"></label>
      <div class="hint">${t('pinWarn')}</div><div id="formErr" class="sm neg" style="margin-bottom:8px"></div>
      <button class="btn pri block" type="submit">${t('save')}</button></form>`);
  }
  async function savePin(form) {
    const a = C.normDigits(form.elements.p1.value), b = C.normDigits(form.elements.p2.value);
    if (!/^\d{4,8}$/.test(a)) { $('#formErr').textContent = t('pinFormat'); return; }
    if (a !== b) { $('#formErr').textContent = t('pinMismatch'); return; }
    const salt = C.uid(); db.settings.pinSalt = salt; db.settings.pinHash = await hashPin(a, salt);
    save(); closeModal(); render(); toast(t('saved'));
  }

  /* ================= backup ================= */
  function backupBlob() {
    const copy = JSON.parse(JSON.stringify(db)); copy.settings.pinHash = null; copy.settings.pinSalt = null;
    return new Blob([JSON.stringify(copy, null, 1)], { type: 'application/json' });
  }
  const backupName = () => `${slug(db.settings.nameEn)}-backup_${C.today()}.json`;
  function markBackup() { db.settings.lastBackup = C.today(); save(); }
  async function restoreFrom(file) {
    let obj;
    try { obj = JSON.parse(await file.text()); } catch (e) { toast(t('badFile')); return; }
    if (!C.validateImport(obj)) { toast(t('badFile')); return; }
    if (!(await ask(t('askRestore', { n: obj.tx.length }), t('restore'), true))) return;
    const keep = { pinHash: db.settings.pinHash, pinSalt: db.settings.pinSalt };
    db = mergeDefaults(obj); Object.assign(db.settings, keep); C.autoPost(db); save(); render(); toast(t('restored'));
  }

  /* ================= events ================= */
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-a]');
    if (e.target.id === 'modal') { closeModal(); return; }
    if (!el) return;
    const a = el.dataset.a; const id = el.dataset.id;
    switch (a) {
      case 'nav': go(el.dataset.v); break;
      case 'lang': db.settings.lang = lang() === 'ur' ? 'en' : 'ur'; S.repLang = null; save(); render(); break;
      case 'add': openTxForm(null, { type: S.view === 'auto' ? 'in' : 'in' }); break;
      case 'quick': openTxForm(null, { type: el.dataset.type, catId: el.dataset.cat }); break;
      case 'edit': openTxForm(id); break;
      case 'del': deleteTx(id); break;
      case 'close': closeModal(); break;
      case 'confirm': { e.stopPropagation(); const x = db.tx.find((q) => q.id === id); if (x) { x.status = 'confirmed'; x.updated = Date.now(); save(); render(); toast(t('confirmedMsg')); } break; }
      case 'confirmall': {
        const list = el.dataset.scope === 'list' ? C.filterTx(db, S.f, getRange(), catName).filter((x) => x.status === 'pending') : db.tx.filter((x) => x.status === 'pending');
        if (!list.length) break;
        if (await ask(t('askConfirmAll', { n: list.length }), t('confirmAll'))) { list.forEach((x) => { x.status = 'confirmed'; x.updated = Date.now(); }); save(); render(); toast(t('confirmedMsg')); }
        break;
      }
      case 'gopending': S.f = Object.assign({}, S.f, { period: 'all', status: 'pending', type: 'all', cat: 'all', q: '' }); go('entries'); break;
      case 'settype': {
        const f = $('#modal form'); f.elements.type.value = el.dataset.v;
        f.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b === el));
        f.elements.catId.innerHTML = catOptions(el.dataset.v);
        $('#partyLbl').textContent = t(el.dataset.v === 'in' ? 'donor' : 'payee');
        const sl = $('#stLbl'); if (sl) sl.textContent = t(el.dataset.v === 'in' ? 'receivedLbl' : 'paidLbl');
        if (f.dataset.touched !== '1') { const c = cat(f.elements.catId.value); f.elements.date.value = c && c.friday ? C.lastFriday() : C.today(); }
        updateFriHint(); break;
      }
      case 'setfri': { const f = $('#modal form'); f.elements.date.value = C.lastFriday(f.elements.date.value && C.isValidDate(f.elements.date.value) ? f.elements.date.value : C.today()); f.dataset.touched = '1'; updateFriHint(); break; }
      case 'preview': openPreview(el.dataset.kind); break;
      case 'pdfdl': if (S.pdf && S.pdf.blob) downloadBlob(S.pdf.blob, S.pdf.name); break;
      case 'pdfshare': if (S.pdf && S.pdf.blob && !(await shareBlob(S.pdf.blob, S.pdf.name, 'application/pdf'))) downloadBlob(S.pdf.blob, S.pdf.name); break;
      case 'csv': exportCSV(); break;
      case 'radd': openRecurringForm(null, { type: el.dataset.type, catId: el.dataset.cat }); break;
      case 'redit': openRecurringForm(id); break;
      case 'rtype': {
        const f = $('#modal form'); f.elements.type.value = el.dataset.v;
        f.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b === el));
        f.elements.catId.innerHTML = catOptions(el.dataset.v); $('#partyLbl').textContent = t(el.dataset.v === 'in' ? 'tenant' : 'payee');
        f.elements.autoConfirm.checked = el.dataset.v === 'out'; break;
      }
      case 'rtoggle': { const r = db.recurring.find((q) => q.id === id); r.active = !r.active; const n = r.active ? C.autoPost(db) : 0; save(); render(); if (n) toast(t('savedAuto', { n })); break; }
      case 'rdel': if (await ask(t('askDelRec'), t('delete'), true)) { db.recurring = db.recurring.filter((r) => r.id !== id); save(); closeModal(); render(); toast(t('deleted')); } break;
      case 'cadd': openCatForm(); break;
      case 'cedit': openCatForm(id); break;
      case 'cdel': {
        const c = cat(id);
        const used = db.tx.some((x) => x.catId === id) || db.recurring.some((r) => r.catId === id);
        if (used) { toast(t('catInUse')); break; }
        if (catsOf(c.type).length <= 1) { toast(t('catLast')); break; }
        if (await ask(t('askDelCat'), t('delete'), true)) { db.categories = db.categories.filter((q) => q.id !== id); save(); render(); toast(t('deleted')); }
        break;
      }
      case 'backup': downloadBlob(backupBlob(), backupName()); markBackup(); render(); toast(t('backupDone')); break;
      case 'backupshare': { const ok = await shareBlob(backupBlob(), backupName(), 'application/json'); if (ok) { markBackup(); render(); } else downloadBlob(backupBlob(), backupName()); break; }
      case 'restore': $('#restoreFile').click(); break;
      case 'setpin': openPinForm(); break;
      case 'rmpin': {
        const pin = prompt(t('enterPin'));
        if (pin !== null && await hashPin(C.normDigits(pin), db.settings.pinSalt) === db.settings.pinHash) { db.settings.pinHash = null; db.settings.pinSalt = null; save(); render(); toast(t('saved')); }
        else if (pin !== null) toast(t('wrongPin'));
        break;
      }
      case 'lockNow': S.unlocked = false; showLock(); break;
      case 'install': if (S.installEvt) { S.installEvt.prompt(); S.installEvt = null; render(); } break;
      case 'reset':
        if (await ask(t('resetSure'), t('continue'), true) && await ask(t('resetSure2'), t('eraseAll'), true)) {
          const l = db.settings.lang; db = C.makeDefaultDB(); db.settings.lang = l; save(); S.view = 'home'; render(); toast(t('deleted'));
        }
        break;
      default: break;
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.f) {
      const k = el.dataset.f;
      if (k === 'repLang') { S.repLang = el.value; return; }
      S.f[k] = el.value;
      if (k === 'type' && S.f.cat !== 'all' && S.f.type !== 'all' && (cat(S.f.cat) || {}).type !== S.f.type) S.f.cat = 'all';
      render(); return;
    }
    if (el.dataset.s) {
      const k = el.dataset.s;
      if (k === 'openingBalance') {
        const n = C.parseAmount(el.value === '' ? '0' : el.value);
        if (isNaN(n)) { toast(t('fixRed')); el.value = db.settings.openingBalance; return; }
        db.settings.openingBalance = n; el.value = n;
      } else if (k === 'showHijri') db.settings.showHijri = el.checked;
      else db.settings[k] = el.value.trim();
      save(); renderChrome(); toast(t('saved')); return;
    }
    if (el.id === 'restoreFile' && el.files[0]) { restoreFrom(el.files[0]); el.value = ''; return; }
    const form = el.closest('#modal form[data-form=tx]');
    if (form && (el.name === 'catId' || el.name === 'date')) {
      if (el.name === 'date') form.dataset.touched = '1';
      if (el.name === 'catId' && form.dataset.touched !== '1') { const c = cat(el.value); form.elements.date.value = c && c.friday ? C.lastFriday() : C.today(); }
      updateFriHint();
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset.f === 'q') { S.f.q = e.target.value; const l = $('#list'); if (l) l.innerHTML = listHtml(); }
  });
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]'); if (!form) return;
    e.preventDefault();
    const k = form.dataset.form;
    if (k === 'tx') saveTx(form, e.submitter && e.submitter.dataset.more === '1');
    else if (k === 'rec') saveRecurring(form);
    else if (k === 'cat') saveCat(form);
    else if (k === 'pin') savePin(form);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ================= lifecycle ================= */
  let hiddenAt = 0;
  function dailyTick() {
    const today = C.today();
    if (today !== S.day) S.day = today;
    const n = C.autoPost(db);
    if (n) { save(); toast(t('autoCreated', { n })); }
    return n;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (db.settings.pinHash && S.unlocked && hiddenAt && Date.now() - hiddenAt > 5 * 60 * 1000) { S.unlocked = false; showLock(); return; }
    if (S.unlocked) { if (dailyTick()) render(); }
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; if (S.view === 'settings') render(); });

  function start() {
    applyLang();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
    if (db.settings.pinHash) { showLock(); return; }
    S.unlocked = true; $('#app').hidden = false; dailyTick(); render();
  }
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__masjid = { get db() { return db; }, S, render, buildPages, makePdf }; // handy for debugging/tests
  start();
})();
