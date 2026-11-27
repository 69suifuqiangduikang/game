/* Drive the game in a real headless Chrome over CDP: read state, catch errors, screenshot.
   usage: node tools/cdp.js <url> [waitMs] [out.png] [exprFile] */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.argv[2];
const waitMs = Number(process.argv[3] || 2500);
const outPng = process.argv[4] || '';
const exprFile = process.argv[5] || '';
const port = 9333 + Math.floor(Math.random() * 400);
const udd = path.join(os.tmpdir(), 'dsc-cdp-' + Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-breakpad', '--no-first-run',
    '--hide-scrollbars', '--window-size=1280,800', '--remote-debugging-port=' + port,
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
    '--user-data-dir=' + udd, 'about:blank'
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 80; i++) {
    try {
      version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
      break;
    } catch (e) { await sleep(150); }
  }
  if (!version) { console.error('chrome did not start'); proc.kill(); process.exit(1); }

  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  const errors = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push(msg.params.type + ': ' + msg.params.args.map((a) => a.value !== undefined ? a.value : a.description).join(' '));
    }
    if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') errors.push('[log] ' + e.text + ' ' + (e.url || ''));
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params) => new Promise((res, rej) => {
    const myId = ++id;
    pending.set(myId, { res, rej });
    ws.send(JSON.stringify({ id: myId, method, params: params || {} }));
  });

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await sleep(waitMs);

  let result = null;
  if (exprFile) {
    const expr = fs.readFileSync(exprFile, 'utf8');
    const r = await send('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, userGesture: true
    });
    result = r.exceptionDetails
      ? { error: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text }
      : r.result.value;
  }

  if (outPng) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(outPng), { recursive: true });
    fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
  }

  console.log(JSON.stringify({ result, errors, logs: logs.slice(-12) }, null, 2));
  ws.close();
  proc.kill();
  await sleep(200);
  process.exit(0);
})().catch((e) => { console.error('cdp failed:', e.message); process.exit(1); });
