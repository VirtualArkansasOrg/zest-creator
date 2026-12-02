/* zest-creator vendored copy of zest-server public/zest-bridge.js (MIT, Virtual Arkansas).
 * Source: zest-server 1.6.0, commit 1759142, bridge 3.2.1.
 * Served by scripts/zest-serve.js and zest-verify.js at /public/zest-bridge.js. Do not edit;
 * refresh with: node scripts/sync-bridge.js --from <zest-server checkout>
 * sha256: fb1837b9f92988d51b853f7cf7131286f87e03f02a637f3b0cbe4c8f4012ef10
 */
/**
 * Zest Bridge API v3.0
 * Include in your interactive content to access LTI user context and communicate
 * with the Zest viewer wrapper.
 *
 * Usage:
 *   <script src="https://YOUR_ZEST_SERVER/public/zest-bridge.js"></script>
 *
 * API:
 *   Zest.version                  — string (e.g. "3.0.0")
 *   Zest.getUser()                — { id, name, email, roles, courseId, courseTitle } or null
 *   Zest.isStudent()              — boolean
 *   Zest.isTeacher()              — boolean
 *   Zest.setHeight(px)            — resize iframe
 *   Zest.onReady(callback)        — fires when context is received
 *   Zest.getContext()             — full context object or null
 *   Zest.isReviewMode()           — boolean
 *   Zest.getSubmission()          — submission data or null
 *   Zest.getAnswerKey()           — answer key data or null (review mode only)
 *   Zest.getParameters()          — all per-placement parameters or null
 *   Zest.getParameter(key, default) — single parameter with fallback
 *   Zest.submitScore(score, options) — Promise (auto-graded)
 *   Zest.submitWork(options)         — Promise (teacher-graded, no score)
 *
 * Version Negotiation (v3.0):
 *   Zest.getServerInfo()          — Promise<{ specVersion, bridgeVersion, serverVersion, capabilities[] }>
 *   Zest.supportsCapability(name) — boolean (checks cached capabilities)
 *
 * External Tab Mode (v3.0):
 *   Automatically detected when content runs in a standalone browser tab
 *   (not nested in an LTI iframe). Bridge reads context from sessionStorage
 *   and makes direct API calls instead of postMessage relay.
 *   Zest.isExternalTab()          — boolean
 *
 * State Persistence (v2.0):
 *   Zest.saveState(data)          — save work-in-progress (localStorage + server sync)
 *   Zest.loadState()              — Promise<data|null> (best of localStorage/server)
 *   Zest.undo()                   — previous state or null (in-memory)
 *   Zest.redo()                   — next state or null (in-memory)
 *   Zest.hasUnsyncedChanges()     — boolean
 *   Zest.onSyncStatus(callback)   — fires with 'syncing'|'synced'|'dirty'|'error'
 *   Zest.clearState()             — Promise — clear all saved state
 *
 * Content Config (Sprint 9.5):
 *   Zest.getAssessmentConfig()    — assessment config from launch context (synchronous)
 *   Zest.getConfig(assignmentId?)          — Promise<{success, config, source, error}> — load config from server
 *   Zest.saveConfig(data, assignmentId?)   — Promise<{success, error}> — save config to server
 *   Zest.deleteConfig(assignmentId?)       — Promise<{success, error}> — delete config from server
 *     (assignmentId omitted: the content-level config, as in 3.0; given: a per-assignment
 *      override, when the server has ZEST_CONFIG_PER_ASSIGNMENT on; '' means content-level)
 *
 * 3.1 (server 1.2): submissions carry a clientSubmitId so a retry never creates a
 *   second gradebook entry; state saves carry baseVersion/clientUpdatedAt and the
 *   result may say conflict: true; a sync runs 5 s after a save and when the tab is
 *   hidden; a 401 sets sync status 'expired' (reopen from Canvas) and localStorage
 *   keeps the draft.
 */
(function () {
  'use strict';

  // ============================================================
  // Minimal MD5 implementation (RFC 1321)
  // Used for hash-based skip on state saves. Not for security.
  // ============================================================
  var _md5 = (function () {
    function safeAdd(x, y) {
      var lsw = (x & 0xffff) + (y & 0xffff);
      var msw = (x >> 16) + (y >> 16) + (lsw >> 16);
      return (msw << 16) | (lsw & 0xffff);
    }
    function bitRotateLeft(num, cnt) {
      return (num << cnt) | (num >>> (32 - cnt));
    }
    function md5cmn(q, a, b, x, s, t) {
      return safeAdd(bitRotateLeft(safeAdd(safeAdd(a, q), safeAdd(x, t)), s), b);
    }
    function md5ff(a, b, c, d, x, s, t) { return md5cmn((b & c) | ((~b) & d), a, b, x, s, t); }
    function md5gg(a, b, c, d, x, s, t) { return md5cmn((b & d) | (c & (~d)), a, b, x, s, t); }
    function md5hh(a, b, c, d, x, s, t) { return md5cmn(b ^ c ^ d, a, b, x, s, t); }
    function md5ii(a, b, c, d, x, s, t) { return md5cmn(c ^ (b | (~d)), a, b, x, s, t); }

    function binlMD5(x, len) {
      x[len >> 5] |= 0x80 << (len % 32);
      x[((len + 64) >>> 9 << 4) + 14] = len;
      var a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
      for (var i = 0; i < x.length; i += 16) {
        var olda = a, oldb = b, oldc = c, oldd = d;
        a = md5ff(a, b, c, d, x[i],      7, -680876936);  d = md5ff(d, a, b, c, x[i+1],  12, -389564586);
        c = md5ff(c, d, a, b, x[i+2],  17,  606105819);  b = md5ff(b, c, d, a, x[i+3],  22, -1044525330);
        a = md5ff(a, b, c, d, x[i+4],   7, -176418897);  d = md5ff(d, a, b, c, x[i+5],  12,  1200080426);
        c = md5ff(c, d, a, b, x[i+6],  17, -1473231341); b = md5ff(b, c, d, a, x[i+7],  22, -45705983);
        a = md5ff(a, b, c, d, x[i+8],   7,  1770035416); d = md5ff(d, a, b, c, x[i+9],  12, -1958414417);
        c = md5ff(c, d, a, b, x[i+10], 17, -42063);      b = md5ff(b, c, d, a, x[i+11], 22, -1990404162);
        a = md5ff(a, b, c, d, x[i+12],  7,  1804603682); d = md5ff(d, a, b, c, x[i+13], 12, -40341101);
        c = md5ff(c, d, a, b, x[i+14], 17, -1502002290); b = md5ff(b, c, d, a, x[i+15], 22,  1236535329);

        a = md5gg(a, b, c, d, x[i+1],   5, -165796510);  d = md5gg(d, a, b, c, x[i+6],   9, -1069501632);
        c = md5gg(c, d, a, b, x[i+11], 14,  643717713);  b = md5gg(b, c, d, a, x[i],    20, -373897302);
        a = md5gg(a, b, c, d, x[i+5],   5, -701558691);  d = md5gg(d, a, b, c, x[i+10],  9,  38016083);
        c = md5gg(c, d, a, b, x[i+15], 14, -660478335);  b = md5gg(b, c, d, a, x[i+4],  20, -405537848);
        a = md5gg(a, b, c, d, x[i+9],   5,  568446438);  d = md5gg(d, a, b, c, x[i+14],  9, -1019803690);
        c = md5gg(c, d, a, b, x[i+3],  14, -187363961);  b = md5gg(b, c, d, a, x[i+8],  20,  1163531501);
        a = md5gg(a, b, c, d, x[i+13],  5, -1444681467); d = md5gg(d, a, b, c, x[i+2],   9, -51403784);
        c = md5gg(c, d, a, b, x[i+7],  14,  1735328473); b = md5gg(b, c, d, a, x[i+12], 20, -1926607734);

        a = md5hh(a, b, c, d, x[i+5],   4, -378558);     d = md5hh(d, a, b, c, x[i+8],  11, -2022574463);
        c = md5hh(c, d, a, b, x[i+11], 16,  1839030562); b = md5hh(b, c, d, a, x[i+14], 23, -35309556);
        a = md5hh(a, b, c, d, x[i+1],   4, -1530992060); d = md5hh(d, a, b, c, x[i+4],  11,  1272893353);
        c = md5hh(c, d, a, b, x[i+7],  16, -155497632);  b = md5hh(b, c, d, a, x[i+10], 23, -1094730640);
        a = md5hh(a, b, c, d, x[i+13],  4,  681279174);  d = md5hh(d, a, b, c, x[i],    11, -358537222);
        c = md5hh(c, d, a, b, x[i+3],  16, -722521979);  b = md5hh(b, c, d, a, x[i+6],  23,  76029189);
        a = md5hh(a, b, c, d, x[i+9],   4, -640364487);  d = md5hh(d, a, b, c, x[i+12], 11, -421815835);
        c = md5hh(c, d, a, b, x[i+15], 16,  530742520);  b = md5hh(b, c, d, a, x[i+2],  23, -995338651);

        a = md5ii(a, b, c, d, x[i],     6, -198630844);  d = md5ii(d, a, b, c, x[i+7],  10,  1126891415);
        c = md5ii(c, d, a, b, x[i+14], 15, -1416354905); b = md5ii(b, c, d, a, x[i+5],  21, -57434055);
        a = md5ii(a, b, c, d, x[i+12],  6,  1700485571); d = md5ii(d, a, b, c, x[i+3],  10, -1894986606);
        c = md5ii(c, d, a, b, x[i+9],  15, -1051523);    b = md5ii(b, c, d, a, x[i],    21, -2054922799);
        a = md5ii(a, b, c, d, x[i+7],   6,  1873313359); d = md5ii(d, a, b, c, x[i+14], 10, -30611744);
        c = md5ii(c, d, a, b, x[i+5],  15, -1560198380); b = md5ii(b, c, d, a, x[i+12], 21,  1309151649);
        a = md5ii(a, b, c, d, x[i+3],   6, -145523070);  d = md5ii(d, a, b, c, x[i+10], 10, -1120210379);
        c = md5ii(c, d, a, b, x[i+1],  15,  718787259);  b = md5ii(b, c, d, a, x[i+8],  21, -343485551);

        a = safeAdd(a, olda); b = safeAdd(b, oldb); c = safeAdd(c, oldc); d = safeAdd(d, oldd);
      }
      return [a, b, c, d];
    }

    function str2binl(str) {
      var bin = [];
      var mask = (1 << 8) - 1;
      for (var i = 0; i < str.length * 8; i += 8) {
        bin[i >> 5] |= (str.charCodeAt(i / 8) & mask) << (i % 32);
      }
      return bin;
    }

    function binl2hex(binarray) {
      var hexTab = '0123456789abcdef';
      var str = '';
      for (var i = 0; i < binarray.length * 32; i += 8) {
        str += hexTab.charAt((binarray[i >> 5] >>> (i % 32)) & 0xf) +
               hexTab.charAt((binarray[i >> 5] >>> (i % 32 + 4)) & 0xf);
      }
      return str;
    }

    // UTF-8 encode then MD5
    function utf8Encode(str) {
      return unescape(encodeURIComponent(str));
    }

    return function md5(str) {
      var s = utf8Encode(str);
      return binl2hex(binlMD5(str2binl(s), s.length * 8));
    };
  })();

  // ============================================================
  // Internal state — existing
  // ============================================================
  var _context = null;
  var _submission = null;
  var _answerKey = null;
  var _ready = false;
  var _readyCallbacks = [];
  var _submitResolvers = {};
  var _submitId = 0;

  // ============================================================
  // Internal state — state persistence (v2.0)
  // ============================================================
  var _undoStack = [];          // Array of previous states (memory-only, per-session)
  var _redoStack = [];          // Array of undone states (memory-only, per-session)
  var _currentState = null;     // Current state data (for undo tracking)
  var _maxUndoSize = 50;        // Max undo history entries
  var _lastSyncedHash = null;   // MD5 hash of last server-synced state
  var _syncTimer = null;        // 60-second sync interval ID
  var _syncStatus = 'synced';   // 'synced' | 'dirty' | 'syncing' | 'error'
  var _syncCallbacks = [];      // onSyncStatus listeners
  var _stateKey = null;         // localStorage key (set after context received)
  var _stateResolvers = {};     // Promise resolvers for state save/load via postMessage
  var _stateId = 0;             // Incrementing ID for state requests
  var _initialLoadDone = false; // Whether loadState has fetched from server yet
  var _serverVersion = null;    // Server-side version of the last state we synced or loaded (3.1)
  var _syncDebounce = null;     // Timer for the 5 s sync after a save (3.1)
  var _expired = false;         // Server answered 401: the launch session is gone (3.1)
  var _resetting = false;       // A new attempt has begun (3.2.1): nothing is saved or synced until the reload

  // ============================================================
  // Internal state — content config (Sprint 9.5)
  // ============================================================
  var _assessmentConfig = null;  // Assessment config (from zest-context message)
  var _configResolvers = {};     // Promise resolvers for config API calls
  var _configId = 0;             // Incrementing ID for config requests

  var SYNC_INTERVAL_MS = 60000; // 60 seconds
  var SYNC_DEBOUNCE_MS = 5000;  // sync this long after the last saveState() (3.1)
  var BEACON_MAX_BYTES = 60000; // sendBeacon payloads above this are unreliable; the timer sync covers them
  // Grade submissions wait for a Canvas round trip; 10 s produced false
  // timeouts (and duplicate submissions on retry) on slow school networks.
  var SUBMIT_TIMEOUT_MS = 30000;

  // Wrapper origin — set dynamically from zest-context message or external tab context.
  // Falls back to current page origin for getServerInfo() if never explicitly set.
  var _wrapperOrigin = null;

  // Server info cache (populated by getServerInfo())
  var _serverInfo = null;
  var _serverInfoPromise = null;

  // External tab mode (v3.0) — when content runs in a standalone browser tab
  var _isExternalTab = false;
  var _toolOrigin = null;    // Zest server URL for direct API calls
  var _ltik = null;          // LTI key for authenticated API calls
  var _contentId = null;     // Content UUID for API endpoints

  // ============================================================
  // Internal helpers — state persistence
  // ============================================================

  function _setSyncStatus(status) {
    if (_syncStatus === status) return;
    _syncStatus = status;
    for (var i = 0; i < _syncCallbacks.length; i++) {
      try { _syncCallbacks[i](status); } catch (e) { /* ignore */ }
    }
  }

  function _getLocalState() {
    if (!_stateKey) return null;
    try {
      var raw = localStorage.getItem(_stateKey);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function _setLocalState(data, hash) {
    if (!_stateKey) return;
    try {
      var entry = {
        data: data,
        hash: hash,
        timestamp: new Date().toISOString()
      };
      localStorage.setItem(_stateKey, JSON.stringify(entry));
    } catch (e) {
      console.error('Zest: Failed to save state to localStorage:', e);
    }
  }

  function _removeLocalState() {
    if (!_stateKey) return;
    try { localStorage.removeItem(_stateKey); } catch (e) { /* ignore */ }
  }

  function _hashState(data) {
    return _md5(JSON.stringify(data));
  }

  /**
   * Send a state save request to the wrapper, which relays to the server.
   * Returns a Promise that resolves with the server response.
   */
  function _serverSaveState(data, hash, opts) {
    opts = opts || {};
    var meta = {
      baseVersion: _serverVersion,
      source: opts.source || 'sync',
      clientUpdatedAt: opts.clientUpdatedAt || new Date().toISOString()
    };
    // External tab mode — direct API call, no postMessage relay needed
    if (_isExternalTab) {
      var assignmentId = (_context && _context.assignmentId) || '';
      return _directFetch('PUT', '/api/state/' + _contentId, {
        state: data,
        hash: hash,
        assignmentId: assignmentId,
        baseVersion: meta.baseVersion,
        source: meta.source,
        clientUpdatedAt: meta.clientUpdatedAt
      }).then(_noteHttpStatus);
    }

    return new Promise(function (resolve) {
      var id = ++_stateId;
      _stateResolvers[id] = { resolve: resolve };

      try {
        var assignmentId = (_context && _context.assignmentId) || '';
        window.parent.postMessage({
          type: 'zest-state-save',
          _stateId: id,
          state: data,
          hash: hash,
          assignmentId: assignmentId,
          baseVersion: meta.baseVersion,
          source: meta.source,
          clientUpdatedAt: meta.clientUpdatedAt
        }, '*');

        // Timeout after 15 seconds
        setTimeout(function () {
          if (_stateResolvers[id]) {
            _stateResolvers[id].resolve({ success: false, error: 'State save timed out' });
            delete _stateResolvers[id];
          }
        }, 15000);
      } catch (e) {
        resolve({ success: false, error: 'Failed to send state save: ' + e.message });
        delete _stateResolvers[id];
      }
    });
  }

  /**
   * Send a state load request to the wrapper, which relays to the server.
   * Returns a Promise that resolves with the server response.
   */
  function _serverLoadState() {
    // External tab mode — direct API call
    if (_isExternalTab) {
      var assignmentId = (_context && _context.assignmentId) || '';
      return _directFetch('GET', '/api/state/' + _contentId + '?assignmentId=' + encodeURIComponent(assignmentId));
    }

    return new Promise(function (resolve) {
      var id = ++_stateId;
      _stateResolvers[id] = { resolve: resolve };

      try {
        var assignmentId = (_context && _context.assignmentId) || '';
        window.parent.postMessage({
          type: 'zest-state-load',
          _stateId: id,
          assignmentId: assignmentId
        }, '*');

        // Timeout after 15 seconds
        setTimeout(function () {
          if (_stateResolvers[id]) {
            _stateResolvers[id].resolve({ success: false, error: 'State load timed out' });
            delete _stateResolvers[id];
          }
        }, 15000);
      } catch (e) {
        resolve({ success: false, error: 'Failed to send state load: ' + e.message });
        delete _stateResolvers[id];
      }
    });
  }

  /**
   * Send a state delete request to the wrapper, which relays to the server.
   */
  function _serverDeleteState() {
    // External tab mode — direct API call
    if (_isExternalTab) {
      var assignmentId = (_context && _context.assignmentId) || '';
      return _directFetch('DELETE', '/api/state/' + _contentId + '?assignmentId=' + encodeURIComponent(assignmentId));
    }

    return new Promise(function (resolve) {
      var id = ++_stateId;
      _stateResolvers[id] = { resolve: resolve };

      try {
        var assignmentId = (_context && _context.assignmentId) || '';
        window.parent.postMessage({
          type: 'zest-state-delete',
          _stateId: id,
          assignmentId: assignmentId
        }, '*');

        setTimeout(function () {
          if (_stateResolvers[id]) {
            _stateResolvers[id].resolve({ success: false, error: 'State delete timed out' });
            delete _stateResolvers[id];
          }
        }, 15000);
      } catch (e) {
        resolve({ success: false, error: 'Failed to send state delete: ' + e.message });
        delete _stateResolvers[id];
      }
    });
  }

  /**
   * Sync dirty state to server. Called by the 60-second timer.
   */
  function _syncToServer() {
    if (_resetting) return;
    if (_syncStatus !== 'dirty') return;

    var local = _getLocalState();
    if (!local || !local.data) return;

    // If hash matches server, nothing to sync
    if (local.hash === _lastSyncedHash) {
      _setSyncStatus('synced');
      return;
    }

    _setSyncStatus('syncing');

    _serverSaveState(local.data, local.hash, { clientUpdatedAt: local.timestamp }).then(function (result) {
      if (result.success) {
        _lastSyncedHash = local.hash;
        if (typeof result.version === 'number') _serverVersion = result.version;
        if (result.conflict) console.warn('Zest: state was also changed elsewhere; this browser\'s copy won (server version ' + result.version + ')');
        // Check if state changed while we were syncing
        var currentLocal = _getLocalState();
        if (currentLocal && currentLocal.hash !== local.hash) {
          _setSyncStatus('dirty');
        } else {
          _setSyncStatus('synced');
        }
      } else if (_expired) {
        // Draft stays in localStorage; nothing more to do until relaunch.
      } else {
        console.error('Zest: Server sync failed:', result.error);
        _setSyncStatus('error');
      }
    });
  }

  /** Sync soon after a save (3.1): debounced so a burst of saves is one request. */
  function _scheduleSync() {
    if (_resetting) return;
    if (_syncDebounce) clearTimeout(_syncDebounce);
    _syncDebounce = setTimeout(function () { _syncDebounce = null; _syncToServer(); }, SYNC_DEBOUNCE_MS);
  }

  /**
   * Start the periodic sync timer. Called once after context is received.
   */
  function _startSyncTimer() {
    if (_syncTimer) return;
    _syncTimer = setInterval(_syncToServer, SYNC_INTERVAL_MS);
    // Sync when the tab is hidden (switching apps on a Chromebook is the common
    // way a session ends); more reliable than beforeunload.
    try {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && _syncStatus === 'dirty') _syncToServer();
      });
    } catch (e) { /* ignore */ }
  }

  /**
   * Initialize state key after context is received.
   */
  function _initStateKey() {
    if (!_context || !_context.contentId || !_context.id) return;
    _stateKey = 'zest-state-' + _context.contentId + '-' + (_context.assignmentId || '') + '-' + _context.id;
    _startSyncTimer();
  }

  // ============================================================
  // Idempotent submissions (3.1)
  // ============================================================

  /**
   * The same payload submitted again (content retrying after a timeout or a
   * network error) gets the same id, so the server returns the first row
   * instead of creating a second gradebook entry. A new attempt is a new
   * submission even when its result is identical (3.2): the id also counts
   * the submissions already made on this assignment, from the launch context
   * plus the ones this page made.
   */
  var _submitsThisLoad = 0;
  function _submissionsSoFar() {
    var a = _context && _context.attempts;
    return (a && typeof a.submissions === 'number') ? a.submissions : _submitsThisLoad;
  }
  function _noteSubmitResult(result) {
    if (result && result.success && !result.duplicate) {
      _submitsThisLoad++;
      var a = _context && _context.attempts;
      if (a) {
        a.submissions = (a.submissions || 0) + 1;
        if (typeof a.used === 'number') a.used += 1;
        if (typeof a.allowed === 'number' && a.allowed >= 0) {
          a.canRetry = ((typeof a.used === 'number') ? a.used : a.submissions) < a.allowed;
        }
      }
    }
    return result;
  }
  function _clientSubmitIdFor(score, options) {
    var opts = options || {};
    var seed = JSON.stringify([_contextKey(), score, opts.maxScore || 100, opts.artifacts || null, opts.comment || null, _submissionsSoFar()]);
    return 'z' + _md5(seed);
  }
  /** undefined = let the wrapper/server decide; '' = content-level; else that assignment. */
  function _scopeArg(assignmentId) {
    if (assignmentId === undefined || assignmentId === null) return undefined;
    return String(assignmentId);
  }
  function _contextKey() {
    return _context ? [_context.contentId, _context.assignmentId || '', _context.id || ''] : null;
  }

  // ============================================================
  // Direct API helper for external tab mode (v3.0)
  // ============================================================

  /**
   * Make a direct fetch call to the Zest server API.
   * Used in external tab mode where there's no wrapper iframe to relay through.
   */
  function _directFetch(method, path, body) {
    var sep = path.indexOf('?') === -1 ? '?' : '&';
    var url = _toolOrigin + path + sep + 'ltik=' + encodeURIComponent(_ltik);
    var options = { method: method, headers: {} };
    if (body) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return fetch(url, options)
      .then(function (resp) {
        return resp.json().then(function (data) {
          if (data && typeof data === 'object') data.httpStatus = resp.status;
          return data;
        });
      })
      .catch(function (err) {
        return { success: false, error: 'Network error: ' + err.message };
      });
  }

  /** Mark the session expired once; the draft stays in localStorage. */
  function _noteHttpStatus(result) {
    if (result && result.httpStatus === 401 && !_expired) {
      _expired = true;
      console.warn('Zest: the launch session has expired; reopen the activity from Canvas to keep saving.');
      _setSyncStatus('expired');
    }
    return result;
  }

  // ============================================================
  // External tab detection (v3.0)
  // ============================================================

  /**
   * Check if we're running in a standalone browser tab (external tab mode).
   * The embed wrapper stores context in sessionStorage before redirecting here.
   * In external tab mode, the bridge makes direct API calls to the Zest server
   * instead of relaying through postMessage to a parent wrapper iframe.
   */
  (function _checkExternalTab() {
    try {
      var stored = sessionStorage.getItem('__zestContext');
      if (!stored) return;

      var data = JSON.parse(stored);
      if (!data.context || !data.toolOrigin || !data.contentId) return;

      _isExternalTab = true;
      _context = data.context;
      _toolOrigin = data.toolOrigin;
      _ltik = data.ltik || '';
      _contentId = data.contentId;
      if (data.assessmentConfig) {
        _assessmentConfig = data.assessmentConfig;
      }
      _ready = true;

      // Initialize state persistence
      _initStateKey();

      // Fire onReady callbacks on next tick (allow content scripts to register first)
      setTimeout(function () {
        for (var i = 0; i < _readyCallbacks.length; i++) {
          try { _readyCallbacks[i](_context); } catch (e) { console.error('Zest: onReady callback error:', e); }
        }
      }, 0);

      console.log('Zest: Running in external tab mode');
    } catch (e) {
      // sessionStorage not available or parse error — not external tab mode
    }
  })();

  // ============================================================
  // postMessage listener
  // ============================================================

  window.addEventListener('message', function (event) {
    if (!event.data || typeof event.data.type !== 'string') return;

    switch (event.data.type) {
      case 'zest-reset':
        // The wrapper starts a new attempt (3.2): drop the local copy and
        // anything waiting to sync, so nothing comes back after the reload.
        // From here to the reload the package is still running; a save it
        // makes on its own timer is not kept, or it would come back (3.2.1).
        _resetting = true;
        if (_syncDebounce) { clearTimeout(_syncDebounce); _syncDebounce = null; }
        _removeLocalState();
        _currentState = null;
        _lastSyncedHash = null;
        _undoStack = [];
        _redoStack = [];
        _setSyncStatus('synced');
        try { window.parent.postMessage({ type: 'zest-reset-result', success: true }, '*'); } catch (e) { /* ignore */ }
        break;

      case 'zest-context':
        // Received user context from the viewer wrapper
        _context = event.data.context || null;
        // Capture tool origin for API calls (e.g., getServerInfo)
        if (event.data.toolOrigin) {
          _wrapperOrigin = event.data.toolOrigin;
        } else if (event.origin && event.origin !== 'null') {
          _wrapperOrigin = event.origin;
        }
        // In review mode, submission data may be included in the context message
        if (event.data.submission && !_submission) {
          _submission = event.data.submission;
        }
        // Answer key (review mode only, instructor only)
        if (event.data.answerKey) {
          _answerKey = event.data.answerKey;
        }
        // Assessment config (Sprint 9.5)
        if (event.data.assessmentConfig) {
          _assessmentConfig = event.data.assessmentConfig;
        }
        _ready = true;

        // Initialize state persistence key
        _initStateKey();

        // Fire all onReady callbacks
        for (var i = 0; i < _readyCallbacks.length; i++) {
          try {
            _readyCallbacks[i](_context);
          } catch (e) {
            console.error('Zest: onReady callback error:', e);
          }
        }
        break;

      case 'zest-submit-result':
        // Response to a score submission. agsStatus reports whether the grade
        // reached Canvas: 'ok', 'failed' (stored locally, Canvas update failed),
        // 'skipped' (no line item, e.g. a page embed) or null (older server).
        var submitId = event.data._submitId;
        if (submitId !== undefined && _submitResolvers[submitId]) {
          var submitResult = {
            success: !!event.data.success,
            agsStatus: event.data.agsStatus || null,
            submissionId: event.data.submissionId || null,
            duplicate: !!event.data.duplicate
          };
          if (!event.data.success) submitResult.error = event.data.error || 'Unknown error';
          else if (event.data.agsError) submitResult.agsError = event.data.agsError;
          _submitResolvers[submitId].resolve(_noteSubmitResult(submitResult));
          delete _submitResolvers[submitId];
        }
        break;

      case 'zest-review-data':
        // Received submission data for review mode
        _submission = event.data.submission || null;
        break;

      case 'zest-state-save-result':
        // Response to a state save request
        var saveId = event.data._stateId;
        if (saveId !== undefined && _stateResolvers[saveId]) {
          _stateResolvers[saveId].resolve(_noteHttpStatus({
            success: event.data.success,
            status: event.data.status,
            hash: event.data.hash,
            hashAlgo: event.data.hashAlgo,
            version: event.data.version,
            conflict: !!event.data.conflict,
            updatedAt: event.data.updatedAt,
            httpStatus: event.data.httpStatus,
            error: event.data.error
          }));
          delete _stateResolvers[saveId];
        }
        break;

      case 'zest-state-load-result':
        // Response to a state load request
        var loadId = event.data._stateId;
        if (loadId !== undefined && _stateResolvers[loadId]) {
          _stateResolvers[loadId].resolve({
            success: event.data.success,
            state: event.data.state,
            hash: event.data.hash,
            hashAlgo: event.data.hashAlgo,
            version: event.data.version,
            updatedAt: event.data.updatedAt,
            error: event.data.error
          });
          delete _stateResolvers[loadId];
        }
        break;

      case 'zest-state-delete-result':
        // Response to a state delete request
        var delId = event.data._stateId;
        if (delId !== undefined && _stateResolvers[delId]) {
          _stateResolvers[delId].resolve({
            success: event.data.success,
            error: event.data.error
          });
          delete _stateResolvers[delId];
        }
        break;

      case 'zest-config-load-result':
        var cfgLoadId = event.data._configId;
        if (cfgLoadId !== undefined && _configResolvers[cfgLoadId]) {
          _configResolvers[cfgLoadId].resolve({
            success: event.data.success,
            config: event.data.config,
            source: event.data.source,
            legacySource: event.data.legacySource,
            assignmentId: event.data.assignmentId,
            error: event.data.error
          });
          delete _configResolvers[cfgLoadId];
        }
        break;

      case 'zest-config-save-result':
        var cfgSaveId = event.data._configId;
        if (cfgSaveId !== undefined && _configResolvers[cfgSaveId]) {
          _configResolvers[cfgSaveId].resolve({
            success: event.data.success,
            scope: event.data.scope,
            assignmentId: event.data.assignmentId,
            code: event.data.code,
            error: event.data.error
          });
          delete _configResolvers[cfgSaveId];
        }
        break;

      case 'zest-config-delete-result':
        var cfgDelId = event.data._configId;
        if (cfgDelId !== undefined && _configResolvers[cfgDelId]) {
          _configResolvers[cfgDelId].resolve({
            success: event.data.success,
            error: event.data.error
          });
          delete _configResolvers[cfgDelId];
        }
        break;
    }
  });

  // ============================================================
  // beforeunload — last-chance sync
  // ============================================================
  window.addEventListener('beforeunload', function () {
    if (_resetting) return;
    if (_syncStatus === 'dirty' && _stateKey) {
      var local = _getLocalState();
      if (local && local.data && !_expired) {
        var payload = JSON.stringify({
          state: local.data,
          hash: local.hash,
          assignmentId: (_context && _context.assignmentId) || '',
          baseVersion: _serverVersion,
          source: 'beacon',
          clientUpdatedAt: local.timestamp
        });
        // Large beacons are dropped by browsers; the periodic sync and the
        // drain on the next launch cover those.
        if (payload.length > BEACON_MAX_BYTES) return;
        if (_isExternalTab) {
          // External tab mode — send beacon directly to server
          try {
            var url = _toolOrigin + '/api/state/' + _contentId + '?ltik=' + encodeURIComponent(_ltik);
            navigator.sendBeacon(url, payload);
          } catch (e) { /* ignore — best effort */ }
        } else {
          // Iframe mode — send to wrapper, which handles the beacon
          try {
            window.parent.postMessage({
              type: 'zest-state-beforeunload',
              state: local.data,
              hash: local.hash,
              assignmentId: (_context && _context.assignmentId) || '',
              baseVersion: _serverVersion,
              clientUpdatedAt: local.timestamp
            }, '*');
          } catch (e) { /* ignore */ }
        }
      }
    }
  });

  // ============================================================
  // Zest global API object
  // ============================================================
  window.Zest = {
    /**
     * Bridge API version string.
     * @type {string}
     */
    version: '3.2.1',

    /**
     * Get the full context object (available after onReady fires).
     * @returns {object|null}
     */
    getContext: function () {
      return _context || null;
    },

    /**
     * The attempt policy for this launch (3.2), or null when the server did
     * not send one: { allowed, used, submissions, canRetry, source }, kept
     * current with the submissions this page makes.
     * allowed is -1 when unlimited; source is 'canvas' when the assignment's
     * setting reached the tool, 'default' when the server assumed one.
     * The wrapper offers "Start a new attempt" itself; content need not.
     * @returns {object|null}
     */
    getAttempts: function () {
      var a = _context && _context.attempts;
      if (!a) return null;
      return { allowed: a.allowed, used: a.used, submissions: a.submissions, canRetry: a.canRetry, source: a.source };
    },

    /**
     * Fetch server capabilities and version info.
     * Results are cached after the first call.
     * @returns {Promise<{ specVersion, bridgeVersion, serverVersion, capabilities[] }>}
     */
    getServerInfo: function () {
      if (_serverInfo) {
        return Promise.resolve(_serverInfo);
      }
      if (_serverInfoPromise) {
        return _serverInfoPromise;
      }

      // Determine the tool origin — external tab, wrapper message, or current page origin
      var origin = _toolOrigin || _wrapperOrigin || window.location.origin;

      _serverInfoPromise = new Promise(function (resolve) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', origin + '/api/info', true);
          xhr.timeout = 10000;
          xhr.onload = function () {
            try {
              var data = JSON.parse(xhr.responseText);
              _serverInfo = data;
              _serverInfoPromise = null;
              resolve(data);
            } catch (e) {
              _serverInfoPromise = null;
              resolve({ specVersion: 'unknown', bridgeVersion: 'unknown', serverVersion: 'unknown', capabilities: [] });
            }
          };
          xhr.onerror = function () {
            _serverInfoPromise = null;
            resolve({ specVersion: 'unknown', bridgeVersion: 'unknown', serverVersion: 'unknown', capabilities: [] });
          };
          xhr.ontimeout = function () {
            _serverInfoPromise = null;
            resolve({ specVersion: 'unknown', bridgeVersion: 'unknown', serverVersion: 'unknown', capabilities: [] });
          };
          xhr.send();
        } catch (e) {
          _serverInfoPromise = null;
          resolve({ specVersion: 'unknown', bridgeVersion: 'unknown', serverVersion: 'unknown', capabilities: [] });
        }
      });

      return _serverInfoPromise;
    },

    /**
     * Check if the server supports a named capability.
     * Uses cached server info (call getServerInfo() first to populate).
     * @param {string} name - Capability name (e.g. 'grading.auto', 'state.persistence')
     * @returns {boolean}
     */
    supportsCapability: function (name) {
      if (!_serverInfo || !_serverInfo.capabilities) return false;
      return _serverInfo.capabilities.indexOf(name) !== -1;
    },

    /**
     * Get the current user's context.
     * @returns {{ id, name, email, roles, courseId, courseTitle } | null}
     */
    getUser: function () {
      if (!_context) return null;
      return {
        id: _context.id || null,
        name: _context.name || null,
        email: _context.email || null,
        roles: _context.roles || [],
        courseId: _context.courseId || null,
        courseTitle: _context.courseTitle || null
      };
    },

    /**
     * Check if the current user is a student (Learner role).
     * @returns {boolean}
     */
    isStudent: function () {
      if (!_context || !_context.roles) return false;
      return _context.roles.some(function (r) {
        return r === 'Learner' || (r && r.indexOf('Learner') !== -1);
      });
    },

    /**
     * Check if the current user is a teacher/instructor.
     * @returns {boolean}
     */
    isTeacher: function () {
      if (!_context || !_context.roles) return false;
      return _context.roles.some(function (r) {
        return r === 'Instructor' || r === 'Administrator' ||
          (r && (r.indexOf('Instructor') !== -1 || r.indexOf('Administrator') !== -1));
      });
    },

    /**
     * Check if the current user is an administrator.
     * @returns {boolean}
     */
    isAdmin: function () {
      if (!_context || !_context.roles) return false;
      return _context.roles.some(function (r) {
        return r === 'Administrator' || (r && r.indexOf('Administrator') !== -1);
      });
    },

    /**
     * Report content height for auto-resize.
     * @param {number} height - Height in pixels
     */
    setHeight: function (height) {
      if (typeof height !== 'number' || height <= 0) return;
      // External tab mode — content is already full viewport, no parent to resize
      if (_isExternalTab) return;
      try {
        window.parent.postMessage({ type: 'zest-resize', height: height }, '*');
      } catch (e) {
        console.error('Zest: Failed to send resize message:', e);
      }
    },

    /**
     * Register a callback that fires when user context is received.
     * @param {function} callback - Receives the user context object
     */
    onReady: function (callback) {
      if (typeof callback !== 'function') return;
      if (_ready) {
        try { callback(_context); } catch (e) { console.error('Zest: onReady callback error:', e); }
      } else {
        _readyCallbacks.push(callback);
      }
    },

    /**
     * Check if we're in SpeedGrader review mode.
     * @returns {boolean}
     */
    isReviewMode: function () {
      return !!(_context && _context.reviewMode);
    },

    /**
     * Get the student's submission data (in review mode).
     * @returns {object|null}
     */
    getSubmission: function () {
      return _submission;
    },

    /**
     * Get the answer key data (review mode only, instructor only).
     * @returns {object|null}
     */
    getAnswerKey: function () {
      return _answerKey;
    },

    /**
     * Get all per-placement parameters.
     * @returns {object|null} Parameters object or null if none set
     */
    getParameters: function () {
      return (_context && _context.parameters) || null;
    },

    /**
     * Get a single parameter value with optional default.
     * @param {string} key - Parameter name
     * @param {*} [defaultValue] - Fallback if parameter not set
     * @returns {*}
     */
    getParameter: function (key, defaultValue) {
      var params = (_context && _context.parameters) || {};
      return params[key] !== undefined ? params[key] : (defaultValue !== undefined ? defaultValue : null);
    },

    /**
     * Submit a score and optional artifacts.
     * @param {number} score - The score (0 to maxScore)
     * @param {object} [options] - { maxScore, artifacts, comment }
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    submitScore: function (score, options) {
      var clientSubmitId = _clientSubmitIdFor(score, options);
      // External tab mode — direct API call
      if (_isExternalTab) {
        var opts = options || {};
        return _directFetch('POST', '/api/grades/' + _contentId, {
          score: score,
          maxScore: opts.maxScore || 100,
          artifacts: opts.artifacts || null,
          comment: opts.comment || null,
          clientSubmitId: clientSubmitId
        }).then(_noteHttpStatus).then(_noteSubmitResult);
      }

      return new Promise(function (resolve) {
        var id = ++_submitId;
        _submitResolvers[id] = { resolve: resolve };
        try {
          window.parent.postMessage({
            type: 'zest-submit', _submitId: id, score: score, options: options || {}, clientSubmitId: clientSubmitId
          }, '*');
          setTimeout(function () {
            if (_submitResolvers[id]) {
              _submitResolvers[id].resolve({ success: false, error: 'Submission timed out' });
              delete _submitResolvers[id];
            }
          }, SUBMIT_TIMEOUT_MS);
        } catch (e) {
          resolve({ success: false, error: 'Failed to send submission: ' + e.message });
          delete _submitResolvers[id];
        }
      });
    },

    /**
     * Submit student work without a score — teacher grades in SpeedGrader.
     * @param {object} [options] - { artifacts, comment }
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    submitWork: function (options) {
      var clientSubmitId = _clientSubmitIdFor(null, options);
      // External tab mode — direct API call
      if (_isExternalTab) {
        var opts = options || {};
        return _directFetch('POST', '/api/grades/' + _contentId, {
          score: null,
          maxScore: opts.maxScore || 100,
          artifacts: opts.artifacts || null,
          comment: opts.comment || null,
          clientSubmitId: clientSubmitId
        }).then(_noteHttpStatus).then(_noteSubmitResult);
      }

      return new Promise(function (resolve) {
        var id = ++_submitId;
        _submitResolvers[id] = { resolve: resolve };
        try {
          window.parent.postMessage({
            type: 'zest-submit', _submitId: id, score: null, options: options || {}, clientSubmitId: clientSubmitId
          }, '*');
          setTimeout(function () {
            if (_submitResolvers[id]) {
              _submitResolvers[id].resolve({ success: false, error: 'Submission timed out' });
              delete _submitResolvers[id];
            }
          }, SUBMIT_TIMEOUT_MS);
        } catch (e) {
          resolve({ success: false, error: 'Failed to send submission: ' + e.message });
          delete _submitResolvers[id];
        }
      });
    },

    /**
     * Check if context has been received.
     * @returns {boolean}
     */
    isReady: function () {
      return _ready;
    },

    /**
     * Check if running in external tab mode (standalone browser tab, not in LTI iframe).
     * In external tab mode, the bridge makes direct API calls instead of relaying
     * through a parent wrapper iframe via postMessage.
     * @returns {boolean}
     */
    isExternalTab: function () {
      return _isExternalTab;
    },

    // ============================================================
    // State Persistence API (v2.0)
    // ============================================================

    /**
     * Save work-in-progress state.
     * Writes to localStorage immediately and marks state as dirty for server sync.
     * Also pushes previous state to undo stack.
     *
     * @param {*} data - Any JSON-serializable data
     */
    saveState: function (data) {
      if (!_stateKey) {
        console.warn('Zest: Cannot save state — context not yet received. Use onReady() first.');
        return;
      }
      if (_resetting) return;   // a new attempt is starting; this page is about to reload

      var hash = _hashState(data);

      // Push current state to undo stack (if we have a current state and it's different)
      if (_currentState !== null) {
        var currentHash = _hashState(_currentState);
        if (currentHash !== hash) {
          _undoStack.push(_currentState);
          if (_undoStack.length > _maxUndoSize) {
            _undoStack.shift();
          }
          // Clear redo stack on new save (standard undo/redo behavior)
          _redoStack = [];
        }
      }

      _currentState = data;

      // Write to localStorage
      _setLocalState(data, hash);

      // Track dirty state for beforeunload

      // Mark as dirty if hash differs from last synced, and sync soon
      if (hash !== _lastSyncedHash) {
        _setSyncStatus('dirty');
        _scheduleSync();
      }
    },

    /**
     * Load saved state.
     * On first call, compares localStorage and server — uses the newest.
     * Subsequent calls return from localStorage (fast).
     *
     * @returns {Promise<*|null>} The saved state data, or null if none exists
     */
    loadState: function () {
      if (!_stateKey) {
        return Promise.resolve(null);
      }

      var local = _getLocalState();

      // If we've already done the initial server comparison, just return local
      if (_initialLoadDone) {
        if (local && local.data !== undefined) {
          _currentState = local.data;
          return Promise.resolve(local.data);
        }
        return Promise.resolve(null);
      }

      // First load — compare localStorage with server
      _initialLoadDone = true;

      return _serverLoadState().then(function (serverResult) {
        var serverState = null;
        var serverHash = null;
        var serverTime = null;

        if (serverResult.success && serverResult.state !== null && serverResult.state !== undefined) {
          serverState = serverResult.state;
          // Compare with our own hash of the server state: the server's hash
          // may be a SHA-256 (server 1.2) rather than this bridge's MD5.
          serverHash = _hashState(serverState);
          serverTime = serverResult.updatedAt ? new Date(serverResult.updatedAt) : null;
          if (typeof serverResult.version === 'number') _serverVersion = serverResult.version;
        }
        _noteHttpStatus(serverResult);

        // Set the last synced hash from server
        if (serverHash) {
          _lastSyncedHash = serverHash;
        }

        // Compare timestamps — use the newer one
        if (local && local.data !== undefined && serverState !== null) {
          var localTime = local.timestamp ? new Date(local.timestamp) : new Date(0);
          if (serverTime && serverTime > localTime) {
            // Server is newer — use server state, update localStorage
            _currentState = serverState;
            _setLocalState(serverState, serverHash);
            _setSyncStatus('synced');
            return serverState;
          } else {
            // Local is newer — keep local, mark dirty if different from server
            _currentState = local.data;
            if (local.hash !== _lastSyncedHash) {
              _setSyncStatus('dirty');
            } else {
              _setSyncStatus('synced');
            }
            return local.data;
          }
        } else if (serverState !== null) {
          // Only server has state — use it
          _currentState = serverState;
          _setLocalState(serverState, serverHash);
          _setSyncStatus('synced');
          return serverState;
        } else if (local && local.data !== undefined) {
          // Only local has state — use it, mark dirty
          _currentState = local.data;
          _setSyncStatus('dirty');
          return local.data;
        }

        // No state anywhere
        return null;
      }).catch(function (err) {
        console.error('Zest: Server state load failed, falling back to localStorage:', err);
        // Fall back to local on error
        if (local && local.data !== undefined) {
          _currentState = local.data;
          _setSyncStatus('dirty');
          return local.data;
        }
        return null;
      });
    },

    /**
     * Undo to the previous state.
     * In-memory only — per-session. Pops from undo stack, pushes current to redo.
     *
     * @returns {*|null} The previous state, or null if nothing to undo
     */
    undo: function () {
      if (_undoStack.length === 0) return null;

      // Push current to redo stack
      if (_currentState !== null) {
        _redoStack.push(_currentState);
      }

      // Pop from undo stack
      var prev = _undoStack.pop();
      _currentState = prev;

      // Save to localStorage (marks dirty)
      var hash = _hashState(prev);
      _setLocalState(prev, hash);
      if (hash !== _lastSyncedHash) {
        _setSyncStatus('dirty');
      }

      return prev;
    },

    /**
     * Redo to the next state.
     * In-memory only — per-session. Pops from redo stack, pushes current to undo.
     *
     * @returns {*|null} The next state, or null if nothing to redo
     */
    redo: function () {
      if (_redoStack.length === 0) return null;

      // Push current to undo stack
      if (_currentState !== null) {
        _undoStack.push(_currentState);
      }

      // Pop from redo stack
      var next = _redoStack.pop();
      _currentState = next;

      // Save to localStorage (marks dirty)
      var hash = _hashState(next);
      _setLocalState(next, hash);
      if (hash !== _lastSyncedHash) {
        _setSyncStatus('dirty');
      }

      return next;
    },

    /**
     * Check if there are unsynced changes (localStorage differs from server).
     * @returns {boolean}
     */
    hasUnsyncedChanges: function () {
      if (!_stateKey) return false;
      var local = _getLocalState();
      if (!local) return false;
      return local.hash !== _lastSyncedHash;
    },

    /**
     * Register a callback for sync status changes.
     * Fires immediately with the current status, then on each change.
     *
     * @param {function} callback - Receives 'syncing' | 'synced' | 'dirty' | 'error'
     */
    onSyncStatus: function (callback) {
      if (typeof callback !== 'function') return;
      _syncCallbacks.push(callback);
      // Fire immediately with current status
      try { callback(_syncStatus); } catch (e) { /* ignore */ }
    },

    /**
     * Clear all saved state — localStorage, undo/redo stacks, and server.
     * Use this to reset a student's progress.
     *
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    clearState: function () {
      // Clear local state
      _removeLocalState();
      _undoStack = [];
      _redoStack = [];
      _currentState = null;
      _lastSyncedHash = null;
      _setSyncStatus('synced');

      // Delete server state
      if (!_stateKey) {
        return Promise.resolve({ success: true });
      }

      return _serverDeleteState();
    },

    /**
     * Force an immediate sync to the server.
     * Useful when the content creator wants to ensure state is saved before a critical action.
     *
     * @returns {Promise<{success: boolean, status?: string, error?: string}>}
     */
    syncNow: function () {
      if (!_stateKey) {
        return Promise.resolve({ success: false, error: 'Context not ready' });
      }

      var local = _getLocalState();
      if (!local || !local.data) {
        return Promise.resolve({ success: true, status: 'nothing_to_sync' });
      }

      if (local.hash === _lastSyncedHash) {
        return Promise.resolve({ success: true, status: 'already_synced' });
      }

      _setSyncStatus('syncing');

      return _serverSaveState(local.data, local.hash).then(function (result) {
        if (result.success) {
          _lastSyncedHash = local.hash;
          _setSyncStatus('synced');
        } else {
          _setSyncStatus('error');
        }
        return result;
      });
    },

    // ============================================================
    // Content Config API (Sprint 9.5)
    // ============================================================

    /**
     * Get the assessment config that was provided at launch (synchronous).
     * Returns the assessmentConfig object from the zest-context message, or null.
     * @returns {object|null}
     */
    getAssessmentConfig: function () {
      return _assessmentConfig;
    },

    /**
     * Current sync status: 'synced' | 'dirty' | 'syncing' | 'error' | 'expired'.
     * @returns {string}
     */
    getSyncStatus: function () {
      return _syncStatus;
    },

    /**
     * Load config for this zest from the server.
     * @returns {Promise<{success: boolean, config?: object, source?: string, error?: string}>}
     */
    getConfig: function (assignmentId) {
      var scoped = _scopeArg(assignmentId);
      // External tab mode — direct API call
      if (_isExternalTab) {
        return _directFetch('GET', '/api/config/' + _contentId + '?v=2' + (scoped === undefined ? '' : '&assignmentId=' + encodeURIComponent(scoped)));
      }

      return new Promise(function (resolve) {
        var id = ++_configId;
        _configResolvers[id] = { resolve: resolve };

        try {
          window.parent.postMessage({
            type: 'zest-config-load',
            _configId: id,
            assignmentId: scoped
          }, '*');

          setTimeout(function () {
            if (_configResolvers[id]) {
              _configResolvers[id].resolve({ success: false, error: 'Config load timed out' });
              delete _configResolvers[id];
            }
          }, 10000);
        } catch (e) {
          resolve({ success: false, error: 'Failed to send config load: ' + e.message });
          delete _configResolvers[id];
        }
      });
    },

    /**
     * Save config for this zest to the server.
     * @param {object} configData - The config data to save
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    saveConfig: function (configData, assignmentId) {
      var scoped = _scopeArg(assignmentId);
      // External tab mode — direct API call
      if (_isExternalTab) {
        return _directFetch('PUT', '/api/config/' + _contentId, {
          config: configData,
          assignmentId: scoped
        });
      }

      return new Promise(function (resolve) {
        var id = ++_configId;
        _configResolvers[id] = { resolve: resolve };

        try {
          window.parent.postMessage({
            type: 'zest-config-save',
            _configId: id,
            config: configData,
            assignmentId: scoped
          }, '*');

          setTimeout(function () {
            if (_configResolvers[id]) {
              _configResolvers[id].resolve({ success: false, error: 'Config save timed out' });
              delete _configResolvers[id];
            }
          }, 10000);
        } catch (e) {
          resolve({ success: false, error: 'Failed to send config save: ' + e.message });
          delete _configResolvers[id];
        }
      });
    },

    /**
     * Delete config for this zest from the server. Reverts to assessment.json default.
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    deleteConfig: function (assignmentId) {
      var scoped = _scopeArg(assignmentId);
      // External tab mode — direct API call
      if (_isExternalTab) {
        return _directFetch('DELETE', '/api/config/' + _contentId + (scoped === undefined ? '' : '?assignmentId=' + encodeURIComponent(scoped)));
      }

      return new Promise(function (resolve) {
        var id = ++_configId;
        _configResolvers[id] = { resolve: resolve };

        try {
          window.parent.postMessage({
            type: 'zest-config-delete',
            _configId: id,
            assignmentId: scoped
          }, '*');

          setTimeout(function () {
            if (_configResolvers[id]) {
              _configResolvers[id].resolve({ success: false, error: 'Config delete timed out' });
              delete _configResolvers[id];
            }
          }, 10000);
        } catch (e) {
          resolve({ success: false, error: 'Failed to send config delete: ' + e.message });
          delete _configResolvers[id];
        }
      });
    }
  };

  // === Backward Compatibility ===
  // Old content (pre-v3) used window.ZipEmbed instead of window.Zest.
  // This alias ensures old zests that reference ZipEmbed.* still work.
  window.ZipEmbed = window.Zest;
})();
