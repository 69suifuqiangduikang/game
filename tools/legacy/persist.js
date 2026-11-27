/* Check that run saves survive a real page reload and can be listed/loaded.
   usage: node tools/persist.js <url> */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.argv[2] || 'file:///E:/dsh-dev/game/index.html';
const outPng = process.argv[3] || 'previews/persist-list.png';
const port = 9333 + Math.floor(Math.random() * 400);
const udd = path.join(os.tmpdir(), 'dsc-persist-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-breakpad', '--no-first-run',
    '--hide-scrollbars', '--window-size=1280,800', '--remote-debugging-port=' + port,
    '--user-data-dir=' + udd, 'about:blank'
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 80; i++) {
    try { version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); break; }
    catch (e) { await sleep(150); }
  }
  if (!version) { console.error('chrome did not start'); proc.kill(); process.exit(1); }

  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params) => new Promise((res, rej) => {
    const myId = ++id; pending.set(myId, { res, rej });
    ws.send(JSON.stringify({ id: myId, method, params: params || {} }));
  });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, Buffer.from(s.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1800);

  const storeOk = await evalJs(`(function(){try{localStorage.clear();localStorage.setItem('__t','1');var v=localStorage.getItem('__t');localStorage.removeItem('__t');return v;}catch(e){return 'ERR:'+e.message;}})()`);

  const before = await evalJs(`(async () => {
    const g = DSC.game;
    g.start(111, 'warrior'); g.gotoLevel(2); g.saveRun();
    g.start(222, 'ranger'); g.gotoLevel(3);
    const p = g.player();
    p.talents.push('r1', 'r3'); g.giveBook('might', 3);
    p.kills = 9; p.hp = 77;
    g.saveRun();
    return { state: g.state(), count: g.saves().length, ids: g.saves().map(s => s.cls) };
  })()`);

  await send('Page.reload', { ignoreCache: true });
  await sleep(2200);
  await shot('previews/title-saves.png');

  const title = await evalJs(`(() => {
    const c = document.getElementById('btn-continue'), l = document.getElementById('btn-load'), h = document.getElementById('btn-help');
    return { continueVisible: c && !c.classList.contains('hidden'), loadVisible: l && !l.classList.contains('hidden'),
             helpVisible: h && !h.classList.contains('hidden') };
  })()`);

  const list = await evalJs(`(async () => {
    document.getElementById('btn-load').click();
    await new Promise(r => setTimeout(r, 120));
    const rows = document.querySelectorAll('#save-list .save-row');
    return { screen: DSC.game.state(), rows: rows.length,
             first: rows[0] ? rows[0].innerText.replace(/\\n/g, ' | ') : null };
  })()`);
  await shot('previews/saves-list.png');

  const loaded = await evalJs(`(async () => {
    document.querySelector('#save-list .save-row').click();
    await new Promise(r => setTimeout(r, 160));
    const p = DSC.game.player();
    return { state: DSC.game.state(), floor: document.getElementById('floor-text').textContent.trim(),
             cls: p.cls, hp: p.hp, hpMax: p.hpMax, talents: p.talents.join(','), books: p.books.map(b => b.id + b.tier).join(',') };
  })()`);

  const deleted = await evalJs(`(async () => {
    const g = DSC.game;
    const first = g.saves()[0];
    g.deleteSave(first.id);
    return { left: g.saves().length, ids: g.saves().map(s => s.cls) };
  })()`);

  let statsShot = null;
  if (errors.length === 0) {
    await evalJs(`(() => { DSC.game.openStats(); return 1; })()`);
    await sleep(150);
    await shot('previews/stats-panel.png');
    statsShot = await evalJs(`(() => { const el = document.getElementById('stats-panel'); return { visible: el && !el.classList.contains('hidden'), state: DSC.game.state() }; })()`);
    await evalJs(`(() => { DSC.game.closeStats(); return 1; })()`);
  }

  console.log(JSON.stringify({ storeOk, before, title, list, loaded, deleted, statsShot, errors }, null, 2));
  ws.close(); proc.kill(); await sleep(200); process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error('persist failed:', e.message); process.exit(1); });
