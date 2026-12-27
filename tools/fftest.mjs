// node tools/fftest.mjs [URL] [--hz=144] : the player in headless Firefox (WebDriver BiDi, muted).  In every scene, at every refresh of
// 3 s of play: the picture clock (js/smoothclock.js), the audio clock, the 70 Hz tick and the picture; then pause, jumps, a stop of the sound.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = new URL('../site/', import.meta.url).pathname, args = process.argv.slice(2);
const HZ = Number(args.find(a => a.startsWith('--hz='))?.slice(5) || 60);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_ = args.find(a => !a.startsWith('--')) || `http://127.0.0.1:${server.address().port}/`;
const free = p => new Promise(r => { const s = http.createServer().once('error', () => r(false)).listen(p, '127.0.0.1', () => s.close(() => r(true))); });
let port; do port = 9700 + Math.floor(Math.random() * 90); while (!await free(port));
const prof = fs.mkdtempSync(path.join(os.homedir(), 'snap/firefox/common/zilog-'));     // snap Firefox reads its profile only there
fs.writeFileSync(path.join(prof, 'user.js'), ['"browser.shell.checkDefaultBrowser", false', '"media.volume_scale", "0.0"', '"media.autoplay.default", 0',
  '"media.autoplay.blocking_policy", 0', '"media.autoplay.block-webaudio", false', `"layout.frame_rate", ${HZ}`].map(p => `user_pref(${p});\n`).join(''));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', prof, `--remote-debugging-port=${port}`], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, fails = 0; const pend = new Map(), errors = [];
for (let i = 0; i < 100 && !ws; i++) { await sleep(300); try { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((a, b) => { w.onopen = a; w.onerror = b; }); ws = w; } catch {} }
const finish = async () => { ws?.close(); ff.kill(); server.close(); await sleep(1500); fs.rmSync(prof, { recursive: true, force: true }); process.exit(fails ? 1 : 0); };
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
if (!ws) { check(false, 'no connection to Firefox'); await finish(); }
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'log.entryAdded' && d.params.level === 'error') errors.push(d.params.text); };
const send = (method, params = {}) => new Promise(r => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });
const context = (await send('browsingContext.getTree')).result.contexts[0].context;
const run = async code => {
  const r = await send('script.evaluate', { expression: `(async () => JSON.stringify(await (async () => { ${code} })()))()`, target: { context }, awaitPromise: true });
  if (r.error || r.result.type === 'exception') throw new Error(r.message || r.result.exceptionDetails.text);
  return r.result.result.value === undefined ? null : JSON.parse(r.result.result.value);
};
try {
  await send('browsingContext.navigate', { context, url: URL_, wait: 'complete' });
  for (let i = 0; i < 200 && !await run('return !!window.__player'); i++) await sleep(200);
  // [refresh, picture clock, audio clock, tick, picture] at every refresh, looked at after the player's own callback
  await run(`const p = __player; window.__watch = secs => new Promise(done => { const rows = [], end = performance.now() + secs * 1000;
    (function look(now) { const d = new Uint32Array(p.img.data.buffer); let h = 0; for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619);
      if (now) rows.push([now / 1000, p.t, p.audio.time, Math.floor(p.t * 70), h]); if (performance.now() < end) requestAnimationFrame(look); else done(rows); })(); });`);
  await run("document.querySelector('#bplay').click()"); await sleep(3000);
  const scenes = await run('return __player.demo.scenes.map((s, i) => ({ name: s.name, at: __player.demo.secOf(s.start) }))');
  const count = (rows, f) => rows.filter((r, i) => i && f(r, rows[i - 1])).length;
  const look = rows => { const secs = rows.at(-1)[0] - rows[0][0], off = rows.map(r => (r[1] - r[2]) * 1000);
    return { secs, hz: (rows.length - 1) / secs, ticks: count(rows, (r, q) => r[3] !== q[3]) / secs, pictures: count(rows, (r, q) => r[4] !== q[4]) / secs,
      same: count(rows, (r, q) => r[3] === q[3] && r[4] !== q[4]), back: count(rows, (r, q) => r[1] < q[1]), off: off.reduce((a, b) => a + b, 0) / off.length,
      worst: Math.max(...off.map(Math.abs)), gone: rows.at(-1)[1] - rows[0][1] }; };
  const say = s => `${s.off.toFixed(1)} ms from the audio clock (worst ${s.worst.toFixed(1)}), ${s.back} steps back`;
  console.log(`     load ${os.loadavg()[0].toFixed(1)}`);
  for (const [i, sc] of scenes.entries()) {
    await run(`__player.seek(${sc.at + 1.5})`); await sleep(500);
    const s = look(await run('return __watch(3)'));
    check(s.ticks > Math.min(s.hz, 70) * 0.97 && !s.back && !s.same && s.worst < 40,
      `scene ${i}: ${s.ticks.toFixed(1)} new ticks/s (${s.pictures.toFixed(1)} different pictures) at ${s.hz.toFixed(1)} refreshes/s, ${s.same} new pictures in the same tick; ${say(s)}`);
  }
  await run('__player.seek(20)'); await sleep(1500);
  const long = await run('return __watch(20)'), n = long.length >> 3, a = look(long.slice(0, n)).off, b = look(long.slice(-n)).off;
  check(Math.abs(a) < 8 && Math.abs(b) < 8, `20 s of play: ${a.toFixed(1)} ms from the audio clock at first, ${b.toFixed(1)} at the end`);
  const held = await run('__player.pause(); const t = __player.t; await new Promise(r => setTimeout(r, 1000)); return [t, __player.t]');
  check(held[0] === held[1], `pause holds ${held[0].toFixed(3)} s`);
  let r = await run('__player.play(); return [__player.t, ...await __watch(2)]'), s = look(r.slice(1));
  check(r[1][1] >= held[0] && r[1][1] - held[0] < 0.1 && !s.back && Math.abs(s.gone - s.secs) < 0.15, `play goes on at ${r[1][1].toFixed(3)} s: ${s.gone.toFixed(2)} s in ${s.secs.toFixed(2)} s, ${say(s)}`);
  // the worklet's jump can hold the audio clock for some 60 ms (measured with the player before this clock too): 0.1 s allowed
  for (const to of [150, 30]) {
    r = await run(`__player.seek(${to}); const t = __player.t; return [t, ...await __watch(2)]`); s = look(r.slice(1));
    check(r[0] === to && r[1][1] - to < 0.1 && r[1][1] >= to && !s.back && Math.abs(s.gone - s.secs) < 0.1, `a jump to ${to} s shows ${r[0]} s, then ${s.gone.toFixed(2)} s in ${s.secs.toFixed(2)} s, ${say(s)}`);
  }
  r = await run('const w = __watch(3.5), c = __player.audio.ctx; await c.suspend(); setTimeout(() => c.resume(), 1000); return w'); s = look(r);
  check(!s.back && Math.abs(look(r.slice(-60)).off) < 8, `the sound stops for 1 s: the picture waits (${s.gone.toFixed(2)} s in ${s.secs.toFixed(2)} s), ${say(s)}`);
  r = await run('__player.seek(__player.demo.duration - 1); return __watch(3)'); s = look(r);
  check(s.back === 1 && r.at(-1)[1] < 2.5, `the end: starts over once, at ${r.at(-1)[1].toFixed(2)} s after 3 s`);
} catch (e) { check(false, String(e)); }
check(!errors.length, `console errors: ${errors.length} ${errors.slice(0, 4).join(' | ')}`);
console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
await finish();
