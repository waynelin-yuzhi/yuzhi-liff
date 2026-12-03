// 收件匣手動標員工（2026-12-03）：從 inbox/index.html 抽出函式實跑；舊引擎或開關關著不顯示入口、標完畫面與清單同步
// 用法：node bin/inbox-empmark-test.js [inbox/index.html]
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
scripts.forEach((s, i) => { try { new vm.Script(s); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
// 抽函式：單行的整行拿；多行的拿到同縮排的「  }」為止
const grab = (name) => {
  const i = html.indexOf('\n  function ' + name + '(');
  if (i < 0) throw new Error('找不到 ' + name);
  const line = html.slice(i + 1, html.indexOf('\n', i + 1));
  if (/\}\s*$/.test(line) && !/\{\s*(\/\*.*\*\/)?\s*$/.test(line)) return line;
  const end = html.indexOf('\n  }\n', i);
  return html.slice(i + 1, end + 4);
};
const ctx = { LIST: [], cur: 'Uother' };
vm.createContext(ctx);
ctx.friendlyErr = (m) => String(m || '');
vm.runInContext(['esc', 'empOf', 'dispName', 'empPill', 'isEmpThread', 'empMarkHtml', 'empOptLabel', 'empOptsHtml', 'empMarkApply', 'empMarkFailText'].map(grab).join('\n'), ctx);

const emp = (o) => Object.assign({ id: 'E-1', nick: '', name: '', left: false, label: '' }, o);
ok(ctx.empMarkHtml({ contactId: 'U1', name: '黑' }) === '', '舊引擎（沒有 empMark 欄）：不顯示入口');
ok(ctx.empMarkHtml({ contactId: 'U1', name: '黑', empMark: { on: false } }) === '' && ctx.empMarkHtml({ contactId: 'U1', empMark: '亂' }) === '', 'empMark 不是 on:true：不顯示入口');
const plain = ctx.empMarkHtml({ contactId: 'U1', name: '黑', empMark: { on: true, manual: false } });
ok(plain.includes('標成員工') && !plain.includes('empUnmark') && plain.includes('不是員工'), '一般聯絡人：只有「標成員工」，沒有取消');
const man = ctx.empMarkHtml({ contactId: 'U1', name: '黑', isEmp: true, emp: emp({ nick: '阿甲頭', label: '阿甲頭（黑）' }), empMark: { on: true, manual: true } });
ok(man.includes('阿甲頭（黑）') && man.includes('empUnmark') && man.includes('你手動標的') && man.includes('改成別位員工'), '手動標的員工：顯示暱稱、可改標、可取消');
const sys = ctx.empMarkHtml({ contactId: 'U1', name: '黑', isEmp: true, emp: emp({ label: '林乙（黑）' }), empMark: { on: true, manual: false } });
ok(sys.includes('系統同步') && !sys.includes('empUnmark') && sys.includes('改成別位員工'), '系統同步的員工：沒有取消（取消只撤手動標記）');
ok(ctx.empMarkHtml({ contactId: 'U1', isEmp: true, emp: emp({ label: '小丙（黑）', left: true }), empMark: { on: true, manual: true } }).includes('離職'), '離職員工多一個離職標記');
ok(ctx.empMarkHtml({ contactId: 'U1', name: '<b>', isEmp: true, emp: emp({ label: '<i>x</i>' }), empMark: { on: true, manual: true } }).includes('&lt;i&gt;x&lt;/i&gt;'), '顯示名經過 esc');

const opts = ctx.empOptsHtml([{ id: 'E-A', nick: '阿甲頭', name: '陳甲', left: false }, { id: 'E-C', nick: '', name: '王丙', left: true }, { id: 'E-B', nick: '', name: '林乙', left: false }]);
ok(opts.indexOf('E-A') < opts.indexOf('E-B') && opts.indexOf('E-B') < opts.indexOf('已離職') && opts.indexOf('已離職') < opts.indexOf('E-C'), '名單：在職在前、已離職另外一組放最後');
ok(/value="E-C" data-left="1"/.test(opts) && !/value="E-A" data-left/.test(opts), '離職的選項有記號（選了會先確認）');
ok(ctx.empOptLabel({ id: 'E-A', nick: '阿甲頭', name: '陳甲' }) === '阿甲頭（陳甲）・E-A' && ctx.empOptLabel({ id: 'E-B', nick: '', name: '林乙' }) === '林乙・E-B', '選項文字：暱稱（姓名）・編號');
ok(ctx.empOptsHtml([{ id: '"x', nick: '<b>', name: '', left: false }]).includes('&lt;b&gt;') && !ctx.empOptsHtml([{ id: '"x', nick: 'a', name: '', left: false }]).includes('value=""x"'), '名單經過 esc');

// 寫入後同步：對話資料與清單同一筆都更新（不是目前開著的對話就不重畫畫面）
const t = { contactId: 'U1', name: '黑', empMark: { on: true, manual: false } };
ctx.LIST = [{ contactId: 'U1', name: '黑', isEmp: false, role: '' }, { contactId: 'U2', name: '白', isEmp: false }];
const e1 = emp({ id: 'E-A', nick: '阿甲頭', label: '阿甲頭（黑）' });
ctx.empMarkApply(t, 'U1', { ok: true, isEmp: true, manual: true, emp: e1 });
ok(t.isEmp && t.emp === e1 && t.empMark.manual && ctx.LIST[0].isEmp && ctx.LIST[0].emp === e1 && !ctx.LIST[1].isEmp, '標示後：這位的對話與清單都變員工，別人不動');
ok(ctx.dispName(ctx.LIST[0]) === '阿甲頭（黑）', '清單顯示名立刻變暱稱（LINE 名）');
ctx.LIST[0].role = '員工';
ctx.empMarkApply(t, 'U1', { ok: true, isEmp: false, manual: false });
ok(!t.isEmp && !('emp' in t) && !t.empMark.manual && !ctx.LIST[0].isEmp && !('emp' in ctx.LIST[0]) && ctx.LIST[0].role === '' && ctx.dispName(ctx.LIST[0]) === '黑', '取消後：回到 LINE 名、沒有員工標記');
// 審查補件：退回也失敗＝講狀態不確定；一般失敗照舊顯示原因
ok(ctx.empMarkFailText({ ok: false, error: 'empmark_failed', rollbackFailed: true }) === '狀態不確定，請重新整理確認', '退回失敗：顯示「狀態不確定，請重新整理確認」');
ok(ctx.empMarkFailText({ ok: false, error: 'employee_not_found', message: '找不到這位員工' }) === '失敗：找不到這位員工', '一般失敗：顯示引擎給的說明');
const bindSrc = html.slice(html.indexOf('\n  function bindEmpMark('), html.indexOf('\n  function dossierHtml('));
ok(/r\.error === 'employee_taken' && !force/.test(bindSrc) && /confirm\(/.test(bindSrc) && /force: true/.test(bindSrc), '員工已綁別人：先確認，確認後才帶 force 重送');
ok(/op: 'empMark'[^)]*\}, true\)/.test(bindSrc) && /op: 'empUnmark'[^)]*\}, true\)/.test(bindSrc), '標示與取消的錯誤由這一區自己講（狀態列不寫錯誤代碼）');
console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
process.exit(fail ? 1 : 0);
