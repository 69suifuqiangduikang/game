/* Shared headless harness: stub DOM/canvas + load the real game scripts. */
/* Headless smoke test: stub DOM + canvas, run the real scripts, drive the game. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);

let now = 1000;
let rafCb = null;

function gradient() {
  return { addColorStop() {} };
}
function makeCtx() {
  const c = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
    lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0,
    globalCompositeOperation: 'source-over', filter: 'none',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    setTransform() {}, setLineDash() {}, getLineDash() { return []; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, ellipse() {},
    quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, clip() {}, roundRect() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {},
    fillText() {}, strokeText() {}, measureText() { return { width: 10 }; },
    drawImage() {}, imageSmoothingEnabled: true,
    createRadialGradient: gradient, createLinearGradient: gradient, createPattern() { return null; }
  };
  return c;
}

function makeEl(tag) {
  const el = {
    tagName: tag, style: {}, children: [], textContent: '', width: 176, height: 176,
    _listeners: {}, _html: '',
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, on) { if (on === undefined) on = !this._s.has(c); if (on) this._s.add(c); else this._s.delete(c); return on; },
      contains(c) { return this._s.has(c); }
    },
    addEventListener(t, f) { (el._listeners[t] = el._listeners[t] || []).push(f); },
    appendChild(c) { el.children.push(c); return c; },
    click() { (el._listeners.click || []).forEach((f) => f({ button: 0 })); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 800 }; },
    getContext() { return makeCtx(); },
    querySelectorAll(sel) {
      const cls = sel.replace('.', '');
      return el.children.filter((c) => (c.className || '').split(' ').indexOf(cls) >= 0);
    },
    querySelector(sel) {
      const cls = sel.replace('.', '');
      return el.children.find((c) => (c.className || '').split(' ').indexOf(cls) >= 0) || null;
    },
    getAttribute(n) {
      if (n === 'data-class') return el.dataset ? el.dataset.class : null;
      return null;
    }
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html; },
    set(v) { el._html = v; el.children = []; }
  });
  return el;
}

const ids = {};
const winListeners = {};

function getEl(id) {
  if (!ids[id]) {
    const el = makeEl(id === 'cv' ? 'canvas' : 'div');
    el.id = id;
    ids[id] = el;
  }
  return ids[id];
}

const classCards = ['warrior', 'ranger', 'mage'].map((c) => {
  const el = makeEl('button');
  el.className = 'class-card' + (c === 'warrior' ? '' : ' locked');
  el.dataset = { class: c };
  const art = makeEl('canvas');
  art.className = 'cc-canvas';
  art.width = 472;
  art.height = 304;
  el.children.push(art);
  return el;
});

const documentStub = {
  readyState: 'complete',
  body: makeEl('body'),
  getElementById: getEl,
  createElement: (t) => makeEl(t),
  querySelectorAll: (sel) => (sel === '.class-card' ? classCards : []),
  addEventListener() {},
  hidden: false
};

const sandbox = {
  console,
  Math,
  Date,
  JSON,
  setTimeout: () => 0,
  clearTimeout: () => {},
  performance: { now: () => now },
  requestAnimationFrame: (cb) => { rafCb = cb; return 1; },
  document: documentStub,
  localStorage: {
    _d: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
    setItem(k, v) { this._d[k] = String(v); }
  },
  location: { search: '' }
};
sandbox.window = sandbox;
sandbox.addEventListener = (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); };
sandbox.innerWidth = 1280;
sandbox.innerHeight = 800;
sandbox.devicePixelRatio = 1;
sandbox.AudioContext = undefined;

vm.createContext(sandbox);

for (const src of srcs) {
  const code = fs.readFileSync(path.join(root, src), 'utf8');
  vm.runInContext(code, sandbox, { filename: src });
}

const DSC = sandbox.DSC;
function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}
function step(frames, dtMs) {
  dtMs = dtMs || 16;
  for (let i = 0; i < frames; i++) {
    now += dtMs;
    if (rafCb) rafCb(now);
  }
}
function fire(type, ev) {
  (winListeners[type] || []).forEach((f) => f(Object.assign({ preventDefault() {} }, ev)));
}


module.exports = { DSC, step, fire, getEl, sandbox };
