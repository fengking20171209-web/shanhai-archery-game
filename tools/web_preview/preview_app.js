(function bootstrapPreviewWorkbench() {
  const consoleErrors = [];
  const origConsoleError = console.error.bind(console);
  console.error = function trackedError(...args) {
    consoleErrors.push(args.map((a) => String(a)).join(' '));
    origConsoleError(...args);
  };
  window.addEventListener('error', (ev) => {
    consoleErrors.push(ev.message || 'window error');
  });
  window.addEventListener('unhandledrejection', (ev) => {
    consoleErrors.push(String(ev.reason || 'unhandled rejection'));
  });

  // 1. 直接运行根目录真实微信小游戏入口 game.js（零假代码、零旁路逻辑）
  const runtime = window.__SHANHAI_CJS__.loadModule('/game.js');
  const AdManager = window.__SHANHAI_CJS__.loadModule('/core/AdManager.js');
  if (AdManager && typeof AdManager.setPreviewMode === 'function') {
    AdManager.setPreviewMode(true);
  }
  window.__SHANHAI_RUNTIME__ = runtime;
  window.__SHANHAI_ERRORS__ = consoleErrors;

  window.__SHANHAI_DEV_STATE__ = function buildShanHaiDevState() {
    const snap = runtime.getStateSnapshot();
    const prog = snap.progression || {};
    const c = snap.combat;
    const settle = snap.settlement;
    const stash = snap.qiankunStash || { capacity: 120, used: 0, equipment: [], materials: [], treasures: [] };
    const SaveContract = window.__SHANHAI_CJS__.loadModule('/core/SaveContract.js');
    const effStats = SaveContract && typeof SaveContract.computeEffectiveStats === 'function'
      ? SaveContract.computeEffectiveStats(runtime.getSave())
      : {};
    const diffNames = { normal: '凡尘境', nightmare: '凶兽境' };

    let matchInfo = null;
    if (c) {
      const fired = Number(c.arrowsFired) || 0;
      const elapsedSec = Math.max(0, 60 - (Number(c.timeLeft) || 0));
      matchInfo = {
        id: c.isTowerMode ? `tower_f${c.towerFloor || 1}_${c.towerRunSeed || 0}` : `hunt_${c.actId}_s${c.stageLevel || 1}`,
        stage: c.isTowerMode ? `通天塔第${c.towerFloor || 1}层` : `${c.actId} 第${c.stageLevel || 1}关`,
        score: c.score || 0,
        hits: null,
        shots: fired,
        accuracy: null,
        duration_ms: Math.round(elapsedSec * 1000),
        result: c.paused ? 'paused' : 'in_progress'
      };
    } else if (settle) {
      matchInfo = {
        id: `settle_${settle.actId || 'hunt'}_${Date.now()}`,
        stage: settle.actName || settle.actId || '营地结算',
        score: settle.score || 0,
        hits: settle.kills || 0,
        shots: settle.arrowsFired || 0,
        accuracy: settle.arrowsFired > 0 ? `${Math.round(((settle.kills || 0) / settle.arrowsFired) * 100)}%` : '—',
        duration_ms: Math.round((Number(settle.durationSec) || 60) * 1000),
        result: settle.bossDefeated ? 'boss_cleared' : 'completed'
      };
    } else {
      matchInfo = {
        id: 'camp_idle',
        stage: '青松村营地',
        score: 0,
        hits: 0,
        shots: 0,
        accuracy: '—',
        duration_ms: 0,
        result: 'camp'
      };
    }

    const invItems = [];
    (snap.bagEquipment || []).forEach((it) => {
      invItems.push({
        kind: 'equipment',
        id: it.instanceId,
        name: it.name,
        rarity: it.rarity,
        locked: Boolean(it.locked),
        count: 1
      });
    });
    const mats = snap.materials || {};
    Object.keys(mats).forEach((mk) => {
      const qty = Math.floor(Number(mats[mk]) || 0);
      if (qty <= 0) return;
      const meta = SaveContract && SaveContract.getMaterialMeta ? SaveContract.getMaterialMeta(mk) : { name: mk, rarity: 'common' };
      invItems.push({
        kind: 'material',
        id: mk,
        name: meta.name || mk,
        rarity: meta.rarity || 'common',
        count: qty
      });
    });

    const chestItems = [];
    (stash.equipment || []).forEach((it) => {
      chestItems.push({ tab: '神兵甲胄', id: it.instanceId, name: it.name, rarity: it.rarity, locked: Boolean(it.locked), count: 1 });
    });
    (stash.materials || []).forEach((it) => {
      chestItems.push({ tab: '灵材山珍', id: it.itemId, name: it.name, rarity: it.rarity, count: it.qty || 1 });
    });
    (stash.treasures || []).forEach((it) => {
      chestItems.push({ tab: '传世秘宝', id: it.instanceId || it.charmId, name: it.name, rarity: it.rarity || 'unique', locked: Boolean(it.locked), count: 1 });
    });

    const combatTele = (c && c.telemetry)
      ? c.telemetry
      : ((settle && settle.combatTelemetry) ? settle.combatTelemetry : {});
    const martialSummary = snap.martialSummary || { learnedList: [], activeSlots: ['', ''], ultSlot: '' };
    const campfirePatrol = snap.campfirePatrol || {};

    return {
      match: matchInfo,
      character: {
        name: '山海猎手',
        level: prog.level || 1,
        realm: diffNames[snap.difficulty] || snap.difficulty,
        attributes: prog.attrs || {},
        unspentPoints: prog.unspentPoints || 0,
        physReductionPct: effStats.physReductionPct || 0,
        elemResistPct: effStats.elemResistPct || 0,
        hp: c ? c.playerHp : (effStats.maxHp || 120),
        maxHp: c ? c.playerMaxHp : (effStats.maxHp || 120),
        stamina: c ? Math.round(c.qi || 0) : (effStats.qiCap || 100),
        gold: snap.gold || 0,
        essence: snap.essence || 0,
        arrows: snap.arrows || 0
      },
      inventory: {
        equipmentCount: (snap.bagEquipment || []).length,
        charmsStashCount: snap.charmsStashCount || 0,
        autoSmeltCommon: Boolean(snap.autoSmeltCommon),
        items: invItems
      },
      chest: {
        used: stash.used || 0,
        capacity: stash.capacity || 120,
        equipmentCount: stash.equipmentCount || 0,
        materialsCount: stash.materialsCount || 0,
        treasuresCount: stash.treasuresCount || 0,
        items: chestItems
      },
      martialSkills: {
        learned: martialSummary.learnedList || [],
        activeSlots: martialSummary.activeSlots || ['', ''],
        ultSlot: martialSummary.ultSlot || '',
        allMartialGearBonus: effStats.allMartialLevel || 0
      },
      campfirePatrol: {
        minutes: campfirePatrol.minutes || 0,
        maxMinutes: campfirePatrol.maxMinutes || 720,
        goldPerMin: campfirePatrol.goldPerMin || 0,
        essencePerMin: campfirePatrol.essencePerMin || 0,
        goldPending: campfirePatrol.goldPending || 0,
        essencePending: campfirePatrol.essencePending || 0,
        clockFrozen: Boolean(campfirePatrol.clockFrozen)
      },
      metrics: {
        viewMode: snap.viewMode,
        modalType: snap.modalType || 'none',
        difficulty: snap.difficulty,
        windowWidth: snap.metrics ? snap.metrics.windowWidth : 0,
        windowHeight: snap.metrics ? snap.metrics.windowHeight : 0,
        campMaxScroll: snap.campLayout ? snap.campLayout.campMaxScroll : 0,
        fitsSingleScreen: snap.campLayout ? snap.campLayout.fitsSingleScreen : true,
        unlockedActs: snap.campLayout ? snap.campLayout.unlockedActIds : [],
        unlockedBuildings: snap.campLayout ? snap.campLayout.unlockedBuildingIds : [],
        towerVisible: snap.campLayout ? snap.campLayout.towerVisible : false,
        bgmTrack: snap.audio ? snap.audio.currentBgmKey : '',
        muted: snap.audio ? snap.audio.muted : false,
        projectilesIntercepted: combatTele.projectilesIntercepted || 0,
        breaksCount: combatTele.breaksCount || 0,
        damageSources: combatTele.damageSources || {},
        perfectReloads: combatTele.perfectReloads || 0,
        autoPatrolUnlocked: Boolean(c && c.autoPatrolUnlocked),
        autoPatrolEnabled: Boolean(c && c.autoPatrolEnabled),
        autoSmeltCommon: Boolean(snap.autoSmeltCommon),
        campfireGoldPending: campfirePatrol.goldPending || 0,
        campfireEssencePending: campfirePatrol.essencePending || 0,
        learnedMartialCount: (martialSummary.learnedList || []).length
      }
    };
  };

  const shim = window.__SHANHAI_WX_SHIM__;
  let activeStorageKey = 'guofeng_matrix_save_v1';
  let capsuleVisible = true;

  const $ = (id) => document.getElementById(id);

  function updatePresetButtons() {
    const cur = shim.getPreset().key;
    $('btn-preset-375').classList.toggle('active', cur === 'compact_375x667');
    $('btn-preset-390').classList.toggle('active', cur === 'notch_390x844');
    $('stage-spec-badge').textContent = `${shim.getPreset().label} · 胶囊 87×32`;
  }

  function updateCapsuleVisibility() {
    const cap = $('capsule-overlay');
    const notch = $('notch-guide');
    const home = $('home-guide');
    if (cap) cap.style.opacity = capsuleVisible ? '1' : '0';
    if (notch) notch.style.opacity = capsuleVisible ? '1' : '0';
    if (home) home.style.opacity = capsuleVisible ? '1' : '0';
    $('btn-toggle-capsule').classList.toggle('active', capsuleVisible);
  }

  function refreshStorageViewer() {
    const box = $('storage-json-view');
    const raw = window.localStorage.getItem(activeStorageKey);
    let formatted = '（暂无写入记录）';
    if (raw) {
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch (err) {
        formatted = raw;
      }
    }
    if (box) box.textContent = formatted;
    $('tab-matrix-save').classList.toggle('active', activeStorageKey === 'guofeng_matrix_save_v1');
    $('tab-local-save').classList.toggle('active', activeStorageKey === 'shanhai_archery_save_v1');
    if ($('tab-shadow-save')) {
      $('tab-shadow-save').classList.toggle('active', activeStorageKey === 'shanhai_save_shadow_v1');
    }
  }

  function refreshAudioStatus() {
    const box = $('audio-status-view');
    if (!box) return;
    const shimAudio = shim.getAudioDebugState ? shim.getAudioDebugState() : {};
    const rtAudio = runtime.getAudioDebugStatus ? runtime.getAudioDebugStatus() : {};
    const bgmFile = shimAudio.activeBgmFile || (rtAudio.currentBgmSrc ? rtAudio.currentBgmSrc.split('/').pop() : '（无）');
    const unlockText = shimAudio.unlocked
      ? '已解锁'
      : (shimAudio.autoplayBlocked ? '待手势解锁（点击画布立即续播）' : '待首次交互解锁');
    const playText = rtAudio.muted
      ? '已静音（静）'
      : (shimAudio.activeBgmPlaying ? '播放中（乐）' : (shimAudio.autoplayBlocked ? '待解锁续播' : '已停止'));
    const lastSfxPerId = typeof rtAudio.lastSfxTriggerCount === 'number' ? rtAudio.lastSfxTriggerCount : 0;
    const lastSfx = rtAudio.lastSfxId
      ? `${rtAudio.lastSfxId}（${shimAudio.lastSfxFile || 'wav'} · 本音 ${lastSfxPerId} 次 / 累计 ${rtAudio.sfxTriggerCount || 0} 次）`
      : '（尚未触发）';
    const bgmVol = typeof rtAudio.bgmVolume === 'number' ? rtAudio.bgmVolume.toFixed(2) : '0.28';
    const sfxVol = typeof rtAudio.sfxVolume === 'number' ? rtAudio.sfxVolume.toFixed(2) : '0.85';
    const activeCnt = typeof rtAudio.activeInstanceCount === 'number' ? rtAudio.activeInstanceCount : 0;
    const playingCnt = typeof rtAudio.playingInstanceCount === 'number' ? rtAudio.playingInstanceCount : 0;
    const peakCnt = typeof rtAudio.peakActiveInstances === 'number' ? rtAudio.peakActiveInstances : activeCnt;
    const maxCnt = rtAudio.maxAudioInstances || 10;
    const cb = rtAudio.channelBreakdown || {};
    const breakdownText = typeof cb.sfxPlaying === 'number'
      ? ` [乐${cb.bgmPlaying || 0}+效${cb.sfxPlaying || 0}/${cb.sfxCapacity || 6}+场${cb.stingerPlaying || 0} | 池:乐${cb.bgmAllocated || 0}+效${cb.sfxAllocated || 0}+场${cb.stingerAllocated || 0}]`
      : '';
    const duckInfo = rtAudio.ducking && rtAudio.ducking.active
      ? `闪避中（系数 ${rtAudio.ducking.factor} / 阶段 ${rtAudio.ducking.phase}）`
      : `待命（累计触发 ${rtAudio.ducking ? rtAudio.ducking.triggerCount : 0} 次）`;
    const lines = [
      `音频解锁状态: ${unlockText}`,
      `当前 BGM 文件: ${bgmFile}  [${playText}]`,
      `音量配比: BGM ${bgmVol} (基准 ${(rtAudio.bgmTargetBaseVolume || 0.28).toFixed(2)})  |  SFX ${sfxVol}`,
      `活跃音频路数: 播放中 ${playingCnt} / ${maxCnt}${breakdownText}（复用池 ${activeCnt}/${maxCnt} · 峰值 ${peakCnt}/${maxCnt}）`,
      `L1 瞬态闪避: ${duckInfo}`,
      `最近触发 SFX: ${lastSfx}`
    ];
    if (shimAudio.lastError && !shimAudio.unlocked) {
      lines.push(`策略提示: ${shimAudio.lastError}`);
    }
    box.textContent = lines.join('\n');
  }

  function refreshTelemetry() {
    const snap = runtime.getStateSnapshot();
    const imgStats = shim.getImageStats();
    const sp = snap.subpackages || {};
    const artSp = sp.pkg_art_hd ? `${sp.pkg_art_hd.status}(${sp.pkg_art_hd.progress}%)` : 'idle';
    const audSp = sp.pkg_audio ? `${sp.pkg_audio.status}(${sp.pkg_audio.progress}%)` : 'idle';
    const tavSp = sp.pkg_tavern ? `${sp.pkg_tavern.status}(${sp.pkg_tavern.progress}%)` : 'idle';
    const tw = snap.tower || {};
    const tav = snap.tavern || {};
    const lines = [
      `运行视图: ${snap.viewMode}${snap.modalType ? ' / ' + snap.modalType : ''}`,
      `当前境界: ${snap.difficulty}  |  猎金: ${snap.gold}  |  羽箭: ${snap.arrows}  |  酒肆竹牌: ${tav.tickets ?? 3}`,
      `分包状态: pkg_art_hd=${artSp}  |  pkg_audio=${audSp}  |  pkg_tavern=${tavSp}`,
      `通天塔遥测: 今日剩余 ${tw.remaining ?? 3}/${tw.dailyLimit ?? 3}  |  runSeed=${tw.runSeed || 0}  |  towerBossPity=${tw.towerBossPity || 0}${tw.clockFrozen ? ' [时序冻结]' : ''}`,
      `已加载贴图: ${imgStats.loadedCount}/${imgStats.requestedCount} 张（失败 ${imgStats.failedCount}）`,
      `安全顶距: ${snap.metrics.safeTop}px  胶囊左沿: ${snap.metrics.menuRect.left}px`,
      `控制台异常: ${consoleErrors.length} 条`
    ];
    if (snap.combat) {
      const deg = (snap.combat.bowDrawRotation * 180 / Math.PI).toFixed(1);
      const arrowDisplay = snap.combat.infiniteBaseArrows ? '无限' : String(snap.combat.arrowsLeft);
      lines.push(`第 ${snap.combat.stageLevel || 1} 关/层  得分: ${snap.combat.score}  余箭: ${arrowDisplay}  破甲箭: ${snap.combat.armorPierceArrows || 0}  气血: ${snap.combat.playerHp}/${snap.combat.playerMaxHp}`);
      lines.push(`持弓旋转角: ${deg}°（瞄准: ${snap.combat.aim && snap.combat.aim.isAiming ? '是' : '否'} / 锁怪: ${snap.combat.aim && snap.combat.aim.isLocked ? '是' : '否'} / 环境微粒: ${snap.combat.ambientParticleCount || 0}）`);
      if (snap.combat.boss) {
        lines.push(`当前首领: ${snap.combat.boss.name}（${Math.ceil(snap.combat.boss.hp)}/${snap.combat.boss.maxHp}${snap.combat.boss.shieldHp > 0 ? ' · 护盾' + Math.ceil(snap.combat.boss.shieldHp) : ''}${snap.combat.boss.backlashStaggerTimer > 0 ? ' · 反噬僵直' + snap.combat.boss.backlashStaggerTimer.toFixed(1) + 's' : ''}）`);
      }
      if (snap.combat.cloneBoss) {
        lines.push(`太虚幻身: ${snap.combat.cloneBoss.name}（${Math.ceil(snap.combat.cloneBoss.hp)}/${snap.combat.cloneBoss.maxHp} · 易伤 ${snap.combat.cloneBoss.damageTakenMult}x）`);
      }
      if (snap.combat.heroBuffTimer > 0) {
        lines.push(`侠气贯弓: ${snap.combat.heroBuffTimer.toFixed(1)}秒（全伤+30% / 蓄力+25%）`);
      }
    }
    $('telemetry-view').textContent = lines.join('\n');
    refreshAudioStatus();
  }

  $('btn-preset-375').addEventListener('click', () => {
    shim.setDevicePreset('compact_375x667');
    updatePresetButtons();
    refreshTelemetry();
  });

  $('btn-preset-390').addEventListener('click', () => {
    shim.setDevicePreset('notch_390x844');
    updatePresetButtons();
    refreshTelemetry();
  });

  $('btn-toggle-capsule').addEventListener('click', () => {
    capsuleVisible = !capsuleVisible;
    updateCapsuleVisibility();
  });

  $('btn-tower-floor10').addEventListener('click', () => {
    runtime.enterTowerFloor10Gauntlet();
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-tower-baal-clone').addEventListener('click', () => {
    runtime.triggerTowerBaalClone();
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-tower-reset-quota').addEventListener('click', () => {
    runtime.resetTowerDailyQuota();
    refreshTelemetry();
    refreshStorageViewer();
  });

  const legendaryCycleIds = [
    'leg_houyi_sun_bow',
    'leg_kunlun_frost_xbow',
    'leg_baibu_quiver',
    'leg_qingqiu_nine_tail_pendant',
    'bow_xingtian_earthbreaker'
  ];
  let legendaryCycleIdx = 0;
  $('btn-sim-legendary-beam').addEventListener('click', () => {
    const legId = legendaryCycleIds[legendaryCycleIdx % legendaryCycleIds.length];
    legendaryCycleIdx += 1;
    runtime.simulateLegendaryDrop(legId);
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-jump-act1-stage3-boss').addEventListener('click', () => {
    runtime.enterAct1Stage3Boss();
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-jump-taotie-1').addEventListener('click', () => {
    runtime.enterTaotieStage40(1);
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-jump-taotie-2').addEventListener('click', () => {
    runtime.enterTaotieStage40(2);
    refreshTelemetry();
  });

  $('btn-jump-taotie-3').addEventListener('click', () => {
    runtime.enterTaotieStage40(3);
    refreshTelemetry();
  });

  $('btn-trigger-assist').addEventListener('click', () => {
    runtime.triggerAssistBanner();
    refreshTelemetry();
  });

  $('btn-conclude-hunt').addEventListener('click', () => {
    runtime.concludeHuntIfActive();
    refreshTelemetry();
    refreshStorageViewer();
  });

  $('btn-grant-resources').addEventListener('click', () => {
    runtime.grantPreviewResources();
    refreshTelemetry();
    refreshStorageViewer();
  });

  if ($('btn-open-tavern')) {
    $('btn-open-tavern').addEventListener('click', () => {
      runtime.openTavernForPreview();
      refreshTelemetry();
      refreshStorageViewer();
    });
  }

  if ($('btn-tavern-stage5')) {
    $('btn-tavern-stage5').addEventListener('click', () => {
      runtime.openTavernStage5ForPreview();
      refreshTelemetry();
      refreshStorageViewer();
    });
  }

  if ($('btn-grant-tavern-pack')) {
    $('btn-grant-tavern-pack').addEventListener('click', () => {
      runtime.grantTavernTestPack();
      refreshTelemetry();
      refreshStorageViewer();
    });
  }

  if ($('btn-sim-defeat-settlement')) {
    $('btn-sim-defeat-settlement').addEventListener('click', () => {
      runtime.triggerDefeatSettlementForPreview({ removedPct: 78 });
      refreshTelemetry();
      refreshStorageViewer();
    });
  }

  const combatSitModes = ['focus', 'grit', 'warcry', 'shen_telegraph'];
  let combatSitIdx = 0;
  if ($('btn-sim-combat-situations')) {
    $('btn-sim-combat-situations').addEventListener('click', () => {
      const mode = combatSitModes[combatSitIdx % combatSitModes.length];
      combatSitIdx += 1;
      runtime.triggerCombatSituationsForPreview(mode);
      refreshTelemetry();
    });
  }

  if ($('btn-trigger-combat-cutin')) {
    $('btn-trigger-combat-cutin').addEventListener('click', () => {
      runtime.triggerCombatEyeCutinForPreview('debug_btn', '凝神破敌');
      refreshTelemetry();
    });
  }

  function resetNewbieArchive() {
    window.localStorage.removeItem('shanhai_archery_save_v1');
    window.localStorage.removeItem('shanhai_save_shadow_v1');
    window.localStorage.removeItem('guofeng_matrix_save_v1');
    runtime.resetSave();
    refreshTelemetry();
    refreshStorageViewer();
  }

  $('btn-reset-newbie-save').addEventListener('click', resetNewbieArchive);
  $('btn-reset-save').addEventListener('click', resetNewbieArchive);

  const sfxCycleList = ['roar_bear', 'claw_tear', 'ice_shatter', 'arrow_shot', 'bow_draw', 'hit_meat', 'hit_crit', 'boss_roar', 'sky_beam', 'quiver_pickup'];
  let sfxCycleIdx = 0;
  $('btn-test-sfx').addEventListener('click', () => {
    const sfxId = sfxCycleList[sfxCycleIdx % sfxCycleList.length];
    sfxCycleIdx += 1;
    runtime.testSfx(sfxId);
    refreshTelemetry();
  });

  const bgmCycleList = ['camp', 'tavern', 'act1', 'act2', 'act3', 'boss', 'tower_climb', 'tower_gauntlet', 'tower_baal'];
  $('btn-cycle-bgm').addEventListener('click', () => {
    const cur = (runtime.getAudioDebugStatus && runtime.getAudioDebugStatus().currentBgmKey) || 'camp';
    const curIdx = bgmCycleList.indexOf(cur);
    const nextTrack = bgmCycleList[(curIdx + 1) % bgmCycleList.length];
    runtime.switchBgmTrack(nextTrack);
    refreshTelemetry();
  });

  $('tab-matrix-save').addEventListener('click', () => {
    activeStorageKey = 'guofeng_matrix_save_v1';
    refreshStorageViewer();
  });

  $('tab-local-save').addEventListener('click', () => {
    activeStorageKey = 'shanhai_archery_save_v1';
    refreshStorageViewer();
  });

  if ($('tab-shadow-save')) {
    $('tab-shadow-save').addEventListener('click', () => {
      activeStorageKey = 'shanhai_save_shadow_v1';
      refreshStorageViewer();
    });
  }

  $('btn-refresh-storage').addEventListener('click', () => {
    refreshStorageViewer();
    refreshTelemetry();
  });

  shim.onStorageChange(() => {
    refreshStorageViewer();
  });

  updatePresetButtons();
  updateCapsuleVisibility();
  refreshStorageViewer();
  refreshTelemetry();
  setInterval(refreshTelemetry, 350);
})();
