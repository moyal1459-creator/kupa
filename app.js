'use strict';
const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const money = v => (v < 0 ? '\u200e−' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }) + ' ₪';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = t => { const v = parseFloat(String(t).replace(/[^\d.]/g, '')); return isFinite(v) ? round(v) : 0; };
const now = () => ymd(new Date()), cur = () => now().slice(0, 7);

let S = blank(), M = cur(), F = null, G = null, CAT = null, PIN = '', locked = false, tries = 0, waitTill = 0, storeOK = true, saver = null, hidden = 0, half = true, Q = { text: '', kind: '' }, Q2 = [], RCAT = '', busy = false;

/* Inside the Android app the phone answers here: reminders on time, fingerprint, saving files */
const PH = window.Phone || null, asked = {};
window.phoneBack = (what, value) => { const f = asked[what]; delete asked[what]; if (f) f(value); };
const phone = (what, start) => new Promise(ok => { asked[what]?.(false); asked[what] = ok; start(); });
const plan = () => { if (PH) PH.schedule(JSON.stringify(upcoming(S, new Date()))); };

/* ---------- pieces ---------- */
const P = {
  next: 'M15 5l-7 7 7 7', prev: 'M9 5l7 7-7 7', x: 'M6 6l12 12M18 6L6 18', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', inc: 'M12 4v11M7 10l5 5 5-5M5 20h14', exp: 'M12 15V4M7 9l5-5 5 5M5 20h14',
  maaser: 'M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z', save: 'M5 20v-6M12 20V9M19 20V4', find: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20', more: 'M4 7h16M4 12h16M4 17h16', cam: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  phone: 'M7 3h10v18H7zM11 18h2', slip: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4', del: 'M9 5h12v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5', finger: 'M7 19c1-2 1.500-4 1.500-7a3.500 3.500 0 0 1 7 0c0 3-.3 5.500-1.300 8M12 12c0 4-.6 6.500-2 9M5 15c.5-1 .5-2 .5-3a6.500 6.500 0 0 1 13 0c0 2 0 4-.5 6'
};
const svg = (n, s = 22) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const act = (a, v) => `data-a="${a}"${v === undefined ? '' : ` data-v="${esc(v)}"`}`;
const months = () => `<div class="row"><button class="ic" ${act('m', -1)} aria-label="החודש הקודם">${svg('prev')}</button><button class="month" ${act('m', 0)} aria-label="${monthFull(M)}, חזרה לחודש הנוכחי">${monthFull(M)}</button><button class="ic" ${act('m', 1)} aria-label="החודש הבא">${svg('next')}</button></div>`;
const hero = (t, v, sub, mid = 1) => `<div class="hero"><h1>${t}</h1><div class="n big ${mid ? 'mid' : ''} ${v < 0 ? 'bad' : ''}">${money(v)}</div><div class="soft">${sub}</div></div>`;
const title = (t, back) => `<div class="row"><h1 style="font-size:29px">${t}</h1><button class="ic" ${act('go', back)} aria-label="סגירה">${svg('x', 24)}</button></div>`;
const head = (t, v) => `<div class="row head"><h2>${t}</h2>${v === undefined ? '' : `<span class="n">${money(v)}</span>`}</div>`;
const srcName = s => s === 'maaser' ? 'מהמעשר' : !s || s === 'exp' ? '' : 'מקופת ' + (S.goals.find(g => g.id === s)?.name || 'קופה שנמחקה');
function sub(it) {
  const d = dateIn(it, M), a = [];
  if (it.rep === 'week') a.push('בכל יום ' + DAYS[it.week] + ', ' + money(it.each), it.times === 1 ? 'פעם אחת החודש' : it.times + ' פעמים החודש');
  else if (it.pay) a.push('תשלום ' + payNo(it, M) + ' מתוך ' + it.pay.n, 'ב־' + +d.slice(8) + ' לחודש');
  else if (it.rep === 'fix') {
    a.push('ב־' + +d.slice(8) + ' לחודש');
    if (it.when === 'months') { const k = Object.keys(it.months).filter(m => active(it, m)).sort(); a.push('עד ' + monthFull(k[k.length - 1])); }
    else if (it.to) a.push('עד ' + monthFull(it.to));
  } else a.push(+d.slice(8) + ' ב' + monthName(d));
  if (it.kind === 'exp' && srcName(it.src)) a.push(srcName(it.src));
  if (it.goal) a.push(S.goals.find(g => g.id === it.goal)?.name || '');
  if (it.rec) a.push('עם קבלה');
  return a.filter(Boolean).join(', ');
}
const item = it => `<button class="row item" ${act('edit', it.id)}><span class="t"><span>${esc(it.name)}</span><span class="soft small">${esc(sub(it))}</span></span><span class="n">${money(it.amt)}</span></button>`;
const group = (t, l, empty) => `<section>${head(t, total(l))}<div class="list">${l.map(item).join('') || `<p class="soft" style="margin:0;padding-top:14px">${empty}</p>`}</div></section>`;
const track = (p, c, k = '') => `<div class="track ${k}"><i style="--w:${Math.max(0, Math.min(100, p))}%;background:${c}"></i></div>`;
const seg = (l, on, a, name) => `<div class="seg" role="group" aria-label="${name}">${l.map(([v, t]) => `<button ${act(a, v)} aria-pressed="${v === on}">${esc(t)}</button>`).join('')}</div>`;
const addBtn = (t, k) => `<button class="btn end" ${act('add', k)}>${t}</button>`;

/* ---------- screens ---------- */
const V = {
  home() {
    const t = month(S, M), over = t.exp + t.due + t.gift + t.sav + t.inv, parts = [['exp', t.exp], ['maaser', t.due], ['gift', t.gift], ['sav', t.sav], ['inv', t.inv], ['gold', Math.max(0, t.free)]].filter(p => p[1] > 0), pct = v => Math.round(v / (over + Math.max(0, t.free)) * 100);
    const names = { exp: 'הוצאות', maaser: 'מעשרות', gift: 'תרומות', sav: 'חסכונות', inv: 'השקעות', gold: 'פנוי' }, line = (go, c, n, v) => `<button class="row item" ${act('go', go)}><span class="chip" style="background:var(--${c})"></span><span class="t" style="font-size:18px">${n}</span><span class="n" style="font-size:23px">${money(v)}</span></button>`;
    const list = M === cur() ? reminders(S, new Date()) : [];
    return months() + `<div class="tophero"><button class="mini" ${act('find')}><span>${svg('find', 16)}חיפוש</span></button>` + hero(t.free < 0 ? 'החודש יצא יותר ממה שנכנס' : 'נשאר לך פנוי החודש', t.free, `מתוך ${money(t.inc)} שנכנסו`, 0) + '</div>' +
      (parts.length ? `<div class="ingot" role="img" aria-label="${parts.map(p => names[p[0]] + ' ' + pct(p[1]) + ' אחוז').join(', ')}">${parts.map(([c, v]) => `<i style="--v:${v};background:${c === 'gold' ? 'var(--free)' : `var(--${c})`}"></i>`).join('')}</div>`
        : `<div class="ingot empty"></div><p class="soft" style="margin:0">הפס יתמלא ויראה לאן הולך הכסף אחרי שתוסיף את ההכנסה הראשונה.</p>`) +
      list.map(r => r.backup ? `<button class="slim" ${act('backup')}><span>${svg('bell', 15)}עבר חודש בלי גיבוי<b>לגיבוי</b></span></button>` : `<div class="panel warn">${svg('bell')}<span>${esc(r.text)}</span></div>`).join('') +
      `<div class="list">${line('exp', 'exp', 'הוצאות', t.exp)}${line('maaser', 'maaser', 'מעשרות', t.due)}${t.gift ? line('maaser', 'gift', 'תרומות', t.gift) : ''}${line('save', 'sav', 'חסכונות', t.sav)}${line('save', 'inv', 'השקעות', t.inv)}</div>
      <div class="panel duo"><button ${act('go', 'inc')}><span class="soft small">הכנסות קבועות</span><span class="n">${money(total(t.list.filter(i => i.kind === 'inc' && i.rep === 'fix')))}</span></button><button ${act('go', 'inc')}><span class="soft small">הכנסות משתנות</span><span class="n">${money(total(t.list.filter(i => i.kind === 'inc' && i.rep === 'once')))}</span></button></div>` + addBtn('הוספת תנועה', S.items.length ? 'exp' : 'inc');
  },
  inc() {
    const l = occ(S, M).filter(i => i.kind === 'inc');
    return months() + hero('הכנסות', total(l), 'קבועות ומשתנות יחד') + group('הכנסות קבועות', l.filter(i => i.rep === 'fix'), 'משכורת, קצבה, שכר דירה. מוסיפים פעם אחת והן נרשמות בכל חודש.') + group('הכנסות משתנות', l.filter(i => i.rep === 'once'), 'עבודה חד־פעמית, מכירה או מתנה.') + addBtn('הוספת הכנסה', 'inc');
  },
  exp() {
    const t = month(S, M), l = t.list.filter(i => i.kind === 'exp'), mine = l.filter(isSpend), other = l.filter(i => !isSpend(i)), c = cats(S, M);
    return months() + `<div class="tophero"><button class="mini" ${act('go', 'recs')}><span>${svg('slip', 16)}קבלות</span></button>` + hero('הוצאות', t.exp, t.inc ? Math.round(t.exp / t.inc * 100) + '% מההכנסות' : 'עוד לא נרשמו הכנסות החודש') + '</div>' +
      (S.set.budget ? hot(S, M).map(h => `<button class="panel warn" ${act('cat', h.name)}>${svg('bell')}<span>${esc(h.name)}: ${h.pct > 100 ? 'עברת את התקציב' : 'ניצלת ' + h.pct + '% מהתקציב'}</span></button>`).join('') : '') +
      group('הוצאות קבועות', mine.filter(i => i.rep === 'fix'), 'משכנתה, ביטוח, חשמל. אפשר גם רק לחודשים מסוימים.') +
      `<section>${head('הוצאות משתנות', total(mine.filter(i => i.rep === 'once')))}<div class="list">${c.map(k => `<button class="row item" ${act('cat', k.name)}><span class="t"><span>${esc(k.name)}</span><span class="soft small">${k.budget ? (k.sum > k.budget ? 'מעל התקציב ב־' + money(round(k.sum - k.budget)) : 'נשארו ' + money(round(k.budget - k.sum)) + ' בתקציב') : 'בלי תקציב'}</span></span><span class="n">${money(k.sum)}</span></button>`).join('') || '<p class="soft" style="margin:0;padding-top:14px">קניות, דלק, בגדים. לכל סוג אפשר לקבוע תקציב.</p>'}</div></section>` +
      (other.length ? `<section>${head('לא נספר בהוצאות החודש')}<div class="list">${other.map(item).join('')}</div></section>` : '') + addBtn('הוספת הוצאה', 'exp');
  },
  cat() {
    if (!CAT) return V.exp();
    const l = occ(S, M).filter(i => isSpend(i) && i.rep === 'once' && (i.cat || 'אחר') === CAT), b = S.budgets[CAT] || 0, s = total(l);
    return title(esc(CAT), 'exp') + `<div class="hero"><div class="n big mid">${money(s)}</div><div class="soft">${b ? 'מתוך תקציב של ' + money(b) + ' ל' + monthName(M) : monthFull(M)}</div></div>` + (b ? track(s / b * 100, s >= b * .9 ? 'var(--exp)' : 'var(--gold)') : '') +
      `<label for="bud">תקציב לחודש, בשקלים<input id="bud" inputmode="decimal" value="${b || ''}" placeholder="בלי תקציב"></label><button class="btn line" ${act('budget')}>שמירת התקציב</button>` +
      `<section>${head('תנועות')}<div class="list">${l.map(item).join('') || '<p class="soft">אין תנועות בחודש הזה.</p>'}</div></section>` + addBtn('הוספת הוצאה', 'exp');
  },
  maaser() {
    const t = month(S, M), r = rateIn(S, M), l = t.list.filter(isGiving);
    const s = t.gift ? `נתת את כל המעשר, ${money(t.need)}` : `נתת ${money(t.given)} מתוך ${money(t.need)}` + (t.carry > 0 ? `, כולל ${money(t.carry)} שעברו מחודשים קודמים` : '');
    return months() + hero('נשאר לתת', t.left, s) + track(t.need > 0 ? t.given / t.need * 100 : t.given || t.due ? 100 : 0, 'var(--maaser)', 'tall') + seg([[10, 'מעשר 10%'], [20, 'חומש 20%']], r, 'rate', 'שיעור ההפרשה') + (t.gift ? `<div class="panel row"><span class="chip" style="background:var(--gift)"></span><span style="flex:1"><span style="display:block;font-size:19px">תרומה</span><span class="soft small">מה שנתת מעבר למעשר. יורד מהכסף הפנוי</span></span><span class="n" style="font-size:23px">${money(t.gift)}</span></div>` : '') + group('למי נתת', l, 'כאן יופיעו הנתינות שלך, וגם תרומות קבועות שיורדות מהמעשר.') + addBtn('הוספת נתינה', 'maaser');
  },
  save() {
    const t = month(S, M), g = S.goals.filter(g => g.kind === 'sav'), sav = t.list.filter(i => i.kind === 'sav'), inv = t.list.filter(i => i.kind === 'inv'), all = invSum(S, M);
    return months() + hero('הפקדות החודש', round(t.sav + t.inv), 'חסכונות והשקעות יחד') +
      `<section>${head('יעדי חיסכון')}<div class="list">${g.map(goalRow).join('')}<button class="row" style="color:var(--gold);font-weight:600" ${act('goal', 'sav')}>פתיחת יעד חדש</button></div></section>` +
      group('הפקדות לחיסכון', sav, 'אין הפקדות בחודש הזה.') + `<div>${group('השקעות', inv, 'קרן השתלמות, קופת גמל, תיק השקעות.')}${all ? `<div class="soft small">הופקדו עד היום ${money(all)}, בלי רווחים והפסדים</div>` : ''}</div>` + addBtn('הוספת הפקדה', 'sav');
  },
  funds() {
    const g = S.goals.filter(g => g.kind === 'fund'), s = round(g.reduce((a, x) => a + goalSum(S, x, M), 0));
    return title('קופות לחגים ולאירועים', 'more') + `<div class="hero"><div class="n big mid">${money(s)}</div><div class="soft">נצבר בכל הקופות</div></div>` +
      (g.map(x => { const v = goalSum(S, x, M), l = round(x.target - v); return `<button class="panel" style="display:flex;flex-direction:column;gap:10px;width:100%" ${act('goaledit', x.id)}><span class="row" style="width:100%"><span class="n" style="font-size:23px;white-space:normal">${esc(x.name)}</span><span class="n" style="font-size:22px;color:var(--gold)">${money(v)}</span></span>${track(v / x.target * 100, 'var(--gold)').replace('class="track', 'style="width:100%" class="track')}<span class="row soft small" style="width:100%"><span>יעד ${money(x.target)}</span><span>${l > 0 ? 'נשארו ' + money(l) : 'היעד הושג'}</span></span></button>`; }).join('') || '<p class="soft" style="margin:0">פותחים קופה לפסח, לבר מצווה או לכל אירוע, ומפקידים אליה מעט בכל חודש. כשמגיע הזמן, רושמים את ההוצאות כיורדות מהקופה והן לא מכבידות על החודש.</p>') +
      `<div class="end" style="display:grid;gap:12px">${g.length ? `<button class="btn" ${act('add', 'fund')}>הפקדה לקופה</button>` : ''}<button class="btn ${g.length ? 'line' : ''}" ${act('goal', 'fund')}>פתיחת קופה</button></div>`;
  },
  recs() {
    const all = S.items.filter(i => i.rec).sort((x, y) => x.date < y.date ? 1 : -1), kindOf = i => i.kind === 'exp' && isSpend(i) ? i.cat || 'אחר' : KINDS[i.kind], cs = [...new Set(all.map(kindOf))];
    if (RCAT && !cs.includes(RCAT)) RCAT = '';
    const by = new Map(); for (const i of all) if (!RCAT || kindOf(i) === RCAT) { const m = i.date.slice(0, 7); (by.get(m) || by.set(m, []).get(m)).push(i); }
    return title('קטלוג קבלות', 'exp') + `<div class="pair"><button class="btn" ${act('shoot')}>${svg('cam')}צילום קבלה</button><button class="btn line" ${act('choose')}>${svg('phone')}קבלה מהטלפון</button></div>${INPUTS}` +
      (cs.length > 1 ? `<div class="kinds" role="group" aria-label="סוג">${['', ...cs].map(c => `<button ${act('rcat', c)} aria-pressed="${c === RCAT}">${esc(c || 'הכול')}</button>`).join('')}</div>` : '') +
      ([...by].map(([m, l]) => `<section>${head(monthFull(m), total(l))}<div class="grid">${l.map(i => `<button class="rc" ${act('found', i.id)}><span class="im" data-rec="${esc(i.id)}"></span><span class="d"><span>${esc(i.name)}</span><span class="n">${money(i.amt)}</span><span class="soft small">${+i.date.slice(8)} ב${monthName(i.date)}, ${esc(kindOf(i))}</span></span></button>`).join('')}</div></section>`).join('') ||
        `<div class="blank">${svg('slip', 54)}<p>מצלמים קבלה, או בוחרים צילום מסך או PDF מהטלפון. האפליקציה קוראת את הסכום, החנות והתאריך, ואתה רק מאשר.</p><p class="small">הקריאה נעשית בטלפון. הקבלות לא נשלחות לשום מקום.</p></div>`);
  },
  scan() {
    const r = Q2[0]; if (!r) return V.recs();
    const top = title(r.st === 'work' ? 'קורא את הקבלה' : 'הקבלה נקראה', 'recs').replace(act('go', 'recs'), act('dropall')) + (Q2.length > 1 ? `<div class="soft small" style="margin-top:-14px">נשארו ${Q2.length} קבלות</div>` : '') + `<button class="shotbox ${r.st === 'work' ? 'busy' : ''}" ${act('zoom')} aria-label="הגדלת הקבלה" style="background-image:url(${r.pic})"></button>`;
    if (r.st === 'work') return top + `<div class="soft" role="status" style="text-align:center">${r.step === 'load' ? 'מכין את הקורא. בפעם הראשונה זה לוקח קצת יותר' : r.step === 'sums' ? 'מחפש את הסכום' : 'קורא מה כתוב'}</div><button class="btn quiet end" ${act('byhand')}>להזין בעצמי</button>`;
    const twin = S.items.find(i => i.kind === 'exp' && i.rep === 'once' && i.date === r.date && i.amt === num(r.amt)), notes = [];
    if (r.st === 'bad') notes.push(r.why || 'לא הצלחתי לקרוא את הקבלה. אפשר להשלים כאן, או לצלם שוב באור טוב.');
    else if (!num(r.amt)) notes.push('לא מצאתי את הסכום. כתוב אותו לפי הקבלה.'); else if (!r.sure) notes.push('לא בטוח שהסכום נקרא נכון. בדוק מול הקבלה.');
    if (r.st === 'ok' && !r.dated) notes.push('לא מצאתי תאריך, אז רשמתי את היום.');
    if (twin) notes.push(`כבר רשומה הוצאה של ${money(twin.amt)} באותו תאריך: ${esc(twin.name)}. אולי זו אותה קנייה.`);
    return top + notes.map(n => `<div class="un" role="status">${n}</div>`).join('') + `<label for="ramt">סכום בשקלים<input class="sum ${r.sure ? '' : 'bad-in'}" id="ramt" data-r="amt" inputmode="decimal" autocomplete="off" value="${esc(r.amt)}" placeholder="0"></label><label for="rshop">איפה קנית<input id="rshop" data-r="shop" autocomplete="off" value="${esc(r.shop)}"></label><label for="rdate">תאריך<input id="rdate" type="date" data-r="date" value="${esc(r.date)}"></label><div class="lab">סוג ההוצאה<div class="picks">${[...new Set([...CATS, ...Object.keys(S.budgets)])].map(c => `<button ${act('rpick', c)} aria-pressed="${c === r.cat}">${esc(c)}</button>`).join('')}</div></div>
      <div class="end" style="display:grid;gap:8px"><button class="btn" ${act('keep')}>הוספה להוצאות</button><button class="btn quiet" ${act('drop')}>${Q2.length > 1 ? 'לדלג על הקבלה הזאת' : 'ביטול'}</button></div>`;
  },
  find() {
    return title('חיפוש', 'home') + `<label class="search">${svg('find')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" aria-label="חיפוש" placeholder="שם, סוג או סכום" value="${esc(Q.text)}"></label>` +
      `<div class="kinds" role="group" aria-label="סוג">${[['', 'הכול'], ['inc', 'הכנסות'], ['exp', 'הוצאות'], ['maaser', 'מעשרות'], ['sav', 'חסכונות'], ['inv', 'השקעות']].map(([k, t]) => `<button ${act('qkind', k)} aria-pressed="${k === Q.kind}">${t}</button>`).join('')}</div><div id="found">${found()}</div>`;
  },
  goal() {
    if (!G) G = { kind: 'sav', name: '', target: '', open: '' };
    return title(G.id ? 'עריכה' : G.kind === 'fund' ? 'קופה חדשה' : 'יעד חיסכון חדש', G.kind === 'fund' ? 'funds' : 'save') +
      `<label for="gname">שם<input id="gname" data-g="name" value="${esc(G.name)}" placeholder="${G.kind === 'fund' ? 'פסח' : 'קרן חירום'}"></label><label for="gtarget">כמה רוצים לצבור, בשקלים<input id="gtarget" data-g="target" inputmode="decimal" value="${esc(G.target)}"></label><label for="gopen">כמה כבר יש שם היום<input id="gopen" data-g="open" inputmode="decimal" value="${esc(G.open)}" placeholder="0"></label><div class="end" style="display:grid;gap:8px"><button class="btn" ${act('goalsave')}>שמירה</button>${G.id ? `<button class="btn quiet" ${act('goaldel')}>מחיקה</button>` : ''}</div>`;
  },
  add() {
    if (!F) F = fresh('exp');
    const f = F, fix = f.rep === 'fix', week = f.rep === 'week', pay = f.rep === 'pay', gs = S.goals.filter(g => f.fund ? g.kind === 'fund' : true), once = f.rep === 'once';
    const ks = [['inc', 'הכנסה'], ['exp', 'הוצאה'], ['maaser', 'מעשרות'], ['sav', 'חיסכון'], ['inv', 'השקעה']];
    const n = Object.keys(f.months).filter(m => f.months[m]).length, a = num(f.amt), srcs = [['exp', 'מההוצאות'], ['maaser', 'מהמעשר'], ...(S.goals.length ? [['goal', 'מקופה']] : [])], own = !['exp', 'maaser'].includes(f.src);
    let note = '';
    if (fix) note = f.when === 'months' ? (n ? `נבחרו ${n} חודשים, ${money(round(a * n))} בסך הכול` : 'סמן את החודשים שבהם זה קורה') : f.id && f.split ? `השינוי יחול מ${monthFull(M)} והלאה. מה שהיה קודם לא ישתנה` : `נרשם בכל חודש, מ${monthFull(f.from || M)} והלאה`;
    if (week) { const n = weekDates(f, M).length; note = `ב${monthName(M)} ${n === 1 ? 'פעם אחת' : n + ' פעמים'}, ${money(round(a * n))} מהמעשר` + (f.id && f.split ? `. השינוי יחול ${M === cur() ? 'מהיום' : 'מ' + monthFull(M)} והלאה` : ''); }
    const giving = a && !f.id && (f.kind === 'maaser' || (f.kind === 'exp' && f.src === 'maaser')), more = giving ? round(a * (week ? weekDates(f, M).length : 1) - month(S, M).left) : 0;
    if (pay) { const n = count(f); note = a && n ? `${n} תשלומים של ${money(round(a / n))}, מ${monthFull(M)} עד ${monthFull(addM(M, n - 1))}` : 'כל תשלום יירשם לבד בחודש שלו'; }
    const extra = more > 0 ? `${money(more)} מעבר למעשר, ויירשמו כתרומה` : f.kind === 'inc' && a ? `${rateIn(S, M)}% מההכנסה, ${money(round(a * rateIn(S, M) / 100))}, יתווספו למעשרות` : f.kind === 'exp' && f.src === 'maaser' ? 'יורד מהמעשר ולא נספר בהוצאות' : f.kind === 'exp' && own ? 'יורד מהקופה ולא נספר בהוצאות החודש' : '';
    return title(f.id ? 'עריכת תנועה' : 'הוספת תנועה', f.back || 'home') +
      `<label for="amt">${week ? 'סכום לכל שבוע, בשקלים' : pay ? 'סכום הקנייה כולה, בשקלים' : f.pay ? 'סכום לכל תשלום, בשקלים' : 'סכום בשקלים'}<input class="sum" id="amt" data-f="amt" inputmode="decimal" autocomplete="off" value="${esc(f.amt)}" placeholder="0"></label>` +
      (f.id ? '' : `<div class="picks" role="group" aria-label="סוג">${ks.map(([k, t]) => `<button ${act('kind', k)} aria-pressed="${k === f.kind}">${t}</button>`).join('')}</div>`) +
      `<label for="name">תיאור<input id="name" data-f="name" autocomplete="off" value="${esc(f.name)}" placeholder="${{ inc: 'משכורת', exp: 'ביטוח', maaser: 'בית הכנסת', sav: 'הפקדה חודשית', inv: 'קרן השתלמות' }[f.kind]}"></label>` +
      (f.id ? '' : seg([['fix', 'קבועה בכל חודש'], ...(f.kind === 'exp' ? [['pay', 'תשלומים']] : []), ...(f.kind === 'maaser' ? [['week', 'קבועה בכל שבוע']] : []), ['once', 'חד־פעמית']], f.rep, 'rep', 'קבועה או חד־פעמית')) +
      (f.kind === 'exp' ? `<div class="lab">מאיפה זה יורד${seg(srcs, own ? 'goal' : f.src, 'src', 'מאיפה זה יורד')}</div>` + (own ? sel('srcg', 'איזו קופה', S.goals, f.src) : '') : '') +
      (f.kind === 'sav' && gs.length ? sel('goal', f.fund ? 'לאיזו קופה' : 'לאיזה יעד', [...(f.fund ? [] : [{ id: '', name: 'בלי יעד' }]), ...gs], f.goal) : '') +
      (f.kind === 'exp' && once && f.src === 'exp' ? `<div class="lab">סוג ההוצאה<div class="picks">${[...new Set([...CATS, ...Object.keys(S.budgets)])].map(c => `<button ${act('pickcat', c)} aria-pressed="${c === f.cat}">${esc(c)}</button>`).join('')}</div></div>` : '') +
      (once ? `<label for="date">תאריך<input id="date" type="date" data-f="date" value="${f.date}"></label>` : week ? `<div class="lab">באיזה יום בשבוע<div class="picks">${DAYS.slice(0, 6).map((t, i) => `<button ${act('wd', i)} aria-pressed="${i === f.week}">${t}</button>`).join('')}</div></div>${f.id ? '' : `<label for="start">החל מתאריך<input id="start" type="date" data-f="start" value="${f.start}"></label>`}` : pay ? `<div class="two"><label for="n">מספר תשלומים<input id="n" data-f="n" inputmode="numeric" value="${esc(f.n)}"></label><label for="day">באיזה יום בחודש<input id="day" data-f="day" inputmode="numeric" value="${esc(f.day)}"></label></div>` : `<label for="day">באיזה יום בחודש<input id="day" data-f="day" inputmode="numeric" value="${esc(f.day)}"></label><div class="lab">מתי${seg([['all', 'בכל חודש'], ['months', 'בחודשים מסוימים']], f.when, 'when', 'מתי')}</div>`) +
      (fix && f.when === 'months' ? `<div><div class="row"><button class="ic" ${act('y', -1)} aria-label="השנה הקודמת">${svg('prev')}</button><span class="n" style="font-size:22px">${f.year}</span><button class="ic" ${act('y', 1)} aria-label="השנה הבאה">${svg('next')}</button></div><div class="picks m">${MONTHS.map((t, i) => { const k = f.year + '-' + pad(i + 1); return `<button ${act('pm', k)} aria-pressed="${!!f.months[k]}">${t}</button>`; }).join('')}</div></div>` : '') +
      (once ? `<input type="file" id="file" accept="image/*" hidden>${f.photo ? `<img class="shot" alt="הקבלה" src="${f.photo}"><button class="btn quiet" ${act('unphoto')}>הסרת הקבלה</button>` : `<button class="btn line" style="border-style:dashed" ${act('photo')}>${svg('cam')}צילום קבלה</button>`}` : '') +
      `<div class="soft" id="note">${[note, extra].filter(Boolean).map(t => `<div>${t}</div>`).join('')}</div><div class="end" style="display:grid;gap:8px"><button class="btn" ${act('saveitem')}>שמירה</button>${f.id ? `<button class="btn quiet" ${act('delitem')}>מחיקה</button>` : ''}</div>`;
  },
  more() {
    const s = S.set, sw = (k, t, on = s[k]) => `<div class="row"><span>${t}</span><button class="sw" role="switch" aria-checked="${!!on}" aria-label="${t}" ${act('set', k)}><i></i></button></div>`;
    const lnk = (g, t, d) => `<button class="panel row" style="width:100%" ${act('go', g)}><span class="t"><span style="display:block">${t}</span><span class="soft small">${d}</span></span>${svg('next', 20)}</button>`;
    return `<h1 style="font-size:31px">עוד</h1><div style="display:grid;gap:8px">${lnk('sum', 'סיכומים וגרפים', 'השוואה בין חודשים וייצוא לאקסל')}${lnk('recs', 'קטלוג קבלות', 'קריאת קבלה והוספה להוצאות')}${lnk('funds', 'קופות לחגים ולאירועים', 'פסח, בר מצווה ועוד')}</div>` +
      `<section>${head('תזכורות והתראות')}<div class="list">${sw('bills', 'חשבונות, יומיים לפני')}${sw('maaser', 'מעשרות, בסוף החודש')}${sw('dep', 'הפקדות לחיסכון ולהשקעות')}${sw('budget', 'כשמגיעים ל־90% מתקציב')}${sw('keep', 'שמירת גיבוי, פעם בחודש')}</div><div style="display:grid;gap:10px;padding-top:12px">${canNotify() ? `<button class="btn line" ${act('notify')}>הפעלת התראות בטלפון</button>` : ''}<button class="btn line" ${act('ics')}>הוספת התאריכים ליומן</button><div class="soft small">${PH ? 'התזכורות מגיעות בבוקר, גם כשהאפליקציה סגורה. אפשר להוסיף אותן גם ליומן, בלי הסכומים.' : 'היומן הוא הדרך הבטוחה לקבל תזכורת בזמן. הסכומים לא נכנסים אליו.'}</div></div></section>` +
      `<section>${head('פרטיות ומראה')}<div class="list">${sw('lock', 'נעילה בקוד', s.lock)}${s.lock && canFinger() ? sw('finger', 'כניסה בטביעת אצבע', s.lock.cred) : ''}${sw('light', 'מצב בהיר')}</div></section>` +
      `<section>${head('גיבוי')}<div style="display:grid;gap:10px;padding-top:12px"><div class="soft small">${S.backup ? 'הגיבוי האחרון: ' + S.backup.split('-').reverse().join('/') : 'עוד לא נשמר גיבוי.'} הנתונים נמצאים רק במכשיר הזה, ובלי גיבוי הם יאבדו אם המכשיר יאבד. קובץ הגיבוי לא נעול, אז כדאי לשמור אותו במקום פרטי.</div><div class="two"><button class="btn line" ${act('backup')}>שמירת גיבוי</button><button class="btn line" ${act('restore')}>שחזור מגיבוי</button></div><input type="file" id="bfile" accept=".json,application/json" hidden></div></section>`;
  },
  sum() {
    const y = M.slice(0, 4), l = Array.from({ length: half ? 6 : 12 }, (_, i) => half ? addM(M, i - 5) : y + '-' + pad(i + 1)), d = l.map(m => ({ m, ...month(S, m) })), top = Math.max(1, ...d.map(x => Math.max(x.inc, x.exp))), t = d.find(x => x.m === M), sum = k => round(d.reduce((a, x) => a + x[k], 0)), used = d.filter(x => x.inc || x.exp).length || 1;
    const r = (n, v) => `<div class="row"><span>${n}</span><span class="n" style="font-size:22px">${money(v)}</span></div>`;
    return title('סיכומים וגרפים', 'more') + seg([[1, 'חצי שנה'], [0, 'כל ' + y]], half ? 1 : 0, 'half', 'תקופה') +
      `<div class="row" style="justify-content:flex-start;gap:24px"><span class="row" style="gap:8px"><i class="chip" style="height:14px;background:var(--gold)"></i>הכנסות</span><span class="row" style="gap:8px"><i class="chip" style="height:14px;background:var(--exp)"></i>הוצאות</span></div>` +
      `<div class="chart">${d.map(x => `<button ${act('pick', x.m)} aria-pressed="${x.m === M}" aria-label="${monthFull(x.m)}: הכנסות ${money(x.inc)}, הוצאות ${money(x.exp)}"><i style="--h:${x.inc / top * 96}%;background:var(--gold)"></i><i style="--h:${x.exp / top * 96}%;background:var(--exp)"></i></button>`).join('')}</div><div class="axis" aria-hidden="true">${l.map(m => `<span>${+m.slice(5)}</span>`).join('')}</div>` +
      `<div class="panel"><div class="soft small">${monthFull(M)}</div><div class="two"><span>נכנס <span class="n">${money(t.inc)}</span></span><span>יצא <span class="n">${money(t.exp)}</span></span></div></div>` +
      `<section>${head(half ? 'שישה חודשים' : 'שנת ' + y)}<div class="list">${r('הכנסות', sum('inc'))}${r('הוצאות', sum('exp'))}${r('ניתן למעשרות', round(sum('given') - sum('gift')))}${sum('gift') ? r('תרומות', sum('gift')) : ''}${r('חסכונות והשקעות', round(sum('sav') + sum('inv')))}${r('ממוצע הוצאות לחודש', round(Math.round(sum('exp') / used)))}</div></section><button class="btn line end" ${act('xlsx')}>ייצוא לאקסל</button>`;
  },
  pin() {
    return title('קוד כניסה', 'more') + `<p class="soft" style="margin:0">בחר 4 ספרות. אם תשכח את הקוד, הדרך היחידה להיכנס היא למחוק את הנתונים ולשחזר מגיבוי, אז כדאי לשמור גיבוי קודם.</p>` + keypad(F && F.first ? 'הקש שוב את אותו קוד' : 'הקש קוד חדש');
  }
};
/* ---------- receipts ---------- */
const INPUTS = '<input type="file" id="shoot" accept="image/*" capture="environment" hidden><input type="file" id="choose" accept="image/*,application/pdf" ' + (PH && !PH.image ? '' : 'multiple') + ' hidden>'; // app 1.1 loses a single picture when several may be chosen
let reader = null, readId = 0; const waiting = {};
function readPicture(cv, step) {
  if (!reader) {
    reader = new Worker('read/worker.js');
    reader.onmessage = e => { const w = waiting[e.data.id]; if (!w) return; if (e.data.step) return w.step(e.data.step); delete waiting[e.data.id]; e.data.ok ? w.ok(e.data.ok) : w.no(new Error(e.data.bad)); };
    reader.onerror = () => { for (const k in waiting) { waiting[k].no(new Error('worker')); delete waiting[k]; } reader = null; };
  }
  const id = ++readId, px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.buffer;
  return new Promise((ok, no) => {
    const t = setTimeout(() => { if (waiting[id]) { delete waiting[id]; reader?.terminate(); reader = null; no(new Error('timeout')); } }, 120000);
    waiting[id] = { step, ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } };
    reader.postMessage({ id, rgba: px, w: cv.width, h: cv.height, today: now() }, [px]);
  });
}
/* Accepts pictures and PDF files, one or several, and reads them one after another */
async function takeReceipts(sources) {
  const list = [];
  for (const s of sources) {
    if (typeof s === 'string') list.push(s);
    else if (s.type === 'application/pdf' || /\.pdf$/i.test(s.name)) {
      if (!PH?.pdf) { toast('קבלת PDF נפתחת רק באפליקציה המעודכנת'); continue; }
      const u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(s); });
      if (await phone('pdf', () => PH.pdf(u.slice(u.indexOf(',') + 1)))) list.push(PH.take()); else toast('אי אפשר לפתוח את ה־PDF הזה');
    } else list.push(s);
  }
  for (const s of list) {
    const url = typeof s === 'string' ? s : URL.createObjectURL(s);
    try {
      let i = new Image(); i.src = url;
      try { await i.decode(); } catch (e) {
        /* a kind of picture the page cannot open (HEIC from some cameras): the phone turns it into an ordinary one */
        if (!PH?.image || typeof s === 'string') throw e;
        const u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(s); });
        if (!await phone('image', () => PH.image(u.slice(u.indexOf(',') + 1)))) throw e;
        i = new Image(); i.src = PH.take(); await i.decode();
      }
      const at = (k, max) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const x = c.getContext('2d', max ? { willReadFrequently: true } : undefined); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); return c; };
      const r = { st: 'work', step: 'load', amt: '', shop: '', date: now(), cat: 'אחר', sure: true, dated: false };
      r.pic = at(Math.min(1, 1400 / i.width, 3600 / i.height, Math.sqrt(2.6e6 / i.width / i.height))).toDataURL('image/jpeg', .72);
      r.big = at(Math.min(1, 6000 / i.height, Math.sqrt(8e6 / i.width / i.height)), 1); Q2.push(r);
    } catch (e) { toast('אי אפשר לקרוא את הקובץ הזה'); }
    if (url !== s) URL.revokeObjectURL(url);
  }
  if (Q2.length) { go('scan'); work(); }
}
let working = false;
async function work() {
  if (working) return; working = true;
  for (let r; (r = Q2.find(x => x.big));) {
    const big = r.big; r.big = null;
    const show = () => { if (Q2[0] === r && view() === 'scan' && !locked) draw(); };
    try {
      const v = await readPicture(big, s => { if (r.st === 'work') { r.step = s; show(); } });
      if (r.st === 'work') Object.assign(r, { st: v.words || v.amt ? 'ok' : 'bad', amt: v.amt ? String(v.amt) : '', sure: v.sure, shop: v.shop, date: v.date || now(), dated: !!v.date, cat: v.cat });
      if (r.st === 'bad') r.sure = false;
    } catch (e) { if (r.st === 'work') Object.assign(r, { st: 'bad', sure: false, why: navigator.onLine ? '' : 'בפעם הראשונה צריך אינטרנט כדי להכין את הקורא. אפשר להשלים כאן בעצמך.' }); }
    big.width = 0; show();
  }
  working = false;
}
async function keepReceipt() {
  const r = Q2[0], amt = num(r.amt); if (!amt) return miss('צריך לכתוב את הסכום', '#ramt'); if (!/^\d{4}-\d\d-\d\d$/.test(r.date)) return miss('חסר תאריך', '#rdate');
  const n = { id: uid(), kind: 'exp', src: 'exp', rep: 'once', name: r.shop.trim() || r.cat, amt, cat: r.cat, date: r.date, rec: 1 }, m = r.date.slice(0, 7), before = hot(S, m).map(c => c.name);
  try { await DB.put('rec', n.id, r.pic); } catch (e) { delete n.rec; }
  S.items.push(n); Q2.shift(); M = m; scrollTo(0, 0); go(Q2.length ? 'scan' : 'recs');
  const c = S.set.budget && hot(S, m).find(c => !before.includes(c.name));
  if (await store()) toast(c ? `${c.name}: ${c.pct > 100 ? 'עברת את התקציב' : 'הגעת ל־' + c.pct + '% מהתקציב'}` : n.rec ? `${money(amt)} נוספו להוצאות של ${monthName(m)}` : 'ההוצאה נשמרה, בלי התמונה'); else draw();
}
/* Pictures of the catalog are fetched only when they come into sight */
const seen = 'IntersectionObserver' in self ? new IntersectionObserver(l => l.forEach(async e => { if (!e.isIntersecting) return; const el = e.target; seen.unobserve(el); const p = await DB.get('rec', el.dataset.rec).catch(() => null); if (p) el.style.backgroundImage = `url(${p})`; }), { rootMargin: '300px' }) : null;
/* Receipts shared to the app from WhatsApp, mail and the like */
function inbox() { if (locked || !PH?.take) return; const l = []; for (let p; (p = PH.take());) l.push(p); if (l.length) takeReceipts(l); }
window.phoneShared = inbox;
window.phoneSay = t => toast(t);

/* ---------- search ---------- */
const flat = t => String(t || '').toLowerCase().replace(/["'׳״]/g, '').replace(/[-־]/g, ' ').trim();
function search() {
  const text = Q.text.trim(), n = text.replace(/[,₪\s]/g, ''), range = n.match(/^(\d+(?:\.\d+)?)[-–־](\d+(?:\.\d+)?)$/), one = /^\d+(\.\d*)?$/.test(n), words = flat(text).split(/\s+/).filter(Boolean);
  return S.items.filter(i => {
    if (Q.kind && !(Q.kind === 'maaser' ? isGiving(i) : i.kind === Q.kind)) return false;
    if (!text) return true;
    if (range) { const a = +range[1], b = +range[2]; return i.amt >= Math.min(a, b) && i.amt <= Math.max(a, b); }
    if (one && (i.amt === +n || String(i.amt).startsWith(n))) return true;
    const all = flat([i.name, KINDS[i.kind], i.kind === 'exp' && i.rep === 'once' ? i.cat : '', srcName(i.src), S.goals.find(g => g.id === i.goal)?.name, i.rep === 'once' ? monthFull(i.date.slice(0, 7)) : i.pay ? 'תשלומים' : 'קבועה'].join(' '));
    return words.every(w => all.includes(w));
  }).map(i => ({ i, m: near(i) })).sort((a, b) => (b.i.amt === +n) - (a.i.amt === +n) || (dateIn(a.i, a.m) < dateIn(b.i, b.m) ? 1 : -1));
}
/* The month to show an item in: its own, or for a fixed one the latest until now */
function near(it) {
  if (it.rep === 'once') return it.date.slice(0, 7);
  for (let k = 0; k < 120; k++) { if (active(it, addM(cur(), -k))) return addM(cur(), -k); if (active(it, addM(cur(), k))) return addM(cur(), k); }
  return cur();
}
function found() {
  const l = search(), when = ({ i, m }) => i.rep === 'once' ? +i.date.slice(8) + ' ב' + monthFull(m) : i.rep === 'week' ? 'בכל יום ' + DAYS[i.week] + (i.end ? ', הסתיים' : '') : i.pay ? 'תשלום ' + payNo(i, m) + ' מתוך ' + i.pay.n + ', ' + monthFull(m) : 'קבועה, ב־' + i.day + ' לחודש' + (i.to ? ', עד ' + monthFull(i.to) : '');
  if (!S.items.length) return '<p class="soft">עוד אין פעולות. אחרי שתוסיף, תוכל לחפש אותן כאן.</p>';
  return `<div class="soft small" role="status">${l.length ? l.length === 1 ? 'נמצאה פעולה אחת' : 'נמצאו ' + l.length + ' פעולות' : 'לא נמצאו פעולות. נסה מילה אחרת, או טווח כמו 100-200'}</div><div class="list">${l.slice(0, 100).map(x => `<button class="row item" ${act('found', x.i.id)}><span class="chip" style="background:var(--${{ inc: 'gold', exp: 'exp', maaser: 'maaser', sav: 'sav', inv: 'inv' }[isGiving(x.i) ? 'maaser' : x.i.kind]})"></span><span class="t"><span>${esc(x.i.name)}</span><span class="soft small">${esc([when(x), x.i.kind === 'exp' && x.i.rep === 'once' && isSpend(x.i) ? x.i.cat : KINDS[x.i.kind]].join(', '))}</span></span><span class="n">${money(x.i.amt)}</span></button>`).join('')}</div>`;
}
const goalRow = g => { const v = goalSum(S, g, M); return `<button style="display:flex;flex-direction:column;gap:8px;padding:14px 0" ${act('goaledit', g.id)}><span class="row" style="width:100%"><span>${esc(g.name)}</span><span class="n" style="font-size:21px">${money(v)}</span></span><span style="width:100%;display:block">${track(v / g.target * 100, 'var(--sav)')}</span><span class="soft small">מתוך יעד של ${money(g.target)}</span></button>`; };
const sel = (id, t, l, v) => `<label for="${id}">${t}<select id="${id}">${l.map(g => `<option value="${esc(g.id)}" ${g.id === v ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>`;
const keypad = t => `<div style="display:flex;flex-direction:column;align-items:center;gap:20px;padding-top:12px"><h2 style="font-size:28px" role="status">${t}</h2><div class="dots" role="img" aria-label="הוקשו ${PIN.length} ספרות מתוך 4">${[0, 1, 2, 3].map(i => `<i class="${i < PIN.length ? 'f' : ''}"></i>`).join('')}</div><div class="keys">${'123456789'.split('').map(k => `<button ${act('key', k)}>${k}</button>`).join('')}<span></span><button ${act('key', 0)}>0</button><button class="x" aria-label="מחיקה" ${act('key', 'x')}>${svg('del', 28)}</button></div></div>`;

/* ---------- drawing and moving between screens ---------- */
const NAV = [['home', 'בית'], ['inc', 'הכנסות'], ['exp', 'הוצאות'], ['maaser', 'מעשרות'], ['save', 'חיסכון'], ['more', 'עוד']], INSIDE = { sum: 'more', funds: 'more', cat: 'exp', find: 'home', recs: 'exp' }, BARE = ['scan', 'add', 'goal', 'pin'];
const view = () => { const h = location.hash.slice(1); return V[h] ? h : 'home'; };
let shown = '';
function draw() {
  document.documentElement.classList.toggle('light', !!S.set.light);
  $('meta[name=theme-color]').content = S.set.light ? '#ebdcc0' : '#24130b';
  if (locked) {
    app.className = 'bare lock'; $('#nav').innerHTML = '';
    /* with a fingerprint there is no code on the screen, unless it is needed */
    if (PH && !codeShown && S.set.lock.cred && canFinger()) { app.innerHTML = `<div class="gate"><img alt="" src="icon-192.png"><button class="ic" style="width:76px;height:76px" aria-label="כניסה בטביעת אצבע" ${act('finger')}>${svg('finger', 54)}</button><button class="btn quiet" ${act('code')}>להקיש קוד</button></div>`; return; }
    app.innerHTML = `<img alt="" src="icon-192.png">` + keypad(Date.now() < waitTill ? 'יותר מדי ניסיונות. נסה שוב בעוד חצי דקה' : tries ? 'הקוד לא נכון, נסה שוב' : 'הכנסת קוד') + (S.set.lock.cred && canFinger() ? `<button class="btn line" style="max-width:280px" ${act('finger')}>${svg('finger')}כניסה בטביעת אצבע</button>` : '') + `<button class="btn quiet" ${act('forgot')}>שכחתי את הקוד</button>`;
    return;
  }
  const v = view(), bare = BARE.includes(v), y = v === shown ? scrollY : 0, id = document.activeElement?.id;
  app.className = bare ? 'bare' : '';
  app.innerHTML = (storeOK ? '' : `<button class="panel warn" ${act('retry')}>${svg('bell')}<span>השינוי האחרון עוד לא נשמר בטלפון. אל תסגור את האפליקציה. לחץ כאן כדי לנסות שוב.</span></button>`) + V[v]();
  $('#nav').innerHTML = bare ? '' : `<nav aria-label="ניווט ראשי"><div>${NAV.map(([k, t]) => `<a href="#${k}" ${(INSIDE[v] || v) === k ? 'aria-current="page"' : ''}>${svg(k)}${t}</a>`).join('')}</div></nav>`;
  if (seen) app.querySelectorAll('[data-rec]').forEach(e => seen.observe(e));
  shown = v; scrollTo(0, y); if (id && $('#' + id)) $('#' + id).focus({ preventScroll: true });
}
const go = v => { if (view() === v) draw(); else location.hash = v; };
let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; e.style.marginTop = (visualViewport?.offsetTop || 0) + 'px'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 3200); };
function ask(t, body, buttons) {
  return new Promise(ok => {
    dlg.innerHTML = `<div class="c"><h2 style="font-size:24px">${t}</h2><div>${body}</div>${buttons.map(([v, l, k]) => `<button class="btn ${k || 'line'}" value="${v}">${l}</button>`).join('')}</div>`;
    dlg.onclick = e => { const b = e.target.closest('button'); if (b) { dlg.close(b.value); } };
    dlg.onclose = () => ok(dlg.returnValue || ''); dlg.returnValue = ''; dlg.showModal();
  });
}
/* A missing detail: say so next to the button that was pressed, and mark the field */
function miss(text, sel) {
  document.querySelectorAll('.err').forEach(e => e.remove()); document.querySelectorAll('.bad-in').forEach(e => e.classList.remove('bad-in'));
  const p = document.createElement('div'); p.className = 'err'; p.setAttribute('role', 'alert'); p.textContent = text; app.querySelector('.end')?.prepend(p);
  const f = sel && $(sel); if (f) { f.classList.add('bad-in'); f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'center' }); }
  toast(text);
}
const chan = 'BroadcastChannel' in self ? new BroadcastChannel('kupa') : null;
async function store() {
  S.born ||= now();
  try { await DB.put('kv', 'db', S); storeOK = true; chan?.postMessage(1); plan(); return true; }
  catch (e) { storeOK = false; toast('השמירה נכשלה. נסה שוב מההודעה למעלה'); return false; }
}
if (chan) chan.onmessage = async () => { S = await DB.get('kv', 'db') || S; if (!BARE.includes(view())) draw(); };

/* ---------- adding and editing ---------- */
function fresh(k) {
  const c = cur(), fund = k === 'fund', kind = fund ? 'sav' : k, gs = S.goals.filter(g => !fund || g.kind === 'fund');
  return { kind, fund, amt: '', name: '', rep: 'once', src: 'exp', cat: CAT && view() === 'cat' ? CAT : 'אוכל', goal: fund && gs[0] ? gs[0].id : '', date: M === c ? now() : M + '-01', day: M === c ? +now().slice(8) : 1, when: 'all', n: '10', week: 5, start: M === c ? now() : M + '-01', months: {}, year: +M.slice(0, 4), from: null, photo: null, back: BARE.includes(view()) ? 'home' : view() };
}
async function openItem(id) {
  const it = S.items.find(i => i.id === id); if (!it) return;
  F = { cat: 'אחר', src: 'exp', goal: '', months: {}, when: 'all', day: 1, date: M + '-01', ...it, months: { ...it.months }, amt: String(it.amt), year: +M.slice(0, 4), photo: it.rec ? await DB.get('rec', id).catch(() => null) : null, back: view() };
  F.split = it.rep !== 'once' && hadBefore(it); go('add');
}
/* Weekly items change from today; monthly ones from the month on screen */
const cut = () => M === cur() ? now() : M + '-01';
const dayBefore = d => { const [y, m, k] = d.split('-').map(Number); return ymd(new Date(y, m - 1, k - 1)); };
const hadBefore = it => { if (it.rep === 'week') return it.start < cut(); const f = it.when === 'all' ? it.from : Object.keys(it.months).filter(m => active(it, m)).sort()[0]; return !!f && f < M; };
const count = f => { const n = Math.round(num(f.n)); return n >= 2 && n <= 120 ? n : 0; };
async function saveItem() {
  const f = F, amt = num(f.amt), name = f.name.trim(), day = Math.round(num(f.day));
  if (!amt) return miss('צריך לכתוב סכום למעלה', '#amt');
  if (f.rep === 'pay' && !count(f)) return miss('מספר התשלומים הוא בין 2 ל־120', '#n');
  if (f.rep !== 'once' && f.rep !== 'week' && (day < 1 || day > 31)) return miss('יום בחודש הוא מספר בין 1 ל־31', '#day');
  if (f.rep === 'week' && !/^\d{4}-\d\d-\d\d$/.test(f.start)) return miss('חסר תאריך התחלה', '#start');
  if (f.rep === 'once' && !/^\d{4}-\d\d-\d\d$/.test(f.date)) return miss('חסר תאריך', '#date');
  const months = Object.fromEntries(Object.keys(f.months).filter(m => f.months[m]).map(m => [m, 1]));
  if (f.rep === 'fix' && f.when === 'months' && !Object.keys(months).length) return miss('צריך לסמן לפחות חודש אחד', '.picks.m');
  const old = f.id && S.items.find(i => i.id === f.id), n = { id: f.id || uid(), kind: f.kind, name: name || (f.kind === 'exp' && f.rep === 'once' && f.src === 'exp' ? f.cat : KINDS[f.kind]), amt, rep: f.rep };
  if (f.kind === 'exp') { n.src = f.src; if (f.rep === 'once') n.cat = f.cat; }
  if (f.kind === 'sav' && f.goal) n.goal = f.goal;
  if (f.rep === 'pay') {
    const k = count(f); Object.assign(n, { rep: 'fix', amt: round(amt / k), day, when: 'months', from: null, to: null, pay: { n: k, first: M }, months: Object.fromEntries(Array.from({ length: k }, (_, i) => [addM(M, i), 1])) });
  } else if (f.rep === 'once') { n.date = f.date; if (f.photo) n.rec = 1; }
  else if (f.rep === 'week') {
    n.week = f.week; n.start = f.start; n.end = old ? old.end : null;
    if (old && hadBefore(old) && (old.amt !== n.amt || old.week !== n.week || old.name !== n.name)) { old.end = dayBefore(cut()); n.id = uid(); n.start = cut(); S.items.push(n); await done(); return; }
  } else {
    n.day = day; n.when = f.when; n.months = f.when === 'months' ? months : {}; if (old && old.pay && f.when === 'months' && Object.keys(months).sort().join() === Object.keys(old.months).sort().join()) n.pay = old.pay; n.from = f.when === 'all' ? (old && old.from) || M : old ? old.from : null; n.to = old ? old.to : null;
    /* an edit from this month on leaves the earlier months as they were */
    if (old && hadBefore(old)) {
      const same = old.when === 'months' && f.when === 'months' && old.amt === n.amt && old.day === n.day && old.name === n.name && old.src === n.src && old.goal === n.goal;
      if (!same) { old.to = addM(M, -1); n.id = uid(); n.from = M; S.items.push(n); await done(); return; }
    }
  }
  const before = hot(S, n.date ? n.date.slice(0, 7) : M).map(c => c.name);
  old ? S.items[S.items.indexOf(old)] = n : S.items.push(n);
  try { if (n.rec) await DB.put('rec', n.id, f.photo); else if (old && old.rec) await DB.del('rec', n.id); } catch (e) { n.rec = 0; toast('הקבלה לא נשמרה'); }
  const alert = S.set.budget && hot(S, n.date ? n.date.slice(0, 7) : M).find(c => !before.includes(c.name));
  await done(alert && `${alert.name}: ${alert.pct > 100 ? 'עברת את התקציב' : 'הגעת ל־' + alert.pct + '% מהתקציב'}`);
}
async function done(msg) { const b = F?.back || 'home'; F = null; go(b); if (await store()) toast(msg || 'נשמר'); else draw(); navigator.storage?.persist?.().catch(() => {}); }
async function delItem() {
  const it = S.items.find(i => i.id === F.id), split = it.rep !== 'once' && hadBefore(it), at = it.rep === 'week' && M === cur() ? 'להפסיק מהיום' : 'להפסיק מ' + monthFull(M);
  const r = await ask('מחיקה של ' + esc(it.name), split ? 'אפשר להפסיק מעכשיו ולשמור את מה שהיה, או למחוק גם מהעבר.' : 'אי אפשר לבטל את המחיקה.', [...(split ? [['stop', at, '']] : []), ['all', split ? 'למחוק גם מהעבר' : 'למחוק', split ? 'line' : ''], ['', 'ביטול', 'quiet']]);
  if (!r) return;
  if (r === 'stop') { if (it.rep === 'week') it.end = dayBefore(cut()); else it.to = addM(M, -1); } else { S.items = S.items.filter(i => i !== it); if (it.rec) await DB.del('rec', it.id).catch(() => {}); }
  await done(r === 'stop' ? 'הופסק' : 'נמחק');
}
function shrink(file) {
  return new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { const k = Math.min(1, 1400 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .72)); }; i.onerror = no; i.src = u; });
}

/* ---------- files ---------- */
async function give(filename, data, type) {
  const blob = new Blob([data], { type });
  if (PH) {
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
    const saved = await phone('save', () => PH.save(filename, type, url.slice(url.indexOf(',') + 1)));
    if (!saved) toast('הקובץ לא נשמר'); return saved;
  }
  if (window.claude?.use) {
    saver ||= await claude.use('downloads');
    if (!saver) { toast('אי אפשר לשמור קבצים מכאן'); return false; }
    try { await saver.save({ filename, data: blob }); return true; } catch (e) { toast(e.code === 'declined' ? 'הקובץ לא נשמר' : 'אי אפשר לשמור את הקובץ מכאן'); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
async function backup() {
  const copy = { ...S, set: { ...S.set, lock: null } };
  if (await give('kupa-backup-' + now() + '.json', JSON.stringify({ app: 'kupa', data: copy, rec: await DB.all('rec').catch(() => ({})) }), 'application/json')) { S.backup = now(); await store(); toast('הגיבוי נשמר'); draw(); }
}
/* A backup is a file from outside: keep only what has the right shape */
function clean(d) {
  const n = blank(), ym = /^\d{4}-\d\d$/, id = t => typeof t === 'string' && /^[\w-]{1,40}$/.test(t), amt = v => typeof v === 'number' && isFinite(v) && v >= 0, str = t => String(t ?? '').slice(0, 200);
  for (const g of d.goals || []) if (id(g.id) && amt(g.target)) n.goals.push({ id: g.id, kind: g.kind === 'fund' ? 'fund' : 'sav', name: str(g.name), target: g.target || 1, open: amt(g.open) ? g.open : 0 });
  for (const i of d.items || []) {
    if (!id(i.id) || !KINDS[i.kind] || !amt(i.amt)) continue;
    const o = { id: i.id, kind: i.kind, name: str(i.name), amt: i.amt, rep: ['fix', 'week'].includes(i.rep) ? i.rep : 'once' }, dt = t => /^\d{4}-\d\d-\d\d$/.test(t);
    if (o.rep === 'week') { if (!dt(i.start) || !(i.week >= 0 && i.week <= 6)) continue; o.week = Math.floor(i.week); o.start = i.start; o.end = dt(i.end) ? i.end : null; } else
    if (o.rep === 'once') { if (!/^\d{4}-\d\d-\d\d$/.test(i.date)) continue; o.date = i.date; if (i.rec) o.rec = 1; }
    else { o.day = Math.min(31, Math.max(1, Math.round(+i.day) || 1)); o.when = i.when === 'months' ? 'months' : 'all'; o.months = Object.fromEntries(Object.keys(i.months || {}).filter(m => ym.test(m)).map(m => [m, 1])); o.from = ym.test(i.from) ? i.from : null; o.to = ym.test(i.to) ? i.to : null; if (o.when === 'all' && !o.from) continue; if (i.pay && i.pay.n >= 2 && i.pay.n <= 120 && ym.test(i.pay.first)) o.pay = { n: Math.round(i.pay.n), first: i.pay.first }; }
    if (o.kind === 'exp') { o.src = id(i.src) ? i.src : 'exp'; if (i.cat) o.cat = str(i.cat); }
    if (id(i.goal)) o.goal = i.goal;
    n.items.push(o);
  }
  for (const [k, v] of Object.entries(d.budgets || {})) if (amt(v) && v) n.budgets[str(k)] = v;
  n.rates.push(...(d.rates || []).filter(r => ym.test(r.from) && r.from !== '0000-00' && [10, 20].includes(r.rate)).map(r => ({ from: r.from, rate: r.rate })));
  if ((d.rates || []).some(r => r.from === '0000-00' && r.rate === 20)) n.rates[0].rate = 20;
  for (const k of ['bills', 'maaser', 'dep', 'budget', 'keep', 'light']) if (typeof d.set?.[k] === 'boolean') n.set[k] = d.set[k];
  return n;
}
async function restore(file) {
  let j; try { j = JSON.parse(await file.text()); if (j.app !== 'kupa') throw 0; } catch (e) { return toast('זה לא קובץ גיבוי של האפליקציה'); }
  const n = clean(j.data || {});
  if (!await ask('שחזור מגיבוי', `בקובץ יש ${n.items.length} תנועות. הן יחליפו את כל מה שיש עכשיו באפליקציה.`, [['yes', 'שחזור', ''], ['', 'ביטול', 'quiet']])) return;
  n.set.lock = S.set.lock; n.backup = now(); S = n; await DB.clear('rec').catch(() => {});
  for (const i of n.items) { const r = i.rec && j.rec?.[i.id]; if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r || '')) await DB.put('rec', i.id, r).catch(() => {}); else delete i.rec; }
  if (await store()) toast('הנתונים שוחזרו'); draw();
}

/* ---------- lock ---------- */
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const canFinger = () => PH ? PH.hasFinger() : top === self && isSecureContext && !!self.PublicKeyCredential;
const canNotify = () => PH ? true : top === self && 'Notification' in self && 'serviceWorker' in navigator;
async function hash(pin, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']); return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, k, 256)); }
async function key(k) {
  if (locked && Date.now() < waitTill) return;
  if (PIN.length === 4) return;
  PIN = k === 'x' ? PIN.slice(0, -1) : PIN + k; draw();
  if (PIN.length < 4) return;
  const p = PIN; await new Promise(r => setTimeout(r, 150));
  if (locked) {
    if (await hash(p, un64(S.set.lock.salt)) === S.set.lock.hash) { locked = false; tries = 0; setTimeout(async () => { await offerFinger(); inbox(); }); } else if (++tries % 5 === 0) { waitTill = Date.now() + 3e4; setTimeout(draw, 30100); }
  } else if (!F?.first) F = { first: p };
  else if (F.first !== p) { F = null; toast('הקודים לא זהים. נסה שוב'); }
  else { const s = crypto.getRandomValues(new Uint8Array(16)); S.set.lock = { salt: b64(s), hash: await hash(p, s) }; F = null; PIN = ''; if (await store()) toast('הנעילה פעילה'); go('more'); return offerFinger(); }
  PIN = ''; draw();
}
async function finger() {
  if (PH) { if (await phone('finger', () => PH.finger())) { locked = false; tries = 0; PIN = ''; draw(); inbox(); } return; }
  try { await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: un64(S.set.lock.cred) }], userVerification: 'required', timeout: 6e4 } }); locked = false; tries = 0; PIN = ''; draw(); inbox(); } catch (e) { toast('לא זוהתה טביעת אצבע. אפשר להקיש קוד'); }
}
/* In the phone app the fingerprint comes first: it is asked for by itself, and the code stays underneath for when it fails */
let asking = false, askedAt = 0, codeShown = false;
async function fingerFirst() {
  if (!PH || !locked || asking || document.hidden || Date.now() - askedAt < 1500 || !S.set.lock?.cred || !canFinger()) return;
  asking = true;
  try {
    const t = Date.now(); await finger();
    if (locked && Date.now() - t < 500) { await new Promise(r => setTimeout(r, 500)); if (locked && !document.hidden) await finger(); } // the screen was not ready yet
  } finally { asking = false; askedAt = Date.now(); if (locked && !document.hidden) { codeShown = true; draw(); } }
}
/* Whoever has a code and a fingerprint on the phone gets it switched on, unless they turned it off */
const offerFinger = () => { if (PH && !locked && S.set.lock && !S.set.lock.cred && !S.set.lock.codeOnly && canFinger()) return addFinger(); };
async function addFinger() {
  if (PH) { if (await phone('finger', () => PH.finger())) { S.set.lock.cred = 'phone'; await store(); toast('טביעת האצבע הופעלה'); } else { S.set.lock.codeOnly = true; await store(); toast('נשארת הכניסה בקוד. אפשר להפעיל טביעת אצבע ב"עוד"'); } return draw(); }
  try { const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'My Bank' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'kupa', displayName: 'My Bank' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' } } }); S.set.lock.cred = b64(c.rawId); await store(); toast('טביעת האצבע הופעלה'); } catch (e) { toast('הטלפון לא אישר טביעת אצבע'); }
  draw();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hidden = Date.now(); else if (S.set.lock && !locked && Date.now() - hidden > 6e4) { locked = true; codeShown = false; PIN = ''; if (dlg.open) dlg.close(''); draw(); }  if (!document.hidden) setTimeout(fingerFirst, 60); });

/* Ask the phone's own permission question, then switch the daily check on */
async function notifyOn(asked) {
  if (PH) {
    const had = PH.canNotify(), on = had || await phone('notify', () => PH.askNotify());
    if (on) { plan(); if (asked || !had) { PH.notifyNow('hello', 'ההתראות פעילות'); toast('ההתראות פעילות'); } }
    else if (asked) toast('ההתראות חסומות. אפשר להפעיל אותן בהגדרות הטלפון, תחת MB');
    return on ? 'granted' : 'denied';
  }
  const had = Notification.permission === 'granted', p = had ? 'granted' : await Notification.requestPermission();
  if (p !== 'granted') { if (asked) toast('ההתראות חסומות בהגדרות הטלפון'); return p; }
  const r = await navigator.serviceWorker.ready; let auto = false;
  try { await r.periodicSync.register('remind', { minInterval: 432e5 }); auto = true; } catch (e) { }
  if (asked || !had) { await r.showNotification('My Bank', { body: 'ההתראות פעילות', icon: 'icon-192.png', dir: 'rtl' }); toast(auto ? 'ההתראות פעילות' : 'התראות יופיעו כשהאפליקציה פתוחה. לתזכורת בטוחה הוסף ליומן'); }
  return p;
}
/* The first time the installed app opens it asks by itself, once. Some phones only allow the question after a touch. */
async function firstAsk() {
  if (!canNotify()) return;
  if (PH) { let was; try { was = localStorage.getItem('kupa-asked'); localStorage.setItem('kupa-asked', '1'); } catch (e) { } return was ? plan() : notifyOn(false); }
  if (Notification.permission === 'granted') return notifyOn(false).catch(() => {});
  if (Notification.permission !== 'default' || !matchMedia('(display-mode: standalone)').matches) return;
  const KEY = 'kupa-asked'; try { if (localStorage.getItem(KEY)) return; } catch (e) { }
  const ask1 = async () => { const p = await notifyOn(false).catch(() => 'default'); if (p !== 'default') try { localStorage.setItem(KEY, '1'); } catch (e) { } return p; };
  if (await ask1() === 'default') document.addEventListener('click', () => { try { localStorage.setItem(KEY, '1'); } catch (e) { } ask1(); }, { once: true });
}

/* ---------- what each button does ---------- */
const A = {
  go: v => { F = null; go(v); },
  find: () => { Q = { text: '', kind: '' }; go('find'); draw(); $('#q')?.focus(); }, qkind: v => { Q.kind = v; draw(); },
  found: v => { M = near(S.items.find(i => i.id === v)); return openItem(v); },
  m: v => { M = +v ? addM(M, +v) : cur(); draw(); }, pick: v => { M = v; draw(); }, half: v => { half = !!+v; draw(); },
  add: v => { F = fresh(v); go('add'); }, edit: openItem, cat: v => { CAT = v; go('cat'); },
  wd: v => { F.week = +v; draw(); },
  kind: v => { F.kind = v; if ((v !== 'maaser' && F.rep === 'week') || (v !== 'exp' && F.rep === 'pay')) F.rep = 'once'; F.fund = false; F.goal = ''; draw(); }, rep: v => { F.rep = v; draw(); }, when: v => { F.when = v; draw(); },
  src: v => { F.src = v === 'goal' ? S.goals[0].id : v; draw(); }, pickcat: v => { F.cat = v; draw(); }, y: v => { F.year += +v; draw(); }, pm: v => { F.months[v] = !F.months[v]; draw(); },
  photo: () => $('#file').click(), unphoto: () => { F.photo = null; draw(); }, saveitem: saveItem, delitem: delItem,
  budget: async () => { const b = num($('#bud').value); b ? S.budgets[CAT] = b : delete S.budgets[CAT]; if (await store()) toast(b ? 'התקציב נשמר' : 'התקציב הוסר'); draw(); },
  rate: async v => { S.rates = S.rates.filter(r => r.from < M); S.rates.push({ from: M, rate: +v }); if (await store()) toast(`${v}% מ${monthFull(M)} והלאה`); draw(); },
  goal: v => { G = { kind: v, name: '', target: '', open: '' }; go('goal'); }, goaledit: v => { G = { ...S.goals.find(g => g.id === v) }; go('goal'); },
  goalsave: async () => { const name = String(G.name).trim(), target = num(G.target); if (!name) return miss('צריך לכתוב שם', '#gname'); if (!target) return miss('צריך לכתוב כמה רוצים לצבור', '#gtarget'); const n = { id: G.id || uid(), kind: G.kind, name, target, open: num(G.open) }, i = S.goals.findIndex(g => g.id === n.id); i < 0 ? S.goals.push(n) : S.goals[i] = n; G = null; go(n.kind === 'fund' ? 'funds' : 'save'); if (await store()) toast('נשמר'); else draw(); },
  goaldel: async () => { if (!await ask('מחיקה של ' + esc(G.name), 'היעד יימחק. ההפקדות עצמן יישארו רשומות בחודשים שלהן.', [['yes', 'למחוק', ''], ['', 'ביטול', 'quiet']])) return; const k = G.kind; S.goals = S.goals.filter(g => g.id !== G.id); G = null; if (await store()) toast('נמחק'); go(k === 'fund' ? 'funds' : 'save'); },
  set: async v => {
    if (v === 'lock') { if (!S.set.lock) { F = null; PIN = ''; return go('pin'); } S.set.lock = null; toast('הנעילה בוטלה'); }
    else if (v === 'finger') { if (!S.set.lock.cred) return addFinger(); delete S.set.lock.cred; S.set.lock.codeOnly = true; }
    else S.set[v] = !S.set[v];
    await store(); draw();
  },
  shoot: () => $('#shoot').click(), choose: () => $('#choose').click(), rcat: v => { RCAT = v; draw(); }, rpick: v => { Q2[0].cat = v; draw(); }, keep: keepReceipt,
  drop: () => { Q2.shift(); go(Q2.length ? 'scan' : 'recs'); }, dropall: () => { Q2 = []; go('recs'); }, byhand: () => { Object.assign(Q2[0], { st: 'hand', sure: true }); draw(); },
  zoom: () => ask('הקבלה', `<img class="shot" alt="הקבלה" src="${Q2[0].pic}">`, [['', 'סגירה']]),
  code: () => { codeShown = true; draw(); },
  retry: async () => { if (await store()) toast('נשמר'); draw(); },
  key, finger, backup, restore: () => $('#bfile').click(),
  forgot: async () => { if (!await ask('שכחת את הקוד?', 'כדי להיכנס צריך למחוק את כל הנתונים מהטלפון, ואחר כך אפשר לשחזר מקובץ גיבוי. בלי גיבוי הנתונים יאבדו.', [['', 'חזרה', ''], ['wipe', 'למחוק הכול', 'line']])) return; S = blank(); await DB.clear('rec').catch(() => {}); await store(); locked = false; PIN = ''; tries = 0; go('more'); draw(); },
  xlsx: () => give('kupa-' + now() + '.xlsx', book(S, cur()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
  ics: async () => { if (await give('kupa-reminders.ics', calendar(S, new Date()), 'text/calendar')) toast('פתח את הקובץ כדי להוסיף ליומן'); },
  notify: () => notifyOn(true)
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || busy) return;
  const slow = /^(keep|saveitem|delitem|goalsave|goaldel|restore|backup)$/.test(b.dataset.a); if (slow) busy = true;
  Promise.resolve().then(() => A[b.dataset.a](b.dataset.v)).catch(x => toast('משהו השתבש: ' + (x && x.message || x))).finally(() => { if (slow) busy = false; }); });
document.addEventListener('input', e => {
  document.querySelectorAll('.err').forEach(x => x.remove()); e.target.classList.remove('bad-in');
  const t = e.target; if (t.id === 'q') { Q.text = t.value; $('#found').innerHTML = found(); } if (t.dataset.r && Q2[0]) Q2[0][t.dataset.r] = t.value; if (t.dataset.f && F) F[t.dataset.f] = t.value; if (t.dataset.g && G) G[t.dataset.g] = t.value;
  if (t.dataset.f === 'amt' || t.dataset.f === 'start' || t.dataset.f === 'n') { const n = $('#note'), d = document.createElement('div'); d.innerHTML = V.add(); n.innerHTML = d.querySelector('#note').innerHTML; }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'srcg') F.src = t.value; if (t.id === 'goal') F.goal = t.value;
  if ((t.id === 'shoot' || t.id === 'choose') && t.files.length) { const l = [...t.files]; t.value = ''; return takeReceipts(l); }
  if (t.id === 'file' && t.files[0] && F?.kind === 'exp' && F.src === 'exp' && !F.id && !num(F.amt)) { const l = [...t.files]; F = null; return takeReceipts(l); }
  if (t.id === 'file' && t.files[0]) { try { F.photo = await shrink(t.files[0]); } catch (x) { toast('אי אפשר לקרוא את התמונה הזאת'); } draw(); }
  if (t.id === 'bfile' && t.files[0]) { const f = t.files[0]; t.value = ''; restore(f); }
});
document.addEventListener('keydown', e => { if ((locked || view() === 'pin') && !dlg.open) { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('x'); } });
addEventListener('hashchange', () => { if (view() !== 'add' && view() !== 'pin') F = null; if (view() !== 'pin' && !locked) PIN = ''; draw(); });

/* ---------- start ---------- */
(async () => {
  try { const d = await DB.get('kv', 'db'); S = { ...blank(), ...d, set: { ...blank().set, ...d?.set } }; if (S.items.length) S.born ||= now(); } catch (e) { storeOK = false; }
  locked = !!S.set.lock;
  window.claude?.hot?.snapshot(() => view() === 'pin' ? {} : { F, G, M, CAT });
  const boot = d => { if (d?.M) ({ F, G, M, CAT } = d); draw(); };
  window.claude?.hot?.ready ? claude.hot.ready(boot) : boot(window.claude?.hot?.data);
  inbox(); fingerFirst();
  if (window.claude?.use) claude.use('downloads').then(d => saver = d);
  else if ('serviceWorker' in navigator && top === self && /^http/.test(location.protocol)) {
    const old = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (old && !F && !G && !PIN) location.reload(); });
    navigator.serviceWorker.register('sw.js').catch(() => {});
    firstAsk();
    if ('Notification' in self && Notification.permission === 'granted') navigator.serviceWorker.ready.then(async r => { const sent = await DB.get('kv', 'sent') || {}; for (const n of reminders(S, new Date())) if (!sent[n.key]) { await r.showNotification('My Bank', { body: n.text, tag: n.key, icon: 'icon-192.png', dir: 'rtl' }); sent[n.key] = Date.now(); } await DB.put('kv', 'sent', sent); });
  }
})();
