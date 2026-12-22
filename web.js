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
  var VERSION = '2.3 web';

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
  function pickType() {
    var c = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    for (var i = 0; i < c.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i];
    return '';
  }
  function extOf(type) { return type.indexOf('mp4') >= 0 ? 'mp4' : 'webm'; }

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
    openImageSearch: function (q) { window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q), '_blank', 'noopener'); },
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

    /* Video del Reel: se graba el lienzo de la vista previa en tiempo real. */
    videoBegin: function () {
      var cv = document.getElementById('cv');
      recType = pickType();
      if (!cv.captureStream || !recType) return 'Este navegador no puede crear video. Actualiza iOS o usa Safari.';
      try {
        chunks = [];
        rec = new MediaRecorder(cv.captureStream(30), { mimeType: recType, videoBitsPerSecond: 8000000 });
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.start(1000);
        return 'ok';
      } catch (e) { rec = null; return 'No pude empezar el video: ' + e.message; }
    },
    videoLoop: function () { return 'no'; },
    videoFrame: function () { return rec ? 'ok' : 'sin grabación'; },
    videoEnd: function () {
      if (!rec) return 'sin grabación';
      var r = rec; rec = null;
      return new Promise(function (res) {
        r.onstop = function () {
          var name = 'reel-' + (++seq) + '.' + extOf(recType);
          videos[name] = new Blob(chunks, { type: recType.split(';')[0] }); chunks = [];
          res('ok:' + name);
        };
        r.stop();
      });
    },
    videoCancel: function () { if (rec) { try { rec.onstop = null; rec.stop(); } catch (e) {} rec = null; chunks = []; } },
    saveVideo: function (name, display) {
      var b = videos[name]; if (!b) return 'No encontré el video';
      var file = display.replace(/\.mp4$/, '.' + extOf(b.type));
      tapButton('Guardar el Reel', function () { shareFile(b, file); });
      return 'ok';
    },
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
