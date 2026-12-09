/* 老闆專用頁共用：在 LINE 裡開、用 LINE 身分認人
 * 只打新平台（不退回舊系統）；不是老闆顯示「這頁只給 Wayne 看」；資料只放在畫面上，不存手機；
 * 離開頁面、切到背景或 5 分鐘沒操作就清掉畫面資料。要先載入 staff.js。 */
(function () {
  var T = window.STAFF; if (!T) return;
  var CFG = T.CFG || {};
  var PAGES = [['billing', '收款', 'owner-billing.html'], ['approvals', '核可', 'owner-approvals.html'], ['schedule', '排班', 'admin-schedule.html'], ['tools', '工具', 'owner-tools.html']];
  var IDLE_MS = 5 * 60 * 1000;
  var ERR = {
    forbidden: '這頁只給 Wayne 看。',
    not_ready: '老闆頁還在設定中，請稍後再試。',
    too_many_requests: '按得太快了，請等一分鐘再試。',
    gate_unavailable: '系統暫時認不出身分，請稍後再試。',
    verify_unavailable: '系統暫時認不出身分，請稍後再試。',
    dev_write_forbidden: '測試身分只能看，不能做決定。',
    dev_sensitive_forbidden: '測試身分不能開核可頁。',
    link_call_failed: '舊系統這次沒有回應，請稍後再試，或先從聊天室那張卡開完整核可頁。',
    no_token: '拿不到 LINE 身分，請關閉後重新從 LINE 開啟。',
    network: '連不上系統，請確認網路後再試。',
    bad_response: '系統回應怪怪的，請稍後再試。',
    audit_unavailable: '系統暫時記不下操作紀錄，請稍後再試。'
  };
  var DENY = { forbidden: 1, not_ready: 1, no_token: 1 };
  var API_TIMEOUT_MS = 20000;
  function tokenExp(tok) { try { var seg = String(tok || '').split('.')[1] || ''; var js = JSON.parse(atob(seg.replace(/-/g, '+').replace(/_/g, '/'))); return Number(js.exp || 0) * 1000; } catch (e) { return 0; } }
  function relogin() {
    try { if (window.liff && liff.isLoggedIn && liff.isLoggedIn()) liff.logout(); } catch (e) {}
    try { liff.login({ redirectUri: location.href }); } catch (e) { T.showErr('LINE 登入已過期，請關閉後重新從 LINE 開啟。'); }
    return new Promise(function () {});
  }
  function ownerApi(action, body) {
    if (!CFG.engine) return Promise.resolve({ ok: false, error: 'network' });
    var S = T.S || {}, b = {};
    Object.keys(body || {}).forEach(function (k) { b[k] = body[k]; });
    if (S.dev) b.devToken = S.dev.token;
    else {
      var exp = tokenExp(S.idToken);
      if (!S.idToken) return Promise.resolve({ ok: false, error: 'no_token' });
      if (exp && exp - Date.now() < 120000) return relogin();
      b.idToken = S.idToken;
    }
    // 有 JSON 就照原樣回（含 HTTP 非 2xx，錯誤代碼與白話在內文）；網路錯或回應不是 JSON 才回 network／bad_response
    // 約 20 秒沒回應就放棄，當成連不上系統
    var ctl = (typeof AbortController === 'function') ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, API_TIMEOUT_MS) : null;
    return fetch(CFG.engine + '?action=' + encodeURIComponent(action), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (tm) clearTimeout(tm); return r; }, function (e) { if (tm) clearTimeout(tm); throw e; })
      .then(function (r) {
        return r.json().then(function (j) { return (j && typeof j === 'object') ? j : { ok: false, error: 'bad_response', uncertain: true }; }, function () { return { ok: false, error: 'bad_response', uncertain: true }; });
      })
      .then(function (j) { if (j && !S.dev && (j.error === 'token_expired' || j.error === 'token_invalid')) return relogin(); return j; })
      .catch(function () { return { ok: false, error: 'network', uncertain: true }; });
  }
  function errText(j) { return ERR[j && j.error] || String((j && (j.detail || j.error)) || '後台沒有回應'); }
  function isDeny(j) { return !!(j && DENY[j.error]); }
  function deny(j) {
    var app = T.$('app'); if (app) app.innerHTML = '<div class="card"><div class="note">' + T.esc(errText(j)) + '</div></div>';
    var bar = document.querySelector('.otabs'); if (bar) bar.parentNode.removeChild(bar);
  }
  function tabs(cur) {
    if (document.querySelector('.otabs')) return;
    var app = T.$('app'); if (!app || !app.parentNode) return;
    var nav = document.createElement('nav'); nav.className = 'otabs';
    nav.innerHTML = PAGES.map(function (p) { return p[0] === cur ? '<span class="on">' + T.esc(p[1]) + '</span>' : '<a href="' + T.esc(T.href(p[2])) + '">' + T.esc(p[1]) + '</a>'; }).join('');
    app.parentNode.insertBefore(nav, app);
    if (!document.getElementById('otabs-css')) {
      var st = document.createElement('style'); st.id = 'otabs-css';
      st.textContent = '.otabs{display:flex;gap:6px;margin:0 0 12px;overflow-x:auto}.otabs a,.otabs span{flex:0 0 auto;padding:6px 14px;border-radius:99px;font-size:13px;text-decoration:none;border:1px solid var(--line);color:var(--moss-deep);background:var(--paper)}.otabs span.on{background:var(--moss);border-color:var(--moss);color:var(--paper);font-weight:600}';
      document.head.appendChild(st);
    }
  }
  // 清畫面：離開、切到背景、閒置 5 分鐘；回來時由頁面自己重載
  function guard(opt) {
    // gen＝畫面世代號：每清一次加一。頁面的非同步回呼先比對世代號，清過就不設資料、不畫（避免清掉的畫面被畫回來）
    var timer = null, cleared = false, gen = 1;
    function clear(why) {
      if (cleared) return; cleared = true; gen++;
      if (timer) { clearTimeout(timer); timer = null; }
      try { opt.clear(); } catch (e) {}
      var app = T.$('app'), extra = '';
      try { extra = opt.extra ? String(opt.extra() || '') : ''; } catch (e) { extra = ''; }
      if (app) { app.innerHTML = extra + '<div class="card"><div class="note">' + T.esc(why === 'idle' ? '5 分鐘沒有操作，畫面已清空。' : '畫面已清空。') + '</div><button class="btn secondary sm" id="o-reload" style="margin-top:10px">重新載入</button></div>';
        var rb = T.$('o-reload'); if (rb) rb.onclick = function () { resume(); }; }
    }
    function resume() { if (!cleared) return; cleared = false; gen++; poke(); try { opt.reload(); } catch (e) {} }
    function poke() { if (cleared) return; if (timer) clearTimeout(timer); timer = setTimeout(function () { clear('idle'); }, IDLE_MS); }
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, poke, { passive: true }); });
    window.addEventListener('pagehide', function () { clear('leave'); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') clear('leave'); else if (cleared) resume(); });
    poke();
    return { poke: poke, clear: clear, gen: function () { return gen; }, isCleared: function () { return cleared; } };
  }
  window.OWNER = { api: ownerApi, errText: errText, isDeny: isDeny, deny: deny, tabs: tabs, guard: guard };
})();
