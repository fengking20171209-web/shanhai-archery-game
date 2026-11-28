// telemetry_client.js — 《山海猎魂录》Web 预览页专用战绩与遥测导出脚本
// DEV ONLY：仅存于 tools/web_preview/，严禁打包进微信小游戏主包。
(function () {
  'use strict';
  if (window.__SHANHAI_QA__) return;

  var errors = [];
  var frames = [];
  var lastT = 0;

  function nowIso() {
    return new Date().toISOString();
  }

  function recordError(message, source) {
    errors.push({ time: nowIso(), message: String(message), source: source || '' });
    if (errors.length > 50) errors.splice(0, errors.length - 50);
  }

  window.addEventListener('error', function (ev) {
    recordError(ev.message || 'window.onerror', ev.filename || '');
  });
  window.addEventListener('unhandledrejection', function (ev) {
    recordError(String(ev.reason || 'unhandledrejection'), 'promise');
  });

  var origConsoleError = console.error.bind(console);
  console.error = function () {
    try {
      var msg = Array.prototype.map.call(arguments, function (a) {
        return a instanceof Error ? a.message : String(a);
      }).join(' ');
      recordError(msg, 'console.error');
    } catch (_) {}
    origConsoleError.apply(console, arguments);
  };

  function fpsTick(t) {
    if (lastT) {
      var dt = t - lastT;
      if (dt > 0 && dt < 1000) frames.push(1000 / dt);
      if (frames.length > 120) frames.splice(0, frames.length - 120);
    }
    lastT = t;
    requestAnimationFrame(fpsTick);
  }
  requestAnimationFrame(fpsTick);

  function fpsStats() {
    if (!frames.length) return { fps_avg: null, fps_min: null, samples: 0 };
    var sum = 0;
    var min = Infinity;
    for (var i = 0; i < frames.length; i += 1) {
      sum += frames[i];
      if (frames[i] < min) min = frames[i];
    }
    return {
      fps_avg: Math.round((sum / frames.length) * 10) / 10,
      fps_min: Math.round(min * 10) / 10,
      samples: frames.length
    };
  }

  function readGameState() {
    var s = window.__SHANHAI_DEV_STATE__;
    try {
      if (typeof s === 'function') s = s();
    } catch (e) {
      recordError('read __SHANHAI_DEV_STATE__ failed: ' + e.message, 'telemetry_client');
      s = null;
    }
    if (s && typeof s === 'object') return s;
    var fallback = {};
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var k = localStorage.key(i);
        if (k && k.toLowerCase().indexOf('shanhai') === 0) {
          try { fallback[k] = JSON.parse(localStorage.getItem(k)); }
          catch (_) { fallback[k] = localStorage.getItem(k); }
        }
      }
    } catch (_) {}
    return { localStorage_snapshot: fallback };
  }

  function collect() {
    var state = readGameState() || {};
    var mergedErrors = errors.slice(-20);
    if (Array.isArray(window.__SHANHAI_ERRORS__) && window.__SHANHAI_ERRORS__.length > 0 && mergedErrors.length === 0) {
      for (var i = 0; i < window.__SHANHAI_ERRORS__.length; i += 1) {
        mergedErrors.push({ time: nowIso(), message: String(window.__SHANHAI_ERRORS__[i]), source: 'preview_app' });
      }
    }
    return {
      exported_at: nowIso(),
      source: 'preview-page /preview/telemetry_client.js',
      match: state.match || null,
      character: state.character || null,
      inventory: state.inventory || null,
      chest: state.chest || null,
      martialSkills: state.martialSkills || { learned: [], activeSlots: ['', ''], ultSlot: '' },
      campfirePatrol: state.campfirePatrol || {},
      metrics: state.metrics || {},
      performance: fpsStats(),
      errors: mergedErrors.slice(-20)
    };
  }

  function exportNow() {
    var payload = collect();
    return fetch('/api/dev/export_telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (body) {
        if (!res.ok || !body.ok) throw new Error('export failed: ' + JSON.stringify(body));
        return body;
      });
    });
  }

  function addButton() {
    if (document.getElementById('btn-qa-export-telemetry')) return;
    var btn = document.createElement('button');
    btn.id = 'btn-qa-export-telemetry';
    btn.type = 'button';
    btn.textContent = '导出战绩 (QA)';
    btn.title = '导出当前局战绩、属性、背包与乾坤大箱快照至 H:\\Muse_Workspace\\shanhai_qa\\latest_telemetry.json';
    btn.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;padding:8px 12px;font-size:13px;cursor:pointer;background:rgba(138,48,28,0.95);color:#fff4d4;border:1px solid #ffd479;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.45);';
    btn.addEventListener('click', function () {
      btn.disabled = true;
      btn.textContent = '导出中...';
      exportNow().then(function () {
        btn.textContent = '已导出战绩';
        setTimeout(function () {
          btn.textContent = '导出战绩 (QA)';
          btn.disabled = false;
        }, 1800);
      }).catch(function () {
        btn.textContent = '导出失败';
        setTimeout(function () {
          btn.textContent = '导出战绩 (QA)';
          btn.disabled = false;
        }, 2600);
      });
    });
    document.body.appendChild(btn);
  }

  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && (ev.key === 'E' || ev.key === 'e')) {
      ev.preventDefault();
      exportNow().catch(function () {});
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addButton);
  } else {
    addButton();
  }

  window.__SHANHAI_QA__ = { collect: collect, exportNow: exportNow };
})();
