'use strict';
/* v3 专用 CDP 驱动：逐帧渲染用。
 * 3D 页面默认走硬件加速（ANGLE D3D11）；起不来就自动回退软件 WebGL（SwiftShader）。
 * 环境变量 ISO3D_RENDER=sw 强制软件光栅。Chrome 以 below_normal 优先级启动，不抢前台工作。 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CHROME_CANDIDATES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('找不到 Chrome');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const fileUrl = p => 'file:///' + p.replace(/\\/g, '/').replace(/ /g, '%20');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) { out[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true;
    else { out[a.slice(2)] = next; i++; }
  }
  return out;
}

/* 读出页面实际在用的 WebGL 渲染器，用来判断是显卡还是软件光栅 */
const RENDERER_JS = `(() => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); const e = g.getExtension('WEBGL_debug_renderer_info'); return String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); } catch (err) { return ''; } })()`;

/* 起一个 Chrome 并打开页面。hw=true 走硬件加速，false 走软件光栅 */
async function launch(htmlPath, { width, height, gl, wait, hw }) {
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = path.join(os.tmpdir(), 'kv3_chrome_' + port);
  const flags = [
    '--headless=new', '--hide-scrollbars', '--no-first-run', '--mute-audio',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    '--window-size=' + width + ',' + height,
    '--allow-file-access-from-files',
  ];
  if (!gl) flags.push('--disable-gpu');
  else if (hw) flags.push('--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl');
  else flags.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl');

  const chrome = spawn(findChrome(), flags.concat(['about:blank']), { stdio: 'ignore' });
  /* spawn 的 priority 选项在 Windows 上不生效，只能起来之后用 os.setPriority 降 */
  try { os.setPriority(chrome.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* 已退出或无权限，保持默认 */ }
  const shutdown = async () => {
    chrome.kill();
    await sleep(200);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  };

  try {
    let target = null;
    for (let i = 0; i < 80 && !target; i++) {
      await sleep(400);
      try {
        const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
        target = list.find(t => t.type === 'page');
      } catch (e) { /* 还没起来 */ }
    }
    if (!target) throw new Error('Chrome 没有起来');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result);
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const evalJS = async (expression, awaitPromise = false) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception || {}).description);
      }
      return r.result.value;
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: fileUrl(htmlPath) });
    await sleep(wait);
    const ready = evalJS('window.__ready', true);
    /* 硬件模式是第一次尝试：页面 30 秒没就绪就当显卡不可用，交给上层回退 */
    const info = hw
      ? await Promise.race([ready, sleep(30000).then(() => { throw new Error('页面 30 秒没有就绪'); })])
      : await ready;
    const renderer = gl ? await evalJS(RENDERER_JS) : '';

    return {
      info, send, evalJS, port, renderer,
      software: /swiftshader|llvmpipe|software|basic render/i.test(renderer),
      async shot(opts = {}) {
        const s = await send('Page.captureScreenshot', Object.assign({ format: 'jpeg', quality: 92 }, opts));
        return Buffer.from(s.data, 'base64');
      },
      async close() {
        try { ws.close(); } catch (e) { /* 已关 */ }
        await shutdown();
      },
    };
  } catch (e) {
    await shutdown();
    throw e;
  }
}

/* 打开页面。opts.gl=false 时不开 WebGL（纯 2D 页面用）。
 * 3D 页面先试硬件加速，失败（没有显卡、驱动被拦、页面起不来）就回退软件光栅。 */
async function openPage(htmlPath, { width = 1920, height = 1080, gl = true, wait = 1500 } = {}) {
  const o = { width, height, gl, wait };
  if (!gl || process.env.ISO3D_RENDER === 'sw') return launch(htmlPath, Object.assign(o, { hw: false }));
  try {
    return await launch(htmlPath, Object.assign(o, { hw: true }));
  } catch (e) {
    console.warn('硬件加速不可用（' + e.message + '），改用软件光栅');
    return launch(htmlPath, Object.assign(o, { hw: false }));
  }
}

module.exports = { openPage, parseArgs, findChrome, sleep, fileUrl };
