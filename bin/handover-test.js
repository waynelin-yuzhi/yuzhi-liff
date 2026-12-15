// 完工驗收簽收頁測試：用假後端把 handover.html 在無頭 Chrome 跑起來，走填寫、快捷鈕、簽名、送出、失敗重送、已簽收、失效、重新整理、版面寬度
// 用法：node bin/handover-test.js [handover.html] [--shots 截圖資料夾] [--shots-record 現場記錄版截圖資料夾]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定。禁字清單用 FRONT_DENYLIST 指定（不在 repo 內，找不到就略過那一題）
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const args = process.argv.slice(2);
const shotIdx = args.indexOf('--shots');
const SHOTS = shotIdx >= 0 ? args.splice(shotIdx, 2)[1] : '';
const shot2Idx = args.indexOf('--shots-record');
const SHOTS2 = shot2Idx >= 0 ? args.splice(shot2Idx, 2)[1] : '';
const FILE = args[0] || path.join(__dirname, '..', 'handover.html');
const PAD = path.join(path.dirname(FILE), 'pad.js');
const html = fs.readFileSync(FILE, 'utf8');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };

// ── 靜態檢查 ──
[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => { try { new vm.Script(m[1]); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
const C = (re) => { const m = html.match(re); return m ? m[1] : null; };
const ENDPOINT = C(/var HO_ENDPOINT = '([^']+)'/), ACT_VIEW = C(/var HO_ACTION_VIEW = '([^']+)'/), ACT_SIGN = C(/var HO_ACTION_SIGN = '([^']+)'/);
ok(ENDPOINT && ACT_VIEW && ACT_SIGN, '端點與兩個動作名是檔案上方的常數');
ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(html), '沒有 emoji');
ok(!/[—–─]/.test(html.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '')), '頁面文字沒有破折號');
ok(!/box-shadow|gradient/.test(html), '不用陰影與漸層');
ok(![...html.matchAll(/border-radius:\s*(\d+)px/g)].some((m) => Number(m[1]) > 2 && Number(m[1]) !== 16), '圓角最多 2px（標籤 16px 例外）');
ok(/QS\.get\('cid'\)/.test(html) && !/QS\.get\('c'\)/.test(html), '代碼參數用 cid、不用 c');
const DENY = process.env.FRONT_DENYLIST || path.join(os.homedir(), '_lab/migration/O1-前端禁字清單.txt');
if (fs.existsSync(DENY)) {
  const words = fs.readFileSync(DENY, 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  const self = fs.readFileSync(__filename, 'utf8');
  const hits = words.filter((w) => html.includes(w) || self.includes(w));
  ok(!hits.length, '禁字清單掃描（頁面與測試檔）' + (hits.length ? '：' + hits.join('、') : ''));
} else console.log('skip 禁字清單不在本機，略過');

let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(os.homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const PAGE = ORIGIN + 'handover.html';
const CODE = 'HX7Q2M';
const ITEMS = [
  { id: 'i1', area: '櫃檯', name: '落地植栽', spec: '琴葉榕＋水磨石圓筒盆（白）', qty: 1, unit: '盆' },
  { id: 'i2', area: '會議室', name: '桌上型植栽', spec: '蔓綠絨', qty: 1, unit: '盆' },
  { id: 'i3', area: '入口大廳靠窗那一側的長型花台', name: '落地植栽組合（大型）', spec: '天堂鳥＋龜背芋＋超長盆器名稱測試用陶盆霧面灰色款', qty: 12, unit: '盆' },
  { id: 'i4', area: '茶水間', name: '桌上型植栽', spec: '黃金葛', qty: 2, unit: '盆' },
];
const VIEW = { ok: true, title: '完工驗收簽收單', clientName: '測試客戶股份有限公司', typeLabel: '進場擺設', note: '', items: ITEMS, status: 'pending', signedAt: '', signer: '', results: [] };
const SIGNED = Object.assign({}, VIEW, { status: 'signed', signedAt: '2026-12-16T07:20:00Z', signer: '王小明', results: ITEMS.map((it) => ({ id: it.id, ok: it.id !== 'i4', note: it.id === 'i4' ? '葉子有黃' : '' })), signatureUrl: 'https://example.test/sig.png?token=short' });
let JPEG = null;
const XSS = '<img src=x onerror="window.__x=1">';
const ph = (id, v) => ({ id, url: 'https://img.test/' + id + '.jpg?v=' + (v || 1) });
const RECORD = { recorder: '林班長', recordedAt: '2026-12-16T06:40:00Z', pendingNotes: ['觀音棕竹預計 12/28 補進場', '會議室盆器底盤明天下午更換'] };
const VIEW2 = Object.assign({}, VIEW, RECORD, { items: ITEMS.map((it, i) => Object.assign({}, it, i === 0 ? { ourNote: '盆器底部已加墊，避免刮傷地板。', photos: [ph('p1'), ph('p2')] } : i === 1 ? { ourNote: '盆器邊緣有出廠小缺角。', photos: [] } : i === 2 ? { ourNote: '', photos: [ph('p3')] } : { ourNote: '', photos: [] })) });
const ERR400 = ['results_incomplete', 'results_unknown_item', 'results_duplicate', 'results_invalid', 'note_too_long', 'signer_required', 'signer_too_long', 'signature_too_large', 'signature_not_png'];

async function open(browser, query, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: o.width || 390, height: 844 }, deviceScaleFactor: o.dpr || 2, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  const st = { reqs: [], view: o.view || VIEW, sign: o.sign || 'ok', hold: null, bodyAction: 0, imgFail: o.imgFail || {}, imgHits: [] };
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    if (/^https:\/\/img\.test\//.test(u)) { st.imgHits.push(u); return st.imgFail[u] || !JPEG ? route.fulfill({ status: 403, body: 'expired' }) : route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG }); }
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(FILE, 'utf8') });
    if (u.split('?')[0] === ORIGIN + 'pad.js') return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(PAD, 'utf8') });
    if (u.split('?')[0] === ENDPOINT && route.request().method() === 'POST') {
      let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      const action = new URL(u).searchParams.get('action');
      b.action === undefined || st.bodyAction++;
      st.reqs.push({ b, action, ct: route.request().headers()['content-type'] || '' });
      const J = (s, x) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
      if (action === ACT_VIEW) {
        if (st.view === 'abort') return route.abort('failed');
        if (st.view === 'invalid') return J(404, { ok: false, error: 'invalid', message: '此連結已失效' });
        if (st.view === 'rate') return J(429, { ok: false, error: 'rate_limited' });
        if (Array.isArray(st.view)) return J(200, st.view.length > 1 ? st.view.shift() : st.view[0]);
        return J(200, st.view);
      }
      if (action === ACT_SIGN) {
        if (st.hold) await st.hold;
        const m = st.sign;
        if (m === 'abort') return route.abort('failed');
        if (m === 'badjson') return route.fulfill({ status: 200, contentType: 'text/html', body: '<html>oops</html>' });
        if (m === 'internal') return J(500, { ok: false, error: 'db_error' });
        if (m === 'rate') return J(429, { ok: false, error: 'rate_limited' });
        if (m === 'already') { st.view = SIGNED; return J(409, { ok: false, error: 'already_signed', signedAt: SIGNED.signedAt, signer: SIGNED.signer, results: SIGNED.results }); }
        if (ERR400.includes(m)) return J(400, { ok: false, error: m, detail: '後端說明<b>' + m + '</b>' });
        return J(200, { ok: true, signedAt: '2026-12-16T07:30:00Z' });
      }
      return J(400, { ok: false, error: 'action_required' });
    }
    if (o.fonts && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();
    return route.abort();
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  await page.goto(PAGE + query);
  await page.waitForSelector('#app[data-view]', { timeout: 8000 }).catch(() => {});
  return { ctx, page, st, errs, dialogs };
}
const until2 = (p, fn, ms) => p.waitForFunction(fn, null, { timeout: ms || 8000 }).catch(() => {});
const view = (p) => p.evaluate(() => document.getElementById('app').getAttribute('data-view'));
const txt = (p, sel) => p.evaluate((s) => { const n = document.querySelector(s); return n ? n.textContent : null; }, sel);
const btnDisabled = (p) => p.evaluate(() => document.getElementById('submitBtn').disabled);
const pick = (p, id, v) => p.click('.item[data-id="' + id + '"] [data-act="' + v + '"]');
async function draw(p) {
  await p.locator('#pad').scrollIntoViewIfNeeded();
  const b = await p.locator('#pad').boundingBox();
  await p.mouse.move(b.x + 30, b.y + 40); await p.mouse.down();
  for (let i = 1; i <= 12; i++) await p.mouse.move(b.x + 30 + i * 18, b.y + 40 + (i % 2 ? 50 : 0));
  await p.mouse.up();
  await p.waitForTimeout(50);
}
async function fillAll(p) {
  const ids = await p.evaluate(() => [].map.call(document.querySelectorAll('.item'), (n) => n.getAttribute('data-id')));
  for (let i = 0; i < ids.length; i++) await pick(p, ids[i], i === 1 ? 'bad' : 'ok');
  await p.fill('.item[data-id="' + ids[1] + '"] textarea', '盆器邊緣有缺角');
  await p.fill('#signer', '王小明');
  await draw(p);
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  {
    const c0 = await browser.newContext(); const p0 = await c0.newPage();
    JPEG = Buffer.from((await p0.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#e8e1d2'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#5F6E58'; x.beginPath(); x.ellipse(160, 100, 80, 40, -0.5, 0, 7); x.fill(); x.fillStyle = '#8A7F6E'; x.fillRect(120, 160, 80, 70); return c.toDataURL('image/jpeg', 0.8); })).split(',')[1], 'base64');
    await c0.close();
  }

  // 現場記錄：每項的我方備註與照片、未盡事宜、記錄人與時間
  {
    const { page, ctx, errs } = await open(browser, '?cid=' + CODE, { view: VIEW2 });
    await until2(page, () => [].every.call(document.querySelectorAll('.rec img'), (i) => i.complete && i.naturalWidth > 0));
    const r = await page.evaluate(() => ({
      recs: [].map.call(document.querySelectorAll('#items .item'), (c) => { const b = c.querySelector('.rec'); return b ? (b.querySelector('.rec-h').textContent + ':' + b.querySelectorAll('img').length) : '-'; }).join(','),
      note: document.querySelector('.item[data-id="i1"] .rec-t').textContent,
      meta: document.getElementById('recMeta').textContent,
      pend: [].map.call(document.querySelectorAll('#pendingSec li'), (l) => l.textContent),
      head: document.querySelector('#pendingSec h2').textContent,
      order: (() => { const its = document.getElementById('items'), pn = document.getElementById('pendingSec'), sg = document.getElementById('signer'); return !!(its.compareDocumentPosition(pn) & 4) && !!(pn.compareDocumentPosition(sg) & 4); })(),
      imgsOk: [].every.call(document.querySelectorAll('.rec img'), (i) => i.naturalWidth > 0)
    }));
    ok(r.recs === '現場記錄:2,現場記錄:0,現場記錄:1,-', '每項顯示現場記錄與照片縮圖，沒有備註與照片的不顯示（' + r.recs + '）');
    ok(r.note === '盆器底部已加墊，避免刮傷地板。' && r.imgsOk, '我方備註與照片都顯示');
    ok(r.meta === '記錄人 林班長｜記錄時間 2026/12/16 14:40', '頂部顯示記錄人與記錄時間');
    ok(r.head === '未盡事宜（後續補齊）' && r.pend.length === 2 && r.order, '未盡事宜在品項之後、簽名區之前');
    await page.click('.item[data-id="i1"] .rec .tb button');
    ok(await txt(page, '.vcnt') === '1／2' && await page.evaluate(() => document.getElementById('vImg').src.startsWith('https://img.test/')), '點縮圖全螢幕檢視 1／2');
    await page.click('#vNext'); ok(await txt(page, '.vcnt') === '2／2' && await page.evaluate(() => document.getElementById('vNext').disabled), '可切到下一張');
    await page.click('#vPrev'); ok(await txt(page, '.vcnt') === '1／2', '可切回上一張');
    await page.keyboard.press('Escape'); ok(!(await page.$('#viewer')), '可關閉全螢幕檢視');
    ok(!errs.length, '現場記錄畫面沒有頁面錯誤');
    // 已簽收唯讀畫面同樣顯示
    await ctx.close();
    const sg = await open(browser, '?cid=' + CODE, { view: Object.assign({}, VIEW2, { status: 'signed', signedAt: '2026-12-16T07:20:00Z', signer: '王小明', results: ITEMS.map((it) => ({ id: it.id, ok: true })) }) });
    const t = await txt(sg.page, '#app');
    ok(await view(sg.page) === 'done' && /盆器底部已加墊/.test(t) && sg.page && (await sg.page.$$('#resultList .rec img')).length === 3 && /觀音棕竹預計 12\/28 補進場/.test(await txt(sg.page, '#pendingSec')) && /現場記錄人　林班長/.test(t), '已簽收畫面也顯示現場記錄、照片、未盡事宜與記錄人');
    await sg.ctx.close();
  }
  // 照片網址過期：重讀一次換新網址；仍失敗顯示照片暫時無法顯示，整頁照常
  {
    const v1 = JSON.parse(JSON.stringify(VIEW2)), v2 = JSON.parse(JSON.stringify(VIEW2));
    v2.items[0].photos = [ph('p1', 2), ph('p2', 2)]; v2.items[2].photos = [ph('p3', 2)];
    const fails = { 'https://img.test/p1.jpg?v=1': 1, 'https://img.test/p2.jpg?v=1': 1, 'https://img.test/p2.jpg?v=2': 1 };
    const o = await open(browser, '?cid=' + CODE, { view: [v1, v2], imgFail: fails });
    await until2(o.page, () => !!document.querySelector('.item[data-id="i1"] .broken') && document.querySelector('img[data-photo-id="p1"]').naturalWidth > 0);
    ok(o.st.reqs.filter((x) => x.action === ACT_VIEW).length === 2, '照片載入失敗時重讀一次資料（只重讀一次）');
    ok(await o.page.evaluate(() => document.querySelector('img[data-photo-id="p1"]').naturalWidth > 0 && /v=2/.test(document.querySelector('img[data-photo-id="p1"]').src)), '換新網址後照片顯示');
    ok(/照片暫時無法顯示/.test(await o.page.evaluate(() => document.querySelector('img[data-photo-id="p2"]').parentNode.parentNode.textContent)), '新網址也失敗顯示照片暫時無法顯示');
    await pick(o.page, 'i1', 'ok');
    ok(await view(o.page) === 'form' && await txt(o.page, '#progText') === '已確認 1／4', '照片壞掉不影響填寫');
    await o.ctx.close();
  }
  // 後端回來的文字一律當純文字；照片只用 https
  {
    const evil = Object.assign({}, VIEW2, { recorder: XSS, pendingNotes: [XSS], items: [Object.assign({}, ITEMS[0], { name: XSS, ourNote: XSS, photos: [{ id: 'e1', url: 'javascript:alert(1)' }, { id: 'e2', url: 'http://img.test/p1.jpg' }] })] });
    const o = await open(browser, '?cid=' + CODE, { view: evil });
    await o.page.waitForTimeout(400);
    const r = await o.page.evaluate(() => ({ x: window.__x, img: document.querySelectorAll('img[src="x"]').length, bad: [].filter.call(document.querySelectorAll('img'), (i) => /^(javascript|http:)/.test(i.getAttribute('src') || '')).length, t: document.getElementById('app').textContent }));
    ok(r.x === undefined && r.img === 0 && r.t.includes('<img src=x'), '塞入標籤字串的備註、未盡事宜、記錄人只當文字顯示');
    ok(r.bad === 0 && /照片暫時無法顯示/.test(r.t), '不是 https 的照片網址不載入');
    await o.ctx.close();
  }

  // 1. 打開：進度 0／4、送出鈕灰、寫出缺什麼；讀取請求用 text/plain、帶代碼
  {
    const { page, st, errs, ctx } = await open(browser, '?cid=' + CODE);
    ok(await view(page) === 'form', '打開後是填寫畫面');
    ok(st.reqs.length === 1 && st.reqs[0].action === ACT_VIEW && st.reqs[0].b.code === CODE && Object.keys(st.reqs[0].b).join() === 'code', '讀取只發一次、動作名在網址、body 只有代碼');
    ok(/text\/plain/.test(st.reqs[0].ct), '讀取用 text/plain（不觸發預檢）');
    ok(await txt(page, '#progText') === '已確認 0／4', '進度顯示 已確認 0／4');
    ok(await btnDisabled(page), '一開始送出鈕是灰的');
    const need = await txt(page, '#need');
    ok(/4 項還沒確認/.test(need) && /簽收人姓名/.test(need) && /手寫簽名/.test(need), '寫出還缺什麼：' + need);
    ok((await page.$$('.item')).length === 4, '每項一張卡');
    ok(await page.evaluate(() => [].every.call(document.querySelectorAll('.issue'), (n) => getComputedStyle(n).display === 'none')), '說明欄一開始都收起');

    // 2. 有問題展開說明欄；改選沒問題收起；切回來說明還在；上限 300 字
    await pick(page, 'i1', 'ok'); await pick(page, 'i2', 'bad');
    const vis = await page.evaluate(() => ({ i1: getComputedStyle(document.querySelector('.item[data-id="i1"] .issue')).display, i2: getComputedStyle(document.querySelector('.item[data-id="i2"] .issue')).display }));
    ok(vis.i1 === 'none' && vis.i2 !== 'none', '選有問題才展開說明欄');
    ok(await txt(page, '#progText') === '已確認 2／4', '進度跟著變 2／4');
    await page.fill('.item[data-id="i2"] textarea', 'x'.repeat(320));
    ok((await page.inputValue('.item[data-id="i2"] textarea')).length === 300, '說明上限 300 字');
    await page.fill('.item[data-id="i2"] textarea', '葉子有破');
    await pick(page, 'i2', 'ok');
    ok(await page.evaluate(() => getComputedStyle(document.querySelector('.item[data-id="i2"] .issue')).display) === 'none', '改選沒問題後說明欄收起');
    await pick(page, 'i2', 'bad');
    ok(await page.inputValue('.item[data-id="i2"] textarea') === '葉子有破', '切回有問題，剛才寫的說明還在');
    ok(await page.evaluate(() => document.querySelector('.item[data-id="i2"] [data-act="bad"]').getAttribute('aria-pressed')) === 'true', '選取狀態有 aria-pressed');

    // 3. 全部沒問題：要先確認、返回不改；確認後只補還沒選的，不蓋掉有問題的項目，也不送出
    await page.click('#allOk');
    ok(!!(await page.$('#ask')), '全部沒問題要先跳確認');
    const askT = await txt(page, '#ask');
    ok(/把還沒選的 2 項都設成沒問題/.test(askT) && /有問題的 1 項不會變動/.test(askT), '確認框寫只補還沒選的 2 項、有問題的不變');
    await page.click('#askNo');
    ok(!(await page.$('#ask')) && await txt(page, '#progText') === '已確認 2／4', '按返回什麼都沒改');
    await page.click('#allOk'); await page.click('#askYes');
    ok(await txt(page, '#progText') === '已確認 4／4', '確認後全部都選了');
    ok(await page.evaluate(() => [].map.call(document.querySelectorAll('.item'), (n) => n.getAttribute('data-sel')).join(',')) === 'ok,bad,ok,ok', '快捷鈕不覆蓋已選有問題的項目');
    ok(await page.inputValue('.item[data-id="i2"] textarea') === '葉子有破', '有問題項目的說明還在');
    ok(await page.evaluate(() => document.getElementById('allOk').disabled), '全部都選過後快捷鈕變灰');
    ok(st.reqs.filter((r) => r.action === ACT_SIGN).length === 0 && await view(page) === 'form', '快捷鈕不會自動送出');
    ok(await btnDisabled(page), '快捷鈕後沒姓名簽名仍不能送');

    // 4. 缺姓名或簽名都不能送
    await page.fill('#signer', '王小明');
    ok(await btnDisabled(page) && /手寫簽名/.test(await txt(page, '#need')) && !/姓名/.test(await txt(page, '#need')), '只缺簽名：灰、寫出缺手寫簽名');
    await draw(page);
    ok(!(await btnDisabled(page)), '品項、姓名、簽名都有才能按');
    await page.click('#padClear');
    ok(await btnDisabled(page), '清除簽名後又變灰');
    await draw(page);
    await page.fill('#signer', '  ');
    ok(await btnDisabled(page) && /簽收人姓名/.test(await txt(page, '#need')), '姓名只有空白不算');
    await page.fill('#signer', '王小明');

    // 5. 重新整理：選項、說明、姓名都還在，簽名要重簽
    await pick(page, 'i3', 'bad'); await page.fill('.item[data-id="i3"] textarea', '盆器刮傷');
    await page.reload(); await page.waitForSelector('#app[data-view="form"]');
    const back = await page.evaluate(() => ({ sel: [].map.call(document.querySelectorAll('.item'), (n) => n.getAttribute('data-sel')).join(','), note: document.querySelector('.item[data-id="i3"] textarea').value, name: document.getElementById('signer').value, need: document.getElementById('need').textContent }));
    ok(back.sel === 'ok,bad,bad,ok' && back.note === '盆器刮傷' && back.name === '王小明', '重新整理後選項、說明、姓名都還在');
    ok(/手寫簽名/.test(back.need) && !/還沒確認/.test(back.need), '重新整理後只缺簽名');
    ok(await page.evaluate((k) => !!sessionStorage.getItem(k), 'yzHandover:' + CODE), '暫存以代碼為鍵');
    ok(!(await page.evaluate((k) => sessionStorage.getItem(k), 'yzHandover:' + CODE)).includes('data:image'), '暫存不含簽名');

    // 6. 送出：最後確認、返回不送；確認後防連按；成功顯示唯讀摘要、有問題排最上面
    await draw(page);
    await page.click('#submitBtn');
    ok(/送出後無法修改/.test(await txt(page, '#ask')), '送出前最後確認寫送出後無法修改');
    await page.click('#askNo');
    ok(st.reqs.filter((r) => r.action === ACT_SIGN).length === 0, '最後確認按返回不送');
    let release; st.hold = new Promise((r) => { release = r; });
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForTimeout(100);
    ok(await btnDisabled(page) && await txt(page, '#submitBtn') === '送出中…', '送出中按鈕變灰、寫送出中');
    await page.evaluate(() => { const b = document.getElementById('submitBtn'); b.disabled = false; b.click(); b.click(); });
    ok(!(await page.$('#ask')), '送出中再按不會再跳確認');
    release(); st.hold = null;
    await page.waitForSelector('#app[data-view="done"]');
    const signs = st.reqs.filter((r) => r.action === ACT_SIGN);
    ok(signs.length === 1, '只送出一次（' + signs.length + '）');
    const sb = signs[0].b;
    ok(sb.code === CODE && sb.signer === '王小明' && /^data:image\/png;base64,/.test(sb.signaturePng), '送出帶代碼、姓名、PNG 簽名');
    ok(st.bodyAction === 0 && signs[0].action === ACT_SIGN && /text\/plain/.test(signs[0].ct), '送出動作名在網址、body 不帶 action、用 text/plain');
    ok(sb.results.length === 4 && sb.results.every((r) => typeof r.ok === 'boolean') && sb.results[2].ok === false && sb.results[2].note === '盆器刮傷' && sb.results[0].note === '', '逐項結果格式正確，有問題才帶說明');
    ok(sb.signaturePng.length < 400000, '簽名檔大小合理（' + sb.signaturePng.length + ' 字元）');
    const done = await page.evaluate(() => ({ t: document.getElementById('app').textContent, first: document.querySelector('#resultList .rrow').getAttribute('data-ok'), inputs: document.querySelectorAll('#app button, #app input, #app textarea').length }));
    ok(/已簽收/.test(done.t) && /2026\/12\/16 15:30/.test(done.t), '成功顯示已簽收與台北時間');
    ok(done.first === '0' && /我們會盡快與您聯繫處理/.test(done.t), '有問題的項目在最上面，寫我們會盡快與您聯繫處理');
    ok(done.inputs === 0, '已簽收畫面沒有可改的欄位或按鈕');
    ok(!(await page.evaluate((k) => sessionStorage.getItem(k), 'yzHandover:' + CODE)), '送出成功後清掉暫存');
    ok(!errs.length, '沒有頁面錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
    await ctx.close();
  }

  // 7. 送出失敗（網路斷、後端錯誤、簽名問題）：提示沒送成、內容保留、可重送
  for (const mode of ['abort', 'badjson', 'internal', 'rate'].concat(ERR400)) {
    const { page, st, ctx } = await open(browser, '?cid=' + CODE, { sign: mode });
    await fillAll(page);
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForFunction(() => document.getElementById('errMsg').style.display !== 'none', null, { timeout: 5000 }).catch(() => {});
    const r = await page.evaluate(() => ({ v: document.getElementById('app').getAttribute('data-view'), msg: document.getElementById('errMsg').textContent, sel: [].map.call(document.querySelectorAll('.item'), (n) => n.getAttribute('data-sel')).join(','), note: document.querySelector('.item[data-id="i2"] textarea').value, name: document.getElementById('signer').value, dis: document.getElementById('submitBtn').disabled }));
    const unsure = mode === 'abort' || mode === 'badjson';
    if (unsure) ok(st.reqs.filter((x) => x.action === ACT_VIEW).length === 2 && !/沒有送出/.test(r.msg), mode + '：結果不明先重讀一次狀態，不斷言沒送出');
    ok(r.v === 'form' && (mode === 'rate' ? /操作太頻繁，請稍等一分鐘再試/.test(r.msg) : unsure ? /無法確認是否已送出/.test(r.msg) && /會直接顯示已簽收/.test(r.msg) : /沒有送出/.test(r.msg)) && /內容都還在/.test(r.msg), mode + '：明確寫沒有送出、內容都還在（' + r.msg.replace(/\n/g, ' ') + '）');
    if (ERR400.includes(mode)) {
      const h = await page.evaluate(() => document.getElementById('errMsg').innerHTML);
      ok(r.msg.includes('後端說明<b>' + mode + '</b>') && !/<b>/.test(h), mode + '：顯示後端 detail 且有跳脫');
    }
    if (mode === 'signature_too_large') ok(/清除重簽/.test(r.msg) && /筆畫簡單/.test(r.msg), mode + '：提示清除重簽、筆畫簡單一點');
    ok(r.sel === 'ok,bad,ok,ok' && r.note === '盆器邊緣有缺角' && r.name === '王小明', mode + '：已填內容都還在');
    if (!/^signature_/.test(mode)) {
      ok(!r.dis, mode + '：可以直接再按送出');
      st.sign = 'ok';
      await page.click('#submitBtn'); await page.click('#askYes');
      await page.waitForSelector('#app[data-view="done"]', { timeout: 5000 }).catch(() => {});
      ok(await view(page) === 'done', mode + '：重送成功變已簽收');
    } else {
      await page.click('#padClear'); await draw(page);
      st.sign = 'ok';
      ok(await txt(page, '#errMsg') === '' || !(await btnDisabled(page)), mode + '：清除重簽後可再送');
      await page.click('#submitBtn'); await page.click('#askYes');
      await page.waitForSelector('#app[data-view="done"]', { timeout: 5000 }).catch(() => {});
      ok(await view(page) === 'done', mode + '：重簽後送出成功');
    }
    await ctx.close();
  }

  // 8. 送出回已經簽過：改顯示已簽收（用後端給的當時結果）
  {
    const { page, ctx } = await open(browser, '?cid=' + CODE, { sign: 'already' });
    await fillAll(page);
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForSelector('#app[data-view="done"]', { timeout: 5000 }).catch(() => {});
    const t = await txt(page, '#app');
    ok(await view(page) === 'done' && /已簽收/.test(t) && /葉子有黃/.test(t), '409 already_signed 顯示已簽收與當時結果');
    ok(await page.evaluate(() => { const i = document.querySelector('.sig-img'); return i ? i.getAttribute('src') : ''; }) === SIGNED.signatureUrl, '409 後重讀一次，拿到簽名圖網址');
    ok((await txt(page, '#app')).includes('2026/12/16 15:20'), '409 後顯示當時的簽收時間');
    await ctx.close();
  }

  // 9. 已簽過的連結再打開：直接唯讀；10. 無效、沒帶代碼：失效畫面附電話；讀取失敗可重試
  {
    const { page, ctx } = await open(browser, '?cid=' + CODE, { view: SIGNED });
    const t = await txt(page, '#app');
    ok(await view(page) === 'done' && /已簽收/.test(t) && /王小明/.test(t) && !(await page.$('#submitBtn')), '已簽過再打開直接顯示已簽收、不能改');
    ok(await page.evaluate(() => document.querySelector('#resultList .rrow').getAttribute('data-ok')) === '0', '已簽收畫面有問題的排最上面');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, '?cid=BAD', { view: 'invalid' });
    const t = await txt(page, '#app');
    ok(await view(page) === 'invalid' && /此連結已失效，請聯繫我們/.test(t) && /0979-893-619/.test(t), 'invalid 顯示失效與公司電話');
    ok(await page.evaluate(() => document.querySelector('a[href^="tel:"]').getAttribute('href')) === 'tel:0979893619', '電話可以直接撥');
    await ctx.close();
  }
  {
    const { page, st, ctx } = await open(browser, '');
    ok(await view(page) === 'invalid' && st.reqs.length === 0, '沒帶代碼顯示失效、不打後端');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, '?c=' + CODE);
    ok(await view(page) === 'invalid', '只認 cid，不認 c');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, '?cid=' + CODE, { view: 'rate' });
    ok(await view(page) === 'loaderror' && /操作太頻繁，請稍等一分鐘再試/.test(await txt(page, '#app')), '讀取 429 顯示操作太頻繁');
    await ctx.close();
  }
  {
    const { page, st, ctx } = await open(browser, '?cid=' + CODE);
    await fillAll(page);
    await page.evaluate(() => { pad.dataUrl = function () { return 'data:image/png;base64,' + 'A'.repeat(700000); }; });
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForTimeout(200);
    const m = await txt(page, '#errMsg');
    ok(/簽名檔太大/.test(m) && /內容都還在/.test(m) && st.reqs.filter((r) => r.action === ACT_SIGN).length === 0, '簽名圖超過 500KB 先擋、不送出');
    ok(await view(page) === 'form' && await page.inputValue('#signer') === '王小明', '擋下後內容保留');
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, '?cid=' + CODE, { view: 'abort' });
    ok(await view(page) === 'loaderror' && /重新讀取/.test(await txt(page, '#app')), '讀取失敗顯示可重試，不誤報失效');
    await ctx.close();
  }

  // 11. 示範模式不打後端；正式沒帶 demo 一定打後端（第 1 題已驗）
  {
    const { page, st, ctx } = await open(browser, '?demo=1');
    await fillAll(page);
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForSelector('#app[data-view="done"]', { timeout: 5000 }).catch(() => {});
    ok(await view(page) === 'done' && st.reqs.length === 0, '示範模式走完全程、沒打後端');
    await ctx.close();
  }

  // 送出逾時：先重讀狀態。已簽就直接顯示；未簽或重讀失敗都寫無法確認、內容保留
  for (const after of ['signed', 'pending', 'readfail']) {
    const { page, st, ctx } = await open(browser, '?cid=' + CODE);
    await fillAll(page);
    await page.evaluate(() => { SIGN_TIMEOUT_MS = 400; });
    st.hold = new Promise(() => {});
    await page.click('#submitBtn'); await page.click('#askYes');
    st.view = after === 'signed' ? SIGNED : after === 'pending' ? VIEW : 'abort';
    await page.waitForFunction(() => document.getElementById('app').getAttribute('data-view') === 'done' || (document.getElementById('errMsg') && document.getElementById('errMsg').style.display !== 'none'), null, { timeout: 5000 }).catch(() => {});
    const v = await view(page), m = await txt(page, '#errMsg');
    ok(st.reqs.filter((x) => x.action === ACT_VIEW).length === 2, '逾時後重讀' + after + '：有自動重讀一次');
    if (after === 'signed') ok(v === 'done' && /已簽收/.test(await txt(page, '#app')), '逾時後重讀為已簽：直接顯示已簽收');
    else {
      ok(v === 'form' && /無法確認是否已送出/.test(m) && !/沒有送出/.test(m), '逾時後重讀' + (after === 'pending' ? '為未簽' : '也失敗') + '：寫無法確認、不斷言沒送出');
      ok(await page.inputValue('#signer') === '王小明' && !(await btnDisabled(page)), '逾時後重讀' + after + '：內容保留、可以再按送出');
    }
    await ctx.close();
  }

  // 已簽收摘要：找不到結果或 ok 不是 true 的標無紀錄，不寫全部沒問題
  {
    const partial = Object.assign({}, SIGNED, { results: [{ id: 'i1', ok: true }, { id: 'i2', ok: 'yes' }, { id: 'i4', ok: true }] });
    const { page, ctx } = await open(browser, '?cid=' + CODE, { view: partial });
    const r = await page.evaluate(() => [].map.call(document.querySelectorAll('#resultList .rrow'), (n) => n.getAttribute('data-ok') + ':' + n.querySelector('.tag').textContent));
    const t = await txt(page, '#app');
    ok(r.filter((x) => x === '-:無紀錄').length === 2 && r.filter((x) => x === '1:沒問題').length === 2, '缺結果與 ok 非 true 的標無紀錄（' + r.join(',') + '）');
    ok(!/全部品項確認沒問題/.test(t) && /2 項查無確認紀錄/.test(t), '有無紀錄時不寫全部沒問題，請客人來電確認');
    await ctx.close();
    const allTrue = Object.assign({}, SIGNED, { results: ITEMS.map((it) => ({ id: it.id, ok: true, note: '' })) });
    const s2 = await open(browser, '?cid=' + CODE, { view: allTrue });
    ok(/全部品項確認沒問題/.test(await txt(s2.page, '#app')), '每一項都有結果且都 true 才寫全部沒問題');
    await s2.ctx.close();
  }

  // 示範模式：有 cid 時忽略 demo；示範三個畫面都有固定橫條
  {
    const { page, st, ctx } = await open(browser, '?cid=' + CODE + '&demo=signed');
    ok(st.reqs.length === 1 && st.reqs[0].action === ACT_VIEW && await view(page) === 'form' && !(await page.$('#demoBar')), 'cid 加 demo 仍打後端、不顯示假資料與示範橫條');
    await ctx.close();
  }
  for (const [q, v] of [['1', 'form'], ['signed', 'done'], ['invalid', 'invalid']]) {
    const { page, st, ctx } = await open(browser, '?demo=' + q);
    await page.evaluate(() => window.scrollTo(0, 99999));
    const bar = await page.evaluate(() => { const b = document.getElementById('demoBar'); if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.textContent, top: r.top, h: r.height, pos: getComputedStyle(b).position }; });
    ok(await view(page) === v && bar && bar.t === '示範畫面，不是正式簽收' && bar.pos === 'fixed' && bar.top === 0 && bar.h >= 36 && st.reqs.length === 0, 'demo=' + q + '：' + v + ' 畫面捲到底仍有固定示範橫條、不打後端');
    if (q === 'signed') ok(/示範：已簽收畫面/.test(await txt(page, '#app')) && !/^已簽收$/.test(await txt(page, '.stamp h1')), '示範已簽收標題改成示範：已簽收畫面');
    await ctx.close();
  }

  // 12. 360 與 430 寬：沒有橫向捲動、按鈕夠大、不重疊
  for (const w of [360, 430]) {
    const { page, ctx } = await open(browser, '?cid=' + CODE, { width: w, view: VIEW2 });
    await pick(page, 'i1', 'ok'); await pick(page, 'i3', 'bad');
    await page.fill('.item[data-id="i3"] textarea', '很長的說明'.repeat(40));
    const lay = await page.evaluate(() => {
      window.scrollTo(0, 0);   // 進度列是 sticky，捲動時本來就會蓋在卡片上方；量版面從頂端量
      const de = document.documentElement;
      const btns = [].filter.call(document.querySelectorAll('button'), (b) => b.getBoundingClientRect().width > 0).map((b) => b.getBoundingClientRect());
      let overlap = 0;
      for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
        const a = btns[i], b = btns[j];
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) overlap++;
      }
      const wide = [].filter.call(document.querySelectorAll('body *'), (n) => n.getBoundingClientRect().right > de.clientWidth + 0.5).map((n) => n.className || n.tagName);
      return { sw: de.scrollWidth, cw: de.clientWidth, minH: Math.min.apply(null, btns.map((b) => b.height)), overlap, wide: wide.slice(0, 3) };
    });
    ok(lay.sw <= lay.cw && !lay.wide.length, w + 'px 填寫畫面沒有橫向捲動' + (lay.wide.length ? '：' + lay.wide.join(',') : ''));
    ok(lay.minH >= 48, w + 'px 按鈕高度至少 48（最小 ' + lay.minH + '）');
    ok(lay.overlap === 0, w + 'px 按鈕沒有重疊');
    await page.click('#allOk');
    const dl = await page.evaluate(() => { const r = [].map.call(document.querySelectorAll('#ask button'), (b) => b.getBoundingClientRect()); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, ov: r[0].right > r[1].left, h: Math.min(r[0].height, r[1].height) }; });
    ok(dl.sw <= dl.cw && !dl.ov && dl.h >= 48, w + 'px 確認框按鈕不重疊、夠大');
    await ctx.close();
    const s2 = await open(browser, '?cid=' + CODE, { width: w, view: Object.assign({}, VIEW2, { status: 'signed', signedAt: SIGNED.signedAt, signer: '王小明', results: SIGNED.results }) });
    const d2 = await s2.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    ok(d2.sw <= d2.cw, w + 'px 已簽收畫面沒有橫向捲動');
    await s2.ctx.close();
  }

  // 截圖（示範資料）：填寫中、有問題展開、已簽收
  if (SHOTS2) {
    fs.mkdirSync(SHOTS2, { recursive: true });
    const a = await open(browser, '?cid=' + CODE, { view: VIEW2, fonts: true });
    await until2(a.page, () => [].every.call(document.querySelectorAll('.rec img'), (i) => i.complete && i.naturalWidth > 0));
    await pick(a.page, 'i1', 'ok'); await a.page.waitForTimeout(1000);
    await a.page.evaluate(() => window.scrollTo(0, 0));
    await a.page.screenshot({ path: path.join(SHOTS2, '03_客人頁現場記錄與照片.png'), fullPage: true });
    await fillAll(a.page);
    await a.page.click('#submitBtn'); await a.page.click('#askYes');
    await a.page.waitForSelector('#app[data-view="done"]');
    await until2(a.page, () => [].every.call(document.querySelectorAll('.rec img'), (i) => i.complete && i.naturalWidth > 0));
    await a.page.waitForTimeout(400);
    await a.page.screenshot({ path: path.join(SHOTS2, '04_客人頁已簽收.png'), fullPage: true });
    await a.ctx.close();
  }
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { page, ctx } = await open(browser, '?demo=1', { width: 390, fonts: true });
    await page.waitForTimeout(1200);
    for (const id of ['d1', 'd3', 'd4']) await pick(page, id, 'ok');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SHOTS, '01_填寫中.png'), fullPage: true });
    await pick(page, 'd2', 'bad');
    await page.fill('.item[data-id="d2"] textarea', '盆器邊緣有一處小缺角');
    await page.locator('.item[data-id="d2"]').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -140));
    await page.screenshot({ path: path.join(SHOTS, '02_有問題展開.png') });
    for (const id of ['d5', 'd6']) await pick(page, id, 'ok');
    await page.fill('#signer', '王小明');
    await draw(page);
    await page.click('#submitBtn'); await page.click('#askYes');
    await page.waitForSelector('#app[data-view="done"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, '03_已簽收.png'), fullPage: true });
    await ctx.close();
    console.log('截圖已存：' + SHOTS);
  }

  await browser.close();
  console.log('\n通過 ' + pass + '，失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
