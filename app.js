/* Metal News: lógica de la app (lista, editor, buscador de imágenes, ajustes). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var A = window.Android || null; // puente nativo (en la app de Android)

  /* ---------- Ajustes ---------- */
  var DEFAULTS = {
    supaUrl: 'https://igcwckojutmsamilsxsg.supabase.co',
    supaKey: 'sb_publishable_zculqofLqipRFoVu_T2URQ_KDGp7k-O',
    table: 'metal_noticias',
    feeds: [
      ['Blabbermouth', 'https://blabbermouth.net/feed'],
      ['Loudwire', 'https://loudwire.com/feed/'],
      ['Metal Injection', 'https://metalinjection.net/feed'],
      ['Louder / Metal Hammer', 'https://www.loudersound.com/feeds.xml'],
      ['ThePRP', 'https://www.theprp.com/feed/'],
      ['Metal Storm', 'https://metalstorm.net/rss/news.xml'],
      ['MetalSucks', 'https://www.metalsucks.net/feed/'],
      ['Decibel', 'https://www.decibelmagazine.com/feed/'],
      ['MariskalRock', 'https://www.mariskalrock.com/feed/'],
      ['WARP.la', 'https://warp.la/feed/'],
      ['No Clean Singing', 'https://www.nocleansinging.com/feed/'],
      ['Angry Metal Guy', 'https://www.angrymetalguy.com/feed/'],
      ['Metal Underground', 'https://feeds.feedburner.com/metalunderground'],
      ['Black Metal Zine', 'https://blackmetalzine.com/feed/'],
      ['Death Metal Underground', 'https://www.deathmetal.org/feed/'],
      ['Metalcry', 'https://www.metalcry.com/feed/'],
      ['Track to Hell', 'https://tracktohell.com/feed/'],
      ['En Tijuana Hay Rock', 'https://entijuanahayrock.substack.com/feed'],
      ['El Cuartel del Metal', 'https://cuarteldelmetal.com/feed/'],
      ['El Club Del Rock', 'https://elclubdelrock.com/feed/'],
      ['Intense Metal', 'https://www.intensemetal.com.mx/noticias?format=rss']
    ],
    feedsV: 25,
    pubTable: 'metal_publicaciones',
    sigMorfosis: '#metalmorfosismx',
    sigMemes: 'Sigue nuestro canal de YouTube: Metal Memes MX\n\n#metalmemesmx',
    morfosisCta: 'Sigue leyendo',
    memesBar1: 'Sigue nuestro canal de YouTube:',
    memesBar2: 'Metal Memes MX',
    logoMorfosis: null,
    logoMemes: null
  };
  function loadCfg() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem('mn_cfg') || '{}'); } catch (e) {}
    var out = {};
    Object.keys(DEFAULTS).forEach(function (k) { out[k] = c[k] !== undefined ? c[k] : DEFAULTS[k]; });
    // v2.1: firmas de fábrica anteriores pasan a la nueva (solo el hashtag de la página).
    var OLD = ['Fuente: {fuente}\n\n#metal #rock #metalmorfosis #noticiasmetal #metalheads',
      'Fuente: {fuente}\n\nSigue nuestro canal de YouTube: Metal Memes MX\n\n#metalmemesmx #metal #rock #noticiasmetal'];
    // v2.4: el caption ya no lleva la línea de la fuente.
    OLD.push('Fuente: {fuente}\n\n#metalmorfosismx', 'Fuente: {fuente}\n\nSigue nuestro canal de YouTube: Metal Memes MX\n\n#metalmemesmx');
    if (out.sigMorfosis === OLD[0] || out.sigMorfosis === OLD[2]) out.sigMorfosis = DEFAULTS.sigMorfosis;
    if (out.sigMemes === OLD[1] || out.sigMemes === OLD[3]) out.sigMemes = DEFAULTS.sigMemes;
    // v2.3: se suman las fuentes nuevas (también en español) a la lista guardada, una sola vez.
    if ((c.feedsV || 0) < 25 && Array.isArray(out.feeds)) { // v2.3 y v2.4: fuentes nuevas
      var have = {}; out.feeds.forEach(function (f) { have[f[1]] = 1; });
      DEFAULTS.feeds.forEach(function (f) { if (!have[f[1]]) out.feeds.push(f); });
      out.feeds = out.feeds.filter(function (f) { return f[1] !== 'https://es.rollingstone.com/etiqueta/metal/feed/'; }); // no responde desde la web
      out.feedsV = 25;
    }
    return out;
  }
  var cfg = loadCfg();
  function saveCfg() { try { localStorage.setItem('mn_cfg', JSON.stringify(cfg)); } catch (e) { toast('No se pudo guardar: ' + e.message); } }
  var used = {};
  try { used = JSON.parse(localStorage.getItem('mn_used') || '{}'); } catch (e) {}
  function saveUsed() { try { localStorage.setItem('mn_used', JSON.stringify(used)); } catch (e) {} }
  function markUsed(key) { if (!key) return; used[key] = Date.now(); saveUsed(); }
  function unmarkUsed(key) { if (!key) return; delete used[key]; saveUsed(); }

  /* ---------- Usuarios (se elige una vez por teléfono) ---------- */
  var USERS = [['CÉSAR', 'CB'], ['LUIS', 'L'], ['EDGAR', 'E'], ['ANGEL', 'AN'], ['ARTURO', 'AR'], ['DIEGO', 'D']];
  var PAGE_NAME = { morfosis: 'Metal Morfosis', memes: 'Metal Memes MX' };
  var user = null;
  try { user = JSON.parse(localStorage.getItem('mn_user') || 'null'); } catch (e) {}
  function saveUser(u) { user = u; try { localStorage.setItem('mn_user', JSON.stringify(u)); } catch (e) {} }

  /* ---------- Marcas compartidas: quién publicó, en qué página y formato ---------- */
  var pubs = {}; // url -> [{usuario, inicial, pagina, formato, creado}]
  function isPub(url) { return !!(url && ((pubs[url] && pubs[url].length) || used[url])); }
  function fmtHour(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var t = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }), n = new Date();
    return d.toDateString() === n.toDateString() ? t : d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ' ' + t;
  }
  function pubLines(url) {
    return (pubs[url] || []).map(function (r) {
      return 'Publicada por ' + r.usuario + ' (' + r.inicial + ') en ' + (PAGE_NAME[r.pagina] || r.pagina) + ' · ' + (r.formato === 'reel' ? 'Reel' : 'Post') + (r.creado ? ' · ' + fmtHour(r.creado) : '');
    });
  }
  function supaHeaders() { return { apikey: cfg.supaKey, Accept: 'application/json' }; }
  function pubUrl() { return cfg.supaUrl.replace(/\/$/, '') + '/rest/v1/' + encodeURIComponent(cfg.pubTable || 'metal_publicaciones'); }
  function loadPubs() {
    return nget(pubUrl() + '?select=url,usuario,inicial,pagina,formato,creado&order=creado.desc&limit=1000', 'text', supaHeaders()).then(function (r) {
      var rows = JSON.parse(r.data); if (!Array.isArray(rows)) return;
      var m = {}; rows.forEach(function (x) { (m[x.url] = m[x.url] || []).push(x); }); pubs = m;
    }).catch(function () {});
  }
  function markPublished(url, page, format) {
    if (!url || !user) return Promise.resolve();
    var row = { url: url, usuario: user.name, inicial: user.ini, pagina: page, formato: format };
    markUsed(url);
    (pubs[url] = pubs[url] || []).unshift(Object.assign({ creado: new Date().toISOString() }, row));
    return nsend('POST', pubUrl(), Object.assign({ Prefer: 'return=minimal' }, supaHeaders()), JSON.stringify(row))
      .catch(function (e) { toast('La marca quedó solo en este teléfono: ' + e.message, 4000); });
  }
  function unmarkPublished(url) {
    if (!url) return Promise.resolve();
    unmarkUsed(url); delete pubs[url];
    return nsend('DELETE', pubUrl() + '?url=eq.' + encodeURIComponent(url), supaHeaders(), '')
      .catch(function (e) { toast('No pude quitar la marca para todos: ' + e.message, 4000); });
  }

  /* ---------- Puente nativo ---------- */
  var cbs = {}, cbSeq = 1;
  window.__nativeCb = function (id, ok, payload, meta) {
    var cb = cbs[id]; delete cbs[id];
    if (cb) ok ? cb.res({ data: payload, meta: meta }) : cb.rej(new Error(payload || 'Error de red'));
  };
  // POST / DELETE con JSON (marcas compartidas).
  function nsend(method, url, headers, body) {
    if (A && A.httpSend) return new Promise(function (res, rej) {
      var id = cbSeq++; cbs[id] = { res: res, rej: rej };
      A.httpSend(id, method, url, JSON.stringify(headers || {}), body || '');
    });
    return fetch(url, { method: method, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: body || undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  }
  // mode: 'text' o 'image' (la imagen vuelve como data URL JPEG, ya reducida)
  function nget(url, mode, headers) {
    if (A) return new Promise(function (res, rej) {
      var id = cbSeq++; cbs[id] = { res: res, rej: rej };
      A.httpGet(id, url, JSON.stringify(headers || {}), mode || 'text');
    });
    // Modo navegador (pruebas en computadora): fetch normal.
    return fetch(url, { headers: headers || {} }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (mode === 'image') return r.blob().then(function (b) {
        return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res({ data: fr.result }); }; fr.readAsDataURL(b); });
      });
      return r.text().then(function (t) { return { data: t }; });
    });
  }
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  /* ---------- Navegación ---------- */
  var stack = ['v-list'];
  function show(id) {
    if (id !== 'v-edit' && typeof stopLoop === 'function') stopLoop();
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === id); });
    if (stack[stack.length - 1] !== id) stack.push(id);
  }
  function back() {
    var sh = document.getElementById('sheet');
    if (sh && !sh.classList.contains('hidden')) { sh.classList.add('hidden'); return true; }
    if (stack.length <= 1) return false;
    if (exporting) return true; // no salir mientras se crea el video
    if (stack[stack.length - 1] === 'v-user' && !user) return true; // primero hay que elegir usuario
    if (stack[stack.length - 1] === 'v-edit' && typeof askPublished === 'function' && askPublished()) return true;
    var from = stack.pop(), id = stack[stack.length - 1];
    if (from === 'v-edit') stopLoop();
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === id); });
    if (id === 'v-list') { renderList(); if (typeof home !== 'undefined' && home === 'conc') renderConc(); }
    if (id === 'v-edit') startLoop();
    return true;
  }
  window.mnBack = function () { return back(); }; // lo llama el botón Atrás de Android

  /* ---------- Lista ---------- */
  var tab = 'dia', dayItems = [], liveItems = [], loading = false, showOld = false;
  function fmtDate(d) {
    if (!d) return '';
    var dt = new Date(d); if (isNaN(dt)) return '';
    var diff = (Date.now() - dt.getTime()) / 3600000;
    if (diff < 1) return 'hace minutos';
    if (diff < 24) return 'hace ' + Math.round(diff) + ' h';
    return dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Del día: solo hoy y ayer (por fecha de alta); las anteriores, con el botón del final.
  function isRecent(it) {
    var d = new Date(it.added || it.date); if (isNaN(d)) return true;
    var y = new Date(); y.setHours(0, 0, 0, 0); y.setDate(y.getDate() - 1);
    return d >= y;
  }
  var BLOCKED = ['summainferno.com', 'summa inferno'];
  function blockedSource(it) {
    var t = ((it.url || '') + ' ' + (it.source || '')).toLowerCase();
    return BLOCKED.some(function (b) { return t.indexOf(b) >= 0; });
  }
  function renderList() {
    // Medios que César pidió no usar (dic 22: Summa Inferno).
    var all = (tab === 'dia' ? dayItems : liveItems).filter(function (it) { return !blockedSource(it); }), el = $('#list');
    var old = tab === 'dia' ? all.filter(function (it) { return !isRecent(it); }) : [];
    var items = tab === 'dia' && !showOld ? all.filter(isRecent) : all;
    var blank = '<div class="card blank" data-blank="1"><div class="noimg plus">+</div><div class="tx"><div class="nm">Nota en blanco</div>' +
      '<div class="hd">Crea una publicación desde cero con tu propio nombre, título, caption y foto.</div></div></div>';
    var more = old.length ? '<button class="more" id="b-old">' + (showOld ? 'Ocultar anteriores' : 'Ver anteriores (' + old.length + ')') + '</button>' : '';
    el.innerHTML = blank + items.map(function (it, i) {
      var key = it.url, isUsed = isPub(key), lines = pubLines(key);
      return '<div class="card' + (isUsed ? ' used' : '') + '" data-i="' + i + '">' +
        (it.img ? '<img loading="lazy" src="' + esc(it.img) + '" onerror="this.outerHTML=\'<div class=noimg></div>\'">' : '<div class="noimg"></div>') +
        '<div class="tx"><div class="nm">' + esc(it.name || it.source) + '</div><div class="hd">' + esc(it.headline) + '</div>' +
        '<div class="mt">' + esc(it.source) + ' · ' + esc(fmtDate(it.date)) + '</div>' +
        lines.map(function (l) { return '<div class="pub">' + esc(l) + '</div>'; }).join('') + '</div>' +
        (isUsed ? '<span class="badge">Publicada</span>' : (tab === 'vivo' && !it.translated ? '<span class="badge en">Inglés</span>' : '')) + '</div>';
    }).join('') + more;
    if (tab === 'dia' && !items.length && old.length && !showOld) el.insertAdjacentHTML('beforeend', '<p class="empty">Todavía no hay noticias de hoy ni de ayer.</p>');
    $$('#list .card').forEach(function (c) {
      var it = c.dataset.blank ? null : items[+c.dataset.i], timer = null, long = false;
      c.onclick = function () { if (long) { long = false; return; } openEditor(it || blankItem()); };
      if (!it) return;
      // Mantener presionada: marcar o desmarcar como publicada.
      c.addEventListener('pointerdown', function () { long = false; timer = setTimeout(function () { long = true; usedSheet(it); }, 550); });
      ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(function (ev) {
        c.addEventListener(ev, function (e) { if (ev === 'pointermove' && e.movementX * e.movementX + e.movementY * e.movementY < 16) return; clearTimeout(timer); });
      });
      c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    var bo = $('#b-old'); if (bo) bo.onclick = function () { showOld = !showOld; renderList(); };
  }
  function blankItem() { return { blank: true, url: null, name: '', headline: '', caption: '', source: '', translated: true }; }
  // Hoja de opciones abajo: título y botones [{label, primary, fn}]; siempre trae Cancelar salvo noCancel.
  function showSheet(title, actions, noCancel) {
    var sh = $('#sheet'), box = $('#sheet-acts');
    $('#sheet-title').textContent = title;
    box.innerHTML = '';
    actions.forEach(function (a) {
      var b = document.createElement('button'); b.className = 'sheet-btn' + (a.primary ? ' primary' : '') + (a.cls ? ' ' + a.cls : '');
      if (a.icon) b.innerHTML = '<i>' + esc(a.icon) + '</i><span>' + esc(a.label) + '</span>'; else b.textContent = a.label;
      b.onclick = function () { sh.classList.add('hidden'); a.fn && a.fn(); }; box.appendChild(b);
    });
    $('#sheet-cancel').classList.toggle('hidden', !!noCancel);
    $('#sheet-cancel').onclick = function () { sh.classList.add('hidden'); };
    sh.classList.remove('hidden');
  }
  function usedSheet(it) {
    var name = it.name || it.source || 'Noticia';
    if (isPub(it.url)) {
      showSheet(name + ' · Publicada', [{ label: 'Marcar como no publicada', primary: true, fn: function () {
        unmarkPublished(it.url).then(function () { renderList(); }); renderList(); toast('Lista para publicarse otra vez'); } }]);
    } else {
      if (!user) { toast('Primero elige tu usuario'); return; }
      showSheet(name, ['morfosis', 'memes'].map(function (p) {
        return { label: 'Marcar como publicada en ' + PAGE_NAME[p], fn: function () { markPublished(it.url, p, 'post').then(function () { renderList(); }); renderList(); toast('Marcada como publicada'); } };
      }));
    }
  }
  function setMsg(t, err) { var m = $('#list-msg'); m.textContent = t || ''; m.classList.toggle('err', !!err); }

  function loadDay() {
    setMsg('Cargando noticias del día…');
    var u = cfg.supaUrl.replace(/\/$/, '') + '/rest/v1/' + encodeURIComponent(cfg.table) +
      '?select=*&order=fecha_publicacion.desc.nullslast,creado.desc&limit=80';
    return nget(u, 'text', { apikey: cfg.supaKey, Accept: 'application/json' }).then(function (r) {
      var rows = JSON.parse(r.data);
      if (!Array.isArray(rows)) throw new Error(rows && rows.message ? rows.message : 'Respuesta inesperada');
      dayItems = rows.map(function (x) {
        return { id: x.id, url: x.url, img: x.imagen_url, name: x.artista, headline: x.titular, caption: x.caption,
          source: x.fuente, date: x.fecha_publicacion || x.creado, added: x.creado, translated: true };
      });
      setMsg(dayItems.length ? '' : 'Todavía no hay noticias del día. Pídeselas a Claude o revisa la pestaña En vivo.');
      if (tab === 'dia') renderList();
    }).catch(function (e) { setMsg('No pude leer las noticias del día: ' + e.message, true); });
  }

  /* RSS "En vivo" */
  function firstAttr(node, sel, attr) {
    var all = node.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) if (all[i].nodeName.toLowerCase() === sel && all[i].getAttribute(attr)) return all[i].getAttribute(attr);
    return null;
  }
  function textOf(node, name) {
    var all = node.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) if (all[i].nodeName.toLowerCase() === name) return all[i].textContent;
    return '';
  }
  function absUrl(u, base) { try { return new URL(u, base).href; } catch (e) { return u; } }
  function guessName(title) {
    // Blabbermouth y otros escriben la banda en MAYÚSCULAS al inicio.
    var m = title.match(/^((?:[A-ZÁÉÍÓÚÜÑØÖÄ0-9][A-ZÁÉÍÓÚÜÑØÖÄ0-9'’.&!\-]*\s?){1,5})(?=[\s:’']|$)/);
    if (m && m[1].trim().length > 2 && m[1].trim() === m[1].trim().toUpperCase()) return m[1].trim().replace(/['’]S$/, '');
    var p = title.split(/\s[-–—:]\s|:\s/); // "Banda - Algo"
    if (p.length > 1 && p[0].length < 34) return p[0].trim();
    return '';
  }
  function parseFeed(xml, srcName, feedUrl) {
    var doc = new DOMParser().parseFromString(xml, 'text/xml');
    var items = Array.prototype.slice.call(doc.getElementsByTagName('item'));
    if (!items.length) items = Array.prototype.slice.call(doc.getElementsByTagName('entry'));
    // Fuentes en español (su canal dice language es-…): no llevan la marca Inglés.
    var langEl = doc.getElementsByTagName('language')[0], es = !!(langEl && /^\s*es/i.test(langEl.textContent || ''));
    return items.slice(0, 25).map(function (it) {
      var title = (textOf(it, 'title') || '').replace(/\s+/g, ' ').trim();
      var link = textOf(it, 'link').trim() || firstAttr(it, 'link', 'href') || '';
      var date = textOf(it, 'pubdate') || textOf(it, 'updated') || textOf(it, 'published') || textOf(it, 'dc:date');
      var img = firstAttr(it, 'media:content', 'url') || firstAttr(it, 'media:thumbnail', 'url') ||
        firstAttr(it, 'enclosure', 'url') || textOf(it, 'mi:image_url') || null;
      if (!img) {
        var html = textOf(it, 'content:encoded') + ' ' + textOf(it, 'description');
        var m = html.match(/data-image-url=["']([^"']+)/i) || html.match(/<img[^>]+src=["']([^"']+)/i);
        if (m) img = m[1];
      }
      if (img) img = absUrl(img.replace(/&amp;/g, '&'), feedUrl);
      return { url: link, img: img, name: guessName(title), headline: title, caption: '', source: srcName, date: date, translated: es, orig: title };
    }).filter(function (x) { return x.url && x.headline; });
  }
  function loadLive() {
    setMsg('Leyendo los sitios de noticias…');
    var feeds = cfg.feeds || [];
    var fails = [];
    return Promise.all(feeds.map(function (f) {
      return nget(f[1], 'text', { Accept: 'application/rss+xml, application/xml, text/xml' })
        .then(function (r) { return parseFeed(r.data, f[0], f[1]); })
        .catch(function () { fails.push(f[0]); return []; });
    })).then(function (lists) {
      var all = [].concat.apply([], lists), seen = {};
      all = all.filter(function (x) { if (seen[x.url]) return false; seen[x.url] = 1; return true; });
      all.sort(function (a, b) { return (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0); });
      liveItems = all.slice(0, 120);
      setMsg(fails.length ? 'No respondieron: ' + fails.join(', ') : '');
      if (tab === 'vivo') renderList();
    });
  }
  function refresh() {
    if (loading) return; loading = true;
    var p = Promise.all([tab === 'dia' ? loadDay() : loadLive(), loadPubs()]);
    p.then(function () { loading = false; renderList(); }, function () { loading = false; });
  }
  $$('.tab').forEach(function (b) {
    b.onclick = function () {
      tab = b.dataset.tab;
      $$('.tab').forEach(function (x) { x.classList.toggle('active', x === b); });
      setMsg(''); renderList();
      if ((tab === 'dia' && !dayItems.length) || (tab === 'vivo' && !liveItems.length)) refresh();
    };
  });
  $('#btn-refresh').onclick = function () { if (typeof home !== 'undefined' && home === 'conc') loadConcerts(); else refresh(); };

  /* ---------- Editor ---------- */
  var cv = $('#cv'), ctx = cv.getContext('2d');
  var st = null, assets = { photo: null, photo2: null, logoMorfosis: null, logoMemes: null }, titleRect = null, current = null;
  var media = [];          // fondos: [{kind:'img', img}] o [{kind:'video', el, url}]
  var ver = 0;             // sube con cada cambio del usuario (para no repetir la exportación)
  var lastExport = null;   // { ver, name }
  var exporting = false, loopOn = false, loopT0 = 0;

  function loadImg(src) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('Imagen no válida')); }; im.src = src; });
  }
  function loadLogos() {
    assets.logoMorfosis = null; assets.logoMemes = null;
    var ps = [], L = window.MN_LOGOS || {};
    var lm = cfg.logoMorfosis || L.morfosis, lx = cfg.logoMemes || L.memes; // logo propio de Ajustes o el de fábrica
    if (lm) ps.push(loadImg(lm).then(function (i) { assets.logoMorfosis = i; }).catch(function () {}));
    if (lx) ps.push(loadImg(lx).then(function (i) { assets.logoMemes = i; }).catch(function () {}));
    return Promise.all(ps);
  }
  function isReel() { return st && st.format === 'reel'; }
  function isKind(k) { return st && st.kind === k; }
  // En el Reel de concierto las fechas salen una por una: el ciclo que se repite empieza ya con todas a la vista.
  function animText() { return st.kind === 'concierto' ? new Array(61).join('·') : st.kind === 'mes' ? '' : st.headline; }
  function isCollage() { return st && st.format === 'collage'; }
  function posNow() { var k = MNRender.posKey(st); if (!st.pos[k]) st.pos[k] = MNRender.newPos(); return st.pos[k]; }
  function changed() { ver++; draw(); }

  /* Fondo según el tiempo del Reel: fotos con fundido y zoom lento, o el video. */
  var audio = null; // { buf, el, url, name, start } (v2.5)
  function audioDur() { return audio ? Math.max(1, Math.min(60, audio.buf.duration - audio.start)) : 0; }
  function reelDur() { return audio ? audioDur() : (st && st.reelSecs) || 30; }
  function bgAt(t, a) {
    assets.photo2 = null; a.mix = 0; a.zoom1 = 1; a.zoom2 = 1;
    if (!media.length) { assets.photo = null; return; }
    if (media[0].kind === 'video') { assets.photo = media[0].el; return; }
    var dur = reelDur(), n = media.length;
    // Una foto: acercamiento suave que se repite cada LOOP s (permite repetir el ciclo al crear el video).
    if (n === 1) { assets.photo = media[0].img; a.zoom1 = 1.025 + 0.025 * Math.sin(t * Math.PI * 2 / MNRender.LOOP); return; }
    var seg = dur / n, i = Math.min(n - 1, Math.floor(t / seg)), local = t - i * seg, fade = 0.6;
    assets.photo = media[i].img; a.zoom1 = 1 + 0.07 * (local / seg);
    if (i < n - 1 && local > seg - fade) {
      assets.photo2 = media[i + 1].img; a.mix = (local - (seg - fade)) / fade; a.zoom2 = 1 + 0.07 * ((local - seg) / seg);
    }
  }
  function staticBg() { // para el post (imagen fija)
    assets.photo2 = null;
    var m = media[0];
    assets.photo = m ? (m.kind === 'video' ? m.el : m.img) : null;
    if (st && st.kind === 'banda') assets.photo = bandImg();
    assets.collage = media.filter(function (x) { return x.kind === 'img'; }).map(function (x) { return x.img; });
  }

  // v2.6: marco del elemento elegido (antes: borde de la foto mientras se movía).
  function photoEdge() { selFrame(); renderSelBar(); }
  /* Línea del degradado (solo en la vista previa, no sale al exportar).
     Arriba/abajo marca hasta dónde llega; el círculo se desliza a los lados para la intensidad (10% a 100%). */
  var GX0 = 90, GX1 = 990, GR = 62;
  function gradHandleX(gi) { return GX0 + (GX1 - GX0) * (Math.max(0.1, Math.min(1, gi)) - 0.1) / 0.9; }
  function gradLine() {
    var g = titleRect && titleRect.grad; if (!g || isCollage()) return;
    var y = g.y, hx = gradHandleX(g.gi);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6;
    ctx.lineWidth = 7; ctx.strokeStyle = '#8DFF1F'; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(hx, y); ctx.stroke();
    ctx.setLineDash([26, 18]); ctx.strokeStyle = 'rgba(141,255,31,.6)';
    ctx.beginPath(); ctx.moveTo(hx, y); ctx.lineTo(MNRender.W, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#8DFF1F'; ctx.beginPath(); ctx.arc(hx, y, GR, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#000'; ctx.font = '40px "Oswald"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(Math.round(g.gi * 100) + '%', hx, y + 2);
    ctx.fillStyle = '#8DFF1F';
    function tri(a, b, c, d, e, f) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.fill(); }
    tri(hx, y - GR - 34, hx - 16, y - GR - 10, hx + 16, y - GR - 10); tri(hx, y + GR + 34, hx - 16, y + GR + 10, hx + 16, y + GR + 10);
    tri(hx - GR - 34, y, hx - GR - 10, y - 16, hx - GR - 10, y + 16); tri(hx + GR + 34, y, hx + GR + 10, y - 16, hx + GR + 10, y + 16);
    ctx.restore();
  }
  var drawQueued = false;
  function draw() {
    if (!st || loopOn || exporting) return; // en Reel el ciclo de animación ya dibuja
    if (drawQueued) return; drawQueued = true;
    requestAnimationFrame(function () { drawQueued = false; if (st && !loopOn && !exporting) { staticBg(); titleRect = MNRender.render(ctx, st, assets, cfg); photoEdge(); gradLine(); } });
  }
  function frame() {
    if (!loopOn) return;
    var dur = reelDur(), t = Math.max(0, ((performance.now() - loopT0) / 1000) % dur);
    var a = MNRender.anim(t, animText()); a.fx = st.fx;
    bgAt(t, a);
    titleRect = MNRender.render(ctx, st, assets, cfg, a); photoEdge(); gradLine();
    if (audio && audio.el) { var want = audio.start + t; if (Math.abs(audio.el.currentTime - want) > 0.35) audio.el.currentTime = want; audio.el.volume = Math.max(0, Math.min(1, (dur - t) / Math.min(2, dur / 4))); }
    requestAnimationFrame(frame);
  }
  function startLoop() {
    if (loopOn || !isReel() || exporting || !$('#v-edit').classList.contains('active')) return;
    loopOn = true; loopT0 = performance.now();
    var v = media[0] && media[0].kind === 'video' ? media[0].el : null;
    if (v) { v.currentTime = 0; v.play().catch(function () {}); }
    if (audio && audio.el) { audio.el.currentTime = audio.start; audio.el.play().catch(function () {}); }
    requestAnimationFrame(frame);
  }
  function stopLoop() {
    loopOn = false;
    var v = media[0] && media[0].kind === 'video' ? media[0].el : null;
    if (v) v.pause();
    if (audio && audio.el) audio.el.pause();
  }

  // Firma: la fuente y, en su propia línea después de un renglón vacío, la inicial de quien publica.
  function buildSig(sig) {
    var src = current && current.source ? current.source : '', ini = user ? user.ini : '';
    var lines = sig.split('\n'), idx = -1;
    for (var i = 0; i < lines.length; i++) if (lines[i].indexOf('{fuente}') >= 0) { idx = i; break; }
    if (idx >= 0) {
      if (src) { lines[idx] = lines[idx].replace(/\{fuente\}/g, src); if (ini) lines.splice(idx + 1, 0, '', ini); }
      else if (ini) lines[idx] = ini;
      else lines.splice(idx, 1);
    } else if (ini) lines.unshift(ini, '');
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // v2.6: el caption ya trae la firma en el mismo bloque (se puede editar ahí mismo).
  function finalCaption() { return $('#f-cap').value.trim(); }
  function updateSig() { applySig(); }
  function setPage(p) {
    if (isCollage() && p !== 'memes') { toast('El collage es de Metal Memes MX'); p = 'memes'; }
    st.page = p;
    $$('#seg-page button').forEach(function (b) { b.classList.toggle('on', b.dataset.page === p); });
    updateSig(); changed();
  }
  $$('#seg-page button').forEach(function (b) { b.onclick = function () { setPage(b.dataset.page); }; });

  function setFormat(f) {
    if (st.kind && f === 'collage') f = 'post';
    if ((st.kind === 'mes' || st.kind === 'banda') && f !== 'post') f = 'post';
    sel = null; selSig = '';
    st.format = f;
    $$('#seg-format button').forEach(function (b) { b.classList.toggle('on', b.dataset.format === f); });
    var col = f === 'collage';
    cv.height = MNRender.heightOf(st);
    $('.canvas-wrap').classList.toggle('reel', f === 'reel');
    $('#reel-media').classList.toggle('hidden', f !== 'reel' && !col);
    $('#reel-opts').classList.toggle('hidden', col); $('#col-box').classList.toggle('hidden', !col);
    $('#reel-dur').classList.toggle('hidden', col);
    $('#rm-title').textContent = col ? 'Fotos del collage (2 o 3)' : 'Fondo del Reel';
    $('#seg-page').classList.toggle('lock', col);
    var kd = !!st.kind;
    $('#lbl-name').classList.toggle('hidden', col || kd); $('#f-name').classList.toggle('hidden', col || kd);
    $('#lbl-head').classList.toggle('hidden', kd); $('#f-head').classList.toggle('hidden', kd);
    $('#lbl-head').textContent = col ? 'Título del collage' : 'Titular';
    $('#titles-box').classList.toggle('hidden', !col || kd); if (col && !kd) renderTitles();
    $('#conc-box').classList.toggle('hidden', st.kind !== 'concierto');
    $$('#seg-format button').forEach(function (b) {
      var fm = b.dataset.format;
      b.classList.toggle('hidden', (kd && fm === 'collage') || (st.kind === 'mes' && fm === 'reel') || (st.kind === 'banda' && fm !== 'post'));
    });
    if (col && st.page !== 'memes') setPage('memes');
    if (col) loadTitleFonts();
    markCollage();
    $('#b-photo-gallery').textContent = f === 'reel' || col ? 'Fotos de galería' : 'Mi galería';
    $('#b-video-gallery').classList.toggle('hidden', f !== 'reel');
    $('#b-save').textContent = f === 'reel' ? 'Guardar video' : 'Guardar';
    $('#b-share').textContent = 'Compartir';
    $('#slide-box').classList.toggle('hidden', st.kind !== 'banda'); if (st.kind === 'banda') renderSlides();
    $('#b-save').textContent = st.kind === 'banda' ? 'Guardar las 5' : f === 'reel' ? 'Guardar video' : 'Guardar';
    $('#hint').textContent = col
      ? 'Arrastra cada foto dentro de su recuadro; con dos dedos le haces zoom. El título y el logo se mueven y cambian de tamaño.'
      : (f === 'reel' ? 'La vista previa se repite como quedará el Reel. Arrastra el título, el logo o la foto; con dos dedos cambias tamaño o zoom.'
        : 'Arrastra el título, el logo o la foto. Con dos dedos cambias su tamaño o el zoom de la foto.') +
        ' La línea verde marca hasta dónde llega el degradado: súbela o bájala, y desliza el círculo a los lados para la intensidad. Toca dos veces el círculo para regresarlo como estaba.';
    if (st.kind === 'concierto') $('#hint').textContent = f === 'reel' ? 'La vista previa se repite como quedará el Reel: las fechas salen una por una. Arrastra el bloque de texto, el logo o la foto; con dos dedos cambias tamaño o zoom.'
      : 'Arrastra el bloque de texto, el logo o la foto. Con dos dedos cambias su tamaño o el zoom de la foto.';
    if (st.kind === 'concierto' || f !== 'collage') $('#hint').textContent = (f === 'reel' ? 'La vista previa se repite como quedará el Reel. ' : '') +
      'Toca un elemento (o su botón en EDITANDO) para elegirlo: queda con marco y solo él se mueve y cambia de tamaño con dos dedos. Toca Listo para soltarlo.' +
      (st.kind ? '' : ' La línea verde marca hasta dónde llega el degradado: súbela o bájala, y desliza el círculo a los lados para la intensidad.');
    if (f === 'collage') $('#hint').textContent = 'Toca una foto, el título o el logo para elegirlo; solo el elegido se mueve y cambia de tamaño. Recortar quita partes de la foto elegida.';
    if (st.kind === 'banda') $('#hint').textContent = 'Carrusel de 5 slides. Elige el slide arriba; cada uno puede llevar su foto (Mi galería o Buscar imágenes). La foto y el logo se eligen con un toque.';
    if (st.kind === 'mes') $('#hint').textContent = 'Calendario del mes. El logo se mueve y cambia de tamaño. Para cambiar los conciertos, regresa y elige otro mes.';
    renderMediaStrip(); showQuality(); markAudio();
    ver++;
    stopLoop();
    if (f === 'reel') startLoop(); else draw();
  }
  $$('#seg-format button').forEach(function (b) { b.onclick = function () { setFormat(b.dataset.format); }; });

  /* Collage: diseño de 3 fotos o 2 (arriba y abajo, o lado a lado). */
  function buildCollage() {
    var C = MNRender.COLLAGES;
    $('#col-row').innerHTML = Object.keys(C).map(function (k) { return '<button class="chip sm" data-col="' + k + '">' + C[k] + '</button>'; }).join('') +
      '<button class="chip sm frame" id="col-frame">Marco</button><button class="chip sm" id="col-ratio">4:5</button>';
    $('#col-ratio').onclick = function () { st.colRatio = st.colRatio === '45' ? '' : '45'; cv.height = MNRender.heightOf(st); markCollage(); changed(); }; // collage 3:4 o 4:5
    $('#col-frame').onclick = function () { st.frame = st.frame === false; markCollage(); changed(); }; // prende o apaga el marco blanco
    $$('#col-row .chip[data-col]').forEach(function (b) { b.onclick = function () { if (st.collage !== b.dataset.col) { st.collage = b.dataset.col; posNow().slots = []; } markCollage(); changed(); }; /* al cambiar los recuadros, las fotos vuelven a centrarse */ });
  }
  function markCollage() {
    if (!$('#col-row .chip')) buildCollage();
    $$('#col-row .chip[data-col]').forEach(function (b) { b.classList.toggle('on', b.dataset.col === (st.collage || '3')); });
    var rb = $('#col-ratio'); rb.classList.toggle('on', st.colRatio === '45'); rb.textContent = st.colRatio === '45' ? '4:5' : '3:4';
    var fb = $('#col-frame'); fb.classList.toggle('on', st.frame !== false); fb.textContent = st.frame === false ? 'Sin marco' : 'Marco';
  }

  /* Filtros: Color + 5 de blanco y negro, con miniaturas arriba de la imagen. */
  // Dos juegos de filtros: B/N y COLOR (cinemáticos). El botón elegido muestra los suyos; tocarlo otra vez los oculta.
  var fltMode = 'bn';
  function filterList(mode) {
    return [['', 'Color']].concat(Object.keys(MNRender.FILTERS).filter(function (k) { return !!MNRender.FILTERS[k].color === (mode === 'color'); })
      .map(function (k) { return [k, MNRender.FILTERS[k].label]; }));
  }
  function buildFilters() {
    var el = $('#filters');
    el.innerHTML = filterList(fltMode).map(function (f) {
      return '<button class="flt" data-f="' + f[0] + '"><canvas width="96" height="120"></canvas><span>' + f[1] + '</span></button>';
    }).join('');
    $$('#filters .flt').forEach(function (b) { b.onclick = function () { setBw(b.dataset.f); }; });
    $('#flt-toggle').classList.toggle('on', fltMode === 'bn' && !el.classList.contains('closed'));
    $('#flt-color').classList.toggle('on', fltMode === 'color' && !el.classList.contains('closed'));
  }
  function pickMode(mode) {
    var el = $('#filters');
    if (fltMode === mode && !el.classList.contains('closed')) el.classList.add('closed');
    else { fltMode = mode; el.classList.remove('closed'); }
    buildFilters(); if (st) filterThumbs();
  }
  $('#flt-toggle').onclick = function () { pickMode('bn'); };
  $('#flt-color').onclick = function () { pickMode('color'); };
  function filterThumbs() {
    var src = st && st.kind === 'banda' ? bandImg() : media[0] ? (media[0].kind === 'video' ? media[0].el : media[0].img) : null;
    $$('#filters .flt').forEach(function (b) {
      var c = b.querySelector('canvas'); MNRender.thumb(c.getContext('2d'), src, c.width, c.height, b.dataset.f);
      b.classList.toggle('on', (st.bw || '') === b.dataset.f);
    });
  }
  // v2.7: en el carrusel cada slide puede llevar su filtro; si no se elige, toma el del primero.
  function slideBwOf(n) { var b = st.slideBw || []; return b[n - 1] != null ? b[n - 1] : b[0] || ''; }
  function setBw(f) {
    st.bw = f || '';
    if (st.kind === 'banda' && st.slideBw) st.slideBw[(st.slide || 1) - 1] = st.bw;
    $$('#filters .flt').forEach(function (b) { b.classList.toggle('on', st.bw === b.dataset.f); });
    changed();
  }

  /* Opciones de Reel: duración y efecto de video (debajo del título) */
  function buildReelOptions() {
    $('#dur-row').innerHTML = [8, 15, 30].map(function (n) { return '<button class="chip sm" data-dur="' + n + '">' + n + ' s</button>'; }).join('');
    $('#fx-row').innerHTML = [['', 'Sin efecto']].concat(Object.keys(MNRender.FX).map(function (k) { return [k, MNRender.FX[k]]; }))
      .map(function (f) { return '<button class="chip sm" data-fx="' + f[0] + '">' + f[1] + '</button>'; }).join('');
    $$('#dur-row .chip').forEach(function (b) { b.onclick = function () { st.reelSecs = +b.dataset.dur; markReelOptions(); renderMediaStrip(); ver++; restartLoop(); }; });
    $$('#fx-row .chip').forEach(function (b) { b.onclick = function () { st.fx = b.dataset.fx; markReelOptions(); ver++; }; });
  }
  function markReelOptions() {
    $$('#dur-row .chip').forEach(function (b) { b.classList.toggle('on', +b.dataset.dur === st.reelSecs); });
    $$('#fx-row .chip').forEach(function (b) { b.classList.toggle('on', b.dataset.fx === (st.fx || '')); });
  }

  /* Calidad de la foto: compara su tamaño con el que necesita la plantilla. */
  function qualityOf(img) {
    if (!img) return null;
    var w = img.videoWidth || img.naturalWidth || img.width, h = img.videoHeight || img.naturalHeight || img.height;
    var needW = MNRender.W, needH = isCollage() ? MNRender.heightOf(st) * 0.55 : MNRender.heightOf(st); // en collage cada foto ocupa un recuadro
    var k = Math.max(needW / w, needH / h); // cuánto hay que agrandarla para cubrir
    return { w: w, h: h, level: k <= 1.05 ? 'alta' : (k <= 1.6 ? 'media' : 'baja') };
  }
  function showQuality() {
    var el = $('#q-badge'), m = isKind('banda') ? st.slideMedia[(st.slide || 1) - 1] : media[0], q = m ? qualityOf(m.kind === 'video' ? m.el : m.img) : null;
    if (!q) { el.classList.add('hidden'); return; }
    el.className = 'q-badge q-' + q.level;
    el.textContent = 'Calidad ' + q.level + ' · ' + q.w + '×' + q.h;
  }

  /* Fondos */
  function clearVideo() {
    media.forEach(function (m) { if (m.kind === 'video') { m.el.pause(); try { URL.revokeObjectURL(m.url); } catch (e) {} } });
  }
  function resetPhotoPos() { Object.keys(st.pos).forEach(function (k) { st.pos[k].photo = { x: 0, y: 0, s: 1 }; }); }
  // En post la imagen reemplaza el fondo; en Reel se agrega a la lista (hasta 8 fotos).
  function addImage(im) {
    var q = qualityOf(im);
    if (isKind('banda')) { // v2.6: cada slide del carrusel lleva su foto
      st.slideMedia[(st.slide || 1) - 1] = { kind: 'img', img: im }; posNow().photo = { x: 0, y: 0, s: 1 }; selSig = ''; showQuality(); changed();
      if (q && q.level === 'baja') toast('Esa foto es chica (' + q.w + '×' + q.h + ') y se verá borrosa.', 4000);
      return;
    }
    if (q && q.level === 'baja') toast('Esa foto es chica (' + q.w + '×' + q.h + ') y se verá borrosa. Busca una más grande.', 4500);
    if (isCollage()) {
      media = media.filter(function (m) { return m.kind === 'img'; });
      if (media.length >= 3) { toast('Máximo 3 fotos en el collage. Quita una para cambiarla.'); return; }
      media.push({ kind: 'img', img: im });
      if (media.length === 3) st.collage = '3';
      else if (media.length === 2 && !st.collage) st.collage = '3';
      markCollage();
    }
    else if (!isReel() || (media[0] && media[0].kind === 'video')) { clearVideo(); media = [{ kind: 'img', img: im }]; resetPhotoPos(); }
    else if (media.length >= 8) { toast('Máximo 8 fotos por Reel'); return; }
    else { if (!media.length) resetPhotoPos(); media.push({ kind: 'img', img: im }); }
    renderMediaStrip(); filterThumbs(); showQuality(); changed(); restartLoop();
  }
  function restartLoop() { if (isReel()) { stopLoop(); startLoop(); } }
  function renderMediaStrip() {
    var el = $('#media-list');
    if (!media.length) { el.innerHTML = '<span class="note">' + (isCollage() ? 'Agrega 2 o 3 fotos de tu galería o de la búsqueda.' : 'Sin fondo todavía. Agrega fotos o un video.') + '</span>'; return; }
    el.innerHTML = media.map(function (m, i) {
      var src = m.kind === 'video' ? '' : m.img.src;
      return '<div class="mthumb">' + (m.kind === 'video' ? '<div class="vbadge">VIDEO<br>' + Math.round(m.el.duration || 0) + ' s</div>' : '<img src="' + esc(src) + '">') +
        '<button data-rm="' + i + '" aria-label="Quitar">×</button></div>';
    }).join('');
    $$('#media-list [data-rm]').forEach(function (b) {
      b.onclick = function () {
        var i = +b.dataset.rm; if (media[i] && media[i].kind === 'video') clearVideo();
        media.splice(i, 1); renderMediaStrip(); filterThumbs(); showQuality(); changed(); restartLoop();
      };
    });
    $('#reel-dur').textContent = 'Duración: ' + Math.round(reelDur()) + ' s' + (audio ? ' (la da el audio)' : '');
  }

  function busy(on, txt) { var b = $('#cv-busy'); b.textContent = txt || 'Cargando foto…'; b.classList.toggle('hidden', !on); }
  // Avance grande mientras se crea el Reel: porcentaje, barra y tiempo aproximado que falta.
  function progress(i, total, t0) {
    var pct = total ? Math.min(99, Math.round(i * 100 / total)) : 0;
    var el = (Date.now() - t0) / 1000, left = i > 10 ? Math.max(0, Math.round(el / i * (total - i))) : null;
    expOverlay(true, pct, 'Creando el Reel', (left == null ? 'Calculando tiempo…' : 'Faltan unos ' + (left >= 60 ? Math.floor(left / 60) + ' min ' + (left % 60) + ' s' : left + ' s')) + ' · No cierres la app');
  }

  function setPhotoFromUrl(url) {
    busy(true);
    return nget(url, 'image').then(function (r) { return loadImg(r.data); }).then(function (im) {
      busy(false); addImage(im); return true;
    }).catch(function (e) { busy(false); throw e; });
  }
  function ogImage(pageUrl) {
    return nget(pageUrl, 'text').then(function (r) {
      var h = r.data;
      var m = h.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)/i) ||
        h.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i) ||
        h.match(/<meta[^>]+name=["']twitter:image["'][^>]*content=["']([^"']+)/i);
      if (!m) throw new Error('La nota no tiene foto principal');
      return absUrl(m[1].replace(/&amp;/g, '&'), pageUrl);
    });
  }
  function newsPhoto() {
    if (!current || !current.url) return;
    // Primero la foto grande de la nota (og:image); si falla, la de la lista.
    return ogImage(current.url).then(setPhotoFromUrl).catch(function () {
      if (current.img) return setPhotoFromUrl(current.img);
      throw new Error('sin foto');
    }).catch(function () { toast('No encontré la foto de la nota. Prueba Buscar imágenes.'); });
  }

  function openEditor(it) {
    current = it;
    clearVideo(); media = []; lastExport = null; ver++; $('#q-badge').classList.add('hidden');
    st = { page: st ? st.page : 'morfosis', format: st ? st.format : 'post', bw: st ? st.bw : '',
      reelSecs: st ? st.reelSecs || 30 : 30, fx: st ? st.fx || '' : '', collage: st ? st.collage || '3' : '3', frame: st ? st.frame !== false : true, colRatio: st ? st.colRatio || '' : '',
      name: it.name || '', headline: it.headline || '', pos: {},
      kind: it.kind || '', concert: it.concert ? JSON.parse(JSON.stringify(it.concert)) : null, month: it.month || null,
      titleFont: st ? st.titleFont || '' : '', titles: [], cstyle: st ? st.cstyle || 'poster' : 'poster',
      band: it.band || null, slide: 1, slideMedia: [null, null, null, null, null], slideBw: ['', null, null, null, null], sig: '' };
    if (st.kind === 'banda') st.bw = ''; // v2.7: el carrusel abre sin filtro
    sel = null; selSig = ''; bandBase = null;
    if (st.kind) st.name = it.kind === 'concierto' ? it.concert.banda || '' : it.kind === 'banda' ? it.name || '' : 'Conciertos ' + ((it.month && it.month.label) || '');
    $('#f-name').value = st.name; $('#f-head').value = st.headline; $('#f-cap').value = it.caption || '';
    applySig(); markBtn();
    $('#orig').textContent = it.translated ? '' : 'Esta noticia viene en inglés. Escribe el titular y el caption en español, o pídeselos a Claude.';
    $('#b-copy-orig').classList.toggle('hidden', it.translated);
    $('#b-photo-news').classList.toggle('hidden', !!it.blank || it.kind === 'mes' || (it.kind === 'concierto' && !it.img));
    $('#b-photo-news').textContent = it.kind === 'concierto' || it.kind === 'banda' ? 'Póster' : 'Foto de la nota';
    $('#b-open').classList.toggle('hidden', !!it.blank || !!it.kind && !it.link);
    $('#b-open').textContent = it.kind ? 'Ver liga del concierto' : 'Ver nota original';
    $('#b-copy-orig').classList.toggle('hidden', it.translated || !!it.kind);
    fillConcertBox(); loadCredLogos();
    usedBar();
    show('v-edit');
    $('.edit-scroll').scrollTop = 0;
    var F0 = st.bw && MNRender.FILTERS[st.bw]; fltMode = F0 && F0.color ? 'color' : 'bn'; $('#filters').classList.add('closed'); buildFilters(); // v2.7: filtros ocultos al abrir
    if (!$('#fx-row .chip')) buildReelOptions();
    setPage(st.page); setBw(st.bw); setFormat(st.format); filterThumbs(); markReelOptions();
    if (it.kind === 'mes') { /* sin foto */ }
    else if (it.kind === 'banda') { if (it.img) { busy(true); nget(it.img, 'image').then(function (r) { return loadImg(r.data); }).then(function (im) { busy(false); bandBase = { kind: 'img', img: im }; st.slideMedia = [0, 1, 2, 3, 4].map(function () { return { kind: 'img', img: im }; }); selSig = ''; showQuality(); changed(); }).catch(function () { busy(false); toast('No pude bajar el póster. Elige fotos de tu galería.', 4000); }); } }
    else if (it.kind === 'concierto') { if (it.img) setPhotoFromUrl(it.img).catch(function () { toast('No pude bajar el póster. Elige una foto de tu galería o de la búsqueda.', 4000); }); }
    else if (it.blank) { toast('Nota en blanco: escribe el texto y elige una foto de tu galería o de la búsqueda.', 4000); }
    else if (it.img && it.translated) setPhotoFromUrl(it.img).catch(function () { newsPhoto(); });
    else newsPhoto();
  }
  // Aviso en el editor si la noticia ya está marcada como publicada, con botón para desmarcar.
  function usedBar() {
    var on = !!(current && current.url && isPub(current.url));
    $('#used-bar').classList.toggle('hidden', !on);
    if (on) { var l = pubLines(current.url); $('#used-txt').textContent = l.length ? l.join(' / ') : 'Esta noticia está marcada como publicada.'; }
    if ($('#b-mark')) markBtn();
  }
  $('#b-unmark').onclick = function () { if (current) { unmarkPublished(current.url); usedBar(); toast('Lista para publicarse otra vez'); } };
  $('#f-name').oninput = function () { st.name = this.value; changed(); };
  $('#f-head').oninput = function () { st.headline = this.value; changed(); };
  $('#f-cap').oninput = function () { ver++; };
  $('#btn-back').onclick = function () { stopLoop(); back(); };
  $('#b-photo-news').onclick = function () { if (st && st.kind === 'banda') { if (bandBase) { st.slideMedia[(st.slide || 1) - 1] = { kind: 'img', img: bandBase.img }; posNow().photo = { x: 0, y: 0, s: 1 }; selSig = ''; changed(); } return; }
    if (st && st.kind === 'concierto') { if (current.img) setPhotoFromUrl(current.img).catch(function () { toast('No pude bajar el póster.'); }); } else newsPhoto(); };
  $('#b-reset').onclick = function () { st.pos[MNRender.posKey(st)] = MNRender.newPos(); changed(); };
  $('#b-open').onclick = function () { var u = current && (current.link || current.url); if (u && /^https?:/.test(u)) A ? A.openUrl(u) : window.open(u); };
  $('#b-copy-orig').onclick = function () { if (current) { copy(current.orig || current.headline); toast('Título original copiado'); } };
  function copy(t) { if (A) A.copy(t); else if (navigator.clipboard) navigator.clipboard.writeText(t); }

  // Galería del teléfono: fotos (varias en Reel) y video.
  $('#b-photo-gallery').onclick = function () { (isReel() || isCollage() ? $('#file-multi') : $('#file')).click(); };
  function readImages(files) {
    var list = Array.prototype.slice.call(files || []);
    list.reduce(function (p, f) {
      return p.then(function () {
        return new Promise(function (res) {
          var fr = new FileReader();
          fr.onload = function () { loadImg(fr.result).then(addImage).catch(function () {}).then(res); };
          fr.onerror = res; fr.readAsDataURL(f);
        });
      });
    }, Promise.resolve());
  }
  $('#file').onchange = function () { readImages(this.files); this.value = ''; };
  $('#file-multi').onchange = function () { readImages(this.files); this.value = ''; };
  $('#b-video-gallery').onclick = function () { $('#file-video').click(); };
  $('#file-video').onchange = function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    var url = URL.createObjectURL(f), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.loop = true; v.preload = 'auto'; v.setAttribute('playsinline', '');
    busy(true, 'Cargando video…');
    v.onloadeddata = function () {
      busy(false); clearVideo();
      media = [{ kind: 'video', el: v, url: url }]; resetPhotoPos();
      renderMediaStrip(); filterThumbs(); showQuality(); changed(); restartLoop();
    };
    v.onerror = function () { busy(false); toast('No pude abrir ese video. Prueba con otro (MP4).'); };
    v.src = url; v.load();
  };

  /* v2.6: elegir cada elemento con un toque (foto, título, logo, créditos); solo el elegido se mueve y cambia de tamaño.
     Con un elemento elegido, arrastrar o pellizcar en cualquier parte lo ajusta a él; un toque en otro elemento lo cambia;
     "Listo" lo suelta. Sin nada elegido, tocar y arrastrar un elemento lo elige de una vez. */
  var pts = {}, gesture = null, sel = null, tapCand = null;
  function toCanvas(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
  function inRect(t, p, m) { return t && p.x >= t.x - m && p.x <= t.x + t.w + m && p.y >= t.y - m && p.y <= t.y + t.h + m; }
  // v2.5: títulos extra del collage (el de encima gana). -1 = título principal, null = ninguno.
  function titleHit(p) {
    var ts = titleRect && titleRect.titles;
    if (ts) for (var i = ts.length - 1; i >= 0; i--) if (inRect(ts[i], p, 24)) return i;
    return titleRect && titleRect.x > -9000 && inRect(titleRect, p, 30) ? -1 : null;
  }
  function tp(pos, ti) {
    if (ti == null || ti < 0) return pos.title;
    if (!pos.titles) pos.titles = [];
    return pos.titles[ti] || (pos.titles[ti] = { dx: 0, dy: 0, s: 1 });
  }
  function lp(pos) { if (!pos.logo) pos.logo = { dx: 0, dy: 0, s: 1 }; return pos.logo; }
  // Collage: recuadro de foto bajo el dedo.
  function slotAt(p) {
    var sl = isCollage() && titleRect && titleRect.slots; if (!sl) return -1;
    for (var i = 0; i < sl.length; i++) if (inRect(sl[i], p, 6)) return i;
    return -1;
  }
  function sp(pos, i) { if (!pos.slots) pos.slots = []; if (!pos.slots[i]) pos.slots[i] = { x: 0, y: 0, s: 1 }; return pos.slots[i]; }
  // Línea del degradado: el círculo (arriba/abajo o a los lados) y la línea misma (solo arriba/abajo).
  function gradHit(p) {
    var g = !isCollage() && titleRect && titleRect.grad; if (!g) return null;
    if (Math.hypot(p.x - gradHandleX(g.gi), p.y - g.y) <= GR + 26) return 'handle';
    var dy = Math.abs(p.y - g.y);
    if (dy <= 14 || (dy <= 30 && titleHit(p) === null)) return 'line'; // encima del título, solo muy cerca de la línea
    return null;
  }
  function elRect(k) {
    var r = titleRect; if (!r || !k) return null;
    if (k === 'photo') return r.photo || null;
    if (k === 'title') return r.x > -9000 ? r : null;
    if (k === 'logo' || k === 'tk' || k === 'pr') return r[k] || null;
    if (/^t\d+$/.test(k)) return (r.titles && r.titles[+k.slice(1)]) || null;
    if (/^slot\d+$/.test(k)) return (r.slots && r.slots[+k.slice(4)]) || null;
    return null;
  }
  function elObj(k, pos) {
    if (k === 'photo') return { o: pos.photo, xk: 'x', yk: 'y', min: 0.5, max: 6 };
    if (k === 'title') return { o: pos.title, xk: 'dx', yk: 'dy', min: 0.4, max: 2.6 };
    if (k === 'logo') return { o: lp(pos), xk: 'dx', yk: 'dy', min: 0.3, max: 3 };
    if (k === 'tk' || k === 'pr') { if (!pos[k]) pos[k] = { dx: 0, dy: 0, s: 1 }; return { o: pos[k], xk: 'dx', yk: 'dy', min: 0.3, max: 3 }; }
    if (/^t\d+$/.test(k)) return { o: tp(pos, +k.slice(1)), xk: 'dx', yk: 'dy', min: 0.4, max: 2.6 };
    if (/^slot\d+$/.test(k)) return { o: sp(pos, +k.slice(4)), xk: 'x', yk: 'y', min: 0.5, max: 6 };
    return null;
  }
  function hitAt(p) {
    var r = titleRect; if (!r) return null;
    if (inRect(r.tk, p, 14)) return 'tk';
    if (inRect(r.pr, p, 14)) return 'pr';
    var ti = titleHit(p); if (ti !== null) return ti < 0 ? 'title' : 't' + ti;
    if (inRect(r.logo, p, 20)) return 'logo';
    var si = slotAt(p); if (si >= 0) return 'slot' + si;
    if (isCollage() || isKind('mes')) return null;
    return 'photo';
  }
  function setSel(k) { sel = k || null; renderSelBar(); draw(); }
  var lastHandleTap = 0;
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  cv.addEventListener('pointerdown', function (e) {
    if (!st || exporting) return;
    cv.setPointerCapture(e.pointerId);
    pts[e.pointerId] = toCanvas(e);
    var ids = Object.keys(pts), pos = posNow();
    if (ids.length === 1) {
      var p = pts[ids[0]], gh = gradHit(p), g = titleRect && titleRect.grad;
      if (gh === 'handle') {
        var now = Date.now();
        if (now - lastHandleTap < 380) { pos.grad = null; pos.gi = null; lastHandleTap = 0; gesture = null; toast('Degradado como estaba'); changed(); return; }
        lastHandleTap = now;
      }
      if (gh) { tapCand = null; gesture = { mode: 'grad', axis: gh === 'line' ? 'y' : null, sx: p.x, sy: p.y, oy: g.y, ogi: g.gi, min: g.min, max: g.max }; return; }
      var hk = hitAt(p);
      if (!sel && hk) { sel = hk; renderSelBar(); }
      tapCand = { k: hk, x: p.x, y: p.y, moved: false };
      var E = sel && elObj(sel, pos);
      gesture = E ? { mode: 'drag', sx: p.x, sy: p.y, ox: E.o[E.xk] || 0, oy: E.o[E.yk] || 0 } : null;
    } else if (ids.length === 2) {
      if (gesture && gesture.mode === 'grad') return;
      tapCand = null;
      var a = pts[ids[0]], b = pts[ids[1]], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (!sel) { var hk2 = hitAt(mid); if (hk2) { sel = hk2; renderSelBar(); } }
      var E2 = sel && elObj(sel, pos);
      gesture = E2 ? { mode: 'pinch', d: dist(a, b) || 1, s: E2.o.s || 1, ox: E2.o[E2.xk] || 0, oy: E2.o[E2.yk] || 0, cx: mid.x, cy: mid.y } : null;
    }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = toCanvas(e);
    var ids = Object.keys(pts), pos = posNow();
    if (tapCand && ids.length === 1 && dist(pts[ids[0]], tapCand) > 12) tapCand.moved = true;
    if (!gesture) return;
    if (gesture.mode === 'grad' && ids.length >= 1) {
      var gp = pts[ids[0]], ddx = gp.x - gesture.sx, ddy = gp.y - gesture.sy;
      if (!gesture.axis) { if (Math.abs(ddx) < 18 && Math.abs(ddy) < 18) return; gesture.axis = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y'; lastHandleTap = 0; }
      if (gesture.axis === 'y') pos.grad = Math.round(Math.max(gesture.min, Math.min(gesture.max, gesture.oy + ddy)));
      else pos.gi = Math.round(Math.max(0.1, Math.min(1, gesture.ogi + ddx * 0.9 / (GX1 - GX0))) * 100) / 100;
    } else if (gesture.mode === 'drag' && ids.length === 1) {
      var E = elObj(sel, pos); if (!E) return;
      var q = pts[ids[0]]; E.o[E.xk] = gesture.ox + q.x - gesture.sx; E.o[E.yk] = gesture.oy + q.y - gesture.sy;
    } else if (gesture.mode === 'pinch' && ids.length >= 2) {
      var E2 = elObj(sel, pos); if (!E2) return;
      var a = pts[ids[0]], b = pts[ids[1]];
      E2.o.s = Math.max(E2.min, Math.min(E2.max, gesture.s * dist(a, b) / gesture.d));
      E2.o[E2.xk] = gesture.ox + ((a.x + b.x) / 2 - gesture.cx); E2.o[E2.yk] = gesture.oy + ((a.y + b.y) / 2 - gesture.cy);
    }
    changed();
  });
  function up(e) {
    delete pts[e.pointerId];
    var ids = Object.keys(pts), pos = posNow();
    if (ids.length === 1) {
      var p = pts[ids[0]], E = sel && elObj(sel, pos);
      gesture = gesture && gesture.mode === 'grad' ? gesture : E ? { mode: 'drag', sx: p.x, sy: p.y, ox: E.o[E.xk] || 0, oy: E.o[E.yk] || 0 } : null;
    } else if (!ids.length) {
      if (tapCand && !tapCand.moved && tapCand.k !== sel) sel = tapCand.k; // un toque cambia el elemento elegido
      tapCand = null; gesture = null; renderSelBar(); changed();
    }
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  /* Marco del elemento elegido (solo en la vista previa) y botones de EDITANDO. */
  var SEL_COLOR = { photo: '#8DFF1F', slot: '#8DFF1F', title: '#ff2bd6', t: '#ff2bd6', logo: '#29d3ff', tk: '#ffd400', pr: '#ffd400' };
  function selKind(k) { return /^slot/.test(k) ? 'slot' : /^t\d/.test(k) ? 't' : k; }
  function selName(k) {
    if (k === 'photo') return isKind('concierto') && st.cstyle !== 'clasica' ? 'Póster' : 'Foto';
    if (k === 'title') return isKind('concierto') ? (st.cstyle === 'poster' ? 'Franja' : st.cstyle === 'minimal' ? 'Fecha' : 'Texto') : 'Título';
    if (k === 'logo') return 'Logo';
    if (k === 'tk') return 'Boletos';
    if (k === 'pr') return 'Presenta';
    if (/^t\d/.test(k)) return 'Título ' + (+k.slice(1) + 2);
    if (/^slot\d/.test(k)) return 'Foto ' + (+k.slice(4) + 1);
    return k;
  }
  function selFrame() {
    if (!sel) return;
    var r = elRect(sel); if (!r) return;
    var col = SEL_COLOR[selKind(sel)] || '#fff';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    var x = Math.max(4, r.x), y = Math.max(4, r.y), w = Math.min(cv.width - 4, r.x + r.w) - x, h = Math.min(cv.height - 4, r.y + r.h) - y;
    ctx.lineWidth = 6; ctx.strokeStyle = col; ctx.setLineDash([22, 14]); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8;
    ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    ctx.fillStyle = col; [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(function (c) { ctx.beginPath(); ctx.arc(c[0], c[1], 14, 0, 7); ctx.fill(); });
    ctx.shadowBlur = 0; ctx.font = '34px "Oswald"'; var t = selName(sel).toUpperCase(), tw = ctx.measureText(t).width;
    var ly = y > 60 ? y - 50 : y + 10; ctx.fillRect(x + 10, ly, tw + 28, 46); ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'; ctx.fillText(t, x + 24, ly + 24);
    ctx.restore();
  }
  var selSig = '';
  function selKeys() {
    var r = titleRect, out = []; if (!r) return out;
    if (isCollage()) { (r.slots || []).forEach(function (s, i) { if (media.filter(function (m) { return m.kind === 'img'; })[i]) out.push('slot' + i); }); }
    else if (!isKind('mes') && r.photo) out.push('photo');
    if (r.x > -9000) out.push('title');
    (r.titles || []).forEach(function (t, i) { out.push('t' + i); });
    if (r.logo) out.push('logo');
    if (r.tk) out.push('tk');
    if (r.pr) out.push('pr');
    return out;
  }
  function cropIndex() { // qué foto se recorta: la elegida
    if (!sel) return null;
    if (/^slot/.test(sel)) { var imgs = media.filter(function (m) { return m.kind === 'img'; }); return imgs[+sel.slice(4)] || null; }
    if (sel !== 'photo') return null;
    if (isKind('banda')) return st.slideMedia[(st.slide || 1) - 1] || bandBase;
    return media[0] && media[0].kind === 'img' ? media[0] : null;
  }
  function renderSelBar() {
    var keys = selKeys(); if (sel && keys.indexOf(sel) < 0 && elRect(sel) == null) sel = null;
    var sig = keys.join(',') + '|' + sel + '|' + !!cropIndex();
    if (sig === selSig) return; selSig = sig;
    $('#sel-chips').innerHTML = keys.map(function (k) { return '<button class="chip sm sel-' + selKind(k) + (k === sel ? ' on' : '') + '" data-sel="' + k + '">' + esc(selName(k)) + '</button>'; }).join('');
    $$('#sel-chips [data-sel]').forEach(function (b) { b.onclick = function () { setSel(b.dataset.sel === sel ? null : b.dataset.sel); }; });
    $('#sel-crop').classList.toggle('hidden', !cropIndex());
    $('#sel-enh').classList.toggle('hidden', !cropIndex());
    $('#sel-center').textContent = sel ? 'Centrar ' + selName(sel).toLowerCase() : 'Centrar';
    $('#sel-done').classList.toggle('hidden', !sel);
  }
  $('#sel-done').onclick = function () { setSel(null); };
  $('#sel-center').onclick = function () {
    var pos = posNow();
    if (!sel) { st.pos[MNRender.posKey(st)] = MNRender.newPos(); changed(); return; }
    var E = elObj(sel, pos); if (E) { E.o[E.xk] = 0; E.o[E.yk] = 0; E.o.s = 1; } changed();
  };
  $('#sel-crop').onclick = function () { var m = cropIndex(); if (m) openCrop(m); };

  /* v2.6: recortar la foto (Libre, 3:4, 4:5, 1:1, 9:16). El recorte reemplaza la foto; "Original" la regresa completa. */
  var crop = null, RATIOS = [['', 'Libre'], ['0.75', '3:4'], ['0.8', '4:5'], ['1', '1:1'], ['0.5625', '9:16']];
  function openCrop(m) {
    var img = m.orig || m.img, d = { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
    var r0 = m.crop ? Object.assign({}, m.crop) : { x: 0, y: 0, w: d.w, h: d.h };
    crop = { m: m, img: img, d: d, r: r0, ratio: m.cropRatio || '' };
    $('#crop').classList.remove('hidden');
    $('#crop-ratios').innerHTML = RATIOS.map(function (x) { return '<button class="chip sm" data-ratio="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    $$('#crop-ratios [data-ratio]').forEach(function (b) { b.onclick = function () { crop.ratio = b.dataset.ratio; fitRatio(); drawCrop(); }; });
    requestAnimationFrame(function () { sizeCrop(); drawCrop(); });
  }
  function sizeCrop() {
    var c = $('#crop-cv'), stage = $('.crop-stage'), sw = stage.clientWidth || 360, sh = stage.clientHeight || 480;
    var k = Math.min(sw / crop.d.w, sh / crop.d.h); crop.k = k;
    c.width = Math.round(crop.d.w * k); c.height = Math.round(crop.d.h * k); c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
  }
  function fitRatio() {
    var R = parseFloat(crop.ratio); if (!R) return;
    var r = crop.r, cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = r.w, h = w / R;
    if (h > r.h) { h = r.h; w = h * R; }
    if (w > crop.d.w) { w = crop.d.w; h = w / R; } if (h > crop.d.h) { h = crop.d.h; w = h * R; }
    crop.r = clampR({ x: cx - w / 2, y: cy - h / 2, w: w, h: h });
  }
  function clampR(r) { r.w = Math.max(40, Math.min(crop.d.w, r.w)); r.h = Math.max(40, Math.min(crop.d.h, r.h)); r.x = Math.max(0, Math.min(crop.d.w - r.w, r.x)); r.y = Math.max(0, Math.min(crop.d.h - r.h, r.y)); return r; }
  function drawCrop() {
    var c = $('#crop-cv'), x = c.getContext('2d'), k = crop.k, r = crop.r;
    x.clearRect(0, 0, c.width, c.height); x.drawImage(crop.img, 0, 0, c.width, c.height);
    x.fillStyle = 'rgba(0,0,0,0.6)';
    x.fillRect(0, 0, c.width, r.y * k); x.fillRect(0, (r.y + r.h) * k, c.width, c.height - (r.y + r.h) * k);
    x.fillRect(0, r.y * k, r.x * k, r.h * k); x.fillRect((r.x + r.w) * k, r.y * k, c.width - (r.x + r.w) * k, r.h * k);
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1;
    for (var i = 1; i < 3; i++) { x.beginPath(); x.moveTo((r.x + r.w * i / 3) * k, r.y * k); x.lineTo((r.x + r.w * i / 3) * k, (r.y + r.h) * k); x.moveTo(r.x * k, (r.y + r.h * i / 3) * k); x.lineTo((r.x + r.w) * k, (r.y + r.h * i / 3) * k); x.stroke(); }
    x.fillStyle = '#8DFF1F';
    var hs = 16; [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].forEach(function (p) { x.fillRect(p[0] * k - hs / 2, p[1] * k - hs / 2, hs, hs); });
    [[r.x + r.w / 2, r.y], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2], [r.x + r.w, r.y + r.h / 2]].forEach(function (p) { x.fillRect(p[0] * k - 12, p[1] * k - 4, 24, 8); });
    $$('#crop-ratios [data-ratio]').forEach(function (b) { b.classList.toggle('on', b.dataset.ratio === crop.ratio); });
  }
  (function cropGestures() {
    var c = $('#crop-cv'), g = null;
    function at(e) { var b = c.getBoundingClientRect(); return { x: (e.clientX - b.left) / crop.k, y: (e.clientY - b.top) / crop.k }; }
    c.addEventListener('pointerdown', function (e) {
      if (!crop) return; c.setPointerCapture(e.pointerId);
      var p = at(e), r = crop.r, m = 26 / crop.k, edge = '';
      if (Math.abs(p.y - r.y) < m) edge += 'n'; else if (Math.abs(p.y - (r.y + r.h)) < m) edge += 's';
      if (Math.abs(p.x - r.x) < m) edge += 'w'; else if (Math.abs(p.x - (r.x + r.w)) < m) edge += 'e';
      if (!edge && !(p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h)) return;
      g = { edge: edge, p: p, r: Object.assign({}, r) };
    });
    c.addEventListener('pointermove', function (e) {
      if (!g) return;
      var p = at(e), dx = p.x - g.p.x, dy = p.y - g.p.y, r = Object.assign({}, g.r), R = parseFloat(crop.ratio);
      if (!g.edge) { r.x += dx; r.y += dy; crop.r = clampR(r); drawCrop(); return; }
      if (g.edge.indexOf('w') >= 0) { r.x += dx; r.w -= dx; } if (g.edge.indexOf('e') >= 0) r.w += dx;
      if (g.edge.indexOf('n') >= 0) { r.y += dy; r.h -= dy; } if (g.edge.indexOf('s') >= 0) r.h += dy;
      if (R) { var nh = r.w / R; if (g.edge.indexOf('n') >= 0) r.y += r.h - nh; r.h = nh; if (g.edge === 'n' || g.edge === 's') { var nw = r.h * R; r.x += (r.w - nw) / 2; r.w = nw; } }
      if (r.x < 0) { r.w += r.x; r.x = 0; } if (r.y < 0) { r.h += r.y; r.y = 0; }
      if (r.x + r.w > crop.d.w) r.w = crop.d.w - r.x; if (r.y + r.h > crop.d.h) r.h = crop.d.h - r.y;
      if (r.w >= 40 && r.h >= 40) { crop.r = r; drawCrop(); }
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) { c.addEventListener(ev, function () { g = null; }); });
  })();
  function closeCrop() { $('#crop').classList.add('hidden'); crop = null; }
  $('#crop-cancel').onclick = closeCrop;
  $('#crop-orig').onclick = function () {
    var m = crop.m; if (m.orig) { m.img = m.orig; m.orig = null; } m.crop = null; m.cropRatio = '';
    closeCrop(); afterCrop(); toast('Foto completa otra vez');
  };
  $('#crop-apply').onclick = function () {
    var m = crop.m, r = crop.r, c = document.createElement('canvas');
    c.width = Math.round(r.w); c.height = Math.round(r.h);
    c.getContext('2d').drawImage(crop.img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    var orig = crop.img, rr = Object.assign({}, r), ratio = crop.ratio;
    closeCrop();
    loadImg(c.toDataURL('image/jpeg', 0.95)).then(function (im) { m.orig = orig; m.img = im; m.crop = rr; m.cropRatio = ratio; afterCrop(); toast('Foto recortada'); });
  };
  function afterCrop() { var pos = posNow(); if (sel === 'photo') pos.photo = { x: 0, y: 0, s: 1 }; else if (/^slot/.test(sel)) pos.slots[+sel.slice(4)] = { x: 0, y: 0, s: 1 }; renderMediaStrip(); showQuality(); filterThumbs(); selSig = ''; changed(); restartLoop(); }

  /* v2.7: Mejorar foto. Ampliar x2 con IA (modelo ESRGAN que corre en el teléfono, sin internet), Enfoque y Quitar ruido.
     El resultado reemplaza la foto elegida; "Original" regresa la foto como estaba antes de mejorarla. */
  var enh = null, aiP = null, AI_MAX = 1500;
  function loadAI() {
    if (aiP) return aiP;
    aiP = new Promise(function (res, rej) {
      if (window.tf) { res(); return; }
      var s = document.createElement('script'); s.src = 'ai/tf.min.js';
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('No pude cargar la IA')); };
      document.head.appendChild(s);
    }).then(function () { return window.tf.setBackend('webgl').catch(function () { return false; }); })
      .then(function (ok) { return ok ? true : window.tf.setBackend('cpu'); })
      .then(function () { return window.tf.ready(); })
      .then(function () { return window.tf.loadLayersModel('ai/esrgan-x2/model.json'); });
    aiP.catch(function () { aiP = null; });
    return aiP;
  }
  function imgWH(img) { return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height }; }
  function canvasOf(img, w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); return c; }
  // Amplía x2 por partes de 128 px (con 8 px de margen para que no se noten las uniones) para no pedir mucha memoria.
  function aiUpscale(src, onProg) {
    return loadAI().then(function (model) {
      var tf = window.tf, d = imgWH(src), out = document.createElement('canvas'); out.width = d.w * 2; out.height = d.h * 2;
      var ox = out.getContext('2d'), sx = canvasOf(src, d.w, d.h).getContext('2d'), T = 128, M = 8, tiles = [], i = 0;
      for (var y = 0; y < d.h; y += T) for (var x = 0; x < d.w; x += T) tiles.push([x, y]);
      return new Promise(function (res, rej) {
        function step() {
          if (enh && enh.cancelled) { rej(new Error('cancelado')); return; }
          if (i >= tiles.length) { res(out); return; }
          try {
            var x = tiles[i][0], y = tiles[i][1];
            var x0 = Math.max(0, x - M), y0 = Math.max(0, y - M), x1 = Math.min(d.w, x + T + M), y1 = Math.min(d.h, y + T + M);
            var id = sx.getImageData(x0, y0, x1 - x0, y1 - y0);
            var t = tf.tidy(function () { return model.predict(tf.browser.fromPixels(id).toFloat().expandDims(0)).squeeze().clipByValue(0, 255).toInt(); });
            tf.browser.toPixels(t).then(function (arr) {
              t.dispose();
              var tw = (x1 - x0) * 2, th = (y1 - y0) * 2, tc = document.createElement('canvas'); tc.width = tw; tc.height = th;
              tc.getContext('2d').putImageData(new ImageData(arr, tw, th), 0, 0);
              var cw = Math.min(T, d.w - x) * 2, ch = Math.min(T, d.h - y) * 2;
              ox.drawImage(tc, (x - x0) * 2, (y - y0) * 2, cw, ch, x * 2, y * 2, cw, ch);
              i++; if (onProg) onProg(i / tiles.length); setTimeout(step, 0);
            }).catch(rej);
          } catch (e) { rej(e); }
        }
        step();
      });
    });
  }
  // Desenfoque rápido (tres pasadas de caja) sobre los canales RGB; se usa para quitar ruido y para el enfoque.
  function boxBlur(src, w, h, r) {
    var a = new Float32Array(w * h * 3), b = new Float32Array(w * h * 3), i, x, y, c;
    for (i = 0, x = 0; i < src.length; i += 4, x += 3) { a[x] = src[i]; a[x + 1] = src[i + 1]; a[x + 2] = src[i + 2]; }
    r = Math.max(1, Math.round(r));
    for (var pass = 0; pass < 3; pass++) {
      for (y = 0; y < h; y++) for (c = 0; c < 3; c++) { // horizontal a -> b
        var row = y * w * 3, acc = 0, n = 2 * r + 1;
        for (x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x)) * 3 + c];
        for (x = 0; x < w; x++) {
          b[row + x * 3 + c] = acc / n;
          acc += a[row + Math.min(w - 1, x + r + 1) * 3 + c] - a[row + Math.max(0, x - r) * 3 + c];
        }
      }
      for (x = 0; x < w; x++) for (c = 0; c < 3; c++) { // vertical b -> a
        var acc2 = 0, n2 = 2 * r + 1;
        for (y = -r; y <= r; y++) acc2 += b[Math.min(h - 1, Math.max(0, y)) * w * 3 + x * 3 + c];
        for (y = 0; y < h; y++) {
          a[y * w * 3 + x * 3 + c] = acc2 / n2;
          acc2 += b[Math.min(h - 1, y + r + 1) * w * 3 + x * 3 + c] - b[Math.max(0, y - r) * w * 3 + x * 3 + c];
        }
      }
    }
    return a;
  }
  // Quitar ruido: mezcla con la versión suavizada solo donde hay poca diferencia (respeta los bordes). Enfoque: máscara de enfoque.
  function enhPixels(srcC, sharp, denoise) {
    var w = srcC.width, h = srcC.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.drawImage(srcC, 0, 0);
    if (!sharp && !denoise) return c;
    var img = x.getImageData(0, 0, w, h), d = img.data, i, j, k;
    if (denoise > 0) {
      var bl = boxBlur(d, w, h, 1 + denoise * 1.5);
      for (i = 0, j = 0; i < d.length; i += 4, j += 3) {
        var df = Math.abs(d[i] - bl[j]) + Math.abs(d[i + 1] - bl[j + 1]) + Math.abs(d[i + 2] - bl[j + 2]);
        var wg = denoise * Math.exp(-df / 40);
        for (k = 0; k < 3; k++) d[i + k] = d[i + k] + (bl[j + k] - d[i + k]) * wg;
      }
    }
    if (sharp > 0) {
      var b2 = boxBlur(d, w, h, Math.max(1, Math.round(Math.max(w, h) / 1400))), amt = sharp * 1.4;
      for (i = 0, j = 0; i < d.length; i += 4, j += 3) for (k = 0; k < 3; k++) d[i + k] = d[i + k] + (d[i + k] - b2[j + k]) * amt;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function enhBusy(t) { var b = $('#enh-busy'); b.classList.toggle('hidden', !t); if (t) b.textContent = t; }
  function openEnh(m) {
    var src = m.img, d = imgWH(src), canUp = Math.max(d.w, d.h) <= AI_MAX;
    enh = { m: m, src: src, d: d, up: canUp, canUp: canUp, upC: null, split: 0.5, cancelled: false, sh: 0.4, dn: 0.3 };
    $('#enh').classList.remove('hidden');
    $('#enh-sh').value = 40; $('#enh-dn').value = 30; $('#enh-sh-v').textContent = '40%'; $('#enh-dn-v').textContent = '30%';
    $('#enh-orig').classList.toggle('hidden', !m.beforeEnh);
    enhSwitch();
    requestAnimationFrame(function () { enhSize(); enhRefresh(); });
  }
  function enhSwitch() {
    var b = $('#enh-up'), d = enh.d; b.disabled = !enh.canUp; b.classList.toggle('on', enh.up && enh.canUp);
    $('#enh-size').textContent = enh.canUp ? d.w + '×' + d.h + (enh.up ? ' → ' + d.w * 2 + '×' + d.h * 2 : '') + ' · en el teléfono, sin internet'
      : 'La foto ya es grande (' + d.w + '×' + d.h + '): solo enfoque y quitar ruido.';
  }
  function enhSize() {
    var c = $('#enh-cv'), stage = $('.enh-stage'), sw = stage.clientWidth || 360, sh = stage.clientHeight || 420;
    var k = Math.min(sw / enh.d.w, sh / enh.d.h); c.width = Math.max(1, Math.round(enh.d.w * k)); c.height = Math.max(1, Math.round(enh.d.h * k));
    c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
    enh.before = canvasOf(enh.src, c.width, c.height);
  }
  var enhT = null;
  function enhRefresh() { clearTimeout(enhT); enhT = setTimeout(enhPreview, 180); }
  function enhPreview() {
    if (!enh) return;
    var need = enh.up && enh.canUp && !enh.upC;
    var go = need ? (enhBusy('Ampliando con IA… 0%'), aiUpscale(enh.src, function (p) { enhBusy('Ampliando con IA… ' + Math.round(p * 100) + '%'); }).then(function (c) { if (enh) enh.upC = c; }))
      : Promise.resolve();
    go.then(function () {
      if (!enh) return;
      var base = enh.up && enh.upC ? enh.upC : enh.src, c = $('#enh-cv'), bd = imgWH(base);
      var pk = Math.min(1, 1200 / Math.max(bd.w, bd.h)), mid = canvasOf(base, Math.round(bd.w * pk), Math.round(bd.h * pk));
      enh.after = canvasOf(enhPixels(mid, enh.sh, enh.dn), c.width, c.height);
      enhBusy(''); enhDraw();
    }).catch(function (e) {
      if (window.console) console.warn('Mejorar foto:', e && e.message);
      if (!enh || enh.cancelled) return;
      enhBusy(''); enh.up = false; enh.canUp = false; enhSwitch(); toast('No pude ampliar con IA en este teléfono. Quedan enfoque y quitar ruido.', 4500); enhRefresh();
    });
  }
  function enhDraw() {
    var c = $('#enh-cv'), x = c.getContext('2d'), sx = Math.round(c.width * enh.split);
    x.drawImage(enh.before, 0, 0);
    if (enh.after) { x.save(); x.beginPath(); x.rect(sx, 0, c.width - sx, c.height); x.clip(); x.drawImage(enh.after, 0, 0); x.restore(); }
    x.fillStyle = '#fff'; x.fillRect(sx - 1, 0, 3, c.height);
    x.beginPath(); x.arc(sx, c.height / 2, 18, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#000'; x.font = 'bold 16px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('‹ ›', sx, c.height / 2 + 1);
  }
  (function enhGestures() {
    var c = $('#enh-cv'), on = false;
    function at(e) { var b = c.getBoundingClientRect(); enh.split = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); enhDraw(); }
    c.addEventListener('pointerdown', function (e) { if (!enh) return; on = true; c.setPointerCapture(e.pointerId); at(e); });
    c.addEventListener('pointermove', function (e) { if (on && enh) at(e); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { c.addEventListener(ev, function () { on = false; }); });
  })();
  $('#enh-up').onclick = function () { if (!enh || !enh.canUp) return; enh.up = !enh.up; enhSwitch(); enhRefresh(); };
  $('#enh-sh').oninput = function () { if (!enh) return; enh.sh = this.value / 100; $('#enh-sh-v').textContent = this.value + '%'; enhRefresh(); };
  $('#enh-dn').oninput = function () { if (!enh) return; enh.dn = this.value / 100; $('#enh-dn-v').textContent = this.value + '%'; enhRefresh(); };
  function closeEnh() { if (enh) enh.cancelled = true; $('#enh').classList.add('hidden'); enh = null; enhBusy(''); }
  $('#enh-cancel').onclick = closeEnh;
  $('#enh-orig').onclick = function () {
    if (!enh) return; var m = enh.m; if (m.beforeEnh) { m.img = m.beforeEnh; m.beforeEnh = null; }
    closeEnh(); afterCrop(); toast('Foto como estaba');
  };
  $('#enh-apply').onclick = function () {
    var E = enh; if (!E) return;
    var go = E.up && E.canUp && !E.upC ? (enhBusy('Ampliando con IA…'), aiUpscale(E.src, function (p) { enhBusy('Ampliando con IA… ' + Math.round(p * 100) + '%'); }).then(function (c) { E.upC = c; })) : Promise.resolve();
    go.then(function () {
      enhBusy('Aplicando…');
      return new Promise(function (r) { setTimeout(r, 30); });
    }).then(function () {
      var base = E.up && E.upC ? E.upC : canvasOf(E.src, E.d.w, E.d.h), res = enhPixels(base, E.sh, E.dn), m = E.m, prev = m.img;
      return loadImg(res.toDataURL('image/jpeg', 0.95)).then(function (im) {
        if (!m.beforeEnh) m.beforeEnh = prev; m.img = im;
        closeEnh(); afterCrop(); toast(E.up && E.upC ? 'Foto mejorada: ' + im.width + '×' + im.height : 'Foto mejorada');
      });
    }).catch(function () { if (enh) { enhBusy(''); toast('No pude mejorar la foto. Intenta sin ampliar.', 4000); } });
  };
  $('#sel-enh').onclick = function () { var m = cropIndex(); if (m) openEnh(m); };

  /* Guardar y compartir */
  function jpegB64(noDraw) { staticBg(); MNRender.render(ctx, st, assets, cfg); var b = cv.toDataURL('image/jpeg', 0.95).split(',')[1]; if (!noDraw) draw(); return b; } // la vista previa vuelve con la línea
  function slug() { return (st.name || 'post').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }
  function fileName(ext) { return (st.page === 'memes' ? 'metalmemesmx' : 'metalmorfosis') + '-' + slug() + '-' + Date.now() + '.' + (ext || 'jpg'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function seekVideo(v, t) {
    return new Promise(function (res) {
      var done = false, fin = function () { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); };
      v.addEventListener('seeked', fin); v.currentTime = t; setTimeout(fin, 2000);
    });
  }

  // Dibuja cada cuadro del Reel y lo manda al codificador del teléfono (MP4 H.264, 30 cuadros por segundo).
  function exportReel() {
    if (lastExport && lastExport.ver === ver) return Promise.resolve(lastExport.name);
    if (!A || !A.videoBegin) return Promise.reject(new Error('Esta función solo está en la app de Android'));
    stopLoop(); exporting = true; cancelExport = false; $('#v-edit').classList.add('exporting');
    if (A.keepScreen) A.keepScreen(true);
    var fps = 30, dur = reelDur(), total = Math.round(dur * fps), t0 = Date.now();
    var v = media[0] && media[0].kind === 'video' ? media[0].el : null;
    var ar = sendAudio(dur);
    if (ar !== 'ok') { exporting = false; $('#v-edit').classList.remove('exporting'); if (A.keepScreen) A.keepScreen(false); startLoop(); return Promise.reject(new Error(ar)); }
    var r = A.videoBegin(MNRender.W, MNRender.H_REEL, fps);
    function done() { exporting = false; $('#v-edit').classList.remove('exporting'); expOverlay(false); if (A.keepScreen) A.keepScreen(false); startLoop(); }
    if (r !== 'ok') { done(); return Promise.reject(new Error(r)); }
    // Con una sola foto, el flotado se repite cada LOOP s: se crea la entrada y un ciclo, y el resto se repite ya codificado.
    var draw = total;
    if (!v && media.length <= 1 && A.videoLoop) {
      var S = Math.ceil(MNRender.loopStart(animText()) * fps), Lf = Math.round(MNRender.LOOP * fps), margin = Math.round(fps * 1.2);
      if (S + Lf + margin < total && A.videoLoop(S, Lf, total) === 'ok') draw = S + Lf + margin;
    }
    var i = 0, live = !!A.liveCapture, liveT0 = performance.now();
    if (live && v) { v.currentTime = 0; v.play().catch(function () {}); }
    function step() {
      if (cancelExport) throw new Error('cancelado');
      if (i >= draw) {
        expOverlay(true, 100, 'Terminando el video…');
        return sleep(30).then(function () { return A.videoEnd(); }).then(function (end) { // en la web termina de forma asíncrona
          if (end.indexOf('ok:') !== 0) throw new Error(end);
          return end.slice(3);
        });
      }
      var t = i / fps, a = MNRender.anim(t, animText()); a.fx = st.fx;
      var vd = v ? (v.duration || dur) : 0;
      // En la web el video se graba en tiempo real: el fondo de video corre solo y cada cuadro espera su momento.
      return (v && !live ? seekVideo(v, Math.min(t % vd, vd - 0.05)) : Promise.resolve()).then(function () {
        bgAt(t, a);
        titleRect = MNRender.render(ctx, st, assets, cfg, a);
        var res = A.videoFrame(live ? '' : cv.toDataURL('image/jpeg', 0.85).split(',')[1]);
        if (res !== 'ok') throw new Error(res);
        i++;
        progress(i, draw, t0);
        return sleep(live ? Math.max(0, liveT0 + i * 1000 / fps - performance.now()) : 0).then(step);
      });
    }
    progress(0, draw, t0);
    return step().then(function (name) {
      lastExport = { ver: ver, name: name };
      done();
      return name;
    }, function (e) {
      if (A.videoCancel) A.videoCancel();
      done();
      throw e;
    });
  }
  var cancelExport = false;
  // Avance a pantalla completa con botón Cancelar.
  function expOverlay(on, pct, txt, sub) {
    var o = $('#exp');
    o.classList.toggle('hidden', !on);
    if (!on) return;
    $('#exp-pct').textContent = (pct || 0) + '%';
    $('#exp-bar').style.width = (pct || 0) + '%';
    $('#exp-txt').textContent = txt || 'Creando el Reel';
    $('#exp-sub').textContent = sub || '';
  }
  $('#exp-cancel').onclick = function () { cancelExport = true; $('#exp-sub').textContent = 'Cancelando…'; };
  // Al salir de la nota se pregunta si se publicó (solo si se compartió o guardó algo).
  var shared = null; // { page, format }
  function noteShared() { if (current && current.url) shared = { page: st.page, format: st.format === 'reel' ? 'reel' : 'post' }; } // el collage cuenta como post
  function askPublished() {
    if (!shared || !current || !current.url || !user) return false;
    var sh = shared, url = current.url; shared = null;
    showSheet('¿Publicaste la nota?', [
      { label: 'Sí, la publiqué', primary: true, fn: function () { markPublished(url, sh.page, sh.format); toast('Marcada como publicada en ' + PAGE_NAME[sh.page]); back(); } },
      { label: 'No', fn: function () { back(); } }
    ], true);
    return true;
  }
  function needsBg(what) { return isKind('mes') || media.length || confirm('El ' + what + ' no tiene foto. ¿Seguir así?'); }

  $('#b-save').onclick = function () {
    if (exporting) return;
    if (isKind('banda')) { // las 5 imágenes del carrusel
      var list = bandJpegs(), ok = 0;
      list.forEach(function (b, i) { var r = A ? A.saveImage(b, fileName().replace(/\.jpg$/, '-' + (i + 1) + '.jpg')) : 'ok'; if (r === 'ok') ok++; if (!A) { var a = document.createElement('a'); a.href = 'data:image/jpeg;base64,' + b; a.download = fileName().replace(/\.jpg$/, '-' + (i + 1) + '.jpg'); a.click(); } });
      toast(ok === 5 ? 'Las 5 imágenes quedaron en Galería › Pictures › Metal News' : 'Se guardaron ' + ok + ' de 5', 3500); if (ok) noteShared();
      return;
    }
    if (isReel()) {
      if (!needsBg('Reel')) return;
      exportReel().then(function (name) {
        var r = A.saveVideo(name, fileName('mp4'));
        toast(r === 'ok' ? (A.liveCapture ? 'Toca Guardar el Reel y elige Guardar video' : 'Video guardado en Galería › Movies › Metal News') : 'No se pudo guardar: ' + r, 3500);
        if (r === 'ok') noteShared();
      }).catch(function (e) { toast('No pude crear el video: ' + e.message, 5000); });
      return;
    }
    if (!needsBg('post')) return;
    if (A) {
      var r = A.saveImage(jpegB64(), fileName());
      toast(r === 'ok' ? (A.liveCapture ? 'Elige Guardar imagen para dejarla en tus fotos' : 'Imagen guardada en Galería › Pictures › Metal News') : 'No se pudo guardar: ' + r);
      if (r === 'ok') noteShared();
    } else {
      var a = document.createElement('a'); a.href = 'data:image/jpeg;base64,' + jpegB64(); a.download = fileName(); a.click();
    }
  };
  $('#b-share').onclick = function () {
    if (exporting) return;
    var cap = finalCaption();
    if (isKind('banda')) {
      pickShareApp(function (pkg) {
        var r = A && A.shareImages ? A.shareImages(JSON.stringify(bandJpegs()), cap, slug(), pkg) : 'Esta versión no comparte varias imágenes';
        if (r !== 'ok') { toast('No se pudo compartir: ' + r); return; }
        toast('Caption copiado. Pégalo al publicar.', 4000); noteShared();
      });
      return;
    }
    if (isReel()) {
      if (!needsBg('Reel')) return;
      if (A && A.shareVideoTo) { pickShareApp(function (pkg) { shareReelTo(cap, pkg); }); return; }
      exportReel().then(function (name) {
        var r = A.shareVideo(name, cap);
        if (r !== 'ok') { toast('No se pudo compartir: ' + r); return; }
        toast('Caption copiado. Pégalo en Instagram.', 4000);
        noteShared();
      }).catch(function (e) { toast('No pude crear el video: ' + e.message, 5000); });
      return;
    }
    if (!needsBg('post')) return;
    if (A) {
      pickShareApp(function (pkg) {
        var r = A.shareTo ? A.shareTo(jpegB64(), cap, fileName(), pkg) : A.share(jpegB64(), cap, fileName());
        if (r !== 'ok') { toast('No se pudo compartir: ' + r); return; }
        toast('Caption copiado. Pégalo al publicar.', 4000); noteShared();
      });
    } else { copy(cap); toast('Caption copiado'); noteShared(); }
  };
  function shareReelTo(cap, pkg) {
    exportReel().then(function (name) {
      var r = A.shareVideoTo(name, cap, pkg);
      if (r !== 'ok') { toast('No se pudo compartir: ' + r); return; }
      toast('Caption copiado. Pégalo al publicar.', 4000); noteShared();
    }).catch(function (e) { toast('No pude crear el video: ' + e.message, 5000); });
  }

  /* ---------- v2.6 Créditos: logos de boletera y promotor ----------
     Se eligen solos por nombre (TIXR, FunTicket, MusicVibe, Zepeda Bros…); se pueden cambiar, quitar o cargar de la galería. */
  var CREDS = window.MN_CREDITOS || [];
  function normName(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function credCustom() { try { return JSON.parse(localStorage.getItem('mn_credlogos') || '{}'); } catch (e) { return {}; } }
  function credAuto(name) {
    var n = normName(name); if (!n) return null;
    var cu = credCustom(); if (cu[n]) return 'custom:' + n;
    for (var i = 0; i < CREDS.length; i++) for (var j = 0; j < CREDS[i].match.length; j++) if (n.indexOf(CREDS[i].match[j]) >= 0) return CREDS[i].id;
    return null;
  }
  function credSrc(id) {
    if (!id || id === 'none') return null;
    if (id.indexOf('custom:') === 0) return credCustom()[id.slice(7)] || null;
    for (var i = 0; i < CREDS.length; i++) if (CREDS[i].id === id) return CREDS[i].src;
    return null;
  }
  function credLabel(id) {
    if (!id) return 'sin logo (va el nombre)';
    if (id === 'none') return 'sin logo (va el nombre)';
    if (id.indexOf('custom:') === 0) return 'de tu galería';
    for (var i = 0; i < CREDS.length; i++) if (CREDS[i].id === id) return CREDS[i].name;
    return '';
  }
  var credImgCache = {};
  function loadCredLogos() {
    if (!st || st.kind !== 'concierto') { assets.credTk = assets.credPr = null; return Promise.resolve(); }
    var c = st.concert;
    var ids = { tk: c.tkLogo || credAuto(c.boletera), pr: c.prLogo || credAuto(c.promotor) };
    $('#k-tkLogo-name').textContent = credLabel(ids.tk); $('#k-prLogo-name').textContent = credLabel(ids.pr);
    return Promise.all(['tk', 'pr'].map(function (w) {
      var src = credSrc(ids[w]), key = w === 'tk' ? 'credTk' : 'credPr';
      if (!src) { assets[key] = null; return null; }
      if (credImgCache[src]) { assets[key] = credImgCache[src]; return null; }
      return loadImg(src).then(function (im) { credImgCache[src] = im; assets[key] = im; }).catch(function () { assets[key] = null; });
    })).then(function () { selSig = ''; changed(); });
  }
  var klogoTarget = null;
  $$('[data-klogo]').forEach(function (b) {
    b.onclick = function () {
      if (!st || !st.concert) return;
      var w = b.dataset.klogo, c = st.concert, field = w === 'tk' ? 'tkLogo' : 'prLogo';
      var acts = CREDS.map(function (x) { return { label: x.name, fn: function () { c[field] = x.id; loadCredLogos(); } }; });
      acts.push({ label: 'De mi galería', fn: function () { klogoTarget = w; $('#klogo-file').click(); } });
      acts.push({ label: 'Sin logo (solo el nombre)', fn: function () { c[field] = 'none'; loadCredLogos(); } });
      showSheet(w === 'tk' ? 'Logo de la boletera' : 'Logo del promotor', acts);
    };
  });
  $('#klogo-file').onchange = function () {
    var f = this.files && this.files[0], w = klogoTarget; this.value = '';
    if (!f || !w || !st || !st.concert) return;
    var fr = new FileReader();
    fr.onload = function () {
      loadImg(fr.result).then(function (im) {
        var s = Math.min(1, 500 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        var name = normName(w === 'tk' ? st.concert.boletera : st.concert.promotor) || ('logo ' + Date.now());
        var cu = credCustom(); cu[name] = c.toDataURL('image/png');
        try { localStorage.setItem('mn_credlogos', JSON.stringify(cu)); } catch (e) { toast('No cupo el logo en el teléfono'); return; }
        st.concert[w === 'tk' ? 'tkLogo' : 'prLogo'] = 'custom:' + name; loadCredLogos(); toast('Logo listo; la app lo recordará para ' + (name || 'este nombre'));
      });
    };
    fr.readAsDataURL(f);
  };

  /* ---------- v2.6 Hoja de compartir: Instagram, Facebook y Meta Business Suite primero; "Más apps" abre el menú de Android ---------- */
  var SHARE_APPS = [['com.instagram.android', 'Instagram', 'IG', 'ig'], ['com.facebook.katana', 'Facebook', 'FB', 'fb'], ['com.facebook.pages.app', 'Meta Business Suite', 'META', 'meta']];
  function pickShareApp(done) {
    if (!A || !A.shareTo || A.isWeb) { done(''); return; } // web: la hoja del teléfono
    var inst = (A.installed ? A.installed(SHARE_APPS.map(function (x) { return x[0]; }).join(',')) : '').split(',');
    var acts = SHARE_APPS.filter(function (x) { return inst.indexOf(x[0]) >= 0; }).map(function (x) { return { label: x[1], icon: x[2], cls: 'app-' + x[3], fn: function () { done(x[0]); } }; });
    acts.push({ label: 'Más apps (WhatsApp, Drive, etc.)', cls: 'app-more', fn: function () { done(''); } });
    showSheet('Compartir · el caption ya se copia solo', acts);
  }

  /* ---------- v2.6 Caption y firma en un solo bloque ---------- */
  function pageSig() { return buildSig((st.page === 'memes' ? cfg.sigMemes : cfg.sigMorfosis) || ''); }
  function applySig() {
    var el = $('#f-cap'), v = el.value, nw = pageSig(), old = st.sig || '';
    if (old && v.replace(/\s+$/, '').slice(-old.length) === old) v = v.replace(/\s+$/, '').slice(0, -old.length).replace(/\s+$/, '');
    else v = v.replace(/\s+$/, '');
    el.value = nw ? v + (v ? '\n\n' : '') + nw : v; st.sig = nw;
  }
  function markBtn() {
    var b = $('#b-mark'), url = current && current.url;
    b.classList.toggle('hidden', !url);
    var on = !!(url && isPub(url)); b.classList.toggle('on', on);
    b.textContent = on ? 'Publicado · Desmarcar' : 'Marcar como publicado';
  }
  $('#b-copy-cap').onclick = function () { copy(finalCaption()); toast('Caption copiado'); };
  $('#b-mark').onclick = function () {
    var url = current && current.url; if (!url) return;
    if (!user) { toast('Primero elige tu usuario'); return; }
    if (isPub(url)) { unmarkPublished(url); toast('Lista para publicarse otra vez'); }
    else { markPublished(url, st.page, isKind('banda') ? 'carrusel' : st.format === 'reel' ? 'reel' : 'post'); toast('Marcada como publicada en ' + PAGE_NAME[st.page]); shared = null; }
    markBtn(); usedBar();
  };

  /* ---------- v2.6 Carrusel de 5 slides con el perfil de la banda ---------- */
  var bands = [], bandBase = null;
  function loadBands() {
    var u = cfg.supaUrl.replace(/\/$/, '') + '/rest/v1/metal_bandas?select=id,banda,datos,concierto_id&limit=500';
    return nget(u, 'text', supaHeaders()).then(function (r) { var rows = JSON.parse(r.data); bands = Array.isArray(rows) ? rows : []; }).catch(function () { bands = []; });
  }
  function bandFor(c) {
    for (var i = 0; i < bands.length; i++) if (bands[i].concierto_id === c.id) return bands[i];
    for (var j = 0; j < bands.length; j++) if (normName(bands[j].banda) === normName(c.banda)) return bands[j];
    return null;
  }
  // v2.7: siglas de ciudad para el renglón de varias fechas
  var CITY_AB = { 'ciudad de mexico': 'CDMX', 'cdmx': 'CDMX', 'guadalajara': 'GDL', 'zapopan': 'GDL', 'monterrey': 'MTY', 'san pedro garza garcia': 'MTY', 'san luis potosi': 'SLP',
    'queretaro': 'QRO', 'santiago de queretaro': 'QRO', 'puebla': 'PUE', 'cholula': 'PUE', 'aguascalientes': 'AGS', 'tijuana': 'TIJ', 'leon': 'LEÓN', 'merida': 'MÉRIDA', 'toluca': 'TOLUCA' };
  function cityAb(c) { var k = String(c || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); return CITY_AB[k] || String(c || '').toUpperCase(); }
  function bandConcertLine(c) {
    var up = upcoming(c), fs = up.length ? up : [];
    if (!fs.length) return { l: '', s: '', lines: [] }; // solo fechas próximas
    var l, prevMon = '';
    if (fs.length === 1) { var b0 = MNRender.dateBits(fs[0]); l = 'EN MÉXICO: ' + b0.day + ' ' + b0.mon + ' · ' + shortCity(fs[0].ciudad).toUpperCase(); }
    else l = 'EN MÉXICO: ' + fs.slice(0, 6).map(function (f) { var b = MNRender.dateBits(f), t = (b.mon !== prevMon ? b.day + ' ' + b.mon : b.day) + ' ' + cityAb(f.ciudad); prevMon = b.mon; return t; }).join(' / ');
    var tk = c.boletera ? 'Boletos: ' + c.boletera : '', pr = c.promotor ? (/presenta/i.test(c.promotor) ? c.promotor : 'Presenta: ' + c.promotor) : '';
    var cred = [tk, pr].filter(Boolean).join(' · ');
    var lines = fs.length === 1 ? [fs[0].lugar || '', cred] : [cred];
    var s = [fs.length === 1 ? fs[0].lugar : '', c.boletera ? 'Boletos: ' + shortTickets(c.boletera) : ''].filter(Boolean).join(' · ');
    return { l: l, s: s, lines: lines.filter(Boolean) };
  }
  function openBand(cid) {
    var c = concById(cid), b = c && bandFor(c); if (!b) return;
    var D = JSON.parse(JSON.stringify(b.datos || {})), cl = bandConcertLine(c);
    if (cl.l) { D.concierto = cl.l; D.concierto_sub = cl.s; D.concierto_lineas = cl.lines; }
    var cap = [(D.banda || '') + ': perfil de la banda', D.linea || '', '', 'Desliza para conocer su origen, sus integrantes, su discografía y datos curiosos.'];
    if (cl.l) cap.push('', '🤘 ' + cl.l.replace('EN MÉXICO: ', 'En México: ') + (cl.s ? ' · ' + cl.s : ''));
    openEditor({ kind: 'banda', url: 'banda:' + b.id, name: D.banda, band: D, img: c.poster_url || '', translated: true, caption: cap.join('\n') });
  }
  function bandImg() { var m = st.slideMedia && st.slideMedia[(st.slide || 1) - 1]; return m ? m.img : bandBase ? bandBase.img : null; }
  function renderSlides() {
    $('#slide-row').innerHTML = [1, 2, 3, 4, 5].map(function (n) { return '<button class="chip sm' + (n === st.slide ? ' on' : '') + '" data-slide="' + n + '">' + n + ' · ' + ['Portada', 'Origen', 'Miembros', 'Discos', 'Datos'][n - 1] + '</button>'; }).join('');
    $$('#slide-row [data-slide]').forEach(function (b) { b.onclick = function () { st.slide = +b.dataset.slide; st.bw = slideBwOf(st.slide); sel = null; selSig = ''; renderSlides(); renderSelBar(); showQuality(); var F1 = st.bw && MNRender.FILTERS[st.bw]; if (F1) fltMode = F1.color ? 'color' : 'bn'; buildFilters(); filterThumbs(); changed(); }; });
  }
  function bandJpegs() {
    var cur = st.slide, out = [];
    var curBw = st.bw;
    for (var n = 1; n <= 5; n++) { st.slide = n; st.bw = slideBwOf(n); out.push(jpegB64(true)); }
    st.slide = cur; st.bw = curBw; draw(); return out;
  }

  /* ---------- v2.6 Carga manual de conciertos ----------
     Se guarda con origen 'manual' y revisado = false; la tarea de la mañana lo revisa y completa sin cambiar lo escrito. */
  var acPoster = null;
  function acFechaRow(f) {
    return '<div class="ac-fecha"><div class="ac-two"><div><label class="lbl">Fecha *</label><input type="date" class="inp" data-f="fecha" value="' + esc(f.fecha || '') + '"></div>' +
      '<div><label class="lbl">Ciudad *</label><input class="inp" data-f="ciudad" maxlength="60" value="' + esc(f.ciudad || '') + '"></div></div>' +
      '<input class="inp" data-f="lugar" maxlength="80" placeholder="Lugar (opcional)" value="' + esc(f.lugar || '') + '"><button class="chip sm ghost ac-rm">Quitar fecha</button></div>';
  }
  function acRows() { return $$('#ac-fechas .ac-fecha').map(function (r) { var o = {}; r.querySelectorAll('[data-f]').forEach(function (i) { o[i.dataset.f] = i.value.trim(); }); return o; }); }
  function acRender(list) {
    $('#ac-fechas').innerHTML = list.map(acFechaRow).join('');
    $$('#ac-fechas .ac-rm').forEach(function (b, i) { b.onclick = function () { var l = acRows(); l.splice(i, 1); acRender(l.length ? l : [{}]); }; });
  }
  $('#b-add-conc').onclick = function () {
    acPoster = null; ['banda', 'gira', 'link', 'boletera', 'promotor', 'notas'].forEach(function (k) { $('#ac-' + k).value = ''; });
    $('#ac-poster').innerHTML = '<span>Elegir póster</span>'; $('#ac-msg').textContent = ''; acRender([{}]);
    show('v-addconc');
  };
  $('#ac-back').onclick = back;
  $('#ac-add-fecha').onclick = function () { var l = acRows(); l.push({}); acRender(l); };
  $('#ac-poster').onclick = function () { $('#ac-file').click(); };
  $('#ac-file').onchange = function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      loadImg(fr.result).then(function (im) {
        var s = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        acPoster = c.toDataURL('image/jpeg', 0.9);
        $('#ac-poster').innerHTML = '<img src="' + acPoster + '"><span>Cambiar póster</span>';
      }).catch(function () { toast('No pude abrir esa imagen'); });
    };
    fr.readAsDataURL(f);
  };
  function nupload(url, headers, b64, type) {
    if (A && A.httpUpload) return new Promise(function (res, rej) {
      var id = cbSeq++; cbs[id] = { res: res, rej: rej }; A.httpUpload(id, url, JSON.stringify(headers || {}), b64, type);
    });
    return Promise.reject(new Error('Esta versión no puede subir el póster'));
  }
  $('#ac-save').onclick = function () {
    var banda = $('#ac-banda').value.trim(), fechas = acRows().filter(function (f) { return f.fecha || f.ciudad || f.lugar; }), msg = $('#ac-msg');
    msg.classList.remove('err');
    if (!banda) { msg.textContent = 'Falta el nombre de la banda.'; msg.classList.add('err'); return; }
    if (!fechas.length || fechas.some(function (f) { return !f.fecha || !f.ciudad; })) { msg.textContent = 'Cada fecha necesita el día y la ciudad.'; msg.classList.add('err'); return; }
    var link = $('#ac-link').value.trim(); if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    fechas.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    var row = { banda: banda, gira: $('#ac-gira').value.trim() || null, fechas: fechas, boletera: $('#ac-boletera').value.trim() || null, promotor: $('#ac-promotor').value.trim() || null,
      notas: $('#ac-notas').value.trim() || null, fuente_url: link || null, primera_fecha: fechas[0].fecha, origen: 'manual', revisado: false, creado_por: user ? user.ini : null };
    var base = cfg.supaUrl.replace(/\/$/, ''), btn = $('#ac-save'); btn.disabled = true; msg.textContent = acPoster ? 'Subiendo el póster…' : 'Guardando…';
    var up = acPoster ? nupload(base + '/storage/v1/object/posters/manual/' + Date.now() + '-' + normName(banda).replace(/ /g, '-').slice(0, 40) + '.jpg',
      { apikey: cfg.supaKey, Authorization: 'Bearer ' + cfg.supaKey, 'x-upsert': 'false' }, acPoster.split(',')[1], 'image/jpeg')
      .then(function (r) { var j = {}; try { j = JSON.parse(r.data); } catch (e) {} var key = j.Key || j.key; return key ? base + '/storage/v1/object/public/' + key : null; }) : Promise.resolve(null);
    up.then(function (posterUrl) {
      if (posterUrl) row.poster_url = posterUrl;
      msg.textContent = 'Guardando…';
      return nsend('POST', base + '/rest/v1/metal_conciertos', Object.assign({ Prefer: 'return=minimal' }, supaHeaders()), JSON.stringify(row));
    }).then(function () {
      btn.disabled = false; toast('Concierto guardado. Claude lo revisa en la mañana.', 4000); back(); loadConcerts();
    }).catch(function (e) { btn.disabled = false; msg.textContent = 'No se pudo guardar: ' + e.message; msg.classList.add('err'); });
  };


  /* ---------- v2.5 Tipografías del collage ----------
     Las 49 letras de la carpeta de César (fonts-user.js). Se cargan al usarse; la app recuerda cuáles usas más. */
  var FONTS = window.MN_FONTS || [], fontLoad = {};
  function fontById(id) { for (var i = 0; i < FONTS.length; i++) if (FONTS[i].id === id) return FONTS[i]; return null; }
  function fontName(id) { var f = fontById(id); return f ? f.name : 'Anton'; }
  function ensureFont(id) {
    var f = fontById(id); if (!f) return Promise.resolve();
    if (!fontLoad[id]) fontLoad[id] = new FontFace('MNF_' + id, 'url("' + f.file + '")').load().then(function (ff) { document.fonts.add(ff); }).catch(function () {});
    return fontLoad[id];
  }
  function fontUse() { try { return JSON.parse(localStorage.getItem('mn_fontuse') || '{}'); } catch (e) { return {}; } }
  function countFont(id) { var u = fontUse(), k = id || 'anton'; u[k] = (u[k] || 0) + 1; try { localStorage.setItem('mn_fontuse', JSON.stringify(u)); } catch (e) {} }
  // Más usadas primero; luego Anton y las demás por nombre.
  function fontOrder() {
    var u = fontUse(), all = [{ id: '', name: 'Anton' }].concat(FONTS);
    return all.slice().sort(function (a, b) {
      var d = (u[b.id || 'anton'] || 0) - (u[a.id || 'anton'] || 0); if (d) return d;
      if (!a.id) return -1; if (!b.id) return 1;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });
  }
  function pickFont(cur, done) {
    var u = fontUse(), list = fontOrder(), el = $('#fpick-list'), used = list.filter(function (f) { return u[f.id || 'anton']; });
    var row = function (f) {
      var info = fontById(f.id), tags = [];
      if (info && info.acentos === false) tags.push('sin acentos');
      if (info && info.numeros === false) tags.push('sin números');
      return '<button data-id="' + esc(f.id) + '"' + ((cur || '') === f.id ? ' class="on"' : '') + ' style="font-family:\'' + (f.id ? 'MNF_' + f.id : 'Anton') + '\'">' +
        esc(f.name) + (tags.length ? '<small>' + tags.join(' · ') + '</small>' : '') + '</button>';
    };
    el.innerHTML = (used.length ? '<div class="sec">MÁS USADAS</div>' + used.map(row).join('') + '<div class="sec">TODAS</div>' : '') +
      list.filter(function (f) { return !used.length || !u[f.id || 'anton']; }).map(row).join('');
    FONTS.forEach(function (f) { ensureFont(f.id); });
    $$('#fpick-list button').forEach(function (b) {
      b.onclick = function () { var id = b.dataset.id; $('#fpick').classList.add('hidden'); countFont(id); ensureFont(id).then(function () { done(id); }); };
    });
    $('#fpick-cancel').onclick = function () { $('#fpick').classList.add('hidden'); };
    $('#fpick').classList.remove('hidden'); el.scrollTop = 0;
  }
  function loadTitleFonts() {
    var ids = [st.titleFont].concat((st.titles || []).map(function (t) { return t.font; })).filter(Boolean);
    return Promise.all(ids.map(ensureFont)).then(function () { changed(); });
  }
  // Títulos extra del collage: cada uno con su texto, su letra y un botón para quitarlo.
  function renderTitles() {
    $('#t0-font').textContent = 'Letra: ' + fontName(st.titleFont);
    $('#titles-list').innerHTML = (st.titles || []).map(function (t, i) {
      return '<div class="trow"><input class="inp" data-ti="' + i + '" maxlength="120" placeholder="Título ' + (i + 2) + '" value="' + esc(t.text) + '">' +
        '<button class="chip sm" data-tf="' + i + '">' + esc(fontName(t.font)) + '</button><button class="chip sm ghost" data-tr="' + i + '" aria-label="Quitar título">×</button></div>';
    }).join('');
    $$('#titles-list [data-ti]').forEach(function (inp) { inp.oninput = function () { st.titles[+inp.dataset.ti].text = inp.value; changed(); }; });
    $$('#titles-list [data-tf]').forEach(function (b) {
      b.onclick = function () { var i = +b.dataset.tf; pickFont(st.titles[i].font, function (id) { st.titles[i].font = id; renderTitles(); changed(); }); };
    });
    $$('#titles-list [data-tr]').forEach(function (b) {
      b.onclick = function () { var i = +b.dataset.tr; st.titles.splice(i, 1); var p = posNow(); if (p.titles) p.titles.splice(i, 1); renderTitles(); changed(); };
    });
    $('#b-add-title').classList.toggle('hidden', (st.titles || []).length >= 5);
  }
  $('#t0-font').onclick = function () { pickFont(st.titleFont, function (id) { st.titleFont = id; renderTitles(); changed(); }); };
  $('#b-add-title').onclick = function () {
    if (!st.titles) st.titles = [];
    if (st.titles.length >= 5) return;
    st.titles.push({ text: '', font: st.titleFont || '' });
    renderTitles(); changed();
    var ins = $$('#titles-list [data-ti]'); if (ins.length) ins[ins.length - 1].focus();
  };

  /* ---------- v2.5 Audio del Reel ----------
     mp3, m4a o wav del teléfono. El video dura lo que el audio (máximo 1 min) desde el segundo elegido, y se desvanece al final. */
  function fmtSec(x) { x = Math.max(0, Math.round(x)); return Math.floor(x / 60) + ':' + ('0' + x % 60).slice(-2); }
  function markAudio() {
    var on = !!audio;
    $('#aud-name').textContent = on ? audio.name : 'Sin audio: el Reel va sin sonido';
    $('#b-audio').textContent = on ? 'Cambiar audio' : 'Agregar audio';
    $('#aud-rm').classList.toggle('hidden', !on);
    $('#aud-start-row').classList.toggle('hidden', !on);
    $$('#dur-row .chip').forEach(function (b) { b.disabled = on; b.style.opacity = on ? '.35' : ''; });
    if (on) {
      var mx = Math.max(0, Math.floor(audio.buf.duration - 3));
      $('#aud-start').max = mx; $('#aud-start').value = Math.min(audio.start, mx);
      $('#aud-start-v').textContent = fmtSec(audio.start) + ' · dura ' + Math.round(audioDur()) + ' s';
    }
    if ($('#media-list')) $('#reel-dur').textContent = 'Duración: ' + Math.round(reelDur()) + ' s' + (on ? ' (la da el audio)' : '');
  }
  function clearAudio() { if (audio) { try { audio.el.pause(); URL.revokeObjectURL(audio.url); } catch (e) {} } audio = null; }
  $('#b-audio').onclick = function () { $('#file-audio').click(); };
  $('#aud-rm').onclick = function () { clearAudio(); markAudio(); ver++; restartLoop(); };
  $('#aud-start').oninput = function () { if (!audio) return; audio.start = +this.value; markAudio(); ver++; };
  $('#aud-start').onchange = function () { restartLoop(); };
  $('#file-audio').onchange = function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { toast('Este teléfono no puede leer audio aquí.'); return; }
    busy(true, 'Leyendo el audio…');
    f.arrayBuffer().then(function (ab) {
      var ac = new AC();
      return new Promise(function (res, rej) { ac.decodeAudioData(ab, res, rej); }).then(function (buf) { try { ac.close(); } catch (e) {} return buf; });
    }).then(function (buf) {
      busy(false); clearAudio();
      var url = URL.createObjectURL(f), el = new Audio(url); el.preload = 'auto';
      audio = { buf: buf, el: el, url: url, name: f.name.replace(/\.[^.]+$/, ''), start: 0 };
      markAudio(); renderMediaStrip(); ver++; restartLoop();
      toast('Audio listo: el Reel durará ' + Math.round(audioDur()) + ' s', 3000);
    }).catch(function () { busy(false); toast('No pude leer ese audio. Prueba con un mp3, m4a o wav.', 4000); });
  };
  // Recorta el audio (desde el segundo elegido), lo desvanece al final y lo manda al teléfono antes de crear el video.
  function sendAudio(dur) {
    if (!A) return 'ok';
    if (A.audioTrack) { A.audioTrack(audio ? audio.buf : null, audio ? audio.start : 0, dur); return 'ok'; } // versión web
    if (!A.audioBegin) return audio ? 'Esta versión de la app no puede poner audio. Instala la 2.5.' : 'ok';
    var rate = 44100, ch = 2, r = A.audioBegin(rate, ch);
    if (r !== 'ok' || !audio) return r;
    var b = audio.buf, n = Math.floor(dur * rate), out = new Int16Array(n * ch), k = b.sampleRate / rate;
    var c0 = b.getChannelData(0), c1 = b.numberOfChannels > 1 ? b.getChannelData(1) : c0, s0 = Math.floor(audio.start * b.sampleRate);
    var fade = Math.min(2, dur / 4) * rate;
    for (var i = 0; i < n; i++) {
      var j = s0 + Math.floor(i * k), g = i > n - fade ? (n - i) / fade : 1;
      var l = (c0[j] || 0) * g, rr = (c1[j] || 0) * g;
      out[i * 2] = Math.max(-1, Math.min(1, l)) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, rr)) * 32767;
    }
    var bytes = new Uint8Array(out.buffer), CH = 3 * 65536;
    for (var o = 0; o < bytes.length; o += CH) {
      var part = bytes.subarray(o, Math.min(bytes.length, o + CH)), bin = '';
      for (var q = 0; q < part.length; q += 8192) bin += String.fromCharCode.apply(null, part.subarray(q, q + 8192));
      var res = A.audioChunk(btoa(bin)); if (res !== 'ok') return res;
    }
    return 'ok';
  }

  /* ---------- v2.5 Conciertos (se cargan solos desde Supabase: metal_conciertos) ---------- */
  var home = 'posts', ctab = 'prox', concerts = [], concLoaded = false, calMonth = null, calSel = null;
  var MES_L = MNRender.MES_L, DOW_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function concUrl(id) { return 'concierto:' + id; }
  function upcoming(c) { var t = todayStr(); return (c.fechas || []).filter(function (f) { return (f.fecha || '') >= t; }); }
  function loadConcerts() {
    $('#conc-msg').textContent = 'Cargando conciertos…'; $('#conc-msg').classList.remove('err');
    var u = cfg.supaUrl.replace(/\/$/, '') + '/rest/v1/metal_conciertos?select=*&order=primera_fecha.asc.nullslast&limit=400';
    return Promise.all([nget(u, 'text', supaHeaders()), loadPubs(), loadBands()]).then(function (r) {
      var rows = JSON.parse(r[0].data);
      if (!Array.isArray(rows)) throw new Error(rows && rows.message ? rows.message : 'Respuesta inesperada');
      concerts = rows.map(function (x) { x.fechas = (x.fechas || []).slice().sort(function (a, b) { return (a.fecha || '') < (b.fecha || '') ? -1 : 1; }); return x; });
      concLoaded = true;
      $('#conc-msg').textContent = '';
      renderConc();
    }).catch(function (e) { $('#conc-msg').textContent = 'No pude leer los conciertos: ' + e.message; $('#conc-msg').classList.add('err'); });
  }
  function concCard(c, onlyDay) {
    var up = upcoming(c), f0 = onlyDay ? (c.fechas || []).filter(function (f) { return f.fecha === onlyDay; })[0] : up[0] || (c.fechas || [])[0] || {};
    var b = MNRender.dateBits(f0 || {}), many = (c.fechas || []).length > 1, isU = isPub(concUrl(c.id));
    var place = many && !onlyDay ? (c.fechas.length + ' fechas · ' + c.fechas.map(function (f) { return f.ciudad; }).filter(Boolean).slice(0, 3).join(', ') + (c.fechas.length > 3 ? '…' : '')) : [f0.ciudad, f0.lugar].filter(Boolean).join(' · ');
    return '<div class="card ccard' + (isU ? ' used' : '') + '" data-cid="' + c.id + '">' +
      (c.poster_url ? '<img loading="lazy" src="' + esc(c.poster_url) + '" onerror="this.outerHTML=\'<div class=noimg></div>\'">' : '<div class="noimg"></div>') +
      '<div class="chipd">' + esc(b.day) + '<small>' + esc(b.mon) + '</small></div>' +
      '<div class="tx"><div class="nm">' + esc(c.banda) + '</div>' + (c.gira ? '<div class="bp">' + esc(c.gira) + '</div>' : '') +
      '<div class="pl">' + esc(place) + '</div><div class="bp">' + esc([c.boletera, c.promotor].filter(Boolean).join(' · ')) + '</div>' +
      pubLines(concUrl(c.id)).map(function (l) { return '<div class="pub">' + esc(l) + '</div>'; }).join('') +
      (c.origen === 'manual' && !c.revisado ? '<div class="manual">Manual · por revisar</div>' : '') +
      '<div class="cbtns"><button class="promo" data-promo="' + c.id + '">PROMOVER</button>' + (bandFor(c) ? '<button class="promo alt" data-band="' + c.id + '">CARRUSEL</button>' : '') + '</div></div>' +
      (isU ? '<span class="badge">Publicado</span>' : '') + '</div>';
  }
  function bindConcCards(root) {
    $$(root + ' [data-promo]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); promote(+b.dataset.promo); }; });
    $$(root + ' [data-band]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); openBand(+b.dataset.band); }; });
    $$(root + ' .ccard').forEach(function (c) {
      var timer = null;
      c.addEventListener('pointerdown', function () { timer = setTimeout(function () { var x = concById(+c.dataset.cid); if (x) usedSheet({ url: concUrl(x.id), name: x.banda }); }, 550); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { c.addEventListener(ev, function () { clearTimeout(timer); }); });
      c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
  }
  function concById(id) { return concerts.filter(function (c) { return c.id === id; })[0]; }
  function renderConc() {
    $('#conc-list').classList.toggle('hidden', ctab !== 'prox');
    $('#cal').classList.toggle('hidden', ctab !== 'cal');
    if (ctab === 'prox') {
      var list = concerts.filter(function (c) { return upcoming(c).length; });
      $('#conc-list').innerHTML = list.length ? list.map(function (c) { return concCard(c); }).join('') : (concLoaded ? '<p class="empty">Todavía no hay conciertos próximos. Mándale a Claude las ligas o los pósters.</p>' : '');
      bindConcCards('#conc-list');
    } else renderCal();
  }
  function eventsOn(day) {
    var out = []; concerts.forEach(function (c) { (c.fechas || []).forEach(function (f) { if (f.fecha === day) out.push(c); }); }); return out;
  }
  function renderCal() {
    if (!calMonth) { var n = new Date(); calMonth = { y: n.getFullYear(), m: n.getMonth() }; var nx = concerts.map(upcoming).filter(function (u) { return u.length; }).map(function (u) { return u[0].fecha; }).sort()[0]; if (nx && !concerts.some(function (c) { return (c.fechas || []).some(function (f) { return (f.fecha || '').slice(0, 7) === todayStr().slice(0, 7); }); })) { calMonth = { y: +nx.slice(0, 4), m: +nx.slice(5, 7) - 1 }; } }
    var y = calMonth.y, m = calMonth.m, first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), t = todayStr();
    $('#cal-title').textContent = MES_L[m] + ' ' + y;
    var h = ['D', 'L', 'M', 'M', 'J', 'V', 'S'].map(function (d) { return '<div class="dw">' + d + '</div>'; }).join('');
    for (var i = 0; i < first; i++) h += '<div></div>';
    for (var d = 1; d <= days; d++) {
      var ds = y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + d).slice(-2), ev = eventsOn(ds);
      h += '<button class="d' + (ev.length ? ' has' : '') + (ds === t ? ' today' : '') + (ds === calSel ? ' sel' : '') + '" data-day="' + ds + '">' + d +
        (ev.length ? '<i>' + ev.slice(0, 3).map(function () { return '<b></b>'; }).join('') + '</i>' : '') + '</button>';
    }
    $('#cal-grid').innerHTML = h;
    $$('#cal-grid [data-day]').forEach(function (b) { b.onclick = function () { calSel = b.dataset.day; renderCal(); }; });
    var sel = calSel && calSel.slice(0, 7) === y + '-' + ('0' + (m + 1)).slice(-2) ? calSel : null, evs = sel ? eventsOn(sel) : [];
    $('#cal-day').innerHTML = sel ? (evs.length ? evs.map(function (c) { return concCard(c, sel); }).join('') : '<p class="empty">Sin conciertos ese día.</p>') : '';
    bindConcCards('#cal-day');
    $('#cal-hint').classList.toggle('hidden', !!sel);
    $('#cal-make').disabled = !monthRowsOf(y, m).length; $('#cal-make').style.opacity = monthRowsOf(y, m).length ? '' : '.4';
  }
  $('#cal-prev').onclick = function () { calMonth.m--; if (calMonth.m < 0) { calMonth.m = 11; calMonth.y--; } renderCal(); };
  $('#cal-next').onclick = function () { calMonth.m++; if (calMonth.m > 11) { calMonth.m = 0; calMonth.y++; } renderCal(); };
  function monthRowsOf(y, m) {
    var pre = y + '-' + ('0' + (m + 1)).slice(-2), rows = [];
    concerts.forEach(function (c) { (c.fechas || []).forEach(function (f) { if ((f.fecha || '').slice(0, 7) === pre) rows.push({ fecha: f.fecha, banda: c.banda, ciudad: shortCity(f.ciudad), lugar: f.lugar }); }); });
    return rows.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
  }
  function shortCity(c) { return /^ciudad de m[eé]xico$/i.test((c || '').trim()) ? 'CDMX' : c || ''; }
  $('#cal-make').onclick = function () {
    var y = calMonth.y, m = calMonth.m, rows = monthRowsOf(y, m); if (!rows.length) return;
    var label = MES_L[m] + ' ' + y, it = { kind: 'mes', url: 'mes:' + y + '-' + ('0' + (m + 1)).slice(-2), month: { label: label, rows: rows }, translated: true, caption: monthCaption(label, rows) };
    if (st && st.format === 'reel') st.format = 'post';
    openEditor(it);
  };
  function promote(id) {
    var c = concById(id); if (!c) return;
    var it = { kind: 'concierto', url: concUrl(c.id), img: c.poster_url || '', link: c.fuente_url || '', name: c.banda, translated: true,
      concert: { banda: c.banda, gira: c.gira || '', tag: (c.fechas || []).length > 1 ? 'GIRA' : 'CONCIERTO', boletera: shortTickets(c.boletera), promotor: c.promotor || '', fechas: (upcoming(c).length ? upcoming(c) : c.fechas || []).map(function (f) { return { fecha: f.fecha || '', ciudad: f.ciudad || '', lugar: f.lugar || '', boletera: f.boletera || '' }; }) },
      caption: concertCaption(c) };
    openEditor(it);
  }
  // En la imagen la boletera va corta ("FunTicket y taquilla del Foro…" → "FunTicket"); el caption lleva el texto completo.
  function shortTickets(b) { return String(b || '').split(/\s+y\s+|,|\//)[0].trim(); }
  function longDate(f) {
    var d = f && /^(\d{4})-(\d{2})-(\d{2})/.exec(f.fecha || ''); if (!d) return '';
    var dt = new Date(+d[1], +d[2] - 1, +d[3]);
    return DOW_L[dt.getDay()].charAt(0).toUpperCase() + DOW_L[dt.getDay()].slice(1) + ' ' + dt.getDate() + ' de ' + MES_L[dt.getMonth()].toLowerCase() + ' de ' + dt.getFullYear();
  }
  // Caption automático del concierto: fechas, boletos, precios por zona y promotor.
  function concertCaption(c) {
    var fs = upcoming(c).length ? upcoming(c) : c.fechas || [], L = [];
    L.push('🤘 ' + upper(c.banda) + (fs.length > 1 ? ' llega de gira a México' : ' en concierto'));
    if (c.gira) L.push(c.gira);
    L.push('');
    L.push(fs.length > 1 ? '📅 Fechas:' : '📅 Fecha:');
    var perDate = fs.some(function (f) { return f.boletera; });
    fs.forEach(function (f) {
      L.push((fs.length > 1 ? '• ' : '') + longDate(f) + ' · ' + [f.ciudad, f.lugar].filter(Boolean).join(', ') + (perDate && f.boletera ? ' · Boletos en ' + f.boletera : ''));
    });
    if (c.boletera && !perDate) { L.push(''); L.push('🎟️ Boletos disponibles en ' + c.boletera); }
    if (c.preventa) L.push('🗓️ ' + c.preventa);
    if (c.precios) {
      L.push(''); L.push('💲 Precios:');
      String(c.precios).split(/\s*[·|;\n]\s*/).filter(Boolean).forEach(function (p) { L.push('• ' + p.trim()); });
    }
    if (c.promotor) { L.push(''); L.push('🎤 Presentado por ' + c.promotor); }
    if (c.notas && !/^datos del p[oó]ster/i.test(c.notas)) { L.push(''); L.push('ℹ️ ' + c.notas); }
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function upper(x) { return String(x || '').toLocaleUpperCase('es-MX'); }
  function monthCaption(label, rows) {
    var L = ['🤘 Conciertos de metal en México · ' + label.charAt(0) + label.slice(1).toLowerCase(), ''];
    rows.forEach(function (r) { var b = MNRender.dateBits(r); L.push('• ' + b.day + ' ' + b.mon.toLowerCase() + ' · ' + r.banda + ' · ' + [r.ciudad, r.lugar].filter(Boolean).join(', ')); });
    L.push(''); L.push('Guarda este post y desliza para ver cada concierto.');
    return L.join('\n');
  }
  // v2.6: todo el texto del concierto se edita (cada fecha, ciudad y lugar; textos y logos de boletos y promotor). Sin horario de puertas.
  function fillConcertBox() {
    if (!st || st.kind !== 'concierto') return;
    var c = st.concert;
    if (c.tkLabel == null) c.tkLabel = 'BOLETOS DISPONIBLES EN'; if (c.prLabel == null) c.prLabel = 'PRESENTADO POR';
    $('#k-banda').value = c.banda || ''; $('#k-gira').value = c.gira || ''; $('#k-boletera').value = c.boletera || ''; $('#k-promotor').value = c.promotor || '';
    $('#k-tkLabel').value = c.tkLabel; $('#k-prLabel').value = c.prLabel;
    $$('#k-tag .chip').forEach(function (b) { b.classList.toggle('on', b.dataset.tag === c.tag); });
    $$('#k-style .chip').forEach(function (b) { b.classList.toggle('on', b.dataset.cs === (st.cstyle || 'poster')); });
    $('#k-tag').previousElementSibling.classList.toggle('hidden', st.cstyle !== 'clasica'); $('#k-tag').classList.toggle('hidden', st.cstyle !== 'clasica');
    $('#k-gira').classList.toggle('hidden', st.cstyle !== 'clasica'); $('#k-gira').previousElementSibling.classList.toggle('hidden', st.cstyle !== 'clasica');
    renderKFechas();
  }
  function renderKFechas() {
    var c = st.concert, fs = c.fechas || (c.fechas = []);
    $('#k-fechas').innerHTML = fs.map(function (f, i) {
      return '<div class="k-fecha"><input type="date" class="inp" data-ki="' + i + '" data-kf="fecha" value="' + esc(f.fecha || '') + '">' +
        '<input class="inp" data-ki="' + i + '" data-kf="ciudad" maxlength="60" placeholder="Ciudad" value="' + esc(f.ciudad || '') + '">' +
        '<input class="inp" data-ki="' + i + '" data-kf="lugar" maxlength="80" placeholder="Lugar" value="' + esc(f.lugar || '') + '">' +
        '<button class="chip sm ghost" data-krm="' + i + '" aria-label="Quitar fecha">×</button></div>';
    }).join('') || '<span class="note">Sin fechas</span>';
    $$('#k-fechas [data-kf]').forEach(function (inp) {
      inp.oninput = function () { var f = st.concert.fechas[+inp.dataset.ki]; f[inp.dataset.kf] = inp.value; delete f.puertas; delete f.hora; changed(); };
    });
    $$('#k-fechas [data-krm]').forEach(function (b) { b.onclick = function () { st.concert.fechas.splice(+b.dataset.krm, 1); renderKFechas(); changed(); }; });
  }
  $('#k-add-fecha').onclick = function () { if (!st || !st.concert) return; (st.concert.fechas = st.concert.fechas || []).push({ fecha: '', ciudad: '', lugar: '' }); renderKFechas(); changed(); };
  ['banda', 'gira', 'boletera', 'promotor', 'tkLabel', 'prLabel'].forEach(function (k) {
    $('#k-' + k).oninput = function () {
      if (!st || !st.concert) return; st.concert[k] = this.value; if (k === 'banda') st.name = this.value;
      if (k === 'boletera' || k === 'promotor') { clearTimeout(this._t); this._t = setTimeout(loadCredLogos, 400); }
      selSig = ''; changed();
    };
  });
  $$('#k-style .chip').forEach(function (b) { b.onclick = function () { if (!st) return; st.cstyle = b.dataset.cs; sel = null; selSig = ''; fillConcertBox(); changed(); restartLoop(); }; });
  $$('#k-tag .chip').forEach(function (b) { b.onclick = function () { if (!st || !st.concert) return; st.concert.tag = b.dataset.tag; fillConcertBox(); changed(); }; });
  // Inicio: botones POSTS / CONCIERTOS y pestañas Próximos / Calendario.
  $$('#home-seg button').forEach(function (b) {
    b.onclick = function () {
      home = b.dataset.home;
      $$('#home-seg button').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('#home-posts').classList.toggle('hidden', home !== 'posts'); $('#home-conc').classList.toggle('hidden', home !== 'conc');
      if (home === 'conc') { if (!concLoaded) loadConcerts(); else renderConc(); }
    };
  });
  $$('.ctab').forEach(function (b) {
    b.onclick = function () { ctab = b.dataset.ctab; $$('.ctab').forEach(function (x) { x.classList.toggle('active', x === b); }); renderConc(); };
  });

  /* ---------- Buscador de imágenes ---------- */
  function decodeEntities(s) { var t = document.createElement('textarea'); t.innerHTML = s; return t.value; }
  function searchBing(q) {
    var u = 'https://www.bing.com/images/search?q=' + encodeURIComponent(q) + '&form=HDRSC2&first=1&qft=+filterui:imagesize-large';
    return nget(u, 'text').then(function (r) {
      var out = [], re = /\sm="(\{[^"]*?\})"/g, m;
      while ((m = re.exec(r.data)) && out.length < 60) {
        try {
          var j = JSON.parse(decodeEntities(m[1]));
          if (j.murl) out.push({ full: j.murl, thumb: j.turl || j.murl });
        } catch (e) {}
      }
      return out;
    });
  }
  function runSearch() {
    var q = $('#s-q').value.trim(); if (!q) return;
    var msg = $('#s-msg'), grid = $('#s-grid');
    msg.textContent = 'Buscando…'; msg.classList.remove('err'); grid.innerHTML = '';
    searchBing(q).then(function (res) {
      if (!res.length) { msg.textContent = 'No encontré imágenes. Prueba con otras palabras.'; return; }
      msg.textContent = 'Toca una imagen para usarla.';
      grid.innerHTML = res.map(function (x, i) { return '<img loading="lazy" referrerpolicy="no-referrer" data-i="' + i + '" src="' + esc(x.thumb) + '">'; }).join('');
      $$('#s-grid img').forEach(function (im) {
        im.onerror = function () { im.remove(); };
        im.onclick = function () {
          var x = res[+im.dataset.i];
          back();
          setPhotoFromUrl(x.full).catch(function () { return setPhotoFromUrl(x.thumb); })
            .catch(function () { toast('No pude descargar esa imagen. Elige otra.'); });
        };
      });
    }).catch(function (e) { msg.textContent = 'No pude buscar imágenes: ' + e.message; msg.classList.add('err'); });
  }
  $('#b-photo-search').onclick = function () {
    var q = (st.name || st.headline || 'metal') + (st.name ? ' live' : '');
    if (A && A.isWeb && A.openImageSearch) { // v2.7: en la web, elegir entre verticales HD o todas
      showSheet('Buscar imágenes', [{ label: 'Verticales en alta calidad', primary: true, fn: function () { A.openImageSearch(q, false); } }, { label: 'Todas las imágenes', fn: function () { A.openImageSearch(q, true); } }]); return; }
    if (A && A.openImageSearch) { A.openImageSearch(q); return; } // Google Imágenes dentro de la app (verticales HD; botón "Todas")
    $('#s-q').value = q;
    show('v-search'); runSearch();
  };
  window.__pickedImage = function (u) {
    if (!st) return;
    if (/^data:image\//.test(u)) {
      loadImg(u).then(function (im) {
        addImage(im);
        if (im.width < 600) toast('Esa es una miniatura. Para mejor calidad, abre la foto grande antes de elegirla.', 4500);
      });
      return;
    }
    setPhotoFromUrl(u).catch(function () { toast('No pude descargar esa imagen. Ábrela grande o elige otra.', 4000); });
  };
  $('#s-back').onclick = back;
  $('#s-go').onclick = runSearch;
  $('#s-q').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); this.blur(); runSearch(); } };

  /* ---------- Ajustes ---------- */
  var CFG_FIELDS = ['sigMorfosis', 'morfosisCta', 'sigMemes', 'memesBar1', 'memesBar2', 'supaUrl', 'supaKey', 'table'];
  function fillSettings() {
    CFG_FIELDS.forEach(function (k) { $('#c-' + k).value = cfg[k] || ''; });
    $('#c-feeds').value = (cfg.feeds || []).map(function (f) { return f[0] + ' | ' + f[1]; }).join('\n');
    var L = window.MN_LOGOS || {};
    $('#lg-morfosis').src = cfg.logoMorfosis || L.morfosis || ''; $('#lg-memes').src = cfg.logoMemes || L.memes || '';
    $('#ver').textContent = 'MMMX News ' + (A && A.appVersion ? A.appVersion() : 'web');
  }
  $('#btn-settings').onclick = function () { fillSettings(); show('v-settings'); };
  $('#st-back').onclick = back;
  $('#st-save').onclick = function () {
    CFG_FIELDS.forEach(function (k) { cfg[k] = $('#c-' + k).value; });
    cfg.feeds = $('#c-feeds').value.split('\n').map(function (l) {
      var p = l.split('|'); return p.length >= 2 ? [p[0].trim(), p.slice(1).join('|').trim()] : null;
    }).filter(function (x) { return x && x[1]; });
    saveCfg(); loadLogos(); toast('Ajustes guardados'); liveItems = []; dayItems = [];
    back(); refresh();
  };
  var logoTarget = null;
  $$('[data-logo]').forEach(function (b) { b.onclick = function () { logoTarget = b.dataset.logo; $('#logo-file').click(); }; });
  $$('[data-logo-clear]').forEach(function (b) { b.onclick = function () { cfg[b.dataset.logoClear] = null; saveCfg(); fillSettings(); loadLogos(); toast('Logo quitado'); }; });
  $('#logo-file').onchange = function () {
    var f = this.files && this.files[0]; if (!f || !logoTarget) return;
    var fr = new FileReader(), key = logoTarget;
    fr.onload = function () {
      // Reduce el logo a máx. 900 px para que quepa en el almacenamiento de la app.
      loadImg(fr.result).then(function (im) {
        var s = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        cfg[key] = c.toDataURL('image/png'); saveCfg(); fillSettings(); loadLogos(); toast('Logo cargado');
      });
    };
    fr.readAsDataURL(f); this.value = '';
  };

  /* ---------- Pantalla de usuario ---------- */
  var pickU = null;
  function buildUsers() {
    pickU = user ? user.ini : USERS[0][1];
    $('#u-grid').innerHTML = USERS.map(function (u) {
      return '<button class="ubtn" data-ini="' + u[1] + '"><b>' + u[1] + '</b><span>' + u[0] + '</span></button>';
    }).join('');
    function mark() {
      $$('#u-grid .ubtn').forEach(function (b) { b.classList.toggle('on', b.dataset.ini === pickU); });
      var u = USERS.filter(function (x) { return x[1] === pickU; })[0];
      $('#u-go').textContent = 'Entrar como ' + (u ? u[0] : '');
    }
    $$('#u-grid .ubtn').forEach(function (b) { b.onclick = function () { pickU = b.dataset.ini; mark(); }; });
    mark();
    var L = window.MN_LOGOS || {}; if (L.rockrphoto) $('#u-powered').src = L.rockrphoto;
  }
  $('#u-go').onclick = function () {
    var u = USERS.filter(function (x) { return x[1] === pickU; })[0]; if (!u) return;
    saveUser({ name: u[0], ini: u[1] }); whoLine();
    if (stack.length > 1) back(); else { $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'v-list'); }); stack = ['v-list']; }
    renderList();
  };
  function whoLine() { $('#who').innerHTML = user ? 'Publica: <b>' + esc(user.name) + ' (' + esc(user.ini) + ')</b> · <u>cambiar</u>' : 'Elige tu usuario'; }
  $('#who').onclick = function () { buildUsers(); show('v-user'); };
  (function headerLogos() { var L = window.MN_LOGOS || {}; if (L.morfosis) $('#hl-morfosis').src = L.morfosis; if (L.memes) $('#hl-memes').src = L.memes; })();
  whoLine();
  if (!user) { buildUsers(); $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'v-user'); }); stack = ['v-user']; }

  /* ---------- Inicio ---------- */
  Promise.all([
    document.fonts.load('80px "Anton"'), document.fonts.load('80px "Bebas Neue"'), document.fonts.load('40px "Oswald"'), loadLogos()
  ]).catch(function () {}).then(function () { refresh(); });
})();
