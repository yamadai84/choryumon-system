/* エントリー状況のインスタストーリー画像（1080×1920 / 9:16）
   CRStory.make(ev, counts) → Promise<canvas>
   上下 約250px はインスタの表示で隠れやすいので、大事な文字は 250〜1670 に収める。
   下の方（1690〜1800）はリンクスタンプを貼る空きにしている。 */
(function () {
  var W = 1080, H = 1920;
  var FONT = '"Noto Sans JP", "Hiragino Kaku Gothic ProN", "Hiragino Sans", sans-serif';
  var INK = '#1f2433', SUMI = '#3a4052', MUTE = '#6b7183';

  function loadImg(src) {
    return new Promise(function (ok, ng) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = ng; i.src = src; });
  }
  function f(weight, size) { return weight + ' ' + size + 'px ' + FONT; }
  /** 幅に収まるまで文字を小さくする */
  function fit(ctx, text, weight, size, maxW) {
    ctx.font = f(weight, size);
    while (size > 16 && ctx.measureText(text).width > maxW) { size -= 2; ctx.font = f(weight, size); }
    return size;
  }

  async function make(ev, counts) {
    counts = counts || {};
    var col = (CR.REGION_COLORS || {})[ev.region] || { main: '#e23a3f', dark: '#c0262c', on: '#fff' };
    var divs = ev.divs.map(function (d) { return d.name; });
    Object.keys(counts).forEach(function (k) { if (divs.indexOf(k) < 0) divs.push(k); });
    var tot = CR.totalStatus(ev, counts);
    var now = new Date();
    var at = (now.getMonth() + 1) + '/' + now.getDate() + '(' + '日月火水木金土'[now.getDay()] + ') ' + now.getHours() + ':' + ('0' + now.getMinutes()).slice(-2) + ' 時点';
    var head = (ev.region ? ev.region + '　' : '') + 'VOL.' + ev.vol + '　' + ev.area;
    var info = [ev.dateLabel, ev.venue].filter(Boolean).join('　');

    // 使う文字だけフォントを読み込む（Google Fonts は文字ごとに分割されている）
    var allText = head + info + at + 'エントリー状況全部門の合計名キャンセル待ちメンバーはリンクから0123456789/ ' + divs.join('');
    if (document.fonts && document.fonts.load) {
      try { await Promise.all([document.fonts.load(f(700, 40), allText), document.fonts.load(f(900, 40), allText), document.fonts.load(f(400, 40), allText)]); } catch (e) {}
    }

    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.textBaseline = 'alphabetic';

    // 背景：KVの水墨画（ロゴ入り）を上に、下はKVの下端の色でつなぐ
    var kv = await loadImg('../assets/img/kv.jpg');
    var kh = 640, kw = kv.width * kh / kv.height;
    x.drawImage(kv, (W - kw) / 2, 0, kw, kh);
    var px = x.getImageData(W / 2, kh - 3, 1, 1).data;
    x.fillStyle = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')';
    x.fillRect(0, kh - 2, W, H - kh + 2);

    // 地方の色の帯：EAST VOL.21 関東
    x.fillStyle = col.main;
    x.fillRect(0, 610, W, 110);
    x.fillStyle = col.on;
    x.textAlign = 'center';
    fit(x, head, 900, 56, W - 120);
    x.fillText(head, W / 2, 685);

    // 開催日・会場
    x.fillStyle = SUMI;
    fit(x, info, 700, 34, W - 120);
    x.fillText(info, W / 2, 785);

    // 見出し
    x.fillStyle = INK;
    x.font = f(900, 72);
    x.fillText('エントリー状況', W / 2, 900);
    x.fillStyle = MUTE;
    x.font = f(400, 32);
    x.fillText(at, W / 2, 955);

    // 合計
    var bx = 90, bw = W - 180, by = 1000, bh = 230;
    x.fillStyle = '#fff';
    x.fillRect(bx, by, bw, bh);
    x.fillStyle = col.main;
    x.fillRect(bx, by, 14, bh);
    x.textAlign = 'left';
    x.fillStyle = SUMI;
    x.font = f(700, 40);
    x.fillText('全部門の合計', bx + 60, by + bh / 2 + 14);
    x.textAlign = 'right';
    var unit = tot.cap ? ' / ' + tot.cap + '名' : '名';
    x.font = f(700, 48);
    var uw = x.measureText(unit).width;
    x.fillStyle = SUMI;
    x.fillText(unit, bx + bw - 50, by + bh / 2 + 52);
    x.fillStyle = col.dark || col.main;
    x.font = f(900, 150);
    x.fillText(String(tot.entry), bx + bw - 50 - uw - 10, by + bh / 2 + 52);
    if (tot.wait) {
      x.fillStyle = '#8a5a00';
      x.font = f(700, 30);
      x.textAlign = 'left';
      x.fillText('キャンセル待ち ' + tot.wait + '名', bx + 60, by + bh / 2 + 64);
    }

    // 部門ごと
    var top = 1270, bottom = 1620;
    var rh = Math.min(120, (bottom - top) / Math.max(1, divs.length));
    var big = Math.round(Math.min(84, rh * 0.7)), mid = Math.round(Math.min(46, rh * 0.42));
    divs.forEach(function (n, i) {
      var cc = counts[n] || { entry: 0, wait: 0, cap: 0 };
      var y = top + rh * i, base = y + rh / 2 + big * 0.36;
      x.strokeStyle = 'rgba(31,36,51,.18)';
      x.lineWidth = 2;
      x.beginPath(); x.moveTo(bx, y + rh); x.lineTo(bx + bw, y + rh); x.stroke();
      x.textAlign = 'left';
      x.fillStyle = INK;
      fit(x, n, 700, mid, bw * 0.5);
      x.fillText(n, bx + 20, base - (cc.wait ? mid * 0.35 : 0));
      if (cc.wait) {
        x.fillStyle = '#8a5a00';
        x.font = f(700, Math.round(mid * 0.6));
        x.fillText('キャンセル待ち ' + cc.wait + '名', bx + 20, base + mid * 0.45);
      }
      x.textAlign = 'right';
      var u = cc.cap ? ' / ' + cc.cap + '名' : '名';
      x.font = f(700, mid);
      var w2 = x.measureText(u).width;
      x.fillStyle = SUMI;
      x.fillText(u, bx + bw - 20, base);
      x.fillStyle = col.dark || col.main;
      x.font = f(900, big);
      x.fillText(String(cc.entry), bx + bw - 20 - w2 - 6, base);
    });

    // リンクスタンプの案内（この下に貼る）
    x.textAlign = 'center';
    x.fillStyle = SUMI;
    x.font = f(700, 34);
    x.fillText('エントリーメンバーはリンクから', W / 2, 1680);
    x.fillStyle = col.main;
    x.beginPath(); x.moveTo(W / 2 - 18, 1700); x.lineTo(W / 2 + 18, 1700); x.lineTo(W / 2, 1722); x.closePath(); x.fill();

    return c;
  }

  window.CRStory = { make: make };
})();
