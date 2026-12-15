// 現場記錄頁測試：用假後端把 handover-edit.html 在無頭 Chrome 跑起來，走自動存檔、照片縮圖上傳、未盡事宜、記錄完成鎖定與 QR 碼、各種錯誤畫面、LINE 提示、版面寬度
// 用法：node bin/handover-edit-test.js [handover-edit.html] [--shots 截圖資料夾]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定。
// QR 碼比對用另一套獨立實作（Kazuhiko Arase 的 QRCode for JavaScript，MIT），位置用 QR_REF 指定，找不到就略過那一題。禁字清單用 FRONT_DENYLIST 指定
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const args = process.argv.slice(2);
const shotIdx = args.indexOf('--shots');
const SHOTS = shotIdx >= 0 ? args.splice(shotIdx, 2)[1] : '';
const FILE = args[0] || path.join(__dirname, '..', 'handover-edit.html');
const html = fs.readFileSync(FILE, 'utf8');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };

// ── 靜態檢查 ──
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
scripts.forEach((s, i) => { try { new vm.Script(s); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
const C = (re) => { const m = html.match(re); return m ? m[1] : null; };
const ENDPOINT = C(/var HO_ENDPOINT = '([^']+)'/);
const A = { view: C(/view: '([^']+)'/), save: C(/save: '([^']+)'/), photoAdd: C(/photoAdd: '([^']+)'/), photoRemove: C(/photoRemove: '([^']+)'/), finalize: C(/finalize: '([^']+)'/) };
ok(ENDPOINT && Object.values(A).every(Boolean), '端點與五個動作名是檔案上方的常數');
ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(html), '沒有 emoji');
ok(!/[—–─]/.test(html.replace(/\/\*[\s\S]*?\*\//g, '')), '頁面文字沒有破折號');
ok(!/box-shadow|gradient/.test(html), '不用陰影與漸層');
ok(![...html.matchAll(/border-radius:\s*(\d+)px/g)].some((m) => Number(m[1]) > 2 && Number(m[1]) !== 16), '圓角最多 2px');
ok(!/<script[^>]+src=/.test(html) && !/cdn|unpkg|jsdelivr|chart\.googleapis|api\.qrserver/i.test(html), '不載入外部程式、不呼叫外部 QR 服務');
ok(/MIT License/.test(html) && /nayuki/i.test(html), 'QR 產生程式註明來源與授權');
ok(/QS\.get\('eid'\)/.test(html), '記錄代碼參數用 eid');
const DENY = process.env.FRONT_DENYLIST || path.join(os.homedir(), '_lab/migration/O1-前端禁字清單.txt');
if (fs.existsSync(DENY)) {
  const words = fs.readFileSync(DENY, 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  const self = fs.readFileSync(__filename, 'utf8');
  const hits = words.filter((w) => html.includes(w) || self.includes(w));
  ok(!hits.length, '禁字清單掃描（頁面與測試檔）' + (hits.length ? '：' + hits.join('、') : ''));
} else console.log('skip 禁字清單不在本機，略過');

// QR 碼：頁內產生程式與另一套獨立實作逐格比對（同版本、同遮罩）
const qrCtx = {}; vm.createContext(qrCtx); vm.runInContext(scripts[0] + '\nthis.YzQr = YzQr;', qrCtx);
const REF = process.env.QR_REF || '/opt/homebrew/lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode';
let RefQR = null; try { RefQR = require(REF); } catch (e) { console.log('skip 找不到 QR 參考實作，略過逐格比對'); }
function sameAsRef(text, mask) {
  const q = qrCtx.YzQr.encode(text, mask);
  const a = new RefQR(q.version, 0); a.addData(text); a.makeImpl(false, q.mask);
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (a.modules[y][x] !== q.modules[y][x]) return false;
  return true;
}
if (RefQR) {
  let bad = 0, n = 0;
  for (const len of [10, 40, 80, 120, 200, 300]) for (let mk = 0; mk < 8; mk++) { n++; if (!sameAsRef('https://waynelin-yuzhi.github.io/yuzhi-liff/handover.html?cid=' + 'Ab9_-'.repeat(80).slice(0, len), mk)) bad++; }
  ok(bad === 0, 'QR 碼與獨立實作逐格一致（' + n + ' 組，含多個版本與八種遮罩）');
}

let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(os.homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const PAGE = ORIGIN + 'handover-edit.html';
const ECODE = 'EcodeTestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const CLIENT_URL = ORIGIN + 'handover.html?cid=ClientCodeAAAAAAAAAAAAAAAAAAAAAA';
const XSS = '<img src=x onerror="window.__x=1">';
function baseDoc(o) {
  return Object.assign({
    ok: true, rev: 1, no: 'HO-2026-0007', title: '完工驗收', clientName: '測試客戶股份有限公司', typeLabel: '完工驗收', note: '', stage: 'draft',
    recorder: '', recordedAt: null, lockedAt: null, pendingNotes: [],
    items: [
      { id: 'i1', area: '櫃檯', name: '落地植栽', spec: '琴葉榕＋水磨石圓筒盆（白）', qty: 1, unit: '盆', ourNote: '', photos: [] },
      { id: 'i2', area: '會議室', name: '桌上型植栽', spec: '蔓綠絨', qty: 1, unit: '盆', ourNote: '', photos: [] },
      { id: 'i3', area: '入口大廳靠窗那一側的長型花台', name: '落地植栽組合（大型）', spec: '天堂鳥＋龜背芋＋超長盆器名稱測試用陶盆霧面灰色款', qty: 12, unit: '盆', ourNote: '', photos: [] }
    ]
  }, o || {});
}
let JPEG = null;   // 假圖片庫給縮圖用

async function open(browser, query, o) {
  o = o || {};
  const ctx = o.ctx || await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei', userAgent: o.ua });
  const st = o.st || { reqs: [], doc: baseDoc(o.doc), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
  if (o.init) await ctx.addInitScript(o.init);
  if (!o.ctx) {
    await ctx.addInitScript(() => {
      window.__mk = (w, h, noise) => new Promise((res) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        if (noise) { const d = x.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.random() * 255; d.data[i + 1] = Math.random() * 255; d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); }
        else { x.fillStyle = '#7d9a6a'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8e1d2'; x.fillRect(w / 4, h / 4, w / 2, h / 2); }
        c.toBlob((b) => res(new File([b], 'p.png', { type: 'image/png' })), 'image/png');
      });
      window.__pick = async (id, kind, specs) => {
        const input = document.querySelector('.item[data-id="' + id + '"] input[data-kind="' + kind + '"]');
        const dt = new DataTransfer();
        for (const s of specs) dt.items.add(await window.__mk(s[0], s[1], s[2]));
        input.files = dt.files; input.dispatchEvent(new Event('change'));
      };
    });
    await ctx.route('**/*', async (route) => {
      const u = route.request().url();
      if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(FILE, 'utf8') });
      if (u.split('?')[0] === ORIGIN + 'handover.html') return route.fulfill({ status: 200, contentType: 'text/html', body: 'client' });
      if (/^https:\/\/img\.test\//.test(u)) {
        st.imgHits.push(u);
        const id = u.split('/').pop().split('.')[0];
        if (st.imgFail[u] || !st.imgs[id]) return route.fulfill({ status: 403, body: 'expired' });
        return route.fulfill({ status: 200, contentType: 'image/jpeg', body: st.imgs[id] });
      }
      if (u.split('?')[0] === ENDPOINT && route.request().method() === 'POST') {
        let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        const action = new URL(u).searchParams.get('action');
        st.reqs.push({ action, b, ct: route.request().headers()['content-type'] || '' });
        const J = (s, x) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
        const m = (action === A.photoAdd && st.photoScript && st.photoScript.length) ? st.photoScript.shift() : (st.mode[action] || 'ok');
        if (action === A.photoAdd) (st.cids = st.cids || []).push(b.clientId);
        if (st.hold && st.hold[action]) await st.hold[action];
        if (m === 'abort') return route.abort('failed');
        if (m === 'storeThenAbort' && action === A.photoAdd) {
          const it = st.doc.items.find((i) => i.id === b.itemId); const id = 'p' + (++st.seq); st.imgs[id] = Buffer.from(b.jpeg.split(',')[1], 'base64'); it.photos.push({ id, clientId: b.clientId }); st.doc.rev++;
          return route.abort('timedout');
        }
        if (m === 'invalid') return J(404, { ok: false, error: 'invalid', message: '此連結已失效' });
        if (m === 'locked') { st.doc.stage = 'pending'; st.doc.clientUrl = CLIENT_URL; st.doc.lockedAt = '2026-12-16T03:00:00Z'; return J(409, { ok: false, error: 'locked' }); }
        if (m === 'busy') return J(409, { ok: false, error: 'busy', detail: '同時有其他人在改，請再按一次' });
        if (m === 'db') return J(500, { ok: false, error: 'db_error' });
        if (m === 'storage') return J(500, { ok: false, error: 'storage_error' });
        if (m === 'rate') return J(429, { ok: false, error: 'rate_limited' });
        const D = st.doc;
        st.frev = st.frev || {};
        const full = (x) => { const out = JSON.parse(JSON.stringify(D)); out.items.forEach((it) => it.photos.forEach((p) => { p.url = 'https://img.test/' + p.id + '.jpg?v=' + (st.gen || 1); })); return Object.assign(out, x || {}); };
        if (action === A.view) return J(200, full());
        if (action === A.save) {
          if (m === 'internal') return J(400, { ok: false, error: 'internal_content', detail: '內容出現內部字樣「進價」，客人會看到這些字' });
          // 照後端：只套用有帶的欄位；同一欄在 baseRev 之後被改過就是衝突，其他欄照常套用
          const nrev = D.rev + 1, conflicts = [], applied = [];
          const touch = (k, fn) => { if ((st.frev[k] || 0) > b.baseRev) conflicts.push(k); else { fn(); st.frev[k] = nrev; applied.push(k); } };
          (b.items || []).forEach((x) => touch('item:' + x.id, () => { const it = D.items.find((i) => i.id === x.id); it.ourNote = x.ourNote; }));
          if (b.pendingNotes !== undefined) touch('pending', () => { D.pendingNotes = b.pendingNotes; });
          if (b.recorder) touch('recorder', () => { D.recorder = b.recorder; });
          if (applied.length) { D.rev = nrev; D.recordedAt = '2026-12-16T02:30:00Z'; }
          if (conflicts.length) return J(409, full({ ok: false, error: 'conflict', conflicts, applied }));
          return J(200, full({ ok: true, savedAt: '2026-12-16T02:30:00Z', applied }));
        }
        if (action === A.photoAdd) {
          // 照後端：同一個 clientId 已存過就不重存、回 duplicate；已鎖定時對得到回 duplicate，對不到回 locked
          if (!/^[A-Za-z0-9_-]{16,40}$/.test(b.clientId || '')) return J(400, { ok: false, error: 'client_id_invalid', detail: 'clientId 格式不對' });
          let dupe = null; D.items.forEach((x) => x.photos.forEach((p) => { if (p.clientId === b.clientId) dupe = p; }));
          if (dupe) return J(200, full({ ok: true, duplicate: true, photo: { id: dupe.id, url: 'https://img.test/' + dupe.id + '.jpg?v=1', clientId: b.clientId } }));
          if (D.stage !== 'draft') return J(409, { ok: false, error: 'locked' });
          const it = D.items.find((i) => i.id === b.itemId);
          if (!/^data:image\/jpeg;base64,/.test(b.jpeg || '')) return J(400, { ok: false, error: 'photo_not_jpeg', detail: '照片要是 JPEG' });
          const bytes = Buffer.from(b.jpeg.split(',')[1], 'base64');
          if (bytes.length > 1.2 * 1024 * 1024) return J(400, { ok: false, error: 'photo_too_large', detail: '照片太大（上限 1.2MB）' });
          if (it.photos.length >= 4) return J(400, { ok: false, error: 'photos_per_item', detail: '每項最多 4 張' });
          const id = 'p' + (++st.seq); st.imgs[id] = bytes; it.photos.push({ id, clientId: b.clientId }); D.rev++;
          return J(200, full({ ok: true, photo: { id, url: 'https://img.test/' + id + '.jpg?v=1', clientId: b.clientId } }));
        }
        if (action === A.photoRemove) {
          const it = D.items.find((i) => i.id === b.itemId); it.photos = it.photos.filter((p) => p.id !== b.photoId); D.rev++;
          return J(200, full({ ok: true }));
        }
        if (action === A.finalize) {
          if (!b.recorder) return J(400, { ok: false, error: 'recorder_required', detail: '請填寫記錄人姓名' });
          if (b.baseRev !== D.rev) return J(409, full({ ok: false, error: 'conflict' }));
          D.stage = 'pending'; D.lockedAt = '2026-12-16T03:00:00Z'; D.clientUrl = CLIENT_URL; D.recorder = b.recorder;
          return J(200, { ok: true, lockedAt: D.lockedAt, clientUrl: CLIENT_URL });
        }
        return J(400, { ok: false, error: 'action_required' });
      }
      if (o.fonts && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();
      return route.abort();
    });
  }
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()));
  await page.goto(PAGE + query);
  await page.waitForSelector('#app[data-view]', { timeout: 8000 }).catch(() => {});
  return { ctx, page, st, errs };
}
const view = (p) => p.evaluate(() => document.getElementById('app').getAttribute('data-view'));
const txt = (p, sel) => p.evaluate((s) => { const n = document.querySelector(s); return n ? n.textContent : null; }, sel);
const saves = (st) => st.reqs.filter((r) => r.action === A.save);
const sv = (p, scope) => txt(p, '[data-save="' + scope + '"]');
const until = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms || 8000 }).catch(() => {});

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  {
    const ctx = await browser.newContext(); const pg = await ctx.newPage();
    JPEG = Buffer.from((await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#e8e1d2'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#5F6E58'; x.beginPath(); x.ellipse(160, 110, 80, 40, -0.5, 0, 7); x.fill(); x.fillStyle = '#8A7F6E'; x.fillRect(120, 160, 80, 70); return c.toDataURL('image/jpeg', 0.8); })).split(',')[1], 'base64');
    await ctx.close();
  }

  // 1. 打開記錄中：狀態條、記錄人必填、讀取格式
  {
    const { page, st, errs, ctx } = await open(browser, '?eid=' + ECODE);
    ok(await view(page) === 'edit' && await txt(page, '#stageBar') === '記錄中', '記錄中畫面與狀態條');
    ok(st.reqs[0].action === A.view && Object.keys(st.reqs[0].b).join() === 'ecode' && st.reqs[0].b.ecode === ECODE && /text\/plain/.test(st.reqs[0].ct), '讀取：動作名在網址、body 只有 ecode、text/plain');
    ok(await page.evaluate(() => document.getElementById('finalizeBtn').disabled) && /記錄人姓名/.test(await txt(page, '#need')), '沒填記錄人不能按記錄完成');
    ok(await page.evaluate(() => { const c = document.querySelector('.item[data-id="i1"] input[data-kind="camera"]'), a = document.querySelector('.item[data-id="i1"] input[data-kind="album"]'); return c.accept === 'image/*' && c.getAttribute('capture') === 'environment' && !a.hasAttribute('capture') && a.multiple; }), '拍照鈕帶 capture、從相簿選不帶');

    // 2. 自動存檔：連續輸入只送一次、停 1.5 秒才存、顯示已儲存時間
    await page.click('#note-0');
    await page.keyboard.type('盆器底部已加墊', { delay: 60 });
    ok(saves(st).length === 0 && await sv(page, 'item:i1') === '尚未儲存', '輸入中不存、顯示尚未儲存');
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="item:i1"]').textContent));
    ok(saves(st).length === 1, '連續輸入只送一次存檔（' + saves(st).length + '）');
    const b0 = saves(st)[0].b;
    ok(b0.ecode === ECODE && b0.baseRev === 1 && b0.items.length === 1 && b0.items[0].id === 'i1' && b0.items[0].ourNote === '盆器底部已加墊' && !('pendingNotes' in b0) && !('recorder' in b0), '存檔只送有改的項目與 baseRev，沒改的未盡事宜與記錄人不送');
    ok(/^已儲存 10:30$/.test(await sv(page, 'item:i1')), '顯示已儲存 時間（' + await sv(page, 'item:i1') + '）');

    // 記錄人：記到這台手機
    await page.fill('#recorder', '林班長');
    await page.locator('#note-1').click();
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="recorder"]').textContent));
    ok(await page.evaluate(() => localStorage.getItem('yzHoRecorder')) === '林班長', '記錄人姓名記在 localStorage');
    ok(!(await page.evaluate(() => document.getElementById('finalizeBtn').disabled)), '填了記錄人後可以按記錄完成');

    // 3. 存檔失敗：留在畫面、可重試、重新整理後從這台手機還原
    st.mode[A.save] = 'db';
    await page.fill('#note-1', '盆器邊緣有出廠小缺角');
    await page.locator('#recorder').click();
    await until(page, () => /儲存失敗/.test(document.querySelector('[data-save="item:i2"]').textContent));
    ok(/儲存失敗，稍後重試/.test(await sv(page, 'item:i2')) && !!(await page.$('[data-save="item:i2"] .lnk')), '存檔失敗顯示儲存失敗，稍後重試、有立即重試');
    ok(await page.inputValue('#note-1') === '盆器邊緣有出廠小缺角', '失敗的內容留在畫面');
    ok(await page.evaluate(() => document.getElementById('finalizeBtn').disabled) && /儲存失敗/.test(await txt(page, '#need')), '有存檔失敗時不能按記錄完成');
    const dk = await page.evaluate(() => draftKey());
    ok(/盆器邊緣有出廠小缺角/.test(await page.evaluate((k) => localStorage.getItem(k), dk)) && !dk.includes(ECODE) && /^yzHoEdit:[0-9a-z]+$/.test(dk), '沒存到的內容暫存在這台手機（localStorage），鍵用代碼的短雜湊不含代碼本身');
    ok(await page.evaluate(() => S.unloadOn === true), '有沒存好的內容時掛上關頁提醒');
    {
      const tab2 = await ctx.newPage(); tab2.on('dialog', (d) => d.accept());
      await tab2.goto(PAGE + '?eid=' + ECODE); await tab2.waitForSelector('#app[data-view="edit"]');
      ok(await tab2.inputValue('#note-1') === '盆器邊緣有出廠小缺角' && /有未儲存的內容/.test(await txt(tab2, '#restored')), '另開分頁（像從 LINE 重開）也能還原沒存到的內容');
      await tab2.evaluate(() => { clearTimeout(S.timer); clearTimeout(S.retryTimer); stopPoll(); });
      await tab2.close();
    }
    await page.reload(); await page.waitForSelector('#app[data-view="edit"]');
    ok(await page.inputValue('#note-1') === '盆器邊緣有出廠小缺角' && /有未儲存的內容/.test(await txt(page, '#restored')), '重新整理後還原沒存到的內容並提示有未儲存的內容');
    ok(await page.inputValue('#note-0') === '盆器底部已加墊', '已存的內容以伺服器為準');
    st.mode[A.save] = 'ok';
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="item:i2"]').textContent), null, 12000);
    if (!/已儲存/.test(await sv(page, 'item:i2'))) { await page.click('[data-save="item:i2"] .lnk').catch(() => {}); await until(page, () => /已儲存/.test(document.querySelector('[data-save="item:i2"]').textContent)); }
    ok(/已儲存/.test(await sv(page, 'item:i2')) && st.doc.items[1].ourNote === '盆器邊緣有出廠小缺角', '重試後存進伺服器');
    ok(!(await page.evaluate(() => localStorage.getItem(draftKey()))), '存好後清掉暫存');
    ok(await page.evaluate(() => S.unloadOn === false), '都存好了就拿掉關頁提醒');

    // 同時有人在改（busy）：顯示請再按一次、內容保留、自動再試一次
    st.mode[A.save] = 'busy';
    const n0 = saves(st).length;
    await page.fill('#note-2', '花台右側已補土');
    await page.locator('#recorder').click();
    await until(page, () => /同時在儲存/.test(document.querySelector('[data-save="item:i3"]').textContent));
    ok(/剛好有人同時在儲存，請再按一次/.test(await sv(page, 'item:i3')) && await page.inputValue('#note-2') === '花台右側已補土', 'busy：顯示剛好有人同時在儲存，內容保留');
    st.mode[A.save] = 'ok';
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="item:i3"]').textContent), null, 9000);
    ok(saves(st).length === n0 + 2 && /已儲存/.test(await sv(page, 'item:i3')), 'busy：稍後自動再試一次就存好');

    // 不能給客人看的字：說明顯示在那一欄旁邊、內容保留
    st.mode[A.save] = 'internal';
    await page.fill('#note-0', '進價 800 的盆器');
    await page.locator('#recorder').click();
    await until(page, () => /內部字樣/.test(document.querySelector('[data-save="item:i1"]').textContent));
    ok(/內部字樣「進價」/.test(await sv(page, 'item:i1')) && /請修改這一欄/.test(await sv(page, 'item:i1')), 'internal_content：後端說明顯示在那一欄旁邊');
    ok(await page.inputValue('#note-0') === '進價 800 的盆器', 'internal_content：內容保留讓人改');
    st.mode[A.save] = 'ok';
    await page.fill('#note-0', '盆器底部已加墊');
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="item:i1"]').textContent));
    ok(/已儲存/.test(await sv(page, 'item:i1')), '改掉後自動存好');

    // 4. 照片：大圖縮到長邊 1600、1.2MB 內；上傳成功顯示縮圖；失敗可重試；刪除要確認
    await page.evaluate(() => window.__pick('i1', 'album', [[3200, 2400, true], [800, 600, false]]));
    await until(page, () => document.querySelectorAll('.item[data-id="i1"] .tb[data-photo]').length === 2, null, 30000);
    const adds = st.reqs.filter((r) => r.action === A.photoAdd);
    ok(adds.length === 2 && adds.every((r) => /^data:image\/jpeg;base64,/.test(r.b.jpeg) && r.b.itemId === 'i1' && r.b.ecode === ECODE), '兩張照片都以 JPEG 上傳');
    const sizes = adds.map((r) => Buffer.from(r.b.jpeg.split(',')[1], 'base64').length);
    const dims = await page.evaluate((us) => Promise.all(us.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = u; }))), adds.map((r) => r.b.jpeg));
    ok(sizes.every((n) => n <= 1.2 * 1024 * 1024) && Math.max(dims[0][0], dims[0][1]) <= 1600 && dims[0][0] > 0, '縮圖後長邊 ' + Math.max(dims[0][0], dims[0][1]) + '、大小 ' + sizes.map((n) => Math.round(n / 1024) + 'KB').join('、') + '，都在限制內');
    ok(await page.evaluate(() => [].every.call(document.querySelectorAll('.item[data-id="i1"] .tb img'), (i) => i.complete && i.naturalWidth > 0)), '上傳後顯示縮圖');
    await page.click('.item[data-id="i1"] .tb[data-photo] button.open');
    ok(await txt(page, '.vcnt') === '1／2', '點縮圖放大、顯示 1／2');
    await page.click('#vNext'); ok(await txt(page, '.vcnt') === '2／2', '放大後可切到下一張');
    await page.click('#vClose'); ok(!(await page.$('#viewer')), '放大可關閉');

    st.mode[A.photoAdd] = 'storage';
    await page.evaluate(() => window.__pick('i2', 'camera', [[600, 400, false]]));
    await until(page, () => !!document.querySelector('.item[data-id="i2"] .tb[data-queue="fail"]'));
    ok(!!(await page.$('.item[data-id="i2"] .tb[data-queue="fail"] [data-retry]')), '上傳失敗留在待傳清單、有重試');
    ok(await page.evaluate(() => document.getElementById('finalizeBtn').disabled) && /第 2 項（會議室｜桌上型植栽）有 1 張照片沒傳上去/.test(await txt(page, '#need')), '有照片沒傳上去時不能按記錄完成，寫清楚哪一項幾張');
    st.mode[A.photoAdd] = 'ok';
    await page.click('.item[data-id="i2"] [data-retry]');
    await until(page, () => document.querySelectorAll('.item[data-id="i2"] .tb[data-photo]').length === 1);
    ok(await page.evaluate(() => document.querySelectorAll('.item[data-id="i2"] .tb[data-queue]').length) === 0 && st.doc.items[1].photos.length === 1, '重試後上傳成功');

    await page.click('.item[data-id="i2"] .tb[data-photo] .del');
    ok(/刪除這張照片/.test(await txt(page, '#ask')), '刪除照片要先確認');
    await page.click('#askNo');
    ok(st.reqs.filter((r) => r.action === A.photoRemove).length === 0, '按返回不刪');
    await page.click('.item[data-id="i2"] .tb[data-photo] .del'); await page.click('#askYes');
    await until(page, () => document.querySelectorAll('.item[data-id="i2"] .tb[data-photo]').length === 0);
    const rm = st.reqs.filter((r) => r.action === A.photoRemove);
    ok(rm.length === 1 && rm[0].b.itemId === 'i2' && rm[0].b.photoId === 'p3' && st.doc.items[1].photos.length === 0, '確認後刪除，送出 itemId 與 photoId');

    // 每項 4 張上限
    await page.evaluate(() => window.__pick('i3', 'album', [[300, 200], [300, 200], [300, 200], [300, 200], [300, 200]]));
    await until(page, () => document.querySelectorAll('.item[data-id="i3"] .tb[data-photo]').length === 4, null, 20000);
    const lim = await page.evaluate(() => { const c = document.querySelector('.item[data-id="i3"]'); return { msg: c.textContent, off: [].every.call(c.querySelectorAll('.ph-acts input'), (i) => i.disabled), lab: [].every.call(c.querySelectorAll('.ph-acts label'), (l) => l.classList.contains('off')) }; });
    ok(/已略過 1 張/.test(lim.msg) && /已滿 4 張/.test(lim.msg) && lim.off && lim.lab, '每項最多 4 張：第 5 張略過、按鈕變灰並說明');
    ok(st.reqs.filter((r) => r.action === A.photoAdd && r.b.itemId === 'i3').length === 4, '第 5 張沒有上傳');

    // 5. 未盡事宜：新增、編輯、刪除、10 條上限
    await page.click('#pendingAdd');
    await page.fill('#pendingList .pn:nth-child(1) textarea', '觀音棕竹預計 12/28 補進場');
    await page.click('#pendingAdd');
    await page.fill('#pendingList .pn:nth-child(2) textarea', '會議室底盤明天更換');
    await page.fill('#pendingList .pn:nth-child(1) textarea', '觀音棕竹預計 12/28 下午補進場');
    await page.locator('#recorder').click();
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="pending"]').textContent));
    ok(JSON.stringify(st.doc.pendingNotes) === JSON.stringify(['觀音棕竹預計 12/28 下午補進場', '會議室底盤明天更換']), '未盡事宜新增與編輯會存');
    ok(/客人會看到這一區，簽收後每一條會變成我們的待辦/.test(await txt(page, '#pendingSec')), '未盡事宜說明寫清楚客人會看到、簽收後變待辦');
    await page.click('#pendingList .pn:nth-child(2) .btn');
    ok(/刪除這一條/.test(await txt(page, '#ask')), '刪除有內容的未盡事宜要確認');
    await page.click('#askYes');
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="pending"]').textContent) && document.querySelectorAll('#pendingList .pn').length === 1);
    await page.waitForTimeout(1800);
    ok(JSON.stringify(st.doc.pendingNotes) === JSON.stringify(['觀音棕竹預計 12/28 下午補進場']), '刪除會存');
    for (let i = 0; i < 12; i++) await page.click('#pendingAdd').catch(() => {});
    ok(await page.evaluate(() => document.querySelectorAll('#pendingList .pn').length) === 10 && await page.evaluate(() => document.getElementById('pendingAdd').disabled) && /10 條上限/.test(await txt(page, '#pendingCnt')), '未盡事宜最多 10 條，滿了按鈕變灰');
    await page.waitForTimeout(1800);
    ok(st.doc.pendingNotes.length === 1, '空白的條目不送出');
    for (let i = 0; i < 9; i++) await page.click('#pendingList .pn:last-child .btn');

    // 6. 記錄完成：確認框、返回不鎖、確認後唯讀加 QR 碼
    await page.waitForTimeout(1800);
    await page.click('#finalizeBtn');
    ok(/鎖定後不能再修改，客人看到的就是現在這一版/.test(await txt(page, '#ask')), '記錄完成前確認框寫鎖定後不能再修改');
    await page.click('#askNo');
    ok(st.reqs.filter((r) => r.action === A.finalize).length === 0, '按返回不鎖定');
    await page.click('#finalizeBtn'); await page.click('#askYes');
    await page.waitForSelector('#app[data-view="locked"]');
    const fz = st.reqs.filter((r) => r.action === A.finalize);
    ok(fz.length === 1 && fz[0].b.ecode === ECODE && fz[0].b.recorder === '林班長', '記錄完成送出 ecode 與記錄人');
    const lk = await page.evaluate(() => ({ inputs: document.querySelectorAll('#app textarea, #app input').length, del: document.querySelectorAll('#app .del').length, stage: document.getElementById('stageBar').textContent, url: document.getElementById('clientUrl').textContent, svg: !!document.querySelector('#qrCode svg path'), tip: document.getElementById('qrBox').textContent }));
    ok(lk.inputs === 0 && lk.del === 0 && lk.stage === '已鎖定，等客人簽收', '鎖定後整頁唯讀');
    ok(lk.svg && lk.url === CLIENT_URL && /請客人用手機掃描後確認並簽名/.test(lk.tip), '最上方顯示 QR 碼、連結文字與說明');
    const qrMods = await page.evaluate((u) => { const q = YzQr.encode(u); return { mask: q.mask, n: q.size, dark: q.modules.map((r) => r.map((c) => c ? 1 : 0).join('')).join('|') }; }, CLIENT_URL);
    const pathD = await page.evaluate(() => document.querySelector('#qrCode svg path').getAttribute('d'));
    const fromSvg = new Set([...pathD.matchAll(/M(\d+) (\d+)/g)].map((m) => (m[2] - 4) + ',' + (m[1] - 4)));
    const fromMods = new Set(); qrMods.dark.split('|').forEach((r, y) => [...r].forEach((c, x) => { if (c === '1') fromSvg && fromMods.add(y + ',' + x); }));
    ok(fromSvg.size === fromMods.size && [...fromMods].every((k) => fromSvg.has(k)), '畫面上的 QR 碼就是 clientUrl 編出來的格子');
    if (RefQR) ok(sameAsRef(CLIENT_URL, qrMods.mask), 'QR 碼內容等於 clientUrl（與獨立實作逐格一致）');
    const decoded = await page.evaluate(async () => {
      if (!('BarcodeDetector' in window)) return null;
      try { const s = document.querySelector('#qrCode svg'); const xml = new XMLSerializer().serializeToString(s); const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml); await img.decode(); const c = document.createElement('canvas'); c.width = 480; c.height = 480; c.getContext('2d').drawImage(img, 0, 0, 480, 480); const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(c); return r[0] ? r[0].rawValue : ''; } catch (e) { return null; }
    });
    if (decoded === null) console.log('skip 這台 Chrome 沒有 BarcodeDetector，略過實際掃描');
    else ok(decoded === CLIENT_URL, '用瀏覽器內建掃描器解出來等於 clientUrl');
    ok(!!(await page.$('#copyBtn')), '有複製連結');
    ok(!errs.length, '沒有頁面錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));

    // 再打開記錄頁：唯讀加 QR 碼
    await page.reload(); await page.waitForSelector('#app[data-view]');
    ok(await view(page) === 'locked' && !!(await page.$('#qrCode svg')) && /觀音棕竹/.test(await txt(page, '#pendingSec')), '鎖定後再打開：唯讀內容加 QR 碼與未盡事宜');
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, '02_記錄頁鎖定後QR碼.png'), fullPage: true });
    }
    await ctx.close();
  }

  // 7. 存檔時已被鎖定（409 locked）：改顯示鎖定後畫面；404 invalid：失效畫面；讀取 429 可重試
  {
    const { page, st, ctx } = await open(browser, '?eid=' + ECODE, { doc: { recorder: '林班長' } });
    st.mode[A.save] = 'locked';
    await page.fill('#note-0', '補一句');
    await until(page, () => document.getElementById('app').getAttribute('data-view') === 'locked', null, 6000);
    ok(await view(page) === 'locked' && /已由 林班長 完成記錄/.test(await txt(page, '#app')), '409 locked：改顯示鎖定後的唯讀畫面並寫已由誰完成記錄');
    ok(/補一句/.test(await txt(page, '#lostBox') || ''), '存檔回 409 locked：沒存的「補一句」列在未存內容區塊');
    ok(/補一句/.test(await page.evaluate(() => localStorage.getItem(draftKey())) || ''), '存檔回 409 locked：暫存還在');
    await page.reload(); await page.waitForSelector('#app[data-view="locked"]');
    ok(/補一句/.test(await txt(page, '#lostBox') || ''), '存檔回 409 locked：重新整理後區塊還在');
    await ctx.close();
  }
  {
    // 照片上傳回 409 locked，而同時有文字存檔在送出中：兩樣都保住
    const { page, st, ctx } = await open(browser, '?eid=' + ECODE, { doc: { recorder: '林班長' } });
    await page.evaluate(() => stopPoll());
    let release; st.hold = { [A.save]: new Promise((r) => { release = r; }) };
    await page.fill('#note-1', '送出中的備註');
    await page.locator('#recorder').click();
    await until(page, () => S.saving === true);
    st.doc.stage = 'pending'; st.doc.clientUrl = CLIENT_URL; st.doc.rev++;
    await page.evaluate(() => window.__pick('i1', 'album', [[600, 400]]));
    await until(page, () => !!document.getElementById('lostBox'));
    const t = await txt(page, '#lostBox') || '';
    ok(/送出中的備註/.test(t) && /第 1 項｜櫃檯｜落地植栽 有 1 張照片沒有存進這張單/.test(t), '照片回 locked 時：送出中的文字與沒存進去的照片都列出來');
    st.mode[A.save] = 'locked'; release();
    await page.waitForTimeout(500);
    await page.reload(); await page.waitForSelector('#app[data-view="locked"]');
    const t2 = await txt(page, '#lostBox') || '';
    ok(/送出中的備註/.test(t2) && /1 張照片沒有存進這張單/.test(t2), '重新整理後兩樣都還在');
    await ctx.close();
  }
  {
    const { page, st, ctx } = await open(browser, '?eid=' + ECODE, { doc: { recorder: '林班長' } });
    st.mode[A.finalize] = 'locked';
    await page.click('#finalizeBtn'); await page.click('#askYes');
    await until(page, () => document.getElementById('app').getAttribute('data-view') === 'locked');
    ok(await view(page) === 'locked', '記錄完成回 409 locked：重讀顯示鎖定畫面');
    await ctx.close();
  }
  {
    const st = { reqs: [], doc: baseDoc(), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    st.mode[A.view] = 'invalid';
    const { page, ctx } = await open(browser, '?eid=BAD', { st });
    ok(await view(page) === 'invalid' && /此記錄連結已失效/.test(await txt(page, '#app')), '404 invalid：顯示記錄連結已失效');
    await ctx.close();
  }
  {
    const { page, st, ctx } = await open(browser, '');
    ok(await view(page) === 'invalid' && st.reqs.length === 0, '沒帶 eid 顯示失效、不打後端');
    await ctx.close();
  }
  {
    const st = { reqs: [], doc: baseDoc(), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    st.mode[A.view] = 'rate';
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    ok(await view(page) === 'loaderror' && /操作太頻繁/.test(await txt(page, '#app')), '讀取 429 顯示操作太頻繁、可重新讀取');
    await ctx.close();
  }

  // 8. 客人已簽：顯示簽收人、時間、逐項結果
  {
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { doc: { stage: 'signed', recorder: '林班長', lockedAt: '2026-12-16T03:00:00Z', clientUrl: CLIENT_URL, signedAt: '2026-12-16T07:20:00Z', signer: '王小明', results: [{ id: 'i1', ok: true }, { id: 'i2', ok: false, note: '葉子有黃' }] } });
    const t = await txt(page, '#app');
    ok(await view(page) === 'signed' && /客人已簽收/.test(t) && /王小明/.test(t) && /2026\/12\/16 15:20/.test(t), '客人已簽：簽收人與時間');
    ok(await page.evaluate(() => [].map.call(document.querySelectorAll('#resultList .rrow'), (r) => r.getAttribute('data-ok')).join(',')) === '0,-,1' && /葉子有黃/.test(t), '逐項結果：有問題在最上面、沒結果標無紀錄');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { doc: { stage: 'voided' } });
    ok(await view(page) === 'invalid', '已作廢顯示失效');
    await ctx.close();
  }

  // 兩支手機同時記錄：只送有改的欄位、互相看得到、同一欄衝突讓人選、記錄完成遇到衝突不自動重送、鎖定後另一支變唯讀
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const A1 = await open(browser, '?eid=' + ECODE, { st });
    const B1 = await open(browser, '?eid=' + ECODE, { st });
    const pa = A1.page, pb = B1.page;
    const savedOn = (p, k) => until(p, (kk) => /已儲存/.test(document.querySelector('[data-save="' + kk + '"]').textContent), k);
    ok(await pa.evaluate(() => POLL_MS === 20000 && !!S.pollTimer), '記錄中每 20 秒自動讀一次');

    await pa.fill('#note-0', 'A 寫的第一項'); await pa.locator('#recorder').click(); await savedOn(pa, 'item:i1');
    await pb.fill('#note-2', 'B 寫的第三項'); await pb.locator('#recorder').click(); await savedOn(pb, 'item:i3');
    const lastB = saves(st).slice(-1)[0].b;
    ok(lastB.baseRev === 1 && lastB.items.length === 1 && lastB.items[0].id === 'i3', 'B 用自己拿到的舊 rev、只送第三項');
    ok(st.doc.items[0].ourNote === 'A 寫的第一項' && st.doc.items[2].ourNote === 'B 寫的第三項', '兩邊寫的都保留在伺服器');
    ok(await pb.inputValue('#note-0') === 'A 寫的第一項', 'B 存檔後畫面出現 A 的備註');
    await pa.evaluate(() => pollOnce()); await until(pa, () => document.getElementById('note-2').value === 'B 寫的第三項');
    ok(await pa.inputValue('#note-2') === 'B 寫的第三項', 'A 自動讀取後看到 B 的備註');

    // 自動讀取不蓋掉正在編輯的欄位
    await pb.fill('#note-1', 'B 打到一半'); await pb.waitForTimeout(300);
    await pa.fill('#note-1', 'A 已存的第二項');
    await pa.locator('#recorder').click();
    await savedOn(pa, 'item:i2');
    await pb.evaluate(() => { clearTimeout(S.timer); });
    await pb.evaluate(() => pollOnce()); await pb.waitForTimeout(400);
    ok(await pb.inputValue('#note-1') === 'B 打到一半', '自動讀取不蓋掉 B 正在編輯、還沒存的欄位');

    // 同一欄衝突：顯示雙方內容讓人選；用對方的
    await pb.locator('#recorder').click();
    await until(pb, () => !!document.querySelector('[data-conflict="item:i2"] .conflict'));
    const cf = await pb.evaluate(() => { const c = document.querySelector('[data-conflict="item:i2"] .conflict'); return c ? { t: c.textContent, th: c.querySelector('.cf-theirs').textContent, mi: c.querySelector('.cf-mine').textContent } : null; });
    ok(cf && /這一欄剛剛被另一位同事改過/.test(cf.t) && cf.th === 'A 已存的第二項' && cf.mi === 'B 打到一半', '同一欄衝突：寫被另一位同事改過，列出對方與自己的內容');
    ok(st.doc.items[1].ourNote === 'A 已存的第二項', '衝突時沒有默默蓋掉');
    ok(await pb.evaluate(() => document.getElementById('finalizeBtn').disabled) && /衝突/.test(await txt(pb, '#need')), '有衝突沒處理不能記錄完成');
    const nB = saves(st).length;
    await pb.click('[data-conflict="item:i2"] .cf-acts .btn:not(.primary)');
    ok(await pb.inputValue('#note-1') === 'A 已存的第二項' && !(await pb.$('[data-conflict="item:i2"] .conflict')) && saves(st).length === nB, '選用對方的：畫面換成對方內容、不再送出');

    // 再衝突一次：用我的覆蓋（以最新 rev 只送那一欄）
    await pa.fill('#note-1', 'A 第二版'); await pa.locator('#recorder').click(); await savedOn(pa, 'item:i2');
    await pb.fill('#note-1', 'B 第二版'); await pb.locator('#recorder').click();
    await until(pb, () => !!document.querySelector('[data-conflict="item:i2"] .conflict'));
    await pb.click('[data-conflict="item:i2"] .cf-acts .btn.primary');
    await savedOn(pb, 'item:i2');
    const over = saves(st).slice(-1)[0].b;
    ok(st.doc.items[1].ourNote === 'B 第二版' && over.baseRev === st.doc.rev - 1 && over.items.length === 1 && !('pendingNotes' in over), '選用我的覆蓋：用最新 rev 只送那一欄、存進去');

    // 未盡事宜衝突
    await pa.click('#pendingAdd'); await pa.fill('#pendingList .pn:nth-child(1) textarea', 'A 的未盡事宜'); await pa.locator('#recorder').click(); await savedOn(pa, 'pending');
    await pb.click('#pendingAdd'); await pb.fill('#pendingList .pn:nth-child(1) textarea', 'B 的未盡事宜'); await pb.locator('#recorder').click();
    await until(pb, () => !!document.querySelector('[data-conflict="pending"] .conflict'));
    const pc = await pb.evaluate(() => { const c = document.querySelector('[data-conflict="pending"] .conflict'); return { th: c.querySelector('.cf-theirs').textContent, mi: c.querySelector('.cf-mine').textContent }; });
    ok(/A 的未盡事宜/.test(pc.th) && /B 的未盡事宜/.test(pc.mi) && JSON.stringify(st.doc.pendingNotes) === JSON.stringify(['A 的未盡事宜']), '未盡事宜衝突：列出雙方內容、沒有默默蓋掉');
    await pb.click('[data-conflict="pending"] .cf-acts .btn:not(.primary)');
    ok(await pb.inputValue('#pendingList .pn:nth-child(1) textarea') === 'A 的未盡事宜', '未盡事宜選用對方的');

    // 記錄完成遇到衝突：更新畫面、提示、不自動重送
    await pb.fill('#note-0', 'B 最後補一句'); await pb.locator('#recorder').click(); await savedOn(pb, 'item:i1');
    await pa.evaluate(() => stopPoll());
    await pa.click('#finalizeBtn'); await pa.click('#askYes');
    await until(pa, () => /另一位同事剛更新了內容/.test(document.getElementById('errMsg').textContent));
    await pa.waitForTimeout(800);
    const fz = st.reqs.filter((r) => r.action === A.finalize);
    ok(fz.length === 1 && st.doc.stage === 'draft', '記錄完成遇到 conflict 沒有鎖定、也沒有自動重送');
    ok(/另一位同事剛更新了內容，請確認後再按一次/.test(await txt(pa, '#errMsg')) && await pa.inputValue('#note-0') === 'B 最後補一句', '提示請確認後再按一次，畫面已更新成最新內容');
    await pa.click('#finalizeBtn'); await pa.click('#askYes');
    await pa.waitForSelector('#app[data-view="locked"]');
    ok(st.reqs.filter((r) => r.action === A.finalize).slice(-1)[0].b.baseRev === st.doc.rev, '再按一次用最新 rev 鎖定成功');

    // 另一支手機下一次自動讀取就變唯讀
    await pb.evaluate(() => pollOnce());
    await until(pb, () => document.getElementById('app').getAttribute('data-view') === 'locked');
    ok(await view(pb) === 'locked' && /已由 林班長 完成記錄/.test(await txt(pb, '#app')) && !!(await pb.$('#qrCode svg')) && await pb.evaluate(() => document.querySelectorAll('#app textarea').length) === 0, '另一支手機自動讀取後變唯讀，寫已由誰完成記錄並顯示 QR 碼');
    ok(!A1.errs.length && !B1.errs.length, '兩支都沒有頁面錯誤' + (A1.errs.concat(B1.errs).join(' | ')));
    await A1.ctx.close(); await B1.ctx.close();
  }

  // 鎖定時這台還有沒存進去的內容：列出來、重新整理還在、按我知道了才清
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長', pendingNotes: ['甲事項'] }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const A1 = await open(browser, '?eid=' + ECODE, { st });
    const B1 = await open(browser, '?eid=' + ECODE, { st });
    const pb = B1.page;
    await pb.evaluate(() => stopPoll());
    st.mode[A.save] = 'db';   // B 這邊訊號差，存不上去
    await pb.fill('#note-2', 'B 還沒存的花台備註');
    await pb.click('#pendingAdd'); await pb.fill('#pendingList .pn:nth-child(2) textarea', 'B 還沒存的未盡事宜');
    await pb.evaluate(() => clearTimeout(S.timer));
    await pb.waitForTimeout(300);
    st.mode[A.save] = 'ok';
    await A1.page.click('#finalizeBtn'); await A1.page.click('#askYes');
    await A1.page.waitForSelector('#app[data-view="locked"]');
    await pb.evaluate(() => { clearTimeout(S.retryTimer); clearTimeout(S.timer); pollOnce(); });
    await until(pb, () => !!document.getElementById('lostBox'));
    const lb = await txt(pb, '#lostBox');
    ok(/以下內容沒有存進這張單/.test(lb) && /第 3 項｜入口大廳靠窗那一側的長型花台｜落地植栽組合（大型） 的我方備註/.test(lb) && /B 還沒存的花台備註/.test(lb) && /B 還沒存的未盡事宜/.test(lb) && !/甲事項/.test(lb), '鎖定時列出沒存進去的備註（標明哪一項）與未盡事宜');
    ok(/這張單已鎖定不能再改，請告知完成記錄的同事或回報公司補記/.test(lb) && !!(await pb.$('#lostCopy')) && !!(await pb.$('#lostOk')), '附說明、複製全部與我知道了');
    ok(await view(pb) === 'locked' && st.doc.items[2].ourNote === '', '畫面變唯讀，沒存的內容沒有寫進鎖定的單');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pb.screenshot({ path: path.join(SHOTS, '05_鎖定時有未存內容.png'), fullPage: true }); }
    await pb.reload(); await pb.waitForSelector('#app[data-view="locked"]');
    ok(/B 還沒存的花台備註/.test(await txt(pb, '#lostBox') || ''), '重新整理後未存內容區塊還在');
    await pb.click('#lostOk');
    ok(!(await pb.$('#lostBox')) && !(await pb.evaluate(() => localStorage.getItem(draftKey()))), '按我知道了才清掉');
    await pb.reload(); await pb.waitForSelector('#app[data-view="locked"]');
    ok(!(await pb.$('#lostBox')), '清掉後重新整理不再出現');
    await A1.ctx.close(); await B1.ctx.close();
  }
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const B1 = await open(browser, '?eid=' + ECODE, { st });
    await B1.page.evaluate(() => stopPoll());
    st.doc.stage = 'pending'; st.doc.clientUrl = CLIENT_URL; st.doc.rev++;
    await B1.page.evaluate(() => pollOnce());
    await until(B1.page, () => document.getElementById('app').getAttribute('data-view') === 'locked');
    ok(await view(B1.page) === 'locked' && !(await B1.page.$('#lostBox')), '沒有未存內容時鎖定行為照舊、不顯示區塊');
    await B1.ctx.close();
  }

  // 照片用 clientId 去重：逾時重試不會多一張、輪詢帶回同一張就移除佇列、鎖定後重試的兩種結果、沒傳完不能記錄完成
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    await page.evaluate(() => stopPoll());
    const adds = () => st.reqs.filter((r) => r.action === A.photoAdd);
    // 同一項兩張：第一張逾時（自動再試也逾時）、第二張成功；按重試第一張；最後剛好兩張
    st.photoScript = ['abort', 'ok', 'abort'];
    await page.evaluate(() => window.__pick('i1', 'album', [[600, 400], [500, 400]]));
    await until(page, () => document.querySelectorAll('.item[data-id="i1"] .tb[data-photo]').length === 1, null, 12000);
    for (let i = 0; i < 40 && adds().length < 3; i++) await page.waitForTimeout(200);
    await until(page, () => !!document.querySelector('.item[data-id="i1"] .tb[data-queue="fail"]'));
    await page.waitForTimeout(300);
    const cidsA = adds().map((r) => r.b.clientId);
    ok(adds().length === 3 && cidsA[0] === cidsA[2] && cidsA[0] !== cidsA[1] && cidsA.every((c) => /^[A-Za-z0-9_-]{22}$/.test(c)), '每張照片有自己的 22 字 clientId，自動再試帶同一個（只自動再試一次）');
    ok(!!(await page.$('.item[data-id="i1"] [data-retry]')) && !!(await page.$('.item[data-id="i1"] [data-drop]')), '再失敗就停下來，給重試與移除這張');
    await page.click('.item[data-id="i1"] [data-retry]');
    await until(page, () => document.querySelectorAll('.item[data-id="i1"] .tb[data-photo]').length === 2 && !document.querySelector('.item[data-id="i1"] .tb[data-queue]'));
    ok(st.doc.items[0].photos.length === 2 && adds().slice(-1)[0].b.clientId === cidsA[0], '按重試用同一個 clientId 送，最後剛好兩張');
    // 逾時但伺服器其實已存：自動再試回 duplicate，不多一張
    st.photoScript = ['storeThenAbort'];
    await page.evaluate(() => window.__pick('i2', 'album', [[600, 400]]));
    await until(page, () => document.querySelectorAll('.item[data-id="i2"] .tb[data-photo]').length === 1 && !document.querySelector('.item[data-id="i2"] .tb[data-queue]'), null, 8000);
    const c2 = adds().slice(-2).map((r) => r.b.clientId);
    ok(st.doc.items[1].photos.length === 1 && c2[0] === c2[1] && await page.evaluate(() => document.querySelectorAll('.item[data-id="i2"] .tb').length) === 1, '逾時但伺服器已存：重試回 duplicate，只有一張');
    // 輪詢先帶回同一個 clientId 的照片：佇列項目自動消失、不再重送
    st.photoScript = ['storeThenAbort'];
    await page.evaluate(() => window.__pick('i3', 'album', [[600, 400]]));
    await until(page, () => !!document.querySelector('.item[data-id="i3"] .tb[data-queue="fail"]'));
    const n0 = adds().length;
    await page.evaluate(() => pollOnce());
    await until(page, () => !document.querySelector('.item[data-id="i3"] .tb[data-queue]') && document.querySelectorAll('.item[data-id="i3"] .tb[data-photo]').length === 1);
    await page.waitForTimeout(3500);
    ok(adds().length === n0 && st.doc.items[2].photos.length === 1 && await page.evaluate(() => document.querySelectorAll('.item[data-id="i3"] .tb').length) === 1, '輪詢帶回同一張：佇列項目自動消失，沒有再送、沒有兩格');
    // 沒傳完不能記錄完成；移除這張後可以
    st.photoScript = ['abort', 'abort'];
    await page.evaluate(() => window.__pick('i2', 'album', [[600, 400]]));
    await until(page, () => !!document.querySelector('.item[data-id="i2"] [data-retry]'), null, 8000);
    await page.waitForTimeout(3500);
    ok(await page.evaluate(() => document.getElementById('finalizeBtn').disabled) && /第 2 項（會議室｜桌上型植栽）有 1 張照片沒傳上去/.test(await txt(page, '#need')), '還有照片沒傳上去：不能記錄完成，寫出第幾項幾張');
    await page.click('.item[data-id="i2"] [data-drop]');
    ok(!(await page.evaluate(() => document.getElementById('finalizeBtn').disabled)), '移除這張後可以記錄完成');
    await ctx.close();
  }
  for (const stored of [true, false]) {
    // 鎖定後才重試：伺服器有這張（duplicate）就算存進去；沒有（locked）就列進未存內容區塊
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    await page.evaluate(() => stopPoll());
    st.photoScript = [stored ? 'storeThenAbort' : 'abort', 'abort'];
    await page.evaluate(() => window.__pick('i1', 'album', [[600, 400]]));
    await until(page, () => !!document.querySelector('.item[data-id="i1"] [data-retry]'), null, 8000);
    await page.waitForTimeout(3500);
    st.doc.stage = 'pending'; st.doc.clientUrl = CLIENT_URL; st.doc.rev++;
    await page.click('.item[data-id="i1"] [data-retry]');
    await until(page, () => document.getElementById('app').getAttribute('data-view') === 'locked');
    const lb = await txt(page, '#lostBox');
    if (stored) ok(await view(page) === 'locked' && !lb && st.doc.items[0].photos.length === 1, '鎖定後重試回 duplicate：照片算存進去，不列為未存');
    else ok(await view(page) === 'locked' && /第 1 項｜櫃檯｜落地植栽 有 1 張照片沒有存進這張單/.test(lb || ''), '鎖定後重試回 locked：列出第幾項有幾張照片沒有存進這張單');
    await ctx.close();
  }

  // 同一台手機兩個分頁：一個有沒存的內容、另一個存檔成功或讀到鎖定，前者的暫存與未存區塊都保住
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const T1 = await open(browser, '?eid=' + ECODE, { st });
    const t1 = T1.page, t2 = await T1.ctx.newPage();
    t2.on('dialog', (d) => d.accept());
    await t2.goto(PAGE + '?eid=' + ECODE); await t2.waitForSelector('#app[data-view="edit"]');
    await t2.evaluate(() => { stopPoll(); clearTimeout(S.timer); });
    await t1.evaluate(() => stopPoll());
    st.mode[A.save] = 'db';
    await t1.fill('#note-0', '分頁一沒存的字'); await t1.locator('#recorder').click();
    await until(t1, () => /儲存失敗/.test(document.querySelector('[data-save="item:i1"]').textContent));
    await t1.evaluate(() => { clearTimeout(S.retryTimer); clearTimeout(S.timer); });
    st.mode[A.save] = 'ok';
    await t2.fill('#note-1', '分頁二存好的字'); await t2.locator('#recorder').click();
    await until(t2, () => /已儲存/.test(document.querySelector('[data-save="item:i2"]').textContent));
    await t2.waitForTimeout(300);
    const raw = await t1.evaluate(() => localStorage.getItem(draftKey())) || '';
    ok(/分頁一沒存的字/.test(raw) && !/分頁二存好的字/.test(raw), '另一個分頁存檔成功不會刪掉這個分頁的暫存');
    const A2 = await open(browser, '?eid=' + ECODE, { st });
    await A2.page.click('#finalizeBtn'); await A2.page.click('#askYes'); await A2.page.waitForSelector('#app[data-view="locked"]');
    await t2.evaluate(() => pollOnce());
    await until(t2, () => document.getElementById('app').getAttribute('data-view') === 'locked');
    await t1.reload(); await t1.waitForSelector('#app[data-view="locked"]');
    ok(/分頁一沒存的字/.test(await txt(t1, '#lostBox') || ''), '另一個分頁讀到鎖定後，這個分頁重新整理仍列出沒存的字');
    await t2.reload(); await t2.waitForSelector('#app[data-view="locked"]');
    ok(/分頁一沒存的字/.test(await txt(t2, '#lostBox') || ''), '兩個分頁看到同一份未存內容，直到按我知道了');
    await A2.ctx.close(); await T1.ctx.close();
  }

  // 刪除未盡事宜的確認框開著時：輪詢不換清單；清單被換過就用文字找，找不到不刪
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長', pendingNotes: ['甲事項', '乙事項'] }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    await page.evaluate(() => stopPoll());
    await page.click('#pendingList .pn:nth-child(2) .btn');
    st.doc.pendingNotes = ['新事項', '甲事項', '乙事項']; st.doc.rev++;
    await page.evaluate(() => pollOnce()); await page.waitForTimeout(400);
    ok(await page.evaluate(() => [].map.call(document.querySelectorAll('#pendingList textarea'), (t) => t.value).join(',')) === '甲事項,乙事項' && !!(await page.$('#ask')), '確認框開著時輪詢不換掉未盡事宜清單');
    await page.evaluate(() => { S.pending = ['乙事項', '甲事項']; paintPending(); });
    await page.click('#askYes');
    ok(await page.evaluate(() => S.pending.join(',')) === '甲事項', '清單位置變了：用文字找到同一條刪，沒刪錯');
    await page.click('#pendingList .pn:nth-child(1) .btn');
    await page.evaluate(() => { S.pending = ['丙事項']; paintPending(); });
    await page.click('#askYes');
    ok(await page.evaluate(() => S.pending.join(',')) === '丙事項' && !(await page.$('#ask')), '找不到那一條就不刪並關掉確認框');
    await ctx.close();
  }

  // 暫存：七天前的舊暫存清掉；localStorage 不能用時退回 sessionStorage；兩個都不能用頁面也不壞
  {
    const st2 = { reqs: [], doc: baseDoc(), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const c2 = await open(browser, '?eid=' + ECODE, { st: st2, init: () => { localStorage.setItem('yzHoEdit:old1', JSON.stringify({ at: Date.now() - 8 * 86400000, vals: {} })); localStorage.setItem('yzHoEdit:new1', JSON.stringify({ at: Date.now() - 86400000, vals: {} })); localStorage.setItem('other:key', 'x'); } });
    await c2.page.reload(); await c2.page.waitForSelector('#app[data-view]');
    const keys = await c2.page.evaluate(() => ({ old: localStorage.getItem('yzHoEdit:old1'), nw: localStorage.getItem('yzHoEdit:new1'), other: localStorage.getItem('other:key') }));
    ok(keys.old === null && !!keys.nw && keys.other === 'x', '載入時清掉超過 7 天的舊暫存，其他的不動');
    await c2.ctx.close();
    const c3 = await open(browser, '?eid=' + ECODE, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); } });
    c3.st.mode[A.save] = 'db';
    await c3.page.fill('#note-0', '隱私模式的備註'); await c3.page.locator('#recorder').click();
    await until(c3.page, () => /儲存失敗/.test(document.querySelector('[data-save="item:i1"]').textContent));
    ok(await view(c3.page) === 'edit' && /隱私模式的備註/.test(await c3.page.evaluate(() => sessionStorage.getItem(draftKey())) || ''), 'localStorage 不能用時退回 sessionStorage');
    await c3.ctx.close();
    const c4 = await open(browser, '?eid=' + ECODE, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('denied'); } }); } });
    c4.st.mode[A.save] = 'db';
    await c4.page.fill('#note-0', '都不能存'); await c4.page.locator('#recorder').click();
    await until(c4.page, () => /儲存失敗/.test(document.querySelector('[data-save="item:i1"]').textContent));
    ok(await view(c4.page) === 'edit' && !c4.errs.length && await c4.page.inputValue('#note-0') === '都不能存', '兩種暫存都不能用時頁面照常、內容留在畫面');
    await c4.ctx.close();
  }

  // 衝突還沒選就重開頁面：一定再跳衝突、不可蓋掉同事已存的內容
  for (const variant of ['a', 'b', 'c', 'tab']) {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const A1 = await open(browser, '?eid=' + ECODE, { st });
    const B1 = await open(browser, '?eid=' + ECODE, { st });
    const pa = A1.page, pb = B1.page;
    await pa.evaluate(() => stopPoll()); await pb.evaluate(() => stopPoll());
    await pa.fill('#note-1', 'A 的第二項'); await pa.locator('#recorder').click();
    await until(pa, () => /已儲存/.test(document.querySelector('[data-save="item:i2"]').textContent));
    await pb.fill('#note-1', 'B 的第二項'); await pb.locator('#recorder').click();
    await until(pb, () => !!document.querySelector('[data-conflict="item:i2"] .conflict'));
    let label = '';
    if (variant === 'a' || variant === 'tab') { await pb.fill('#note-1', 'B 的第二項加長'); await pb.locator('#recorder').click(); await pb.waitForTimeout(1800); label = variant === 'a' ? '（a）衝突框開著時繼續改同一欄' : '另開分頁還原'; }
    if (variant === 'b') { st.mode[A.save] = 'db'; await pb.fill('#note-0', 'B 改別欄'); await pb.locator('#recorder').click(); await until(pb, () => /儲存失敗/.test(document.querySelector('[data-save="item:i1"]').textContent)); st.mode[A.save] = 'ok'; label = '（b）衝突框開著時改別的欄'; }
    if (variant === 'c') { await pb.fill('#note-0', 'B 改別欄存好'); await pb.locator('#recorder').click(); await until(pb, () => /已儲存/.test(document.querySelector('[data-save="item:i1"]').textContent)); label = '（c）衝突框開著時別的欄存成功'; }
    let pr = pb;
    if (variant === 'tab') { pr = await B1.ctx.newPage(); pr.on('dialog', (d) => d.accept()); await pr.goto(PAGE + '?eid=' + ECODE); }
    else await pb.reload();
    await pr.waitForSelector('#app[data-view="edit"]');
    await pr.evaluate(() => stopPoll());
    await pr.waitForTimeout(2500);
    const cf = await pr.evaluate(() => { const c = document.querySelector('[data-conflict="item:i2"] .conflict'); return c ? { th: c.querySelector('.cf-theirs').textContent, mi: c.querySelector('.cf-mine').textContent } : null; });
    ok(!!cf && cf.th === 'A 的第二項' && /^B 的第二項/.test(cf.mi), label + '：重開後再出現衝突選擇（' + JSON.stringify(cf) + '）');
    ok(st.doc.items[1].ourNote === 'A 的第二項', label + '：伺服器上 A 的內容沒被蓋');
    await A1.ctx.close(); await B1.ctx.close();
  }
  {
    // 衝突中我的內容後來跟伺服器一樣了：重開當作已存，不跳衝突
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const A1 = await open(browser, '?eid=' + ECODE, { st });
    const B1 = await open(browser, '?eid=' + ECODE, { st });
    await A1.page.evaluate(() => stopPoll()); await B1.page.evaluate(() => stopPoll());
    await A1.page.fill('#note-1', '同一句'); await A1.page.locator('#recorder').click();
    await until(A1.page, () => /已儲存/.test(document.querySelector('[data-save="item:i2"]').textContent));
    await B1.page.fill('#note-1', '另一句'); await B1.page.locator('#recorder').click();
    await until(B1.page, () => !!document.querySelector('[data-conflict="item:i2"] .conflict'));
    st.doc.items[1].ourNote = '另一句'; st.doc.rev++;
    await B1.page.reload(); await B1.page.waitForSelector('#app[data-view="edit"]');
    ok(!(await B1.page.$('[data-conflict="item:i2"] .conflict')) && await B1.page.inputValue('#note-1') === '另一句', '重開時最新內容已等於我的：當作已存、不跳衝突');
    await A1.ctx.close(); await B1.ctx.close();
  }

  // 記錄完成送出到回應之間：整頁不能動；失敗或衝突就解開；成功時有沒存的欄位就列出來
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    await page.evaluate(() => stopPoll());
    await page.click('#pendingAdd'); await page.fill('#pendingList .pn textarea', '先存一條'); await page.locator('#recorder').click();
    await until(page, () => /已儲存/.test(document.querySelector('[data-save="pending"]').textContent));
    let release; st.hold = { [A.finalize]: new Promise((r) => { release = r; }) };
    st.mode[A.finalize] = 'busy';
    await page.click('#finalizeBtn'); await page.click('#askYes');
    await until(page, () => S.finalizing && document.getElementById('note-0').disabled);
    const lk = await page.evaluate(() => ({ ta: [].every.call(document.querySelectorAll('#app textarea, #app input'), (n) => n.disabled), add: document.getElementById('pendingAdd').disabled, del: [].every.call(document.querySelectorAll('#pendingList .btn'), (b) => b.disabled), lab: [].every.call(document.querySelectorAll('.ph-acts label'), (l) => l.classList.contains('flock')) }));
    ok(lk.ta && lk.add && lk.del && lk.lab, '記錄完成送出中：文字欄、未盡事宜、加照片都不能動');
    release(); st.hold = null;
    await until(page, () => !S.finalizing);
    ok(!(await page.evaluate(() => document.getElementById('note-0').disabled)) && !(await page.evaluate(() => document.getElementById('pendingAdd').disabled)), '記錄完成失敗後解開，可以繼續改');
    st.mode[A.finalize] = 'ok';
    st.hold = { [A.finalize]: new Promise((r) => { release = r; }) };
    await page.click('#finalizeBtn'); await page.click('#askYes');
    await until(page, () => S.finalizing && document.getElementById('note-0').disabled);
    st.mode[A.save] = 'db';
    await page.evaluate(() => { S.notes.i3 = '送出中偷打的字'; markDirty('item:i3'); doSave(); });
    await page.waitForTimeout(400);
    release(); st.hold = null;
    await page.waitForSelector('#app[data-view="locked"]');
    ok(/送出中偷打的字/.test(await txt(page, '#lostBox') || ''), '記錄完成成功時還有沒存的欄位：列在未存內容區塊，不無聲清掉');
    await ctx.close();
    const s2 = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const o2 = await open(browser, '?eid=' + ECODE, { st: s2 });
    await o2.page.evaluate(() => stopPoll());
    await o2.page.click('#finalizeBtn'); await o2.page.click('#askYes'); await o2.page.waitForSelector('#app[data-view="locked"]');
    ok(!(await o2.page.$('#lostBox')) && !(await o2.page.evaluate(() => localStorage.getItem(draftKey()))), '記錄完成成功且都存好了：不顯示區塊、清掉暫存');
    await o2.ctx.close();
  }

  // 收到 locked 時照片張數跟伺服器比對：已存進去的不列為沒存
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st });
    await page.evaluate(() => stopPoll());
    st.photoScript = ['storeThenAbort'];
    await page.evaluate(() => window.__pick('i1', 'album', [[600, 400]]));
    await until(page, () => !!document.querySelector('.item[data-id="i1"] .tb[data-queue="fail"]'));
    await page.evaluate(() => S.queue.forEach((q) => clearTimeout(q.retryTimer)));
    st.mode[A.save] = 'locked';
    await page.fill('#note-0', '鎖定前的備註'); await page.locator('#recorder').click();
    await until(page, () => !!document.getElementById('lostBox'));
    const t = await txt(page, '#lostBox') || '';
    ok(/鎖定前的備註/.test(t) && !/照片沒有存進這張單/.test(t), '存檔回 locked：已存進伺服器的照片（同 clientId）不列為沒存');
    await ctx.close();
  }

  // 暫存已有未存清單後，另一個還在編輯的分頁再打的字也要併進去
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    const T1 = await open(browser, '?eid=' + ECODE, { st });
    const t1 = T1.page, t2 = await T1.ctx.newPage();
    t2.on('dialog', (d) => d.accept());
    await t2.goto(PAGE + '?eid=' + ECODE); await t2.waitForSelector('#app[data-view="edit"]');
    await t1.evaluate(() => stopPoll()); await t2.evaluate(() => stopPoll());
    st.mode[A.save] = 'db';
    await t1.fill('#note-0', '分頁一的字'); await t1.locator('#recorder').click();
    await until(t1, () => /儲存失敗/.test(document.querySelector('[data-save="item:i1"]').textContent));
    await t1.evaluate(() => { clearTimeout(S.retryTimer); clearTimeout(S.timer); });
    await t2.evaluate(() => { clearTimeout(S.retryTimer); clearTimeout(S.timer); });
    const A2 = await open(browser, '?eid=' + ECODE, { st });
    await A2.page.evaluate(() => stopPoll());
    await A2.page.click('#finalizeBtn'); await A2.page.click('#askYes'); await A2.page.waitForSelector('#app[data-view="locked"]');
    await t1.evaluate(() => pollOnce()); await until(t1, () => !!document.getElementById('lostBox'));
    await t2.fill('#note-2', '分頁二後來打的字');
    await t2.evaluate(() => { clearTimeout(S.retryTimer); clearTimeout(S.timer); pollOnce(); });
    await until(t2, () => !!document.getElementById('lostBox'));
    const b2 = await txt(t2, '#lostBox') || '';
    ok(/分頁一的字/.test(b2) && /分頁二後來打的字/.test(b2), '已有未存清單時，另一個分頁的未存內容也併進去');
    await t1.reload(); await t1.waitForSelector('#app[data-view="locked"]');
    const b1 = await txt(t1, '#lostBox') || '';
    ok(/分頁一的字/.test(b1) && /分頁二後來打的字/.test(b1) && (b1.match(/分頁一的字/g) || []).length === 1, '重新整理後兩個分頁的內容都在、沒有重複');
    await A2.ctx.close(); await T1.ctx.close();
  }

  // 9. LINE 內建瀏覽器：提示並可改用瀏覽器開啟
  {
    const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.2.0';
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { ua: UA });
    ok(/LINE 內建瀏覽器無法開相機/.test(await txt(page, '#lineTip')), 'LINE 內建瀏覽器顯示無法開相機的提示');
    await Promise.all([page.waitForNavigation(), page.click('#lineTip .btn')]);
    ok(new URL(page.url()).searchParams.get('openExternalBrowser') === '1' && new URL(page.url()).searchParams.get('eid') === ECODE, '用瀏覽器開啟：網址加上 openExternalBrowser=1、保留 eid');
    await page.waitForSelector('#app[data-view]');
    ok(!(await page.$('#lineTip')), '帶了 openExternalBrowser=1 就不再提示');
    await ctx.close();
  }

  // 10. 後端回來的文字一律當純文字
  {
    const evil = { title: XSS, clientName: XSS, note: XSS, recorder: XSS, pendingNotes: [XSS], items: [{ id: 'i1', area: XSS, name: XSS, spec: XSS, qty: 1, unit: XSS, ourNote: XSS, photos: [] }] };
    const a = await open(browser, '?eid=' + ECODE, { doc: evil });
    await a.page.waitForTimeout(300);
    const r1 = await a.page.evaluate(() => ({ x: window.__x, img: document.querySelectorAll('img[src="x"]').length, t: document.getElementById('app').textContent }));
    ok(r1.x === undefined && r1.img === 0 && r1.t.includes('<img src=x'), '記錄中：塞入標籤字串只當文字顯示');
    await a.ctx.close();
    const b = await open(browser, '?eid=' + ECODE, { doc: Object.assign({}, evil, { stage: 'pending', clientUrl: CLIENT_URL, signer: XSS }) });
    await b.page.waitForTimeout(300);
    const r2 = await b.page.evaluate(() => ({ x: window.__x, img: document.querySelectorAll('img[src="x"]').length, t: document.getElementById('app').textContent }));
    ok(r2.x === undefined && r2.img === 0 && r2.t.includes('<img src=x'), '鎖定後：塞入標籤字串只當文字顯示');
    await b.ctx.close();
    const c = await open(browser, '?eid=' + ECODE, { doc: { stage: 'pending', clientUrl: 'javascript:alert(1)' } });
    ok(!(await c.page.$('#qrCode')) && !(await c.page.$('a[href^="javascript"]')), 'clientUrl 不是 https 就不產生 QR 碼');
    await c.ctx.close();
  }

  // 11. 照片網址過期：重讀一次換新網址；仍失敗顯示照片暫時無法顯示
  {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長' }), mode: {}, imgs: { p1: JPEG, p2: JPEG }, seq: 2, imgFail: {}, imgHits: [], gen: 1 };
    st.doc.items[0].photos = [{ id: 'p1' }, { id: 'p2' }];
    st.imgFail['https://img.test/p1.jpg?v=1'] = 1; st.imgFail['https://img.test/p2.jpg?v=1'] = 1; st.imgFail['https://img.test/p2.jpg?v=2'] = 1;
    const ctxP = open(browser, '?eid=' + ECODE, { st });
    setTimeout(() => { st.gen = 2; }, 50);
    const { page, ctx } = await ctxP;
    await until(page, () => document.querySelectorAll('.item[data-id="i1"] .broken').length === 1 && [].some.call(document.querySelectorAll('.item[data-id="i1"] img'), (i) => i.naturalWidth > 0));
    ok(st.reqs.filter((r) => r.action === A.view).length === 2, '照片載入失敗時重讀一次資料');
    ok(await page.evaluate(() => document.querySelector('.item[data-id="i1"] img[data-photo-id="p1"]').naturalWidth > 0), '換到新網址後照片顯示');
    ok(/照片暫時無法顯示/.test(await txt(page, '.item[data-id="i1"] .tb[data-photo="p2"]')) && await view(page) === 'edit', '新網址也失敗顯示照片暫時無法顯示，整頁照常');
    await ctx.close();
  }

  // 12. 示範模式：只在沒有 eid 而且 demo=1；每個畫面有固定橫條
  {
    const { page, st, ctx } = await open(browser, '?eid=' + ECODE + '&demo=1');
    ok(st.reqs.length > 0 && !(await page.$('#demoBar')), '有 eid 時忽略 demo、照常打後端');
    await ctx.close();
    const d = await open(browser, '?demo=1');
    ok(await view(d.page) === 'edit' && await txt(d.page, '#demoBar') === '示範畫面' && d.st.reqs.length === 0, '示範記錄中畫面有固定橫條、不打後端');
    await d.page.fill('#recorder', '示範');
    await d.page.waitForTimeout(1800);
    await d.page.click('#finalizeBtn'); await d.page.click('#askYes');
    await d.page.waitForSelector('#app[data-view="locked"]');
    ok(await txt(d.page, '#demoBar') === '示範畫面' && !!(await d.page.$('#qrCode svg')) && d.st.reqs.length === 0, '示範鎖定畫面也有橫條');
    await d.ctx.close();
  }

  // 13. 360 與 430 寬：記錄中（含照片與未盡事宜）與鎖定後都沒有橫向捲動
  for (const w of [360, 430]) {
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長', pendingNotes: ['觀音棕竹預計 12/28 補進場', 'x'.repeat(200)] }), mode: {}, imgs: { p1: JPEG, p2: JPEG, p3: JPEG, p4: JPEG }, seq: 4, imgFail: {}, imgHits: [] };
    st.doc.items[0].photos = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }];
    st.doc.items[2].ourNote = '很長的備註'.repeat(50);
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st, width: w });
    const m = async () => page.evaluate(() => { window.scrollTo(0, 0); const de = document.documentElement; return { sw: de.scrollWidth, cw: de.clientWidth, minH: Math.min.apply(null, [].filter.call(document.querySelectorAll('#app .btn'), (b) => b.getBoundingClientRect().width > 0).map((b) => b.getBoundingClientRect().height)) }; });
    const a1 = await m();
    ok(a1.sw <= a1.cw && a1.minH >= 48, w + 'px 記錄中沒有橫向捲動、按鈕至少 48 高（最小 ' + a1.minH + '）');
    await page.click('#finalizeBtn'); await page.click('#askYes');
    await page.waitForSelector('#app[data-view="locked"]');
    const a2 = await m();
    ok(a2.sw <= a2.cw, w + 'px 鎖定後（含 QR 碼）沒有橫向捲動');
    await ctx.close();
  }

  // 截圖：記錄頁填寫中（兩張照片與未盡事宜）
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const st = { reqs: [], doc: baseDoc({ recorder: '林班長', pendingNotes: ['觀音棕竹預計 12/28 補進場', '會議室盆器底盤明天下午更換'] }), mode: {}, imgs: {}, seq: 0, imgFail: {}, imgHits: [] };
    st.doc.items[0].ourNote = '盆器底部已加墊，避免刮傷地板。';
    st.doc.items[1].ourNote = '盆器邊緣有一處出廠小缺角，已拍照。';
    const { page, ctx } = await open(browser, '?eid=' + ECODE, { st, fonts: true });
    await page.evaluate(() => window.__pick('i1', 'album', [[1200, 900, false], [900, 1200, false]]));
    await until(page, () => document.querySelectorAll('.item[data-id="i1"] .tb[data-photo]').length === 2, null, 20000);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, '01_記錄頁填寫中.png'), fullPage: true });
    await ctx.close();
    console.log('截圖已存：' + SHOTS);
  }

  await browser.close();
  console.log('\n通過 ' + pass + '，失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
