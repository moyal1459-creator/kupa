/* Reads a receipt on the phone itself. Nothing is sent anywhere.
   Two readings of one picture: words with the Hebrew data, numbers with the French data (small, and good at digits). */

/* ---------- picture: one byte a dot ---------- */
const gray = (rgba, w, h) => { const d = new Uint8Array(w * h); for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return { d, w, h }; };
function scale(g, W, H) {
  const d = new Uint8Array(W * H), sx = g.w / W, sy = g.h / H;
  if (sx > 1.4) { for (let y = 0; y < H; y++) { const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.min(g.h, Math.floor((y + 1) * sy))); for (let x = 0; x < W; x++) { const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.min(g.w, Math.floor((x + 1) * sx))); let s = 0; for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) s += g.d[v * g.w + u]; d[y * W + x] = s / ((y1 - y0) * (x1 - x0)); } } return { d, w: W, h: H }; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = dot(g, (x + .5) * sx - .5, (y + .5) * sy - .5);
  return { d, w: W, h: H };
}
function dot(g, x, y) { x = Math.max(0, Math.min(g.w - 1.001, x)); y = Math.max(0, Math.min(g.h - 1.001, y)); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = b * g.w + a; return (g.d[i] * (1 - u) + g.d[i + 1] * u) * (1 - v) + (g.d[i + g.w] * (1 - u) + g.d[i + g.w + 1] * u) * v; }
function blur(src, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; const k = y * w; for (let x = -r; x <= r; x++) s += src[k + Math.max(0, Math.min(w - 1, x))]; for (let x = 0; x < w; x++) { t[k + x] = s / n; s += src[k + Math.min(w - 1, x + r + 1)] - src[k + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.max(0, Math.min(h - 1, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}
/* The bright sheet of paper, without the table around it */
function paper(g) {
  const W = 240, H = Math.max(8, Math.round(240 * g.h / g.w)), s = scale(g, W, H), b = blur(s.d, W, H, 4), his = new Array(256).fill(0); for (const v of b) his[v | 0]++;
  let sum = 0, tot = W * H; his.forEach((n, i) => sum += n * i); let sb = 0, wb = 0, best = 0, cut = 0;
  for (let i = 0; i < 256; i++) { wb += his[i]; if (!wb || wb === tot) continue; sb += i * his[i]; const m = sb / wb - (sum - sb) / (tot - wb), v = wb * (tot - wb) * m * m; if (v > best) { best = v; cut = i; } }
  const on = Uint8Array.from(b, v => v > cut ? 1 : 0), all = on.reduce((a, v) => a + v, 0); if (all > tot * .92) return g;
  let big = 0, box = null; const q = new Int32Array(tot);
  for (let i = 0; i < tot; i++) if (on[i] === 1) { let a = 0, z = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; q[z++] = i; on[i] = 2; while (a < z) { const p = q[a++], x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && on[p - 1] === 1) { on[p - 1] = 2; q[z++] = p - 1; } if (x < W - 1 && on[p + 1] === 1) { on[p + 1] = 2; q[z++] = p + 1; } if (y && on[p - W] === 1) { on[p - W] = 2; q[z++] = p - W; } if (y < H - 1 && on[p + W] === 1) { on[p + W] = 2; q[z++] = p + W; } } if (z > big) { big = z; box = [x0, y0, x1 + 1, y1 + 1]; } }
  if (!box || big < tot * .08) return g;
  const k = g.w / W, x0 = Math.max(0, Math.floor(box[0] * k)), y0 = Math.max(0, Math.floor(box[1] * k)), x1 = Math.min(g.w, Math.ceil(box[2] * k)), y1 = Math.min(g.h, Math.ceil(box[3] * k)), w = x1 - x0, h = y1 - y0, d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) d.set(g.d.subarray((y + y0) * g.w + x0, (y + y0) * g.w + x1), y * w); return { d, w, h };
}
/* Even light, white paper, dark letters; also turns white-on-dark screens around */
function even(g) {
  const s = blur(g.d, g.w, g.h, 3), k = 8, W = Math.ceil(g.w / k), H = Math.ceil(g.h / k), top = new Float32Array(W * H);
  let mean = 0; for (let i = 0; i < g.d.length; i += 97) mean += g.d[i]; mean /= Math.ceil(g.d.length / 97); const flip = mean < 95;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const v = flip ? 255 - s[y * g.w + x] : s[y * g.w + x], i = ((y / k) | 0) * W + ((x / k) | 0); if (v > top[i]) top[i] = v; }
  const wide = new Float32Array(W * H), R = 4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 0; for (let v = Math.max(0, y - R); v <= Math.min(H - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(W - 1, x + R); u++) if (top[v * W + u] > m) m = top[v * W + u]; wide[y * W + x] = m; }
  const b = blur(wide, W, H, 4), d = new Uint8Array(g.d.length);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const i = y * g.w + x, v = flip ? 255 - g.d[i] : g.d[i]; d[i] = Math.max(0, Math.min(255, (v / Math.max(1, b[((y / k) | 0) * W + ((x / k) | 0)]) - .35) / .55 * 255)); }
  return { d, w: g.w, h: g.h };
}
function turn(g, a) { const c = Math.cos(a), s = Math.sin(a), d = new Uint8Array(g.d.length), X = g.w / 2, Y = g.h / 2; for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const u = c * (x - X) - s * (y - Y) + X, v = s * (x - X) + c * (y - Y) + Y; d[y * g.w + x] = u < 0 || v < 0 || u >= g.w || v >= g.h ? 255 : dot(g, u, v); } return { d, w: g.w, h: g.h }; }

/* How crooked the lines are: turned right, dark rows and empty rows stand furthest apart */
function lean(g) {
  const W = 420, H = Math.max(40, Math.round(W * g.h / g.w)), s = scale(g, W, H), X = [], Y = []; for (let y = 4; y < H - 4; y++) for (let x = 12; x < W - 12; x++) if (s.d[y * W + x] < 150) { X.push(x - W / 2); Y.push(y); }
  if (X.length < 200) return 0; const step = Math.max(1, Math.floor(X.length / 30000));
  const mark = a => { const t = Math.tan(a), b = new Float32Array(H + W); for (let i = 0; i < X.length; i += step) b[Math.round(Y[i] - t * X[i]) + (W >> 1)]++; let v = 0; for (let i = 1; i < b.length; i++) { const e = b[i] - b[i - 1]; v += e * e; } return v; };
  let best = 0, top = mark(0) * 1.03; for (let a = -.21; a <= .21; a += .0087) { const v = mark(a); if (v > top) { top = v; best = a; } } return best;
}

/* ---------- joining the two readings by place ---------- */
const isHeb = t => /[א-ת]/.test(t);
function rowsOf(heb) {
  const m = new Map(); for (const w of heb) (m.get(w.line) || m.set(w.line, []).get(w.line)).push(w);
  return [...m.values()].map(l => { l.sort((a, b) => a.x - b.x); const a = l[0], b = l[l.length - 1], hh = l.map(w => w.h).sort((p, q) => p - q)[l.length >> 1]; return { w: l, d: [], hh, x1: a.x, x2: b.x + b.w, y1: a.y + a.h / 2, y2: b.y + b.h / 2 }; });
}
const slope = r => r.x2 - r.x1 > 200 && r.w.length > 1 ? (r.y2 - r.y1) / (r.x2 - r.x1) : 0;
const midAt = (r, x) => r.y1 + slope(r) * (x - r.x1);
function join(heb, dig) {
  const rows = rowsOf(heb), lone = [];
  for (const d of dig) { const cx = d.x + d.w / 2, cy = d.y + d.h / 2; let b = null, e = 1e9; for (const r of rows) { const v = Math.abs(midAt(r, cx) - cy); if (v < e) { e = v; b = r; } } if (b && e < Math.max(b.hh, d.h) * .7) b.d.push(d); else { const l = lone.find(l => Math.abs(l.y - cy) < d.h * .6); l ? l.d.push(d) : lone.push({ y: cy, w: [], d: [d] }); } }
  return [...rows.map(r => ({ y: (r.y1 + r.y2) / 2, ...r })), ...lone].sort((a, b) => a.y - b.y).map(r => ({ row: r, words: [...r.w].sort((a, b) => b.x - a.x).map(w => w.t).join(' '), nums: [...r.d].sort((a, b) => b.x - a.x).map(w => w.t) }));
}

/* ---------- meaning ---------- */
const SHOPS = [
  ['אוכל', /סופר(?!\s?פארם)|מרקט|שופרסל|רמי לוי|יוחננוף|ויקטורי|אושר עד|יינות ביתן|קרפור|טיב טעם|מכולת|מאפי|קונדיטורי|פיצ|מסעד|קפה|בשר|אטליז|ירקות|פלאפל|שווארמה|בורגר|נתיב החסד|ברכל|חלב/],
  ['דלק ותחבורה', /דלק|^פז|סונול|דור אלון|בנזין|סולר|אוקטן|תדלוק|חני[יו]ן|חניה|רכבת|אגד|מונית|מוסך|צמיג/],
  ['בריאות', /פארם|מרקחת|תרופ|כללית|מכבי|מאוחדת|לאומית|אופטיק|מרפא|רופא/],
  ['ביגוד', /אופנ[הת]|ביגוד|נעלי|הלבש|קסטרו|פוקס|חולצ|מכנס|בגדי/],
  ['בית', /חומרי בניין|אייס|הום סנטר|איקאה|רהיט|כלי בית|חשמל|אינסטל|ריהוט|מחסני/],
  ['חינוך', /ספרים|סטימצקי|ישיב|תלמוד|לימוד|חוג|קייטנ/], ['ילדים', /צעצוע|תינוק|שילב/], ['בילויים', /קולנוע|סינמה|מלון|אטרקצי/], ['מתנות', /מתנות|פרחים/]];
const MON = ['ינואר', 'פברואר', 'מר[ץס]', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
/* The sums in one reading of a line. exact: written with agorot */
function sums(list) {
  const out = [];
  for (let t of list) {
    if (/\d[./-]\d{1,2}[./-]\d|:/.test(t)) continue; t = t.replace(/^[.,/-]+|[.,/-]+$/g, '');
    let m; if ((m = t.match(/^(\d{1,3}(?:[.,]\d{3})+|\d{1,6})[.,](\d{2})$/))) out.push({ v: +(m[1].replace(/[.,]/g, '') + '.' + m[2]), exact: true });
    else if ((m = t.match(/^(\d{1,3}(?:,\d{3})+|\d{1,5})$/))) out.push({ v: +m[1].replace(/,/g, ''), exact: false });
  }
  return out.filter(x => x.v > 0 && x.v < 200000);
}
const bare = t => t.replace(/["'׳״`*:.,]/g, '').replace(/\s+/g, ' ');
/* How strongly a line says "this is what was paid" */
function weight(words) {
  const k = bare(words), tot = /(^| )ס[הח]י{0,2}\s?[כב]( |$)|סך הכל/.test(k), pay = /לתשלום|שולם|לחיוב|סכום העסקה|סכום עסקה|סכום העברה/.test(k), sum = /סכום|אשראי|ויזה|מסטרקרד/.test(k);
  if (/ביניים|לפני|ללא|פריטים|כמות|הנחה|הנחת|חסכת|נקודות|עודף|מסתיים|יתרה/.test(k) || (/מעמ/.test(k) && !/כולל/.test(k)) || /חייב|פטור/.test(k)) return 0;
  return tot && pay ? 6 : pay ? 5 : tot ? 4 : sum ? 2 : 0;
}
function dateOf(lines, today) {
  const lim = Date.parse(today) + 864e5, ok = (y, m, d) => { if (y < 100) y += 2000; const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = Date.parse(s); return m >= 1 && m <= 12 && d >= 1 && d <= 31 && t <= lim && t > lim - 1100 * 864e5 ? s : null; };
  for (const l of lines) {
    const n = l.nums.join(' ');
    for (const m of n.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) { const s = ok(+m[3], +m[2], +m[1]); if (s) return s; }
    const i = MON.findIndex(x => new RegExp(x).test(l.words));
    if (i >= 0) { const v = n.match(/\d+/g) || [], y = v.find(x => /^20\d\d$/.test(x)) || today.slice(0, 4), d = v.find(x => +x >= 1 && +x <= 31), s = d && ok(+y, i + 1, +d); if (s) return s; }
  }
  return null;
}
function meaning(lines, today) {
  const words = lines.map(l => l.words), clean = words.slice(0, 8).map(w => w.replace(/[^א-ת"'\s-]/g, ' ').replace(/\s+/g, ' ').trim());
  const paidTo = clean.map(w => w.match(/(?:שולם|הועבר|תשלום|העברה) (?:אל|ל)\s?(.{3,})/)).find(Boolean);
  const shop = paidTo ? paidTo[1] : clean.find(l => (l.match(/[א-ת]/g) || []).length >= 4 && !/חשבונית|קבלה|מספר|עוסק|טלפון|רחוב|תאריך|שעה|ברוכים|מקור|העתק|העבר|פרטי|בוצע|אישור|שלום|לכבוד/.test(l)) || '';
  const find = t => (SHOPS.find(([, r]) => r.test(t)) || [])[0];
  return { shop: shop.slice(0, 40), cat: find(shop) || find(words.join('\n')) || 'אחר', date: dateOf(lines, today) };
}
if (typeof module !== 'undefined') module.exports = { sums, weight, meaning, dateOf, join };
