/* 跳龍門 共通スクリプト */
(function () {
  var API = window.CHORYUMON_API || '';

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function param(name) { return new URLSearchParams(location.search).get(name) || ''; }

  function root() {
    // サイトのルート（/assets/app.js の位置から求める。サブフォルダ公開でも動くように）
    var s = document.querySelector('script[src*="assets/app.js"]');
    return s ? s.src.replace(/assets\/app\.js.*$/, '') : '/';
  }

  async function get(params) {
    if (!API) throw new Error('API の URL が未設定です（assets/config.js）');
    var u = API + (API.indexOf('?') >= 0 ? '&' : '?') + new URLSearchParams(params).toString();
    var res = await fetch(u, { cache: 'no-store' });
    var data = await res.json();
    if (!data.ok && data.error) throw new Error(data.error);
    return data;
  }

  async function post(body) {
    if (!API) throw new Error('API の URL が未設定です（assets/config.js）');
    var res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    var data = await res.json();
    if (!data.ok && data.error) throw new Error(data.error);
    return data;
  }

  // 管理パスワード（タブを閉じるまで覚える）
  var PW_KEY = 'choryumon-admin-pw';
  function getPw() { try { return sessionStorage.getItem(PW_KEY) || ''; } catch (e) { return ''; } }
  function setPw(v) { try { if (v) sessionStorage.setItem(PW_KEY, v); else sessionStorage.removeItem(PW_KEY); } catch (e) {} }
  async function adminPost(body) {
    body.pw = getPw();
    try {
      return await post(body);
    } catch (e) {
      if (/パスワード/.test(e.message)) { setPw(''); }
      throw e;
    }
  }

  /** パスワード画面。通ったら resolve */
  function loginGate(el) {
    return new Promise(function (resolve) {
      async function tryPw(pw, silent) {
        setPw(pw);
        try { await post({ action: 'login', pw: pw }); resolve(); return true; } catch (e) {
          setPw('');
          if (!silent) {
            var m = el.querySelector('.field-error');
            if (m) m.textContent = e.message;
          }
          return false;
        }
      }
      function show() {
        el.innerHTML = '<div class="card" style="max-width:380px;margin:40px auto">' +
          '<h2 class="center" style="margin-bottom:14px">管理者ログイン</h2>' +
          '<form><div class="form-row"><label for="pw">パスワード</label><input type="password" id="pw" autocomplete="current-password" required></div>' +
          '<div class="field-error"></div><button class="btn" style="width:100%">ログイン</button></form></div>';
        el.querySelector('form').onsubmit = async function (ev) {
          ev.preventDefault();
          var b = el.querySelector('button'); b.disabled = true;
          await tryPw(el.querySelector('#pw').value, false);
          b.disabled = false;
        };
        el.querySelector('#pw').focus();
      }
      var saved = getPw();
      if (saved) tryPw(saved, true).then(function (ok) { if (!ok) show(); });
      else show();
    });
  }

  var toastTimer;
  function toast(msg, isErr) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, isErr ? 5000 : 2600);
  }

  var STATE_LABEL = { open: '受付中', soon: '受付前', closed: '受付終了', ended: '開催終了' };

  function volLabel(ev) { return (ev.region ? '<span class="rg-chip">' + esc(ev.region) + '</span>' : '') + 'VOL.' + esc(ev.vol) + '<span class="bar">｜</span>' + esc(ev.place || ev.area); }

  // 地方の色：EAST＝青 / CENTRAL＝緑 / WEST＝紫 / SOUTH＝赤 / NORTH＝黄
  var REGION_COLORS = {
    EAST: { main: '#3d5ad6', dark: '#2b44b3', top: '#8ea0ee', mid: '#c3cdf8', on: '#fff' },
    CENTRAL: { main: '#2e9a4f', dark: '#217a3c', top: '#8fd3a0', mid: '#c6ebcf', on: '#fff' },
    WEST: { main: '#8a4fd0', dark: '#6c37ae', top: '#b593e6', mid: '#d8c4f3', on: '#fff' },
    SOUTH: { main: '#e2364f', dark: '#bb2539', top: '#f190a4', mid: '#f7c2ce', on: '#fff' },
    NORTH: { main: '#f2b600', dark: '#a87c00', top: '#f6cf47', mid: '#fae49a', on: '#2a2100' }
  };
  function rc(ev) { return ev && ev.region ? 'rg-' + String(ev.region).toLowerCase() : ''; }
  /** 1つの大会のページ：ページ全体をその地方の色にする */
  function setRegion(ev) {
    if (ev && ev.region) document.documentElement.setAttribute('data-region', String(ev.region).toLowerCase());
    else document.documentElement.removeAttribute('data-region');
  }

  function fmtDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var w = '日月火水木金土'[d.getDay()];
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + '(' + w + ') ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  /** 全部門の合計（全体定員がある回だけ cap が入る） */
  function totalStatus(ev, counts) {
    var entry = 0, wait = 0;
    Object.keys(counts || {}).forEach(function (k) { entry += counts[k].entry || 0; wait += counts[k].wait || 0; });
    var cap = ev.totalCap || 0;
    return { cap: cap, entry: entry, wait: wait, full: !!(cap && entry >= cap), pct: cap ? Math.min(100, Math.round(entry / cap * 100)) : 0 };
  }

  /** 部門の状況。ev を渡すと全体定員が埋まっている場合も「満員」とみなす */
  function divStatus(d, c, ev, counts) {
    c = c || { entry: 0, wait: 0, cap: d.cap };
    var cap = d.cap || 0;
    var full = !!(cap && c.entry >= cap);
    if (ev && totalStatus(ev, counts).full) full = true;
    return { cap: cap, entry: c.entry, wait: c.wait, full: full, pct: cap ? Math.min(100, Math.round(c.entry / cap * 100)) : 0 };
  }

  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('コピーしました'); });
    else { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); toast('コピーしました'); }
  }

  window.CR = {
    esc: esc, param: param, root: root, get: get, post: post, adminPost: adminPost, loginGate: loginGate,
    getPw: getPw, setPw: setPw, toast: toast, STATE_LABEL: STATE_LABEL, volLabel: volLabel, fmtDateTime: fmtDateTime,
    divStatus: divStatus, totalStatus: totalStatus, copy: copy, rc: rc, setRegion: setRegion, REGION_COLORS: REGION_COLORS
  };
})();
