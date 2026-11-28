(function initWeChatMiniGameShim(globalObj) {
  const DEVICE_PRESETS = {
    compact_375x667: {
      key: 'compact_375x667',
      label: '375×667 窄屏',
      windowWidth: 375,
      windowHeight: 667,
      pixelRatio: 2,
      statusBarHeight: 20,
      safeArea: { top: 20, bottom: 667, left: 0, right: 375, width: 375, height: 647 },
      menuRect: { top: 24, bottom: 56, left: 281, right: 368, width: 87, height: 32 },
      hasNotch: false
    },
    notch_390x844: {
      key: 'notch_390x844',
      label: '390×844 全面屏刘海',
      windowWidth: 390,
      windowHeight: 844,
      pixelRatio: 2,
      statusBarHeight: 47,
      safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 },
      menuRect: { top: 51, bottom: 83, left: 291, right: 378, width: 87, height: 32 },
      hasNotch: true
    }
  };

  let currentPreset = DEVICE_PRESETS.notch_390x844;
  let rootCanvasCreated = false;
  let boundCanvas = null;

  const listeners = {
    touchStart: [],
    touchMove: [],
    touchEnd: [],
    touchCancel: [],
    windowResize: [],
    show: [],
    hide: [],
    audioInterruptionEnd: []
  };

  const subpackageStates = {
    pkg_art_hd: { name: 'pkg_art_hd', root: 'subpackages/pkg_art_hd', predownloaded: false, loaded: false, progress: 0 },
    pkg_audio: { name: 'pkg_audio', root: 'subpackages/pkg_audio', predownloaded: false, loaded: false, progress: 0 },
    pkg_tavern: { name: 'pkg_tavern', root: 'pkg_tavern', predownloaded: false, loaded: false, progress: 0 },
    pkg_loot: { name: 'pkg_loot', root: 'pkg_loot', predownloaded: false, loaded: false, progress: 0 }
  };

  const storageListeners = [];
  const imageStats = {
    requested: {},
    loaded: {},
    failed: {}
  };

  let packagedVoiceSet = new Set();
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/voices_manifest', false);
    xhr.send(null);
    if (xhr.status === 200) {
      const parsed = JSON.parse(xhr.responseText || '{}');
      if (Array.isArray(parsed.voices)) {
        packagedVoiceSet = new Set(parsed.voices);
      }
    }
  } catch (err) {
    packagedVoiceSet = new Set();
  }

  function normalizeAssetUrl(rawPath) {
    const s = String(rawPath || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s;
    return '/' + s.replace(/^\.\//, '');
  }

  function emit(list, payload) {
    for (let i = 0; i < list.length; i += 1) {
      try {
        list[i](payload);
      } catch (err) {
        console.error('[wx_shim listener error]', err);
      }
    }
  }

  function removeListener(list, fn) {
    const idx = list.indexOf(fn);
    if (idx !== -1) list.splice(idx, 1);
  }

  function mapClientPoint(canvasEl, clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const logicalWidth = currentPreset.windowWidth;
    const logicalHeight = currentPreset.windowHeight;
    const scaleX = rect.width > 0 ? logicalWidth / rect.width : 1;
    const scaleY = rect.height > 0 ? logicalHeight / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function attachCanvasPointerBridge(canvasEl) {
    if (boundCanvas === canvasEl) return;
    boundCanvas = canvasEl;

    let mouseDown = false;
    const buildSinglePayload = (x, y, id) => {
      const t = { identifier: id, clientX: x, clientY: y, pageX: x, pageY: y, x, y };
      return { touches: [t], changedTouches: [t], timeStamp: Date.now() };
    };

    canvasEl.addEventListener('mousedown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      mouseDown = true;
      const pt = mapClientPoint(canvasEl, ev.clientX, ev.clientY);
      emit(listeners.touchStart, buildSinglePayload(pt.x, pt.y, 0));
    });

    globalObj.addEventListener('mousemove', (ev) => {
      if (!mouseDown) return;
      const pt = mapClientPoint(canvasEl, ev.clientX, ev.clientY);
      emit(listeners.touchMove, buildSinglePayload(pt.x, pt.y, 0));
    });

    globalObj.addEventListener('mouseup', (ev) => {
      if (!mouseDown) return;
      mouseDown = false;
      const pt = mapClientPoint(canvasEl, ev.clientX, ev.clientY);
      emit(listeners.touchEnd, {
        touches: [],
        changedTouches: [{ identifier: 0, clientX: pt.x, clientY: pt.y, pageX: pt.x, pageY: pt.y, x: pt.x, y: pt.y }],
        timeStamp: Date.now()
      });
    });

    const convertTouchList = (touchList) => {
      const out = [];
      for (let i = 0; i < touchList.length; i += 1) {
        const src = touchList[i];
        const pt = mapClientPoint(canvasEl, src.clientX, src.clientY);
        out.push({
          identifier: src.identifier,
          clientX: pt.x,
          clientY: pt.y,
          pageX: pt.x,
          pageY: pt.y,
          x: pt.x,
          y: pt.y
        });
      }
      return out;
    };

    canvasEl.addEventListener('touchstart', (ev) => {
      ev.preventDefault();
      emit(listeners.touchStart, {
        touches: convertTouchList(ev.touches),
        changedTouches: convertTouchList(ev.changedTouches),
        timeStamp: Date.now()
      });
    }, { passive: false });

    canvasEl.addEventListener('touchmove', (ev) => {
      ev.preventDefault();
      emit(listeners.touchMove, {
        touches: convertTouchList(ev.touches),
        changedTouches: convertTouchList(ev.changedTouches),
        timeStamp: Date.now()
      });
    }, { passive: false });

    canvasEl.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      emit(listeners.touchEnd, {
        touches: convertTouchList(ev.touches),
        changedTouches: convertTouchList(ev.changedTouches),
        timeStamp: Date.now()
      });
    }, { passive: false });

    canvasEl.addEventListener('touchcancel', (ev) => {
      ev.preventDefault();
      emit(listeners.touchCancel, {
        touches: convertTouchList(ev.touches),
        changedTouches: convertTouchList(ev.changedTouches),
        timeStamp: Date.now()
      });
    }, { passive: false });
  }

  const audioEngineState = {
    unlocked: false,
    autoplayBlocked: false,
    unlockCount: 0,
    lastError: '',
    lastSfxSrc: '',
    contexts: new Set(),
    pendingContexts: new Set(),
    recentEvents: [],
    webAudioCtx: null
  };

  function basenameFromUrl(urlStr) {
    const clean = String(urlStr || '').split('?')[0];
    const parts = clean.split('/');
    return parts[parts.length - 1] || '';
  }

  function recordAudioEvent(type, src, loop, ok, detail) {
    audioEngineState.recentEvents.push({
      ts: Date.now(),
      type,
      src: src || '',
      file: basenameFromUrl(src),
      loop: Boolean(loop),
      ok: Boolean(ok),
      detail: detail || ''
    });
    if (audioEngineState.recentEvents.length > 20) {
      audioEngineState.recentEvents.shift();
    }
  }

  function unlockBrowserAudioFromGesture() {
    if (!audioEngineState.unlocked) {
      audioEngineState.unlocked = true;
      audioEngineState.unlockCount += 1;
      recordAudioEvent('gesture_unlock', '', false, true, 'user_gesture');
    }
    try {
      const AC = globalObj.AudioContext || globalObj.webkitAudioContext;
      if (AC) {
        if (!audioEngineState.webAudioCtx) {
          audioEngineState.webAudioCtx = new AC();
        }
        if (audioEngineState.webAudioCtx.state === 'suspended') {
          audioEngineState.webAudioCtx.resume().catch(() => {});
        }
      }
    } catch (err) {
      // Non-fatal WebAudio resume fallback
    }

    if (audioEngineState.pendingContexts.size > 0) {
      const pending = Array.from(audioEngineState.pendingContexts);
      audioEngineState.pendingContexts.clear();
      audioEngineState.autoplayBlocked = false;
      for (let i = 0; i < pending.length; i += 1) {
        pending[i]._retryPlayAfterUnlock();
      }
    }
  }

  ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach((evName) => {
    globalObj.addEventListener(evName, unlockBrowserAudioFromGesture, { capture: true, passive: true });
  });

  function createInnerAudioContextShim(opts) {
    let audioEl = null;
    let currentSrc = '';
    let currentVolume = 1.0;
    let currentPlaybackRate = 1.0;
    let currentLoop = Boolean(opts && opts.loop);
    let wantPlay = false;
    let isPlaying = false;
    let isDestroyed = false;
    let blockedByAutoplay = false;
    const endedCbs = [];
    const errorCbs = [];

    function ensureEl() {
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.preload = 'auto';
        audioEl.volume = currentVolume;
        audioEl.loop = currentLoop;
        audioEl.addEventListener('playing', () => {
          if (isDestroyed || !wantPlay) return;
          isPlaying = true;
          blockedByAutoplay = false;
          audioEngineState.unlocked = true;
          audioEngineState.pendingContexts.delete(handle);
          audioEngineState.autoplayBlocked = audioEngineState.pendingContexts.size > 0;
        });
        audioEl.addEventListener('pause', () => {
          isPlaying = false;
        });
        audioEl.addEventListener('ended', () => {
          if (!currentLoop) {
            isPlaying = false;
            wantPlay = false;
          }
          emit(endedCbs, {});
        });
        audioEl.addEventListener('error', () => {
          const mediaErr = audioEl && audioEl.error
            ? `MediaError(${audioEl.error.code}): ${audioEl.error.message || 'decode/load failed'}`
            : 'audio element error';
          audioEngineState.lastError = `${currentSrc} -> ${mediaErr}`;
          recordAudioEvent('media_error', currentSrc, currentLoop, false, mediaErr);
          console.error('[wx_shim audio media error]', currentSrc, mediaErr);
          emit(errorCbs, { errMsg: mediaErr });
        });
      }
      return audioEl;
    }

    function attemptPlay(isRetry) {
      if (isDestroyed || !currentSrc || !wantPlay) return;
      const el = ensureEl();
      el.loop = currentLoop;
      el.volume = currentVolume;
      try { el.playbackRate = currentPlaybackRate; } catch (re) {}
      if (!currentLoop) {
        audioEngineState.lastSfxSrc = currentSrc;
      }
      try {
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (isDestroyed || !wantPlay) {
              try { el.pause(); } catch (e) {}
              return;
            }
            isPlaying = true;
            blockedByAutoplay = false;
            audioEngineState.unlocked = true;
            audioEngineState.pendingContexts.delete(handle);
            audioEngineState.autoplayBlocked = audioEngineState.pendingContexts.size > 0;
            recordAudioEvent(isRetry ? 'play_unlocked' : 'play_ok', currentSrc, currentLoop, true, '');
          }).catch((err) => {
            const errName = (err && err.name) || 'Error';
            const errMsg = (err && err.message) || String(err || 'play rejected');
            const fullMsg = `${errName}: ${errMsg}`;
            const isAutoplay = errName === 'NotAllowedError' || /not allowed|didn't interact|autoplay/i.test(fullMsg);
            if (isAutoplay) {
              blockedByAutoplay = true;
              audioEngineState.autoplayBlocked = true;
              audioEngineState.lastError = fullMsg;
              if (wantPlay && !isDestroyed && currentLoop) {
                audioEngineState.pendingContexts.add(handle);
              }
              recordAudioEvent('autoplay_pending', currentSrc, currentLoop, false, fullMsg);
              console.warn('[wx_shim audio awaiting user gesture]', currentSrc, fullMsg);
            } else if (errName === 'AbortError') {
              recordAudioEvent('play_aborted', currentSrc, currentLoop, false, fullMsg);
              if (wantPlay && !isDestroyed && currentLoop) {
                setTimeout(() => {
                  if (wantPlay && !isDestroyed && !isPlaying) {
                    attemptPlay(true);
                  }
                }, 30);
              }
            } else {
              audioEngineState.lastError = fullMsg;
              recordAudioEvent('play_error', currentSrc, currentLoop, false, fullMsg);
              console.error('[wx_shim audio playback error]', currentSrc, fullMsg);
              emit(errorCbs, { errMsg: fullMsg });
            }
          });
        } else {
          isPlaying = true;
          recordAudioEvent('play_sync', currentSrc, currentLoop, true, '');
        }
      } catch (err) {
        const msg = String(err && err.message ? err.message : err);
        audioEngineState.lastError = msg;
        recordAudioEvent('play_throw', currentSrc, currentLoop, false, msg);
        console.error('[wx_shim audio play exception]', currentSrc, msg);
        emit(errorCbs, { errMsg: msg });
      }
    }

    const handle = {
      get src() {
        return currentSrc;
      },
      set src(val) {
        const nextSrc = normalizeAssetUrl(val);
        const changed = nextSrc !== currentSrc;
        currentSrc = nextSrc;
        const el = ensureEl();
        if (currentSrc && changed) {
          isPlaying = false;
          el.src = currentSrc;
        }
      },
      get volume() {
        return currentVolume;
      },
      set volume(val) {
        currentVolume = Math.max(0, Math.min(1, Number(val) || 0));
        if (audioEl) audioEl.volume = currentVolume;
      },
      get playbackRate() {
        return currentPlaybackRate;
      },
      set playbackRate(val) {
        currentPlaybackRate = Math.max(0.5, Math.min(2.0, Number(val) || 1.0));
        if (audioEl) {
          try { audioEl.playbackRate = currentPlaybackRate; } catch (re) {}
        }
      },
      get loop() {
        return currentLoop;
      },
      set loop(val) {
        currentLoop = Boolean(val);
        if (audioEl) audioEl.loop = currentLoop;
      },
      get paused() {
        return !audioEl || Boolean(audioEl.paused);
      },
      get currentTime() {
        return audioEl ? (Number(audioEl.currentTime) || 0) : 0;
      },
      get duration() {
        return audioEl ? (Number(audioEl.duration) || 0) : 0;
      },
      play() {
        if (isDestroyed || !currentSrc) return;
        wantPlay = true;
        attemptPlay(false);
      },
      pause() {
        wantPlay = false;
        isPlaying = false;
        blockedByAutoplay = false;
        audioEngineState.pendingContexts.delete(handle);
        audioEngineState.autoplayBlocked = audioEngineState.pendingContexts.size > 0;
        if (!audioEl) return;
        try {
          audioEl.pause();
        } catch (err) {
          console.error('[wx_shim audio pause error]', err);
        }
      },
      stop() {
        wantPlay = false;
        isPlaying = false;
        blockedByAutoplay = false;
        audioEngineState.pendingContexts.delete(handle);
        audioEngineState.autoplayBlocked = audioEngineState.pendingContexts.size > 0;
        if (!audioEl) return;
        try {
          audioEl.pause();
          audioEl.currentTime = 0;
        } catch (err) {
          console.error('[wx_shim audio stop error]', err);
        }
      },
      seek(sec) {
        if (!audioEl) return;
        try {
          audioEl.currentTime = Math.max(0, Number(sec) || 0);
        } catch (err) {
          // Ignore seek before metadata ready
        }
      },
      destroy() {
        this.stop();
        isDestroyed = true;
        audioEngineState.contexts.delete(handle);
        audioEl = null;
      },
      onEnded(cb) {
        if (typeof cb === 'function') endedCbs.push(cb);
      },
      offEnded(cb) {
        removeListener(endedCbs, cb);
      },
      onError(cb) {
        if (typeof cb === 'function') errorCbs.push(cb);
      },
      offError(cb) {
        removeListener(errorCbs, cb);
      },
      _retryPlayAfterUnlock() {
        if (!isDestroyed && wantPlay && currentSrc) {
          attemptPlay(true);
        } else {
          audioEngineState.pendingContexts.delete(handle);
          audioEngineState.autoplayBlocked = audioEngineState.pendingContexts.size > 0;
        }
      },
      _inspect() {
        return {
          src: currentSrc,
          file: basenameFromUrl(currentSrc),
          loop: currentLoop,
          volume: currentVolume,
          wantPlay,
          isPlaying: Boolean(audioEl && !audioEl.paused && !audioEl.ended && (isPlaying || audioEl.currentTime > 0 || audioEl.readyState >= 2)),
          paused: !audioEl || Boolean(audioEl.paused),
          blockedByAutoplay,
          currentTime: audioEl ? Number(audioEl.currentTime || 0) : 0,
          readyState: audioEl ? audioEl.readyState : 0
        };
      }
    };

    audioEngineState.contexts.add(handle);
    return handle;
  }

  function applyStageGeometry() {
    const stageEl = document.getElementById('phone-stage');
    const canvasEl = document.getElementById('game-canvas');
    const capsuleEl = document.getElementById('capsule-overlay');
    const notchEl = document.getElementById('notch-guide');
    const homeEl = document.getElementById('home-guide');
    if (stageEl) {
      stageEl.style.width = `${currentPreset.windowWidth}px`;
      stageEl.style.height = `${currentPreset.windowHeight}px`;
    }
    if (canvasEl) {
      canvasEl.style.width = `${currentPreset.windowWidth}px`;
      canvasEl.style.height = `${currentPreset.windowHeight}px`;
    }
    if (capsuleEl) {
      const m = currentPreset.menuRect;
      capsuleEl.style.top = `${m.top}px`;
      capsuleEl.style.left = `${m.left}px`;
      capsuleEl.style.width = `${m.width}px`;
      capsuleEl.style.height = `${m.height}px`;
    }
    if (notchEl) {
      notchEl.style.height = `${currentPreset.statusBarHeight}px`;
      notchEl.dataset.hasNotch = currentPreset.hasNotch ? '1' : '0';
    }
    if (homeEl) {
      const safeBottom = Math.max(0, currentPreset.windowHeight - currentPreset.safeArea.bottom);
      homeEl.style.height = `${safeBottom}px`;
      homeEl.style.display = safeBottom > 0 ? 'flex' : 'none';
    }
  }

  const rewardedAdDebugState = {
    visible: false,
    remainingSec: 0,
    completed: false,
    lastAdUnitId: ''
  };

  function createRewardedVideoAdShim(opts) {
    const adUnitId = (opts && opts.adUnitId) ? String(opts.adUnitId) : 'adunit-preview';
    const closeListeners = [];
    const errorListeners = [];
    let activeOverlay = null;
    let countdownTimer = null;

    function clearModal() {
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      if (activeOverlay && activeOverlay.parentNode) {
        activeOverlay.parentNode.removeChild(activeOverlay);
      }
      activeOverlay = null;
      rewardedAdDebugState.visible = false;
      rewardedAdDebugState.remainingSec = 0;
    }

    function openPreviewAdModal() {
      clearModal();
      const stage = document.getElementById('phone-stage') || document.body;
      const overlay = document.createElement('div');
      overlay.id = 'wx-rewarded-ad-modal';
      overlay.style.cssText = [
        'position:absolute',
        'inset:0',
        'z-index:9999',
        'background:rgba(8,10,14,0.88)',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:18px'
      ].join(';');

      const card = document.createElement('div');
      card.style.cssText = [
        'width:100%',
        'max-width:332px',
        'background:linear-gradient(160deg,#231a12,#14171f)',
        'border:1.5px solid #D49B38',
        'border-radius:14px',
        'padding:18px 16px',
        'color:#f6ead2',
        'box-shadow:0 16px 40px rgba(0,0,0,0.72)',
        'text-align:center',
        'font-family:"PingFang SC","Microsoft YaHei",sans-serif'
      ].join(';');

      const title = document.createElement('div');
      title.textContent = '驿报军需 · 激励视频（3秒模拟）';
      title.style.cssText = 'font-size:15px;font-weight:700;color:#FFD84D;margin-bottom:8px;';

      const desc = document.createElement('div');
      desc.textContent = '完整观看 3 秒后可领取首领战军需补给包（破甲灵箭×15 + 羽箭×20 + 回气血50% + 15秒侠气贯弓）';
      desc.style.cssText = 'font-size:12px;color:#d6cbb8;line-height:1.5;margin-bottom:14px;';

      const countdownEl = document.createElement('div');
      countdownEl.id = 'wx-ad-countdown';
      countdownEl.textContent = '倒计时：3.0 秒';
      countdownEl.style.cssText = 'font-size:16px;font-weight:700;color:#FFF4D2;margin-bottom:10px;';

      const barWrap = document.createElement('div');
      barWrap.style.cssText = 'width:100%;height:8px;background:rgba(255,255,255,0.12);border-radius:999px;overflow:hidden;margin-bottom:16px;';
      const barFill = document.createElement('div');
      barFill.id = 'wx-ad-progress';
      barFill.style.cssText = 'width:0%;height:100%;background:linear-gradient(90deg,#D49B38,#FFD84D);transition:width 0.1s linear;';
      barWrap.appendChild(barFill);

      const claimBtn = document.createElement('button');
      claimBtn.id = 'btn-ad-claim';
      claimBtn.type = 'button';
      claimBtn.disabled = true;
      claimBtn.textContent = '看完领奖（还剩 3 秒）';
      claimBtn.style.cssText = [
        'width:100%',
        'padding:10px 12px',
        'border-radius:10px',
        'border:1px solid #8a7b62',
        'background:rgba(70,62,50,0.65)',
        'color:#a89f90',
        'font-size:13px',
        'font-weight:700',
        'cursor:not-allowed',
        'margin-bottom:10px'
      ].join(';');

      const closeEarlyBtn = document.createElement('button');
      closeEarlyBtn.id = 'btn-ad-close-early';
      closeEarlyBtn.type = 'button';
      closeEarlyBtn.textContent = '提前关闭（不发奖）';
      closeEarlyBtn.style.cssText = [
        'width:100%',
        'padding:9px 12px',
        'border-radius:10px',
        'border:1px solid rgba(242,139,130,0.55)',
        'background:rgba(104,34,26,0.85)',
        'color:#ffd6d2',
        'font-size:12px',
        'cursor:pointer'
      ].join(';');

      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(countdownEl);
      card.appendChild(barWrap);
      card.appendChild(claimBtn);
      card.appendChild(closeEarlyBtn);
      overlay.appendChild(card);
      stage.appendChild(overlay);
      activeOverlay = overlay;

      const totalMs = 3000;
      const startedAt = Date.now();
      rewardedAdDebugState.visible = true;
      rewardedAdDebugState.remainingSec = 3.0;
      rewardedAdDebugState.completed = false;
      rewardedAdDebugState.lastAdUnitId = adUnitId;

      function updateTick() {
        const elapsed = Date.now() - startedAt;
        const leftMs = Math.max(0, totalMs - elapsed);
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        barFill.style.width = `${pct.toFixed(1)}%`;
        rewardedAdDebugState.remainingSec = Math.round((leftMs / 1000) * 10) / 10;

        if (leftMs <= 0) {
          if (countdownTimer) {
            clearInterval(countdownTimer);
            countdownTimer = null;
          }
          rewardedAdDebugState.completed = true;
          countdownEl.textContent = '观看完成 · 可领取军需补给！';
          countdownEl.style.color = '#92f2c4';
          claimBtn.disabled = false;
          claimBtn.textContent = '看完领奖';
          claimBtn.style.background = 'linear-gradient(135deg,#b5481f,#d49b38)';
          claimBtn.style.borderColor = '#FFD84D';
          claimBtn.style.color = '#FFF8DC';
          claimBtn.style.cursor = 'pointer';
        } else {
          countdownEl.textContent = `倒计时：${(leftMs / 1000).toFixed(1)} 秒`;
          claimBtn.textContent = `看完领奖（还剩 ${Math.ceil(leftMs / 1000)} 秒）`;
        }
      }

      countdownTimer = setInterval(updateTick, 100);
      updateTick();

      claimBtn.addEventListener('click', () => {
        if (claimBtn.disabled || !rewardedAdDebugState.completed) return;
        clearModal();
        emit(closeListeners.slice(), { isEnded: true });
      });

      closeEarlyBtn.addEventListener('click', () => {
        clearModal();
        emit(closeListeners.slice(), { isEnded: false });
      });
    }

    return {
      load() {
        return Promise.resolve();
      },
      show() {
        openPreviewAdModal();
        return Promise.resolve();
      },
      onClose(cb) {
        if (typeof cb === 'function') closeListeners.push(cb);
      },
      offClose(cb) {
        removeListener(closeListeners, cb);
      },
      onError(cb) {
        if (typeof cb === 'function') errorListeners.push(cb);
      },
      offError(cb) {
        removeListener(errorListeners, cb);
      },
      destroy() {
        clearModal();
        closeListeners.length = 0;
        errorListeners.length = 0;
      }
    };
  }

  const wxShim = {
    __isPreviewShim: true,
    env: {
      USER_DATA_PATH: '/__virtual_wx_user_data__'
    },
    createCanvas() {
      if (!rootCanvasCreated) {
        rootCanvasCreated = true;
        const canvasEl = document.getElementById('game-canvas') || document.createElement('canvas');
        applyStageGeometry();
        attachCanvasPointerBridge(canvasEl);
        return canvasEl;
      }
      return document.createElement('canvas');
    },
    createOffscreenCanvas(opts) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Number(opts && opts.width) || 128);
      c.height = Math.max(1, Number(opts && opts.height) || 128);
      return c;
    },
    preDownloadSubpackage(opts) {
      const name = String((opts && opts.name) || '');
      const st = subpackageStates[name] || { name, root: `subpackages/${name}`, predownloaded: false, loaded: false, progress: 0 };
      subpackageStates[name] = st;
      st.predownloaded = true;
      const task = {
        onProgressUpdate(cb) {
          if (typeof cb === 'function') {
            setTimeout(() => cb({ progress: 100, totalBytesWritten: 1, totalBytesExpectedToWrite: 1 }), 10);
          }
        }
      };
      setTimeout(() => {
        if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'preDownloadSubpackage:ok', name });
        if (opts && typeof opts.complete === 'function') opts.complete({ errMsg: 'preDownloadSubpackage:ok', name });
      }, 15);
      return task;
    },
    loadSubpackage(opts) {
      const name = String((opts && opts.name) || '');
      const st = subpackageStates[name] || { name, root: `subpackages/${name}`, predownloaded: false, loaded: false, progress: 0 };
      subpackageStates[name] = st;
      const progressCbs = [];
      const entryUrl = `/${st.root}/game.js`;

      fetch(entryUrl, { cache: 'no-store' })
        .then((resp) => {
          if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${entryUrl}`);
          return resp.text();
        })
        .then(() => {
          st.loaded = true;
          st.progress = 100;
          if (globalObj.__SHANHAI_CJS__ && typeof globalObj.__SHANHAI_CJS__.loadModule === 'function') {
            try {
              globalObj.__SHANHAI_CJS__.loadModule(entryUrl);
            } catch (e) {
              console.error('[wx_shim loadSubpackage eval failed]', entryUrl, e);
            }
          }
          for (let i = 0; i < progressCbs.length; i += 1) {
            try { progressCbs[i]({ progress: 100 }); } catch (e) {}
          }
          if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'loadSubpackage:ok', name });
          if (opts && typeof opts.complete === 'function') opts.complete({ errMsg: 'loadSubpackage:ok', name });
        })
        .catch((err) => {
          if (opts && typeof opts.fail === 'function') opts.fail({ errMsg: String(err && err.message ? err.message : err) });
          if (opts && typeof opts.complete === 'function') opts.complete({ errMsg: String(err && err.message ? err.message : err) });
        });

      return {
        onProgressUpdate(cb) {
          if (typeof cb === 'function') progressCbs.push(cb);
        }
      };
    },
    onAudioInterruptionEnd(cb) {
      if (typeof cb === 'function') listeners.audioInterruptionEnd.push(cb);
    },
    createImage() {
      const img = new Image();
      const origDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(img, 'src', {
        configurable: true,
        get() {
          return origDesc.get.call(this);
        },
        set(rawVal) {
          const norm = normalizeAssetUrl(rawVal);
          imageStats.requested[norm] = true;
          const prevOnload = img.onload;
          const prevOnerror = img.onerror;
          img.onload = function onWrappedLoad(ev) {
            imageStats.loaded[norm] = { w: img.naturalWidth, h: img.naturalHeight };
            delete imageStats.failed[norm];
            if (typeof prevOnload === 'function') prevOnload.call(this, ev);
          };
          img.onerror = function onWrappedErr(ev) {
            imageStats.failed[norm] = true;
            if (typeof prevOnerror === 'function') prevOnerror.call(this, ev);
          };
          origDesc.set.call(this, norm);
        }
      });
      return img;
    },
    getSystemInfoSync() {
      return {
        windowWidth: currentPreset.windowWidth,
        windowHeight: currentPreset.windowHeight,
        screenWidth: currentPreset.windowWidth,
        screenHeight: currentPreset.windowHeight,
        pixelRatio: currentPreset.pixelRatio,
        statusBarHeight: currentPreset.statusBarHeight,
        safeArea: Object.assign({}, currentPreset.safeArea),
        platform: 'devtools',
        SDKVersion: '2.32.3'
      };
    },
    getWindowInfo() {
      return this.getSystemInfoSync();
    },
    getMenuButtonBoundingClientRect() {
      return Object.assign({}, currentPreset.menuRect);
    },
    onTouchStart(cb) {
      if (typeof cb === 'function') listeners.touchStart.push(cb);
    },
    offTouchStart(cb) {
      removeListener(listeners.touchStart, cb);
    },
    onTouchMove(cb) {
      if (typeof cb === 'function') listeners.touchMove.push(cb);
    },
    offTouchMove(cb) {
      removeListener(listeners.touchMove, cb);
    },
    onTouchEnd(cb) {
      if (typeof cb === 'function') listeners.touchEnd.push(cb);
    },
    offTouchEnd(cb) {
      removeListener(listeners.touchEnd, cb);
    },
    onTouchCancel(cb) {
      if (typeof cb === 'function') listeners.touchCancel.push(cb);
    },
    offTouchCancel(cb) {
      removeListener(listeners.touchCancel, cb);
    },
    onWindowResize(cb) {
      if (typeof cb === 'function') listeners.windowResize.push(cb);
    },
    onShow(cb) {
      if (typeof cb === 'function') listeners.show.push(cb);
    },
    onHide(cb) {
      if (typeof cb === 'function') listeners.hide.push(cb);
    },
    createInnerAudioContext(opts) {
      return createInnerAudioContextShim(opts);
    },
    createRewardedVideoAd(opts) {
      return createRewardedVideoAdShim(opts);
    },
    setInnerAudioOption() {},
    setStatusBarStyle(opts) {
      if (opts && typeof opts.success === 'function') opts.success({});
    },
    vibrateShort() {},
    showToast(opts) {
      if (opts && opts.title) {
        const banner = document.getElementById('shim-toast-mirror');
        if (banner) {
          banner.textContent = String(opts.title);
        }
      }
    },
    getFileSystemManager() {
      return {
        accessSync(filePath) {
          const clean = String(filePath || '').replace(/^\/+/, '');
          if (packagedVoiceSet.has(clean)) {
            return;
          }
          throw new Error(`ENOENT: ${clean}`);
        }
      };
    },
    getStorageSync(key) {
      try {
        const raw = globalObj.localStorage.getItem(String(key));
        if (raw === null || raw === undefined || raw === '') return '';
        try {
          return JSON.parse(raw);
        } catch (parseErr) {
          return raw;
        }
      } catch (err) {
        return '';
      }
    },
    setStorageSync(key, value) {
      try {
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        globalObj.localStorage.setItem(String(key), serialized);
        emit(storageListeners, { key: String(key), value });
      } catch (err) {
        console.error('[wx_shim setStorageSync failed]', err);
      }
    },
    removeStorageSync(key) {
      try {
        globalObj.localStorage.removeItem(String(key));
        emit(storageListeners, { key: String(key), value: null });
      } catch (err) {
        // Ignore
      }
    }
  };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        emit(listeners.hide, {});
      } else {
        emit(listeners.show, {});
      }
    });
  }

  globalObj.wx = wxShim;
  globalObj.__SHANHAI_WX_SHIM__ = {
    DEVICE_PRESETS,
    getPreset: () => currentPreset,
    setDevicePreset(presetKey) {
      if (!DEVICE_PRESETS[presetKey]) return currentPreset;
      currentPreset = DEVICE_PRESETS[presetKey];
      applyStageGeometry();
      emit(listeners.windowResize, {
        windowWidth: currentPreset.windowWidth,
        windowHeight: currentPreset.windowHeight
      });
      return currentPreset;
    },
    onStorageChange(cb) {
      if (typeof cb === 'function') storageListeners.push(cb);
    },
    getImageStats() {
      return {
        requestedCount: Object.keys(imageStats.requested).length,
        loadedCount: Object.keys(imageStats.loaded).length,
        failedCount: Object.keys(imageStats.failed).length,
        failed: Object.keys(imageStats.failed),
        loaded: Object.assign({}, imageStats.loaded)
      };
    },
    mapClientPoint(clientX, clientY) {
      if (!boundCanvas) return { x: clientX, y: clientY };
      return mapClientPoint(boundCanvas, clientX, clientY);
    },
    getRewardedAdState() {
      return Object.assign({}, rewardedAdDebugState);
    },
    getSubpackageShimStates() {
      return JSON.parse(JSON.stringify(subpackageStates));
    },
    getAudioDebugState() {
      let activeBgm = null;
      let playingLoopCount = 0;
      const loopTracks = [];
      audioEngineState.contexts.forEach((ctxHandle) => {
        const info = ctxHandle._inspect();
        if (info.loop) {
          loopTracks.push(info);
          if (info.isPlaying) playingLoopCount += 1;
          if (info.wantPlay) activeBgm = info;
        }
      });
      return {
        unlocked: audioEngineState.unlocked,
        autoplayBlocked: audioEngineState.autoplayBlocked,
        activeContextCount: audioEngineState.contexts.size,
        playingLoopCount,
        activeBgmSrc: activeBgm ? activeBgm.src : '',
        activeBgmFile: activeBgm ? activeBgm.file : '',
        activeBgmVolume: activeBgm ? activeBgm.volume : null,
        activeBgmPlaying: Boolean(activeBgm && activeBgm.isPlaying),
        activeBgmPaused: activeBgm ? activeBgm.paused : true,
        activeBgmCurrentTime: activeBgm ? activeBgm.currentTime : 0,
        lastSfxSrc: audioEngineState.lastSfxSrc,
        lastSfxFile: basenameFromUrl(audioEngineState.lastSfxSrc),
        lastError: audioEngineState.lastError,
        recentEvents: audioEngineState.recentEvents.slice(-8),
        loopTracks
      };
    }
  };
})(window);
