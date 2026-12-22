// Makes the image people see when a page is shared, from the page's own drawing.
// Start the site (npm run dev), then run: npm run share
// It opens each page in Chrome at half size and double sharpness, so the marks
// stay visible when a chat app shrinks the picture to the width of a phone.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const site = process.argv[2] ?? 'http://localhost:4000';
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const folder = 'assets/share';
const SETTLE = 9000;

const CARD = `
  :root { --stacked: 0 !important; color-scheme: light !important; }
  ::-webkit-scrollbar, .line, .prose, .more, .entries, .skip { display: none !important; }
  .home, .poster { height: 315px !important; min-height: 0 !important; padding: 0 !important; }
  .words { width: 262px !important; padding: 22px 0 0 26px !important; }
  .words p { display: none !important; }
  .words h1 { width: 330px !important; margin: 0 !important; font-size: 30px !important; line-height: 32px !important; letter-spacing: -0.022em !important; }
`;

const sleep = (time) => new Promise((resolve) => { setTimeout(resolve, time); });

const shoot = async (path, port) => {
  const profile = mkdtempSync(join(tmpdir(), 'share-'));
  const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let tab = null;
    for (let i = 0; i < 60 && !tab; i += 1) {
      await sleep(250);
      const tabs = await fetch(`http://127.0.0.1:${port}/json`).then((reply) => reply.json(), () => []);
      tab = tabs.find(({ type }) => type === 'page');
    }
    if (!tab) throw new Error('Chrome did not start');
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => { socket.onopen = resolve; });
    const waiting = new Map();
    let id = 0;
    socket.onmessage = ({ data }) => {
      const reply = JSON.parse(data);
      waiting.get(reply.id)?.(reply.result);
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 600, height: 315, deviceScaleFactor: 2, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    const add = `new MutationObserver((_, watch) => { if (!document.head) return; watch.disconnect();
      const style = document.createElement('style'); style.textContent = ${JSON.stringify(CARD)}; document.documentElement.append(style); }).observe(document, { childList: true, subtree: true })`;
    await send('Page.addScriptToEvaluateOnNewDocument', { source: add });
    await send('Page.navigate', { url: site + path });
    await sleep(SETTLE);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const name = path.split('/').filter(Boolean).pop() ?? 'home';
    writeFileSync(join(folder, `${name}.png`), Buffer.from(data, 'base64'));
    socket.close();
    console.log(`${folder}/${name}.png`);
  } finally {
    browser.kill();
    await sleep(400);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
};

const map = await fetch(`${site}/sitemap.xml`).then((reply) => reply.text());
const paths = [...map.matchAll(/<loc>\s*https?:\/\/[^/<]+([^<\s]*)/g)]
  .map(([, path]) => path || '/')
  .filter((path) => path === '/' || /^\/(blog|tutorials)\/[^/]+\/$/.test(path));
mkdirSync(folder, { recursive: true });
// A few at a time, so a long list of essays does not open a browser for each.
for (let i = 0; i < paths.length; i += 4) {
  await Promise.all(paths.slice(i, i + 4).map((path, k) => shoot(path, 9400 + k)));
}
