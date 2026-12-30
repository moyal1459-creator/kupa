// talks to the page inside the debug build through its debugging port
const WebSocket = require('ws');
(async () => {
  const t = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, n) => { ws.on('open', r); ws.on('error', n); });
  let id = 0; const wait = new Map();
  ws.on('message', m => { const d = JSON.parse(m); if (wait.has(d.id)) wait.get(d.id)(d.result); });
  const run = js => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async()=>{${js}})()`, awaitPromise: true, userGesture: true, returnByValue: true } })); })
    .then(r => r.exceptionDetails ? 'threw: ' + (r.exceptionDetails.exception || {}).description : r.result.value);
  const ok = async (n, js) => { const v = await run(js); console.log((v === true ? 'PASS ' : 'FAIL ') + n + (v === true ? '' : ' ' + JSON.stringify(v))); if (v !== true) process.exitCode = 1; };
  if (process.argv[2] === 'reminder') {
    await ok('trial reminder set', 'PH.schedule(JSON.stringify([{at:Date.now()+20000,key:"check",text:"בדיקת תזכורת"}]));return true');
    ws.close(); return;
  }
  if (process.argv[2] === 'receipt') {
    if (process.argv[3] === 'gallery') await ok('gallery opened', 'Q2=[];go("recs");await new Promise(r=>setTimeout(r,800));document.querySelector("[data-a=choose]").click();return true');
    await ok('shared ' + process.argv[3] + ' is read', 'for(let i=0;i<160&&!(Q2[0]&&Q2[0].st!=="work");i++)await new Promise(r=>setTimeout(r,500));const r=Q2[0];if(!r)return "nothing arrived";return r.st==="ok"&&r.amt==="124.14"&&r.date==="2026-12-24"||JSON.stringify({...r,pic:0})');
    await ok('added to expenses', 'await new Promise(r=>setTimeout(r,1500));const n=S.items.length;await keepReceipt();return S.items.length===n+1&&view()==="recs"');
    ws.close(); return;
  }
  console.log(await run('return navigator.userAgent + " " + location.href + " " + innerWidth + "x" + innerHeight'));
  await ok('page open', 'return !!document.querySelector("#bless") && !!document.querySelector("#app").children.length');
  await ok('phone connected', 'return !!PH && typeof PH.hasFinger() === "boolean"');
  await ok('notifications allowed', 'return PH.canNotify()');
  await ok('saves', 'A.add("inc");await new Promise(r=>setTimeout(r,300));const i=document.querySelector("#amt");i.value="1200";i.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("[data-a=saveitem]").click();await new Promise(r=>setTimeout(r,800));return view()==="home"&&(await DB.get("kv","db")).items.length>0');
  await ok('reminders planned', 'A.add("exp");F.amt="50";F.name="ביטוח";F.rep="fix";F.day="15";await saveItem();return upcoming(S,new Date()).length>0');
  await ok('kept for no internet', 'const r=await navigator.serviceWorker.ready;return !!r.active');
  await ok('layout fits', 'return document.documentElement.scrollWidth<=innerWidth');
  ws.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
