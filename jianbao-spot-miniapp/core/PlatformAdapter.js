const ReleaseConfig = require('./ReleaseConfig');

const memoryStore = {};
const cachedImageMap = {};

function hasWx() {
  return typeof wx !== 'undefined' && wx !== null;
}

function isMiniGameRuntime() {
  return hasWx() && typeof wx.createCanvas === 'function';
}

function createImage(canvasNode) {
  if (hasWx() && typeof wx.createImage === 'function') {
    try {
      return wx.createImage();
    } catch (e) {
      // Fall through to canvasNode.createImage
    }
  }
  if (canvasNode && typeof canvasNode.createImage === 'function') {
    try {
      return canvasNode.createImage();
    } catch (e) {
      return null;
    }
  }
  return null;
}

function getValidMenuRect(windowWidth, statusBarHeight) {
  const w = Number(windowWidth) > 0 ? Number(windowWidth) : 375;
  const sb = typeof statusBarHeight === 'number' && statusBarHeight >= 0 ? statusBarHeight : 44;
  if (hasWx() && typeof wx.getMenuButtonBoundingClientRect === 'function') {
    try {
      const r = wx.getMenuButtonBoundingClientRect();
      const top = Number(r && r.top), bottom = Number(r && r.bottom);
      const left = Number(r && r.left), width = Number(r && r.width), height = Number(r && r.height);
      if (width > 0 && height > 0 && top > 0 && bottom > top && left > 0 && left < w) {
        const right = Number(r.right) > left ? Number(r.right) : left + width;
        return { top, bottom, left, right, width, height, isFallback: false };
      }
    } catch (e) {}
  }
  const width = 87, height = 32, top = sb + 4;
  const right = Math.max(width + 7, w - 7), left = Math.max(0, right - width);
  return { top, bottom: top + height, left, right, width, height, isFallback: true };
}

function getSystemMetrics() {
  let windowWidth = 375, windowHeight = 812, pixelRatio = 2, statusBarHeight = 44, safeArea = null;
  if (hasWx()) {
    try {
      const info = typeof wx.getWindowInfo === 'function'
        ? wx.getWindowInfo()
        : (typeof wx.getSystemInfoSync === 'function' ? wx.getSystemInfoSync() : null);
      if (info) {
        windowWidth = info.windowWidth || windowWidth;
        windowHeight = info.windowHeight || windowHeight;
        pixelRatio = info.pixelRatio || pixelRatio;
        if (typeof info.statusBarHeight === 'number') statusBarHeight = info.statusBarHeight;
        safeArea = info.safeArea || null;
      }
    } catch (e) {}
  }
  const dpr = Math.min(2.5, Math.max(1, pixelRatio));
  const menuRect = getValidMenuRect(windowWidth, statusBarHeight);
  const safeTop = getSafeTopInset(statusBarHeight, menuRect, windowWidth);
  const rawBottom = (safeArea && typeof safeArea.bottom === 'number' && safeArea.bottom > 0 && windowHeight >= safeArea.bottom)
    ? Math.round(windowHeight - safeArea.bottom) : 0;
  const safeBottom = Math.max(0, Math.min(44, rawBottom));
  const capsuleRightReserve = Math.max(88, Math.min(132, Math.ceil(windowWidth - menuRect.left + 8) - 10));
  return {
    windowWidth, windowHeight, dpr, statusBarHeight, safeTop,
    safeBottom, capsuleRightReserve, isCompactScreen: windowWidth < 375, menuRect
  };
}

function getSafeTopInset(fallbackStatusBar, precomputedRect, windowWidth) {
  const baseStatus = typeof fallbackStatusBar === 'number' && fallbackStatusBar >= 0 ? fallbackStatusBar : 40;
  const rect = precomputedRect || getValidMenuRect(windowWidth || 375, baseStatus);
  return (rect && !rect.isFallback && rect.bottom > 0)
    ? Math.max(baseStatus + 8, Math.ceil(rect.bottom + 8))
    : baseStatus + 40;
}

function enforceStatusBarStyle() {
  if (!hasWx()) return false;
  let called = false;
  if (typeof wx.setNavigationBarColor === 'function') {
    try {
      wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#0c0f14', fail: () => {} });
      called = true;
    } catch (e) {
      // Ignore in Mini Game runtimes without navigation bar API
    }
  }
  if (typeof wx.setStatusBarStyle === 'function') {
    try {
      wx.setStatusBarStyle({ style: 'white', fail: () => {} });
      called = true;
    } catch (e) {
      // Ignore
    }
  }
  return called;
}

function computeHuntHudLayout(safeTop, safeBottom, hasBoss, hasBanner, canvasHeight) {
  const top = Math.max(24, Number(safeTop) || 48);
  const sbBottom = Math.max(0, Math.min(44, Number(safeBottom) || 0));
  const windVaneY = top + 48;
  const windReservePx = 44;
  const bossOrBannerTop = top + 28 + windReservePx;
  const assistBannerTop = bossOrBannerTop + (hasBoss && hasBanner ? 104 : (hasBoss ? 56 : (hasBanner ? 52 : 4)));
  const bottomHudPx = Math.max(16, sbBottom + 14);
  const h = Number(canvasHeight) > 0 ? Number(canvasHeight) : 0;
  const bowBottomOffset = bottomHudPx + 76;
  const safeFloorY = h > 0 ? Math.round(h - bottomHudPx) : 0;
  const bowY = h > 0 ? Math.round(h - bowBottomOffset) : 0;
  const survivalDockH = 58;
  const survivalDockY = bowY > 0 ? Math.max(bossOrBannerTop + 56, bowY - 62 - survivalDockH) : 0;
  return {
    windVaneY,
    windReservePx,
    bossOrBannerTop,
    assistBannerTop,
    bottomHudPx,
    refillBottomPx: bottomHudPx + 84,
    bowBottomOffset,
    safeFloorY,
    bowY,
    survivalDockH,
    survivalDockY
  };
}

/**
 * 统一封装小程序 <canvas type="2d"> 与小游戏 wx.createCanvas() 画布初始化
 */
function polyfillCanvas2DContext(ctx) {
  if (!ctx) return ctx;
  if (typeof ctx.ellipse !== 'function') {
    ctx.ellipse = function ellipsePolyfill(x, y, rx, ry, rot, startAngle, endAngle, ccw) {
      const k = 0.5522847498;
      const ox = rx * k;
      const oy = ry * k;
      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.moveTo(-rx, 0);
      ctx.bezierCurveTo(-rx, -oy, -ox, -ry, 0, -ry);
      ctx.bezierCurveTo(ox, -ry, rx, -oy, rx, 0);
      ctx.bezierCurveTo(rx, oy, ox, ry, 0, ry);
      ctx.bezierCurveTo(-ox, ry, -rx, oy, -rx, 0);
      ctx.restore();
    };
  }
  if (typeof ctx.roundRect !== 'function') {
    ctx.roundRect = function roundRectPolyfill(x, y, w, h, radii) {
      const rawR = Array.isArray(radii) ? radii[0] : radii;
      const r = Math.max(0, Math.min(Number(rawR) || 0, Math.min(w, h) * 0.5));
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    };
  }
  return ctx;
}

function setupCanvas2D(canvasNode, width, height, dpr) {
  if (!canvasNode) return null;
  const scale = dpr || 2;
  canvasNode.width = Math.floor(width * scale);
  canvasNode.height = Math.floor(height * scale);
  const ctx = canvasNode.getContext('2d');
  if (ctx && typeof ctx.scale === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(scale, scale);
  }
  return polyfillCanvas2DContext(ctx);
}

function createGameRootCanvas() {
  if (hasWx() && typeof wx.createCanvas === 'function') {
    const metrics = getSystemMetrics();
    const canvas = wx.createCanvas();
    const ctx = setupCanvas2D(canvas, metrics.windowWidth, metrics.windowHeight, metrics.dpr);
    return { canvas, ctx, metrics };
  }
  return null;
}

function createOffscreenCanvas(width, height) {
  const w = Math.max(1, Math.round(Number(width) || 64));
  const h = Math.max(1, Math.round(Number(height) || 64));
  if (hasWx() && typeof wx.createOffscreenCanvas === 'function') {
    try {
      const oc = wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
      if (oc) {
        oc.width = w;
        oc.height = h;
        return oc;
      }
    } catch (e) {
      try {
        const ocLegacy = wx.createOffscreenCanvas();
        if (ocLegacy) {
          ocLegacy.width = w;
          ocLegacy.height = h;
          return ocLegacy;
        }
      } catch (e2) {
        // Fall through
      }
    }
  }
  if (hasWx() && typeof wx.createCanvas === 'function') {
    try {
      const c = wx.createCanvas();
      if (c) {
        c.width = w;
        c.height = h;
        return c;
      }
    } catch (e) {
      // Ignore
    }
  }
  return null;
}

function requestFrame(canvasNode, callback) {
  if (canvasNode && typeof canvasNode.requestAnimationFrame === 'function') {
    return canvasNode.requestAnimationFrame(callback);
  }
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(callback);
  }
  return setTimeout(() => callback(Date.now()), 16);
}

function cancelFrame(canvasNode, handle) {
  if (handle === null || handle === undefined) return;
  if (canvasNode && typeof canvasNode.cancelAnimationFrame === 'function') {
    try {
      canvasNode.cancelAnimationFrame(handle);
      return;
    } catch (err) {
      // Fallback
    }
  }
  if (typeof cancelAnimationFrame === 'function') {
    try {
      cancelAnimationFrame(handle);
      return;
    } catch (err) {
      // Fallback clearTimeout
    }
  }
  clearTimeout(handle);
}

function vibrateShort(level) {
  if (!hasWx() || typeof wx.vibrateShort !== 'function') return;
  try {
    wx.vibrateShort({ type: level || 'medium' });
  } catch (err) {
    // Ignore on unsupported devices
  }
}

function getStorageResult(key) {
  if (hasWx() && typeof wx.getStorageSync === 'function') {
    let raw;
    try {
      raw = wx.getStorageSync(key);
    } catch (err) {
      return { status: 'io_error', value: null, raw: null, error: err };
    }
    if (raw === '' || raw === undefined || raw === null) {
      return { status: 'missing', value: null, raw: null, error: null };
    }
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object') {
          return { status: 'corrupt', value: null, raw, error: new Error('storage_non_object') };
        }
        return { status: 'valid', value: parsed, raw, error: null };
      } catch (parseErr) {
        return { status: 'corrupt', value: null, raw, error: parseErr };
      }
    }
    if (typeof raw === 'object') {
      return { status: 'valid', value: raw, raw, error: null };
    }
    return { status: 'corrupt', value: null, raw, error: new Error('storage_invalid_type') };
  }
  if (Object.prototype.hasOwnProperty.call(memoryStore, key)) {
    try {
      return { status: 'valid', value: JSON.parse(JSON.stringify(memoryStore[key])), raw: memoryStore[key], error: null };
    } catch (err) {
      return { status: 'corrupt', value: null, raw: memoryStore[key], error: err };
    }
  }
  return { status: 'missing', value: null, raw: null, error: null };
}

function getStorage(key, fallbackValue) {
  const res = getStorageResult(key);
  return res.status === 'valid' ? res.value : fallbackValue;
}

function setStorage(key, value) {
  if (hasWx() && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }
  memoryStore[key] = JSON.parse(JSON.stringify(value));
  return true;
}

/**
 * CDN 与 wx.env.USER_DATA_PATH 持久缓存加载器（默认离线态零延迟返回 null 走矢量光影）
 */
function resolveCachedSprite(canvasNode, spriteKey, manifestEntry) {
  if (!ReleaseConfig.ENABLE_CLOUD_CDN || !manifestEntry || !manifestEntry.cdnUrl) {
    return null;
  }
  if (cachedImageMap[spriteKey] && cachedImageMap[spriteKey].loaded) {
    return cachedImageMap[spriteKey].img;
  }
  if (!hasWx()) {
    return null;
  }
  if (!cachedImageMap[spriteKey]) {
    const entry = { loaded: false, img: null };
    cachedImageMap[spriteKey] = entry;
    const userDir = (wx.env && wx.env.USER_DATA_PATH) ? wx.env.USER_DATA_PATH : '';
    const localCachePath = userDir ? `${userDir}/sh_${spriteKey}.png` : '';
    const mountImg = (srcPath) => {
      const img = createImage(canvasNode);
      if (!img) return;
      img.onload = () => {
        entry.img = img;
        entry.loaded = true;
      };
      img.src = srcPath;
    };
    if (localCachePath && typeof wx.getFileSystemManager === 'function') {
      const fsm = wx.getFileSystemManager();
      try {
        fsm.accessSync(localCachePath);
        mountImg(localCachePath);
        return null;
      } catch (e) {
        if (typeof wx.downloadFile === 'function') {
          wx.downloadFile({
            url: manifestEntry.cdnUrl,
            filePath: localCachePath,
            success(res) {
              if (res.statusCode === 200) {
                mountImg(localCachePath);
              }
            }
          });
        }
      }
    }
  }
  return null;
}

function getBeijingIsoNow() {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const bj = new Date(utcMs + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bj.getFullYear()}-${pad(bj.getMonth() + 1)}-${pad(bj.getDate())}T${pad(bj.getHours())}:${pad(bj.getMinutes())}:${pad(bj.getSeconds())}+08:00`;
}


function getBeijingDateKey(explicitMs) {
  const baseMs = typeof explicitMs === 'number' && Number.isFinite(explicitMs) ? explicitMs : Date.now();
  const now = new Date(baseMs);
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const bj = new Date(utcMs + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bj.getFullYear()}-${pad(bj.getMonth() + 1)}-${pad(bj.getDate())}`;
}

function formatChineseNumber(value, decimals) {
  const dec = typeof decimals === 'number' ? decimals : 2;
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value < 10000) return String(Math.floor(value));
  const units = ['', '万', '亿', '兆'];
  let idx = 0;
  let scaled = value;
  while (scaled >= 10000 && idx < units.length - 1) {
    scaled /= 10000;
    idx += 1;
  }
  const factor = Math.pow(10, dec);
  let rounded = Math.round(scaled * factor) / factor;
  if (rounded >= 10000 && idx < units.length - 1) {
    rounded /= 10000;
    idx += 1;
  }
  return `${rounded.toFixed(dec)}${units[idx]}`;
}

function getEnvVersion() {
  if (hasWx() && typeof wx.getAccountInfoSync === 'function') {
    try {
      const info = wx.getAccountInfoSync();
      const env = info && info.miniProgram && info.miniProgram.envVersion;
      if (env) return String(env);
    } catch (e) {}
  }
  return 'develop';
}

function bindWeChatLaunchComplianceHooks(sharePayloadFn) {
  if (!hasWx()) return;
  if (typeof wx.onNeedPrivacyAuthorization === 'function') {
    try {
      wx.onNeedPrivacyAuthorization((resolve) => {
        if (typeof resolve === 'function') resolve({ event: 'disagree' });
      });
    } catch (e) {}
  }
  if (typeof wx.showShareMenu === 'function') {
    try {
      wx.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] });
    } catch (e) {}
  }
  if (typeof wx.onShareAppMessage === 'function') {
    try {
      wx.onShareAppMessage(() => {
        if (typeof sharePayloadFn === 'function') return sharePayloadFn();
        return { title: '六十秒掌眼六大名窑，你能看出几处古瓷破绽？' };
      });
    } catch (e) {}
  }
  if (typeof wx.onError === 'function') {
    try {
      wx.onError((err) => {
        if (getEnvVersion() !== 'release' && typeof wx.showToast === 'function') {
          const msg = String((err && err.message) || err || '').slice(0, 24);
          wx.showToast({ title: `调试提示:${msg}`, icon: 'none' });
        }
      });
    } catch (e) {}
  }
}

module.exports = {
  hasWx,
  isMiniGameRuntime,
  createImage,
  getValidMenuRect,
  getSystemMetrics,
  getSafeTopInset,
  enforceStatusBarStyle,
  computeHuntHudLayout,
  setupCanvas2D,
  createGameRootCanvas,
  createOffscreenCanvas,
  requestFrame,
  cancelFrame,
  vibrateShort,
  getStorage,
  getStorageResult,
  setStorage,
  resolveCachedSprite,
  getBeijingIsoNow,
  getBeijingDateKey,
  formatChineseNumber,
  getEnvVersion,
  polyfillCanvas2DContext,
  bindWeChatLaunchComplianceHooks
};
