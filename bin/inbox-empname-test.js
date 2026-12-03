// 收件匣認員工（2026-12-03）：從 inbox/index.html 抽出顯示函式實跑；新舊引擎回應都要能顯示
// 用法：node bin/inbox-empname-test.js [inbox/index.html]
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
// 整頁每段 inline script 都要能被解析（缺括號會整頁死）
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
scripts.forEach((s, i) => { try { new vm.Script(s); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
const grab = (name) => { const m = html.match(new RegExp('\\n  function ' + name + '\\([^\\n]*')); if (!m) throw new Error('找不到 ' + name); return m[0]; };
const ctx = { LIST: [] };
vm.createContext(ctx);
vm.runInContext(['esc', 'empOf', 'dispName', 'empPill', 'cname', 'findMerge', 'findKind', 'findResHtml'].map(grab).join('\n'), ctx);
const emp = (o) => Object.assign({ id: 'E-1', nick: '', name: '', left: false, label: '' }, o);
const nickC = { contactId: 'U1', name: '黑', emp: emp({ nick: '阿甲頭', name: '陳甲', label: '阿甲頭（黑）' }) };
const nameC = { contactId: 'U2', name: '🌿', emp: emp({ name: '林乙', label: '林乙（🌿）' }) };
const plainC = { contactId: 'U3', name: '王小姐' };
const leftC = { contactId: 'U4', name: '🐟', emp: emp({ nick: '小丙', label: '小丙（🐟）', left: true }) };
ok(ctx.dispName(nickC) === '阿甲頭（黑）', '有暱稱：暱稱（LINE 名）');
ok(ctx.dispName(nameC) === '林乙（🌿）', '沒暱稱：姓名（LINE 名）');
ok(ctx.dispName(plainC) === '王小姐' && ctx.empPill(plainC) === '', '沒綁員工：照舊 LINE 名、沒有員工標記');
ok(ctx.empPill(leftC).includes('離職') && ctx.empPill(nickC) === '<span class="pill">員工</span>', '離職員工多一個離職標記');
ok(ctx.dispName({ name: '黑', emp: null }) === '黑' && ctx.dispName({ name: '黑', emp: { label: '' } }) === '黑' && ctx.dispName({ name: '黑', emp: '亂' }) === '黑', '舊引擎沒有 emp 欄或欄位不對：照舊 LINE 名');
ctx.LIST = [nickC, plainC];
ok(ctx.cname('U1') === '阿甲頭（黑）' && ctx.cname('U3') === '王小姐' && ctx.cname('U9abcdefgh') === 'U9abcdef', 'cname 用顯示名');
const fm = ctx.findMerge([{ contactId: 'U1', name: '黑', clientId: '', emp: nickC.emp }, { contactId: 'U1', name: '黑', clientId: 'C1' }, { contactId: 'U3', name: '王小姐', clientId: 'C2' }]);
ok(fm.length === 2 && fm[0].emp && fm[0].emp.label === '阿甲頭（黑）' && fm[0].clients.join() === 'C1' && !fm[1].emp, '搜尋結果合併保留員工資料');
// 搜尋部分失敗（審查補件）：有結果又帶 partial 或 note＝結果下方多一行小字；舊引擎沒有這兩欄＝畫面不變
const cand = [{ contactId: 'U1', name: '黑', type: 'user', clientId: '', emp: nickC.emp }];
const hOld = ctx.findResHtml({ ok: true, candidates: cand });
ok(!/class="small muted"/.test(hOld) && hOld.includes('阿甲頭（黑）（個人・員工）'), '兩邊都正常（沒有 partial、note）：只有結果按鈕');
const hPart = ctx.findResHtml({ ok: true, partial: true, note: '客戶名單這次沒查到，只列出員工，請稍後再搜一次', candidates: cand });
ok(hPart.indexOf('data-find') < hPart.indexOf('客戶名單這次沒查到') && /<div class="small muted">客戶名單這次沒查到/.test(hPart), '部分結果：結果下方多一行提示');
ok(ctx.findResHtml({ ok: true, partial: true, candidates: cand }).includes('結果可能不完整'), '只有 partial 沒有 note：給預設提示');
const hEmpOnly = ctx.findResHtml({ ok: true, candidates: cand });   // 引擎 1.119.0：員工命中加後台零筆＝回應不帶 partial、note
ok(!/small muted/.test(hEmpOnly) && !hEmpOnly.includes('查無') && hEmpOnly.includes('阿甲頭（黑）'), '員工命中加後台零筆：只有員工結果，沒有查無或提示');
ok(ctx.findResHtml({ ok: true, note: '多筆命中：請自己選', candidates: cand.concat([{ contactId: 'U3', name: '王小姐', type: 'user', clientId: 'C2' }]) }).includes('<div class="small muted">多筆命中：請自己選</div>'), '後台有回候選又自帶提示：照留');
ok(ctx.findResHtml({ ok: true, note: '<b>x</b>', candidates: cand }).includes('&lt;b&gt;x&lt;/b&gt;'), '提示字串經過 esc');
ok(ctx.findResHtml({ ok: true, candidates: [], note: '登錄檔查無' }) === '<div class="small muted">登錄檔查無</div>' && ctx.findResHtml({ ok: true, candidates: [] }) === '<div class="small muted">查無</div>', '沒結果：照舊顯示查無或提示');
console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
process.exit(fail ? 1 : 0);
