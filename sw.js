/* KNET local build — offline app shell */
var CACHE = 'knet-local-v309';
var SHELL = ['/', '/index.html', '/app.js', '/style.css', '/ocr-reader.js'];
var ASSETS = [
  './',
  './index.html',
  './app.js',
  './ocr-reader.js',
  './style.css',
  './knet-logo.png',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  // مشاركة من تطبيق تاني (share_target POST): النص مابيتكتبش في اللينك خالص.
  // بنستقبل الـPOST هنا، بنحفظه في كاش مؤقت، وبنحوّل الصفحة على ?shared=1
  if (req.method === 'POST' && req.mode === 'navigate') {
    var pu = new URL(req.url);
    if (pu.origin === location.origin) {
      e.respondWith(
        req.formData().then(function (fd) {
          var payload = {
            title: String(fd.get('title') || ''),
            text: String(fd.get('text') || ''),
            url: String(fd.get('url') || ''),
            at: Date.now()
          };
          return caches.open('knet-share').then(function (c) {
            return c.put('/__share', new Response(JSON.stringify(payload), {
              headers: { 'content-type': 'application/json' }
            }));
          }).then(function () {
            return Response.redirect('./?shared=1', 303);
          });
        }).catch(function () {
          return Response.redirect('./?shared=err', 303);
        })
      );
      return;
    }
  }
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // ?__fresh: the page asking what the server has right now (used to show the new build stamp)
  if (url.searchParams.has('__fresh')) {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).catch(function () { return caches.match('./app.js'); })
    );
    return;
  }

  // The shell (page, script, style) comes from the network first when there is one, so a new
  // build lands on the very next open instead of waiting for an update cycle. Offline it still
  // falls back to the cache, and the icons/logo stay cache-first for speed.
  // Only the app's own entry points get the shell treatment. Any other page on the domain
  // (a test page, a download, anything) must never be answered with the cached app shell.
  var appNav = (req.mode === 'navigate') && (/\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname));
  var shell = appNav || SHELL.some(function (p) { return p === url.pathname || (p.length > 1 && url.pathname.slice(-p.length) === p); });

  if (shell) {
    e.respondWith(
      new Promise(function (resolve) {
        var done = false;
        var finish = function (res) { if (!done) { done = true; resolve(res); } };
        var fallback = function () {
          caches.match(req, { ignoreSearch: true }).then(function (hit) {
            finish(hit || caches.match('./index.html'));
          }).catch(function () { finish(Response.error()); });
        };
        var timer = setTimeout(fallback, 2500);
        fetch(req, { cache: 'no-store' }).then(function (res) {
          clearTimeout(timer);
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
          }
          finish(res);
        }).catch(function () {
          clearTimeout(timer);
          fallback();
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        return res;
      }).catch(function () {
        if (appNav) return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});

// دوس على التنبيه يفتح التطبيق
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(location.origin) === 0 && 'focus' in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
