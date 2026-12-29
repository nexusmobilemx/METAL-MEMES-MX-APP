/* MMMX News, versión web (iPhone y navegador).
   Hace las veces del puente nativo de Android (window.Android) con lo que da el navegador:
   - Noticias, fotos de notas y fuentes En vivo pasan por un pequeño servicio en Supabase (mmmx-proxy),
     porque el navegador no deja leer otros sitios directo.
   - Los Reels se graban en tiempo real con MediaRecorder.
   - Compartir y guardar usan la hoja de compartir del teléfono. */
(function () {
  'use strict';
  var SUPA = 'https://igcwckojutmsamilsxsg.supabase.co';
  var KEY = 'sb_publishable_zculqofLqipRFoVu_T2URQ_KDGp7k-O';
  var PROXY = SUPA + '/functions/v1/mmmx-proxy';
  var VERSION = '2.7 web';

  function cb(id, ok, payload, meta) { setTimeout(function () { window.__nativeCb(id, ok, payload, meta || ''); }, 0); }
  function sameSupa(url) { return url.indexOf(SUPA + '/') === 0; }
  function blobToDataUrl(b) {
    return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); });
  }
  function b64ToBlob(b64, type) {
    var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type });
  }
  function copyText(t) {
    try { if (navigator.clipboard) return navigator.clipboard.writeText(t).catch(function () { fallbackCopy(t); }); } catch (e) {}
    fallbackCopy(t);
  }
  function fallbackCopy(t) {
    var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta);
  }
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  // Hoja de compartir con el archivo; si el navegador no la tiene, se descarga.
  function shareFile(blob, name, text) {
    var f = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      return navigator.share({ files: [f] }).then(function () { return 'ok'; }, function (e) { return e && e.name === 'AbortError' ? 'ok' : (download(blob, name), 'ok'); });
    }
    download(blob, name); return Promise.resolve('ok');
  }

  // Botón grande para compartir o guardar el video: el teléfono pide que sea un toque del usuario.
  function tapButton(label, fn) {
    var o = document.createElement('div'); o.className = 'web-tap';
    o.innerHTML = '<button class="web-tap-go"></button><button class="web-tap-x">Cancelar</button>';
    o.querySelector('.web-tap-go').textContent = label;
    o.querySelector('.web-tap-go').onclick = function () { o.remove(); fn(); };
    o.querySelector('.web-tap-x').onclick = function () { o.remove(); };
    document.body.appendChild(o);
  }

  var videos = {}, rec = null, chunks = [], recType = '', wake = null, seq = 0;
  var audioJob = null, actx = null, asrc = null; // v2.5: audio del Reel
  function pickType(withAudio) {
    var c = withAudio ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    for (var i = 0; i < c.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i];
    return '';
  }
  function extOf(type) { return type.indexOf('mp4') >= 0 ? 'mp4' : 'webm'; }

  function stopAudio() {
    try { if (asrc) asrc.stop(); } catch (e) {}
    try { if (actx) actx.close(); } catch (e) {}
    asrc = null; actx = null;
  }
  window.Android = {
    liveCapture: true,
    appVersion: function () { return VERSION; },
    httpGet: function (id, url, headersJson, mode) {
      var h = {}; try { h = JSON.parse(headersJson || '{}'); } catch (e) {}
      var req = sameSupa(url) ? fetch(url, { headers: h })
        : fetch(PROXY + '?url=' + encodeURIComponent(url) + (mode === 'image' ? '&mode=image' : ''), { headers: { apikey: KEY } });
      req.then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return mode === 'image' ? r.blob().then(blobToDataUrl) : r.text();
      }).then(function (p) { cb(id, true, p); }, function (e) { cb(id, false, e.message || 'error de red'); });
    },
    httpSend: function (id, method, url, headersJson, body) {
      var h = {}; try { h = JSON.parse(headersJson || '{}'); } catch (e) {}
      if (url.indexOf('https://') !== 0) { cb(id, false, 'solo https'); return; }
      fetch(url, { method: method, headers: h, body: method === 'GET' || method === 'DELETE' ? undefined : body })
        .then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 120)); return t; }); })
        .then(function (t) { cb(id, true, t); }, function (e) { cb(id, false, e.message); });
    },
    copy: function (t) { copyText(t); },
    openUrl: function (u) { window.open(u, '_blank', 'noopener'); },
    // Google Imágenes en otra pestaña: se guarda la foto y se elige desde la galería.
    openImageSearch: function (q, all) { window.open('https://www.google.com/search?tbm=isch&tbs=' + (all ? 'isz:l' : 'isz:l,iar:t') + '&q=' + encodeURIComponent(all ? q : q + ' HD'), '_blank', 'noopener'); }, // v2.7: verticales HD por defecto
    keepScreen: function (on) {
      try {
        if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }).catch(function () {});
        else if (!on && wake) { wake.release(); wake = null; }
      } catch (e) {}
    },
    share: function (b64, caption, name) {
      copyText(caption);
      shareFile(b64ToBlob(b64, 'image/jpeg'), name, caption);
      return 'ok';
    },
    saveImage: function (b64, name) { shareFile(b64ToBlob(b64, 'image/jpeg'), name); return 'ok'; },
    // v2.6: en la web no se puede escoger la app; siempre abre la hoja de compartir del teléfono.
    shareTo: function (b64, caption, name) { copyText(caption); shareFile(b64ToBlob(b64, 'image/jpeg'), name, caption); return 'ok'; },
    installed: function () { return ''; },
    isWeb: true,
    // v2.6: carrusel, varias imágenes juntas.
    shareImages: function (json, caption, prefix) {
      var list = JSON.parse(json), files = list.map(function (b, i) { return new File([b64ToBlob(b, 'image/jpeg')], prefix + '-' + (i + 1) + '.jpg', { type: 'image/jpeg' }); });
      if (caption) copyText(caption);
      if (navigator.canShare && navigator.canShare({ files: files })) navigator.share({ files: files }).catch(function (e) { if (!e || e.name !== 'AbortError') files.forEach(function (f) { download(f, f.name); }); });
      else files.forEach(function (f) { download(f, f.name); });
      return 'ok';
    },
    // v2.6: sube el póster de la carga manual a Supabase Storage.
    httpUpload: function (id, url, headersJson, b64, type) {
      var h = {}; try { h = JSON.parse(headersJson || '{}'); } catch (e) {}
      h['Content-Type'] = type;
      fetch(url, { method: 'POST', headers: h, body: b64ToBlob(b64, type) })
        .then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 120)); return t; }); })
        .then(function (t) { cb(id, true, t); }, function (e) { cb(id, false, e.message); });
    },

    /* Audio del Reel (v2.5): la app pasa el audio ya decodificado, el segundo donde empieza y cuánto dura. */
    audioTrack: function (buf, start, dur) { audioJob = buf ? { buf: buf, start: start || 0, dur: dur } : null; return 'ok'; },
    /* Video del Reel: se graba el lienzo de la vista previa en tiempo real. */
    videoBegin: function () {
      var cv = document.getElementById('cv'), job = audioJob; audioJob = null;
      recType = pickType(!!job);
      if (!cv.captureStream || !recType) return 'Este navegador no puede crear video. Actualiza iOS o usa Safari.';
      try {
        chunks = [];
        var stream = cv.captureStream(30);
        if (job) {
          var AC = window.AudioContext || window.webkitAudioContext;
          actx = new AC(); var dest = actx.createMediaStreamDestination(), g = actx.createGain();
          asrc = actx.createBufferSource(); asrc.buffer = job.buf; asrc.connect(g); g.connect(dest);
          var t0 = actx.currentTime + 0.05, fade = Math.min(2, job.dur / 4);
          g.gain.setValueAtTime(1, t0); g.gain.setValueAtTime(1, t0 + job.dur - fade); g.gain.linearRampToValueAtTime(0, t0 + job.dur);
          asrc.start(t0, job.start, job.dur);
          dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
        }
        rec = new MediaRecorder(stream, { mimeType: recType, videoBitsPerSecond: 8000000 });
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.start(1000);
        return 'ok';
      } catch (e) { rec = null; return 'No pude empezar el video: ' + e.message; }
    },
    videoLoop: function () { return 'no'; },
    videoFrame: function () { return rec ? 'ok' : 'sin grabación'; },
    videoEnd: function () {
      if (!rec) return 'sin grabación';
      var r = rec; rec = null; stopAudio();
      return new Promise(function (res) {
        r.onstop = function () {
          var name = 'reel-' + (++seq) + '.' + extOf(recType);
          videos[name] = new Blob(chunks, { type: recType.split(';')[0] }); chunks = [];
          res('ok:' + name);
        };
        r.stop();
      });
    },
    videoCancel: function () { stopAudio(); if (rec) { try { rec.onstop = null; rec.stop(); } catch (e) {} rec = null; chunks = []; } },
    saveVideo: function (name, display) {
      var b = videos[name]; if (!b) return 'No encontré el video';
      var file = display.replace(/\.mp4$/, '.' + extOf(b.type));
      tapButton('Guardar el Reel', function () { shareFile(b, file); });
      return 'ok';
    },
    shareVideoTo: function (name, caption) { return window.Android.shareVideo(name, caption); },
    shareVideo: function (name, caption) {
      var b = videos[name]; if (!b) return 'No encontré el video';
      tapButton('Compartir el Reel', function () { copyText(caption); shareFile(b, name, caption); });
      return 'ok';
    }
  };

  // Atrás del navegador o gesto de regresar: lo maneja la app como el botón Atrás de Android.
  history.replaceState({ mn: 1 }, '');
  history.pushState({ mn: 2 }, '');
  window.addEventListener('popstate', function () {
    if (window.mnBack) window.mnBack();
    history.pushState({ mn: 2 }, '');
  });
})();
