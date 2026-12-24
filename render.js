/* Metal News: dibuja las plantillas de Metal Morfosis y Metal Memes MX.
   Post: 1080x1440 (3:4). Reel: 1080x1920 (9:16), con animación opcional.
   Funciona igual en la app (WebView) y en Node (@napi-rs/canvas) para pruebas. */
(function (root) {
  'use strict';
  var W = 1080, H_POST = 1440, H_REEL = 1920;
  // Reels: todo va dentro de la zona segura de Instagram (abajo quedan ~420 px para usuario, caption y audio;
  // a la derecha, la columna de botones). En Memes el bloque baja 44 px respecto al post.
  var REEL_OY = 44;
  var GREEN = '#8DFF1F', RED = '#E3261F', BAR_RED = '#C8161D';
  var SKEW = -0.19; // inclinación tipo itálica

  function rng(seed) { // mulberry32
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function upper(s) { return String(s || '').toLocaleUpperCase('es-MX'); }

  function wrap(ctx, text, maxW) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function fit(ctx, text, family, start, min, maxW, maxLines) {
    var size = start, lines;
    for (; size >= min; size -= 2) {
      ctx.font = size + 'px "' + family + '"';
      lines = wrap(ctx, text, maxW);
      var ok = lines.length <= maxLines;
      for (var i = 0; ok && i < lines.length; i++) if (ctx.measureText(lines[i]).width > maxW) ok = false;
      if (ok) return { size: size, lines: lines };
    }
    ctx.font = min + 'px "' + family + '"';
    return { size: min, lines: wrap(ctx, text, maxW) };
  }
  // Parte visible de cada renglón mientras el titular "se escribe".
  function typed(lines, chars) {
    if (chars == null || chars === Infinity) return { lines: lines, last: lines.length - 1 };
    var out = [], left = chars, last = 0;
    for (var i = 0; i < lines.length; i++) {
      if (left <= 0) { out.push(''); continue; }
      out.push(lines[i].slice(0, left)); last = i;
      left -= lines[i].length + 1;
    }
    return { lines: out, last: last };
  }

  function skewText(ctx, text, x, y) {
    ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, SKEW, 1, 0, 0); ctx.fillText(text, 0, 0); ctx.restore();
  }
  function skewStroke(ctx, text, x, y) {
    ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, SKEW, 1, 0, 0); ctx.strokeText(text, 0, 0); ctx.restore();
  }
  function dims(img) {
    return { w: img.videoWidth || img.naturalWidth || img.width, h: img.videoHeight || img.naturalHeight || img.height };
  }

  // Foto (o cuadro de video) cubriendo la zona, con desplazamiento y zoom del usuario.
  function drawPhoto(ctx, img, rx, ry, rw, rh, p, zoom) {
    if (!img) {
      var g = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
      g.addColorStop(0, '#1b1b1b'); g.addColorStop(1, '#050505');
      ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
      ctx.fillStyle = '#3a3a3a'; ctx.font = '54px "Oswald"'; ctx.textAlign = 'center';
      ctx.fillText('ELIGE UNA FOTO', rx + rw / 2, ry + rh / 2); ctx.textAlign = 'left';
      return;
    }
    var d = dims(img); if (!d.w || !d.h) return;
    var s = Math.max(rw / d.w, rh / d.h) * (p && p.s ? p.s : 1) * (zoom || 1);
    var dw = d.w * s, dh = d.h * s;
    var dx = rx + (rw - dw) / 2 + (p ? p.x : 0), dy = ry + (rh - dh) / 2 + (p ? p.y : 0);
    ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
    return { x: dx, y: dy, w: dw, h: dh };
  }
  /* Filtros de blanco y negro (los más usados en fotografía). */
  var FILTERS = {
    clasico:   { label: 'Clásico',   f: 'grayscale(1) contrast(1.12)' },
    dramatico: { label: 'Dramático', f: 'grayscale(1) contrast(1.55) brightness(0.92)', vig: 0.55 },
    noir:      { label: 'Noir',      f: 'grayscale(1) contrast(2.1) brightness(0.82)', vig: 0.7 },
    mate:      { label: 'Mate',      f: 'grayscale(1) contrast(0.82) brightness(1.08)', matte: '#262626' },
    grano:     { label: 'Grano',     f: 'grayscale(1) contrast(1.28)', vig: 0.3, grain: 0.16 },
    // Filtros cinemáticos de color (botón COLOR)
    tealorange: { label: 'Teal & Orange', color: true, f: 'contrast(1.12) saturate(1.15)', tints: [['screen', '#00505c', .75], ['multiply', '#ffb27a', .45], ['soft-light', '#ff8a2a', .25]], vig: 0.35 },
    bleach:     { label: 'Bleach',        color: true, f: 'saturate(0.45) contrast(1.45) brightness(0.96)', vig: 0.45 },
    calido:     { label: 'Película',      color: true, f: 'sepia(0.25) saturate(1.2) contrast(1.08)', tints: [['soft-light', '#ffb066', .3]], matte: '#1c120a', grain: 0.08, vig: 0.3 },
    noche:      { label: 'Noche azul',    color: true, f: 'saturate(0.75) contrast(1.18) brightness(0.9)', tints: [['screen', '#0b1f55', .8], ['multiply', '#8aa6ff', .5]], vig: 0.55 },
    vintage:    { label: 'Vintage',       color: true, f: 'sepia(0.22) saturate(0.8) contrast(0.9) brightness(1.04)', tints: [['soft-light', '#e8c79a', .35]], matte: '#2b2622', grain: 0.12, vig: 0.25 }
  };
  var noise = null;
  function noiseCanvas() {
    if (noise || !api.makeCanvas) return noise;
    var c = api.makeCanvas(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(99);
    for (var i = 0; i < d.data.length; i += 4) { var v = Math.floor(r() * 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); noise = c; return noise;
  }
  function filterOf(bw) { return FILTERS[bw === true ? 'dramatico' : bw] || null; }
  // Aplica solo el efecto encima de una zona ya dibujada (viñeta, negros lavados, grano).
  function filterOverlay(ctx, F, rx, ry, rw, rh, t) {
    if (F.tints) F.tints.forEach(function (tt) { ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip(); ctx.globalCompositeOperation = tt[0]; ctx.globalAlpha = tt[2]; ctx.fillStyle = tt[1]; ctx.fillRect(rx, ry, rw, rh); ctx.restore(); });
    if (F.matte) { ctx.save(); ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = F.matte; ctx.fillRect(rx, ry, rw, rh); ctx.restore(); }
    if (F.vig) {
      var v = ctx.createRadialGradient(rx + rw / 2, ry + rh * 0.42, Math.min(rw, rh) * 0.3, rx + rw / 2, ry + rh / 2, Math.max(rw, rh) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,' + F.vig + ')');
      ctx.fillStyle = v; ctx.fillRect(rx, ry, rw, rh);
    }
    var n = F.grain && noiseCanvas();
    if (n) {
      ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
      ctx.globalAlpha = F.grain; ctx.globalCompositeOperation = 'overlay';
      var ox = t ? Math.floor((t * 977) % 256) : 0, oy2 = t ? Math.floor((t * 613) % 256) : 0; // el grano se mueve en video
      for (var yy = ry - oy2; yy < ry + rh; yy += 256) for (var xx = rx - ox; xx < rx + rw; xx += 256) ctx.drawImage(n, xx, yy);
      ctx.restore();
    }
  }
  var lastPhoto = null; // dónde quedó la foto (para el borde blanco al ajustarla)
  function drawBackground(ctx, assets, rx, ry, rw, rh, p, a, bw) {
    var F = filterOf(bw);
    ctx.save();
    if (F) ctx.filter = F.f;
    lastPhoto = drawPhoto(ctx, assets.photo, rx, ry, rw, rh, p, a ? a.zoom1 : 1) || null;
    if (a && assets.photo2 && a.mix > 0) {
      ctx.globalAlpha = Math.min(1, a.mix);
      drawPhoto(ctx, assets.photo2, rx, ry, rw, rh, p, a.zoom2);
    }
    ctx.restore();
    if (F && assets.photo) filterOverlay(ctx, F, rx, ry, rw, rh, a ? a.t : 0);
    if (a && a.fx && assets.photo) effect(ctx, a.fx, a.t, rx, ry, rw, rh); // efecto debajo del título
  }
  // Miniatura de un filtro para el selector.
  function thumb(ctx, img, w, h, bw) {
    ctx.save(); ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
    var F = filterOf(bw);
    if (F) ctx.filter = F.f;
    if (img) drawPhoto(ctx, img, 0, 0, w, h, null, 1);
    ctx.restore();
    if (F && img) filterOverlay(ctx, F, 0, 0, w, h, 0);
  }

  // Logo movible: lp = {dx, dy, s}; escala desde su centro. Devuelve el rectángulo que ocupa.
  function placeLogo(ctx, img, x, y, w, h, fallback, lp) {
    lp = lp || { dx: 0, dy: 0, s: 1 };
    var k = lp.s || 1, cx = x + w / 2 + (lp.dx || 0), cy = y + h / 2 + (lp.dy || 0);
    var nw = w * k, nh = h * k, nx = cx - nw / 2, ny = cy - nh / 2;
    if (img) { drawLogo(ctx, img, nx, ny, nw, nh, fallback); }
    else { ctx.save(); ctx.translate(nx, ny); ctx.scale(k, k); fallback(ctx, 0, 0, w, h); ctx.restore(); }
    return { x: nx, y: ny, w: nw, h: nh };
  }
  function drawLogo(ctx, img, x, y, w, h, fallback) {
    if (img) {
      var d = dims(img), s = Math.min(w / d.w, h / d.h), dw = d.w * s, dh = d.h * s;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      return;
    }
    fallback(ctx, x, y, w, h);
  }

  function tornEdge(ctx, yBase, amp, seed, toBottom, H) {
    var r = rng(seed), x = 0;
    ctx.beginPath();
    ctx.moveTo(0, toBottom ? H + 5 : -5);
    ctx.lineTo(0, yBase + (r() - .5) * amp);
    while (x < W) {
      x += 8 + r() * 26;
      ctx.lineTo(Math.min(x, W), yBase + (r() - .5) * amp + (r() < .12 ? (r() - .5) * amp * 1.6 : 0));
    }
    ctx.lineTo(W, toBottom ? H + 5 : -5);
    ctx.closePath(); ctx.fill();
  }

  function beginBlock(ctx, ax, ay, k, a) {
    ctx.save();
    if (a) ctx.translate(a.fx || 0, a.fy || 0); // flotar
    ctx.translate(ax, ay); ctx.scale(k, k); ctx.translate(-ax, -ay);
  }
  function scaleRect(r, ax, ay, k, a) {
    return { x: ax + (r.x - ax) * k + (a ? a.fx || 0 : 0), y: ay + (r.y - ay) * k + (a ? a.fy || 0 : 0), w: r.w * k, h: r.h * k };
  }

  /* ---------- Metal Morfosis ---------- */
  function logoMorfosisFallback(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = GREEN; ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.font = '74px "Anton"'; skewStroke(ctx, 'METAL', x + 70, y + 78); skewText(ctx, 'METAL', x + 70, y + 78);
    ctx.font = '86px "Anton"'; skewStroke(ctx, 'MORFOSIS', x + 10, y + 166); skewText(ctx, 'MORFOSIS', x + 10, y + 166);
    ctx.restore();
  }

  function renderMorfosis(ctx, st, assets, cfg, H, oy, reel, a, pos) {
    drawBackground(ctx, assets, 0, 0, W, H, pos.photo, a, st.bw);
    var x0 = (reel ? 80 : 108) + pos.title.dx, bottom = (reel ? 1385 : 1100 + oy) + pos.title.dy, tk = pos.title.s || 1;
    // Medir dónde empieza el título (etiqueta verde) para que el degradado termine ahí.
    var mh = fit(ctx, upper(st.headline || 'Escribe el titular'), 'Bebas Neue', 78, 50, 700, 4);
    var mt = fit(ctx, upper(st.name || 'Nombre'), 'Anton', 60, 36, 760, 1);
    var mH = mh.lines.length * mh.size * 1.05 + 48 - mh.size * 0.12 + mt.size * 1.43;
    var tTop = Math.max(0, bottom - mH * tk);
    // Degradado negro de abajo hacia arriba. Por defecto empieza donde empieza el título (lo sigue si se mueve);
    // con la línea del editor queda fijo (pos.grad) y con su jalador cambia la intensidad (pos.gi).
    if (pos.grad != null) tTop = Math.max(0, Math.min(H - 40, pos.grad));
    var gmx = gradMax(pos, reel ? .6 : .97); // en Reels, por defecto máximo 60% para que se vea la foto
    var g = ctx.createLinearGradient(0, tTop, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.35, 'rgba(0,0,0,' + (gmx * .76).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + gmx + ')');
    ctx.fillStyle = g; ctx.fillRect(0, tTop, W, H - tTop);
    var gradInfo = { y: tTop, gi: gmx, min: 0, max: H - 40 };
    var appear = a ? a.nameA : 1;
    beginBlock(ctx, x0, bottom, tk, a);
    var head = fit(ctx, upper(st.headline || 'Escribe el titular'), 'Bebas Neue', 78, 50, 700, 4);
    ctx.font = head.size + 'px "Bebas Neue"';
    var maxLW = 0; head.lines.forEach(function (l) { maxLW = Math.max(maxLW, ctx.measureText(l).width); });
    var padX = 31, padY = 24, lineH = head.size * 1.05;
    var boxW = maxLW + padX * 2, boxH = head.lines.length * lineH + padY * 2 - head.size * 0.12;
    var boxTop = bottom - boxH;
    ctx.save(); ctx.globalAlpha = appear;
    ctx.fillStyle = 'rgba(20,20,20,0.80)'; ctx.fillRect(x0, boxTop, boxW * (a ? Math.min(1, appear * 1.2) : 1), boxH);
    ctx.restore();
    var tp = typed(head.lines, a ? a.chars : null);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    tp.lines.forEach(function (l, i) { if (l) ctx.fillText(l, x0 + padX, boxTop + padY + head.size * 0.80 + i * lineH); });
    if (a && a.cursor) {
      var cl = tp.last, cw = ctx.measureText(tp.lines[cl] || '').width;
      ctx.fillStyle = GREEN; ctx.fillRect(x0 + padX + cw + 6, boxTop + padY + cl * lineH + head.size * 0.05, 8, head.size * 0.78);
    }

    var name = upper(st.name || 'Nombre');
    var tag = fit(ctx, name, 'Anton', 60, 36, 760, 1);
    ctx.font = tag.size + 'px "Anton"';
    var tw = ctx.measureText(tag.lines[0] || '').width, tagH = tag.size * 1.43, tagW = tw + 46;
    var tagTop = boxTop - tagH;
    ctx.save(); ctx.globalAlpha = appear; ctx.translate((1 - appear) * -60, 0);
    ctx.fillStyle = GREEN; ctx.fillRect(x0, tagTop, tagW, tagH);
    ctx.fillStyle = '#000'; skewText(ctx, tag.lines[0] || '', x0 + 23, tagTop + tagH * 0.5 + tag.size * 0.36);
    ctx.restore();
    ctx.restore();
    var titleRect = scaleRect({ x: x0, y: tagTop, w: Math.max(boxW, tagW), h: bottom - tagTop }, x0, bottom, tk, a);
    titleRect.grad = gradInfo;

    // Logo: en el post, como el ejemplo; en Reels, arriba a la izquierda (fuera de la zona del caption). Se puede mover.
    titleRect.logo = reel ? placeLogo(ctx, assets.logoMorfosis, 70, 290, 300, 150, logoMorfosisFallback, pos.logo)
      : placeLogo(ctx, assets.logoMorfosis, 120, 1220 + oy, 313, 157, logoMorfosisFallback, pos.logo);
    var cx = reel ? 840 : 925, tx = reel ? 760 : 838; var cyB = reel ? 1448 : 1320 + oy, tyB = reel ? 1466 : 1348 + oy;
    ctx.fillStyle = '#fff'; ctx.font = '47px "Oswald"'; ctx.textAlign = 'right';
    skewText(ctx, upper(cfg.morfosisCta || 'Sigue leyendo'), tx, tyB);
    ctx.textAlign = 'left';
    var cy = cyB + (a ? Math.sin((a.t || 0) * Math.PI * 2 / 1.2) * 6 : 0);
    ctx.fillStyle = GREEN; ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy - 25); ctx.lineTo(cx, cy + 23); ctx.moveTo(cx - 19, cy + 4); ctx.lineTo(cx, cy + 23); ctx.lineTo(cx + 19, cy + 4); ctx.stroke();
    return titleRect;
  }

  /* ---------- Metal Memes MX ---------- */
  function logoMemesFallback(ctx, x, y, w) {
    ctx.save(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    var cx = x + w / 2; ctx.font = '82px "Anton"';
    skewText(ctx, 'METAL', cx, y + 86); skewText(ctx, 'MEMES', cx, y + 170); skewText(ctx, 'MX', cx, y + 254);
    ctx.restore();
  }

  function renderMemes(ctx, st, assets, cfg, H, oy, reel, a, pos) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    // La foto llena todo; un degradado negro sube desde la franja roja y se desvanece donde empieza el nombre.
    drawBackground(ctx, assets, 0, 0, W, H, pos.photo, a, st.bw);
    var tk0 = pos.title.s || 1, base0 = 1199 + oy + pos.title.dy;
    var nm0 = fit(ctx, upper(st.name || 'Nombre'), 'Anton', 144, 70, reel ? 560 : 690, 1);
    var tTop = Math.max(0, base0 - nm0.size * 0.9 * tk0), barTop = 1376 + oy;
    if (pos.grad != null) tTop = Math.max(0, Math.min(barTop - 40, pos.grad));
    var gm = gradMax(pos, reel ? .6 : .95); // en Reels, por defecto máximo 60%
    var gradInfo = { y: tTop, gi: gm, min: 0, max: barTop - 40 };
    if (tTop < barTop) {
      var g = ctx.createLinearGradient(0, tTop, 0, barTop);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.55, 'rgba(0,0,0,' + (gm * .63).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + gm + ')');
      ctx.fillStyle = g; ctx.fillRect(0, tTop, W, barTop - tTop);
    }
    ctx.fillStyle = 'rgba(0,0,0,' + gm + ')'; ctx.fillRect(0, barTop, W, H - barTop);
    ctx.fillStyle = '#000';
    tornEdge(ctx, 18, 22, 7, false, H);

    var logoRect = placeLogo(ctx, assets.logoMemes, reel ? 80 : 106, 1165 + oy, 153, 153, logoMemesFallback, pos.logo);

    var cx = (reel ? 580 : 610) + pos.title.dx, base = 1199 + oy + pos.title.dy, tk = pos.title.s || 1;
    var appear = a ? a.nameA : 1;
    beginBlock(ctx, cx, base, tk, a);
    var nm = fit(ctx, upper(st.name || 'Nombre'), 'Anton', 144, 70, reel ? 560 : 690, 1);
    ctx.font = nm.size + 'px "Anton"'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 18;
    ctx.save(); ctx.globalAlpha = appear; ctx.translate(0, (1 - appear) * 40);
    ctx.fillStyle = '#fff'; skewText(ctx, nm.lines[0] || '', cx, base);
    ctx.restore();
    var nameW = ctx.measureText(nm.lines[0] || '').width;
    var sub = fit(ctx, upper(st.headline || 'Escribe el titular'), 'Anton', 68, 44, reel ? 600 : 640, 2);
    ctx.font = sub.size + 'px "Anton"'; ctx.fillStyle = RED; ctx.textAlign = 'left';
    var subW = 0;
    sub.lines.forEach(function (l) { subW = Math.max(subW, ctx.measureText(l).width); });
    var tp = typed(sub.lines, a ? a.chars : null);
    // Cada renglón empieza donde quedará al final (centrado por su ancho completo).
    sub.lines.forEach(function (full, i) {
      var vis = tp.lines[i]; if (!vis) return;
      var fw = ctx.measureText(full).width, y = base + 10 + sub.size * 0.98 + i * sub.size * 1.12;
      skewText(ctx, vis, cx - fw / 2, y);
      if (a && a.cursor && i === tp.last) {
        var vw = ctx.measureText(vis).width;
        ctx.save(); ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.fillRect(cx - fw / 2 + vw + 6, y - sub.size * 0.74, 7, sub.size * 0.78); ctx.restore();
      }
    });
    ctx.restore();
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.textAlign = 'left';
    var bw = Math.max(nameW, subW) + 40;
    var titleRect = scaleRect({ x: cx - bw / 2, y: base - nm.size * 0.85, w: bw,
      h: nm.size * 0.85 + 10 + sub.size * 0.98 + (sub.lines.length - 1) * sub.size * 1.12 + sub.size * 0.2 }, cx, base, tk, a);

    titleRect.logo = logoRect; titleRect.grad = gradInfo;
    var by0 = 1376 + oy;
    ctx.fillStyle = BAR_RED; ctx.fillRect(0, by0, W, 64);
    var t1 = upper(cfg.memesBar1 || ''), t2 = upper(cfg.memesBar2 || '');
    ctx.font = '33px "Oswald"';
    var w1 = ctx.measureText(t1).width, w2 = ctx.measureText(t2).width, gap = 16, icon = 60;
    var total = w1 + (t2 ? gap + w2 : 0) + gap + icon, sx = (W - total) / 2, by = by0 + 44;
    ctx.fillStyle = '#fff'; skewText(ctx, t1, sx, by);
    if (t2) { ctx.fillStyle = '#000'; skewText(ctx, t2, sx + w1 + gap, by); ctx.fillRect(sx + w1 + gap - 6, by + 6, w2, 4); }
    var ix = sx + total - icon, iy = by0 + 13;
    ctx.fillStyle = '#000'; roundRect(ctx, ix, iy, icon, 38, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ix + 24, iy + 10); ctx.lineTo(ix + 24, iy + 28); ctx.lineTo(ix + 40, iy + 19); ctx.closePath(); ctx.fill();
    return titleRect;
  }

  // Intensidad del degradado: la que eligió el usuario (10% a 100%) o la de la plantilla.
  function gradMax(pos, def) { return pos.gi != null ? Math.max(0.1, Math.min(1, +pos.gi)) : def; }

  /* ---------- Collage (Metal Memes MX), 3:4 con 2 o 3 fotos ---------- */
  var GUT = 12;
  var COLLAGES = { '1': '1 foto', '3': '3 fotos', '2v': '2 arriba y abajo', '2h': '2 lado a lado' };
  // Con marco: orilla y separación blancas de 12 px. Sin marco: fotos pegadas de orilla a orilla.
  function collageSlots(kind, H, noFrame) {
    var G = noFrame ? 0 : GUT;
    if (kind === '1') return [{ x: G, y: G, w: W - 2 * G, h: H - 2 * G }];
    if (kind === '2v') { var h = Math.round((H - 3 * G) / 2); return [{ x: G, y: G, w: W - 2 * G, h: h }, { x: G, y: 2 * G + h, w: W - 2 * G, h: H - 3 * G - h }]; }
    if (kind === '2h') { var w = Math.round((W - 3 * G) / 2); return [{ x: G, y: G, w: w, h: H - 2 * G }, { x: 2 * G + w, y: G, w: W - 3 * G - w, h: H - 2 * G }]; }
    var th = Math.round((H - 3 * G) * 0.45), hw = Math.round((W - 3 * G) / 2);
    return [{ x: G, y: G, w: hw, h: th }, { x: 2 * G + hw, y: G, w: W - 3 * G - hw, h: th }, { x: G, y: 2 * G + th, w: W - 2 * G, h: H - 3 * G - th }];
  }
  /* v2.5 Tipografías de la carpeta de César (fonts-user.js): familia 'MNF_<id>'. Las que no traen acentos se dibujan sin ellos. */
  var USER_FONTS = (typeof window !== 'undefined' && window.MN_FONTS) || [];
  function fontInfo(id) { for (var i = 0; i < USER_FONTS.length; i++) if (USER_FONTS[i].id === id) return USER_FONTS[i]; return null; }
  function fontFamily(id) { return id && fontInfo(id) ? 'MNF_' + id : 'Anton'; }
  function fontText(id, txt) {
    var f = id && fontInfo(id);
    if (f && f.acentos === false) txt = txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (f && f.minusculas === false) txt = txt.toUpperCase();
    return txt;
  }
  function drawCollageTitle(ctx, text, fontId, cx, base, tk) {
    var fam = fontFamily(fontId), t = fit(ctx, fontText(fontId, upper(text)), fam, 120, 60, 1000, 3);
    beginBlock(ctx, cx, base, tk, null);
    ctx.font = t.size + 'px "' + fam + '"'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(8, t.size * 0.14); ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
    var lh = t.size * 1.05, n = t.lines.length, maxW = 0;
    t.lines.forEach(function (l, i) {
      var y = base - (n - 1 - i) * lh;
      ctx.strokeText(l, cx, y); ctx.fillText(l, cx, y);
      maxW = Math.max(maxW, ctx.measureText(l).width);
    });
    ctx.restore(); ctx.textAlign = 'left';
    return scaleRect({ x: cx - maxW / 2 - 20, y: base - (n - 1) * lh - t.size * 0.9, w: maxW + 40, h: (n - 1) * lh + t.size * 1.05 }, cx, base, tk, null);
  }
  function renderCollage(ctx, st, assets, cfg, H, pos) {
    var kind = COLLAGES[st.collage] ? st.collage : '3', noFrame = st.frame === false, slots = collageSlots(kind, H, noFrame), imgs = assets.collage || [];
    if (!pos.slots) pos.slots = [];
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    var photos = slots.map(function (r, i) {
      var p = pos.slots[i] || (pos.slots[i] = { x: 0, y: 0, s: 1 }), img = imgs[i];
      if (!img) {
        ctx.fillStyle = '#1c1c1c'; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = '#666'; ctx.font = '50px "Oswald"'; ctx.textAlign = 'center';
        ctx.fillText('AGREGA LA FOTO ' + (i + 1), r.x + r.w / 2, r.y + r.h / 2 + 18); ctx.textAlign = 'left';
        return null;
      }
      drawBackground(ctx, { photo: img }, r.x, r.y, r.w, r.h, p, null, st.bw);
      return lastPhoto;
    });
    // Logo en la esquina de la foto de abajo (lado a lado: arriba a la izquierda). Se mueve y cambia de tamaño.
    var ls = kind === '2h' || kind === '1' ? slots[0] : slots[slots.length - 1];  // una foto: arriba a la izquierda
    var logo = placeLogo(ctx, assets.logoMemes, ls.x + 30, ls.y + 30, 150, 150, logoMemesFallback, pos.logo);
    // Título blanco con borde negro, abajo al centro. Se mueve y cambia de tamaño. v2.5: cada título con su tipografía.
    var rect = drawCollageTitle(ctx, st.headline || 'Escribe el título', st.titleFont, W / 2 + pos.title.dx, H - (noFrame ? 0 : GUT) - 60 + pos.title.dy, pos.title.s || 1);
    // Títulos extra (botón "Agregar título"): cada uno se mueve, cambia de tamaño y se quita por separado.
    var extra = st.titles || [];
    if (!pos.titles) pos.titles = [];
    rect.titles = extra.map(function (tt, i) {
      var tp = pos.titles[i] || (pos.titles[i] = { dx: 0, dy: 0, s: 1 });
      return drawCollageTitle(ctx, tt.text || 'Título ' + (i + 2), tt.font, W / 2 + tp.dx, Math.round(H * 0.22) + i * 170 + tp.dy, tp.s || 1);
    });
    rect.logo = logo; rect.slots = slots; rect.photos = photos;
    return rect;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  /* ---------- v2.5 Conciertos ----------
     st.concert = { banda, gira, tag, boletera, promotor, fechas: [{ fecha:'YYYY-MM-DD', ciudad, lugar, puertas, hora }] }
     Morfosis: alineado a la izquierda, bloque de calendario verde. Memes: centrado tipo póster, franja roja. */
  var MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  var MES_L = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  var DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  function parseDay(f) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function dateBits(d) {
    var dt = parseDay(d.fecha), hr = d.puertas ? 'Puertas ' + d.puertas + ' h' : d.hora ? d.hora + ' h' : '';
    return { day: dt ? String(dt.getDate()) : '?', mon: dt ? MES[dt.getMonth()] : '', monLong: dt ? MES_L[dt.getMonth()] : '', dow: dt ? DOW[dt.getDay()] : '',
      city: upper(d.ciudad || ''), venue: d.lugar || '', hour: hr };
  }
  function shrink(ctx, text, fam, start, min, maxW) {
    var s = start; for (; s > min; s -= 2) { ctx.font = s + 'px "' + fam + '"'; if (ctx.measureText(text).width <= maxW) break; }
    ctx.font = s + 'px "' + fam + '"'; return s;
  }
  function appear(a, i) { return a ? Math.max(0, Math.min(1, (a.t - 0.9 - i * 0.45) / 0.35)) : 1; } // Reel: fechas una por una
  function concertShade(ctx, H, from) {
    var g = ctx.createLinearGradient(0, from, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.35, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0.97)');
    ctx.fillStyle = g; ctx.fillRect(0, from, W, H - from);
    var t = ctx.createLinearGradient(0, 0, 0, 260); t.addColorStop(0, 'rgba(0,0,0,0.7)'); t.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = t; ctx.fillRect(0, 0, W, 260);
  }
  function concertData(st) {
    var c = st.concert || {}, f = (c.fechas || []).filter(function (x) { return x && (x.fecha || x.ciudad); });
    if (!f.length) f = [{ fecha: '', ciudad: 'Ciudad', lugar: 'Lugar' }];
    return { band: upper(c.banda || 'Nombre de la banda'), sub: upper(c.gira || ''), tag: upper(c.tag || (f.length > 1 ? 'GIRA' : 'CONCIERTO')),
      tickets: upper(c.boletera || ''), promo: upper(c.promotor || ''), dates: f.slice(0, st.page === 'memes' ? 6 : 5).map(dateBits) };
  }

  function renderConcertMorfosis(ctx, st, assets, H, reel, a, pos) {
    var o = concertData(st), C = GREEN, ink = '#000', SK = -0.19;
    var sk = function (t, x, y) { ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, SK, 1, 0, 0); ctx.fillText(t, 0, 0); ctx.restore(); };
    drawBackground(ctx, assets, 0, 0, W, H, pos.photo, a, st.bw);
    var top = reel ? 270 : 60, bottom = reel ? H - 420 : H - 60, right = reel ? W - 170 : W - 64, L = 64;
    var blockH = o.dates.length > 1 ? 560 + o.dates.length * 92 : 760;
    concertShade(ctx, H, bottom - blockH - 120);
    var logo = placeLogo(ctx, assets.logoMorfosis, L - 10, top - 20, 250, 125, logoMorfosisFallback, pos.logo);
    // sello arriba a la derecha
    ctx.font = '40px "Anton"'; var tw = ctx.measureText(o.tag).width + 48;
    ctx.fillStyle = C; roundRect(ctx, right - tw, top + 6, tw, 64, 6); ctx.fill();
    ctx.fillStyle = ink; ctx.textBaseline = 'middle'; sk(o.tag, right - tw + 24, top + 40); ctx.textBaseline = 'alphabetic';
    // bloque inferior (se mueve y cambia de tamaño como el título)
    var k = pos.title.s || 1, ax = L + pos.title.dx, ay = bottom + pos.title.dy;
    beginBlock(ctx, L, bottom, 1, a); ctx.translate(pos.title.dx, pos.title.dy); ctx.translate(L, bottom); ctx.scale(k, k); ctx.translate(-L, -bottom);
    var y = bottom;
    if (o.tickets || o.promo) {
      var sh = o.promo && o.tickets ? 112 : 78;
      ctx.fillStyle = C; ctx.fillRect(L, y - sh, right - L, sh);
      ctx.fillStyle = '#000';
      if (o.tickets) { shrink(ctx, 'BOLETOS: ' + o.tickets, 'Anton', 44, 26, right - L - 60); sk('BOLETOS: ' + o.tickets, L + 26, y - sh + 56); }
      if (o.promo) { shrink(ctx, 'PRESENTA: ' + o.promo, 'Oswald', 30, 20, right - L - 56); ctx.fillText('PRESENTA: ' + o.promo, L + 28, o.tickets ? y - 18 : y - 26); }
      y -= sh + 34;
    }
    if (o.dates.length > 1) {
      for (var i = o.dates.length - 1; i >= 0; i--) {
        var d = o.dates[i], rowH = 78;
        ctx.save(); ctx.globalAlpha = appear(reel && a, i);
        ctx.fillStyle = C; ctx.fillRect(L, y - rowH, 190, rowH);
        ctx.fillStyle = ink; ctx.font = '54px "Anton"'; sk(d.day, L + 18, y - 16);
        ctx.font = '34px "Anton"'; sk(d.mon, L + 100, y - 20);
        ctx.fillStyle = '#fff'; shrink(ctx, d.city, 'Anton', 46, 28, right - L - 250); sk(d.city, L + 220, y - 30);
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '26px "Oswald"'; ctx.fillText(d.venue, L + 224, y - 2);
        ctx.restore();
        y -= rowH + 14;
      }
      y -= 20;
    } else {
      var d1 = o.dates[0], bh = 230;
      ctx.save(); ctx.globalAlpha = appear(reel && a, 0);
      ctx.fillStyle = C; ctx.fillRect(L, y - bh, 230, bh);
      ctx.fillStyle = ink; ctx.textAlign = 'center';
      ctx.font = '150px "Anton"'; ctx.fillText(d1.day, L + 115, y - 62);
      ctx.font = '50px "Anton"'; ctx.fillText(d1.mon, L + 115, y - 14);
      ctx.textAlign = 'left';
      var mw = right - L - 300;
      ctx.fillStyle = '#fff'; shrink(ctx, d1.city, 'Anton', 64, 34, mw); sk(d1.city, L + 266, y - 140);
      ctx.fillStyle = C; shrink(ctx, upper(d1.venue), 'Anton', 44, 26, mw); sk(upper(d1.venue), L + 266, y - 82);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '36px "Oswald"'; ctx.fillText(d1.hour, L + 268, y - 26);
      ctx.restore();
      y -= bh + 40;
    }
    if (o.sub) { ctx.fillStyle = C; shrink(ctx, o.sub, 'Anton', 56, 30, right - L - 30); sk(o.sub, L, y); y -= 74; }
    var f = fit(ctx, o.band, 'Anton', reel ? 150 : 170, 70, right - L - 30, 2);
    ctx.save(); ctx.globalAlpha = reel && a ? a.nameA : 1;
    ctx.font = f.size + 'px "Anton"'; ctx.fillStyle = '#fff';
    for (var j = f.lines.length - 1; j >= 0; j--) { sk(f.lines[j], L, y); y -= f.size * 0.98; }
    ctx.restore();
    ctx.restore();
    var topY = y + f.size * 0.1;
    var rect = scaleRect({ x: L - 10, y: topY, w: right - L + 20, h: bottom - topY }, L, bottom, k, a);
    rect.x += pos.title.dx; rect.y += pos.title.dy;
    rect.logo = logo; rect.photo = lastPhoto;
    return rect;
  }

  function renderConcertMemes(ctx, st, assets, H, reel, a, pos) {
    var o = concertData(st);
    drawBackground(ctx, assets, 0, 0, W, H, pos.photo, a, st.bw);
    var top = reel ? 270 : 50, bottom = reel ? H - 420 : H - 56, cx = reel ? (W - 150) / 2 : W / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, H);
    concertShade(ctx, H, H * 0.38);
    var logo = placeLogo(ctx, assets.logoMemes, cx - 95, top, 190, 190, logoMemesFallback, pos.logo);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.font = '38px "Oswald"'; ctx.fillText('— ' + o.tag + ' —', cx, logo.y + logo.h + 60);
    var k = pos.title.s || 1;
    beginBlock(ctx, cx, bottom, 1, a); ctx.translate(pos.title.dx, pos.title.dy); ctx.translate(cx, bottom); ctx.scale(k, k); ctx.translate(-cx, -bottom);
    var y = bottom, maxW = reel ? W - 230 : W - 100;
    if (o.tickets || o.promo) {
      var line = (o.tickets ? 'BOLETOS: ' + o.tickets : '') + (o.tickets && o.promo ? '   ·   ' : '') + (o.promo ? 'PRESENTA: ' + o.promo : '');
      ctx.fillStyle = '#fff'; ctx.fillRect(-400, y - 96, W + 800, 96);
      ctx.fillStyle = RED; shrink(ctx, line, 'Anton', 40, 22, maxW); ctx.fillText(line, cx, y - 34);
      y -= 96 + 36;
    }
    if (o.dates.length > 1) {
      for (var i = o.dates.length - 1; i >= 0; i--) {
        var d = o.dates[i], left = d.day + ' ' + d.mon, rt = d.city;
        ctx.save(); ctx.globalAlpha = appear(reel && a, i);
        var fs = shrink(ctx, left + '      ' + rt, 'Anton', 50, 28, maxW);
        var wl = ctx.measureText(left).width, wr = ctx.measureText(rt).width, gap = 40, tot = wl + gap + wr;
        ctx.textAlign = 'left';
        ctx.fillStyle = RED; ctx.fillText(left, cx - tot / 2, y);
        ctx.fillStyle = '#fff'; ctx.fillText(rt, cx - tot / 2 + wl + gap, y);
        ctx.textAlign = 'center'; ctx.restore();
        y -= Math.max(56, fs + 20);
      }
      y -= 10;
      ctx.fillStyle = RED; ctx.fillRect(cx - 60, y, 120, 6); y -= 40;
    } else {
      var d1 = o.dates[0];
      ctx.save(); ctx.globalAlpha = appear(reel && a, 0);
      var vl = [d1.venue, d1.hour].filter(Boolean).join(' · ');
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; shrink(ctx, vl, 'Oswald', 38, 22, maxW); ctx.fillText(vl, cx, y); y -= 40;
      ctx.fillStyle = RED; ctx.fillRect(-400, y - 130, W + 800, 130);
      var dt = d1.day + ' ' + d1.mon + '  ·  ' + d1.city, fs2 = shrink(ctx, dt, 'Anton', 96, 40, maxW);
      ctx.fillStyle = '#fff'; ctx.fillText(dt, cx, y - 65 + fs2 * 0.36);
      ctx.restore();
      y -= 130 + 50;
    }
    if (o.sub) { ctx.fillStyle = RED; shrink(ctx, o.sub, 'Anton', 50, 28, maxW); ctx.fillText(o.sub, cx, y); y -= 70; }
    var f = fit(ctx, o.band, 'Anton', reel ? 140 : 160, 70, reel ? W - 230 : W - 120, 2);
    ctx.save(); ctx.globalAlpha = reel && a ? a.nameA : 1;
    ctx.font = f.size + 'px "Anton"'; ctx.lineJoin = 'round';
    for (var j = f.lines.length - 1; j >= 0; j--) {
      ctx.lineWidth = 14; ctx.strokeStyle = '#000'; ctx.strokeText(f.lines[j], cx, y); ctx.fillStyle = '#fff'; ctx.fillText(f.lines[j], cx, y); y -= f.size * 0.98;
    }
    ctx.restore();
    ctx.restore(); ctx.textAlign = 'left';
    var topY = y + f.size * 0.1;
    var rect = scaleRect({ x: cx - maxW / 2, y: topY, w: maxW, h: bottom - topY }, cx, bottom, k, a);
    rect.x += pos.title.dx; rect.y += pos.title.dy;
    rect.logo = logo; rect.photo = lastPhoto;
    return rect;
  }

  /* ---------- v2.5 Calendario del mes (solo post) ----------
     st.month = { label: 'ENERO 2027', rows: [{ fecha, banda, ciudad, lugar }] } */
  function monthRows(st) {
    return ((st.month && st.month.rows) || []).map(function (r) {
      var b = dateBits(r); return { day: b.day, dow: b.dow, mon: b.mon, band: upper(r.banda || ''), place: [r.ciudad, r.lugar].filter(Boolean).join(' · ') };
    });
  }
  function grain(ctx, H) { for (var i = 0; i < 2500; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.02 + (i % 7) * 0.006) + ')'; ctx.fillRect((i * 733) % W, (i * 389) % H, 2, 2); } }
  function renderMonthMorfosis(ctx, st, assets, H, pos) {
    var L = 64, R = W - 64, C = GREEN, rows = monthRows(st).slice(0, 10), label = upper((st.month && st.month.label) || 'MES');
    var sk = function (t, x, y) { ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.19, 1, 0, 0); ctx.fillText(t, 0, 0); ctx.restore(); };
    ctx.fillStyle = '#060608'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W * 0.8, 120, 0, W * 0.8, 120, 900);
    g.addColorStop(0, C + '55'); g.addColorStop(1, C + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    grain(ctx, H);
    var logo = placeLogo(ctx, assets.logoMorfosis, R - 220, 46, 220, 110, logoMorfosisFallback, pos.logo);
    ctx.fillStyle = '#fff'; ctx.font = '70px "Anton"'; sk('CONCIERTOS', L, 140);
    ctx.fillStyle = C; shrink(ctx, label, 'Anton', 150, 80, R - L - 260); sk(label, L, 290);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '34px "Oswald"'; ctx.fillText('Metal en México · guarda la fecha', L + 4, 345);
    var y = 400, rowH = Math.min(118, (H - 150 - y) / Math.max(1, rows.length));
    if (!rows.length) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '40px "Oswald"'; ctx.fillText('Sin conciertos este mes', L, 480); }
    rows.forEach(function (r, i) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'; ctx.fillRect(L, y, R - L, rowH - 10);
      ctx.fillStyle = C; ctx.fillRect(L, y, 150, rowH - 10);
      ctx.fillStyle = '#000'; ctx.textAlign = 'center';
      ctx.font = Math.round(rowH * 0.52) + 'px "Anton"'; ctx.fillText(r.day, L + 75, y + rowH * 0.55);
      ctx.font = Math.round(rowH * 0.22) + 'px "Anton"'; ctx.fillText(r.dow, L + 75, y + rowH - 22);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff'; shrink(ctx, r.band, 'Anton', Math.round(rowH * 0.42), 24, R - L - 220); sk(r.band, L + 180, y + rowH * 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; shrink(ctx, r.place, 'Oswald', Math.round(rowH * 0.24), 18, R - L - 220); ctx.fillText(r.place, L + 182, y + rowH - 24);
      y += rowH;
    });
    ctx.fillStyle = C; ctx.fillRect(L, H - 118, R - L, 64);
    ctx.fillStyle = '#000'; ctx.font = '36px "Anton"'; sk('DESLIZA PARA VER CADA CONCIERTO', L + 24, H - 72);
    ctx.beginPath(); ctx.moveTo(R - 70, H - 106); ctx.lineTo(R - 30, H - 86); ctx.lineTo(R - 70, H - 66); ctx.closePath(); ctx.fill();
    return { x: -9999, y: -9999, w: 0, h: 0, logo: logo, month: true };
  }
  function renderMonthMemes(ctx, st, assets, H, pos) {
    var L = 64, R = W - 64, rows = monthRows(st).slice(0, 10), label = upper((st.month && st.month.label) || 'MES');
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, W, H); grain(ctx, H);
    var logo = placeLogo(ctx, assets.logoMemes, W / 2 - 80, 40, 160, 160, logoMemesFallback, pos.logo);
    ctx.textAlign = 'center';
    var y = 40 + 160 + 30;
    ctx.fillStyle = RED; ctx.fillRect(0, y, W, 150);
    ctx.fillStyle = '#fff'; ctx.font = '46px "Oswald"'; ctx.fillText('CONCIERTOS DE', W / 2, y + 52);
    shrink(ctx, label, 'Anton', 84, 50, W - 120); ctx.fillText(label, W / 2, y + 132);
    y += 190;
    var colW = (R - L - 24) / 2, nr = Math.max(1, Math.ceil(rows.length / 2)), cardH = Math.min(190, (H - 120 - y - (nr - 1) * 22) / nr);
    if (!rows.length) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '40px "Oswald"'; ctx.fillText('Sin conciertos este mes', W / 2, y + 80); }
    rows.forEach(function (r, i) {
      var col = i % 2, row = Math.floor(i / 2), x = L + col * (colW + 24), yy = y + row * (cardH + 22), hh = Math.min(62, cardH * 0.33);
      if (rows.length % 2 && i === rows.length - 1) x = L + (R - L - colW) / 2; // la última sola, al centro
      ctx.fillStyle = '#fff'; ctx.fillRect(x, yy, colW, cardH);
      ctx.fillStyle = RED; ctx.fillRect(x, yy, colW, hh);
      ctx.fillStyle = '#fff'; ctx.font = Math.round(hh * 0.65) + 'px "Anton"'; ctx.fillText(r.dow + ' ' + r.day + ' ' + r.mon, x + colW / 2, yy + hh * 0.74);
      ctx.fillStyle = '#000'; shrink(ctx, r.band, 'Anton', Math.round(cardH * 0.26), 22, colW - 30); ctx.fillText(r.band, x + colW / 2, yy + hh + (cardH - hh) * 0.5);
      ctx.fillStyle = '#444'; shrink(ctx, r.place, 'Oswald', Math.round(cardH * 0.14), 16, colW - 24); ctx.fillText(r.place, x + colW / 2, yy + cardH - (cardH - hh) * 0.18);
    });
    ctx.fillStyle = '#fff'; ctx.font = '36px "Oswald"'; ctx.fillText('Guarda este post y desliza para ver cada concierto', W / 2, H - 60);
    ctx.textAlign = 'left';
    return { x: -9999, y: -9999, w: 0, h: 0, logo: logo, month: true };
  }

  function newPos() { return { photo: { x: 0, y: 0, s: 1 }, title: { dx: 0, dy: 0, s: 1 }, logo: { dx: 0, dy: 0, s: 1 } }; }
  // Clave de posiciones según página y formato (post y Reel se acomodan por separado).
  // Alto del lienzo: Reel 9:16, post 4:5 (1080x1350) o 3:4 (1080x1440); el collage puede ser 3:4 o 4:5.
  var H_45 = 1350;
  function heightOf(st) { return st.format === 'reel' ? H_REEL : (st.format === 'post45' || (st.format === 'collage' && st.colRatio === '45')) ? H_45 : H_POST; }
  function posKey(st) { if (st.kind === 'concierto' || st.kind === 'mes') return st.kind + '_' + (st.format === 'reel' ? 'reel_' : st.format === 'post45' ? 'p45_' : '') + (st.page === 'memes' ? 'memes' : 'morfosis');
    return st.format === 'collage' ? 'collage' + (st.colRatio === '45' ? '45' : '') : st.format === 'post45' ? 'p45_' + (st.page === 'memes' ? 'memes' : 'morfosis') : (st.format === 'reel' ? 'reel_' : '') + (st.page === 'memes' ? 'memes' : 'morfosis'); }

  /* Animación del Reel en el segundo t: el nombre aparece, el titular se escribe y luego todo flota. */
  // El flotado se repite exactamente cada LOOP segundos (así el video puede repetir un ciclo ya creado).
  var LOOP = 5;
  function typingEnd(headline) { var len = String(headline || '').length, cps = 22; if (len / cps > 3.2) cps = len / 3.2; return 0.8 + len / cps; }
  function loopStart(headline) { return typingEnd(headline) + 1.3; }
  function anim(t, headline) {
    var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
    var len = String(headline || '').length;
    var start = 0.8, cps = 22;
    if (len / cps > 3.2) cps = len / 3.2;
    var end = start + len / cps;
    var typing = t >= start && t < end;
    var ramp = clamp((t - end + 0.4) / 1.2);
    return {
      t: t, nameA: clamp((t - 0.15) / 0.5),
      chars: t >= end ? Infinity : (t < start ? 0 : Math.floor((t - start) * cps)),
      cursor: typing || (t >= end && t < end + 1.2 && Math.floor(t * 3) % 2 === 0),
      fy: Math.sin(t * Math.PI * 2 / LOOP) * 10 * ramp, fx: Math.sin(t * Math.PI * 4 / LOOP) * 4 * ramp,
      zoom1: 1, zoom2: 1, mix: 0
    };
  }

  function render(ctx, st, assets, cfg, a) {
    var reel = st.format === 'reel', H = heightOf(st), oy = reel ? REEL_OY : (H === H_45 ? H_45 - H_POST : 0); // 4:5 sube todo 90 px
    var key = posKey(st);
    if (!st.pos[key]) st.pos[key] = newPos();
    if (!st.pos[key].logo) st.pos[key].logo = { dx: 0, dy: 0, s: 1 };
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    lastPhoto = null;
    var cp = st.page === 'memes';
    var rect = st.kind === 'concierto' && st.format !== 'collage' ? (cp ? renderConcertMemes : renderConcertMorfosis)(ctx, st, assets, H, reel, a, st.pos[key])
      : st.kind === 'mes' ? (cp ? renderMonthMemes : renderMonthMorfosis)(ctx, st, assets, H, st.pos[key])
      : st.format === 'collage' ? renderCollage(ctx, st, assets, cfg || {}, H, st.pos[key])
      : st.page === 'memes' ? renderMemes(ctx, st, assets, cfg || {}, H, oy, reel, a, st.pos[key])
      : renderMorfosis(ctx, st, assets, cfg || {}, H, oy, reel, a, st.pos[key]);
    if (rect && st.format !== 'collage' && !st.kind) rect.photo = lastPhoto;
    ctx.restore();
    return rect;
  }


  /* ---------- Efectos de video para Reels ----------
     Se aplican solo a la imagen de fondo (rx, ry, rw, rh), antes de dibujar título y logos. */
  var FX = { glitch: 'Glitch', ruido: 'Ruido', vhs: 'VHS', flash: 'Flash', temblor: 'Temblor' };
  var tmpA = null, tmpB = null, scan = null, grainFx = null;
  function tmp(which, w, h) {
    if (!api.makeCanvas) return null;
    var c = which === 'a' ? tmpA : tmpB;
    if (!c || c.width !== w || c.height !== h) { c = api.makeCanvas(w, h); if (which === 'a') tmpA = c; else tmpB = c; }
    return c;
  }
  function frac(v) { return v - Math.floor(v); }
  function grab(which, ctx, rx, ry, rw, rh) {
    var c = tmp(which, rw, rh); if (!c) return null;
    var x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, rw, rh); x.drawImage(ctx.canvas, rx, ry, rw, rh, 0, 0, rw, rh);
    return c;
  }
  function clipTo(ctx, rx, ry, rw, rh) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip(); }
  // Separa el canal rojo y lo corre dx píxeles (aberración de color).
  function rgbSplit(ctx, rx, ry, rw, rh, dx) {
    var a = grab('a', ctx, rx, ry, rw, rh), b = grab('b', ctx, rx, ry, rw, rh); if (!a || !b) return;
    var x = a.getContext('2d'), y = b.getContext('2d');
    x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ff0000'; x.fillRect(0, 0, rw, rh);
    y.globalCompositeOperation = 'multiply'; y.fillStyle = '#00ffff'; y.fillRect(0, 0, rw, rh);
    clipTo(ctx, rx, ry, rw, rh);
    ctx.fillStyle = '#000'; ctx.fillRect(rx, ry, rw, rh);
    ctx.drawImage(b, rx, ry);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(a, rx + dx, ry);
    ctx.restore();
  }
  function noiseTile() {
    if (grainFx || !api.makeCanvas) return grainFx;
    var c = api.makeCanvas(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(4242);
    for (var i = 0; i < d.data.length; i += 4) { var v = r() < 0.5 ? Math.floor(r() * 90) : 160 + Math.floor(r() * 95); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); grainFx = c; return c;
  }
  function effect(ctx, fx, t, rx, ry, rw, rh) {
    if (!fx || !FX[fx]) return;
    rx = Math.round(rx); ry = Math.round(ry); rw = Math.round(rw); rh = Math.round(rh);
    if (fx === 'glitch') {
      // Ráfagas cortas (unos 0.3 s cada 2.2 s).
      var k = Math.floor(t / 2.2), ph = t - k * 2.2;
      if ((k === 0 && ph < 1.2) || ph > 0.32) return;
      var r = rng(1000 + k * 7 + Math.floor(ph * 30));
      rgbSplit(ctx, rx, ry, rw, rh, 10 + Math.floor(r() * 26));
      var src = grab('a', ctx, rx, ry, rw, rh); if (!src) return;
      clipTo(ctx, rx, ry, rw, rh);
      var bands = 5 + Math.floor(r() * 6);
      for (var i = 0; i < bands; i++) {
        var by = Math.floor(r() * rh), bh = 12 + Math.floor(r() * 110), dx = Math.floor((r() - 0.5) * 160);
        ctx.drawImage(src, 0, by, rw, Math.min(bh, rh - by), rx + dx, ry + by, rw, Math.min(bh, rh - by));
      }
      ctx.globalAlpha = 0.5;
      for (var j = 0; j < 4; j++) {
        ctx.fillStyle = ['#8DFF1F', '#E3261F', '#ffffff', '#00e5ff'][j];
        ctx.fillRect(rx + Math.floor(r() * rw), ry + Math.floor(r() * rh), 40 + Math.floor(r() * 260), 4 + Math.floor(r() * 14));
      }
      ctx.restore();
    } else if (fx === 'ruido') {
      // Estática de TV que se mueve en cada cuadro, con líneas de interferencia ocasionales.
      var n = noiseTile(); if (!n) return;
      var r4 = rng(7000 + Math.floor(t * 24));
      clipTo(ctx, rx, ry, rw, rh);
      ctx.globalAlpha = 0.22; ctx.globalCompositeOperation = 'overlay';
      var ox = Math.floor(r4() * 256), oy = Math.floor(r4() * 256);
      for (var yy = ry - oy; yy < ry + rh; yy += 256) for (var xx = rx - ox; xx < rx + rw; xx += 256) ctx.drawImage(n, xx, yy);
      ctx.globalCompositeOperation = 'source-over';
      if (r4() < 0.35) {
        ctx.globalAlpha = 0.18;
        for (var m = 0; m < 3; m++) { ctx.fillStyle = r4() < 0.5 ? '#fff' : '#000'; ctx.fillRect(rx, ry + Math.floor(r4() * rh), rw, 2 + Math.floor(r4() * 8)); }
      }
      ctx.restore();
    } else if (fx === 'vhs') {
      rgbSplit(ctx, rx, ry, rw, rh, 4);
      if (!scan && api.makeCanvas) { scan = api.makeCanvas(4, 4); var sx = scan.getContext('2d'); sx.fillStyle = 'rgba(0,0,0,0.22)'; sx.fillRect(0, 0, 4, 2); }
      clipTo(ctx, rx, ry, rw, rh);
      if (scan) { ctx.fillStyle = ctx.createPattern(scan, 'repeat'); ctx.fillRect(rx, ry, rw, rh); }
      var band = ry + frac(t / 3.5) * (rh + 300) - 150; // franja de "tracking" que baja
      var g = ctx.createLinearGradient(0, band - 60, 0, band + 60);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(rx, band - 60, rw, 120);
      ctx.restore();
      var r2 = rng(5000 + Math.floor(t * 24));
      if (frac(t / 4.1) < 0.05) {
        var src2 = grab('a', ctx, rx, ry, rw, rh);
        if (src2) { var jy = Math.floor(r2() * rh), jh = Math.min(30 + Math.floor(r2() * 80), rh - jy); clipTo(ctx, rx, ry, rw, rh); ctx.drawImage(src2, 0, jy, rw, jh, rx + (r2() - .5) * 40, ry + jy, rw, jh); ctx.restore(); }
      }
    } else if (fx === 'flash') {
      var f = frac(t / 2.4), al = (f < 0.12 && t >= 1.2) ? (0.12 - f) / 0.12 * 0.55 : 0;
      if (al > 0) { clipTo(ctx, rx, ry, rw, rh); ctx.fillStyle = 'rgba(255,255,255,' + al.toFixed(3) + ')'; ctx.fillRect(rx, ry, rw, rh); ctx.restore(); }
    } else if (fx === 'temblor') {
      var q = frac(t / 1.9);
      if (q > 0.16 || t < 1.2) return;
      var r3 = rng(9000 + Math.floor(t * 30)), amp = 18 * (1 - q / 0.16);
      var src3 = grab('a', ctx, rx, ry, rw, rh); if (!src3) return;
      var sc = 1.04, dw = rw * sc, dh = rh * sc;
      clipTo(ctx, rx, ry, rw, rh);
      ctx.drawImage(src3, rx + (rw - dw) / 2 + (r3() - .5) * 2 * amp, ry + (rh - dh) / 2 + (r3() - .5) * 2 * amp, dw, dh);
      ctx.restore();
    }
  }

  var api = { setFonts: function (l) { USER_FONTS = l || []; }, fontFamily: fontFamily, dateBits: dateBits, MES_L: MES_L, DOW: DOW, W: W, H: H_POST, H_REEL: H_REEL, H_45: H_45, heightOf: heightOf, render: render, newPos: newPos, posKey: posKey, anim: anim, thumb: thumb, effect: effect, FX: FX,
    FILTERS: FILTERS, COLLAGES: COLLAGES, collageSlots: collageSlots, LOOP: LOOP, loopStart: loopStart, makeCanvas: typeof document !== 'undefined' ? function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; } : null };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MNRender = api;
})(this);
