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
vm.runInContext(['empOf', 'dispName', 'empPill', 'cname', 'findMerge'].map(grab).join('\n'), ctx);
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
console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
process.exit(fail ? 1 : 0);
