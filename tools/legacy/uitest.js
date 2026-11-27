/* Drive the real UI end to end: title -> select -> pause -> help -> save/quit ->
   save list -> load -> stats panel + tooltip -> abandon. usage: node tools/uitest.js */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.argv[2] || 'file:///E:/dsh-dev/game/index.html';
const port = 9333 + Math.floor(Math.random() * 400);
const udd = path.join(os.tmpdir(), 'dsc-ui-' + Date.now());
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
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, Buffer.from(s.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1600);
  await evalJs(`localStorage.clear()`);
  await send('Page.reload', { ignoreCache: true });
  await sleep(1600);

  const steps = {};

  steps.title = await evalJs(`(() => ({
    state: DSC.game.state(),
    buttons: ['btn-start','btn-continue','btn-load','btn-help'].map(id => ({ id, hidden: document.getElementById(id).classList.contains('hidden') }))
  }))()`);

  steps.select = await evalJs(`(async () => {
    document.getElementById('btn-start').click();
    await new Promise(r => setTimeout(r, 120));
    const st = DSC.game.state();
    document.querySelectorAll('.class-card')[0].click();
    await new Promise(r => setTimeout(r, 150));
    return { selectState: st, playState: DSC.game.state(), hud: getComputedStyle(document.getElementById('hud')).opacity };
  })()`);

  steps.pause = await evalJs(`(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise(r => setTimeout(r, 80));
    return { state: DSC.game.state(), visible: !document.getElementById('scr-pause').classList.contains('hidden'),
             buttons: ['btn-resume','btn-save-quit','btn-pause-restart','btn-pause-help'].map(id => !!document.getElementById(id)) };
  })()`);
  await shot('previews/ui-pause2.png');

  steps.help = await evalJs(`(async () => {
    document.getElementById('btn-pause-help').click();
    await new Promise(r => setTimeout(r, 100));
    return { state: DSC.game.state(), visible: !document.getElementById('scr-help').classList.contains('hidden'),
             rows: document.querySelectorAll('.help-row').length };
  })()`);
  await shot('previews/ui-help.png');

  steps.helpBack = await evalJs(`(async () => {
    document.getElementById('btn-help-back').click();
    await new Promise(r => setTimeout(r, 100));
    return { state: DSC.game.state(), pauseVisible: !document.getElementById('scr-pause').classList.contains('hidden') };
  })()`);

  steps.saveQuit = await evalJs(`(async () => {
    document.getElementById('btn-save-quit').click();
    await new Promise(r => setTimeout(r, 120));
    return { state: DSC.game.state(), saves: DSC.game.saves().length,
             continueVisible: !document.getElementById('btn-continue').classList.contains('hidden') };
  })()`);

  steps.loadList = await evalJs(`(async () => {
    document.getElementById('btn-load').click();
    await new Promise(r => setTimeout(r, 120));
    const rows = document.querySelectorAll('#save-list .save-row');
    if (rows.length) rows[0].click();
    await new Promise(r => setTimeout(r, 160));
    return { state: DSC.game.state(), rows: rows.length, floor: document.getElementById('floor-text').textContent.trim() };
  })()`);

  steps.stats = await evalJs(`(async () => {
    DSC.game.giveTalent('w1'); DSC.game.giveTalent('s1'); DSC.game.giveBook('leech', 2);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    await new Promise(r => setTimeout(r, 120));
    const panel = document.getElementById('stats-panel');
    const rows = panel.querySelectorAll('.tp-row');
    const books = panel.querySelectorAll('.bk-row');
    const row = rows[0] || books[0];
    if (row) row.dispatchEvent(new MouseEvent('mouseenter', { clientX: 400, clientY: 300, bubbles: false }));
    await new Promise(r => setTimeout(r, 80));
    const tip = document.getElementById('tooltip');
    const out = { state: DSC.game.state(), visible: !panel.classList.contains('hidden'),
                  talents: rows.length, books: books.length,
                  tipShown: !tip.classList.contains('hidden'), tipText: tip.textContent.slice(0, 80) };
    return out;
  })()`);
  await shot('previews/stats-panel2.png');
  steps.statsClose = await evalJs(`(async () => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'c' }));
    await new Promise(r => setTimeout(r, 80));
    return { state: DSC.game.state(), hidden: document.getElementById('stats-panel').classList.contains('hidden') };
  })()`);

  steps.statsFromPause = await evalJs(`(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise(r => setTimeout(r, 80));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    await new Promise(r => setTimeout(r, 80));
    const opened = DSC.game.state();
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'c' }));
    await new Promise(r => setTimeout(r, 80));
    return { opened, closed: DSC.game.state() };
  })()`);

  steps.abandon = await evalJs(`(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise(r => setTimeout(r, 100));
    document.getElementById('btn-pause-restart').click();
    await new Promise(r => setTimeout(r, 120));
    return { state: DSC.game.state(), saves: DSC.game.saves().length,
             continueHidden: document.getElementById('btn-continue').classList.contains('hidden') };
  })()`);
  await shot('previews/ui-title3.png');

  console.log(JSON.stringify({ steps, errors }, null, 2));
  ws.close(); proc.kill(); await sleep(200); process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error('uitest failed:', e.message); process.exit(1); });
