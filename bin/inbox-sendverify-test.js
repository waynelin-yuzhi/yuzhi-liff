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
  ctx.apDone = (ids, cid, note) => { ctx.apDoneCalls.push({ ids, cid, note }); ctx.unsureClear(cid, 'draft'); };
  ctx.unsureResolve = (cid, t, x) => ctx.resolveCalls.push({ cid, t, x });
  ctx.unsureRecheck = (cid) => { ctx.recheckCalls.push(cid); return true; };
  ctx.REPLY = null;   // 假 api 的回應：函式（回 Promise）
  ctx.api = (payload, quiet) => { ctx.calls.push({ payload, quiet }); return ctx.REPLY(payload); };
  ctx.SENDLOG = {
    list: () => JSON.parse(JSON.stringify(ctx.LOG)),
    set: (id, state, note) => ctx.LOG.forEach((x) => { if (x.id === id) { x.state = state; x.note = note; x.doneAt = ctx.NOW; } }),
    mark: (id, extra) => ctx.LOG.forEach((x) => { if (x.id === id) Object.assign(x, extra); }),
    drop: (id) => { ctx.LOG = ctx.LOG.filter((x) => x.id !== id); },
  };
  vm.createContext(ctx);
  vm.runInContext([svLine].concat(['normTxt', 'tpeSecond', 'tpeMinute', 'sameMsgHit', 'unsureGet', 'unsureClear', 'svKind', 'svManualOf', 'svLive', 'svDue', 'svWhen', 'svTick', 'svCheck', 'svApply', 'svResolved'].map(grab)).join('\n'), ctx);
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
  ok(r.ctx.LOG[0].state === 'done' && r.ctx.apDoneCalls.length === 1 && r.ctx.toasts[0] === '（客Ua）已確認：已排程 12-24 08:30 送出', '重載前送出、只有 ap：已排程也能確認（隔天寫月日）');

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

  // 接線與文字（字串比對）
  ok(/lg = SENDLOG\.add\(cid0, edited \? taTxt : p\.text, \{ ap: p\.id \}\)/.test(html) && /lgM = SENDLOG\.add\(cid0, txt, \{ m: 1 \}\)/.test(html) && /lg2 = SENDLOG\.add\(cid0, '你改的文字'\);/.test(html), 'SENDLOG.add：草稿帶 ap、手動回覆帶 m；改字送出不帶（不做背景確認）');
  ok(/function mark\(id, extra\)/.test(html) && /mark: mark,/.test(html), 'SENDLOG.mark：只記次數，不改狀態');
  ok((html.match(/lg: lgM \}/g) || []).length === 3, '手動回覆的不明標記記下結果列那一筆');
  ok(/lg: String\(\(opt && opt\.lg\) \|\| ''\)/.test(grab('unsureMark')), 'unsureMark 存 lg');
  ok(!html.includes('回到這位時會自動確認') && (html.match(/送出沒有收到結果，正在自動確認，先不要重送/g) || []).length === 2, 'toast 改成不用回去也會確認的說法');
  ok(html.includes("svLive(x, now) ? '可能已經送到，正在自動確認；先不要重送' : '可能已經送到，先回到那位看對話紀錄再決定，不會自動重送'"), '結果列預定說明：還在自動確認才這樣寫，到上限或無法確認照舊');
  ok(/addEventListener\('visibilitychange', function \(\) \{ if \(document\.visibilityState === 'visible'\) svTick\(true\); \}\)/.test(html) && /addEventListener\('pageshow', function \(\) \{ svTick\(true\); \}\)/.test(html) && /addEventListener\('online', function \(\) \{ svTick\(true\); \}\)/.test(html) && /setInterval\(function \(\) \{ svTick\(false\); \}, 1000\)/.test(html), '觸發：每秒看退避、回前景、pageshow、online');
  const svSrc = ['svTick', 'svCheck', 'svApply', 'svResolved'].map(grab).join('\n');
  ok(!/csInbox(Send|Reply|SelfReplied|DocSend)|run\(|openThread\(|refreshAll\(|cur =[^=]|'fail'/.test(svSrc), '背景確認不呼叫任何送出、不 openThread、不改 cur、不寫沒送出');
  ok(!/[—–]/.test(svSrc) && !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(svSrc), '新增文字沒有破折號與 emoji');

  console.log(fail ? '\n' + fail + ' / ' + n + ' 項失敗' : '\n全部通過（' + n + ' 項）');
  process.exit(fail ? 1 : 0);
})();
