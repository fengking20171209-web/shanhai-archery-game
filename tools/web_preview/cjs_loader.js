(function initCommonJsLoader(globalObj) {
  const moduleCache = Object.create(null);

  function dirname(posixPath) {
    const idx = posixPath.lastIndexOf('/');
    return idx <= 0 ? '/' : posixPath.slice(0, idx);
  }

  function normalizePosix(pathStr) {
    const parts = String(pathStr || '').split('/');
    const stack = [];
    for (let i = 0; i < parts.length; i += 1) {
      const seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (stack.length > 0) stack.pop();
      } else {
        stack.push(seg);
      }
    }
    return '/' + stack.join('/');
  }

  function resolveModulePath(fromFile, request) {
    let raw = String(request || '').trim();
    if (!raw) throw new Error('Empty require() request');
    let joined = raw.startsWith('/') ? normalizePosix(raw) : normalizePosix(`${dirname(fromFile)}/${raw}`);
    if (!/\.(js|json)$/i.test(joined)) {
      joined += '.js';
    }
    return joined;
  }

  function fetchSourceSync(urlPath) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', urlPath, false);
    xhr.send(null);
    if (xhr.status !== 200) {
      throw new Error(`CommonJS loader failed to fetch ${urlPath} (HTTP ${xhr.status})`);
    }
    return xhr.responseText;
  }

  function loadModule(absPath) {
    const norm = normalizePosix(absPath);
    if (moduleCache[norm]) {
      return moduleCache[norm].exports;
    }

    const mod = {
      id: norm,
      filename: norm,
      loaded: false,
      exports: {}
    };
    moduleCache[norm] = mod;

    const source = fetchSourceSync(norm);
    if (norm.endsWith('.json')) {
      mod.exports = JSON.parse(source);
      mod.loaded = true;
      return mod.exports;
    }

    const localRequire = function requireModule(reqPath) {
      const resolved = resolveModulePath(norm, reqPath);
      return loadModule(resolved);
    };

    const wrapped = new Function(
      'require',
      'module',
      'exports',
      '__filename',
      '__dirname',
      `${source}\n//# sourceURL=${globalObj.location.origin}${norm}`
    );
    wrapped(localRequire, mod, mod.exports, norm, dirname(norm));
    mod.loaded = true;
    return mod.exports;
  }

  globalObj.__SHANHAI_CJS__ = {
    loadModule,
    getLoadedModules: () => Object.keys(moduleCache)
  };
})(window);
