/* Shared code for the zest-creator harness pages (embed.html, review.html,
 * editor.html). They stand in for the Zest wrapper pages so a package can be
 * tried and tested without a Zest server or Canvas. The messages they send and
 * answer mirror zest-server 1.6.0 (commit 1759142): src/routes/embed.js,
 * review.js and editor.js, and src/utils/html.js for the sandbox and allow
 * attributes. "The server" here is localStorage of this page (key
 * zest-harness:<slug>), so saved work and submissions survive a reload of the
 * harness; ?fresh=1 wipes it.
 *
 * Everything that crosses the frame boundary is recorded in window.__zest
 * (zest-verify reads it):
 *   messages    [{ dir: 'in' | 'out', type, data, t }]   in = from the content
 *   submissions [{ score, maxScore, artifacts, comment, clientSubmitId, bytes, outcome }]
 *   saves, loads, deletes, stateBytes, contexts
 */
(function () {
  'use strict';

  // src/utils/html.js
  var CONTROLLED_FEATURES = ['fullscreen', 'camera', 'microphone', 'geolocation', 'clipboard-write', 'encrypted-media', 'picture-in-picture', 'accelerometer', 'gyroscope'];
  var DEFAULT_SANDBOX = ['allow-scripts', 'allow-same-origin', 'allow-popups', 'allow-forms'];
  var SANDBOX_MAP = { allowScripts: 'allow-scripts', allowSameOrigin: 'allow-same-origin', allowPopups: 'allow-popups', allowForms: 'allow-forms', allowModals: 'allow-modals', allowTopNavigation: 'allow-top-navigation', allowPresentation: 'allow-presentation', allowDownloads: 'allow-downloads' };

  function sandboxTokens(override) {
    if (override === null || override === undefined) return DEFAULT_SANDBOX.join(' ');
    if (Object.prototype.toString.call(override) === '[object Array]') return override.length ? override.join(' ') : '';
    if (typeof override === 'object') {
      var t = [], k;
      for (k in SANDBOX_MAP) if (override[k] === true) t.push(SANDBOX_MAP[k]);
      return t.length ? t.join(' ') : DEFAULT_SANDBOX.join(' ');
    }
    return DEFAULT_SANDBOX.join(' ');
  }
  function allowAttr(permissions) {
    return CONTROLLED_FEATURES.map(function (f) { return permissions.indexOf(f) >= 0 ? f + ' *' : f + " 'none'"; }).join('; ');
  }

  var q = new URLSearchParams(location.search);
  function json(name, fallback) {
    var v = q.get(name);
    if (v === null || v === '') return fallback;
    try { return JSON.parse(v); } catch (e) { console.warn('harness: ?' + name + ' is not JSON'); return fallback; }
  }

  var slug = q.get('zest') || '';
  var storeKey = 'zest-harness:' + slug;
  if (q.get('fresh') === '1') { try { localStorage.removeItem(storeKey); } catch (e) { /* ignore */ } }
  function load() { try { return JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { return {}; } }
  function store(fn) { var s = load(); fn(s); try { localStorage.setItem(storeKey, JSON.stringify(s)); } catch (e) { console.warn('harness: store full'); } return s; }

  var rec = window.__zest = { messages: [], submissions: [], saves: 0, loads: 0, deletes: 0, stateBytes: 0, contexts: 0, ready: false };
  var t0 = Date.now();
  function note(dir, data) {
    rec.messages.push({ dir: dir, type: data && data.type, data: data, t: Date.now() - t0 });
  }

  var H = window.ZestHarness = {
    query: q, json: json, slug: slug, record: rec, store: store, load: load,
    sandboxTokens: sandboxTokens, allowAttr: allowAttr,
    /** Fetch /__zest/<slug>/manifest: { spec, answerKey, assessmentConfig }. */
    manifest: function () {
      return fetch('/__zest/' + encodeURIComponent(slug) + '/manifest').then(function (r) {
        if (!r.ok) throw new Error('unknown zest "' + slug + '": open /harness/<page>.html?zest=<slug>');
        return r.json();
      });
    },
    /** Set sandbox and allow on the content iframe as the wrapper does. */
    frameAttrs: function (iframe, spec, fsOverride) {
      var perms = (spec.permissions || []).slice();
      if (fsOverride === '1' && perms.indexOf('fullscreen') < 0) perms.push('fullscreen');
      if (fsOverride === '0') perms = perms.filter(function (p) { return p !== 'fullscreen'; });
      iframe.setAttribute('sandbox', sandboxTokens(spec.sandbox));
      iframe.setAttribute('allow', allowAttr(perms));
      return perms;
    },
    post: function (iframe, msg) {
      note('out', msg);
      try { iframe.contentWindow.postMessage(msg, '*'); } catch (e) { console.error('harness: post failed', e); }
    },
    listen: function (iframe, handler) {
      window.addEventListener('message', function (event) {
        if (event.source !== iframe.contentWindow) return;
        var d = event.data;
        if (!d || typeof d.type !== 'string') return;
        note('in', d);
        handler(d);
      });
    },
    /** The resolved assessment config: ?config=none|package|<JSON>, then an editor override. */
    assessmentConfig: function (m) {
      var c = q.get('config');
      if (c === 'none') return null;
      if (c && c !== 'package') return json('config', null);
      var s = load();
      if (s.configOverride !== undefined && s.configOverride !== null) return s.configOverride;
      return m.assessmentConfig || null;
    },
    /** Parameters as the server sends them: only what the placement set, coerced by the declared type. */
    parameters: function (spec) {
      var given = json('params', null);
      if (!given) return null;
      var defs = {}, out = {}, k, list = spec.parameters || [];
      if (Object.prototype.toString.call(list) === '[object Array]') list.forEach(function (p) { if (p && p.key) defs[p.key] = p; });
      else defs = list;
      for (k in given) {
        var v = given[k], d = defs[k];
        if (typeof v === 'string' && d) v = d.type === 'number' ? Number(v) : d.type === 'boolean' ? v === 'true' : v;
        out[k] = v;
      }
      return Object.keys(out).length ? out : null;
    },
    hideLoading: function () {
      var o = document.getElementById('loading-overlay');
      if (o) { o.className += ' hidden'; setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 400); }
    },
    fail: function (msg) {
      document.body.innerHTML = '<p style="font:14px system-ui;padding:24px;color:#900">' + String(msg).replace(/</g, '&lt;') + '</p>';
      rec.error = msg;
    }
  };
})();
