/* 跳龍門 トーナメント：生成・勝敗計算・画面描画・画像書き出し */
(function () {
  var esc = function (s) { return window.CR ? CR.esc(s) : String(s); };

  /* ───────── データ ─────────
   * data = { size, seats:[pid|null], wins:{'r-i': pid}, players:{pid:{n,y,t,ty}}, generatedAt }
   * 参加者の値：pid＝確定、null＝空き（不戦）、false＝未決定
   */

  function seedOrder(size) {
    var order = [1, 2];
    while (order.length < size) {
      var n = order.length * 2 + 1, next = [];
      order.forEach(function (s) { next.push(s, n - s); });
      order = next;
    }
    return order;
  }

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function teamKey(t) {
    t = String(t || '').trim().toLowerCase().replace(/[\s　]/g, '');
    return !t || t === 'なし' || t === '無所属' || t === '-' || t === 'ー' ? '' : t;
  }

  /** players: [{id,n,y,t,ty}]。ランダム配置（同じ所属が1回戦で当たらないよう何度か試す） */
  function generate(players, opts) {
    opts = opts || {};
    var N = players.length;
    var size = 2;
    while (size < N) size *= 2;
    var order = seedOrder(size);
    var best = null, bestScore = Infinity;
    var tries = opts.avoidSameTeam === false ? 1 : 400;
    for (var t = 0; t < tries; t++) {
      var list = shuffle(players);
      var seats = order.map(function (s) { return s <= N ? list[s - 1].id : null; });
      var score = 0;
      for (var i = 0; i < size; i += 2) {
        var a = seats[i] && list.filter(function (p) { return p.id === seats[i]; })[0];
        var b = seats[i + 1] && list.filter(function (p) { return p.id === seats[i + 1]; })[0];
        if (a && b && teamKey(a.t) && teamKey(a.t) === teamKey(b.t)) score++;
      }
      if (score < bestScore) { best = seats; bestScore = score; if (!score) break; }
    }
    var map = {};
    players.forEach(function (p) { map[p.id] = { n: p.n, y: p.y || '', t: p.t || '', ty: p.ty || '' }; });
    return { size: size, seats: best || [], wins: {}, players: map, generatedAt: new Date().toISOString(), sameTeam: bestScore };
  }

  function rounds(size) { var r = 0; while ((1 << r) < size) r++; return r; }

  /** cols[r][k]：r回戦に進んだ参加者。matches[r][i] = {a,b,w,bye,key} */
  function compute(data) {
    var R = rounds(data.size);
    var cols = [data.seats.map(function (s) { return s || null; })];
    var matches = [];
    for (var r = 0; r < R; r++) {
      var col = cols[r], next = [], ms = [];
      for (var i = 0; i < col.length / 2; i++) {
        var a = col[2 * i], b = col[2 * i + 1], key = r + '-' + i, w, bye = false;
        if (a === null && b === null) w = null;
        else if (a === null || b === null) {
          var other = a === null ? b : a;
          w = other; bye = other !== false;
        } else if (a === false || b === false) w = false;
        else w = data.wins && (data.wins[key] === a || data.wins[key] === b) ? data.wins[key] : false;
        ms.push({ r: r, i: i, a: a, b: b, w: w, bye: bye, key: key, decided: !bye && !!w });
        next.push(w);
      }
      matches.push(ms);
      cols.push(next);
    }
    return { R: R, cols: cols, matches: matches, champion: cols[R][0] };
  }

  function roundName(r, R) {
    if (r >= R) return '優勝';
    if (r === R - 1) return '決勝';
    if (r === R - 2) return '準決勝';
    if (r === R - 3 && R >= 4) return '準々決勝';
    return (r + 1) + '回戦';
  }

  /** 対戦順（ラウンド順・上から）。両者そろった試合のみ */
  function playOrder(c) {
    var list = [];
    c.matches.forEach(function (ms) { ms.forEach(function (m) { if (!m.bye && m.a !== null && m.b !== null) list.push(m); }); });
    return list;
  }

  function currentMatches(c) {
    var ready = playOrder(c).filter(function (m) { return m.a && m.b && !m.decided; });
    return { now: ready[0] || null, next: ready[1] || null };
  }

  function setWinner(data, r, i, pid) {
    data.wins = data.wins || {};
    var key = r + '-' + i;
    if (data.wins[key] === pid) delete data.wins[key]; else data.wins[key] = pid;
    // 決まらなくなった先の結果を掃除
    var c = compute(data);
    Object.keys(data.wins).forEach(function (k) {
      var p = k.split('-'), m = c.matches[+p[0]] && c.matches[+p[0]][+p[1]];
      if (!m || (data.wins[k] !== m.a && data.wins[k] !== m.b)) delete data.wins[k];
    });
  }

  function clean(data) {
    var c = compute(data);
    Object.keys(data.wins || {}).forEach(function (k) {
      var p = k.split('-'), m = c.matches[+p[0]] && c.matches[+p[0]][+p[1]];
      if (!m || (data.wins[k] !== m.a && data.wins[k] !== m.b)) delete data.wins[k];
    });
  }

  /** 大きなトーナメントの一部（ブロック）を独立したトーナメントとして切り出す */
  function subtree(data, blockIndex, blockSize) {
    var off = blockIndex * blockSize;
    var d = { size: blockSize, seats: data.seats.slice(off, off + blockSize), wins: {}, players: data.players };
    var R = rounds(blockSize);
    for (var r = 0; r < R; r++) {
      var base = off >> (r + 1), n = blockSize >> (r + 1);
      for (var i = 0; i < n; i++) { var w = data.wins[r + '-' + (base + i)]; if (w) d.wins[r + '-' + i] = w; }
    }
    return d;
  }

  /* ───────── 画面描画（左→右の1方向。横スクロール） ───────── */

  function renderHTML(el, data, opts) {
    opts = opts || {};
    var mc = !!opts.mc;
    var c = compute(data);
    var R = c.R;
    var BW = opts.boxW || (mc ? 250 : 200);
    var BH = opts.boxH || (mc ? 74 : 50);
    var GAP = mc ? 14 : 10;
    var CG = opts.colGap || (mc ? 46 : 40);
    var HEAD = 34;
    var pitch = BH + GAP;
    var height = pitch * data.size + HEAD;
    var width = (R + 1) * BW + R * CG + 4;
    var cur = currentMatches(c);
    var P = data.players || {};
    var swapSel = opts.swapSel;

    function y(r, k) { return HEAD + pitch * (1 << r) * (k + 0.5); }
    function x(r) { return r * (BW + CG); }

    var svg = '';
    var boxes = '';
    // 見出し
    for (var r = 0; r <= R; r++) {
      boxes += '<div class="bk-round" style="left:' + x(r) + 'px;width:' + BW + 'px">' + roundName(r, R) + '</div>';
    }
    // 線
    c.matches.forEach(function (ms) {
      ms.forEach(function (m) {
        var r = m.r, xr = x(r) + BW, xm = xr + CG / 2, xn = x(r + 1), yt = y(r + 1, m.i);
        [[m.a, 2 * m.i], [m.b, 2 * m.i + 1]].forEach(function (s) {
          if (s[0] === null) return;
          var win = m.decided && m.w === s[0];
          svg += '<path d="M' + xr + ' ' + y(r, s[1]) + 'H' + xm + 'V' + yt + '" class="' + (win ? 'win' : '') + '"/>';
        });
        if (m.a !== null || m.b !== null) svg += '<path d="M' + xm + ' ' + yt + 'H' + xn + '" class="' + (m.decided ? 'win' : '') + '"/>';
      });
    });
    // 箱
    c.cols.forEach(function (col, r) {
      col.forEach(function (pid, k) {
        if (pid === null) {
          if (r === 0 && opts.editable) boxes += box(r, k, null);
          return;
        }
        boxes += box(r, k, pid);
      });
    });

    function box(r, k, pid) {
      var top = y(r, k) - BH / 2;
      var m = r < R ? c.matches[r][k >> 1] : null;
      var cls = 'bk-box';
      var p = pid ? P[pid] || { n: '?' } : null;
      if (!pid) cls += pid === null ? ' empty' : ' tbd';
      if (m && m.decided && pid) cls += m.w === pid ? ' won' : ' lost';
      if (r === R && pid) cls += ' champ';
      if (r < R && m && cur.now && cur.now.key === m.key && pid) cls += ' now';
      else if (r < R && m && cur.next && cur.next.key === m.key && pid) cls += ' next';
      if (swapSel && r === 0 && swapSel === k) cls += ' sel';
      var clickable = opts.editable && ((r === 0 && opts.swapMode) || (pid && m && m.a && m.b && !opts.swapMode));
      if (clickable) cls += ' click';
      var inner = '';
      if (p) {
        if (mc && p.y) inner += '<span class="bk-yomi">' + esc(p.y) + '</span>';
        inner += '<span class="bk-name">' + esc(p.n) + '</span>';
        if (teamKey(p.t)) inner += '<span class="bk-team">' + esc(p.t) + (mc && p.ty && p.ty !== p.t ? '<i>（' + esc(p.ty) + '）</i>' : '') + '</span>';
      } else if (pid === null) inner = '<span class="bk-team">（空き）</span>';
      var tag = '';
      if (r < R && m && pid && cur.now && cur.now.key === m.key && (k % 2 === 0)) tag = '<b class="bk-tag">NOW</b>';
      else if (r < R && m && pid && cur.next && cur.next.key === m.key && (k % 2 === 0)) tag = '<b class="bk-tag next">NEXT</b>';
      if (r === R && pid) tag = '<b class="bk-tag champ">優勝</b>';
      return '<div class="' + cls + '" data-r="' + r + '" data-k="' + k + '"' + (pid ? ' data-pid="' + esc(pid) + '"' : '') +
        ' style="left:' + x(r) + 'px;top:' + top + 'px;width:' + BW + 'px;height:' + BH + 'px">' + tag + inner + '</div>';
    }

    el.innerHTML = '<div class="bk' + (mc ? ' mc' : '') + '" style="width:' + width + 'px;height:' + height + 'px">' +
      '<svg width="' + width + '" height="' + height + '">' + svg + '</svg>' + boxes + '</div>';

    if (opts.onClick) {
      el.querySelectorAll('.bk-box.click').forEach(function (b) {
        b.addEventListener('click', function () {
          var r = +b.dataset.r, k = +b.dataset.k;
          opts.onClick({ r: r, k: k, pid: b.dataset.pid || null, match: r < R ? c.matches[r][k >> 1] : null });
        });
      });
    }
    return c;
  }

  /* ───────── 画像書き出し（1080×1350、左右から中央へ） ───────── */

  var IMG_CACHE = {};
  function loadImg(src) {
    if (IMG_CACHE[src]) return IMG_CACHE[src];
    IMG_CACHE[src] = new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
    return IMG_CACHE[src];
  }

  var SANS = '"Noto Sans JP", "Hiragino Kaku Gothic ProN", sans-serif';
  var SERIF = SANS;

  async function ensureFonts(text) {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([
        document.fonts.load('900 40px "Noto Sans JP"', text),
        document.fonts.load('700 40px "Noto Sans JP"', text),
        document.fonts.load('400 20px "Noto Sans JP"', text)
      ]);
    } catch (e) {}
  }

  function fitText(ctx, text, maxW, size, weight, family) {
    var s = size;
    ctx.font = weight + ' ' + s + 'px ' + family;
    while (s > 9 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = weight + ' ' + s + 'px ' + family; }
    return s;
  }

  function drawCover(ctx, im, W, H, alpha) {
    if (!im) return;
    var sc = Math.max(W / im.width, H / im.height), w = im.width * sc, h = im.height * sc;
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    ctx.globalAlpha = 1;
  }

  /**
   * meta = { vol, area, title, dateLabel, venue, div, block }
   * 戻り値：canvas
   */
  async function exportCanvas(data, meta, base) {
    base = base || (window.CR ? CR.root() : '/');
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var c = compute(data);
    var R = c.R, P = data.players || {};
    var allText = '跳龍門VOLin｜優勝決勝トーナメント部門ブロック0123456789.' + [meta.area, meta.div, meta.venue, meta.dateLabel, meta.block].join('') +
      Object.keys(P).map(function (k) { return P[k].n + P[k].t; }).join('');
    var imgs = await Promise.all([loadImg(base + 'assets/img/logo_blk.png'), loadImg(base + 'assets/img/ryu.png'), ensureFonts(allText)]);
    var logo = imgs[0], ryu = imgs[1];
    var RC = (window.CR && CR.REGION_COLORS && CR.REGION_COLORS[meta.region]) ||
      { main: '#e23a3f', dark: '#c0262c', top: '#c9d3fa', mid: '#eef0f8', on: '#fff' };

    // 背景（インスタ投稿と同じく、上が地方の色・下に向かって白）
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, RC.top); bg.addColorStop(0.3, RC.mid); bg.addColorStop(0.62, '#ffffff'); bg.addColorStop(1, '#ffffff');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (ryu) {
      ctx.save(); ctx.globalAlpha = 0.06;
      var rh = 880, rw = rh * ryu.width / ryu.height;
      ctx.drawImage(ryu, (W - rw) / 2, 360, rw, rh);
      ctx.restore();
    }
    // 下の帯
    ctx.fillStyle = RC.main; ctx.fillRect(0, H - 14, W, 14);
    // 見出し
    var y0 = 34;
    if (logo) { var lh = 150, lw = lh * logo.width / logo.height; ctx.drawImage(logo, (W - lw) / 2, y0, lw, lh); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#1f2433';
    var line1 = 'VOL.' + meta.vol + '　' + meta.area + (meta.dateLabel ? '　' + meta.dateLabel.replace(/\(.\)$/, '').replace(/^(\d{4})\//, '$1.').replace(/\//g, '.') : '');
    fitText(ctx, line1, W - 120, 32, '700', SERIF);
    ctx.fillText(line1, W / 2, y0 + 196);
    var line2 = meta.div + (meta.block ? '　' + meta.block : '') + '　トーナメント';
    fitText(ctx, line2, W - 120, 50, '900', SANS);
    ctx.fillStyle = RC.dark;
    ctx.fillText(line2, W / 2, y0 + 258);
    // 細い罫
    ctx.fillStyle = RC.main; ctx.fillRect(W / 2 - 60, y0 + 278, 120, 4);

    // トーナメント
    var top = 350, bottom = H - 56;
    var half = Math.max(1, data.size / 2);
    var pitch = (bottom - top) / half;
    var bh = Math.min(70, pitch * 0.8);
    var M = 30, CENTER = 290;
    var bw = data.size <= 4 ? 300 : data.size <= 8 ? 260 : data.size <= 16 ? 240 : 230;
    var xBox = M + bw;
    var xEnd = W / 2 - CENTER / 2;
    var cw = R > 1 ? (xEnd - xBox) / (R - 1) : 0;
    if (R === 1) { xBox = M + bw; xEnd = xBox; }
    function yOf(r, kLocal) { return top + pitch * (1 << r) * (kLocal + 0.5); }
    function xOf(r) { return r === 0 ? xBox : xBox + r * cw; }
    var INK = '#3a4052', RED = RC.main, GRAY = '#c4c9d4';

    function line(pts, win, side) {
      ctx.beginPath();
      pts.forEach(function (p, i) { var px = side ? W - p[0] : p[0]; if (i) ctx.lineTo(px, p[1]); else ctx.moveTo(px, p[1]); });
      ctx.strokeStyle = win ? RED : INK;
      ctx.lineWidth = win ? 5 : 1.6;
      ctx.lineCap = 'square';
      ctx.stroke();
    }

    var sides = data.size >= 2 ? [0, 1] : [0];
    // 線：まず通常線、その上に勝ち線
    [false, true].forEach(function (pass) {
      for (var r = 0; r < R - 1; r++) {
        var ms = c.matches[r], halfN = ms.length / 2;
        ms.forEach(function (m) {
          var side = m.i >= halfN ? 1 : 0, li = side ? m.i - halfN : m.i;
          var xa = xOf(r), xb = xOf(r + 1), yt = yOf(r + 1, li);
          [[m.a, 2 * li], [m.b, 2 * li + 1]].forEach(function (s) {
            if (s[0] === null) return;
            var win = m.decided && m.w === s[0];
            if (win !== pass) return;
            line([[xa, yOf(r, s[1])], [xb, yOf(r, s[1])], [xb, yt]], win, side);
          });
        });
      }
      // 決勝
      var fm = c.matches[R - 1][0];
      var yMid = top + (bottom - top) / 2;
      [[fm.a, 0], [fm.b, 1]].forEach(function (s) {
        if (s[0] === null) return;
        var win = fm.decided && fm.w === s[0];
        if (win !== pass) return;
        line([[xOf(R - 1), yMid], [W / 2, yMid]], win, s[1]);
      });
      if (fm.decided === pass) line([[W / 2, yMid], [W / 2, yMid - 46]], fm.decided, 0);
    });

    // 選手の箱
    ctx.textAlign = 'left';
    c.cols[0].forEach(function (pid, k) {
      if (pid === null) return;
      var side = k >= half ? 1 : 0, lk = side ? k - half : k;
      var yc = yOf(0, lk);
      var bx = side ? W - M - bw : M, by = yc - bh / 2;
      var m = c.matches[0][k >> 1];
      var lost = false, champ = c.champion === pid;
      // どこかで負けたか
      for (var r = 0; r < R; r++) {
        var mm = c.matches[r].filter(function (q) { return (q.a === pid || q.b === pid); })[0];
        if (!mm) break;
        if (mm.decided && mm.w !== pid) { lost = true; break; }
      }
      ctx.fillStyle = lost ? 'rgba(238,240,244,.96)' : '#ffffff';
      ctx.fillRect(bx, by, bw, bh);
      ctx.lineWidth = champ ? 4 : 1.6; ctx.strokeStyle = champ ? RED : (lost ? GRAY : INK);
      ctx.strokeRect(bx, by, bw, bh);
      var p = P[pid] || { n: '?' };
      var padX = 14, maxW = bw - padX * 2;
      ctx.fillStyle = lost ? '#8d93a1' : '#1f2433';
      ctx.textAlign = side ? 'right' : 'left';
      var tx = side ? bx + bw - padX : bx + padX;
      var hasTeam = p.t && teamKey(p.t);
      if (bh >= 44 && hasTeam) {
        var nfs = fitText(ctx, p.n, maxW, Math.min(30, bh * 0.42), '900', SANS);
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(p.n, tx, by + bh * 0.52);
        fitText(ctx, p.t, maxW, Math.min(17, bh * 0.25), '400', SANS);
        ctx.fillStyle = lost ? '#a3a8b4' : '#5a6072';
        ctx.fillText(p.t, tx, by + bh * 0.52 + Math.min(17, bh * 0.25) + 6);
      } else {
        fitText(ctx, p.n + (hasTeam ? '' : ''), maxW, Math.min(28, bh * 0.56), '900', SANS);
        ctx.textBaseline = 'middle';
        ctx.fillText(p.n, tx, yc + 1);
        if (hasTeam) {
          var nw = ctx.measureText(p.n).width + 10;
          if (nw < maxW - 30) {
            fitText(ctx, p.t, maxW - nw, Math.min(14, bh * 0.36), '400', SANS);
            ctx.fillStyle = lost ? '#a3a8b4' : '#5a6072';
            ctx.fillText(p.t, side ? tx - nw : tx + nw, yc + 1);
          }
        }
      }
    });

    // 優勝
    var yMid2 = top + (bottom - top) / 2;
    var cbW = CENTER - 30, cbH = 104, cbX = (W - cbW) / 2, cbY = yMid2 - 46 - cbH;
    ctx.textAlign = 'center';
    if (c.champion) {
      var cp = P[c.champion] || { n: '?' };
      ctx.fillStyle = RC.main; ctx.fillRect(cbX, cbY, cbW, cbH);
      ctx.strokeStyle = RC.dark; ctx.lineWidth = 5; ctx.strokeRect(cbX, cbY, cbW, cbH);
      ctx.fillStyle = RC.on; ctx.font = '700 20px ' + SERIF; ctx.textBaseline = 'alphabetic';
      ctx.fillText(meta.block ? '勝　者' : '優　勝', W / 2, cbY + 32);
      ctx.fillStyle = RC.on;
      fitText(ctx, cp.n, cbW - 30, 40, '900', SANS);
      ctx.fillText(cp.n, W / 2, cbY + 78);
      if (cp.t && teamKey(cp.t)) { ctx.fillStyle = RC.on; ctx.globalAlpha = .8; fitText(ctx, cp.t, cbW - 30, 16, '400', SANS); ctx.fillText(cp.t, W / 2, cbY + 100); ctx.globalAlpha = 1; }
    } else {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]);
      ctx.strokeRect(cbX + 30, cbY + 24, cbW - 60, cbH - 24); ctx.setLineDash([]);
      ctx.fillStyle = '#1f2433'; ctx.font = '700 22px ' + SERIF; ctx.textBaseline = 'middle';
      ctx.fillText(meta.block ? '勝　者' : '優　勝', W / 2, cbY + 24 + (cbH - 24) / 2);
    }
    ctx.font = '700 18px ' + SERIF; ctx.fillStyle = '#1f2433'; ctx.textBaseline = 'alphabetic';
    if (R >= 1) ctx.fillText(meta.block ? meta.block + '決勝' : '決　勝', W / 2, yMid2 + 30);

    // フッター
    ctx.font = '400 17px ' + SANS; ctx.fillStyle = '#5a6072'; ctx.textAlign = 'center';
    if (meta.venue) ctx.fillText(meta.venue, W / 2, H - 22);
    return cv;
  }

  function blockPlan(size) {
    if (size <= 32) return [{ idx: 0, size: size, label: '' }];
    var bs = 32, n = size / bs, out = [];
    for (var i = 0; i < n; i++) out.push({ idx: i, size: bs, label: String.fromCharCode(65 + i) + 'ブロック' });
    return out;
  }

  /** 部門の画像（PNG）を作る。大人数はブロックごとに分けて複数枚 */
  async function exportImages(data, meta, base) {
    var plan = blockPlan(data.size);
    var out = [];
    for (var i = 0; i < plan.length; i++) {
      var d = plan.length > 1 ? subtree(data, plan[i].idx, plan[i].size) : data;
      var m = Object.assign({}, meta, { block: plan[i].label });
      var cv = await exportCanvas(d, m, base);
      out.push({ canvas: cv, label: plan[i].label, url: cv.toDataURL('image/png') });
    }
    return out;
  }

  /** 書き出し結果を重ねて表示（スマホは長押しで保存、PCはボタンで保存） */
  function showImages(list, fileBase) {
    var dlg = document.createElement('dialog');
    dlg.className = 'img-dlg';
    dlg.innerHTML = '<div class="dlg-head">画像を保存（1080×1350）<button type="button" aria-label="閉じる">×</button></div>' +
      '<div class="dlg-body">' + list.map(function (x, i) {
        var name = fileBase + (x.label ? '_' + x.label : '') + '.png';
        return '<div style="margin-bottom:16px"><img src="' + x.url + '" style="width:100%;border:1px solid #e1e4ec"><div class="btn-row" style="margin-top:8px;justify-content:center"><a class="btn sm" download="' + esc(name) + '" href="' + x.url + '">' + (x.label ? esc(x.label) + ' を' : '') + 'ダウンロード</a></div></div>';
      }).join('') + '<p class="small muted center" style="margin:0">スマートフォンは画像を長押しして保存できます。</p></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('.dlg-head button').onclick = function () { dlg.close(); };
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.showModal();
  }

  window.Bracket = {
    generate: generate, compute: compute, rounds: rounds, roundName: roundName, playOrder: playOrder, currentMatches: currentMatches,
    setWinner: setWinner, clean: clean, renderHTML: renderHTML, exportCanvas: exportCanvas, exportImages: exportImages,
    showImages: showImages, subtree: subtree, teamKey: teamKey
  };
})();
