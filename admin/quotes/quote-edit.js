// Q5a 後台改單（只在引擎回 quoteEdit 時才由 index.html 載入；旗標關＝這支檔不會被下載）
// 範圍：原單已有的品項改數量、單價、規格說明、刪整行。新增品項、費用、稅別、狀態一律不在這裡改。
// 金額算法照報價單製作原頁 renderTable 與 currentFirstPeriod；打開時先用同一套算法重算原單，對不上就不給改。
(function (root) {
  'use strict';
  var TAX = 0.05;
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function isDeposit(f) { return String((f && f.name) || '').indexOf('押金') >= 0 && num(f && f.price) > 0; }

  function rowTotal(doc, it) {
    var qty = num(it.qty), price = num(it.price);
    if (doc.mode === 'rental') {
      var days = parseInt(doc.rentalDays, 10) || 1;
      var legacy = doc.rentalModel === undefined || doc.rentalModel === 'legacy';
      if (legacy && it.extraDay === undefined) return Math.round(qty * price * days);
      return Math.round(qty * (price + num(it.extraDay) * Math.max(0, days - 3)));
    }
    return Math.round(qty * price);
  }

  function totals(doc) {
    var items = doc.items || [], fees = doc.fees || [];
    var itemsSum = items.reduce(function (a, it) { return a + num(it.total); }, 0);
    var feeSum = fees.reduce(function (a, f) { return a + num(f.price); }, 0);
    var base = itemsSum + feeSum;
    var taxOn = !!doc.isTaxEnabled;
    var deposit = (doc.mode === 'subscription' || doc.mode === 'rental') ? fees.reduce(function (a, f) { return a + (isDeposit(f) ? num(f.price) : 0); }, 0) : 0;
    var tax = taxOn ? Math.round((base - deposit) * TAX) : 0;
    var grand = base + tax, fpAmount = null;
    var fp = doc.firstPeriod;
    if (doc.mode === 'subscription' && doc.docKind !== 'statement' && fp && num(fp.days) >= 1 && num(fp.monthDays) >= 1) {
      var neg = fees.reduce(function (a, f) { return a + Math.min(0, num(f.price)); }, 0);
      fpAmount = Math.round((itemsSum + neg) * (taxOn ? 1.05 : 1) * num(fp.days) / num(fp.monthDays));
      var oneTime = fees.reduce(function (a, f) { return a + ((num(f.price) > 0 && String(f.name || '').indexOf('押金') < 0) ? num(f.price) : 0); }, 0);
      grand = fpAmount + (taxOn ? Math.round(oneTime * 1.05) : oneTime) + deposit;
    }
    return { itemsSum: itemsSum, feeSum: feeSum, deposit: deposit, tax: tax, taxOn: taxOn, grand: grand, fpAmount: fpAmount };
  }

  // 打開時的對帳：同一套算法重算原單，跟檔內 grandTotal 一致才給改
  function reproducible(doc) {
    if (!doc || !Array.isArray(doc.items) || !doc.items.length) return false;
    return totals(doc).grand === Math.round(num(doc.grandTotal));
  }

  // edits[i] = { qty, price, spec, removed }；回新的工作檔（原檔不動）
  function applyEdits(doc, edits) {
    var next = JSON.parse(JSON.stringify(doc));
    var items = [];
    (doc.items || []).forEach(function (it, i) {
      var e = edits[i] || {};
      if (e.removed) return;
      var x = JSON.parse(JSON.stringify(it));
      var q = e.qty === undefined ? it.qty : e.qty, p = e.price === undefined ? it.price : e.price;
      var moved = num(q) !== num(it.qty) || num(p) !== num(it.price);
      x.qty = q; x.price = p;
      if (e.spec !== undefined) x.spec = e.spec;
      if (moved) x.total = rowTotal(doc, x);
      items.push(x);
    });
    next.items = items;
    var t = totals(next);
    if (t.fpAmount != null) next.firstPeriod.amount = t.fpAmount;
    next.grandTotal = t.grand;
    return next;
  }

  // 照舊系統 _quoteDiff_ 同一套寫法；試跑回來的 diff 要跟這裡一字不差才給存
  function diff(prev, next) {
    var pm = {}, cm = {}, changes = [];
    var keyed = function (items, into) { var seen = {}; (items || []).forEach(function (x) { var k = String(x.name || '') + '|' + String(x.spec || ''); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) k += '#' + seen[k]; into[k] = x; }); };
    keyed(prev.items, pm); keyed(next.items, cm);
    Object.keys(cm).forEach(function (n) {
      var it = cm[n];
      if (pm[n]) {
        var a = Math.round(Number(pm[n].price) || 0), b = Math.round(Number(it.price) || 0);
        if (a !== b) changes.push(String(it.name || '').substring(0, 16) + ' 單價 ' + a + '→' + b);
        if (Number(pm[n].qty) !== Number(it.qty)) changes.push(String(it.name || '').substring(0, 16) + ' 數量 ' + pm[n].qty + '→' + it.qty);
      } else changes.push('新增 ' + String(it.name || '').substring(0, 16));
    });
    Object.keys(pm).forEach(function (n) { if (!cm[n]) changes.push('移除 ' + String(pm[n].name || '').substring(0, 16)); });
    return { totalFrom: Number(prev.grandTotal) || 0, totalTo: Number(next.grandTotal) || 0, changes: changes };
  }

  function validate(doc, edits) {
    var errs = [], kept = 0;
    (doc.items || []).forEach(function (it, i) {
      var e = edits[i] || {};
      if (e.removed) return;
      kept++;
      var label = '第 ' + (i + 1) + ' 項';
      if (e.qty !== undefined && !(Number.isInteger(e.qty) && e.qty >= 1)) errs.push(label + '數量要是 1 以上的整數');
      if (e.price !== undefined && !Number.isInteger(e.price)) errs.push(label + '單價要是整數');
      else if (e.price !== undefined && e.price === 0 && num(it.price) !== 0) errs.push(label + '單價不能改成 0，不要這一項請按刪除');
    });
    if (!kept) errs.push('至少要留一項，整張不要了請到報價單製作原頁作廢');
    if (!errs.length && !(totals(applyEdits(doc, edits)).grand > 0)) errs.push('改完總額要大於 0');
    return errs;
  }

  function sameDiff(local, server) {
    if (!server || !Array.isArray(server.changes)) return false;
    if (Number(server.totalFrom) !== local.totalFrom || Number(server.totalTo) !== local.totalTo) return false;
    return JSON.stringify(server.changes) === JSON.stringify(local.changes);
  }

  var FAIL_TEXT = {
    already_signed: '這張單客戶已經簽回，不能再改。',
    not_found: '找不到這張單，可能剛被改號或作廢。',
    no_json: '這張是舊單，沒有可以編輯的工作檔，請到報價單製作原頁處理。',
    bad_total: '改完的總額不是正數，沒有存。',
    bad_json: '送出的內容格式不對或品項是空的，沒有存。',
    missing_quoteNo: '缺報價單號，沒有存。',
    statement_locked: '請款單不能在這裡改，請到報價單製作原頁。',
    quote_not_editable: '這張單現在不在可改範圍（已簽回、已轉應收、請款單或狀態不對），沒有存。',
    item_added: '這裡只能改原單已有的品項，沒有存。新增品項請到報價單製作原頁。',
    fn_not_allowed: '改單功能目前沒有開放，沒有存。',
    forbidden: '登入身分沒有改單權限，沒有存。',
    db_error: '系統暫時讀寫失敗，這次沒有存，可以稍後再試。',
    bad_request: '送出的編號格式不對，沒有存，請關掉重開再試。',
    engine_not_configured: '系統設定不完整，沒有存，請找總管。'
  };
  var UNKNOWN = { ambiguous: 1, backend_error: 1, internal_error: 1 };

  // 回 { kind: 'ok'|'fail'|'unknown'|'reused', text, out }
  function classify(status, out, netErr) {
    if (netErr) return { kind: 'unknown', text: '連線中斷或等太久沒有回應。' };
    if (!out || typeof out !== 'object') return { kind: 'unknown', text: '系統回應看不懂。' };
    if (out.ok === true) return { kind: 'ok', out: out };
    var e = String(out.error || '');
    if (UNKNOWN[e] || status >= 500) return { kind: 'unknown', text: '系統沒有確定回覆是否存好。', out: out };
    if (e === 'request_reused') return { kind: 'reused', text: '這次送出的編號已經用在別的內容上，系統沒有存。', out: out };
    if (e.indexOf('helper_') === 0) return { kind: 'fail', text: '這張單目前不能改（' + e + '），沒有存。', out: out };
    return { kind: 'fail', text: FAIL_TEXT[e] || ('沒有存（' + (e || '未知原因') + '）。'), out: out };
  }

  function listable(it, qe) {
    if (!it || !qe) return false;
    var st = String(it.status || '') || '報價中';
    if ((qe.statuses || []).indexOf(st) < 0) return false;
    if (it.signedAt || it.arId || !it.jsonId || !it.quoteNo) return false;
    if (String(it.type || '').indexOf(qe.statementWord || '請款單') >= 0) return false;
    return true;
  }

  function newRequestId() {
    var r = '';
    try { var a = new Uint8Array(6); (root.crypto || {}).getRandomValues(a); for (var i = 0; i < a.length; i++) r += ('0' + a[i].toString(16)).slice(-2); } catch (e) { r = Math.random().toString(16).slice(2, 14); }
    return 'qe:' + Date.now().toString(36) + ':' + r;
  }

  var core = { rowTotal: rowTotal, totals: totals, reproducible: reproducible, applyEdits: applyEdits, diff: diff, validate: validate, sameDiff: sameDiff, classify: classify, listable: listable, newRequestId: newRequestId };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // 畫面
  var doc = root.document;
  var REASON = { status_locked: '這張單的狀態不是報價中或待簽回。', already_signed: '客戶已經簽回。', has_ar: '已經轉成應收。', statement: '這是請款單，請到原頁改。', no_json: '這是舊單，沒有工作檔。', doc_not_mirrored: '工作檔還沒同步到新系統，請過幾分鐘再試或到原頁改。', not_found: '找不到這張單。' };
  function h(tag, attrs, kids) {
    var el = doc.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] == null) return; if (k === 'text') el.textContent = attrs[k]; else if (k === 'cls') el.className = attrs[k]; else if (k.indexOf('on') === 0) el[k] = attrs[k]; else el.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return el;
  }
  function money(n) { return 'NT$ ' + Math.round(num(n)).toLocaleString('zh-TW'); }
  var CSS = [
    '.qe-mask{position:fixed;inset:0;background:rgba(27,26,23,.45);z-index:50;display:flex;justify-content:center;align-items:flex-start;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    '.qe{background:#F2EDE3;color:#1B1A17;width:100%;max-width:680px;min-height:100%;font-family:"DM Sans",-apple-system,"PingFang TC","Noto Sans TC",system-ui,sans-serif;font-size:14px;line-height:1.5}',
    '@media(min-width:720px){.qe{min-height:0;margin:32px 0;border:1px solid #1B1A17;border-radius:2px}}',
    '.qe-hd{background:#5F6E58;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:2}',
    '.qe-hd .ttl{flex:1;font-family:"Shippori Mincho",serif;font-size:18px;font-weight:500}',
    '.qe-hd button{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.6);border-radius:2px;padding:6px 10px;font-family:"JetBrains Mono",monospace;font-size:11px;letter-spacing:.16em;cursor:pointer}',
    '.qe-bd{padding:14px 16px 28px}',
    '.qe-lbl{font-family:"JetBrains Mono",monospace;font-size:10px;letter-spacing:.22em;color:rgba(27,26,23,.6);text-transform:uppercase}',
    '.qe-sub{font-size:13px;color:rgba(27,26,23,.6);margin:2px 0 12px}',
    '.qe-code{display:inline-block;background:#E9EDE3;color:#5F6E58;font-family:"JetBrains Mono",monospace;font-size:11px;letter-spacing:.12em;padding:3px 8px;border-radius:2px}',
    '.qe-it{background:#fff;border:1px solid rgba(27,26,23,.18);border-radius:2px;padding:12px;margin-bottom:10px}',
    '.qe-it.rm{opacity:.55}.qe-it.rm .qe-name{text-decoration:line-through}',
    '.qe-name{font-family:"Shippori Mincho",serif;font-size:16px;font-weight:500;display:flex;gap:8px;align-items:flex-start}',
    '.qe-name span{flex:1;min-width:0;word-break:break-word}',
    '.qe-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}',
    '.qe-f label{display:block;margin-bottom:3px}',
    '.qe input,.qe textarea{width:100%;padding:9px 10px;border:1px solid rgba(27,26,23,.18);border-radius:2px;font-size:16px;font-family:"Shippori Mincho",serif;background:#fff;color:#1B1A17;font-feature-settings:"tnum"}',
    '.qe textarea{min-height:44px;resize:vertical;font-size:15px}',
    '.qe input.bad{border-color:#B85A3D}',
    '.qe-row{display:flex;justify-content:space-between;align-items:baseline;padding:6px 0;border-top:1px dotted rgba(27,26,23,.4)}',
    '.qe-row:first-child{border-top:none}',
    '.qe-num{font-family:"Shippori Mincho",serif;font-feature-settings:"tnum";text-align:right}',
    '.qe-was{color:rgba(27,26,23,.4);text-decoration:line-through;margin-right:6px;font-size:12px}',
    '.qe-sum{background:#fff;border:1px solid #1B1A17;border-radius:2px;padding:12px;margin:14px 0}',
    '.qe-sum .big{font-size:22px}',
    '.qe-btn{display:block;width:100%;padding:13px 14px;border:none;border-radius:2px;background:#5F6E58;color:#fff;font-family:"JetBrains Mono",monospace;font-size:13px;letter-spacing:.16em;cursor:pointer;margin-top:10px}',
    '.qe-btn.ghost{background:#fff;color:#1B1A17;border:1px solid rgba(27,26,23,.18)}',
    '.qe-btn.amber{background:#B8893E}',
    '.qe-btn[disabled]{opacity:.45;cursor:default}',
    '.qe-mini{background:#fff;color:#B85A3D;border:1px solid #B85A3D;border-radius:2px;padding:4px 8px;font-family:"JetBrains Mono",monospace;font-size:11px;letter-spacing:.12em;cursor:pointer;white-space:nowrap}',
    '.qe-mini.undo{color:#5F6E58;border-color:#5F6E58}',
    '.qe-msg{border:1px solid rgba(27,26,23,.18);border-radius:2px;padding:12px;margin:12px 0;background:#fff}',
    '.qe-msg.ok{border-color:#5F6E58;background:#E9EDE3}',
    '.qe-msg.bad{border-color:#B85A3D;background:#F5DDD2}',
    '.qe-msg.warn{border-color:#B8893E;background:#F5EBD7}',
    '.qe-msg b{display:block;font-family:"Shippori Mincho",serif;font-size:16px;font-weight:500;margin-bottom:4px}',
    '.qe-msg ul{margin:6px 0 0 18px}',
    '.qe-link{word-break:break-all;font-family:"JetBrains Mono",monospace;font-size:12px;background:#fff;border:1px dashed rgba(27,26,23,.4);padding:8px;margin:8px 0;border-radius:2px}',
    '.qe-acts{display:flex;gap:8px}.qe-acts .qe-btn{flex:1}'
  ].join('\n');
  var styled = false;
  function ensureStyle() {
    if (styled) return; styled = true;
    var st = h('style', { text: CSS }); doc.head.appendChild(st);
    var lk = h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500&family=JetBrains+Mono:wght@400;500&family=DM+Sans:wght@400;500&display=swap' }); doc.head.appendChild(lk);
  }

  // ctx: { post(action, payload, timeoutMs) -> Promise<{status, out}>（網路錯誤 reject）, toast(msg), onSaved() }
  function open(it, ctx) {
    ensureStyle();
    var S = { it: it, doc: null, edits: {}, dry: null, busy: false, rid: '', locked: false };
    var body = h('div', { cls: 'qe-bd' });
    var close = function () { if (S.busy) return; mask.remove(); doc.body.style.overflow = ''; };
    var mask = h('div', { cls: 'qe-mask' }, [h('div', { cls: 'qe', role: 'dialog', 'aria-label': '改單' }, [
      h('div', { cls: 'qe-hd' }, [h('span', { cls: 'ttl', text: '改單' }), h('button', { text: '關閉', onclick: close })]), body])]);
    doc.body.appendChild(mask); doc.body.style.overflow = 'hidden';

    function head() {
      return [h('div', {}, [h('span', { cls: 'qe-code', text: it.quoteNo || '' })]),
        h('div', { cls: 'qe-sub', text: [it.customer || it.clientShort || '', it.subtitle || '', it.status || ''].filter(Boolean).join('・') })];
    }
    function msg(kind, title, lines) {
      return h('div', { cls: 'qe-msg ' + kind }, [h('b', { text: title })].concat((lines || []).map(function (l) { return h('div', { text: l }); })));
    }
    function paint(nodes) { body.innerHTML = ''; head().concat(nodes).forEach(function (n) { if (n) body.appendChild(n); }); }

    paint([h('div', { cls: 'qe-sub', text: '讀取這張單的內容中' })]);
    ctx.post('adminQuotes', { op: 'doc', quoteNo: it.quoteNo }, 20000).then(function (r) {
      var o = r.out || {};
      if (!o.ok) { paint([msg('bad', '讀不到這張單', [FAIL_TEXT[o.error] || ('原因：' + (o.error || '未知'))])]); return; }
      if (!o.editable) { paint([msg('warn', '這張單不能在這裡改', [REASON[o.reason] || o.reason || ''])]); return; }
      if (!reproducible(o.doc)) { paint([msg('warn', '這張單的金額這個畫面算不出來', ['檔內總額跟重算的不一樣（可能有特殊算法），為了不改錯金額，請到報價單製作原頁改。'])]); return; }
      S.doc = o.doc; S.shareUrl = o.shareUrl || it.shareUrl || ''; draw();
    }, function () { paint([msg('bad', '讀取失敗', ['連線中斷，請關掉再開一次。'])]); });

    function edited() { return applyEdits(S.doc, S.edits); }
    function invalidate() { S.dry = null; }
    function lockInputs() {
      var off = S.busy || S.locked;
      Array.prototype.forEach.call(body.querySelectorAll('.qe-it input, .qe-it textarea, .qe-it button'), function (el) { el.disabled = off; });
    }

    function itemCard(x, i) {
      var e = S.edits[i] || (S.edits[i] = {});
      var rm = !!e.removed;
      var qty = h('input', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(e.qty !== undefined ? e.qty : x.qty) });
      var price = h('input', { type: 'number', inputmode: 'numeric', step: '1', value: String(e.price !== undefined ? e.price : x.price) });
      var spec = h('textarea', { rows: '2' }); spec.value = e.spec !== undefined ? e.spec : String(x.spec || '');
      var totalEl = h('div', { cls: 'qe-num' });
      function sync() {
        var it2 = JSON.parse(JSON.stringify(x)); it2.qty = e.qty !== undefined ? e.qty : x.qty; it2.price = e.price !== undefined ? e.price : x.price;
        var moved = num(it2.qty) !== num(x.qty) || num(it2.price) !== num(x.price);
        var t = moved ? rowTotal(S.doc, it2) : num(x.total);
        totalEl.innerHTML = ''; if (moved) totalEl.appendChild(h('span', { cls: 'qe-was', text: money(x.total) })); totalEl.appendChild(doc.createTextNode(money(t)));
      }
      function readInt(el, key) {
        var v = String(el.value).trim();
        if (v === '' || !/^-?[0-9]+$/.test(v)) { e[key] = NaN; el.classList.add('bad'); }
        else { var n = parseInt(v, 10); el.classList.remove('bad'); if (n === num(key === 'qty' ? x.qty : x.price)) delete e[key]; else e[key] = n; }
        invalidate(); sync(); drawSummary();
      }
      qty.oninput = function () { readInt(qty, 'qty'); };
      price.oninput = function () { readInt(price, 'price'); };
      spec.oninput = function () { if (spec.value === String(x.spec || '')) delete e.spec; else e.spec = spec.value; invalidate(); drawSummary(); };
      var btn = h('button', { cls: 'qe-mini' + (rm ? ' undo' : ''), text: rm ? '復原' : '刪除', onclick: function () { e.removed = !rm; invalidate(); draw(); } });
      sync();
      var card = h('div', { cls: 'qe-it' + (rm ? ' rm' : '') }, [h('div', { cls: 'qe-name' }, [h('span', { text: (i + 1) + '. ' + String(x.name || '') }), btn])]);
      if (!rm) {
        card.appendChild(h('div', { cls: 'qe-grid' }, [
          h('div', { cls: 'qe-f' }, [h('label', { cls: 'qe-lbl', text: '數量' + (x.unit ? '（' + x.unit + '）' : '') }), qty]),
          h('div', { cls: 'qe-f' }, [h('label', { cls: 'qe-lbl', text: '單價（未稅）' }), price])]));
        card.appendChild(h('div', { cls: 'qe-f', style: 'margin-top:8px' }, [h('label', { cls: 'qe-lbl', text: '規格說明（客戶看得到）' }), spec]));
        card.appendChild(h('div', { cls: 'qe-row', style: 'margin-top:6px' }, [h('span', { cls: 'qe-lbl', text: '小計' }), totalEl]));
      }
      return card;
    }

    var sumBox, actBox;
    function drawSummary() {
      if (!sumBox) return;
      sumBox.innerHTML = '';
      var before = totals(S.doc), errs = validate(S.doc, S.edits);
      var after = errs.length ? null : totals(edited());
      var line = function (k, a, b) {
        var v = h('span', { cls: 'qe-num' });
        if (b != null && b !== a) v.appendChild(h('span', { cls: 'qe-was', text: money(a) }));
        v.appendChild(doc.createTextNode(money(b == null ? a : b)));
        return h('div', { cls: 'qe-row' }, [h('span', { text: k }), v]);
      };
      sumBox.appendChild(line('品項小計', before.itemsSum, after && after.itemsSum));
      if (before.feeSum) sumBox.appendChild(line('其他費用（不在這裡改）', before.feeSum));
      if (before.taxOn) sumBox.appendChild(line('營業稅 5%', before.tax, after && after.tax));
      if (before.fpAmount != null) sumBox.appendChild(line('首期畸零費（含稅口徑）', before.fpAmount, after && after.fpAmount));
      var g = line(before.taxOn ? '總額（含稅）' : '總額（這張單未含稅）', before.grand, after && after.grand); g.lastChild.classList.add('big');
      sumBox.appendChild(g);
      if (errs.length) sumBox.appendChild(h('div', { cls: 'qe-msg bad' }, [h('b', { text: '還不能試跑' })].concat(errs.map(function (x) { return h('div', { text: x }); }))));
      drawActions(errs.length > 0);
    }

    function drawActions(blocked) {
      if (!actBox) return;
      actBox.innerHTML = '';
      if (S.locked) return;
      var nothing = !Object.keys(S.edits).some(function (k) { return Object.keys(S.edits[k]).some(function (f) { return S.edits[k][f] !== undefined && S.edits[k][f] !== false; }); });
      if (!S.dry) {
        actBox.appendChild(h('button', { cls: 'qe-btn', text: S.busy ? '試跑中' : '先試跑（不會存）', disabled: (blocked || nothing || S.busy) ? 'disabled' : null, onclick: dryRun }));
        if (nothing) actBox.appendChild(h('div', { cls: 'qe-sub', style: 'margin-top:8px', text: '還沒有改動。' }));
        return;
      }
      var d = S.dry;
      var box = h('div', { cls: 'qe-msg ' + (d.match ? 'ok' : 'bad') });
      if (d.match) {
        box.appendChild(h('b', { text: '試跑結果：這樣存會改這些' }));
        var ul = h('ul'); (d.server.changes.length ? d.server.changes : ['只改規格說明，金額不變']).forEach(function (c) { ul.appendChild(h('li', { text: c })); }); box.appendChild(ul);
        box.appendChild(h('div', { style: 'margin-top:6px', text: '總額 ' + money(d.server.totalFrom) + ' 改成 ' + money(d.server.totalTo) + '。客戶手上的連結不變，內容會自動更新，不會另外通知客戶。' }));
      } else {
        box.appendChild(h('b', { text: '雲端上的單跟這裡讀到的不一樣，沒有存' }));
        box.appendChild(h('div', { text: '可能剛被別人改過，或新系統還沒同步到最新版。請關掉重開再改一次。' }));
      }
      actBox.appendChild(box);
      if (d.match) actBox.appendChild(h('div', { cls: 'qe-acts' }, [
        h('button', { cls: 'qe-btn ghost', text: '回去再改', disabled: S.busy ? 'disabled' : null, onclick: function () { S.dry = null; drawSummary(); } }),
        h('button', { cls: 'qe-btn', text: S.busy ? '存檔中' : '確認存檔', disabled: S.busy ? 'disabled' : null, onclick: save })]));
      if (S.busy) actBox.appendChild(h('div', { cls: 'qe-sub', style: 'margin-top:8px', text: '存檔與重產 PDF 最久約兩分半，請不要關掉這頁。' }));
    }

    function draw() {
      var list = (S.doc.items || []).map(itemCard);
      sumBox = h('div', { cls: 'qe-sum' }); actBox = h('div');
      paint([h('div', { cls: 'qe-sub', text: '只能改原單已有的品項：數量、單價、規格說明，或刪掉整行。新增品項、費用、稅別請到報價單製作原頁。' })]
        .concat(list).concat([sumBox, actBox]));
      drawSummary(); lockInputs();
    }

    function dryRun() {
      var next = edited(), local = diff(S.doc, next), sent = JSON.stringify(next);
      S.busy = true; drawSummary(); lockInputs();
      ctx.post('adminCall', { fn: 'quoteUpdateJson', params: { quoteNo: it.quoteNo, json: sent, dryRun: true } }, 60000).then(function (r) {
        S.busy = false; lockInputs();
        if (JSON.stringify(edited()) !== sent) { S.dry = null; drawSummary(); actBox.insertBefore(msg('warn', '內容已變更，請重新試跑', ['試跑送出後畫面上的內容又改過，這次試跑結果不算數，沒有存。']), actBox.firstChild); return; }
        var c = classify(r.status, r.out, null);
        if (c.kind !== 'ok') { S.dry = null; drawSummary(); actBox.insertBefore(msg('bad', '試跑沒有成功，沒有存', [c.text]), actBox.firstChild); return; }
        S.dry = { next: next, server: r.out.diff || { changes: [] }, match: sameDiff(local, r.out.diff) && Number(r.out.total) === local.totalTo };
        S.rid = newRequestId();
        drawSummary();
      }, function (e) { S.busy = false; lockInputs(); drawSummary(); actBox.insertBefore(msg('bad', '試跑沒有成功，沒有存', [e && e.notSent ? '登入已過期，這次沒有送出。請重新登入後再試跑。' : '連線中斷，可以再按一次試跑。']), actBox.firstChild); });
    }

    function save() {
      if (!S.dry || !S.dry.match || S.busy) return;
      S.busy = true; drawSummary(); lockInputs();
      var payload = { fn: 'quoteUpdateJson', params: { quoteNo: it.quoteNo, json: JSON.stringify(S.dry.next), requestId: S.rid } };
      var done = function (c) {
        S.busy = false;
        if (c.kind === 'fail') { S.dry = null; lockInputs(); drawSummary(); actBox.insertBefore(msg('bad', '沒有存', [c.text]), actBox.firstChild); return; }
        S.locked = true; lockInputs(); drawSummary();
        var nodes;
        if (c.kind === 'ok') {
          var o = c.out, want = Number(S.dry.next.grandTotal), same = o.total != null && o.total !== '' && Number(o.total) === want;
          var lines = same ? ['總額現在是 ' + money(o.total) + '。'] : ['試跑 ' + money(want) + '、實存 ' + (o.total != null && o.total !== '' ? money(o.total) : '系統沒有回總額') + '，請到報價紀錄確認。'];
          if (o.replay) lines.push('系統認得這是同一次送出，先前已經存好，這次沒有重複寫入。');
          if (o.pdfRegen === false) lines.push('客戶頁的內容已更新，但下載用的 PDF 沒有重產成功，請到報價單製作原頁按重產 PDF。');
          if (o.recordFailed) lines.push('已存好，但系統留存這次紀錄時出錯，不影響這張單。');
          nodes = [same ? msg('ok', '已存好', lines) : msg('warn', '已存，但總額跟試跑不同', lines)];
          if (S.shareUrl) nodes.push(shareBox());
          ctx.onSaved && ctx.onSaved();
        } else if (c.kind === 'reused') {
          nodes = [msg('bad', '沒有存', [c.text, '請關掉重開這張單再改一次。'])];
        } else {
          nodes = [msg('warn', '結果不明，先別重按', [c.text, '請到報價紀錄確認這張單的總額與內容有沒有變，再決定要不要重改。'])];
        }
        nodes.forEach(function (n) { actBox.appendChild(n); });
      };
      ctx.post('adminCall', payload, 150000).then(function (r) { done(classify(r.status, r.out, null)); }, function (e) { done(e && e.notSent ? { kind: 'fail', text: '登入已過期，這次沒有送出，沒有存。請重新登入後再改。' } : classify(0, null, true)); });
    }

    function shareBox() {
      var u = S.shareUrl;
      return h('div', { cls: 'qe-msg' }, [h('span', { cls: 'qe-lbl', text: '分享連結（跟原本同一條）' }), h('div', { cls: 'qe-link', text: u }),
        h('div', { cls: 'qe-acts' }, [
          h('button', { cls: 'qe-btn ghost', text: '開啟客戶版', onclick: function () { root.open(u, '_blank'); } }),
          h('button', { cls: 'qe-btn', text: '複製連結', onclick: function () { if (!root.navigator.clipboard) { root.prompt('手動複製：', u); return; } root.navigator.clipboard.writeText(u).then(function () { ctx.toast && ctx.toast('連結已複製'); }, function () { root.prompt('手動複製：', u); }); } })])]);
    }
  }

  core.open = open;
  root.QuoteEdit = core;
})(typeof window !== 'undefined' ? window : globalThis);
