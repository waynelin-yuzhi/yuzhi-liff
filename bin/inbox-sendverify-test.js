// 收件匣送出「結果不明」的背景確認（2026-12-23）：從 inbox/index.html 抽出函式，用假 api、假時鐘、假 localStorage 實跑
// 用法：node bin/inbox-sendverify-test.js [inbox/index.html]
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let fail = 0, n = 0; const ok = (c, msg) => { n++; if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
scripts.forEach((s, i) => { try { new vm.Script(s); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
const grab = (name) => {
  const i = html.indexOf('\n  function ' + name + '(');
  if (i < 0) throw new Error('找不到 ' + name);
  const line = html.slice(i + 1, html.indexOf('\n', i + 1));
  if (/\}\s*$/.test(line) && !/\{\s*(\/\*.*\*\/)?\s*$/.test(line)) return line;
  const end = html.indexOf('\n  }\n', i);
  return html.slice(i + 1, end + 4);
};
const svLine = html.split('\n').find((l) => l.startsWith('  var SV = '));

function makeCtx() {
  const store = {};
  const ctx = {
    NOW: Date.parse('2026-12-23T01:00:00Z'),   // 台北 09:00
    cur: 'Uhere', gate: false, calls: [], toasts: [], apDoneCalls: [], resolveCalls: [], recheckCalls: [], cleared: [], KEEP_AT: { Ua: '2026-12-23 08:30' }, MDONE: {},
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { visibilityState: 'visible' },
    DEFAULT_ATT_TEXT: { '附上照片，請查收。': 1, '附上檔案，請查收。': 1 },
    LOG: [],
  };
  ctx.Date = class extends Date { static now() { return ctx.NOW; } };
  ctx.gateOn = () => ctx.gate;
  ctx.toast = (t) => ctx.toasts.push(t);
  ctx.cname = (c) => '客' + c;
  // 跟真的 apDone 一樣寬：整位客戶的草稿暫存、draft 標記都清掉，記 DONE_NOTE
  ctx.apDone = (ids, cid, note) => { ctx.apDoneCalls.push({ ids, cid, note }); ids.forEach((id) => { if (id) ctx.DONE_AP[id] = ctx.NOW; }); ctx.localStorage.removeItem('yz_draft:' + cid); ctx.unsureClear(cid, 'draft'); if (note) ctx.DONE_NOTE[cid] = { t: note, at: ctx.NOW }; };
  ctx.DONE_AP = {}; ctx.DONE_NOTE = {}; ctx.QR = { run: null }; ctx.qrN = 0; ctx.qrAbort = () => { ctx.qrN++; ctx.QR.run = null; }; ctx.OV = { pending: [] }; ctx.THREAD = null; ctx.listN = 0; ctx.mergeOverview = () => {}; ctx.renderList = () => { ctx.listN++; };
  ctx.unsureResolve = (cid, t, x) => ctx.resolveCalls.push({ cid, t, x });
  ctx.unsureRecheck = (cid) => { ctx.recheckCalls.push(cid); return true; };
  ctx.REPLY = null;   // 假 api 的回應：函式（回 Promise）
  ctx.api = (payload, quiet) => { ctx.calls.push({ payload, quiet }); return ctx.REPLY(payload); };
  ctx.SENDLOG = {
    list: () => JSON.parse(JSON.stringify(ctx.LOG)),
    set: (id, state, note, extra) => ctx.LOG.forEach((x) => { if (x.id === id) { x.state = state; x.note = note; x.doneAt = ctx.NOW; if (extra) Object.assign(x, extra); } }),
    mark: (id, extra) => ctx.LOG.forEach((x) => { if (x.id === id) Object.assign(x, extra); }),
    drop: (id) => { ctx.LOG = ctx.LOG.filter((x) => x.id !== id); },
  };
  vm.createContext(ctx);
  vm.runInContext([svLine].concat(['normTxt', 'tpeSecond', 'tpeMinute', 'sameMsgHit', 'unsureGet', 'unsureClear', 'svKind', 'svManualOf', 'svLive', 'svDue', 'svWhen', 'svTick', 'svCheck', 'svApply', 'svApGone', 'svApSent', 'svPasted', 'svResolved', 'apGone'].map(grab)).join('\n'), ctx);
  return ctx;
}
const tick = () => new Promise((r) => setImmediate(r));
const T0 = Date.parse('2026-12-23T01:00:00Z');
const entry = (o) => Object.assign({ id: 's1', cid: 'Ua', name: '甲', text: '您好，明天見', state: 'unsure', note: '', at: T0, doneAt: T0, page: 'p' }, o);
const marker = (ctx, cid, kind, o) => { const cur = JSON.parse(ctx.localStorage.getItem('yz_unsure:' + cid) || '{}'); cur[kind] = Object.assign({ text: '您好，明天見', ap: '', mode: 'ap', at: T0, sent: T0, msg: '', approved: false, rolledBack: false, publishAt: '', sentNow: true, att: [], lg: '' }, o); ctx.localStorage.setItem('yz_unsure:' + cid, JSON.stringify(cur)); };
const thread = (o) => Object.assign({ ok: true, contactId: 'Ua', messages: [] }, o);
const resolveWith = (t) => () => Promise.resolve(t);

async function runCase(setup) {
  const ctx = makeCtx(); setup.prep(ctx);
  ctx.NOW = T0 + (setup.at || 2000);
  const p = ctx.svTick(!!setup.fg);
  await tick(); await tick();
  return { ctx, p };
}

(async () => {
  // 已排程命中
  let r = await runCase({ prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' }); c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1234', found: true, status: '已排程', lineSent: false, scheduled: true, publishAt: '2026-12-23 08:30' } })); } });
  let x = r.ctx.LOG[0];
  ok(r.p === 1 && r.ctx.calls.length === 1 && r.ctx.calls[0].quiet === true && r.ctx.calls[0].payload.inbox.op === 'thread' && r.ctx.calls[0].payload.inbox.apId === 'AP-1234' && r.ctx.calls[0].payload.inbox.limit === 120, '1.5 秒後發一次唯讀 thread 查詢（quiet、帶 apId）');
  ok(x.state === 'done' && x.note === '已排程 2026-12-23 08:30', '已排程命中：結果列改已送出、備註已排程');
  ok(r.ctx.apDoneCalls.length === 1 && r.ctx.apDoneCalls[0].ids[0] === 'AP-1234' && r.ctx.apDoneCalls[0].note === '已排程，2026-12-23 08:30 送出', '已排程命中：呼叫 apDone 清掉那位的標記（說明與稿區一致）');
  ok(r.ctx.toasts.length === 1 && r.ctx.toasts[0] === '（客Ua）已確認：已排程 08:30 送出', '不在那位：補一行白話 toast（當天只寫時分）');
  ok(!('Ua' in r.ctx.KEEP_AT) && r.ctx.unsureGet('Ua').draft === undefined, '已排程命中：預定時間記憶與不明標記都清掉');
  ok(r.ctx.resolveCalls.length === 0 && r.ctx.recheckCalls.length === 0, '不在那位時不動畫面（不呼叫 unsureResolve、不重抓那位）');

  // lineSent 命中
  r = await runCase({ prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' }); c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1234', found: true, status: '已發佈', lineSent: true, sentAt: '2026-12-23 09:00:12', scheduled: false } })); } });
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.LOG[0].note === '後台紀錄已送到客戶' && r.ctx.apDoneCalls[0].note === '已送出（後台紀錄 09:00 已送到客戶）' && r.ctx.toasts[0] === '（客Ua）已確認：後台紀錄已送到客戶', 'lineSent 命中：已送出、後台紀錄已送到客戶');

  // 對話紀錄文字命中（稿區既有規則）
  r = await runCase({ prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' }); c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:30', text: '您好，明天見' }], apStatus: { id: 'AP-1234', found: true, status: '待核可', lineSent: false, scheduled: false } })); } });
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.LOG[0].note === '對話紀錄 09:00 有這則', '對話紀錄有一模一樣的我方訊息：已送出');

  // 維持不明的各種情況
  const keep = async (label, t, extra) => {
    const rr = await runCase({ prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', Object.assign({ ap: 'AP-1234' }, extra || {})); c.REPLY = typeof t === 'function' ? t : resolveWith(t); } });
    const y = rr.ctx.LOG[0];
    ok(y.state === 'unsure' && y.note === '' && rr.ctx.apDoneCalls.length === 0 && rr.ctx.toasts.length === 0 && rr.ctx.unsureGet('Ua').draft && !rr.ctx.SV.busy.Ua, label + '：維持結果不明、文字不變、不提示、標記留著');
    return rr;
  };
  await keep('待核可', thread({ apStatus: { id: 'AP-1234', found: true, status: '待核可', lineSent: false, scheduled: false } }));
  await keep('待核可但 lineSent 為真', thread({ apStatus: { id: 'AP-1234', found: true, status: '待核可', lineSent: true, scheduled: false } }));
  await keep('found:false', thread({ apStatus: { id: 'AP-1234', found: false } }));
  await keep('error:true', thread({ apStatus: { id: 'AP-1234', found: true, error: true, scheduled: true } }));
  await keep('查詢被拒絕', () => Promise.reject(new Error('net')));
  await keep('回應不是物件', 'oops');
  await keep('回應 ok:false', { ok: false, error: 'x' });
  await keep('id 對不上', thread({ apStatus: { id: 'AP-9999', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-23 08:30' } }));
  await keep('對話串不是這位', thread({ contactId: 'Uother', apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true } }));
  await keep('lineSent 不是 true', thread({ apStatus: { id: 'AP-1234', found: true, status: '已核可', lineSent: 'yes', scheduled: false } }));
  await keep('舊後台退回待核可（rolledBack）', thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:30', text: '您好，明天見' }], apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true } }), { rolledBack: true });
  const rej = await keep('查詢丟例外', () => { throw new Error('sync'); });
  ok(!rej.ctx.SV.busy.Ua, '查詢丟例外：鎖會放掉');

  // 紀錄在回應回來前被拿掉／已有結論
  for (const [label, act] of [['按了知道了', (c) => c.SENDLOG.drop('s1')], ['別的路徑改成 done', (c) => c.SENDLOG.set('s1', 'done', '')], ['別的路徑改成 fail', (c) => c.SENDLOG.set('s1', 'fail', '沒送出')]]) {
    const c = makeCtx(); c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' });
    let release; c.REPLY = () => new Promise((res) => { release = () => res(thread({ apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-23 08:30' } })); });
    c.NOW = T0 + 2000; c.svTick(false); act(c); release(); await tick(); await tick();
    const y = c.LOG[0];
    ok(c.apDoneCalls.length === 0 && c.toasts.length === 0 && (!y || y.state !== 'done' || y.note === ''), '回應晚到、紀錄已' + label + '：不再改、不跳 toast');
  }

  // 手動回覆
  r = await runCase({ prep: (c) => { c.LOG = [entry({ m: 1 })]; marker(c, 'Ua', 'manual', { mode: '', lg: 's1' }); c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:40', text: '您好，明天見' }] })); } });
  ok(r.ctx.calls[0].payload.inbox.apId === undefined, '手動回覆：查詢不帶 apId');
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.LOG[0].note === '對話紀錄 09:00 有這則' && r.ctx.unsureGet('Ua').manual === undefined && r.ctx.MDONE.Ua && /09:00/.test(r.ctx.MDONE.Ua.t) && r.ctx.toasts[0] === '（客Ua）已確認：已送出，對話紀錄 09:00 有這則' && r.ctx.apDoneCalls.length === 0, '手動回覆命中：清標記、結果列已送出、設 MDONE、不呼叫 apDone');
  r = await runCase({ prep: (c) => { c.LOG = [entry({ m: 1 })]; marker(c, 'Ua', 'manual', { mode: '', lg: 's1' }); c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 08:50:00', text: '您好，明天見' }, { side: 'out', ts: '2026-12-23 09:01:00', text: '您好，明天見！' }] })); } });
  ok(r.ctx.LOG[0].state === 'unsure' && r.ctx.unsureGet('Ua').manual && r.ctx.toasts.length === 0, '手動回覆不命中（時間在送出前、文字不完全相同）：維持不明');
  r = await runCase({ prep: (c) => { c.LOG = [entry({ m: 1 })]; c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:40', text: '您好，明天見' }] })); } });
  ok(r.p === 0 && r.ctx.calls.length === 0 && r.ctx.LOG[0].state === 'unsure', '手動回覆沒有標記：不查、維持不明');
  r = await runCase({ prep: (c) => { c.LOG = [entry({ m: 1 })]; marker(c, 'Ua', 'manual', { mode: '', lg: 's-other' }); c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:40', text: '您好，明天見' }] })); } });
  ok(r.p === 0 && r.ctx.LOG[0].state === 'unsure', '手動回覆標記是別一次送出的：不拿來判');
  r = await runCase({ prep: (c) => { c.LOG = [entry({ m: 1 })]; marker(c, 'Ua', 'manual', { mode: '' }); c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:40', text: '您好，明天見' }] })); } });
  ok(r.ctx.LOG[0].state === 'done', '舊標記沒有 lg：文字對得上同一次送出就照判');

  // 舊紀錄沒有 ap／m：不查
  r = await runCase({ prep: (c) => { c.LOG = [entry({})]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' }); c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 0 && r.ctx.calls.length === 0, '舊紀錄（沒有 ap 也沒有 m）：照舊，不做背景確認');

  // 整頁重載留下的（沒有本機標記，只有 ap）
  r = await runCase({ prep: (c) => { c.LOG = [entry({ ap: 'AP-1234', note: '這則是在另一個畫面或重新載入前送出的，結果不明，請看對話紀錄再決定，不會自動重送' })]; c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-24 08:30' } })); } });
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.apDoneCalls.length === 0 && r.ctx.DONE_AP['AP-1234'] && r.ctx.toasts[0] === '（客Ua）已確認：已排程 12-24 08:30 送出', '重載前送出、只有 ap：已排程也能確認（隔天寫月日；沒有標記不呼叫 apDone）');

  // 登入門、背景
  r = await runCase({ prep: (c) => { c.gate = true; c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 0 && r.ctx.calls.length === 0, '登入門開著：不查');
  r = await runCase({ prep: (c) => { c.document.visibilityState = 'hidden'; c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 0 && r.ctx.calls.length === 0, '頁面在背景：不查');
  r = await runCase({ at: 800, prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 0, '變成結果不明未滿 1.5 秒：還不查');
  r = await runCase({ at: 800, fg: true, prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 1, '回到前景：不等退避，馬上查');
  r = await runCase({ at: 7 * 3600000, fg: true, prep: (c) => { c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({})); } });
  ok(r.p === 0, '超過 6 小時：不查');

  // 退避、次數上限、最短間隔、同一位不併發
  {
    const c = makeCtx(); c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' });
    c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1234', found: true, status: '待核可', lineSent: false, scheduled: false } }));
    const hits = [];
    for (let t = 0; t <= 3600000; t += 1000) { c.NOW = T0 + t; if (c.svTick(false)) hits.push(t); await tick(); }
    ok(JSON.stringify(hits) === JSON.stringify([2000, 6000, 20000, 75000, 180000, 420000]), '退避時間：1.5 秒、6 秒、20 秒、75 秒、180 秒、420 秒（每秒檢查一次）實際 ' + hits.join(','));
    ok(c.calls.length === 6 && c.LOG[0].vn === 6, '一小時內只查 6 次');
    let fgN = 0; for (let i = 0; i < 20; i++) { c.NOW += 5000; fgN += c.svTick(true); await tick(); }
    ok(fgN === 3 && c.calls.length === 9, '回前景再查最多到上限 9 次就停');
    ok(!c.svLive(c.LOG[0], c.NOW), '到上限後結果列不再寫「正在自動確認」');
    const c2 = makeCtx(); c2.LOG = [entry({ ap: 'AP-1234' })]; c2.REPLY = resolveWith(thread({}));
    c2.NOW = T0 + 2000; c2.svTick(true); await tick(); c2.NOW += 1000; ok(c2.svTick(true) === 0, '同一筆 4 秒內不連查（回前景連發的事件）');
    const c3 = makeCtx(); c3.LOG = [entry({ id: 's1', ap: 'AP-1234' }), entry({ id: 's2', ap: 'AP-1235' })];
    c3.REPLY = () => new Promise(() => {});
    c3.NOW = T0 + 2000; ok(c3.svTick(false) === 1 && c3.calls.length === 1, '同一位同時只發一個查詢');
    c3.NOW += 5000; ok(c3.svTick(true) === 0, '前一個查詢還沒回來：同一位不再發');
  }

  // 他就在那位
  r = await runCase({ prep: (c) => { c.cur = 'Ua'; c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' }); c.REPLY = resolveWith(thread({})); } });
  ok(r.ctx.calls.length === 0 && r.ctx.recheckCalls[0] === 'Ua' && r.ctx.LOG[0].state === 'unsure', '在那位且有標記：交給現有回查，不自己查、不動結果列');
  r = await runCase({ prep: (c) => { c.cur = 'Ua'; c.LOG = [entry({ ap: 'AP-1234' })]; c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-23 08:30' } })); } });
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.apDoneCalls.length === 0 && r.ctx.toasts.length === 0 && r.ctx.resolveCalls.length === 0, '在那位但沒有標記（重載前送出）：只改結果列，不動稿區、不提示');
  {
    const c = makeCtx(); c.LOG = [entry({ ap: 'AP-1234' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1234' });
    const t = thread({ apStatus: { id: 'AP-1234', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-23 08:30' } });
    let release; c.REPLY = () => new Promise((res) => { release = () => res(t); });
    c.NOW = T0 + 2000; c.svTick(false); c.cur = 'Ua'; release(); await tick(); await tick();
    ok(c.resolveCalls.length === 1 && c.resolveCalls[0].t === t && c.resolveCalls[0].x === undefined && c.apDoneCalls.length === 0 && c.toasts.length === 0, '查詢中他切到那位：同一份回應交給 unsureResolve，不重複 apDone、不跳 toast');
  }

  // B：稿區確認時同步結果列
  {
    const c = makeCtx(); c.LOG = [entry({ id: 's1', ap: 'AP-1234' }), entry({ id: 's2', ap: 'AP-1111' }), entry({ id: 's3', cid: 'Ub', ap: 'AP-1234' }), entry({ id: 's4', ap: 'AP-1234', state: 'fail', note: 'x' })];
    c.svResolved('Ua', 'draft', { ap: 'AP-1234' }, '已排程 2026-12-23 08:30');
    ok(c.LOG[0].state === 'done' && c.LOG[0].note === '已排程 2026-12-23 08:30' && c.LOG[1].state === 'unsure' && c.LOG[2].state === 'unsure' && c.LOG[3].state === 'fail', 'svResolved：只改同一位、同一張稿、還是結果不明的那筆');
    c.LOG = [entry({ id: 's1', m: 1 }), entry({ id: 's2', m: 1, text: '別的字' }), entry({ id: 's3', ap: 'AP-1234' })];
    c.svResolved('Ua', 'manual', { text: '您好，明天見', lg: 's1' }, '對話紀錄 09:00 有這則');
    ok(c.LOG[0].state === 'done' && c.LOG[1].state === 'unsure' && c.LOG[2].state === 'unsure', 'svResolved 手動回覆：只改對得上的那一次');
  }
  const ur = grab('unsureResolve');
  ok(/if \(mHit\) \{ svResolved\(cid, 'manual', m,/.test(ur), 'unsureResolve 手動回覆命中：同步結果列');
  ok(/if \(dHit\) \{ svResolved\(cid, 'draft', d,/.test(ur) && /lineSent === true && aps\.status !== '待核可'\) \{ svResolved\(cid, 'draft', d,/.test(ur) && /aps\.scheduled === true\) \{ svResolved\(cid, 'draft', d,/.test(ur) && /if \(dSched\) \{ svResolved\(cid, 'draft', d,/.test(ur), 'unsureResolve 四個確認點（對話紀錄、lineSent、兩種已排程）都同步結果列');

  // 審查退回（標記被後一次送出蓋掉）：s1(AP-1) 命中時不可以清掉 AP-2 的標記、附件、草稿暫存、預定時間
  const crossSetup = (withMarker) => (c) => {
    c.LOG = [entry({ id: 's2', ap: 'AP-2', at: T0 + 60000, doneAt: T0 + 60000 }), entry({ id: 's1', ap: 'AP-1' })];
    if (withMarker) marker(c, 'Ua', 'draft', { ap: 'AP-2', text: '第二張稿', att: [{ url: 'u1', kind: 'image' }], approved: true, rolledBack: true });
    c.localStorage.setItem('yz_draft:Ua', JSON.stringify({ ap: 'AP-3', text: '改到一半' }));
    c.OV.pending = [{ id: 'AP-1', contactId: 'Ua' }, { id: 'AP-3', contactId: 'Ua' }];
    c.QR.run = { ap: 'AP-3' };
    c.REPLY = (pl) => Promise.resolve(pl.inbox.apId === 'AP-1' ? thread({ apStatus: { id: 'AP-1', found: true, status: '已發佈', lineSent: true, scheduled: false } }) : thread({ apStatus: { id: pl.inbox.apId, found: true, status: '已核可', lineSent: false, scheduled: false } }));
  };
  for (const own of [true, false]) {   // 審查建議：重載前送出的稿查到已送出時，這張稿自己的草稿暫存要清（否則新稿會問要不要貼回已送出的字）；別張稿的不動；壞掉的暫存不讓流程中斷
    const c = makeCtx(); crossSetup(false)(c); const sv = own ? JSON.stringify({ ap: 'AP-1', text: '改過的字', at: T0 }) : '{壞掉';
    c.localStorage.setItem('yz_draft:Ua', sv); c.NOW = T0 + 2000; c.svTick(false); await tick(); await tick();
    const s1 = c.LOG.find((y) => y.id === 's1');
    ok(s1.state === 'done' && c.apDoneCalls.length === 0 && c.DONE_AP['AP-1'], (own ? '暫存是這張稿' : '暫存內容壞掉') + '：照常改成已送出');
    ok(own ? c.localStorage.getItem('yz_draft:Ua') === null : c.localStorage.getItem('yz_draft:Ua') === sv, own ? '暫存是這張稿：一併清掉' : '暫存內容壞掉：不動、不中斷');
    ok(c.KEEP_AT.Ua === '2026-12-23 08:30' && !c.DONE_NOTE.Ua, (own ? '暫存是這張稿' : '暫存內容壞掉') + '：KEEP_AT、DONE_NOTE 沒被動');
  }
  for (const withMarker of [true, false]) {
    const c = makeCtx(); crossSetup(withMarker)(c); c.NOW = T0 + 2000; c.svTick(false); await tick(); await tick();
    const s1 = c.LOG.find((y) => y.id === 's1'), s2 = c.LOG.find((y) => y.id === 's2'), mk = c.unsureGet('Ua').draft;
    const lbl = withMarker ? '標記是 AP-2' : '沒有任何標記（重載前送出）';
    ok(s1.state === 'done' && s1.note === '後台紀錄已送到客戶', lbl + '：s1(AP-1) 命中改成已送出');
    ok(s2.state === 'unsure', lbl + '：s2(AP-2) 仍是結果不明');
    ok(withMarker ? (mk && mk.ap === 'AP-2' && mk.att.length === 1 && mk.rolledBack === true) : !mk, lbl + '：AP-2 的標記與保管的附件都還在');
    ok(c.localStorage.getItem('yz_draft:Ua') === JSON.stringify({ ap: 'AP-3', text: '改到一半' }) && c.KEEP_AT.Ua === '2026-12-23 08:30' && !c.DONE_NOTE.Ua, lbl + '：yz_draft、KEEP_AT、DONE_NOTE 都沒被動');
    ok(c.apDoneCalls.length === 0 && c.DONE_AP['AP-1'] && !c.DONE_AP['AP-2'] && c.OV.pending.length === 1 && c.OV.pending[0].id === 'AP-3' && c.listN === 1 && c.qrN === 0, lbl + '：不呼叫 apDone，只把 AP-1 記成已處理、從清單拿掉，別張稿的快捷修改不中止');
    ok(c.toasts[0] === '（客Ua）已確認：後台紀錄已送到客戶', lbl + '：照常提示');
  }
  {
    const c = makeCtx(); c.LOG = [entry({ ap: 'AP-1' })]; marker(c, 'Ua', 'draft', { ap: 'AP-1' }); c.localStorage.setItem('yz_draft:Ua', '{"x":1}');
    c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1', found: true, status: '已發佈', lineSent: true } }));
    c.NOW = T0 + 2000; c.svTick(false); await tick(); await tick();
    ok(c.apDoneCalls.length === 1 && c.apDoneCalls[0].ids[0] === 'AP-1' && !c.unsureGet('Ua').draft && c.localStorage.getItem('yz_draft:Ua') === null && !('Ua' in c.KEEP_AT), '標記就是這張稿：照舊 apDone 收掉');
  }

  // 第 3 點：不留過期的結果不明列
  {
    const c = makeCtx(); c.LOG = [entry({ id: 's3', ap: 'AP-1', state: 'done' }), entry({ id: 's1', ap: 'AP-1' }), entry({ id: 's2', ap: 'AP-2' }), entry({ id: 's4', cid: 'Ub', ap: 'AP-1' })];
    c.svApSent('Ua', 'AP-1', 's3', '已排程 2026-12-23 08:30');
    ok(c.LOG[1].state === 'done' && c.LOG[1].note === '已排程 2026-12-23 08:30' && c.LOG[2].state === 'unsure' && c.LOG[3].state === 'unsure' && c.LOG[0].note === '', '再送一次成功：同一位同一張稿先前的結果不明一起改成已送出，別張與別位不動');
    const c2 = makeCtx(); c2.LOG = [entry({ id: 's1', ap: 'AP-1' }), entry({ id: 's2', ap: 'AP-2' })];
    c2.svResolved('Ua', 'draft', { ap: 'AP-1' }, '你已確認送到');
    ok(c2.LOG[0].state === 'done' && c2.LOG[0].note === '你已確認送到' && c2.LOG[1].state === 'unsure', '紅框「已經送到了」：那筆改成已送出、備註你已確認送到');
  }
  {
    const c = makeCtx(); c.LOG = [entry({ id: 's1', ap: 'AP-1' })];
    c.svPasted('Ua', 'draft', { ap: 'AP-1', mode: 'ap', rolledBack: false });
    ok(c.LOG[0].state === 'unsure' && /貼回框裡/.test(c.LOG[0].note) && !/已送出/.test(c.LOG[0].note.replace('後台若查到已送出', '')), '「沒送到，貼回框裡」：維持結果不明，不寫已送出');
    c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:30', text: '您好，明天見' }], apStatus: { id: 'AP-1', found: true, status: '待核可', lineSent: false } }));
    c.NOW = T0 + 2000; c.svTick(false); await tick(); await tick();
    ok(c.LOG[0].state === 'unsure', '貼回後只認後台紀錄：對話紀錄有同樣文字也不下結論（可能是他再送的那次）');
    c.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1', found: true, status: '已排程', scheduled: true, publishAt: '2026-12-23 08:30' } }));
    c.NOW = T0 + 10000; c.cur = 'Ua'; c.svTick(true); await tick(); await tick();
    ok(c.LOG[0].state === 'prior' && c.LOG[0].note === '已排程 2026-12-23 08:30，你貼回框裡的字不要再送' && c.toasts[0] === '（客Ua）已確認：已排程 08:30 送出，框裡貼回的字不要再送' && c.apDoneCalls.length === 0, '貼回後查到後台已排程：照實顯示並提醒不要再送（他在那位也提醒），結果列留著要按知道了');
    const c2 = makeCtx(); c2.LOG = [entry({ id: 's1', ap: 'AP-1' })]; c2.svPasted('Ua', 'draft', { ap: 'AP-1', mode: 'ap', rolledBack: true });
    c2.REPLY = resolveWith(thread({ apStatus: { id: 'AP-1', found: true, status: '已排程', scheduled: true } })); c2.NOW = T0 + 2000; c2.svTick(false); await tick(); await tick();
    ok(c2.LOG[0].state === 'unsure', '貼回的是舊後台退回的稿：照稿區規則不自動收');
    const c3 = makeCtx(); c3.LOG = [entry({ id: 's1', m: 1 })]; marker(c3, 'Ua', 'manual', { text: '您好，明天見', lg: 's1', sent: T0 });
    c3.svPasted('Ua', 'manual', c3.unsureGet('Ua').manual); c3.unsureClear('Ua', 'manual');
    c3.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:00:30', text: '您好，明天見' }] })); c3.NOW = T0 + 2000;
    ok(c3.svTick(true) === 0 && c3.LOG[0].state === 'unsure' && /貼回框裡/.test(c3.LOG[0].note) && !c3.svLive(c3.LOG[0], c3.NOW), '手動回覆貼回：維持不明、不再背景確認（文字分不出是哪一次）');
  }
  // 手動標記被後一次送出蓋掉
  {
    const c = makeCtx(); c.LOG = [entry({ id: 's2', m: 1, at: T0 + 60000, doneAt: T0 + 60000 }), entry({ id: 's1', m: 1 })];
    marker(c, 'Ua', 'manual', { mode: '', lg: 's2', sent: T0 + 60000 });
    ok(!c.svManualOf(c.LOG[1], c.unsureGet('Ua').manual) && c.svManualOf(c.LOG[0], c.unsureGet('Ua').manual), '手動標記被後一次蓋掉：只對得上後一次（lg）');
    ok(!c.svManualOf(c.LOG[1], { text: '您好，明天見', sent: T0 + 60000 }), '沒有 lg 的舊標記：比這一筆晚按下的不拿來判');
    c.REPLY = resolveWith(thread({ messages: [{ side: 'out', ts: '2026-12-23 09:01:30', text: '您好，明天見' }] }));
    c.NOW = T0 + 63000; c.svTick(true); await tick(); await tick(); c.NOW += 5000; c.svTick(true); await tick(); await tick();
    ok(c.LOG.find((y) => y.id === 's2').state === 'done' && c.LOG.find((y) => y.id === 's1').state === 'unsure', '後一次命中：只改後一次，前一次維持不明');
  }
  ok(/var finish = function \(msg\) \{ svResolved\(cid, 'draft', d, '你已確認送到'\);/.test(html) && /'unsMOk'\)\.onclick = function \(ev\) \{ ev\.preventDefault\(\); svResolved\(cid, 'manual', m, '你已確認送到'\);/.test(html), '接線：兩個「已經送到了」同步結果列');
  ok(/svPasted\(cid, 'manual', m\); unsureClear\(cid, 'manual'\);/.test(html) && /svPasted\(cid, 'draft', d\); unsureClear\(cid, 'draft'\);/.test(html), '接線：兩個「沒送到，貼回框裡」記到結果列');
  ok(/sendLogDraft\(lg, r\); if \(r\.ok\) svApSent\(cid0, p\.id, lg,/.test(html) && /if \(r2\.ok\) \{ svApSent\(cid0, p\.id, '',/.test(html), '接線：草稿送出成功、用自己的字送出成功都收掉同張稿的舊列');
  ok((html.match(/'）送出沒有收到確定結果，回到這位時請先確認再決定'/g) || []).length === 1 && /mineUnsure = function[\s\S]{0,300}送出沒有收到確定結果，回到這位時請先確認再決定/.test(html) && (html.match(/送出時 LINE 沒有回應，回到這位時請先確認再決定/g) || []).length === 2 && (html.match(/正在自動確認，先不要重送/g) || []).length >= 4, 'toast：非預期錯誤改成正在自動確認，LINE 沒回應那兩則照舊');
  ok(!/apDone\(|unsureClear\(|KEEP_AT|DONE_NOTE|STASH/.test(grab('svApGone').replace(/\/\/.*$/gm, '')) && (grab('svApGone').match(/localStorage\.removeItem/g) || []).length === 1 && /if \(sd && sd\.ap === ap\) localStorage\.removeItem\('yz_draft:' \+ cid\)/.test(grab('svApGone')), 'svApGone 沒有以整位客戶為單位的副作用；草稿暫存只在是這張稿時才清');

  // 接線與文字（字串比對）
  ok(/lg = SENDLOG\.add\(cid0, edited \? taTxt : p\.text, \{ ap: p\.id \}\)/.test(html) && /lgM = SENDLOG\.add\(cid0, txt, \{ m: 1 \}\)/.test(html) && /lg2 = SENDLOG\.add\(cid0, '你改的文字'\);/.test(html), 'SENDLOG.add：草稿帶 ap、手動回覆帶 m；改字送出不帶（不做背景確認）');
  ok(/function mark\(id, extra\)/.test(html) && /mark: mark,/.test(html), 'SENDLOG.mark：只記次數，不改狀態');
  ok((html.match(/lg: lgM \}/g) || []).length === 3, '手動回覆的不明標記記下結果列那一筆');
  ok(/lg: String\(\(opt && opt\.lg\) \|\| ''\)/.test(grab('unsureMark')), 'unsureMark 存 lg');
  ok(!html.includes('回到這位時會自動確認') && (html.match(/送出沒有收到結果，正在自動確認，先不要重送/g) || []).length === 2, 'toast 改成不用回去也會確認的說法');
  ok(html.includes("svLive(x, now) ? '可能已經送到，正在自動確認；先不要重送' : '可能已經送到，先回到那位看對話紀錄再決定，不會自動重送'"), '結果列預定說明：還在自動確認才這樣寫，到上限或無法確認照舊');
  ok(/addEventListener\('visibilitychange', function \(\) \{ if \(document\.visibilityState === 'visible'\) svTick\(true\); \}\)/.test(html) && /addEventListener\('pageshow', function \(\) \{ svTick\(true\); \}\)/.test(html) && /addEventListener\('online', function \(\) \{ svTick\(true\); \}\)/.test(html) && /setInterval\(function \(\) \{ svTick\(false\); \}, 1000\)/.test(html), '觸發：每秒看退避、回前景、pageshow、online');
  const svSrc = ['svTick', 'svCheck', 'svApply', 'svApGone', 'svApSent', 'svPasted', 'svResolved'].map(grab).join('\n');
  ok(!/csInbox(Send|Reply|SelfReplied|DocSend)|run\(|openThread\(|refreshAll\(|cur =[^=]|'fail'/.test(svSrc), '背景確認不呼叫任何送出、不 openThread、不改 cur、不寫沒送出');
  ok(!/[—–]/.test(svSrc) && !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(svSrc), '新增文字沒有破折號與 emoji');

  console.log(fail ? '\n' + fail + ' / ' + n + ' 項失敗' : '\n全部通過（' + n + ' 項）');
  process.exit(fail ? 1 : 0);
})();
