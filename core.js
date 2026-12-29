/* The arithmetic of the app: months, fixed items, maaser, goals, reminders, Excel.
   No screen code here, so the service worker and the tests can load it too. */
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const KINDS = { inc: 'הכנסה', exp: 'הוצאה', maaser: 'מעשרות', sav: 'חיסכון', inv: 'השקעה' };
const CATS = ['אוכל', 'דלק ותחבורה', 'בית', 'ביגוד', 'ילדים', 'חינוך', 'בריאות', 'מתנות', 'בילויים', 'אחר'];

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addM = (m, n) => { const [y, k] = m.split('-').map(Number), t = y * 12 + k - 1 + n; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };
const monthName = m => MONTHS[+m.slice(5, 7) - 1];
const monthFull = m => monthName(m) + ' ' + m.slice(0, 4);
const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
const round = v => Math.round(v * 100) / 100;
const total = l => round(l.reduce((s, x) => s + x.amt, 0));

function blank() {
  return { v: 1, items: [], goals: [], budgets: {}, rates: [{ from: '0000-00', rate: 10 }],
    set: { bills: true, maaser: true, dep: true, budget: true, keep: true, light: false, lock: null }, sent: {}, backup: null };
}

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
/* Every date in month m on which a weekly item falls */
function weekDates(it, m) {
  const out = [], first = new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).getDay();
  for (let d = 1 + (it.week - first + 7) % 7; d <= daysIn(m); d += 7) { const k = m + '-' + pad(d); if (k >= it.start && (!it.end || k <= it.end)) out.push(k); }
  return out;
}
/* Does this item happen in month m? */
function active(it, m) {
  if (it.rep === 'once') return it.date.slice(0, 7) === m;
  if (it.rep === 'week') return weekDates(it, m).length > 0;
  return (!it.from || m >= it.from) && (!it.to || m <= it.to) && (it.when === 'all' || !!it.months[m]);
}
const dateIn = (it, m) => it.rep === 'once' ? it.date : it.rep === 'week' ? weekDates(it, m)[0] : m + '-' + pad(Math.min(it.day, daysIn(m)));
/* A weekly item stands in the month with the sum of all its weeks */
const occ = (S, m) => S.items.filter(it => active(it, m)).map(it => { if (it.rep !== 'week') return it; const n = weekDates(it, m).length; return { ...it, each: it.amt, times: n, amt: round(it.amt * n) }; }).sort((a, b) => dateIn(a, m) < dateIn(b, m) ? -1 : 1);

/* The first month that holds anything */
function firstMonth(S) {
  let f = null;
  for (const it of S.items) {
    const c = it.rep === 'once' ? [it.date.slice(0, 7)] : it.rep === 'week' ? [it.start.slice(0, 7)] : it.when === 'all' ? [it.from] : Object.keys(it.months).filter(m => active(it, m));
    for (const m of c) if (m && (!f || m < f)) f = m;
  }
  return f;
}
const isGiving = it => it.kind === 'maaser' || (it.kind === 'exp' && it.src === 'maaser');
const isSpend = it => it.kind === 'exp' && (!it.src || it.src === 'exp');
const rateIn = (S, m) => S.rates.filter(r => r.from <= m).sort((a, b) => a.from < b.from ? 1 : -1)[0].rate;

function plain(S, m) {
  const o = occ(S, m), inc = total(o.filter(i => i.kind === 'inc'));
  return { list: o, inc, exp: total(o.filter(isSpend)), given: total(o.filter(isGiving)),
    sav: total(o.filter(i => i.kind === 'sav')), inv: total(o.filter(i => i.kind === 'inv')), due: round(inc * rateIn(S, m) / 100) };
}
/* All the numbers of one month. carry = maaser not yet given in earlier months. gift = given beyond the maaser: a donation, paid from the free money. */
function month(S, m) {
  const p = plain(S, m), f = firstMonth(S);
  let carry = 0;
  if (f) for (let k = f; k < m; k = addM(k, 1)) { const q = plain(S, k); carry = Math.max(0, round(carry + q.due - q.given)); }
  const need = round(p.due + carry), gift = Math.max(0, round(p.given - need));
  return { ...p, carry, need, gift, left: Math.max(0, round(need - p.given)), free: round(p.inc - p.exp - p.due - gift - p.sav - p.inv) };
}
/* Everything put into a goal or fund, less what was paid from it, up to month m */
function goalSum(S, g, m) {
  let v = g.open || 0; const f = firstMonth(S);
  if (f) for (let k = f; k <= m; k = addM(k, 1)) for (const it of S.items) {
    if (it.kind === 'sav' && it.goal === g.id && active(it, k)) v += it.amt;
    if (it.kind === 'exp' && it.src === g.id && active(it, k)) v -= it.amt;
  }
  return round(v);
}
function invSum(S, m) {
  let v = 0; const f = firstMonth(S);
  if (f) for (let k = f; k <= m; k = addM(k, 1)) v += total(S.items.filter(i => i.kind === 'inv' && active(i, k)));
  return round(v);
}
/* Changing spending, by category, with its budget */
function cats(S, m) {
  const o = occ(S, m).filter(i => isSpend(i) && i.rep === 'once'), names = new Set([...o.map(i => i.cat || 'אחר'), ...Object.keys(S.budgets)]);
  return [...names].map(n => { const l = o.filter(i => (i.cat || 'אחר') === n), sum = total(l), b = S.budgets[n] || 0; return { name: n, sum, budget: b, pct: b ? Math.round(sum / b * 100) : 0 }; })
    .sort((a, b) => b.sum - a.sum);
}
const hot = (S, m) => cats(S, m).filter(c => c.budget && c.sum >= c.budget * 0.9);

/* What to remind on a given day. Names only, never sums: this text can show on a locked phone. */
function reminders(S, now) {
  const today = ymd(now), m = today.slice(0, 7), out = [], soon = [0, 1, 2].map(n => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)));
  for (const d of soon) for (const it of S.items) {
    const k = d.slice(0, 7);
    if (it.rep === 'week' && S.set.maaser && d === today && weekDates(it, k).includes(d)) out.push({ key: it.id + d, text: 'הנתינה השבועית היום: ' + it.name });
    if (it.rep !== 'fix' || !active(it, k) || dateIn(it, k) !== d) continue;
    const when = d === soon[0] ? 'היום' : d === soon[1] ? 'מחר' : 'בעוד יומיים';
    if (S.set.bills && (it.kind === 'exp' || it.kind === 'maaser')) out.push({ key: it.id + d, text: it.name + ' יורד ' + when });
    if (S.set.dep && (it.kind === 'sav' || it.kind === 'inv') && d === today) out.push({ key: it.id + d, text: 'היום מפקידים: ' + it.name });
  }
  if (S.set.maaser && +today.slice(8) >= daysIn(m) - 1 && month(S, m).left > 0) out.push({ key: 'maaser' + m, text: 'סוף החודש: נשאר מעשר לתת' });
  if (S.set.budget) for (const c of hot(S, m)) out.push({ key: 'b' + c.name + m, budget: true, text: c.name + ': הגעת ל־' + c.pct + '% מהתקציב' });
  const late = backupLate(S, today);
  if (late) out.push({ key: 'keep' + late, backup: true, text: 'עבר חודש בלי גיבוי' });
  return out;
}
/* Once 30 days have passed since the last backup, and again every 30 days after that */
function backupLate(S, today) {
  const from = S.backup || S.born; if (!S.set.keep || !from || !S.items.length) return 0;
  return Math.max(0, Math.floor(Math.round((Date.parse(today) - Date.parse(from)) / 864e5) / 30));
}
/* Which payment falls in month m */
const payNo = (it, m) => { const [a, b] = [it.pay.first, m].map(k => { const [y, n] = k.split('-').map(Number); return y * 12 + n; }); return b - a + 1; };

/* The reminders of the coming days, each at nine in the morning, for the phone app to show by itself */
function upcoming(S, now, days = 45) {
  const out = [], seen = new Set();
  for (let i = 0; i <= days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 9);
    if (at <= now) continue;
    for (const r of reminders(S, at)) if (!r.budget && !seen.has(r.key)) { seen.add(r.key); out.push({ at: +at, key: r.key, text: r.text }); }
  }
  return out;
}

/* Calendar file with the fixed dates, each with an alert */
function calendar(S, now) {
  const m0 = ymd(now).slice(0, 7), esc = t => t.replace(/[\\;,]/g, c => '\\' + c).replace(/\r?\n/g, ' ');
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', ev = [];
  const add = (uid, date, name, days, rule) => ev.push('BEGIN:VEVENT', 'UID:' + uid + '@kupa', 'DTSTAMP:' + stamp, 'DTSTART:' + date.replace(/-/g, '') + 'T090000', 'DURATION:PT15M', ...(rule ? ['RRULE:' + rule] : []), 'SUMMARY:' + esc(name), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(name), 'TRIGGER:-P' + days + 'D', 'END:VALARM', 'END:VEVENT');
  for (const it of S.items) {
    if (it.rep === 'week') {
      let s = null; for (let k = m0, i = 0; i < 3 && !s; i++, k = addM(k, 1)) s = weekDates(it, k).find(d => d >= ymd(now));
      if (s) add(it.id, s, it.name, 0, 'FREQ=WEEKLY' + (it.end ? ';UNTIL=' + it.end.replace(/-/g, '') + 'T235959' : ''));
      continue;
    }
    if (it.rep !== 'fix' || it.kind === 'inc' || (it.to && it.to < m0)) continue;
    const days = it.kind === 'sav' || it.kind === 'inv' ? 0 : 2;
    if (it.when === 'all') {
      const s = it.from && it.from > m0 ? it.from : m0, day = it.day > 28 ? 'BYMONTHDAY=' + Array.from({ length: it.day - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1' : 'BYMONTHDAY=' + it.day;
      add(it.id, dateIn(it, s), it.name, days, 'FREQ=MONTHLY;' + day + (it.to ? ';UNTIL=' + it.to.replace('-', '') + daysIn(it.to) + 'T235959' : ''));
    } else for (const k of Object.keys(it.months)) if (k >= m0 && active(it, k)) add(it.id + k, dateIn(it, k), it.name, days);
  }
  add('maaser', m0 + '-' + daysIn(m0), 'לבדוק כמה מעשר נשאר לתת', 0, 'FREQ=MONTHLY;BYMONTHDAY=-1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kupa//he', ...ev, 'END:VCALENDAR', ''].join('\r\n');
}

/* A real .xlsx, written by hand so nothing has to be downloaded or sent anywhere */
function xlsx(sheets) {
  const x = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => String.fromCharCode(65 + i), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const files = {
    '[Content_Types].xml': H + `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': H + `<Relationships xmlns="${P}relationships"><Relationship Id="r1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': H + `<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': H + `<Relationships xmlns="${P}relationships">${sheets.map((s, i) => `<Relationship Id="r${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rs" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': H + `<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFF2CE79"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3C2315"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = H + `<worksheet xmlns="${M}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.rows[0].map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="18" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, n) => `<row r="${n + 1}">${r.map((v, c) => typeof v === 'number' ? `<c r="${col(c)}${n + 1}" s="2"><v>${v}</v></c>` : `<c r="${col(c)}${n + 1}" t="inlineStr"${n ? '' : ' s="1"'}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  });
  return zip(files);
}
function zip(files) {
  const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const e = new TextEncoder(), parts = [], dir = []; let at = 0;
  const rec = f => { const b = new Uint8Array(f.reduce((s, v) => s + v[0], 0)), d = new DataView(b.buffer); let p = 0; for (const [n, v] of f) { n === 2 ? d.setUint16(p, v, true) : d.setUint32(p, v, true); p += n; } return b; };
  for (const [name, text] of Object.entries(files)) {
    const n = e.encode(name), b = e.encode(text), c = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5821], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    const h = rec([[4, 0x04034b50], ...c]);
    parts.push(h, n, b);
    dir.push(rec([[4, 0x02014b50], [2, 20], ...c, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += h.length + n.length + b.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), k = dir.length / 2;
  const all = [...parts, ...dir, rec([[4, 0x06054b50], [2, 0], [2, 0], [2, k], [2, k], [4, size], [4, at], [2, 0]])];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let p = 0;
  for (const b of all) { out.set(b, p); p += b.length; }
  return out;
}
function book(S, last) {
  const name = s => !s || s === 'exp' ? 'הוצאות' : s === 'maaser' ? 'מעשר' : 'קופה: ' + (S.goals.find(g => g.id === s)?.name || 'נמחקה');
  const a = [['תאריך', 'סוג', 'תיאור', 'סכום', 'קבועה או משתנה', 'קטגוריה', 'יורד מ', 'יעד']], b = [['חודש', 'הכנסות', 'הוצאות', 'מעשר החודש', 'ניתן למעשר', 'מעשר שנשאר', 'תרומות', 'חסכונות', 'השקעות', 'פנוי']];
  const f = firstMonth(S) || last;
  for (const it of S.items) if (it.rep === 'once' && it.date.slice(0, 7) > last) last = it.date.slice(0, 7);
  for (let m = f; m <= last; m = addM(m, 1)) {
    const t = month(S, m);
    for (const i of t.list) for (const day of i.rep === 'week' ? weekDates(i, m) : [dateIn(i, m)]) a.push([day.split('-').reverse().join('/'), KINDS[i.kind], i.name, i.each || i.amt, i.pay ? 'תשלום ' + payNo(i, m) + ' מתוך ' + i.pay.n : i.rep === 'fix' ? 'קבועה' : i.rep === 'week' ? 'שבועית' : 'משתנה', i.kind === 'exp' && i.rep === 'once' ? i.cat || 'אחר' : '', i.kind === 'exp' ? name(i.src) : '', S.goals.find(g => g.id === i.goal)?.name || '']);
    b.push([monthFull(m), t.inc, t.exp, t.due, round(t.given - t.gift), t.left, t.gift, t.sav, t.inv, t.free]);
  }
  return xlsx([{ name: 'תנועות', rows: a }, { name: 'סיכום חודשי', rows: b }]);
}

/* The phone's own storage. kv: the data; rec: receipt photos. */
const DB = {
  open() {
    return this.p ||= new Promise((ok, no) => {
      const r = indexedDB.open('kupa', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('rec'); };
      r.onsuccess = () => { r.result.onclose = () => { this.p = null; }; ok(r.result); };
      r.onerror = () => no(r.error);
    });
  },
  async once(store, mode, f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); },
  /* Phones close or freeze the storage of an app left in the background. Then open it again and retry, and never wait forever. */
  async run(store, mode, f) {
    const go = () => { let k; return Promise.race([this.once(store, mode, f), new Promise((_, no) => { k = setTimeout(() => no(new Error('timeout')), 4000); })]).finally(() => clearTimeout(k)); };
    try { return await go(); } catch (e) { this.p = null; return go(); }
  },
  get(s, k) { return this.run(s, 'readonly', o => o.get(k)); },
  put(s, k, v) { return this.run(s, 'readwrite', o => o.put(v, k)); },
  del(s, k) { return this.run(s, 'readwrite', o => o.delete(k)); },
  clear(s) { return this.run(s, 'readwrite', o => o.clear()); },
  async all(s) { const k = await this.run(s, 'readonly', o => o.getAllKeys()), v = await this.run(s, 'readonly', o => o.getAll()); return Object.fromEntries(k.map((n, i) => [n, v[i]])); }
};
if (typeof module !== 'undefined') module.exports = { blank, active, occ, month, goalSum, invSum, cats, hot, reminders, upcoming, calendar, book, addM, firstMonth };
