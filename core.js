/* Masjid Budget — core logic (pure functions, no DOM). Works in browser and Node. */
(function (root) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const daysIn = (y, m) => new Date(y, m, 0).getDate(); // m = 1..12
  const toCents = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
  const fromCents = (c) => c / 100;
  const round2 = (n) => fromCents(toCents(n));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function addMonths(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  function monthEnd(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `${ym}-${pad(daysIn(y, m))}`;
  }
  function dateInMonth(ym, day) {
    const [y, m] = ym.split('-').map(Number);
    return `${ym}-${pad(Math.min(Math.max(1, day), daysIn(y, m)))}`;
  }
  function lastFriday(fromStr) {
    const [y, m, d] = (fromStr || today()).split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const diff = (dt.getDay() - 5 + 7) % 7; // days since Friday
    dt.setDate(dt.getDate() - diff);
    return ymd(dt);
  }
  function isFriday(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).getDay() === 5;
  }
  function isValidDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    const [y, m, d] = s.split('-').map(Number);
    if (y < 1990 || y > 2100) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function normDigits(s) {
    return String(s)
      .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  }
  function parseAmount(v) {
    if (typeof v === 'number') return isFinite(v) ? round2(v) : NaN;
    let s = normDigits(v == null ? '' : v).replace(/[,\s\u066C\u060C]/g, '').replace(/\u066B/g, '.');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
    return round2(parseFloat(s));
  }

  /* ---------- default data ---------- */
  function defaultCategories() {
    return [
      { id: 'c_rent', type: 'in', en: 'Shop Rent', ur: 'دکانوں کا کرایہ', color: '#0f766e' },
      { id: 'c_friday', type: 'in', en: 'Friday Donations', ur: 'جمعہ کا چندہ', color: '#16a34a', friday: true },
      { id: 'c_box', type: 'in', en: 'Mosque Box', ur: 'مسجد بکس کا چندہ', color: '#65a30d' },
      { id: 'c_donation', type: 'in', en: 'Individual Donation (Sadaqah/Khairat)', ur: 'انفرادی چندہ (صدقہ و خیرات)', color: '#0891b2' },
      { id: 'c_other_in', type: 'in', en: 'Other Income', ur: 'دیگر آمدن', color: '#64748b' },
      { id: 'c_electric', type: 'out', en: 'Electricity Bill', ur: 'بجلی کا بل', color: '#f59e0b' },
      { id: 'c_salary', type: 'out', en: 'Salaries (Imam, Muezzin, Staff)', ur: 'تنخواہیں (امام، مؤذن، عملہ)', color: '#dc2626' },
      { id: 'c_maint', type: 'out', en: 'Maintenance & Repairs', ur: 'مرمت و دیکھ بھال', color: '#ea580c' },
      { id: 'c_improve', type: 'out', en: 'New Improvements / Construction', ur: 'نئی تعمیر و بہتری', color: '#7c3aed' },
      { id: 'c_other_out', type: 'out', en: 'Other Expenses', ur: 'دیگر اخراجات', color: '#64748b' },
    ];
  }
  function makeDefaultDB() {
    return {
      v: 1,
      settings: {
        nameEn: 'Masjid', nameUr: 'مسجد', lang: 'ur', openingBalance: 0,
        pinHash: null, pinSalt: null, lastBackup: null, showHijri: false,
      },
      categories: defaultCategories(),
      recurring: [],
      tx: [],
    };
  }

  /* ---------- periods & filters ---------- */
  function resolvePeriod(p, from, to, now) {
    const t = now || today();
    const cur = t.slice(0, 7);
    const y = Number(t.slice(0, 4));
    switch (p) {
      case 'month': return { from: `${cur}-01`, to: monthEnd(cur) };
      case 'lastmonth': { const pm = addMonths(cur, -1); return { from: `${pm}-01`, to: monthEnd(pm) }; }
      case 'year': return { from: `${y}-01-01`, to: `${y}-12-31` };
      case 'lastyear': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
      case 'all': return { from: null, to: null };
      case 'custom': {
        let f = isValidDate(from) ? from : null;
        let e = isValidDate(to) ? to : null;
        if (f && e && f > e) { const x = f; f = e; e = x; }
        return { from: f, to: e };
      }
      default: return { from: `${cur}-01`, to: monthEnd(cur) };
    }
  }
  const inRange = (date, r) => (!r || ((!r.from || date >= r.from) && (!r.to || date <= r.to)));

  function filterTx(db, f, range, catNameFn) {
    const q = (f.q || '').trim().toLowerCase();
    return db.tx
      .filter((x) => inRange(x.date, range))
      .filter((x) => !f.type || f.type === 'all' || x.type === f.type)
      .filter((x) => !f.cat || f.cat === 'all' || x.catId === f.cat)
      .filter((x) => !f.status || f.status === 'all' || x.status === f.status)
      .filter((x) => {
        if (!q) return true;
        const hay = `${x.note || ''} ${x.party || ''} ${catNameFn ? catNameFn(x.catId) : ''} ${x.amount}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (a.date === b.date ? (b.created || 0) - (a.created || 0) : a.date < b.date ? 1 : -1));
  }

  /* ---------- calculations ---------- */
  function sumCents(list) { return list.reduce((s, x) => s + toCents(x.amount), 0); }

  function balanceBefore(db, from) {
    let c = toCents(db.settings.openingBalance || 0);
    for (const x of db.tx) {
      if (x.status !== 'confirmed') continue;
      if (from && x.date >= from) continue;
      c += x.type === 'in' ? toCents(x.amount) : -toCents(x.amount);
    }
    return fromCents(c);
  }

  function summary(db, range) {
    const r = range || { from: null, to: null };
    const opening = r.from ? balanceBefore(db, r.from) : round2(db.settings.openingBalance || 0);
    const inR = db.tx.filter((x) => inRange(x.date, r));
    const conf = inR.filter((x) => x.status === 'confirmed');
    const pend = inR.filter((x) => x.status === 'pending');
    const byCat = { in: {}, out: {} };
    let cin = 0, cout = 0;
    for (const x of conf) {
      const c = toCents(x.amount);
      byCat[x.type][x.catId] = (byCat[x.type][x.catId] || 0) + c;
      if (x.type === 'in') cin += c; else cout += c;
    }
    const catList = (type) => Object.entries(byCat[type])
      .map(([catId, c]) => ({ catId, amount: fromCents(c), pct: (type === 'in' ? cin : cout) ? (c / (type === 'in' ? cin : cout)) * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);
    const pIn = sumCents(pend.filter((x) => x.type === 'in'));
    const pOut = sumCents(pend.filter((x) => x.type === 'out'));
    return {
      opening,
      income: fromCents(cin), expense: fromCents(cout),
      net: fromCents(cin - cout),
      closing: fromCents(toCents(opening) + cin - cout),
      incomeByCat: catList('in'), expenseByCat: catList('out'),
      pendingIn: fromCents(pIn), pendingOut: fromCents(pOut),
      pendingCount: pend.length, confirmedCount: conf.length,
    };
  }

  function balanceNow(db) { return balanceBefore(db, null); }

  function monthsInRange(db, range, now) {
    const t = (now || today()).slice(0, 7);
    let from = range.from ? range.from.slice(0, 7) : null;
    let to = range.to ? range.to.slice(0, 7) : null;
    if (!from) {
      const dates = db.tx.map((x) => x.date).sort();
      from = dates.length ? dates[0].slice(0, 7) : t;
    }
    if (!to) to = t;
    const out = [];
    let m = from, guard = 0;
    while (m <= to && guard++ < 600) { out.push(m); m = addMonths(m, 1); }
    return out;
  }
  function monthly(db, range, now) {
    return monthsInRange(db, range, now).map((m) => {
      const s = summary(db, { from: `${m}-01`, to: monthEnd(m) });
      return { ym: m, income: s.income, expense: s.expense, net: s.net, closing: s.closing, opening: s.opening };
    });
  }

  /* ---------- recurring / automation ---------- */
  // Creates the missing monthly entries for every active template (up to "today").
  function autoPost(db, now) {
    const t = now || today();
    const cur = t.slice(0, 7);
    let created = 0;
    for (const r of db.recurring) {
      if (!r.active) continue;
      r.skip = r.skip || [];
      let m = r.startMonth || cur;
      const last = r.endMonth && r.endMonth < cur ? r.endMonth : cur;
      let guard = 0;
      while (m <= last && guard++ < 240) {
        const date = dateInMonth(m, r.day);
        const exists = db.tx.some((x) => x.recId === r.id && x.recMonth === m);
        if (!exists && !r.skip.includes(m) && date <= t) {
          db.tx.push({
            id: uid(), type: r.type, catId: r.catId, amount: r.amount, date,
            party: r.party || '', note: r.title || '', status: r.autoConfirm ? 'confirmed' : 'pending',
            recId: r.id, recMonth: m, auto: true, created: Date.now() + created, updated: Date.now(),
          });
          created++;
        }
        m = addMonths(m, 1);
      }
    }
    return created;
  }

  /* ---------- validation ---------- */
  function validateTx(input) {
    const errors = [];
    const amount = parseAmount(input.amount);
    if (!(amount > 0) || amount > 9999999999) errors.push('amount');
    if (!isValidDate(input.date)) errors.push('date');
    if (!input.catId) errors.push('cat');
    if (input.type !== 'in' && input.type !== 'out') errors.push('type');
    return { ok: errors.length === 0, errors, amount };
  }
  function findDuplicate(db, t, ignoreId) {
    return db.tx.find((x) => x.id !== ignoreId && x.type === t.type && x.catId === t.catId
      && x.date === t.date && toCents(x.amount) === toCents(t.amount) && (x.party || '') === (t.party || ''));
  }

  function validateImport(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (!obj.settings || !Array.isArray(obj.categories) || !Array.isArray(obj.tx) || !Array.isArray(obj.recurring)) return false;
    const catIds = new Set(obj.categories.map((c) => c.id));
    return obj.tx.every((x) => x && (x.type === 'in' || x.type === 'out') && isValidDate(x.date)
      && typeof x.amount === 'number' && isFinite(x.amount) && catIds.has(x.catId));
  }

  /* ---------- CSV ---------- */
  function csvEscape(v) {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function toCSV(rows) {
    return '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
  }

  root.Core = {
    pad, ymd, today, daysIn, toCents, fromCents, round2, uid, addMonths, monthEnd, dateInMonth,
    lastFriday, isFriday, isValidDate, normDigits, parseAmount, defaultCategories, makeDefaultDB,
    resolvePeriod, inRange, filterTx, sumCents, balanceBefore, balanceNow, summary, monthsInRange,
    monthly, autoPost, validateTx, findDuplicate, validateImport, csvEscape, toCSV,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
