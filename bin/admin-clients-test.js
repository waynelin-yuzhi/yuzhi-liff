// 後台客戶管理送出編號本機測試（假登入＋假後端；Playwright 用系統已裝的 Chrome）。不連後端、不寫任何客戶資料。
// 用法：node bin/admin-clients-test.js
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const FILE = path.join(__dirname, '..', 'admin', 'clients', 'index.html');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/admin/clients/';
const ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + '\n  got=' + JSON.stringify(a) + '\n  want=' + JSON.stringify(b)); }
const SB_STUB = `window.supabase = { createClient: function () { return { auth: {
  getSession: function () { return Promise.resolve({ data: { session: { access_token: 'tok', user: { email: 'boss@example.com' } } } }); },
  signOut: function () { return Promise.resolve({}); } } }; } };`;
const detail = (cid) => ({ ok: true, detail: { clientId: cid, short: '示範客戶', contact: '示範甲', phone: '000', hasCentralActual: true, sites: [], contacts: [] }, notes: [] });

async function open(browser, reply, noUuid, data) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), st = { writes: [], err: '' };
  if (noUuid) await ctx.addInitScript(() => { Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined }); });
  await ctx.route('**/*', async (route) => {
    const u = route.request().url(), p0 = u.split('?')[0];
    if (p0 === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(FILE, 'utf8').replace(/ integrity="[^"]*"/g, '') });
    if (/cdn\.jsdelivr\.net\/npm\/@supabase/.test(u)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: SB_STUB });
    if (p0 !== ENGINE) return route.fulfill({ status: 204, body: '' });
    const b = JSON.parse(route.request().postData() || '{}'), action = new URL(u).searchParams.get('action');
    let r = b.op === 'detail' ? (data || detail)(b.clientId) : { ok: true, data: [{ clientId: 'C001', short: '示範客戶' }] };
    if (action === 'adminCall') { st.writes.push(b); r = reply(st.writes.length, b); }
    if (r.abort) return route.abort('failed');
    if (r.wait) await r.wait;
    if (r.raw !== undefined) return route.fulfill({ status: r.http || 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: r.raw });
    return route.fulfill({ status: r.http || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body || r) });
  });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => { st.err += e.message; });
  await pg.goto(PAGE + '?cid=C001'); await pg.waitForSelector('#noteIn');
  return { ctx, pg, st };
}
const wait = (pg) => pg.waitForTimeout(250);
const note = async (pg, t) => { await pg.fill('#noteIn', t); await pg.click('#noteAdd'); await wait(pg); };
const edit = async (pg, v) => { if (!(await pg.isVisible('#editBox'))) await pg.click('#editBtn'); await pg.fill('[data-k="contact"]', v); await pg.click('#saveEdit'); await wait(pg); };
const msg = (pg, s) => pg.evaluate((q) => (document.querySelector(q) || {}).textContent, s);
const ids = (st) => st.writes.map((w) => w.params.requestId);

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const UNKNOWN = { http: 502, body: { ok: false, error: 'backend_error', detail: 'timeout' } };
    const UNSURE = '結果不明，請重新整理確認', BAD = { ok: false, error: 'client_not_found', detail: '找不到' };
    // 備註：結果不明與斷線的重試同號；成功後、內容改了都換新號
    let { ctx, pg, st } = await open(browser, (n) => n === 1 ? UNKNOWN : n === 2 ? { abort: true } : { ok: true });
    await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), UNSURE, '備註結果不明的字不變');
    await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), UNSURE, '備註斷線的字'); await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), '已新增', '備註成功的字不變');
    await note(pg, '甲'); await note(pg, '乙');
    let r = ids(st);
    ok(r.every((x) => /^[A-Za-z0-9._:-]{8,54}$/.test(x)), '編號合閘道格式、54 字內：' + r[0]);
    ok(r[0] === r[1] && r[1] === r[2], '同一份備註重試沿用同號'); ok(new Set(r.slice(2)).size === 3, '成功後與換內容都是新號');
    eq(Object.keys(st.writes[0].params).sort(), ['clientId', 'note', 'requestId'], '備註只多帶 requestId'); eq(st.writes[0].params.note, '甲', '備註內容不變');
    ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    // 沒成功、改了內容：新號；改回來也是新號
    ({ ctx, pg, st } = await open(browser, () => UNKNOWN));
    await note(pg, '甲'); await note(pg, '乙'); await note(pg, '甲'); ok(new Set(ids(st)).size === 3, '內容改了就換新號'); await ctx.close();
    // 編輯：中間加一則備註、收合再打開，同一份修改仍同號；存成功後換新號
    ({ ctx, pg, st } = await open(browser, (n, b) => b.fn === 'clientAddNote' ? { ok: true } : n === 1 ? UNKNOWN : { ok: true }));
    await edit(pg, '示範乙'); eq(await msg(pg, '#editMsg'), UNSURE, '儲存 backend_error 顯示結果不明');
    await note(pg, '插一則'); await pg.click('#editBtn'); await edit(pg, '示範乙'); await edit(pg, '示範乙');
    const e = st.writes.filter((w) => w.fn === 'clientUpdate').map((w) => w.params);
    eq(e.length, 3, '編輯送出三次'); ok(e[0].requestId === e[1].requestId && e[1].requestId !== e[2].requestId, '同一份修改重試同號、成功後換新號');
    eq([Object.keys(e[0]).sort(), e[0].patch], [['clientId', 'patch', 'requestId'], { contact: '示範乙' }], '編輯只多帶 requestId'); ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    // 編輯斷線、看不懂的回應也是結果不明；明確失敗的字不變
    ({ ctx, pg, st } = await open(browser, (n) => n === 1 ? { abort: true } : BAD));
    await edit(pg, '示範乙'); eq(await msg(pg, '#editMsg'), UNSURE, '編輯斷線的字'); await edit(pg, '示範乙'); eq(await msg(pg, '#editMsg'), '儲存失敗：找不到', '編輯明確失敗的字不變');
    await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), '新增失敗：找不到', '備註明確失敗的字不變'); await ctx.close();
    // 結果不明之後重開這位客戶：資料裡看得到就換新號，看不到仍同號
    for (const wrote of [true, false]) {
      const now = { contact: '示範甲', notes: [{ note: '甲' }] };
      ({ ctx, pg, st } = await open(browser, () => UNKNOWN, false, (cid) => { const d = detail(cid); d.detail.contact = now.contact; d.notes = now.notes.slice(); return d; }));
      await note(pg, '甲'); await edit(pg, '示範乙');
      if (wrote) { now.contact = '示範乙'; now.notes.unshift({ note: '甲' }); }
      await pg.click('#back'); await pg.click('.row'); await pg.waitForSelector('#noteIn');
      if (wrote) { now.contact = '示範甲'; await pg.click('#back'); await pg.click('.row'); await pg.waitForSelector('#noteIn'); }
      await edit(pg, '示範乙');
      await note(pg, '甲');
      const w = st.writes, same = w[0].params.requestId === w[3].params.requestId;
      ok(same === !wrote, '備註重開後' + (wrote ? '已寫入換新號' : '沒寫入仍同號')); ok((w[1].params.requestId === w[2].params.requestId) === !wrote, '編輯重開後' + (wrote ? '已寫入換新號' : '沒寫入仍同號'));
      ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    }
    // 500 以上、不是 JSON、沒有布林 ok：都是結果不明，再按一次同號
    const odd = [['504 帶 JSON', { http: 504, body: { code: 'GATEWAY_TIMEOUT', message: 'x' } }], ['546 帶 JSON', { http: 546, body: { code: 'WORKER_LIMIT', message: 'x' } }],
      ['504 不是 JSON', { http: 504, raw: '<html>504</html>' }], ['200 不是 JSON', { http: 200, raw: '<html>x</html>' }], ['200 空白', { http: 200, raw: '' }], ['200 內容是 null', { http: 200, raw: 'null' }],
      ['200 沒有 ok', { http: 200, body: { message: 'x' } }], ['200 的 ok 是字串', { http: 200, body: { ok: 'true' } }], ['400 沒有 ok', { http: 400, body: { message: 'x' } }],
      ['500 其他錯誤碼', { http: 500, body: { ok: false, error: 'db_error', detail: 'x' } }], ['503 卻說 ok', { http: 503, body: { ok: true } }], ['200 ambiguous', { http: 200, body: { ok: false, error: 'ambiguous', detail: 'x' } }]];
    for (const [name, rep] of odd) {
      ({ ctx, pg, st } = await open(browser, () => rep));
      await edit(pg, '示範乙'); eq(await msg(pg, '#editMsg'), UNSURE, '編輯 ' + name); await edit(pg, '示範乙');
      await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), UNSURE, '備註 ' + name); await note(pg, '甲');
      const x = ids(st); ok(x.length === 4 && x[0] === x[1] && x[2] === x[3], name + ' 重試同號'); ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    }
    // 確定沒寫的照舊說失敗
    for (const [name, rep, tail] of [['500 engine_not_configured', { http: 500, body: { ok: false, error: 'engine_not_configured', detail: '示範原因' } }, '示範原因'], ['400 fn_not_allowed', { http: 400, body: { ok: false, error: 'fn_not_allowed' } }, 'fn_not_allowed']]) {
      ({ ctx, pg, st } = await open(browser, () => rep));
      await edit(pg, '示範乙'); eq(await msg(pg, '#editMsg'), '儲存失敗：' + tail, '編輯 ' + name); await note(pg, '甲'); eq(await msg(pg, '#noteMsg'), '新增失敗：' + tail, '備註 ' + name); await ctx.close();
    }
    // 備註是哪一則：時間同正式資料（台北時間到分鐘）
    const tw = (min) => new Date(Date.now() + (480 + min) * 60000).toISOString().slice(0, 16).replace('T', ' ');
    const N = (t, min) => ({ ts: tw(min), note: t, byWho: 'boss@example.com' });
    const reopen = async (p) => { await p.click('#back'); await p.click('.row'); await p.waitForSelector('#noteIn'); };
    const old19 = Array.from({ length: 19 }, (_, i) => N('舊' + i, -1000 - i));
    for (const [name, before, after, fresh] of [
      ['滿 20 則、最舊那則同內容被擠掉、已寫入', old19.concat(N('甲', -5000)), [N('甲', 0)].concat(old19), true],
      ['滿 20 則、沒寫入', old19.concat(N('甲', -5000)), old19.concat(N('甲', -5000)), false],
      ['滿 20 則、別的備註擠掉同內容、沒寫入', old19.concat(N('甲', -5000)), [N('別的', 0)].concat(old19), false],
      ['送出前讀取失敗回空、重拉看到舊的、沒寫入', [], [N('甲', -5000)], false],
      ['送出前讀取失敗回空、已寫入', [], [N('甲', 0), N('甲', -5000)], true],
      ['重拉讀取失敗回空', [N('甲', -5000)], [], false],
      ['第一則備註、已寫入', [], [N('甲', 0)], true]]) {
      let now = before;
      ({ ctx, pg, st } = await open(browser, () => UNKNOWN, false, (cid) => Object.assign(detail(cid), { notes: now })));
      await note(pg, '甲'); now = after; await reopen(pg); await note(pg, '甲');
      ok((ids(st)[0] !== ids(st)[1]) === fresh, name + (fresh ? '：換新號' : '：仍同號')); ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    }
    // 送出途中切走又切回：第一則成功只算一次；之後同內容結果不明，看得到第二則才換新號
    for (const seen of [true, false]) for (const second of [true, false]) {
      let now = [], go; const gate = new Promise((res) => { go = res; });
      ({ ctx, pg, st } = await open(browser, (n) => n === 1 ? { wait: gate, body: { ok: true } } : UNKNOWN, false, (cid) => Object.assign(detail(cid), { notes: now })));
      await note(pg, '甲'); if (seen) now = [N('甲', 0)];
      await reopen(pg); go(); await wait(pg);
      await note(pg, '甲'); now = second ? [N('甲', 0), N('甲', 0)] : [N('甲', 0)];
      await reopen(pg); await note(pg, '甲');
      const x = ids(st); ok(x[0] !== x[1] && (x[1] !== x[2]) === second, '途中切走（切回時' + (seen ? '看得到' : '還看不到') + '第一則）第二則' + (second ? '已寫入換新號' : '沒寫入仍同號')); ok(!st.err, '沒有腳本錯誤：' + st.err); await ctx.close();
    }
    // 沒切走：剛成功一則，緊接同內容結果不明，重拉只看到第一則＝沒寫入
    for (const second of [true, false]) {
      let now = [];
      ({ ctx, pg, st } = await open(browser, (n) => n === 1 ? { ok: true } : UNKNOWN, false, (cid) => Object.assign(detail(cid), { notes: now })));
      await note(pg, '甲'); await note(pg, '甲'); now = second ? [N('甲', 0), N('甲', 0)] : [N('甲', 0)]; await reopen(pg); await note(pg, '甲');
      const x = ids(st); ok(x[0] !== x[1] && (x[1] !== x[2]) === second, '連記兩則、第二則' + (second ? '已寫入換新號' : '沒寫入仍同號')); await ctx.close();
    }
    // 沒有 randomUUID 的瀏覽器也產得出來
    ({ ctx, pg, st } = await open(browser, () => UNKNOWN, true));
    await note(pg, '甲'); await ctx.close();
    ok(/^adm:[0-9a-f]{32}$/.test(ids(st)[0]), '舊瀏覽器的編號：' + ids(st)[0]);
  } finally { await browser.close(); }
  console.log((fail ? 'FAILED ' : 'ok ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
