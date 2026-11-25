const ReleaseConfig = require('./ReleaseConfig');

const memoryStore = {};
const cachedImageMap = {};

function hasWx() {
  return typeof wx !== 'undefined' && wx !== null;
}

function getSystemMetrics() {
  let windowWidth = 375;
  let windowHeight = 812;
  let pixelRatio = 2;
  let statusBarHeight = 44;

  if (hasWx()) {
    try {
      if (typeof wx.getWindowInfo === 'function') {
        const info = wx.getWindowInfo();
        windowWidth = info.windowWidth || windowWidth;
        windowHeight = info.windowHeight || windowHeight;
        pixelRatio = info.pixelRatio || pixelRatio;
        statusBarHeight = info.statusBarHeight || statusBarHeight;
      } else if (typeof wx.getSystemInfoSync === 'function') {
        const sys = wx.getSystemInfoSync();
        windowWidth = sys.windowWidth || windowWidth;
        windowHeight = sys.windowHeight || windowHeight;
        pixelRatio = sys.pixelRatio || pixelRatio;
        statusBarHeight = sys.statusBarHeight || statusBarHeight;
      }
    } catch (err) {
      // Keep safe defaults
    }
  }

  const dpr = Math.min(2.5, Math.max(1, pixelRatio));
  const safeTop = getSafeTopInset(statusBarHeight);
  return {
    windowWidth,
    windowHeight,
    dpr,
    statusBarHeight,
    safeTop
  };
}

/**
 * 动态读取右上角微信胶囊位置，计算顶部安全避让高度
 */
function getSafeTopInset(fallbackStatusBar) {
  const baseStatus = typeof fallbackStatusBar === 'number' ? fallbackStatusBar : 40;
  if (hasWx() && typeof wx.getMenuButtonBoundingClientRect === 'function') {
    try {
      const rect = wx.getMenuButtonBoundingClientRect();
      if (rect && rect.bottom > 0) {
        return Math.max(baseStatus + 8, Math.ceil(rect.bottom + 8));
      }
    } catch (err) {
      // Fallback below
    }
  }
  return baseStatus + 40;
}

/**
 * 统一封装小程序 <canvas type="2d"> 与小游戏 wx.createCanvas() 画布初始化
 */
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
  return ctx;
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

function requestFrame(canvasNode, callback) {
  if (canvasNode && typeof canvasNode.requestAnimationFrame === 'function') {
    return canvasNode.requestAnimationFrame(callback);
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

function getStorage(key, fallbackValue) {
  if (hasWx() && typeof wx.getStorageSync === 'function') {
    try {
      const val = wx.getStorageSync(key);
      if (val !== '' && val !== undefined && val !== null) {
        return typeof val === 'string' ? JSON.parse(val) : val;
      }
    } catch (err) {
      return fallbackValue;
    }
    return fallbackValue;
  }
  if (Object.prototype.hasOwnProperty.call(memoryStore, key)) {
    return JSON.parse(JSON.stringify(memoryStore[key]));
  }
  return fallbackValue;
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
  if (!hasWx() || !canvasNode || typeof canvasNode.createImage !== 'function') {
    return null;
  }
  if (!cachedImageMap[spriteKey]) {
    const entry = { loaded: false, img: null };
    cachedImageMap[spriteKey] = entry;
    const userDir = (wx.env && wx.env.USER_DATA_PATH) ? wx.env.USER_DATA_PATH : '';
    const localCachePath = userDir ? `${userDir}/sh_${spriteKey}.webp` : '';
    const mountImg = (srcPath) => {
      const img = canvasNode.createImage();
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

module.exports = {
  hasWx,
  getSystemMetrics,
  getSafeTopInset,
  setupCanvas2D,
  createGameRootCanvas,
  requestFrame,
  cancelFrame,
  vibrateShort,
  getStorage,
  setStorage,
  resolveCachedSprite,
  getBeijingIsoNow
};
