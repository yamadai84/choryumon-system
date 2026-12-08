/* エントリー状況のインスタストーリー画像（1080×1920 / 9:16）
   CRStory.make(ev, counts) → Promise<canvas>
   背景は地方の色ごとの和柄（assets/img/story_bg_<地方>.jpg、story_bg/make_bg.py で作る）。
   上下 約250px はインスタの表示で隠れやすいので、大事な文字は 250〜1670 に収める。
   一番下（1690〜1800）はリンクスタンプを貼る空き。 */
(function () {
  var W = 1080, H = 1920;
  var SANS = '"Noto Sans JP", "Hiragino Kaku Gothic ProN", "Hiragino Sans", sans-serif';
  // 見出し・数字のフォント（CRStory.make の第3引数 { font: 'Zen Kaku Gothic New' } で変えられる）
  var DISP_DEFAULT = 'Noto Sans JP';
  var DISP = '';
  var INK = '#16181f';

  function loadImg(src) {
    return new Promise(function (ok, ng) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ng(new Error('画像を読み込めません：' + src)); }; i.src = src; });
  }
  function sans(w, s) { return w + ' ' + s + 'px ' + SANS; }
  function serif(w, s) { return w + ' ' + s + 'px ' + DISP; }
  /** 幅に収まるまで文字を小さくする */
  function fit(x, text, font, size, maxW) {
    x.font = font(size);
    while (size > 14 && x.measureText(text).width > maxW) { size -= 2; x.font = font(size); }
    return size;
  }
  function line(x, x1, y1, x2, y2, w, color, dash) {
    x.save(); x.strokeStyle = color; x.lineWidth = w; if (dash) x.setLineDash(dash);
    x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); x.restore();
  }
  /** 縦書き（長音「ー」は90度回す） */
  function vertical(x, text, cx, top, size, color) {
    x.save(); x.fillStyle = color; x.font = serif(900, size); x.textAlign = 'center'; x.textBaseline = 'middle';
    Array.prototype.forEach.call(text, function (ch, i) {
      var cy = top + size * 1.12 * i + size / 2;
      if (/[ー－―]/.test(ch)) { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 2); x.fillText(ch, 0, 0); x.restore(); }
      else x.fillText(ch, cx, cy);
    });
    x.restore();
  }
  function jpDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日(' + '日月火水木金土'[d.getDay()] + ')';
  }

  async function make(ev, counts, opt) {
    DISP = '"' + ((opt && opt.font) || DISP_DEFAULT) + '", ' + SANS;
    counts = counts || {};
    var col = (CR.REGION_COLORS || {})[ev.region] || { main: '#e23a3f', dark: '#c0262c' };
    var accent = col.dark || col.main;
    var divs = ev.divs.map(function (d) { return d.name; });
    Object.keys(counts).forEach(function (k) { if (divs.indexOf(k) < 0) divs.push(k); });
    var tot = CR.totalStatus(ev, counts);
    var title = 'VOL.' + ev.vol + ' in ' + (ev.place || ev.area);
    var info = [jpDate(ev.date), ev.venue].filter(Boolean).join('　');

    // 使う文字だけフォントを読み込む（Google Fonts は文字ごとに分割されている）
    var allText = title + info + 'エントリー状況合計名定員キャンセル待ちメンバーはこちらから0123456789/（）' + divs.join('');
    if (document.fonts && document.fonts.load) {
      try {
        await Promise.all([document.fonts.load(sans(700, 40), allText), document.fonts.load(sans(400, 40), allText),
          document.fonts.load(serif(900, 40), allText)]);
      } catch (e) {}
    }
    var region = String(ev.region || 'east').toLowerCase();
    var imgs = await Promise.all([
      loadImg('../assets/img/story_bg_' + region + '.jpg').catch(function () { return loadImg('../assets/img/story_bg_east.jpg'); }),
      loadImg('../assets/img/logo_blk.png')
    ]);

    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.drawImage(imgs[0], 0, 0, W, H);

    // ロゴ
    var lw = 640, lh = imgs[1].height * lw / imgs[1].width;
    x.drawImage(imgs[1], (W - lw) / 2, 225, lw, lh);

    // VOL.21 in 東京 ／ 開催日・会場
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.fillStyle = INK;
    fit(x, title, function (s) { return serif(900, s); }, 68, W - 160);
    x.fillText(title, W / 2, 650);
    fit(x, info, function (s) { return sans(700, s); }, 30, W - 200);
    x.fillText(info, W / 2, 706);

    // 白い紙（細い枠つき）
    var px = 90, py = 770, pw = W - 180, ph = 800;
    x.fillStyle = 'rgba(255,255,255,0.88)';
    x.fillRect(px, py, pw, ph);
    x.strokeStyle = 'rgba(22,24,31,.55)';
    x.lineWidth = 1.5;
    x.strokeRect(px + 16, py + 16, pw - 32, ph - 32);

    // 右側に縦書きの見出し
    var vx = px + pw - 92;
    vertical(x, 'エントリー状況', vx, py + 70, 60, accent);
    line(x, vx - 58, py + 60, vx - 58, py + ph - 60, 1.5, 'rgba(22,24,31,.35)');

    // 左側：合計
    var lx = px + 70, rx = vx - 100;
    x.textAlign = 'left';
    x.fillStyle = INK;
    x.font = sans(700, 34);
    x.fillText('合計', lx, py + 110);
    x.font = serif(900, 210);
    var num = String(tot.entry);
    x.fillStyle = accent;
    x.fillText(num, lx - 6, py + 320);
    var nw = x.measureText(num).width;
    x.fillStyle = INK;
    x.font = sans(700, 52);
    x.fillText('名', lx + nw + 6, py + 318);
    if (tot.cap) {
      x.font = sans(400, 30);
      x.fillText('定員 ' + tot.cap + '名', lx + nw + 70, py + 318);
    }
    if (tot.wait) {
      x.font = sans(700, 28);
      x.fillStyle = '#8a5a00';
      x.fillText('キャンセル待ち ' + tot.wait + '名', lx, py + 372);
    }
    line(x, lx, py + 405, rx, py + 405, 2, INK);

    // 部門ごと（名前 ……… 人数）
    var top = py + 425, bottom = py + ph - 70;
    var rh = Math.min(110, (bottom - top) / Math.max(1, divs.length));
    var big = Math.round(Math.min(72, rh * 0.66)), mid = Math.round(Math.min(40, rh * 0.38));
    divs.forEach(function (n, i) {
      var cc = counts[n] || { entry: 0, wait: 0, cap: 0 };
      var base = top + rh * i + rh / 2 + big * 0.34;
      x.textAlign = 'left';
      x.fillStyle = INK;
      var ns = fit(x, n, function (s) { return sans(700, s); }, mid, (rx - lx) * 0.5);
      x.fillText(n, lx, base);
      var nameEnd = lx + x.measureText(n).width;
      if (cc.wait) {
        x.font = sans(700, Math.round(ns * 0.62));
        x.fillStyle = '#8a5a00';
        x.fillText('待ち' + cc.wait, nameEnd + 12, base);
        nameEnd += 12 + x.measureText('待ち' + cc.wait).width;
      }
      x.textAlign = 'right';
      var unit = cc.cap ? '/' + cc.cap + '名' : '名';
      x.font = sans(700, Math.round(mid * 0.85));
      var uw = x.measureText(unit).width;
      x.fillStyle = INK;
      x.fillText(unit, rx, base);
      x.font = serif(900, big);
      x.fillStyle = accent;
      var cnt = String(cc.entry);
      x.fillText(cnt, rx - uw - 6, base);
      var cw = x.measureText(cnt).width;
      line(x, nameEnd + 18, base - 8, rx - uw - cw - 24, base - 8, 3, 'rgba(22,24,31,.45)', [2, 10]);
    });

    // リンクスタンプの案内（この下に貼る）
    x.textAlign = 'center';
    x.fillStyle = INK;
    x.font = sans(700, 32);
    var msg = 'エントリーメンバーはこちらから';
    x.fillText(msg, W / 2, 1650);
    var mw = x.measureText(msg).width;
    line(x, W / 2 - mw / 2 - 70, 1639, W / 2 - mw / 2 - 20, 1639, 2, INK);
    line(x, W / 2 + mw / 2 + 20, 1639, W / 2 + mw / 2 + 70, 1639, 2, INK);

    return c;
  }

  window.CRStory = { make: make };
})();
