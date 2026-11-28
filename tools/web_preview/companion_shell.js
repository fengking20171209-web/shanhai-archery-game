(function initShanHaiCompanionShell() {
  'use strict';

  const ANCHOR_STORAGE_KEY = '__shanhai_scene_anchor_v1';
  const HOT_RELOAD_PREF_KEY = '__shanhai_hot_reload_on_v1';
  const CAPSULE_PREF_KEY = '__shanhai_capsule_red_on_v1';

  const errorStacks = [];
  window.__SHANHAI_ERROR_STACKS__ = errorStacks;

  function safeSnapshotMeta() {
    try {
      const rt = window.__SHANHAI_RUNTIME__;
      if (rt && typeof rt.getStateSnapshot === 'function') {
        const s = rt.getStateSnapshot();
        return {
          viewMode: s.viewMode || '',
          modalType: s.modalType || '',
          stageLevel: s.combat ? s.combat.stageLevel : 0
        };
      }
    } catch (e) {}
    return { viewMode: '', modalType: '', stageLevel: 0 };
  }

  function pushErrorRecord(kind, message, stack) {
    const meta = safeSnapshotMeta();
    errorStacks.push({
      time: new Date().toISOString(),
      kind,
      message: String(message || ''),
      stack: String(stack || ''),
      viewMode: meta.viewMode,
      modalType: meta.modalType,
      stageLevel: meta.stageLevel
    });
    if (errorStacks.length > 50) errorStacks.shift();
    updateCompanionView();
  }

  window.addEventListener('error', (ev) => {
    const err = ev && ev.error;
    pushErrorRecord('window.error', (ev && ev.message) || 'Uncaught error', (err && err.stack) || `${ev.filename || ''}:${ev.lineno || 0}:${ev.colno || 0}`);
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev && ev.reason;
    pushErrorRecord('unhandledrejection', (r && r.message) || String(r || 'Promise rejection'), (r && r.stack) || '');
  });

  const prevConsoleError = console.error.bind(console);
  console.error = function companionTrackedConsoleError(...args) {
    const msg = args.map((a) => (a && a.stack ? a.message : String(a))).join(' ');
    const st = args.find((a) => a && a.stack);
    pushErrorRecord('console.error', msg, st ? st.stack : (new Error(msg).stack || ''));
    prevConsoleError(...args);
  };

  async function copyTextToClipboard(text) {
    const str = String(text || '');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }

  function seedShanhai10SlotTestLoadout(rt) {
    try {
      const SC = window.__SHANHAI_CJS__.loadModule('/core/SaveContract.js');
      const CP = window.__SHANHAI_CJS__.loadModule('/core/CharacterProgression.js');
      const LE = window.__SHANHAI_CJS__.loadModule('/core/LootEngine.js');
      const sv = rt.getSave();
      if (!sv) return;
      SC.migrateEquipped5To10(sv);
      sv.difficulty = 'nightmare';
      sv.activeShaPressurePct = 78;
      sv.gold = Math.max(25880, Number(sv.gold) || 0);
      if (!sv.materials) sv.materials = {};
      sv.materials.refined_iron = Math.max(68, Number(sv.materials.refined_iron) || 0);
      sv.materials.item_xisui_pill = Math.max(2, Number(sv.materials.item_xisui_pill) || 0);
      sv.materials.meat_boss_paw = Math.max(3, Number(sv.materials.meat_boss_paw) || 0);

      const p = CP.ensureProgressionState(sv);
      p.unlockedRealms.nightmare = true;
      p.level = 21;
      p.attrs = { bili: 15, shenfa: 15, gengu: 15, shenshi: 15 };
      p.permanentQuestPoints = 0;
      p.unspentPoints = 100;
      CP.prepareProgressionSignature(sv);

      const mk = (rar, id, uidSuffix) => {
        const it = LE.generateEquipmentByRarity(rar, 'nightmare', id);
        it.instanceId = `sh_seed_${uidSuffix}`;
        it.uid = `uid_sh_${uidSuffix}`;
        return SC.normalizeEquipmentObject(it);
      };
      const seedBoots = mk('unique', 'u_zhuque_boots', 'boots_zhuque');
      seedBoots.stats.fireResist = 92;
      seedBoots.stats.lightningResist = 36;
      sv.equipped = {
        mainHand: mk('legendary', 'leg_houyi_sun_bow', 'main_houyi'),
        offHand: mk('legendary', 'leg_baibu_quiver', 'off_baibu'),
        helm: mk('unique', 'u_yingzhao_helm', 'helm_yingzhao'),
        amulet: mk('legendary', 'leg_qingqiu_nine_tail_pendant', 'amu_qingqiu'),
        armor: mk('unique', 'u_kuafu_armor', 'armor_kuafu'),
        belt: mk('unique', 'u_xuanwu_belt', 'belt_xuanwu'),
        ringLeft: mk('unique', 'u_qingqiu_ring', 'ring_left_qq'),
        ringRight: mk('unique', 'u_shennong_ring', 'ring_right_sn'),
        legs: mk('unique', 'u_qilin_legguards', 'legs_qilin'),
        boots: seedBoots
      };

      const bagSpareRing = mk('unique', 'u_qingqiu_ring', 'bag_ring_alt');
      const bagFrostXbow = mk('legendary', 'leg_kunlun_frost_xbow', 'bag_kunlun');
      const bagRareBelt = LE.generateEquipmentByRarity('rare', 'nightmare');
      const bagMagicBoots = LE.generateEquipmentByRarity('magic', 'nightmare');
      sv.bagEquipment = [bagSpareRing, bagFrostXbow, bagRareBelt, bagMagicBoots];

      sv.charms = {
        largeEquipped: [{ charmId: 'ch_lg_sh_1', charmType: 'large_charm', name: '太古破甲大护身符', mf: 6, armorPen: 5, allResist: 8 }],
        smallEquipped: [
          { charmId: 'ch_sm_sh_1', charmType: 'small_charm', name: '山海吉运小符', mf: 7, atk: 3, allResist: 5 },
          { charmId: 'ch_sm_sh_2', charmType: 'small_charm', name: '辟火灵韵小符', mf: 5, atk: 2, allResist: 6 }
        ],
        stash: [
          { charmId: 'ch_st_inactive_1', charmType: 'large_charm', name: '荒古镇煞大符', mf: 6, armorPen: 4, allResist: 7 }
        ]
      };

      const st = SC.ensureQiankunStashState(sv);
      if (st.treasures.length === 0) {
        const trBow = mk('legendary', 'bow_xingtian_earthbreaker', 'stash_xingtian');
        trBow.locked = true;
        trBow.stashKind = 'equipment';
        st.treasures.push(trBow);
      }
      if (st.equipment.length === 0) {
        const stEq = LE.generateEquipmentByRarity('rare', 'nightmare');
        stEq.stashKind = 'equipment';
        st.equipment.push(stEq);
      }
      if (st.materials.length === 0) {
        st.materials.push({ itemId: 'ore_buzhou_meteor', name: '不周陨铁', qty: 6, rarity: 'unique', category: 'ore', stashKind: 'material' });
      }
      if (!Array.isArray(sv.unlockedBlueprints) || sv.unlockedBlueprints.length === 0) {
        sv.unlockedBlueprints = ['bp_hundred_pierce_bow', 'bp_rhino_belt', 'bp_scale_legs', 'bp_wind_boots'];
      }
      SC.restoreCampHealthFull(sv, Date.now(), { skipPersist: true });
      SC.applyDefeatWoundedState(sv, Date.now(), { skipPersist: true });
      SC.persistSave(sv);
    } catch (e) {
      console.error('seedShanhai10SlotTestLoadout error:', e);
    }
  }

  const SCENE_ANCHORS = {
    camp: {
      id: 'camp',
      label: '青松营地主页',
      run(rt) {
        rt.concludeHuntIfActive();
        rt.closeModalForPreview();
      }
    },
    shanhai_inventory: {
      id: 'shanhai_inventory',
      label: '商周青铜·十槽物品栏与百点潜能',
      run(rt) {
        rt.concludeHuntIfActive();
        seedShanhai10SlotTestLoadout(rt);
        rt.openModalForPreview('bag', { bypassMvpSeal: true });
      }
    },
    qiankun_stash: {
      id: 'qiankun_stash',
      label: '营地·乾坤大箱(240格四仓)',
      run(rt) {
        rt.concludeHuntIfActive();
        seedShanhai10SlotTestLoadout(rt);
        rt.openModalForPreview('qiankunStash', { bypassMvpSeal: true });
      }
    },
    prologue_sunbow: {
      id: 'prologue_sunbow',
      label: '序章·射日神弓(25s爽射)',
      run(rt) {
        rt.concludeHuntIfActive();
        rt.closeModalForPreview();
        rt.startHuntAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: true, isGodBowPrologue: true });
      }
    },
    stage2_frost: {
      id: 'stage2_frost',
      label: '二关·寒霜削峰(冰球预警)',
      run(rt) {
        rt.enterAct1Stage2Boss();
      }
    },
    loot_locker: {
      id: 'loot_locker',
      label: '开箱·商周青铜秘匣结算',
      run(rt) {
        rt.openShanhaiChestLockerForPreview({ cols: 4 });
      }
    },
    su_guide: {
      id: 'su_guide',
      label: '百晓·苏九黎二十四卷',
      run(rt) {
        rt.concludeHuntIfActive();
        if (typeof rt.openSuGuideForPreview === 'function') {
          rt.openSuGuideForPreview('iron_bear_king', '');
        } else {
          rt.openModalForPreview('suGuide', { bypassMvpSeal: true });
        }
      }
    },
    desperate_rescue: {
      id: 'desperate_rescue',
      label: '救场·首领绝境后悔药弹窗',
      run(rt) {
        rt.enterAct1Stage3Boss();
        rt.debugTriggerDesperate('hp_zero');
      }
    },
    defeat_settlement: {
      id: 'defeat_settlement',
      label: '战败·力竭归营激励幕',
      run(rt) {
        rt.triggerDefeatSettlementForPreview({ removedPct: 82 });
      }
    }
  };

  function getSavedAnchor() {
    try {
      return window.sessionStorage.getItem(ANCHOR_STORAGE_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function setSavedAnchor(sceneId) {
    try {
      if (!sceneId) window.sessionStorage.removeItem(ANCHOR_STORAGE_KEY);
      else window.sessionStorage.setItem(ANCHOR_STORAGE_KEY, sceneId);
    } catch (e) {}
  }

  function teleportToScene(sceneId, opts) {
    const o = opts || {};
    const rt = window.__SHANHAI_RUNTIME__;
    if (!rt) return { ok: false, error: 'runtime_not_ready' };

    if (!sceneId || sceneId === 'clear_anchor' || sceneId === 'none') {
      setSavedAnchor('');
      updateCompanionView();
      return { ok: true, cleared: true, activeAnchor: '' };
    }

    const spec = SCENE_ANCHORS[sceneId];
    if (!spec) {
      return { ok: false, error: 'unknown_scene', supported: Object.keys(SCENE_ANCHORS) };
    }

    if (o.persist !== false) {
      setSavedAnchor(spec.id);
    }

    const exec = () => {
      try {
        spec.run(rt, o);
        if (typeof rt.resizeViewport === 'function') rt.resizeViewport();
      } catch (err) {
        pushErrorRecord('teleport', err && err.message ? err.message : String(err), err && err.stack ? err.stack : '');
      }
      updateCompanionView();
    };

    const AssetLoader = window.__SHANHAI_CJS__ && window.__SHANHAI_CJS__.loadModule
      ? window.__SHANHAI_CJS__.loadModule('/core/AssetLoader.js')
      : null;
    if (AssetLoader && typeof AssetLoader.loadSingleSubpackage === 'function' && (sceneId === 'qiankun_stash' || sceneId === 'loot_locker' || sceneId === 'su_guide' || sceneId === 'defeat_settlement')) {
      AssetLoader.loadSingleSubpackage('pkg_loot', document.getElementById('game-canvas'), exec);
    } else {
      exec();
    }

    return { ok: true, sceneId: spec.id, label: spec.label, persisted: o.persist !== false };
  }

  window.__shanhaiTeleport = teleportToScene;
  window.__shanhaiCopyErrorsJson = async function copyErrorsJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      anchor: getSavedAnchor() || 'none',
      meta: safeSnapshotMeta(),
      count: errorStacks.length,
      errors: errorStacks
    };
    const json = JSON.stringify(payload, null, 2);
    const copied = await copyTextToClipboard(json);
    setCompanionHint(copied ? `已复制报错栈 JSON（${errorStacks.length} 条）` : '剪贴板写入受限，已在面板打印 JSON');
    return { ok: copied, count: errorStacks.length, json };
  };

  let lastCoordRecord = { x: 0, y: 0, preset: '390x844', hitTarget: 'none', viewMode: 'camp', modalType: '' };
  let copyOnClickMode = false;
  let capsuleRedVisible = window.localStorage.getItem(CAPSULE_PREF_KEY) !== '0';

  function applyCapsuleRedStyle() {
    const cap = document.getElementById('capsule-overlay');
    const shim = window.__SHANHAI_WX_SHIM__;
    const m = shim && shim.getPreset ? shim.getPreset().menuRect : { left: 291, top: 51, right: 378, bottom: 83, width: 87, height: 32 };
    if (cap) {
      cap.style.opacity = capsuleRedVisible ? '1' : '0';
      cap.style.border = '1.8px dashed #ff4d4f';
      cap.style.background = 'rgba(255, 77, 79, 0.18)';
      cap.style.color = '#ffd6d6';
      cap.textContent = `胶囊 (${m.left},${m.top})-(${m.right},${m.bottom})`;
    }
    const btn = document.getElementById('btn-toggle-capsule');
    if (btn) {
      btn.classList.toggle('active', capsuleRedVisible);
      btn.textContent = capsuleRedVisible
        ? `隐藏右上 (${m.left},${m.top})-(${m.right},${m.bottom}) 微信胶囊红框`
        : `显示右上 (${m.left},${m.top})-(${m.right},${m.bottom}) 微信胶囊红框`;
    }
  }

  window.__shanhaiToggleCapsule = function toggleCapsuleRedBox(forceVal) {
    capsuleRedVisible = typeof forceVal === 'boolean' ? forceVal : !capsuleRedVisible;
    try { window.localStorage.setItem(CAPSULE_PREF_KEY, capsuleRedVisible ? '1' : '0'); } catch (e) {}
    applyCapsuleRedStyle();
    return capsuleRedVisible;
  };

  function mapCanvasLogicalPoint(canvasEl, clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const shim = window.__SHANHAI_WX_SHIM__;
    const preset = shim && shim.getPreset ? shim.getPreset() : { windowWidth: 390, windowHeight: 844, key: 'notch_390x844' };
    const sx = rect.width > 0 ? preset.windowWidth / rect.width : 1;
    const sy = rect.height > 0 ? preset.windowHeight / rect.height : 1;
    const x = Math.round((clientX - rect.left) * sx);
    const y = Math.round((clientY - rect.top) * sy);
    let hitId = 'none';
    let viewMode = '';
    let modalType = '';
    try {
      const rt = window.__SHANHAI_RUNTIME__;
      if (rt && typeof rt.getStateSnapshot === 'function') {
        const snap = rt.getStateSnapshot();
        viewMode = snap.viewMode || '';
        modalType = snap.modalType || '';
        const hits = snap.hitTargets || [];
        for (let i = hits.length - 1; i >= 0; i -= 1) {
          const t = hits[i];
          if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
            hitId = t.id;
            break;
          }
        }
      }
    } catch (e) {}
    return {
      x,
      y,
      preset: `${preset.windowWidth}x${preset.windowHeight}`,
      viewMode,
      modalType: modalType || 'none',
      hitTarget: hitId
    };
  }

  let companionHintText = '支持 Alt+点击画布或开启拾取模式一键复制逻辑坐标';
  function setCompanionHint(msg) {
    companionHintText = String(msg || '');
    updateCompanionView();
  }

  const isHeadlessAutomation = Boolean(navigator.webdriver || /HeadlessChrome/i.test(navigator.userAgent || ''));
  let hotReloadState = {
    enabled: !isHeadlessAutomation && window.localStorage.getItem(HOT_RELOAD_PREF_KEY) !== '0',
    mode: '连接中',
    baseline: ''
  };

  function updateCompanionView() {
    const box = document.getElementById('companion-debug-view');
    if (!box) return;
    const savedAnchor = getSavedAnchor();
    const anchorLabel = savedAnchor && SCENE_ANCHORS[savedAnchor] ? `${savedAnchor} (${SCENE_ANCHORS[savedAnchor].label})` : '未锁定（正常启动）';
    const lines = [
      `热刷新通道: ${hotReloadState.enabled ? `已开启 [${hotReloadState.mode}]` : '已暂停'}`,
      `记忆场景锚点: ${anchorLabel}`,
      `最近画布坐标: (${lastCoordRecord.x}, ${lastCoordRecord.y}) [${lastCoordRecord.preset}] · 命中: ${lastCoordRecord.hitTarget}`,
      `异常捕获栈: ${errorStacks.length} 条  |  点击复制模式: ${copyOnClickMode ? '开启' : 'Alt+点击即拷'}`,
      `状态提示: ${companionHintText}`
    ];
    box.textContent = lines.join('\n');

    document.querySelectorAll('[data-teleport-scene]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-teleport-scene') === savedAnchor);
    });
    const copyModeBtn = document.getElementById('btn-companion-copy-coord-mode');
    if (copyModeBtn) {
      copyModeBtn.classList.toggle('active', copyOnClickMode);
      copyModeBtn.textContent = copyOnClickMode ? '画布点按复制坐标：开' : '画布点按复制坐标：关(Alt+点)';
    }
    const sseBtn = document.getElementById('btn-companion-toggle-sse');
    if (sseBtn) {
      sseBtn.classList.toggle('active', hotReloadState.enabled);
      sseBtn.textContent = hotReloadState.enabled ? '源码热刷新：开启中' : '源码热刷新：已暂停';
    }
  }

  function triggerHotReload(reason) {
    if (!hotReloadState.enabled) return;
    setCompanionHint(`检测到源码变更 (${reason || 'save'})，正在热重载并恢复锚点……`);
    setTimeout(() => {
      window.location.reload();
    }, 80);
  }

  let sseSource = null;
  let fallbackTimer = null;

  function startFallbackWatchPolling() {
    if (fallbackTimer) return;
    hotReloadState.mode = 'HTTP轻量轮询';
    updateCompanionView();
    const watchUrls = ['/game.js', '/core/HuntController.js', '/core/SaveContract.js', '/pkg_loot/CampModalRenderers.js', '/pkg_loot/ShanhaiGuideSystem.js'];
    async function sampleHeaders() {
      if (!hotReloadState.enabled) return;
      try {
        const verResp = await fetch('/api/dev/watch_version', { cache: 'no-store' });
        if (verResp.ok) {
          const data = await verResp.json();
          if (data && data.fingerprint) {
            if (!hotReloadState.baseline) hotReloadState.baseline = data.fingerprint;
            else if (hotReloadState.baseline !== data.fingerprint) {
              triggerHotReload(data.lastFile || 'watch_version');
            }
            return;
          }
        }
      } catch (e) {}
      try {
        const parts = [];
        for (let i = 0; i < watchUrls.length; i += 1) {
          const r = await fetch(watchUrls[i], { method: 'HEAD', cache: 'no-store' });
          parts.push(`${watchUrls[i]}:${r.headers.get('content-length') || ''}:${r.headers.get('last-modified') || ''}`);
        }
        const sig = parts.join('|');
        if (!hotReloadState.baseline) hotReloadState.baseline = sig;
        else if (hotReloadState.baseline !== sig) triggerHotReload('HEAD');
      } catch (e) {}
    }
    sampleHeaders();
    fallbackTimer = setInterval(sampleHeaders, 1400);
  }

  function connectHotReloadStream() {
    if (sseSource) {
      try { sseSource.close(); } catch (e) {}
      sseSource = null;
    }
    if (!hotReloadState.enabled || typeof window.EventSource !== 'function') {
      updateCompanionView();
      return;
    }
    try {
      const es = new EventSource('/api/dev/sse_watch');
      sseSource = es;
      es.addEventListener('hello', (ev) => {
        hotReloadState.mode = 'SSE实时流';
        try {
          const d = JSON.parse(ev.data || '{}');
          if (d.fingerprint) hotReloadState.baseline = d.fingerprint;
        } catch (e) {}
        updateCompanionView();
      });
      es.addEventListener('reload', (ev) => {
        let changed = '源码保存';
        try {
          const d = JSON.parse(ev.data || '{}');
          changed = d.changedFile || changed;
        } catch (e) {}
        triggerHotReload(changed);
      });
      es.onerror = () => {
        try { es.close(); } catch (e) {}
        sseSource = null;
        startFallbackWatchPolling();
      };
    } catch (e) {
      startFallbackWatchPolling();
    }
  }

  function bindUiControls() {
    const canvasEl = document.getElementById('game-canvas');
    if (canvasEl) {
      canvasEl.addEventListener('mousemove', (ev) => {
        lastCoordRecord = mapCanvasLogicalPoint(canvasEl, ev.clientX, ev.clientY);
      });
      canvasEl.addEventListener('click', async (ev) => {
        lastCoordRecord = mapCanvasLogicalPoint(canvasEl, ev.clientX, ev.clientY);
        if (copyOnClickMode || ev.altKey || ev.shiftKey) {
          const json = JSON.stringify(lastCoordRecord);
          const ok = await copyTextToClipboard(json);
          setCompanionHint(ok ? `已复制逻辑坐标: ${json}` : `逻辑坐标: ${json}`);
        } else {
          updateCompanionView();
        }
      });
    }

    const origCapBtn = document.getElementById('btn-toggle-capsule');
    if (origCapBtn) {
      origCapBtn.addEventListener('click', (ev) => {
        ev.stopImmediatePropagation();
        window.__shanhaiToggleCapsule();
      }, true);
    }

    document.querySelectorAll('[data-teleport-scene]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = btn.getAttribute('data-teleport-scene');
        teleportToScene(sc, { persist: sc !== 'clear_anchor' });
      });
    });

    const copyModeBtn = document.getElementById('btn-companion-copy-coord-mode');
    if (copyModeBtn) {
      copyModeBtn.addEventListener('click', () => {
        copyOnClickMode = !copyOnClickMode;
        setCompanionHint(copyOnClickMode ? '已开启：点击画布即复制逻辑坐标 JSON' : '已切回正常游玩（仍可 Alt+点击复制坐标）');
      });
    }

    const copyLastBtn = document.getElementById('btn-companion-copy-last-coord');
    if (copyLastBtn) {
      copyLastBtn.addEventListener('click', async () => {
        const json = JSON.stringify(lastCoordRecord);
        const ok = await copyTextToClipboard(json);
        setCompanionHint(ok ? `已复制坐标 JSON: ${json}` : json);
      });
    }

    const copyErrBtn = document.getElementById('btn-companion-copy-errors');
    if (copyErrBtn) {
      copyErrBtn.addEventListener('click', () => {
        window.__shanhaiCopyErrorsJson();
      });
    }

    const sseBtn = document.getElementById('btn-companion-toggle-sse');
    if (sseBtn) {
      sseBtn.addEventListener('click', () => {
        hotReloadState.enabled = !hotReloadState.enabled;
        try { window.localStorage.setItem(HOT_RELOAD_PREF_KEY, hotReloadState.enabled ? '1' : '0'); } catch (e) {}
        if (hotReloadState.enabled) connectHotReloadStream();
        updateCompanionView();
      });
    }

    ['btn-preset-375', 'btn-preset-390'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', () => setTimeout(applyCapsuleRedStyle, 20));
    });
  }

  bindUiControls();
  applyCapsuleRedStyle();
  if (document.readyState === 'complete') {
    setTimeout(connectHotReloadStream, 220);
  } else {
    window.addEventListener('load', () => setTimeout(connectHotReloadStream, 220), { once: true });
  }

  // 若当前会话存在记忆锚点（或 URL ?teleport=xxx），重载后自动直达在调界面
  const urlParams = new URLSearchParams(window.location.search || '');
  const initialScene = urlParams.get('teleport') || getSavedAnchor();
  if (initialScene && SCENE_ANCHORS[initialScene]) {
    setTimeout(() => {
      teleportToScene(initialScene, { persist: true });
    }, 120);
  } else {
    updateCompanionView();
  }
})();
