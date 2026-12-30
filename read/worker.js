/* Runs beside the screen, so the app stays responsive while a receipt is read */
importScripts('receipt.js', 'tesseract-core-simd-lstm.js');
let ready;
const load = () => ready ||= (async () => {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error('load ' + f); return new Uint8Array(await r.arrayBuffer()); };
  const [wasmBinary, heb, fra] = await Promise.all(['tesseract-core-simd-lstm.wasm', 'heb.traineddata', 'fra.traineddata'].map(get));
  const T = await TesseractCore({ wasmBinary, print() {}, printErr() {} });
  T.FS.writeFile('heb.traineddata', heb); T.FS.writeFile('fra.traineddata', fra);
  const words = new T.TessBaseAPI(), digits = new T.TessBaseAPI();
  if (words.Init(null, 'heb', 1) || digits.Init(null, 'fra', 1)) throw new Error('init');
  digits.SetVariable('tessedit_char_whitelist', '0123456789.,/:-');
  return { T, words, digits };
})().catch(e => { ready = null; throw e; });

function read({ T }, api, g, mode) {
  const head = new TextEncoder().encode(`P5\n${g.w} ${g.h}\n255\n`), f = new Uint8Array(head.length + g.d.length); f.set(head); f.set(g.d, head.length);
  T.FS.writeFile('/input', f); api.SetPageSegMode(mode); api.SetImageFile(); api.Recognize(null);
  const out = api.GetTSVText(0).split('\n').map(l => l.split('\t')).filter(c => c[0] === '5' && c[11] && c[11].trim()).map(c => ({ line: c.slice(2, 5).join('.'), x: +c[6], y: +c[7], w: +c[8], h: +c[9], c: +c[10], t: c[11].trim() }));
  api.Clear(); return out;
}
/* The number part of one line, enlarged */
function strip(g, r) {
  const y0 = Math.max(0, Math.round(Math.min(r.y1, r.y2) - r.hh)), y1 = Math.min(g.h, Math.round(Math.max(r.y1, r.y2) + r.hh)), h = y1 - y0, d = g.d.subarray(y0 * g.w, y1 * g.w); if (h < 8) return null;
  const k = Math.min(3, 52 / r.hh), s = scale({ d, w: g.w, h }, Math.round(g.w * k), Math.round(h * k)), P = 14, W = s.w + 2 * P, H = s.h + 2 * P, o = new Uint8Array(W * H).fill(255); for (let y = 0; y < s.h; y++) o.set(s.d.subarray(y * s.w, (y + 1) * s.w), (y + P) * W + P); return { d: o, w: W, h: H };
}
async function receipt({ rgba, w, h, today, test: e0 }, say) {
  const E = await load(); say('read');
  let g = paper(gray(new Uint8ClampedArray(rgba), w, h)); const long = g.h / g.w, W = Math.round(Math.min(Math.max(1000, 2000 / Math.max(long, 1.1)), 6000 / long)); g = even(scale(g, W, Math.round(W * long)));
  const a0 = lean(g); if (Math.abs(a0) > .008) g = turn(g, a0);
  let a = read(E, E.words, g, 4);
  const sl = rowsOf(a.filter(x => x.c > 20)).filter(r => slope(r)).map(slope).sort((p, q) => p - q), tilt = sl.length ? Math.atan(sl[sl.length >> 1]) : 0;
  if (Math.abs(tilt) > .007) { g = turn(g, tilt); a = read(E, E.words, g, 4); }
  const heb = a.filter(x => isHeb(x.t) && x.c > 15), m = { ...g, d: g.d.slice() };
  const hide = (x, w) => { for (let y = Math.max(0, x.y - 3); y < Math.min(g.h, x.y + x.h + 3); y++) m.d.fill(255, y * g.w + Math.max(0, x.x - 3), y * g.w + Math.min(g.w, x.x + w + 3)); };
  for (const x of a) {
    if (x.t === '₪') { hide(x, x.w); continue; }
    const n = x.t.replace(/[^א-ת]/g, '').length; if (!n || x.c <= 15) continue;
    if (/^ש["'׳״]{0,2}ח$/.test(x.t)) hide(x, Math.min(x.w, x.h * 1.9)); // its box often swallows the first digit of the sum
    else if (x.c >= 25 && n > 1 && (n > 4 || x.w <= n * x.h * 1.15)) hide(x, x.w);
  }
  /* The digits reading gives no real confidence, so a number is kept by its shape */
  const nums = l => l.flatMap(x => x.t.replace(/(\d\d:\d\d)(?=\d)/g, '$1 ').replace(/(\d{4})(?=\d\d:)/g, '$1 ').split(' ').map((t, k) => ({ ...x, t, x: x.x + k }))).filter(x => /\d/.test(x.t) && (x.c > 30 || /^[.,-]?(\d{1,3}([.,]\d{3})*|\d{1,6})([.,]\d{2})?[.,-]?$|^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(x.t)));
  say('sums');
  const views = [11, 6].map(mode => join(heb, nums(read(E, E.digits, m, mode))));
  const votes = new Map(), vote = (v, wt, who, exact) => { const o = votes.get(v) || { v, wt: 0, who: new Set(), exact: false, seen: 0 }; o.wt = Math.max(o.wt, wt); o.who.add(who); o.exact ||= exact; votes.set(v, o); };
  const best = l => { const s = sums(l), e = s.filter(x => x.exact); return (e.length ? e : s).sort((p, q) => q.v - p.v)[0]; };
  views.forEach((lines, i) => lines.forEach((l, j) => { const wt = weight(l.words); if (!wt) return; let s = best(l.nums), t = wt; if (!s && lines[j + 1] && !lines[j + 1].words) { s = best(lines[j + 1].nums); t = wt - 1; } if (s) vote(s.v, t, i, s.exact); }));
  for (const l of views[0].filter(l => weight(l.words) >= 4).sort((p, q) => weight(q.words) - weight(p.words)).slice(0, 4)) { const s = strip(m, l.row), r = s && best(nums(read(E, E.digits, s, 7)).sort((p, q) => q.x - p.x).map(x => x.t)); if (r) vote(r.v, weight(l.words), 2, r.exact); }
  for (const o of votes.values()) o.seen = Math.max(...views.map(ls => ls.filter(l => sums(l.nums).some(s => s.v === o.v)).length));
  const score = o => o.wt * 2 + o.who.size * 3 + (o.exact ? 2 : 0) + Math.min(2, o.seen), top = [...votes.values()].sort((p, q) => score(q) - score(p)), one = top[0];
  let amt = one ? one.v : 0, sure = !!one && one.wt >= 4 && one.who.size >= 2 && (one.who.size === 3 || one.seen > 1) && !top.slice(1).some(o => o.wt >= one.wt && o.who.size >= 2);
  if (!one) amt = Math.max(0, ...views.flatMap(ls => ls.flatMap(l => sums(l.nums).filter(s => s.exact).map(s => s.v))));
  /* Two checks against the rest of the paper. A stray stroke beside the sum adds a digit in front: 1177.27 where 177.27 is written elsewhere.
     And cash less change is the sum. */
  const all = views.flatMap(ls => ls.flatMap(l => sums(l.nums).filter(s => s.exact).map(s => s.v))), txt = v => v.toFixed(2), less = all.find(v => v > 1 && txt(amt).slice(1) === txt(v));
  if (less) { amt = less; sure = false; }
  const cents = all.map(v => Math.round(v * 100)), paid = views.flatMap(ls => ls.filter(l => /מזומן/.test(l.words)).flatMap(l => sums(l.nums).map(s => s.v)));
  if (paid.length) { const c = Math.round(Math.max(...paid) * 100), fits = v => cents.includes(c - Math.round(v * 100)); if (amt && fits(amt)) sure = sure || !!one; else if (Math.max(...paid) < amt) sure = false; }
  if (!one) { const pair = all.find(v => all.some(b => b > v && b % 10 === 0 && cents.includes(Math.round((b - v) * 100)) && b - v < v)); if (pair) amt = pair; }
  const x = meaning(views[0], today), y = meaning(views[1], today);
  return { amt, sure, shop: x.shop, cat: x.cat, date: x.date || y.date, words: heb.length, ...(e0 ? { lines: views[0].map(l => l.words + ' | ' + l.nums.join(' ')), top: top.slice(0, 4).map(o => [o.v, o.wt, o.who.size, o.seen]) } : {}) };
}
let line = Promise.resolve();
onmessage = e => { line = line.then(() => receipt(e.data, step => postMessage({ id: e.data.id, step }))).then(r => postMessage({ id: e.data.id, ok: r }), x => postMessage({ id: e.data.id, bad: String(x && x.message || x) })); };
