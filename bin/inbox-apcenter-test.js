// 收件匣通往核可中心的路（2026-12-24）：非客服的卡、對話裡的系統卡、排在後面的稿都要有按鈕；連結過期要講原因
// 用法：node bin/inbox-apcenter-test.js [inbox/index.html]
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
scripts.forEach((s, i) => { try { new vm.Script(s); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
const line = (name) => { const i = html.indexOf('\n  function ' + name + '('); if (i < 0) throw new Error('找不到 ' + name); return html.slice(i + 1, html.indexOf('\n', i + 1)); };
const ctx = { location: { href: 'https://waynelin-yuzhi.github.io/yuzhi-liff/inbox/?cid=x' }, URL, encodeURIComponent };
vm.createContext(ctx);
vm.runInContext(line('apCenterUrl'), ctx);
ok(ctx.apCenterUrl('AP-2730') === '/yuzhi-liff/admin/approvals/?q=AP-2730', '件號帶進核可中心的搜尋');
ok(ctx.apCenterUrl('') === '/yuzhi-liff/admin/approvals/', '沒件號就開整個清單');
ok(ctx.apCenterUrl('"><x') === '/yuzhi-liff/admin/approvals/', '不是件號格式不帶');
ok(/另有 ' \+ OV\.other\.length \+ ' 張不是客服稿的卡等你核可（點件號到核可中心處理）/.test(html) && !/LINE 核可卡處理/.test(html), '非客服卡那一行改白話');
ok(/class="apc-link"[^']*href="' \+ esc\(apCenterUrl\(o\.id\)\)/.test(html), '非客服卡每張都能點到核可中心');
ok(/等你核可　<a class="apc-link"[^']*href="' \+ esc\(apCenterUrl\(c\.apId\)\)/.test(html), '對話裡的系統卡有「到核可中心處理」');
ok(/這則處理完會接著出現。<a class="apc-link"/.test(html), '排在後面的稿有「開核可中心看全部」');
ok(/INIT_CID = ''; CID_STALE = true;/.test(html) && /超過 20 分鐘了，為了不開錯人，請從下面點那位客戶/.test(html), '連結過期時講原因');
ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(html.match(/apc-link[\s\S]{0,300}/g).join('')), '新加的字沒有 emoji');
console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
process.exit(fail ? 1 : 0);
