// 客戶養護月報預覽頁本機測試（假後端＋現場產的示範 PDF；Playwright 用系統已裝的 Chrome）。不連後端。
// 用法：node bin/care-issued-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
//   PDFJS_DIR＝pdf.min.js 與 pdf.worker.min.js 所在資料夾（預設 /tmp，沒有就直接從 CDN 拿）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2] || '', PDFJS_DIR = process.env.PDFJS_DIR || '/tmp';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/', ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const FILES = 'https://files.example.com/', CODE = '0123456789ab4cde8f0123456789abcd';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
const good = (o) => Object.assign({ ok: true, clientName: '示範花店', siteName: '示範一館', ym: '2026-11', pages: 3, previewUrl: FILES + 'a.pdf?token=1', downloadUrl: FILES + 'a.pdf?token=1&download=x.pdf', expiresInSec: 600 }, o || {});

let PDF;
async function open(browser, o) {
  o = Object.assign({ w: 390, h: 844, cid: CODE }, o);
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 2, acceptDownloads: true, userAgent: o.ua });
  const st = { asks: [], files: [], refs: [], log: [] };
  await ctx.route('**/*', async (route) => {
    const rq = route.request(), u = rq.url(), p0 = u.split('?')[0], cors = { 'access-control-allow-origin': '*' };
    if (p0.indexOf(BASE) !== 0 && rq.headers().referer) st.refs.push(u);
    if (p0.indexOf(BASE) === 0) { const f = path.join(ROOT, p0.slice(BASE.length)); return fs.existsSync(f) ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(f, 'utf8') }) : route.fulfill({ status: 404, body: '' }); }
    if (/pdf\.js\/3\.11\.174/.test(u)) { if (o.noLib) return route.abort('failed'); if (o.badWorker && /worker/.test(u)) return route.fulfill({ contentType: 'application/javascript', headers: cors, body: 'self.x=1' }); const f = path.join(PDFJS_DIR, path.basename(p0)); return fs.existsSync(f) ? route.fulfill({ contentType: 'application/javascript', headers: cors, body: fs.readFileSync(f) }) : route.continue(); }
    if (p0 === ENGINE) {
      st.asks.push({ method: rq.method(), url: u, body: rq.postData() });
      const r = typeof o.reply === 'function' ? o.reply(st.asks.length) : (o.reply || { body: good() });
      if (r.hang) return; if (r.abort) return route.abort('failed');
      return route.fulfill({ status: r.http || 200, contentType: r.raw ? 'text/html' : 'application/json', headers: cors, body: r.raw || JSON.stringify(r.body) });
    }
    if (p0.indexOf(FILES) === 0) { st.files.push(u); if (o.noFile) return route.fulfill({ status: 400, headers: cors, body: '{}' }); return route.fulfill({ contentType: 'application/pdf', headers: Object.assign(/download=/.test(u) ? { 'content-disposition': 'attachment; filename="demo.pdf"' } : {}, cors), body: PDF }); }
    return route.fulfill({ status: 204, body: '' });
  });
  const pg = await ctx.newPage();
  pg.on('console', (m) => st.log.push(m.text())); pg.on('pageerror', (e) => st.log.push('PAGEERROR ' + e.message));
  if (o.clock) await pg.clock.install();
  await pg.goto(BASE + 'care/issued.html?cid=' + o.cid + (o.extra || ''), { waitUntil: 'commit' });
  await pg.waitForTimeout(o.wait || 1500);
  return { ctx, pg, st };
}
const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const text = (pg) => pg.evaluate(() => document.body.innerText);
const kind = (pg) => pg.evaluate(() => document.getElementById('state').getAttribute('data-kind'));
const wide = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
const clean = (st, m) => { ok(!st.log.some((x) => x.indexOf(CODE) >= 0), m + '：console 沒有連結碼'); ok(!st.log.some((x) => /PAGEERROR/.test(x)), m + '：沒有程式錯誤 ' + st.log.join(' ')); ok(!st.refs.length, m + '：對外請求不帶來源網址'); };

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  { const p = await browser.newPage(); await p.setContent('<style>div{page-break-after:always;font:28px sans-serif;height:900px}</style><div>示範月報 第一頁</div><div>第二頁</div><p>第三頁</p>'); PDF = await p.pdf({ format: 'A4' }); await p.close(); }
  let r, t;

  for (const [n, w, h] of [['m', 390, 844], ['d', 1280, 900]]) {
    r = await open(browser, { w, h, wait: 2500 }); t = await text(r.pg);
    ok(/示範花店/.test(t) && /示範一館/.test(t) && /2026 年 11 月養護月報/.test(t) && /共 3 頁/.test(t), n + ' 顯示名稱月份頁數');
    ok(await r.pg.evaluate(() => document.querySelectorAll('.page canvas').length) >= 1, n + ' 有畫出 PDF'); ok(!await wide(r.pg), n + ' 沒有橫向捲動');
    ok(r.st.asks.length === 1 && r.st.asks[0].method === 'POST' && r.st.asks[0].url.indexOf(CODE) < 0 && JSON.parse(r.st.asks[0].body).code === CODE, n + ' 連結碼只在 body');
    ok(await r.pg.evaluate(() => /noindex/.test(document.querySelector('meta[name=robots]').content) && document.querySelector('meta[name=referrer]').content === 'no-referrer'), n + ' noindex 與 no-referrer');
    await shot(r.pg, 'issued-ok-' + n);
    const [dl] = await Promise.all([r.pg.waitForEvent('download', { timeout: 5000 }), r.pg.click('#dl')]);
    ok(/download=/.test(dl.url()) && r.st.asks.length === 1, n + ' 時間內下載不重新要網址'); clean(r.st, n); await r.ctx.close();
  }

  r = await open(browser, { reply: { hang: true }, wait: 500 }); ok(await kind(r.pg) === 'loading', '讀取中'); await shot(r.pg, 'issued-loading-m'); await r.ctx.close();
  const states = [
    ['invalid', { http: 404, body: { ok: false, error: 'link_invalid', retryable: false } }, 'invalid', false],
    ['limited', { http: 429, body: { ok: false, error: 'rate_limited', retryable: true } }, 'limited', true],
    ['later', { http: 503, body: { ok: false, error: 'temporarily_unavailable', retryable: true } }, 'later', true],
    ['off401', { http: 401, body: { ok: false, error: 'unauthorized' } }, 'later', true],
    ['off405', { http: 405, body: { ok: false, error: 'method_not_allowed' } }, 'later', true],
    ['other404', { http: 404, body: { ok: false, error: 'not_found' } }, 'later', true],
    ['garbage', { raw: '<html>x</html>' }, 'later', true],
    ['offline', { abort: true }, 'later', true],
    ['http', { body: good({ previewUrl: 'http://files.example.com/a.pdf' }) }, 'later', true],
    ['script', { body: good({ downloadUrl: 'javascript:window.__xss=1' }) }, 'later', true],
  ];
  for (const [name, reply, want, retry] of states) {
    r = await open(browser, { reply, wait: 700 }); t = await text(r.pg);
    ok(await kind(r.pg) === want, name + ' 畫面是 ' + want + '，得到 ' + await kind(r.pg)); ok(await r.pg.isVisible('#stGo') === retry, name + ' 重試鈕'); ok(!await r.pg.isVisible('#dl'), name + ' 沒有下載鈕');
    ok(want === 'invalid' || !/無效|撤下/.test(t), name + ' 沒有說成連結無效'); ok(t.indexOf(CODE) < 0, name + ' 畫面沒有連結碼'); clean(r.st, name);
    if (['invalid', 'limited', 'later'].includes(name)) { await shot(r.pg, 'issued-' + name + '-m'); await r.pg.setViewportSize({ width: 1280, height: 900 }); await shot(r.pg, 'issued-' + name + '-d'); }
    await r.ctx.close();
  }
  r = await open(browser, { cid: '', wait: 400 }); ok(await kind(r.pg) === 'invalid' && !r.st.asks.length, '沒帶連結碼：不打後端'); await r.ctx.close();
  r = await open(browser, { reply: (n) => n === 1 ? { http: 503, body: {} } : { body: good() }, wait: 700 }); await r.pg.click('#stGo'); await r.pg.waitForTimeout(1200); ok(await r.pg.isVisible('#dl'), '暫時打不開按重試會好'); await r.ctx.close();
  r = await open(browser, { clock: 1, reply: (n) => n === 1 ? { http: 429, body: {} } : { body: good() }, wait: 700 }); ok(await r.pg.isDisabled('#stGo'), '太頻繁：先不能按'); await r.pg.clock.fastForward(61000); await r.pg.waitForTimeout(200); ok(!await r.pg.isDisabled('#stGo'), '太頻繁：一分鐘後能按'); await r.ctx.close();

  const late = async (second) => { const x = await open(browser, { clock: 1, reply: (n) => n === 1 ? { body: good() } : second, wait: 1500 }); await x.pg.clock.fastForward(560000); return x; };
  r = await late({ body: good({ downloadUrl: FILES + 'a.pdf?token=2&download=x.pdf' }) });
  { const [dl] = await Promise.all([r.pg.waitForEvent('download', { timeout: 5000 }), r.pg.click('#dl')]); ok(/token=2/.test(dl.url()) && r.st.asks.length === 2, '停太久：下載前重新拿網址'); } await r.ctx.close();
  r = await late({ http: 404, body: { ok: false, error: 'link_invalid' } }); await r.pg.click('#dl'); await r.pg.waitForTimeout(500); ok(await kind(r.pg) === 'withdrawn' && !await r.pg.isVisible('#pages') && !r.st.files.some((u) => /download=/.test(u)), '停太久後已撤下：收掉預覽、不下載'); await shot(r.pg, 'issued-withdrawn-m'); await r.ctx.close();
  for (const [http, say] of [[503, /暫時拿不到檔案/], [429, /一分鐘後/]]) { r = await late({ http, body: { ok: false } }); await r.pg.click('#dl'); await r.pg.waitForTimeout(500); ok(say.test(await text(r.pg)) && await r.pg.isVisible('#doc') && !await r.pg.isDisabled('#dl'), '重新拿網址 ' + http + '：留著預覽、說明、可再按'); if (http === 503) await shot(r.pg, 'issued-refresh-fail-m'); await r.ctx.close(); }

  for (const o of [{ noLib: 1 }, { noFile: 1 }, { badWorker: 1 }]) { r = await open(browser, Object.assign({ wait: 1200 }, o)); ok(/畫不出預覽/.test(await text(r.pg)) && await r.pg.isVisible('#dl') && await r.pg.isVisible('#pvGo'), '預覽失敗仍可下載 ' + JSON.stringify(o)); clean(r.st, '預覽失敗'); if (o.noLib) await shot(r.pg, 'issued-nopreview-m'); await r.ctx.close(); }
  r = await open(browser, { reply: { body: good({ clientName: '<img src=x onerror="window.__xss=1">', siteName: '' }) } }); ok(!await r.pg.evaluate(() => window.__xss) && /<img/.test(await text(r.pg)), '名稱當文字顯示'); await r.ctx.close();
  r = await open(browser, { ua: 'Mozilla/5.0 (iPhone) Safari Line/14.0' }); await r.pg.click('#dl'); await r.pg.waitForTimeout(800); ok(/openExternalBrowser=1/.test(r.pg.url()) && r.pg.url().indexOf('cid=' + CODE) > 0, 'LINE 內按下載：改用外部瀏覽器'); await r.ctx.close();

  await browser.close();
  console.log('通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
})();
