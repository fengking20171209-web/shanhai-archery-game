const PlatformAdapter = require('./PlatformAdapter');
const ReleaseConfig = require('./ReleaseConfig');
const SaveContract = require('./SaveContract');
const LootEngine = require('./LootEngine');
const Ballistics = require('./Ballistics');
const BossAI = require('./BossAI');
const HuntingRenderer = require('./HuntingRenderer');
const ObjectPool = require('./ObjectPool');
const AudioManager = require('./AudioManager');
const AdGuard = require('./AdGuard');
const AdManager = require('./AdManager');
const AssetManifest = require('./AssetManifest');
const AssetLoader = require('./AssetLoader');
const StoryEngine = require('./StoryEngine');
const CampMinigames = require('./CampMinigames');
const TowerController = require('./TowerController');
const CharacterProgression = require('./CharacterProgression');
const QuestEngine = require('./QuestEngine');
const CampProfessions = require('./CampProfessions');
const OnlineSeedSync = require('./OnlineSeedSync');
const MartialArts = require('./MartialArts');
const { GodBowTrialPrologue, PROLOGUE_DURATION_SEC } = require('./GodBowTrialPrologue');
const { MeleeAttackVfxSystem } = require('./MeleeAttackVfxSystem');
const { PetrifyShatterSystem } = require('./PetrifyShatterSystem');
const AutoEquipSystem = require('./AutoEquipSystem');
const DiabloVfx = require('./DiabloWeChatVfxKernel');

const HUNT_BASE_QUIVER_FLOOR = 44; // 30基础+14猎场配箭+4箭囊=48支（严格落在46~50支区间）
const CALIBRATED_STAGE_BATCH_COUNT = 16;

const STAGE_WAVE_PRESSURE_30 = Object.freeze([
  0.64, 0.68, 0.89, 0.65, 0.90, 0.66, 0.91, 0.67, 0.93, 0.66,
  0.91, 0.68, 0.92, 0.69, 0.95, 0.67, 0.69, 0.90, 0.68, 0.91,
  0.69, 0.92, 0.70, 0.93, 0.70, 0.94, 0.71, 0.95, 0.71, 0.96
]);

function resolveStageWavePressure(stageLevel, difficulty) {
  const stg = Math.max(1, Math.min(30, Math.floor(Number(stageLevel) || 1)));
  const pWave = STAGE_WAVE_PRESSURE_30[stg - 1] || 0.68;
  const role = pWave >= 0.88 ? 'checkpoint' : 'breather';
  const hpScale = stg === 1 ? 1.0 : (role === 'checkpoint' ? 1.06 : 0.92);
  const spawnCadenceScale = stg === 1 ? 1.0 : (role === 'checkpoint' ? 0.95 : 1.06);
  return {
    stage: stg,
    difficulty: difficulty || (stg <= 15 ? 'normal' : 'nightmare'),
    pWave,
    role,
    hpScale,
    spawnCadenceScale,
    breatherHint: role === 'breather' ? '建议赴铁匠铺换装或村口酒肆听风辨骨' : '镇关试炼卡点'
  };
}

const RESCUE_PRESCRIPTIONS = Object.freeze({
  survive_bell: {
    id: 'survive_bell',
    shortTitle: '金钟护体',
    symptom: '生存扑死',
    desc: '回满100%气血 + 3秒金钟罩无敌并震晕全场凶兽首领'
  },
  boss_finisher: {
    id: 'boss_finisher',
    shortTitle: '五连诛邪',
    symptom: '残血惜败',
    desc: '回复五成气血 + 十二秒五连金箭齐射与破敌增伤四成五'
  },
  quiver_pierce: {
    id: 'quiver_pierce',
    shortTitle: '满壶神箭',
    symptom: '空箭刮痧',
    desc: '瞬补满壶四十八支精铁箭 + 二十支破甲神箭贯甲破防'
  }
});

function resolveStageCombatBalance(actId, stageLevel, difficulty, isTowerMode, towerFloor) {
  if (isTowerMode) {
    const fl = Math.max(1, Math.min(10, Math.floor(Number(towerFloor) || 1)));
    return {
      maxConcurrentAttacks: fl >= 5 ? 5 : 4,
      projectileFlightSec: fl >= 5 ? 1.2 : 1.35,
      heavyTelegraphSec: 1.65,
      heavyBreakHits: 3,
      minDmgRatio: 0.16,
      maxDmgRatio: 0.28,
      isNewbieProtected: false
    };
  }
  if (difficulty === 'nightmare' || difficulty === 'hell') {
    return {
      maxConcurrentAttacks: actId === 'shennong_gorge' ? 5 : 4,
      projectileFlightSec: actId === 'shennong_gorge' ? 1.2 : 1.35,
      heavyTelegraphSec: 1.7,
      heavyBreakHits: 3,
      minDmgRatio: 0.16,
      maxDmgRatio: 0.28,
      isNewbieProtected: false
    };
  }
  if (actId === 'forest_mist' && Number(stageLevel) <= 2) {
    return {
      maxConcurrentAttacks: 1,
      projectileFlightSec: 2.2,
      heavyTelegraphSec: 2.4,
      heavyBreakHits: 2,
      minDmgRatio: 0.06,
      maxDmgRatio: 0.15,
      isNewbieProtected: true
    };
  }
  if (actId === 'forest_mist') {
    return {
      maxConcurrentAttacks: 2,
      projectileFlightSec: 1.8,
      heavyTelegraphSec: 2.1,
      heavyBreakHits: 2,
      minDmgRatio: 0.10,
      maxDmgRatio: 0.18,
      isNewbieProtected: false
    };
  }
  if (actId === 'snow_peak') {
    return {
      maxConcurrentAttacks: 3,
      projectileFlightSec: 1.5,
      heavyTelegraphSec: 1.9,
      heavyBreakHits: 2,
      minDmgRatio: 0.12,
      maxDmgRatio: 0.22,
      isNewbieProtected: false
    };
  }
  return {
    maxConcurrentAttacks: 4,
    projectileFlightSec: 1.35,
    heavyTelegraphSec: 1.75,
    heavyBreakHits: 3,
    minDmgRatio: 0.14,
    maxDmgRatio: 0.25,
    isNewbieProtected: false
  };
}

function computeReloadDuration(playerStats, chillActive) {
  const drawBonus = Math.max(0, Number(playerStats && playerStats.drawSpeedBonus) || 0);
  const timeSave = Math.max(0, Number(playerStats && playerStats.bossTimeSave) || 0);
  let dur = (1.15 - timeSave * 0.14) / (1 + drawBonus);
  if (chillActive) {
    dur *= 1.25;
  }
  return Math.max(0.35, Math.round(dur * 1000) / 1000);
}

function isStageAutoPatrolUnlocked(save, actId, isTowerMode, towerFloor) {
  if (!save) return false;
  if (isTowerMode) {
    const highest = Number(save.tower && save.tower.highestFloorCleared) || 0;
    return highest >= Math.max(1, Number(towerFloor) || 1);
  }
  const rec = save.statsRecord || {};
  const list = Array.isArray(rec.defeatedBossIds) ? rec.defeatedBossIds : [];
  if (actId === 'forest_mist') {
    return Boolean(rec.act1Stage3FirstCleared || list.includes('iron_bear_king'));
  }
  if (actId === 'snow_peak') {
    return list.includes('sky_eagle_king');
  }
  if (actId === 'shennong_gorge') {
    return list.includes('flame_yeti_king');
  }
  return false;
}

function seedAmbientParticles(ambientPool, themeId, w, h) {
  if (!ambientPool) return;
  ambientPool.releaseAll();
  const isSnow = themeId === 'snow_peak' || themeId === 'act2';
  const isEmber = themeId === 'tower_throne' || themeId === 'tower' || themeId === 'shennong_gorge' || themeId === 'act3';
  for (let i = 0; i < 24; i += 1) {
    const p = ambientPool.acquire();
    p.x = Math.random() * w;
    p.y = Math.random() * h * 0.88;
    p.size = isSnow ? (1.8 + Math.random() * 1.8) : (1.6 + Math.random() * 2.2);
    p.alpha = 0.35 + Math.random() * 0.48;
    p.phase = Math.random() * Math.PI * 2;
    p.kind = isSnow ? 'snow' : (isEmber ? 'ember' : 'firefly');
    p.vx = isSnow ? (18 + Math.random() * 24) : ((Math.random() - 0.5) * 16);
    p.vy = isSnow ? (44 + Math.random() * 44) : (isEmber ? -(18 + Math.random() * 26) : ((Math.random() - 0.5) * 12));
  }
}

function randomInRange(minVal, maxVal) {
  const lo = Number(minVal) || 0;
  const hi = Number(maxVal);
  if (!Number.isFinite(hi) || hi <= lo) return lo;
  return lo + Math.random() * (hi - lo);
}

function makeMoveMeleeDefaults(w) {
  const cx = w * 0.5;
  return {
    playerPosX: cx, playerMoveFromX: cx, playerMoveTargetX: cx,
    playerMoveElapsed: 0, playerMoveDuration: 0, playerMoveTrail: [],
    frostTelegraphs: [], hitStopTimer: 0, hitStopMs: 0, hitStopScalePulse: 0,
    verticalShakeTimer: 0, verticalShakeAmp: 0,
    playerMeleeAction: null, meleeComboStep: 0, meleeComboResetTimer: 0, tavernTicketAwarded: false
  };
}

function computePlayerHitbox(st) {
  const w = Math.max(240, Number(st && st.width) || 390);
  const h = Math.max(400, Number(st && st.height) || 844);
  const safeFloorY = (st && typeof st.safeFloorY === 'number' && st.safeFloorY > 0) ? st.safeFloorY : (h - 20);
  const hud = st && st.hudLayout;
  const dockY = (hud && hud.survivalDockY > 0) ? hud.survivalDockY : Math.round(h * 0.68);
  const halfW = 28;
  const cx = (st && typeof st.playerPosX === 'number' && Number.isFinite(st.playerPosX)) ? Math.max(46, Math.min(w - 46, st.playerPosX)) : w * 0.5;
  const y = Math.round(Math.min(dockY - 18, h * 0.64));
  return { x: Math.round(cx - halfW), y, w: halfW * 2, h: Math.max(80, Math.round(Math.max(safeFloorY, h - 20)) - y) };
}

function isProjectileInPlayerHitbox(st, pr) {
  if (!st || !pr) return false;
  const box = st.playerHitbox || computePlayerHitbox(st);
  const pad = Math.max(4, Math.round((Number(pr.radius) || 12) * (Number(pr.scale) || 1.0) * 0.45));
  const px = Number(pr.x);
  const py = Number(pr.y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  return px >= (box.x - pad) && px <= (box.x + box.w + pad)
    && py >= (box.y - pad) && py <= (box.y + box.h + pad);
}

function resolveCombatUnlocks(save, actId, stageLevel, isTowerMode) {
  const progressiveOn = Boolean(
    ReleaseConfig.MVP_MODE &&
    ReleaseConfig.isFeatureEnabled &&
    ReleaseConfig.isFeatureEnabled('PROGRESSIVE_COMBAT_UNLOCK')
  );
  const martialTreeEnabled = Boolean(
    !ReleaseConfig.isFeatureEnabled || ReleaseConfig.isFeatureEnabled('ENABLE_MARTIAL_TREE')
  );
  const act1Cleared = isStageAutoPatrolUnlocked(save, 'forest_mist', false, 0);
  const lv = Math.max(1, Math.floor(Number(stageLevel) || 1));
  if (!progressiveOn || isTowerMode || actId !== 'forest_mist' || act1Cleared) {
    return {
      stageTier: 3,
      aimAndFocus: true,
      counterBreak: true,
      activeReload: true,
      arrowSkills: true,
      ultimateSkill: martialTreeEnabled
    };
  }
  if (lv <= 1) {
    return {
      stageTier: 1,
      aimAndFocus: true,
      counterBreak: false,
      activeReload: false,
      arrowSkills: false,
      ultimateSkill: false
    };
  }
  if (lv === 2) {
    return {
      stageTier: 2,
      aimAndFocus: true,
      counterBreak: true,
      activeReload: false,
      arrowSkills: false,
      ultimateSkill: false
    };
  }
  return {
    stageTier: 3,
    aimAndFocus: true,
    counterBreak: true,
    activeReload: true,
    arrowSkills: true,
    ultimateSkill: martialTreeEnabled
  };
}

function resolveStageProfile(allData, actCfg, save, explicitStageLevel) {
  const tiers = (allData && allData.scenes && allData.scenes.stageTiers) || [];
  let stageLevel = Number(explicitStageLevel);
  if (!Number.isFinite(stageLevel) || stageLevel <= 0) {
    const diff = (save && save.difficulty) || 'normal';
    const byDiff = actCfg && actCfg.stageByDifficulty;
    stageLevel = (byDiff && byDiff[diff]) || (actCfg && actCfg.defaultStage) || 1;
  }
  stageLevel = Math.max(1, Math.min(40, Math.floor(stageLevel)));

  let tier = null;
  for (let i = 0; i < tiers.length; i += 1) {
    const t = tiers[i];
    if (stageLevel >= t.minStage && stageLevel <= t.maxStage) {
      tier = t;
      break;
    }
  }
  if (!tier) {
    tier = {
      id: 'novice_1_5',
      minStage: 1,
      maxStage: 5,
      label: '初入山海',
      speedScale: 0.58,
      heavySpeedMult: 0.9,
      agileSpeedMult: 1.0,
      spawnIntervalMinSec: 2.2,
      spawnIntervalMaxSec: 3.0,
      maxConcurrentMonsters: 3,
      entryPauseMinSec: 0.6,
      entryPauseMaxSec: 0.8,
      windScale: 0.0,
      gravityScale: 0.0,
      swayScale: 0.0
    };
  }
  return { stageLevel, tier };
}

function formatStatsLine(stats) {
  if (!stats) return '基础白板';
  const parts = [];
  if (stats.atk) parts.push(`伤害+${stats.atk}`);
  if (stats.armorPen) parts.push(`破甲+${stats.armorPen}`);
  if (stats.drawSpeedBonus) parts.push(`疾弦+${Math.round(stats.drawSpeedBonus * 100)}%`);
  if (stats.critBonus) parts.push(`暴击+${Math.round(stats.critBonus * 100)}%`);
  if (stats.extraArrows) parts.push(`箭容+${stats.extraArrows}`);
  if (stats.weakspotScale) parts.push(`要害+${Math.round(stats.weakspotScale * 100)}%`);
  if (stats.bossDmgBonus) parts.push(`首领伤+${Math.round(stats.bossDmgBonus * 100)}%`);
  if (stats.weakCritBonus) parts.push(`弱点暴伤+${Math.round(stats.weakCritBonus * 100)}%`);
  if (stats.arrowRecoverChance) parts.push(`回箭+${Math.round(stats.arrowRecoverChance * 100)}%`);
  if (stats.physReduction) parts.push(`护体+${stats.physReduction}%`);
  if (stats.allResist) parts.push(`玄元全抗+${stats.allResist}%`);
  if (stats.allMartialLevel) parts.push(`武艺全级+${stats.allMartialLevel}`);
  if (stats.freeFireCrowChance) parts.push(`免费火鸦${Math.round(stats.freeFireCrowChance * 100)}%`);
  if (stats.freeThunderChance) parts.push(`免费雷罚${Math.round(stats.freeThunderChance * 100)}%`);
  if (stats.mf) parts.push(`寻宝率+${stats.mf}%`);
  if (stats.bossTimeSave) parts.push(`减扣时${stats.bossTimeSave}秒`);
  if (stats.stayExtend) parts.push(`停留+${Math.round(stats.stayExtend * 100)}%`);
  return parts.length > 0 ? parts.join(' · ') : '朴实无华';
}

function recordBestiaryScrollDrop(st, targetId, targetName) {
  if (!st || !targetId) return;
  const tid = String(targetId).trim();
  if (!tid) return;
  st.scrollsDropped = (st.scrollsDropped || 0) + 1;
  if (!st.scrollsDroppedByTarget || typeof st.scrollsDroppedByTarget !== 'object') {
    st.scrollsDroppedByTarget = {};
  }
  const prev = st.scrollsDroppedByTarget[tid];
  const prevQty = typeof prev === 'number' ? prev : (prev && Number(prev.qty)) || 0;
  const cleanName = String(targetName || (prev && prev.name) || '').trim();
  st.scrollsDroppedByTarget[tid] = { qty: prevQty + 1, name: cleanName };
}

function appendBestiaryScrollGearLines(st, gearLines, allData) {
  if (!st || !Array.isArray(gearLines)) return;
  const byTarget = st.scrollsDroppedByTarget && typeof st.scrollsDroppedByTarget === 'object'
    ? st.scrollsDroppedByTarget
    : null;
  const loreList = (allData && allData.scenes && Array.isArray(allData.scenes.bestiaryLore))
    ? allData.scenes.bestiaryLore
    : [];
  let emittedCount = 0;
  if (byTarget) {
    const keys = Object.keys(byTarget);
    for (let i = 0; i < keys.length; i += 1) {
      const tid = String(keys[i] || '').trim();
      if (!tid) continue;
      const raw = byTarget[tid];
      const qty = Math.max(0, Math.floor(Number(typeof raw === 'number' ? raw : (raw && raw.qty)) || 0));
      if (qty <= 0) continue;
      const loreHit = loreList.find((e) => e && e.id === tid);
      const tName = String((raw && typeof raw === 'object' && raw.name) || (loreHit && loreHit.name) || '山海异兽').trim();
      gearLines.push({
        entryType: 'scroll',
        targetId: tid,
        targetName: tName,
        name: `${tName}残卷`,
        qty,
        rarity: 'magic',
        label: `[博物] 拓得【${tName}残卷】×${qty}`
      });
      emittedCount += qty;
    }
  }
  const totalDropped = Math.max(0, Math.floor(Number(st.scrollsDropped) || 0));
  if (emittedCount === 0 && totalDropped > 0) {
    gearLines.push({
      entryType: 'scroll',
      targetId: '',
      name: '山海兽谱残卷',
      qty: totalDropped,
      rarity: 'magic',
      label: `[博物] 本局要害拓得山海兽谱残卷 ×${totalDropped}`
    });
  }
}

function createHuntController(deps) {
  const getSave = deps.getSave;
  const getAllData = deps.getAllData;
  const getMetrics = deps.getMetrics;
  const getCanvas = deps.getCanvas;
  const showToast = deps.showToast || (() => {});
  const onConcluded = deps.onConcluded || (() => {});
  const portraitSystem = deps.portraitSystem || null;

  const controller = {
    combat: null,
    isConcluding: false,
    outOfArrowsPrompt: false,
    hitStopMs: 0,
    shakeTimer: 0,
    beamShakeTimer: 0,
    beamShakeDuration: 0.12,
    beamShakeMaxAmp: 3.8,
    assistBanner: {
      visible: false,
      timer: 0,
      heroName: '陆轻舟',
      quoteText: '',
      quotaText: '',
      artKey: 'lu_qingzhou',
      sealText: '轻舟',
      sealColor: '#63b3ed'
    },
    _landedScratch: [],
    _focusTouchId: null,
    _focusTouchDownMs: 0,
    _focusToggleLocked: false,

    isActive() {
      return Boolean(this.combat);
    },

    triggerShake(durationSec) {
      const dur = Number(durationSec) || 0.3;
      this.shakeTimer = Math.max(this.shakeTimer, dur);
      DiabloVfx.getShared().addTrauma(Math.min(0.85, dur * 1.35));
    },

    triggerBeamShake(durationSec, maxAmpPx) {
      const dur = Number(durationSec) || 0.12;
      this.beamShakeDuration = dur;
      this.beamShakeTimer = dur;
      this.beamShakeMaxAmp = Number(maxAmpPx) || 3.8;
      DiabloVfx.getShared().addTrauma(Math.min(0.65, (this.beamShakeMaxAmp / 12) + 0.18));
    },

    triggerUnifiedHitStop(st, durationMs) {
      const dur = Math.min(90, Math.max(16, Math.round(Number(durationMs) || 45)));
      const vfx = DiabloVfx.getShared();
      const accepted = vfx.triggerHitStop(dur, (sc) => {
        if (this.combat) this.combat.vfxTimeScale = sc;
      });
      if (accepted || dur > (this.hitStopMs || 0)) {
        this.hitStopMs = Math.max(this.hitStopMs || 0, dur);
        if (st) {
          st.hitStopTimer = this.hitStopMs / 1000;
          st.hitStopMs = Math.round(this.hitStopMs);
          st.hitStopScalePulse = 0.085;
        }
      }
      return accepted;
    },

    getBossSupplyRemaining(st) {
      const target = st || this.combat;
      if (!target) return 0;
      const maxCnt = Math.max(0, Number(target.bossSupplyMax) || 2);
      const usedCnt = Math.max(0, Number(target.bossSupplyUsed) || 0);
      return Math.max(0, maxCnt - usedCnt);
    },

    hideAssistBanner() {
      this.assistBanner.visible = false;
      this.assistBanner.timer = 0;
    },

    triggerHeroAssistBanner(heroKey, quoteText, quotaText) {
      const key = heroKey || 'lu_qingzhou';
      const meta = AssetManifest.getPortraitRenderMeta(key);
      this.assistBanner.visible = true;
      this.assistBanner.timer = 1.8;
      this.assistBanner.heroName = meta.name;
      this.assistBanner.quoteText = quoteText || '侠客仗义掷箭十八支助战！';
      this.assistBanner.quotaText = quotaText || '';
      this.assistBanner.artKey = meta.artKey;
      this.assistBanner.sealText = meta.sealText;
      this.assistBanner.sealColor = meta.sealColor;
      AudioManager.playVoice(key);
    },

    startAct(actId, opts) {
      const allData = getAllData();
      const save = getSave();
      const metrics = getMetrics();
      const actCfg = (allData.scenes.acts || []).find((a) => a.id === actId);
      if (!actCfg) {
        return { ok: false, message: '未找到对应猎境' };
      }

      const isFirstShotTutorial = Boolean(opts && opts.isFirstShotTutorial);
      const isGodBowPrologue = Boolean(opts && opts.isGodBowPrologue);
      const effStats = SaveContract.computeEffectiveStats(save);
      if (save.materials && (Number(save.materials.arrow_armor_pierce) || 0) > 0) {
        effStats.armorPen = (effStats.armorPen || 0) + 6;
      }
      if (!isFirstShotTutorial && !isGodBowPrologue && (save.arrows || 0) + (effStats.extraArrows || 0) <= 0) {
        const msg = '羽箭已耗尽！请先购置羽箭或点侠客援手补箭';
        showToast(msg);
        return { ok: false, message: msg };
      }

      AudioManager.stopVoice();
      AudioManager.playBgm(actCfg.id);
      const stageProfile = resolveStageProfile(allData, actCfg, save, (isFirstShotTutorial || isGodBowPrologue) ? 1 : (opts && opts.stageLevel));
      const tier = stageProfile.tier;
      const bringBase = (isFirstShotTutorial || isGodBowPrologue) ? 36 : SaveContract.reserveHuntArrows(save, 36);
      const fieldQuiverSupp = (!isFirstShotTutorial && !isGodBowPrologue) ? Math.max(0, HUNT_BASE_QUIVER_FLOOR - bringBase) : 0;
      const totalRoundArrows = bringBase + fieldQuiverSupp + effStats.extraArrows;
      const w = metrics.windowWidth;
      const h = metrics.windowHeight;
      const pools = ObjectPool.createHuntingPools();
      seedAmbientParticles(pools.ambientPool, actCfg.id, w, h);
      const weatherDots = [];
      const dotCount = actCfg.id === 'snow_peak' ? 24 : 18;
      for (let i = 0; i < dotCount; i += 1) {
        weatherDots.push({
          x: Math.random() * w,
          y: Math.random() * h * 0.85,
          size: 1.5 + Math.random() * 2.2,
          speedY: actCfg.id === 'snow_peak' ? (48 + Math.random() * 46) : (12 + Math.random() * 16),
          alpha: 0.35 + Math.random() * 0.5
        });
      }

      const windScale = isFirstShotTutorial ? 0 : (typeof tier.windScale === 'number' ? tier.windScale : 1.0);
      const rawInitWind = actCfg.windRange[0] + Math.random() * (actCfg.windRange[1] - actCfg.windRange[0]);
      const initWind = windScale <= 0.001 ? 0 : rawInitWind * windScale;
      const firstNextInterval = randomInRange(tier.spawnIntervalMinSec || 2.2, tier.spawnIntervalMaxSec || 3.0);
      const combatBalance = resolveStageCombatBalance(actCfg.id, stageProfile.stageLevel, save.difficulty, false, 0);
      const combatUnlocks = resolveCombatUnlocks(save, actCfg.id, stageProfile.stageLevel, false);
      if (typeof AssetLoader.preloadChapterForStage === 'function') {
        AssetLoader.preloadChapterForStage(stageProfile.stageLevel, null);
      }
      const magMax = Math.max(6, 6 + Math.max(0, Math.round(effStats.extraArrows || 0)));

      if (
        combatUnlocks.arrowSkills &&
        ReleaseConfig.isFeatureEnabled &&
        !ReleaseConfig.isFeatureEnabled('ENABLE_MARTIAL_TREE')
      ) {
        const baseMp = effStats.martialProfile || {};
        const existingSlots = Array.isArray(baseMp.activeSlots) ? baseMp.activeSlots : ['', ''];
        if (!existingSlots[0] && !existingSlots[1]) {
          const act1Cleared = isStageAutoPatrolUnlocked(save, 'forest_mist', false, 0);
          const builtInSlots = (act1Cleared || actCfg.id !== 'forest_mist')
            ? ['fan_volley', 'soul_pierce']
            : ['fan_volley', ''];
          const effLevels = Object.assign({}, baseMp.effectiveLevels || {}, { fan_volley: 1 });
          if (builtInSlots[1] === 'soul_pierce') {
            effLevels.soul_pierce = 1;
          }
          effStats.martialProfile = Object.assign({}, baseMp, {
            activeSlots: builtInSlots,
            ultSlot: '',
            effectiveLevels: effLevels,
            fanArrows: baseMp.fanArrows || 3,
            fanDmgScale: baseMp.fanDmgScale || 0.90,
            soulPierceDmgBonus: baseMp.soulPierceDmgBonus || 1.15,
            soulPierceChance: baseMp.soulPierceChance || 0.45
          });
        }
      }

      let godBowPrologue = null;
      let trialBuff = null;
      if (isGodBowPrologue) {
        godBowPrologue = new GodBowTrialPrologue(Object.assign({}, save, { prologueCompleted: false }));
        trialBuff = godBowPrologue.startTrial();
      }

      let openingBanner = `踏入${actCfg.name}：按住拖动指哪瞄哪，松手即发箭！`;
      if (isGodBowPrologue && godBowPrologue) {
        openingBanner = godBowPrologue.bannerText;
      } else if (isFirstShotTutorial) {
        openingBanner = '【初猎引导 1/3】按住屏幕拖动瞄准猎物，松手放箭！';
      } else if (ReleaseConfig.MVP_MODE && actCfg.id === 'forest_mist') {
        if (combatUnlocks.stageTier === 1) {
          openingBanner = '【第1关 · 拉弓凝神】按住拖动瞄准，点右下「凝神屏息」缓时稳箭！';
        } else if (combatUnlocks.stageTier === 2) {
          openingBanner = '【第2关解锁 · 破招】野兽亮起红圈蓄力时，速射红圈震退触发暴击！';
        } else if (stageProfile.stageLevel === 3 && !isStageAutoPatrolUnlocked(save, 'forest_mist', false, 0)) {
          openingBanner = '【第3关解锁 · 换箭与箭技】换箭金区点按触发妙手连珠，左下切换箭技！';
        }
      }

      const meleeSystem = new MeleeAttackVfxSystem({ width: w, height: h });
      const petrifySystem = new PetrifyShatterSystem({ audioManager: AudioManager });

      const stageClearKey = `${actCfg.id}_s${stageProfile.stageLevel || 1}`;
      const prevClearedKeys = (save.statsRecord && save.statsRecord.clearedStageKeys) || {};
      const prevDefeatedBosses = (save.statsRecord && Array.isArray(save.statsRecord.defeatedBossIds)) ? save.statsRecord.defeatedBossIds : [];
      const wasStageClearedBeforeRun = Boolean(
        prevClearedKeys[stageClearKey]
        || (actCfg.id === 'forest_mist' && Number(stageProfile.stageLevel) === 3 && save.statsRecord && save.statsRecord.act1Stage3FirstCleared)
        || (actCfg.bossId && Number(stageProfile.stageLevel) >= 3 && prevDefeatedBosses.includes(actCfg.bossId))
      );

      const campHpSnap = SaveContract.getCampHealthSnapshot(save);
      const initMaxHp = Math.max(120, Number(effStats.maxHp) || 120);
      const initPlayerHp = (campHpSnap && campHpSnap.wounded && !isFirstShotTutorial && !isGodBowPrologue)
        ? Math.max(1, Math.min(initMaxHp, campHpSnap.hp))
        : initMaxHp;

      this.combat = {
        actCfg,
        stageClearKey,
        wasStageClearedBeforeRun,
        firstClearRewardItemId: '',
        isTowerMode: false,
        isTutorial: isFirstShotTutorial,
        isGodBowPrologue,
        godBowPrologue,
        trialBuff,
        prologueTransitionTimer: 0,
        prologueHandoffPayload: null,
        prologueBeamsSpawned: 0,
        meleeSystem,
        petrifySystem,
        meleeStatusLabel: '状态安宁',
        _prevInvulnTimer: 0,
        ...makeMoveMeleeDefaults(w),
        tutorialFocusUsed: false,
        tutorialGuaranteedDropGiven: false,
        infiniteBaseArrows: true,
        normalArrowsInfinite: true,
        tower: null,
        quiverDrops: [],
        sustainOrbs: [],
        fireGroundZones: [],
        mohistSentries: [],
        sentryCharges: 2,
        sentryRechargeTimer: 0,
        playerBoneCage: null,
        chaosFourSeals: (actCfg.id === 'kunlun_abyss' && stageProfile.stageLevel >= 5)
          ? [
            { id: 'east_dragon', shortName: '青龙', x: Math.round(w * 0.16), y: Math.round(h * 0.34), lit: false },
            { id: 'west_tiger', shortName: '白虎', x: Math.round(w * 0.38), y: Math.round(h * 0.30), lit: false },
            { id: 'south_phoenix', shortName: '朱雀', x: Math.round(w * 0.62), y: Math.round(h * 0.30), lit: false },
            { id: 'north_tortoise', shortName: '玄武', x: Math.round(w * 0.84), y: Math.round(h * 0.34), lit: false }
          ]
          : null,
        tripleVolleyTimer: 0,
        fiveGoldenVolleyTimer: 0,
        wavePressure: resolveStageWavePressure(stageProfile.stageLevel, save.difficulty),
        isDailyAffixChallenge: Boolean(opts && opts.isDailyAffixChallenge),
        dailyAffixId: (opts && opts.dailyAffixId) || '',
        towerOverseerActive: false,
        chaosArrayNode: null,
        iceNova: null,
        tentacles: [],
        enemyProjectiles: [],
        screenFxList: [],
        skillVfxList: [],
        combatBalance,
        combatUnlocks,
        stageLevel: stageProfile.stageLevel,
        stageTier: tier,
        lastSpawnIntervalSec: Math.round(firstNextInterval * 100) / 100,
        playerStats: effStats,
        width: w,
        height: h,
        timeLeft: isGodBowPrologue ? PROLOGUE_DURATION_SEC : (isFirstShotTutorial ? 30 : (allData.scenes.rules.roundDurationSec || 60)),
        score: 0,
        initialArrows: totalRoundArrows,
        arrowsLeft: totalRoundArrows,
        arrowsFired: 0,
        arrowsGainedInCombat: 0,
        magMax,
        magAmmo: magMax,
        reloading: false,
        reloadElapsed: 0,
        reloadDuration: computeReloadDuration(effStats, false),
        reloadProgress: 0,
        reloadTapMissed: false,
        perfectReloadBuffShots: isGodBowPrologue ? 999 : 0,
        holdAutoFireTimer: 0,
        autoFiredThisHold: false,
        selectedArrowSkill: 'normal',
        ultCooldown: 0,
        ultCooldownMax: 0,
        warSoul: { active: false, hp: 0, maxHp: 0, timer: 0, duration: 0, x: w * 0.5, y: h * 0.62 },
        playerShieldHp: 0,
        playerShieldTimer: 0,
        chillSlowTimer: 0,
        poisonTimer: 0,
        poisonTickTimer: 0,
        sluggishTimer: 0,
        microShakeTimer: 0,
        microShakeAmp: 0,
        autoPatrolUnlocked: isStageAutoPatrolUnlocked(save, actCfg.id, false, 0),
        autoPatrolEnabled: false,
        autoPatrolFireTimer: 0.25,
        volleySeq: 1,
        volleyHitMap: {},
        telemetry: {
          projectilesIntercepted: 0,
          projectilesDodged: 0,
          breaksCount: 0,
          damageSources: {},
          perfectReloads: 0,
          skillsCastCount: 0,
          autoPatrolShots: 0
        },
        armorPierceArrows: Math.max(0, Math.floor(Number(save.materials && save.materials.arrow_armor_pierce) || 0)),
        meteorPierceArrows: Math.max(0, Math.floor(Number(save.materials && save.materials.arrow_meteor_pierce) || 0)),
        extraArrowsGranted: effStats.extraArrows,
        qi: effStats.qiCap,
        playerMaxHp: initMaxHp,
        playerHp: initPlayerHp,
        shenLowHpWhispered: initPlayerHp < initMaxHp * 0.30,
        shenTelegraphCooldown: 0,
        lastBossPhase: '',
        killsCount: 0,
        weakspotHitsCount: 0,
        usedElementalCoating: false,
        defeatedTorsoImmuneElite: false,
        playerInvulnTimer: 0,
        bossSupplyMax: 2,
        bossSupplyUsed: 0,
        heroBuffTimer: 0,
        heroBuffDuration: AdManager.BOSS_SUPPLY_REWARDS.heroBuffDurationSec,
        heroBuffDmgBonus: AdManager.BOSS_SUPPLY_REWARDS.heroBuffDmgBonus,
        heroBuffDrawSpeedBonus: AdManager.BOSS_SUPPLY_REWARDS.heroBuffDrawSpeedBonus,
        nineTailShieldUsed: false,
        nineTailSlowTimer: 0,
        timeScale: 1.0,
        desperateModal: {
          visible: false,
          reason: '',
          selectedPrescription: 'survive_bell'
        },
        pools,
        aim: Ballistics.createAimState(w, h),
        env: {
          clock: 0,
          windForce: Math.round(initWind * 100) / 100,
          windTimer: actCfg.windChangeIntervalSec || 5.0,
          parallaxNormX: 0,
          weatherDots
        },
        monsters: [],
        spawnTimer: 0.15,
        bossSpawned: false,
        worldBossSpawned: false,
        bossDefeated: false,
        defeatedBossIdList: [],
        boss: null,
        bannerText: openingBanner,
        bannerTimer: isFirstShotTutorial ? 30 : 3.6,
        scrollsDropped: 0,
        scrollsDroppedByTarget: {},
        lastArrowShot: null,
        paused: false,
        lootBag: {
          materials: {},
          equipments: [],
          charms: [],
          blueprints: []
        }
      };

      this.isConcluding = false;
      this.outOfArrowsPrompt = false;
      this.shakeTimer = 0;
      this.hitStopMs = 0;
      this.beamShakeTimer = 0;
      DiabloVfx.getShared({ width: this.combat.width, height: this.combat.height }).clearScene(`hunt_act_${Date.now()}`);
      this._focusTouchId = null;
      this._focusToggleLocked = false;
      this.hideAssistBanner();
      this.syncCombatHudMetrics(this.combat);

      if (opts && opts.directBoss) {
        this.combat.score = Math.max(this.combat.score, allData.scenes.rules.bossSpawnScore || 150);
        this.summonActBoss(this.combat);
      } else if (actCfg.id === 'forest_mist') {
        this.spawnStage1MeleeEncounter(this.combat, isGodBowPrologue);
      }

      return { ok: true, combat: this.combat };
    },

    startTower(options) {
      const save = getSave();
      const allData = getAllData();
      const metrics = getMetrics();
      const createRes = TowerController.createTowerSession(save, options || {});
      if (!createRes.ok) {
        showToast(createRes.message || '暂无法进入通天塔');
        return createRes;
      }

      const session = createRes.session;
      const w = metrics.windowWidth;
      const h = metrics.windowHeight;
      const pools = ObjectPool.createHuntingPools();
      const themeId = session.theme || (session.floor >= 8 ? 'tower_throne' : 'forest_mist');
      seedAmbientParticles(pools.ambientPool, themeId, w, h);

      const effStats = SaveContract.computeEffectiveStats(save);
      const actTemplate = (allData.scenes.acts || [])[0] || {
        id: 'forest_mist',
        name: session.floorName,
        windRange: [-0.2, 0.2],
        windChangeIntervalSec: 6.0,
        palette: { skyTop: '#161012', skyBottom: '#2d1c16', farRidge: '#221412', midForest: '#1c1110', nearGround: '#110a09', fogColor: 'rgba(218, 172, 96, 0.14)', accent: '#ffd166' }
      };
      const towerActCfg = Object.assign({}, actTemplate, {
        id: session.floor === 10 ? 'tower_throne' : themeId,
        parallaxTheme: themeId,
        name: session.floorName
      });

      const towerCombatBalance = resolveStageCombatBalance(towerActCfg.id, session.floor, save.difficulty, true, session.floor);
      const towerMagMax = Math.max(6, 6 + Math.max(0, Math.round(effStats.extraArrows || 0)));
      const towerMeleeSystem = new MeleeAttackVfxSystem({ width: w, height: h });
      const towerPetrifySystem = new PetrifyShatterSystem({ audioManager: AudioManager });

      const towerCampHp = SaveContract.getCampHealthSnapshot(save);
      const towerMaxHp = Math.max(120, Number(effStats.maxHp) || 120);
      const towerInitHp = (towerCampHp && towerCampHp.wounded)
        ? Math.max(1, Math.min(towerMaxHp, towerCampHp.hp))
        : towerMaxHp;

      this.combat = {
        actCfg: towerActCfg,
        isTowerMode: true,
        isGodBowPrologue: false,
        godBowPrologue: null,
        trialBuff: null,
        prologueTransitionTimer: 0,
        prologueHandoffPayload: null,
        prologueBeamsSpawned: 0,
        meleeSystem: towerMeleeSystem,
        petrifySystem: towerPetrifySystem,
        meleeStatusLabel: '状态安宁',
        _prevInvulnTimer: 0,
        ...makeMoveMeleeDefaults(w),
        infiniteBaseArrows: true,
        normalArrowsInfinite: true,
        tower: session,
        quiverDrops: [],
        sustainOrbs: [],
        fireGroundZones: [],
        mohistSentries: [],
        sentryCharges: 2,
        sentryRechargeTimer: 0,
        playerBoneCage: null,
        chaosFourSeals: null,
        tripleVolleyTimer: 0,
        fiveGoldenVolleyTimer: 0,
        wavePressure: resolveStageWavePressure(stageProfile.stageLevel, save.difficulty),
        isDailyAffixChallenge: Boolean(opts && opts.isDailyAffixChallenge),
        dailyAffixId: (opts && opts.dailyAffixId) || '',
        towerOverseerActive: session.phase === 'floor10_phase1',
        chaosArrayNode: null,
        iceNova: null,
        tentacles: [],
        enemyProjectiles: [],
        screenFxList: [],
        skillVfxList: [],
        combatBalance: towerCombatBalance,
        combatUnlocks: resolveCombatUnlocks(save, towerActCfg.id, session.floor, true),
        magMax: towerMagMax,
        magAmmo: towerMagMax,
        reloading: false,
        reloadElapsed: 0,
        reloadDuration: computeReloadDuration(effStats, false),
        reloadProgress: 0,
        reloadTapMissed: false,
        perfectReloadBuffShots: 0,
        holdAutoFireTimer: 0,
        autoFiredThisHold: false,
        selectedArrowSkill: 'normal',
        ultCooldown: 0,
        ultCooldownMax: 0,
        warSoul: { active: false, hp: 0, maxHp: 0, timer: 0, duration: 0, x: w * 0.5, y: h * 0.62 },
        playerShieldHp: 0,
        playerShieldTimer: 0,
        chillSlowTimer: 0,
        poisonTimer: 0,
        poisonTickTimer: 0,
        sluggishTimer: 0,
        microShakeTimer: 0,
        microShakeAmp: 0,
        autoPatrolUnlocked: isStageAutoPatrolUnlocked(save, towerActCfg.id, true, session.floor),
        autoPatrolEnabled: false,
        stageClearKey: `tower_f${session.floor || 1}`,
        wasStageClearedBeforeRun: Boolean(save.tower && Number(save.tower.highestFloorCleared || 0) >= Number(session.floor || 1)),
        firstClearRewardItemId: '',
        autoPatrolFireTimer: 0.25,
        volleySeq: 1,
        volleyHitMap: {},
        telemetry: {
          projectilesIntercepted: 0,
          projectilesDodged: 0,
          breaksCount: 0,
          damageSources: {},
          perfectReloads: 0,
          skillsCastCount: 0,
          autoPatrolShots: 0
        },
        stageLevel: session.floor,
        stageTier: {
          id: 'tower_tier',
          label: '不周试炼',
          speedScale: 0.78,
          heavySpeedMult: 0.85,
          agileSpeedMult: 1.0,
          spawnIntervalMinSec: 1.5,
          spawnIntervalMaxSec: 2.1,
          maxConcurrentMonsters: 4,
          entryPauseMinSec: 0.3,
          entryPauseMaxSec: 0.45,
          windScale: session.floor >= 4 ? 0.45 : 0.0,
          gravityScale: 0.35,
          swayScale: 0.35
        },
        lastSpawnIntervalSec: 1.6,
        playerStats: effStats,
        width: w,
        height: h,
        timeLeft: 999,
        score: 0,
        initialArrows: 9999,
        arrowsLeft: 9999,
        arrowsFired: 0,
        arrowsGainedInCombat: 0,
        armorPierceArrows: session.startingArmorPierceArrows || 12,
        meteorPierceArrows: Math.max(0, Math.floor(Number(save.materials && save.materials.arrow_meteor_pierce) || 0)),
        extraArrowsGranted: 0,
        qi: effStats.qiCap,
        playerMaxHp: towerMaxHp,
        playerHp: towerInitHp,
        shenLowHpWhispered: towerInitHp < towerMaxHp * 0.30,
        shenTelegraphCooldown: 0,
        lastBossPhase: '',
        killsCount: 0,
        weakspotHitsCount: 0,
        usedElementalCoating: false,
        defeatedTorsoImmuneElite: false,
        playerInvulnTimer: 0,
        bossSupplyMax: 1,
        bossSupplyUsed: 0,
        heroBuffTimer: 0,
        heroBuffDuration: 12,
        heroBuffDmgBonus: 0.30,
        heroBuffDrawSpeedBonus: 0.25,
        nineTailShieldUsed: false,
        nineTailSlowTimer: 0,
        timeScale: 1.0,
        desperateModal: { visible: false, reason: '' },
        pools,
        aim: Ballistics.createAimState(w, h),
        env: {
          clock: 0,
          windForce: 0,
          windTimer: 6.0,
          parallaxNormX: 0,
          weatherDots: []
        },
        monsters: [],
        spawnTimer: 0.25,
        bossSpawned: false,
        worldBossSpawned: false,
        bossDefeated: false,
        defeatedBossIdList: [],
        boss: null,
        bannerText: `踏入${session.floorName}：精铁羽箭无限供应！`,
        bannerTimer: 3.4,
        scrollsDropped: 0,
        scrollsDroppedByTarget: {},
        lastArrowShot: null,
        paused: false,
        lootBag: {
          materials: {},
          equipments: [],
          charms: [],
          blueprints: []
        }
      };

      this.isConcluding = false;
      this.outOfArrowsPrompt = false;
      this.shakeTimer = 0;
      this.hitStopMs = 0;
      this.beamShakeTimer = 0;
      DiabloVfx.getShared({ width: this.combat.width, height: this.combat.height }).clearScene(`hunt_tower_${Date.now()}`);
      this._focusTouchId = null;
      this._focusToggleLocked = false;
      this.hideAssistBanner();
      this.syncCombatHudMetrics(this.combat);

      AudioManager.stopVoice();
      if (session.phase === 'floor10_phase1') {
        AudioManager.playBgm('tower_gauntlet');
        AudioManager.playStinger('stinger_boss_drum');
        this.spawnTowerGauntletWave(this.combat, session.gauntletWave || 1);
      } else if (session.phase === 'floor10_phase2') {
        AudioManager.playBgm('tower_baal', null, { hardCut: true });
        this.enterTowerFloor10Phase2(this.combat);
      } else {
        AudioManager.playBgm('tower_climb');
      }

      return { ok: true, combat: this.combat, dailyUsed: createRes.dailyUsed, remaining: createRes.remaining };
    },

    spawnTowerGuardMonster(st, monsterId, isGauntletGuard) {
      const allData = getAllData();
      const cfg = (allData.scenes.monsters || []).find((m) => m.id === monsterId) || (allData.scenes.monsters || [])[0];
      if (!cfg) return;
      const floorScale = st.tower ? (TowerController.getFloorCfg(st.tower.floor).hpScale || 1.0) : 1.0;
      const depth = cfg.depthRange[0] + Math.random() * (cfg.depthRange[1] - cfg.depthRange[0]);
      const baseY = st.height * (0.64 - depth * 0.20);
      const maxHp = Math.round(cfg.hp * floorScale * (isGauntletGuard ? 1.35 : 1.0));
      st.monsters.push({
        uid: `tm_${Date.now()}_${Math.random()}`,
        id: cfg.id,
        artKey: cfg.id,
        name: isGauntletGuard ? `王座护卫·${cfg.name}` : cfg.name,
        archetype: cfg.archetype || 'agile',
        isElite: Boolean(cfg.isElite || isGauntletGuard),
        isGauntletGuard: Boolean(isGauntletGuard),
        silhouetteType: cfg.silhouetteType,
        color: cfg.color,
        drops: cfg.drops || [],
        score: cfg.score || 28,
        maxHp,
        hp: maxHp,
        armor: cfg.armor || 2,
        baseSpeed: cfg.speed,
        speed: Math.round(cfg.speed * 0.72),
        speedScale: 0.72,
        entryPauseLeft: 0.35,
        entryPauseTotal: 0.35,
        bodyRadius: cfg.bodyRadius,
        weakspotRadius: cfg.weakspotRadius,
        depth,
        perspectiveScale: 1.12 - depth * 0.44,
        x: Math.random() < 0.5 ? 58 : st.width - 58,
        y: baseY,
        baseY,
        dir: Math.random() < 0.5 ? 1 : -1,
        elapsed: 0,
        maxStaySec: 28,
        animPhase: Math.random() * 6,
        breathOmega: 2.6 + Math.random() * 0.8,
        breathPhase: Math.random() * 6,
        hitFlashTimer: 0,
        hitSquashTimer: 0,
        hitSquashDuration: 0.16,
        alive: true
      });
    },

    spawnTowerGauntletWave(st, waveNum) {
      if (!st || !st.tower) return;
      st.tower.phase = 'floor10_phase1';
      st.tower.gauntletWave = waveNum;
      st.tower.pendingNextWave = false;
      st.tower.waveIntermissionTimer = 0;
      st.towerOverseerActive = true;
      st.monsters = [];

      const boss = TowerController.buildGauntletWaveBoss(waveNum, st.width, st.height);
      st.boss = boss;
      st.bossSpawned = true;
      if (boss && Array.isArray(boss.guardIds)) {
        for (let i = 0; i < boss.guardIds.length; i += 1) {
          this.spawnTowerGuardMonster(st, boss.guardIds[i], true);
        }
      }
      st.bannerText = `万妖王座第${waveNum}/5波：【${boss ? boss.name : '凶兽首领'}】降临！`;
      st.bannerTimer = 3.2;
      AudioManager.play('boss_roar');
    },

    enterTowerFloor10Phase2(st) {
      if (!st || !st.tower) return;
      st.tower.phase = 'floor10_phase2';
      st.tower.pendingNextWave = false;
      st.tower.waveIntermissionTimer = 0;
      st.towerOverseerActive = false;
      st.chaosArrayNode = null;
      st.monsters = [];
      st.tower.cloneBoss = null;
      st.tower.cloneTriggered80 = false;
      st.tower.cloneTriggered75 = false;
      st.tower.cloneTriggered55 = false;
      st.tower.cloneTriggered40 = false;
      st.tower.cloneTriggered30 = false;
      st.tower.cloneCooldown = 22.0;

      const healAmt = Math.round((st.playerMaxHp || 120) * 0.25);
      st.playerHp = Math.min(st.playerMaxHp || 120, (st.playerHp || 0) + healAmt);

      st.boss = BossAI.createTowerTaotiePairBoss(false, st.width, st.height, TowerController.getTowerCfg());
      st.bossSpawned = true;
      st.worldBossSpawned = true;
      st.bannerText = '太虚裂隙开启！最终魔神【吞天饕餮·太虚真身】降临（气血2680）！';
      st.bannerTimer = 4.0;
      AudioManager.playBgm('tower_baal', null, { hardCut: true });
      AudioManager.playStinger('stinger_boss_drum');
      this.triggerShake(0.4);
    },

    triggerTowerBaalClone() {
      const st = this.combat;
      if (!st || !st.isTowerMode || !st.tower) return null;
      if (st.tower.phase !== 'floor10_phase2' || !st.boss || !st.boss.active) {
        this.enterTowerFloor10Phase2(st);
      }
      if (st.boss.hp > st.boss.maxHp * 0.74) {
        st.boss.hp = Math.floor(st.boss.maxHp * 0.74);
      }
      st.tower.cloneTriggered75 = true;
      const clone = TowerController.summonBaalClone(st.tower, st.boss, st.width, st.height);
      if (clone) {
        st.bannerText = '魔神分身降世！幽紫【吞天饕餮·太虚幻身】承受两倍二伤害，击碎必掉玄灵箭袋！';
        st.bannerTimer = 3.8;
      }
      return clone;
    },

    spawnQuiverDrop(st, dropSpec, x, y) {
      if (!st || !dropSpec || !dropSpec.dropped) return null;
      const q = {
        id: `qv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        kind: dropSpec.kind,
        name: dropSpec.name,
        x: Math.max(48, Math.min(st.width - 48, Number(x) || st.width * 0.5)),
        y: Math.max(st.height * 0.36, Math.min(st.height * 0.72, Number(y) || st.height * 0.56)),
        age: 0,
        lifetime: dropSpec.kind === 'spirit' ? 7.5 : 6.0,
        magnetDelay: 1.2,
        ironArrowsGain: dropSpec.ironArrowsGain || 0,
        armorPierceGain: dropSpec.armorPierceGain || 0,
        tripleVolleyDurationSec: dropSpec.tripleVolleyDurationSec || 0,
        collected: false
      };
      st.quiverDrops.push(q);
      return q;
    },

    collectQuiverDrop(st, q) {
      if (!st || !q || q.collected) return;
      q.collected = true;
      const save = getSave();
      AudioManager.play('quiver_pickup');
      if (q.kind === 'spirit') {
        st.armorPierceArrows = (st.armorPierceArrows || 0) + (q.armorPierceGain || 6);
        st.tripleVolleyTimer = Math.max(st.tripleVolleyTimer || 0, q.tripleVolleyDurationSec || 5.0);
        this.spawnFloatText(st, q.x, q.y - 18, '玄灵箭袋！破甲箭+6 · 三连贯月5秒', '#c084fc', 15, true);
      } else {
        const ironGain = q.ironArrowsGain || 5;
        st.arrowsLeft += ironGain;
        st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + ironGain;
        SaveContract.addInFlightArrows(save, ironGain);
        st.armorPierceArrows = (st.armorPierceArrows || 0) + (q.armorPierceGain || 2);
        this.spawnFloatText(st, q.x, q.y - 18, '兽皮箭袋！羽箭+5 · 破甲箭+2', '#ffd166', 14, true);
      }
    },

    claimTowerP1Resupply(options, onDone) {
      const st = this.combat;
      const save = getSave();
      if (!st || !st.isTowerMode || !st.tower) return false;
      st.paused = true;
      return TowerController.claimP1WaveResupply(save, st.tower, st, options || {}, (res) => {
        st.paused = false;
        if (res && res.message) showToast(res.message);
        if (typeof onDone === 'function') onDone(res);
      });
    },

    claimTowerP2Revive(options, onDone) {
      const st = this.combat;
      const save = getSave();
      if (!st || !st.isTowerMode || !st.tower) return false;
      return TowerController.claimP2LastStandRevive(save, st.tower, st, options || {}, (res) => {
        if (res && res.message) showToast(res.message);
        if (typeof onDone === 'function') onDone(res);
      });
    },

    syncCombatHudMetrics(st) {
      if (!st) return null;
      const metrics = getMetrics();
      const save = getSave();
      const bossActive = Boolean(st.boss && st.boss.active);
      const hasBanner = Boolean(st.bannerText);
      const hudLayout = PlatformAdapter.computeHuntHudLayout(
        metrics.safeTop,
        metrics.safeBottom,
        bossActive,
        hasBanner,
        st.height
      );
      st.hudLayout = hudLayout;
      st.safeFloorY = hudLayout.safeFloorY;
      st.bowY = hudLayout.bowY;
      st.playerHitbox = computePlayerHitbox(st);
      if (st.meleeSystem) {
        st.meleeSystem.viewport = { width: st.width, height: st.height };
      }
      if (st.aim) {
        st.aim.bowOriginY = hudLayout.bowY;
      }
      if (save) {
        const prog = CharacterProgression.ensureProgressionState(save);
        const expReq = CharacterProgression.getExpRequiredForLevel(prog.level);
        const isParagon = prog.level >= CharacterProgression.MAX_LEVEL;
        st.playerLevel = prog.level;
        st.playerExp = isParagon ? (prog.paragonExp % expReq) : prog.exp;
        st.playerExpRequired = expReq;
        st.playerIsParagon = isParagon;
        st.playerNetResist = Number(st.playerStats && st.playerStats.netResist) || 0;
        const coat = (save.professions && save.professions.alchemy && save.professions.alchemy.activeCoating) || null;
        if (coat && coat.charges > 0) {
          st.activeCoatingCharges = Math.floor(Number(coat.charges) || 0);
          st.activeCoatingShort = String(coat.name || '涂矢').slice(0, 2);
        } else {
          st.activeCoatingCharges = 0;
          st.activeCoatingShort = '';
        }
      }
      return hudLayout;
    },

    resize(width, height) {
      if (!this.combat) return;
      this.combat.width = width;
      this.combat.height = height;
      this.syncCombatHudMetrics(this.combat);
    },

    advance(dtReal) {
      return this.update(dtReal);
    },

    update(dtReal) {
      const st = this.combat;
      if (!st) return;
      const rawDt = Math.max(0, Number(dtReal) || 0);

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dtReal);
      }
      if (this.beamShakeTimer > 0) {
        this.beamShakeTimer = Math.max(0, this.beamShakeTimer - dtReal);
      }
      const activeBeams = st.pools.skyBeamPool.getActiveList();
      for (let bi = activeBeams.length - 1; bi >= 0; bi -= 1) {
        const bm = activeBeams[bi];
        bm.age = (bm.age || 0) + dtReal;
        if (bm.collecting) {
          bm.collectAnim = Math.min(1, (bm.collectAnim || 0) + dtReal / 0.35);
          if (bm.collectAnim >= 1) {
            st.pools.skyBeamPool.releaseAt(bi);
          }
        }
      }
      if (this.assistBanner.visible) {
        this.assistBanner.timer -= dtReal;
        if (this.assistBanner.timer <= 0) {
          this.hideAssistBanner();
        }
      }
      if (st.paused) return;

      const allData = getAllData();
      const save = getSave();
      const metrics = getMetrics();
      const rules = allData.scenes.rules;

      if (st.playerInvulnTimer > 0) {
        st.playerInvulnTimer = Math.max(0, st.playerInvulnTimer - dtReal);
      }
      if (st.heroBuffTimer > 0) {
        st.heroBuffTimer = Math.max(0, st.heroBuffTimer - dtReal);
      }
      if (st.nineTailSlowTimer > 0) {
        st.nineTailSlowTimer = Math.max(0, st.nineTailSlowTimer - dtReal);
      }
      if (st.ultCooldown > 0) {
        st.ultCooldown = Math.max(0, st.ultCooldown - dtReal);
      }
      if (st.microShakeTimer > 0) {
        st.microShakeTimer = Math.max(0, st.microShakeTimer - dtReal);
      }
      if (st.verticalShakeTimer > 0) st.verticalShakeTimer = Math.max(0, st.verticalShakeTimer - rawDt);
      if (this.hitStopMs > 0) {
        this.hitStopMs = Math.max(0, this.hitStopMs - rawDt * 1000);
        st.hitStopTimer = this.hitStopMs / 1000;
      } else if (st.hitStopTimer > 0) {
        st.hitStopTimer = Math.max(0, st.hitStopTimer - rawDt);
        this.hitStopMs = st.hitStopTimer * 1000;
      }
      st.hitStopMs = Math.round(this.hitStopMs || 0);
      if (st.hitStopScalePulse > 0) {
        st.hitStopScalePulse = Math.max(0, st.hitStopScalePulse - rawDt);
      }
      if (st.meleeComboResetTimer > 0) { st.meleeComboResetTimer = Math.max(0, st.meleeComboResetTimer - rawDt); if (st.meleeComboResetTimer <= 0) st.meleeComboStep = 0; }
      if (st.playerMoveDuration > 0 && st.playerMoveElapsed < st.playerMoveDuration) {
        st.playerMoveElapsed = Math.min(st.playerMoveDuration, st.playerMoveElapsed + dtReal);
        const ease = 1 - Math.pow(1 - st.playerMoveElapsed / Math.max(0.04, st.playerMoveDuration), 2);
        st.playerPosX = st.playerMoveFromX + (st.playerMoveTargetX - st.playerMoveFromX) * ease;
        st.playerHitbox = computePlayerHitbox(st);
        if (st.playerMoveElapsed >= st.playerMoveDuration) st.playerMoveDuration = 0;
      }
      for (let ti = (st.playerMoveTrail || []).length - 1; ti >= 0; ti -= 1) {
        st.playerMoveTrail[ti].timer -= dtReal;
        if (st.playerMoveTrail[ti].timer <= 0) st.playerMoveTrail.splice(ti, 1);
      }
      if (st.playerMeleeAction) {
        const ma = st.playerMeleeAction; ma.elapsed += dtReal; ma.phaseTimer += dtReal;
        if (ma.phase === 'windup' && ma.phaseTimer >= 0.06) { ma.phase = 'dash'; ma.phaseTimer = 0; }
        else if (ma.phase === 'dash' && ma.phaseTimer >= 0.10) { ma.phase = 'slash'; ma.phaseTimer = 0; }
        else if (ma.phase === 'slash' && ma.phaseTimer >= 0.14) { ma.phase = 'recover'; ma.phaseTimer = 0; }
        else if (ma.phase === 'recover' && ma.phaseTimer >= 0.12) st.playerMeleeAction = null;
      }
      if (st.chillSlowTimer > 0) {
        st.chillSlowTimer = Math.max(0, st.chillSlowTimer - dtReal);
      }
      if (st.sluggishTimer > 0) {
        st.sluggishTimer = Math.max(0, st.sluggishTimer - dtReal);
      }
      if (st.playerShieldTimer > 0) {
        st.playerShieldTimer = Math.max(0, st.playerShieldTimer - dtReal);
        if (st.playerShieldTimer <= 0) {
          st.playerShieldHp = 0;
        }
      }
      if (st.shennongWardCooldown > 0) {
        st.shennongWardCooldown = Math.max(0, st.shennongWardCooldown - dtReal);
      }
      if (st.shennongDrTimer > 0) {
        st.shennongDrTimer = Math.max(0, st.shennongDrTimer - dtReal);
      }
      if (st.playerHp > 0 && st.playerStats && (Number(st.playerStats.hpRegenPerSec) || 0) > 0) {
        st._hpRegenAccum = (st._hpRegenAccum || 0) + Number(st.playerStats.hpRegenPerSec) * dtReal;
        if (st._hpRegenAccum >= 1) {
          const rHeal = Math.floor(st._hpRegenAccum);
          st._hpRegenAccum -= rHeal;
          st.playerHp = Math.min(st.playerMaxHp || 120, st.playerHp + rHeal);
        }
      }
      if (st.poisonTimer > 0) {
        st.poisonTimer = Math.max(0, st.poisonTimer - dtReal);
        st.poisonTickTimer = (st.poisonTickTimer || 0) - dtReal;
        if (st.poisonTickTimer <= 0) {
          st.poisonTickTimer = 1.0;
          const pDmg = Math.max(2, Math.round((st.playerMaxHp || 120) * 0.03 * ((st.playerStats && st.playerStats.resistDamageMult) || 1)));
          st.playerHp = Math.max(1, (st.playerHp || 1) - pDmg);
          this.spawnFloatText(st, st.width * 0.5, st.height * 0.50, `毒雾侵蚀 -${pDmg}`, '#7bdcb5', 13, false);
        }
      }
      // 神机弩卫三锁循环：20 秒准时解体、8 秒充能恢复（最多存 2 发）、1.0 发/秒单发物理减速弩矢（零双吸、零复制主动技）
      const mpTick = (st.playerStats && st.playerStats.martialProfile) || {};
      if (mpTick.sentryEnabled) {
        if ((st.sentryCharges === undefined ? 2 : st.sentryCharges) < 2) {
          st.sentryRechargeTimer = (st.sentryRechargeTimer || 0) + dtReal;
          if (st.sentryRechargeTimer >= 8.0) {
            st.sentryRechargeTimer -= 8.0;
            st.sentryCharges = Math.min(2, (st.sentryCharges || 0) + 1);
          }
        } else {
          st.sentryRechargeTimer = 0;
        }
      }
      if (Array.isArray(st.mohistSentries)) {
        for (let si = st.mohistSentries.length - 1; si >= 0; si -= 1) {
          const sen = st.mohistSentries[si];
          sen.timer -= dtReal;
          if (sen.timer <= 0) {
            st.mohistSentries.splice(si, 1);
            continue;
          }
          sen.fireCd = (sen.fireCd || 0) - dtReal;
          if (sen.fireCd <= 0) {
            sen.fireCd += 1.0;
            this.fireMohistSentryBolt(st, sen);
          }
        }
      }

      // 烈焰爆裂箭：3 秒灼烧火海周期跳伤（每 0.5 秒一跳火伤，专破高物抗精英）
      if (Array.isArray(st.fireGroundZones)) {
        for (let zi = st.fireGroundZones.length - 1; zi >= 0; zi -= 1) {
          const z = st.fireGroundZones[zi];
          z.timer -= dtReal;
          if (z.timer <= 0) {
            st.fireGroundZones.splice(zi, 1);
            continue;
          }
          z.tickTimer = (z.tickTimer || 0) - dtReal;
          if (z.tickTimer <= 0) {
            z.tickTimer += 0.5;
            const tickDmg = Math.max(4, Math.round(z.tickDmg || 8));
            for (let mi = st.monsters.length - 1; mi >= 0; mi -= 1) {
              const mm = st.monsters[mi];
              if (mm && mm.alive && Math.hypot(mm.x - z.x, mm.y - z.y) <= z.radius) {
                mm.hp = Math.max(0, mm.hp - tickDmg);
                mm.hitFlashTimer = 0.05;
                if (mm.hp <= 0) this.handleMonsterKilled(st, mm, false);
              }
            }
            if (st.boss && st.boss.active && Math.hypot(st.boss.x - z.x, st.boss.y - z.y) <= z.radius + 32) {
              const bzOut = BossAI.applyBossHit(st.boss, tickDmg, false);
              this.checkBossOrbDropThresholds(st);
              if (bzOut.defeated) this.handleBossDefeated(st);
            }
          }
        }
      }

      // 赤血珠（回 15% 最大气血）与青灵珠（回 20% 最大灵力）靠近自动磁吸（O(1) swap-and-pop）
      if (Array.isArray(st.sustainOrbs) && st.sustainOrbs.length > 0) {
        const px = st.playerPosX || (st.width * 0.5);
        const py = st.bowY || ((st.safeFloorY || (st.height - 40)) - 76);
        for (let oi = st.sustainOrbs.length - 1; oi >= 0; oi -= 1) {
          const orb = st.sustainOrbs[oi];
          orb.age = (orb.age || 0) + dtReal;
          const dx = px - orb.x;
          const dy = py - orb.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 22 || orb.age >= 4.5) {
            if (orb.kind === 'hp') {
              const healHp = Math.max(1, Math.round((st.playerMaxHp || 120) * 0.15));
              st.playerHp = Math.min(st.playerMaxHp || 120, (st.playerHp || 0) + healHp);
              this.spawnFloatText(st, px - 18, py - 26, `赤血珠 +${healHp}`, '#FF6B6B', 13, false);
            } else {
              const qiCapNow = (st.playerStats && st.playerStats.qiCap) || 100;
              const healQi = Math.max(1, Math.round(qiCapNow * 0.20));
              st.qi = Math.min(qiCapNow, (st.qi || 0) + healQi);
              this.spawnFloatText(st, px + 18, py - 26, `青灵珠 +${healQi}`, '#5CE0D2', 13, false);
            }
            AudioManager.play('quiver_pickup');
            const lastIdx = st.sustainOrbs.length - 1;
            if (oi !== lastIdx) st.sustainOrbs[oi] = st.sustainOrbs[lastIdx];
            st.sustainOrbs.pop();
            continue;
          }
          if (dist <= 190 || orb.age >= 0.35) {
            const pullSpd = 430;
            orb.x += (dx / Math.max(1, dist)) * pullSpd * dtReal;
            orb.y += (dy / Math.max(1, dist)) * pullSpd * dtReal;
          } else {
            orb.x += (orb.vx || 0) * dtReal;
            orb.y += (orb.vy || 38) * dtReal;
          }
        }
      }
      if (Array.isArray(st.screenFxList)) {
        for (let fi = st.screenFxList.length - 1; fi >= 0; fi -= 1) {
          st.screenFxList[fi].timer -= dtReal;
          if (st.screenFxList[fi].timer <= 0) {
            st.screenFxList.splice(fi, 1);
          }
        }
      }
      if (Array.isArray(st.skillVfxList)) {
        for (let vi = st.skillVfxList.length - 1; vi >= 0; vi -= 1) {
          st.skillVfxList[vi].timer -= dtReal;
          if (st.skillVfxList[vi].timer <= 0) {
            st.skillVfxList.splice(vi, 1);
          }
        }
      }
      if (st.reloading) {
        const reloadSpeedFactor = st.chillSlowTimer > 0 ? 0.75 : 1.0;
        st.reloadElapsed += dtReal * reloadSpeedFactor;
        st.reloadProgress = Math.min(1, st.reloadElapsed / Math.max(0.35, st.reloadDuration || 1.15));
        if (st.reloadElapsed >= Math.max(0.35, st.reloadDuration || 1.15)) {
          st.reloading = false;
          st.reloadElapsed = 0;
          st.reloadProgress = 0;
          st.reloadTapMissed = false;
          st.magAmmo = st.magMax || 6;
          AudioManager.play('quiver_pickup');
          this.spawnFloatText(st, st.width * 0.5, (st.bowY || st.height * 0.8) - 42, '换箭就绪！', '#ffe699', 13, false);
        }
      }

      if (st.aim.focusHeld) {
        st.qi -= (rules.focusQiDrainPerSec || 22) * dtReal;
        if (st.qi <= 0) {
          st.qi = 0;
          st.aim.focusHeld = false;
          this._focusToggleLocked = false;
        }
      } else {
        const regen = (rules.naturalQiRegenPerSec || 9) + (st.playerStats.qiRegenBonus || 0);
        st.qi = Math.min(st.playerStats.qiCap, st.qi + regen * dtReal);
      }

      const slowActive = Boolean(st.aim.focusHeld || st.nineTailSlowTimer > 0);
      const timeScale = slowActive ? (rules.focusBulletTimeScale || 0.55) : 1.0;
      st.timeScale = timeScale;
      const worldDt = (this.hitStopMs > 0 || st.hitStopTimer > 0) ? 0 : (rawDt * timeScale);
      const dtWorld = worldDt;
      this._lastRawDt = rawDt;
      this._lastWorldDt = worldDt;

      st.env.clock += dtWorld;
      if (!st.isTowerMode) {
        st.timeLeft = Math.max(0, st.timeLeft - dtReal);
      }
      if (st.tripleVolleyTimer > 0) {
        st.tripleVolleyTimer = Math.max(0, st.tripleVolleyTimer - dtReal);
      }
      if (st.fiveGoldenVolleyTimer > 0) {
        st.fiveGoldenVolleyTimer = Math.max(0, st.fiveGoldenVolleyTimer - dtReal);
      }

      const ambList = st.pools.ambientPool ? st.pools.ambientPool.getActiveList() : [];
      for (let ai = 0; ai < ambList.length; ai += 1) {
        const ap = ambList[ai];
        ap.x += (ap.vx + st.env.windForce * 22) * dtWorld;
        ap.y += ap.vy * dtWorld;
        if (ap.y > st.height * 0.90) ap.y = 4;
        if (ap.y < 4) ap.y = st.height * 0.88;
        if (ap.x > st.width) ap.x -= st.width;
        if (ap.x < 0) ap.x += st.width;
      }

      const magnetX = st.width * 0.5;
      const magnetY = (typeof st.bowY === 'number' && st.bowY > 0) ? st.bowY : (st.height - 92);
      const forceMagnetAll = Boolean(st.isTowerMode && st.tower && st.tower.waveIntermissionTimer > 0);
      for (let qi = (st.quiverDrops || []).length - 1; qi >= 0; qi -= 1) {
        const q = st.quiverDrops[qi];
        if (!q || q.collected) {
          st.quiverDrops.splice(qi, 1);
          continue;
        }
        q.age += dtReal;
        if (q.age >= (q.magnetDelay || 1.2) || forceMagnetAll) {
          const dx = magnetX - q.x;
          const dy = magnetY - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 28) {
            this.collectQuiverDrop(st, q);
            st.quiverDrops.splice(qi, 1);
            continue;
          }
          const spd = forceMagnetAll ? 460 : 340;
          q.x += (dx / Math.max(1, dist)) * spd * dtReal;
          q.y += (dy / Math.max(1, dist)) * spd * dtReal;
        } else if (q.age >= (q.lifetime || 6.0)) {
          st.quiverDrops.splice(qi, 1);
        }
      }

      const tier = st.stageTier || {};
      const windScale = typeof tier.windScale === 'number' ? tier.windScale : 1.0;
      st.env.windTimer -= dtReal;
      if (st.env.windTimer <= 0) {
        if (windScale <= 0.001) {
          st.env.windForce = 0;
        } else {
          const wr = st.actCfg.windRange;
          const nextWind = (wr[0] + Math.random() * (wr[1] - wr[0])) * windScale;
          st.env.windForce = Math.round(nextWind * 100) / 100;
        }
        st.env.windTimer = st.actCfg.windChangeIntervalSec || 5.0;
      }

      const dots = st.env.weatherDots;
      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        d.x += st.env.windForce * 38 * dtWorld;
        d.y += d.speedY * dtWorld;
        if (d.y > st.height * 0.85) d.y = 0;
        if (d.x > st.width) d.x -= st.width;
        if (d.x < 0) d.x += st.width;
      }

      let effectiveDrawBonus = st.heroBuffTimer > 0 ? st.heroBuffDrawSpeedBonus : 0;
      if (st.isTowerMode && st.tower) {
        if (st.tower.chillSlowTimer > 0) {
          st.tower.chillSlowTimer = Math.max(0, st.tower.chillSlowTimer - dtReal);
          effectiveDrawBonus -= (st.tower.chillSlowRatio || 0.30);
        }
        if (st.chaosArrayNode && st.chaosArrayNode.active) {
          effectiveDrawBonus -= 0.25;
        }
        if (st.tower.jinwuBuffTimer > 0) {
          st.tower.jinwuBuffTimer = Math.max(0, st.tower.jinwuBuffTimer - dtReal);
        }
        if (st.tower.p1Banner && st.tower.p1Banner.visible) {
          st.tower.p1Banner.timer = Math.max(0, st.tower.p1Banner.timer - dtReal);
          if (st.tower.p1Banner.timer <= 0) {
            st.tower.p1Banner.visible = false;
          }
        }
      }

      Ballistics.updateAimState(st.aim, dtReal, st.width, st.height, st.playerStats, metrics.safeTop, {
        windForce: st.env.windForce,
        stageTier: st.stageTier,
        monsters: st.monsters,
        boss: (st.tower && st.tower.cloneBoss && st.tower.cloneBoss.active) ? st.tower.cloneBoss : st.boss,
        heroBuffDrawSpeedBonus: effectiveDrawBonus
      });

      if (st.isTowerMode && st.tower) {
        const tw = st.tower;
        if (tw.contracts && tw.contracts.wind_turbulence) {
          tw.windTurbulenceTimer = (Number(tw.windTurbulenceTimer) || 3.5) - dtWorld;
          if (tw.windTurbulenceTimer <= 0) {
            tw.windTurbulenceTimer = 3.8;
            const dir = tw.rng() < 0.5 ? -1 : 1;
            st.env.windForce = Math.round(dir * (0.95 + tw.rng() * 0.65) * 100) / 100;
            st.stageTier.windScale = 0.95;
          }
        }
        if (tw.phase === 'climb') {
          st.spawnTimer -= dtWorld;
          const aliveCnt = st.monsters.filter((m) => m.alive).length;
          if (st.spawnTimer <= 0 && aliveCnt < 4) {
            const flCfg = TowerController.getFloorCfg(tw.floor);
            const ids = (flCfg && flCfg.spawnIds) || ['wild_hare', 'fierce_boar'];
            const pickId = ids[Math.floor(tw.rng() * ids.length)];
            this.spawnTowerGuardMonster(st, pickId, false);
            st.spawnTimer = 1.6;
          }
        } else if (tw.phase === 'floor10_phase1') {
          if (!st.chaosArrayNode || !st.chaosArrayNode.active) {
            tw.chaosArrayCooldown -= dtWorld;
            if (tw.chaosArrayCooldown <= 0) {
              tw.chaosArrayCooldown = 12.0;
              st.chaosArrayNode = {
                active: true,
                x: st.width * (0.28 + tw.rng() * 0.44),
                y: st.height * 0.30,
                hp: 45,
                maxHp: 45,
                radius: 22
              };
              st.bannerText = '太虚真身降下【混沌迟缓阵】！一箭射爆阵眼解除减速！';
              st.bannerTimer = 2.8;
            }
          }
          const waveAlive = (st.boss && st.boss.active) || st.monsters.some((m) => m.alive);
          if (!waveAlive && !tw.pendingNextWave) {
            tw.pendingNextWave = true;
            tw.waveIntermissionTimer = 2.5;
            if (tw.gauntletWave === 4) {
              TowerController.maybeActivateP1ResupplyBanner(tw, st);
            }
            st.bannerText = tw.gauntletWave < 5
              ? `第${tw.gauntletWave}波告破！自动吸附箭袋，两秒半后迎战下一凶！`
              : '五凶全灭！气血回复两成五，直面【吞天饕餮·太虚真身】！';
            st.bannerTimer = 2.5;
          }
          if (tw.pendingNextWave) {
            tw.waveIntermissionTimer -= dtReal;
            if (tw.waveIntermissionTimer <= 0) {
              if (tw.gauntletWave < 5) {
                this.spawnTowerGauntletWave(st, tw.gauntletWave + 1);
              } else {
                this.enterTowerFloor10Phase2(st);
              }
            }
          }
        } else if (tw.phase === 'floor10_phase2') {
          const spawnedClone = TowerController.checkBaalCloneTrigger(tw, st.boss, dtWorld, st.width, st.height);
          if (spawnedClone) {
            st.bannerText = '太虚幻身降世！幽紫幻身承受两倍二伤害，击碎必掉玄灵箭袋！';
            st.bannerTimer = 3.6;
          }
          if (tw.cloneBoss && tw.cloneBoss.active) {
            BossAI.updateBossAI(tw.cloneBoss, dtWorld, {
              canvasWidth: st.width,
              canvasHeight: st.height,
              aimState: st.aim,
              playerStats: st.playerStats
            });
          }
          tw.tentacleCooldown -= dtWorld;
          if (tw.tentacleCooldown <= 0) {
            tw.tentacleCooldown = 11.0;
            st.tentacles = [];
            for (let ti = 0; ti < 3; ti += 1) {
              st.tentacles.push({
                id: `ten_${Date.now()}_${ti}`,
                x: st.width * (0.22 + ti * 0.28),
                y: st.height * 0.66,
                hp: 35,
                maxHp: 35,
                radius: 20,
                alive: true
              });
            }
          }
          tw.iceNovaCooldown -= dtWorld;
          if ((!st.iceNova || !st.iceNova.active) && tw.iceNovaCooldown <= 0) {
            tw.iceNovaCooldown = 13.5;
            st.iceNova = {
              active: true,
              x: st.width * 0.5,
              y: st.height * 0.48,
              hp: 50,
              maxHp: 50,
              coreRadius: 24,
              waveRadius: 42,
              timer: 4.0
            };
            st.bannerText = '双王齐发【玄冰寒潮】！速射中央冰晶核化解减速！';
            st.bannerTimer = 2.8;
          }
          if (st.iceNova && st.iceNova.active) {
            st.iceNova.timer -= dtWorld;
            st.iceNova.waveRadius = 42 + (4.0 - Math.max(0, st.iceNova.timer)) * 22;
            if (st.iceNova.timer <= 0) {
              st.iceNova.active = false;
              if (tw.jinwuChillImmuneCharges > 0) {
                tw.jinwuChillImmuneCharges -= 1;
                this.spawnFloatText(st, st.width * 0.5, st.height * 0.45, '金乌贯弓护体！免疫寒潮减速！', '#ffd166', 16, true);
              } else {
                tw.chillSlowTimer = 4.5;
                this.spawnFloatText(st, st.width * 0.5, st.height * 0.45, '玄冰寒潮侵袭！蓄力减速三成！', '#80d8ff', 16, true);
              }
            }
          }
          tw.enemyFireCooldown -= dtWorld;
          if (tw.enemyFireCooldown <= 0 && st.boss && st.boss.active) {
            tw.enemyFireCooldown = 4.2;
            const launchers = [st.boss];
            if (tw.cloneBoss && tw.cloneBoss.active) launchers.push(tw.cloneBoss);
            for (let li = 0; li < launchers.length; li += 1) {
              const lb = launchers[li];
              st.enemyProjectiles.push({
                active: true,
                fromClone: Boolean(lb.isClone),
                x: lb.x,
                y: lb.y + 18,
                vx: (st.width * 0.5 - lb.x) * 0.45,
                vy: 195,
                radius: 10
              });
            }
          }
        }
      } else {
        st.spawnTimer -= dtWorld;
        const aliveCount = st.monsters.filter((m) => m.alive).length;
        const maxCap = st.boss && st.boss.active
          ? 2
          : (tier.maxConcurrentMonsters || st.actCfg.maxConcurrentMonsters || 3);
        if (st.spawnTimer <= 0 && aliveCount < maxCap) {
          this.spawnMonsterInAct(st);
          const minIv = tier.spawnIntervalMinSec || st.actCfg.spawnIntervalSec || 2.2;
          const maxIv = tier.spawnIntervalMaxSec || minIv;
          const nextIv = randomInRange(minIv, maxIv);
          st.spawnTimer = nextIv;
          st.lastSpawnIntervalSec = Math.round(nextIv * 100) / 100;
        }
      }

      if (st.aim && st.aim.isAiming) {
        if (!st.reloading && st.magAmmo > 0 && st.aim.isLocked) {
          const chillMult = st.chillSlowTimer > 0 ? 1.25 : 1.0;
          st.holdAutoFireTimer = (st.holdAutoFireTimer || 0) + dtReal;
          if (st.holdAutoFireTimer >= 0.28 * chillMult) {
            st.holdAutoFireTimer = 0;
            st.autoFiredThisHold = true;
            this.fireCurrentArrow(st, false);
          }
        } else {
          st.holdAutoFireTimer = 0;
        }
      } else if (st.autoPatrolEnabled && !st.reloading) {
        st.autoPatrolFireTimer = (st.autoPatrolFireTimer || 0) - dtReal;
        if (st.autoPatrolFireTimer <= 0) {
          st.autoPatrolFireTimer = 0.42; // 75% 标准速射节拍
          this.stepAutoPatrolShot(st);
        }
      }

      const martialProfile = (st.playerStats && st.playerStats.martialProfile) || {};
      const projSlowMult = Math.max(0.55, 1 - (Number(martialProfile.projectileSlowPct) || 0));
      for (let pi = st.enemyProjectiles.length - 1; pi >= 0; pi -= 1) {
        const pr = st.enemyProjectiles[pi];
        if (!pr || !pr.active) {
          st.enemyProjectiles.splice(pi, 1);
          continue;
        }
        if (pr.frozenTimer > 0) {
          pr.frozenTimer = Math.max(0, pr.frozenTimer - dtWorld);
          continue;
        }
        if (pr.isStereo) {
          pr.elapsed += dtWorld * projSlowMult;
          const pFrac = Math.min(1, pr.elapsed / Math.max(0.4, pr.duration || 1.8));
          pr.depthZ = 0.25 + pFrac * 0.75;
          pr.scale = 0.42 + pFrac * 1.15;
          pr.rot = (pr.rot || 0) + dtWorld * (pr.spinSpeed || 7.5);
          const arcLift = pr.arcHeight ? (4 * pr.arcHeight * pFrac * (1 - pFrac)) : 0;
          const spiralX = pr.spiralAmp ? (Math.sin(pFrac * Math.PI * 4) * pr.spiralAmp * (1 - pFrac * 0.4)) : 0;
          pr.x = pr.startX + (pr.targetX - pr.startX) * pFrac + spiralX;
          pr.y = pr.startY + (pr.targetY - pr.startY) * pFrac - arcLift;
          if (pFrac >= 1) {
            pr.active = false;
            st.enemyProjectiles.splice(pi, 1);
            const isHit = isProjectileInPlayerHitbox(st, pr);
            if (!isHit) {
              if (st.telemetry) {
                st.telemetry.projectilesDodged = (st.telemetry.projectilesDodged || 0) + 1;
              }
              this.spawnFloatText(
                st,
                Math.max(40, Math.min(st.width - 40, pr.x)),
                Math.min(st.height - 96, pr.y - 16),
                '擦身未中',
                '#a8d5e5',
                12,
                false
              );
            } else if (st.playerInvulnTimer > 0) {
              this.spawnFloatText(st, st.width * 0.5, st.height * 0.44, '无敌护体 · 免疫弹幕！', '#ffe680', 14, true);
            } else {
              this.applyPlayerDamage(st, pr.damage || 12, 0, {
                sourceName: pr.sourceName || '敌方弹幕',
                hitFxType: pr.hitFxType || 'rock_crack',
                isElemental: pr.type === 'frost_orb' || pr.type === 'ice_feather' || pr.type === 'poison_sac' || pr.type === 'nether_fireball',
                isMelee: false,
                applyChill: pr.type === 'frost_orb' || pr.type === 'ice_feather',
                applyPoison: pr.type === 'poison_sac',
                applySluggish: pr.type === 'flying_stone'
              });
              if (st.paused || this.isConcluding) return;
            }
          }
        } else {
          pr.x += (pr.vx || 0) * dtWorld * projSlowMult;
          pr.y += (pr.vy || 195) * dtWorld * projSlowMult;
          pr.scale = Math.min(1.4, (pr.scale || 0.7) + dtWorld * 0.45);
          if (pr.y >= st.height - 68) {
            pr.active = false;
            st.enemyProjectiles.splice(pi, 1);
            const isLinearHit = isProjectileInPlayerHitbox(st, pr);
            if (!isLinearHit) {
              if (st.telemetry) {
                st.telemetry.projectilesDodged = (st.telemetry.projectilesDodged || 0) + 1;
              }
              this.spawnFloatText(
                st,
                Math.max(40, Math.min(st.width - 40, pr.x)),
                Math.min(st.height - 96, pr.y - 16),
                '擦身未中',
                '#a8d5e5',
                12,
                false
              );
            } else if (st.playerInvulnTimer <= 0) {
              this.applyPlayerDamage(st, pr.fromClone ? 12 : 16, 0, {
                sourceName: pr.fromClone ? '太虚幻身妖火' : '太虚真身妖火',
                hitFxType: 'rock_crack',
                isElemental: true
              });
              if (st.paused || this.isConcluding) return;
            }
          }
        }
      }

      const bal = st.combatBalance || resolveStageCombatBalance(st.actCfg.id, st.stageLevel, save.difficulty, st.isTowerMode, st.tower ? st.tower.floor : 0);
      let activeAttacks = st.enemyProjectiles.filter((p) => p && p.active).length;
      for (let ci = 0; ci < st.monsters.length; ci += 1) {
        const cm = st.monsters[ci];
        if (cm && cm.alive && (cm.attackPhase === 'charge' || cm.attackPhase === 'telegraph')) {
          activeAttacks += 1;
        }
      }

      for (let i = st.monsters.length - 1; i >= 0; i -= 1) {
        const m = st.monsters[i];
        if (!m.alive) {
          st.monsters.splice(i, 1);
          continue;
        }
        if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dtReal);
        if (m.hitSquashTimer > 0) m.hitSquashTimer = Math.max(0, m.hitSquashTimer - dtReal);
        if (m.poisonTimer > 0) {
          m.poisonTimer = Math.max(0, m.poisonTimer - dtWorld);
          m.poisonTickTimer = (m.poisonTickTimer || 0) - dtWorld;
          if (m.poisonTickTimer <= 0) {
            m.poisonTickTimer = 0.7;
            const pDot = Math.max(4, Math.round((st.playerStats.atk || 18) * 0.25));
            m.hp = Math.max(0, m.hp - pDot);
            this.spawnFloatText(st, m.x, m.y - 18, `毒爆 -${pDot}`, '#7bdcb5', 12, false);
            if (m.hp <= 0) {
              this.handleMonsterKilled(st, m, false);
              st.monsters.splice(i, 1);
              continue;
            }
          }
        }
        if (m.freezeTimer > 0) {
          m.freezeTimer = Math.max(0, m.freezeTimer - dtWorld);
          continue;
        }
        if (m.entryPauseLeft > 0) {
          m.entryPauseLeft = Math.max(0, m.entryPauseLeft - dtWorld);
          m.animPhase += dtWorld * 3.5;
          continue;
        }

        m.elapsed += dtWorld;
        m.animPhase += dtWorld * (m.combatTier === 'heavy' ? 4.2 : 6.5);
        m.visualScaleX = 1.0;
        m.visualScaleY = 1.0;

        if (m.attackPhase === 'staggered') {
          m.attackTimer -= dtWorld;
          if (m.attackTimer <= 0) {
            m.attackPhase = 'advance';
            m.attackCooldown = 2.0;
          }
          continue;
        }

        const isFly = m.silhouetteType === 'bird' || m.silhouetteType === 'bifang';
        const tierType = m.combatTier || 'rusher';
        const z = typeof m.depthZ === 'number' ? m.depthZ : 0.45;
        const safeFloor = st.safeFloorY || (st.height - 40);
        const nearLineY = Math.min(st.height * 0.65, safeFloor - 132);
        const farLineY = st.height * (isFly ? 0.23 : 0.30);

        if (tierType === 'ranged') {
          const targetZ = m.targetDepthZ || 0.30;
          m.depthZ = z + (targetZ - z) * Math.min(1, dtWorld * 2.2);
          m.x += m.dir * m.speed * 0.55 * dtWorld;
          if (m.x < 42) { m.x = 42; m.dir = 1; }
          if (m.x > st.width - 42) { m.x = st.width - 42; m.dir = -1; }

          if (m.attackPhase === 'charge') {
            m.attackTimer -= dtWorld;
            m.visualScaleY = 1.12;
            m.visualScaleX = 0.94;
            if (m.attackTimer <= 0) {
              m.attackPhase = 'recoil';
              m.attackTimer = 0.22;
              m.attackCooldown = bal.isNewbieProtected ? 3.2 : 2.3;
              const hitDmg = Math.max(6, Math.round((st.playerMaxHp || 120) * (bal.minDmgRatio + (bal.maxDmgRatio - bal.minDmgRatio) * 0.45)));
              this.spawnEnemyProjectile(st, {
                type: m.projectileType || 'bone_arrow',
                startX: m.x,
                startY: m.y - 8,
                targetX: st.width * (0.36 + Math.random() * 0.28),
                targetY: Math.min(st.height * 0.76, safeFloor - 70),
                duration: bal.projectileFlightSec || 1.8,
                damage: hitDmg,
                sourceName: m.name
              });
            }
          } else if (m.attackPhase === 'recoil') {
            m.attackTimer -= dtWorld;
            m.visualScaleX = 1.15;
            m.visualScaleY = 0.88;
            if (m.attackTimer <= 0) {
              m.attackPhase = 'advance';
            }
          } else {
            m.attackCooldown = (m.attackCooldown !== undefined ? m.attackCooldown : 1.6) - dtWorld;
            if (m.attackCooldown <= 0 && activeAttacks < bal.maxConcurrentAttacks) {
              m.attackPhase = 'charge';
              m.attackTimer = 0.55;
              activeAttacks += 1;
            }
          }
        } else if (tierType === 'prey') {
          m.x += m.dir * m.speed * 0.72 * dtWorld;
          if (m.x < 42) { m.x = 42; m.dir = 1; }
          if (m.x > st.width - 42) { m.x = st.width - 42; m.dir = -1; }
          m.depthZ = Math.max(0.28, Math.min(0.68, z));
          m.depth = 1 - m.depthZ;
          m.perspectiveScale = Math.round((0.42 + m.depthZ * 0.92) * 1000) / 1000;
          m.y = farLineY + (nearLineY - farLineY) * ((m.depthZ - 0.22) / 0.68);
        } else {
          const ms = this.ensureMeleeMonsterRegistered(st, m, bal);
          if (ms && ms.phase === 'IDLE') {
            if (m.mountType === 'canopy') {
              const cx = typeof m.canopyAnchorX === 'number' ? m.canopyAnchorX : Math.round(st.width * 0.24);
              const cy = typeof m.canopyAnchorY === 'number' ? m.canopyAnchorY : Math.max(118, Math.round(st.height * 0.22));
              m.x = cx + Math.sin(m.animPhase * 0.55) * 6;
              m.y = cy + Math.cos(m.animPhase * 0.45) * 3;
              m.depthZ = 0.42;
              m.depth = 1 - m.depthZ;
              m.perspectiveScale = 0.78;
            } else if (tierType === 'heavy') {
              const zAdvance = (0.11 + (m.speedScale || 0.6) * 0.055) * dtWorld;
              m.depthZ = Math.min(0.88, z + zAdvance);
              m.x += m.dir * m.speed * 0.48 * dtWorld;
              if (m.x < 52) { m.x = 52; m.dir = 1; }
              if (m.x > st.width - 52) { m.x = st.width - 52; m.dir = -1; }
              m.stepShakeClock = (m.stepShakeClock || 0) + dtWorld;
              if (m.depthZ > 0.65 && m.stepShakeClock >= 0.72) {
                m.stepShakeClock = 0;
                st.microShakeTimer = 0.14;
                st.microShakeAmp = 1.5;
              }
              m.depthZ = Math.max(0.22, Math.min(0.90, m.depthZ));
              m.depth = 1 - m.depthZ;
              m.perspectiveScale = Math.round((0.42 + m.depthZ * 0.92) * 1000) / 1000;
              const gaitBob = Math.abs(Math.sin(m.animPhase)) * 5;
              m.y = farLineY + (nearLineY - farLineY) * ((m.depthZ - 0.22) / 0.68) - gaitBob;
              if (m.depthZ >= 0.86 && (m.attackCooldown || 0) <= 0) {
                ms.cooldownTimer = 0;
              }
            } else {
              const zRush = (0.16 + (m.speedScale || 0.6) * 0.08) * dtWorld;
              m.depthZ = Math.min(0.76, z + zRush);
              m.x += (m.dir * m.speed * 0.88 + Math.sin(m.animPhase * 1.4) * 38) * dtWorld;
              if (m.x < 42) { m.x = 42; m.dir = 1; }
              if (m.x > st.width - 42) { m.x = st.width - 42; m.dir = -1; }
              m.depthZ = Math.max(0.22, Math.min(0.90, m.depthZ));
              m.depth = 1 - m.depthZ;
              m.perspectiveScale = Math.round((0.42 + m.depthZ * 0.92) * 1000) / 1000;
              const gaitBob = isFly ? Math.sin(m.animPhase * 0.9) * 9 : 0;
              m.y = farLineY + (nearLineY - farLineY) * ((m.depthZ - 0.22) / 0.68) - gaitBob;
              if (m.depthZ >= 0.75 && (m.attackCooldown || 0) <= 0) {
                ms.cooldownTimer = 0;
              }
            }
            ms.anchorX = m.x;
            ms.anchorY = m.y;
          }
        }

        if (tierType === 'ranged') {
          m.depthZ = Math.max(0.22, Math.min(0.90, m.depthZ));
          m.depth = 1 - m.depthZ;
          m.perspectiveScale = Math.round((0.42 + m.depthZ * 0.92) * 1000) / 1000;
          const gaitBob = isFly ? Math.sin(m.animPhase * 0.9) * 9 : 0;
          m.y = farLineY + (nearLineY - farLineY) * ((m.depthZ - 0.22) / 0.68) - gaitBob;
        }

        const busyMelee = Boolean(m.meleePhase === 'WINDUP' || m.meleePhase === 'LUNGE' || m.meleePhase === 'RECOVERY');
        if (m.elapsed >= m.maxStaySec && m.attackPhase !== 'telegraph' && !busyMelee) {
          m.alive = false;
          if (st.meleeSystem) st.meleeSystem.monsters.delete(m.uid);
          st.monsters.splice(i, 1);
        }
      }

      this.stepMeleeAttackSystem(st, dtWorld, bal, rawDt);
      if (st.petrifySystem) {
        st.petrifySystem.update(rawDt);
      }
      if (st.paused || this.isConcluding) return;

      if (!st.isTowerMode && !st.isTutorial) {
        if (!st.bossSpawned && st.score >= (rules.bossSpawnScore || 150)) {
          const threeKingsDone = BossAI.hasDefeatedThreeKings(
            save.statsRecord.defeatedBossIds,
            save.statsRecord.bossesDefeated
          );
          if (
            threeKingsDone &&
            BossAI.shouldTriggerTaotie({
              actId: st.actCfg.id,
              difficulty: save.difficulty,
              score: st.score,
              defeatedBossIds: save.statsRecord.defeatedBossIds,
              bossesDefeatedCount: save.statsRecord.bossesDefeated
            })
          ) {
            this.summonWorldBoss(st);
          } else {
            this.summonActBoss(st);
          }
        } else if (
          !st.worldBossSpawned &&
          !(st.boss && st.boss.active) &&
          BossAI.shouldTriggerTaotie({
            actId: st.actCfg.id,
            difficulty: save.difficulty,
            score: st.score,
            defeatedBossIds: save.statsRecord.defeatedBossIds,
            bossesDefeatedCount: save.statsRecord.bossesDefeated
          })
        ) {
          this.summonWorldBoss(st);
        }
      }

      if (st.shenTelegraphCooldown > 0) {
        st.shenTelegraphCooldown = Math.max(0, st.shenTelegraphCooldown - dtReal);
      }
      if (st.boss && st.boss.active) {
        const prevBossPhase = st.boss.phase || '';
        const bossEvent = BossAI.updateBossAI(st.boss, dtWorld, {
          canvasWidth: st.width,
          canvasHeight: st.height,
          aimState: st.aim,
          playerStats: st.playerStats,
          playerHitboxWidth: st.playerHitbox ? st.playerHitbox.w : 56
        });
        st.frostTelegraphs = Array.isArray(st.boss.pendingFrostTrajectories) ? st.boss.pendingFrostTrajectories : [];

        if (
          st.boss.phase === 'telegraph'
          && prevBossPhase !== 'telegraph'
          && (st.shenTelegraphCooldown || 0) <= 0
          && portraitSystem
          && typeof portraitSystem.triggerGuideCombatWhisper === 'function'
        ) {
          st.shenTelegraphCooldown = 4.5;
          portraitSystem.triggerGuideCombatWhisper(
            'boss_telegraph',
            `【${st.boss.name}】蓄力大招！速射红圈破招！`,
            1.5
          );
        }
        st.lastBossPhase = st.boss.phase || '';

        if (bossEvent.windImpulse !== null) {
          st.env.windForce = Math.round(bossEvent.windImpulse * 100) / 100;
        }
        if (bossEvent.stepShake) {
          st.microShakeTimer = 0.14;
          st.microShakeAmp = 1.8;
        }
        if (Array.isArray(bossEvent.spawnProjectiles) && bossEvent.spawnProjectiles.length > 0) {
          const bossBal = st.combatBalance || {}, bossProjDmg = Math.max(10, Math.round((st.playerMaxHp || 120) * (bossBal.minDmgRatio || 0.12)));
          for (let bpi = 0; bpi < bossEvent.spawnProjectiles.length; bpi += 1) {
            const sp = bossEvent.spawnProjectiles[bpi], sc = (typeof sp.speedScale === 'number' && sp.speedScale > 0) ? sp.speedScale : 1;
            const dur = Math.round((((bossBal.projectileFlightSec || 1.8) * (sp.type === 'ice_feather' ? 1.05 : 1)) / sc) * 100) / 100;
            this.spawnEnemyProjectile(st, { type: sp.type || 'flying_stone', startX: sp.startX, startY: sp.startY, targetX: sp.targetX, targetY: sp.targetY, duration: dur, speedScale: sc, hp: sp.hp || 1, destructible: sp.destructible !== undefined ? sp.destructible : (sp.type === 'frost_orb'), qiReward: sp.qiReward || (sp.type === 'frost_orb' ? 12 : 0), damage: bossProjDmg, sourceName: sp.sourceName || st.boss.name });
          }
        }
        if (bossEvent.spawnBoneCage) {
          st.playerBoneCage = { active: true, hp: 3, maxHp: 3 };
        }
        if (bossEvent.evadeTriggered) {
          this.spawnFloatText(st, st.boss.x, st.boss.y - 45, '侧滚闪避！', '#ffd166', 15, true);
        }
        if (bossEvent.eventBanner) {
          st.bannerText = bossEvent.eventBanner;
          st.bannerTimer = 2.8;
        }
        if (bossEvent.counterAttackTriggered) {
          if (st.playerInvulnTimer > 0) {
            this.spawnFloatText(st, st.width * 0.5, st.height * 0.42, '金身护体 · 免疫反击！', '#ffe680', 17, true);
          } else {
            const bossDmg = (st.boss.id === 'taotie_world_boss' || st.boss.id === 'chaos_devourer_beast') ? 46 : 34;
            this.applyPlayerDamage(st, bossDmg, 0, {
              sourceName: st.boss.name,
              hitFxType: bossEvent.hitFxType || 'rock_crack',
              isMelee: bossEvent.hitFxType === 'bear_claw' || bossEvent.hitFxType === 'wolf_fang',
              isElemental: bossEvent.hitFxType === 'frost_crack',
              isMixedLightningPhys: Boolean(bossEvent.isMixedLightningPhys),
              applyChill: bossEvent.hitFxType === 'frost_crack',
              applySluggish: bossEvent.hitFxType === 'rock_crack',
              isBossFullUltimate: Boolean(bossEvent.isFullUltimate),
              interruptStreak: true
            });
            if (st.paused || this.isConcluding) return;
          }
        }

        if (st.boss && st.boss.active && st.boss.burnTimer > 0) {
          st.boss.burnTimer = Math.max(0, st.boss.burnTimer - dtWorld);
          st.boss.burnTickTimer -= dtWorld;
          if (st.boss.burnTickTimer <= 0) {
            st.boss.burnTickTimer = 0.5;
            const burnDmg = Math.max(6, Math.round(st.boss.burnTickDmg || 10));
            const burnRes = BossAI.applyBossHit(st.boss, burnDmg, false);
            this.spawnBurstParticles(st, st.boss.x, st.boss.y - 12, '#ff9430', 6);
            this.spawnFloatText(st, st.boss.x + 18, st.boss.y - 24, `灼烧 -${burnDmg}`, '#ffaa44', 14, false);
            if (burnRes.defeated) {
              this.handleBossDefeated(st);
            }
          }
        }
      }

      Ballistics.stepArrows(st.pools.arrowPool, rawDt * timeScale, this._landedScratch, st.boss, st);
      for (let i = 0; i < this._landedScratch.length; i += 1) {
        const imp = this._landedScratch[i];
        // 可射碎的白骨牢笼优先受击（三箭破笼）
        if (st.playerBoneCage && st.playerBoneCage.active && st.playerBoneCage.hp > 0) {
          const cageX = st.playerPosX || (st.width * 0.5);
          const cageY = (st.bowY || ((st.safeFloorY || (st.height - 40)) - 76)) - 18;
          if (Math.hypot((imp.x || 0) - cageX, (imp.y || 0) - cageY) <= 95) {
            st.playerBoneCage.hp -= 1;
            this.spawnBurstParticles(st, cageX, cageY, '#FAF6EA', 8);
            if (st.playerBoneCage.hp <= 0) {
              st.playerBoneCage.active = false;
              this.spawnFloatText(st, cageX, cageY - 24, '白骨牢笼粉碎！', '#7EE8C2', 15, true);
            }
            continue;
          }
        }
        // 第四幕第5关：射击点亮四象镇魔柱
        if (Array.isArray(st.chaosFourSeals)) {
          for (let si = 0; si < st.chaosFourSeals.length; si += 1) {
            const seal = st.chaosFourSeals[si];
            if (seal && !seal.lit && Math.hypot((imp.x || 0) - seal.x, (imp.y || 0) - seal.y) <= 42) {
              seal.lit = true;
              AudioManager.play('seal_stamp');
              this.spawnFloatText(st, seal.x, seal.y - 24, `点亮【${seal.shortName}镇魔柱】！`, '#FFD86B', 14, true);
            }
          }
        }
        this.handleSingleArrowImpact(st, imp);
      }

      const parts = st.pools.particlePool.getActiveList();
      for (let i = parts.length - 1; i >= 0; i -= 1) {
        const p = parts[i];
        p.life += dtReal;
        p.x += p.vx * dtReal;
        p.y += p.vy * dtReal;
        p.vy += 120 * dtReal;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (p.life >= p.maxLife) {
          st.pools.particlePool.releaseAt(i);
        }
      }

      const texts = st.pools.floatTextPool.getActiveList();
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const ft = texts[i];
        ft.life += dtReal;
        ft.y += ft.vy * dtReal;
        if (ft.life >= ft.maxLife) {
          st.pools.floatTextPool.releaseAt(i);
        }
      }

      if (st.isGodBowPrologue) {
        if (st.prologueTransitionTimer > 0) {
          st.prologueTransitionTimer = Math.max(0, st.prologueTransitionTimer - dtReal);
          if (st.prologueTransitionTimer <= 0) {
            this.startAct('forest_mist', { stageLevel: 1, isFirstShotTutorial: false, isGodBowPrologue: false });
            if (this.combat) {
              this.combat.bannerText = '神弓残魂归位！正式踏入第一境·第1关，集齐兽魂重铸神威！';
              this.combat.bannerTimer = 4.2;
            }
            return;
          }
        } else if (st.godBowPrologue && st.godBowPrologue.active) {
          st.godBowPrologue.update(dtReal, {
            onSpawnClimaxBear: (bearMeta) => this.spawnPrologueClimaxBear(st, bearMeta),
            onLootBeamBurst: (beams) => this.triggerPrologueTripleBeams(st, beams),
            onTrialComplete: (payload) => this.completePrologueHandoff(st, payload)
          });
          if (st.godBowPrologue && st.godBowPrologue.bannerText) {
            st.bannerText = st.godBowPrologue.bannerText;
            st.bannerTimer = 5.0;
          }
        }
      } else if (st.isTutorial) {
        if ((st.killsCount || 0) >= 1) {
          st.bannerText = '【初猎引导 3/3】击杀爆装！继续试射或点左上「返营」回营披挂';
        } else if ((st.arrowsFired || 0) >= 1) {
          st.bannerText = '【初猎引导 2/3】点按右下「凝神屏息」缓时稳箭，击杀精怪爆装！';
        } else {
          st.bannerText = '【初猎引导 1/3】按住屏幕拖动瞄准猎物，松手放箭！';
        }
        st.bannerTimer = 5.0;
      } else if (st.bannerTimer > 0) {
        st.bannerTimer = Math.max(0, st.bannerTimer - dtReal);
        if (st.bannerTimer <= 0) {
          st.bannerText = '';
        }
      }

      if (!st.isTowerMode && !st.isGodBowPrologue && st.timeLeft <= 0) {
        this.concludeRound();
        return;
      }

      if (!st.infiniteBaseArrows && !st.normalArrowsInfinite && st.arrowsLeft <= 0 && st.pools.arrowPool.activeCount() === 0 && !st.paused) {
        if (st.boss && st.boss.active && this.getBossSupplyRemaining(st) > 0) {
          st.paused = true;
          st.aim.isAiming = false;
          st.desperateModal = {
            visible: true,
            reason: 'arrows_empty',
            selectedPrescription: 'quiver_pierce'
          };
          return;
        }
        if (AdGuard.isUsingFreeHeroAssist()) {
          const remainNow = AdGuard.getRemainingFreeAssists(save);
          if (remainNow > 0) {
            this.requestAssistRefill();
          } else {
            const maxCnt = ReleaseConfig.DAILY_FREE_ASSIST_MAX || 3;
            this.triggerHeroAssistBanner('lu_qingzhou', '箭囊已空，今日侠客援手已尽，先行收队归村！', `今日剩余免费援助 0/${maxCnt} 次`);
            this.concludeRound();
          }
        } else {
          st.paused = true;
          st.aim.isAiming = false;
          this.outOfArrowsPrompt = true;
        }
      }
    },

    pushScreenFx(st, fxType) {
      if (!st || !fxType) return;
      if (!Array.isArray(st.screenFxList)) st.screenFxList = [];
      const durMap = {
        bear_claw: 1.1,
        wolf_fang: 0.78,
        frost_crack: 1.35,
        poison_splat: 1.35,
        rock_crack: 1.05
      };
      const dur = durMap[fxType] || 0.9;
      st.screenFxList.push({ type: fxType, timer: dur, duration: dur, seed: Math.random() });
      if (st.screenFxList.length > 6) {
        st.screenFxList.shift();
      }
      if (fxType === 'bear_claw') {
        st.microShakeTimer = 0.28;
        st.microShakeAmp = 8.0;
        if (st.aim && st.aim.isAiming) {
          st.aim.crosshairX = Math.max(24, Math.min(st.width - 24, st.aim.crosshairX + (Math.random() < 0.5 ? -18 : 18)));
        }
      } else if (fxType === 'rock_crack') {
        st.microShakeTimer = 0.34;
        st.microShakeAmp = 10.0;
      } else if (fxType === 'wolf_fang') {
        st.microShakeTimer = 0.18;
        st.microShakeAmp = 4.0;
      }
    },

    spawnEnemyProjectile(st, spec) {
      if (!st || !spec) return null;
      const type = spec.type || 'bone_arrow';
      const metaMap = {
        bone_arrow: { radius: 13, hitFxType: 'wolf_fang', arcHeight: 16, spiralAmp: 0, spinSpeed: 6.5 },
        flying_stone: { radius: 16, hitFxType: 'rock_crack', arcHeight: 42, spiralAmp: 0, spinSpeed: 8.5 },
        frost_orb: { radius: 15, hitFxType: 'frost_crack', arcHeight: 12, spiralAmp: 22, spinSpeed: 5.5 },
        ice_feather: { radius: 13, hitFxType: 'frost_crack', arcHeight: 10, spiralAmp: 8, spinSpeed: 9.0 },
        poison_sac: { radius: 16, hitFxType: 'poison_splat', arcHeight: 54, spiralAmp: 0, spinSpeed: 4.5 },
        nether_fireball: { radius: 16, hitFxType: 'rock_crack', arcHeight: 20, spiralAmp: 14, spinSpeed: 7.0 }
      };
      const meta = metaMap[type] || metaMap.bone_arrow;
      const pr = {
        id: `ep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        active: true,
        isStereo: true,
        type,
        sourceName: spec.sourceName || '山海精怪',
        startX: Number(spec.startX) || st.width * 0.5,
        startY: Number(spec.startY) || st.height * 0.32,
        targetX: Number(spec.targetX) || st.width * 0.5,
        targetY: Number(spec.targetY) || st.height * 0.72,
        x: Number(spec.startX) || st.width * 0.5,
        y: Number(spec.startY) || st.height * 0.32,
        depthZ: 0.25,
        scale: 0.42,
        rot: 0,
        elapsed: 0,
        duration: Math.max(0.7, Number(spec.duration) || 1.8),
        speedScale: (typeof spec.speedScale === 'number' && spec.speedScale > 0) ? spec.speedScale : 1.0,
        hp: Math.max(1, Math.floor(Number(spec.hp) || 1)),
        maxHp: Math.max(1, Math.floor(Number(spec.hp) || 1)),
        destructible: spec.destructible !== undefined ? Boolean(spec.destructible) : (type === 'frost_orb'),
        qiReward: Math.max(0, Math.floor(Number(spec.qiReward !== undefined ? spec.qiReward : (type === 'frost_orb' ? 12 : 0)) || 0)),
        radius: meta.radius,
        hitFxType: meta.hitFxType,
        arcHeight: meta.arcHeight,
        spiralAmp: meta.spiralAmp,
        spinSpeed: meta.spinSpeed,
        damage: Math.max(5, Math.round(Number(spec.damage) || 12)),
        frozenTimer: 0
      };
      st.enemyProjectiles.push(pr);
      return pr;
    },

    applyPlayerDamage(st, damage, timePenaltySec, opts) {
      if (!st) return { survived: false, shieldTriggered: false };
      if (st.playerInvulnTimer > 0) {
        this.spawnFloatText(st, st.width * 0.5, st.height * 0.44, '无敌护体 · 免疫伤害！', '#ffe680', 15, true);
        return { survived: true, invulnerable: true };
      }
      const o = opts || {};
      const sourceName = o.sourceName || (st.boss && st.boss.active ? st.boss.name : '精怪袭击');
      const martialProfile = (st.playerStats && st.playerStats.martialProfile) || {};

      // 凌波微步常驻自动残影闪避（15%~45%，零受击硬直锁定）
      const passiveDodge = Number(martialProfile.passiveDodgeChance) || 0;
      const totalDodgePct = Math.min(45, Math.max(Math.round(passiveDodge * 100), Number(st.playerStats && st.playerStats.dodgePct) || 0));
      if (totalDodgePct > 0 && Math.random() * 100 < totalDodgePct) {
        AudioManager.play('bow_draw');
        this.spawnFloatText(st, st.width * 0.5, st.height * 0.44, '凌波微步 · 残影闪避！', '#7bdcb5', 16, true);
        return { survived: true, dodged: true };
      }

      let defMult;
      if (o.isMixedLightningPhys) {
        const lEff = (st.playerStats && st.playerStats.fourResists && st.playerStats.fourResists.lightning)
          ? st.playerStats.fourResists.lightning.effective
          : 0;
        const lMult = Math.max(0.05, Math.min(2.0, 1 - (lEff / 100)));
        const pMult = (st.playerStats && typeof st.playerStats.physDamageMult === 'number') ? st.playerStats.physDamageMult : 1.0;
        defMult = (lMult + pMult) * 0.5; // 50% 闪电 + 50% 物理混合横扫
      } else if (o.isElemental) {
        defMult = (st.playerStats && typeof st.playerStats.resistDamageMult === 'number') ? st.playerStats.resistDamageMult : 1.0;
      } else {
        defMult = (st.playerStats && typeof st.playerStats.physDamageMult === 'number') ? st.playerStats.physDamageMult : 1.0;
      }
      let dmg = Math.max(1, Math.round((Number(damage) || 0) * defMult));
      if (!o.isElemental && (Number(st.playerStats && st.playerStats.flatPhysReduction) || 0) > 0) {
        dmg = Math.max(1, dmg - Number(st.playerStats.flatPhysReduction));
      }
      if ((st.shennongDrTimer || 0) > 0) {
        dmg = Math.max(1, Math.round(dmg * 0.70));
      }
      if ((o.applyChill || o.elementType === 'ice') && (Number(st.playerStats && st.playerStats.coldAbsorbPct) || 0) > 0) {
        const absAmt = Math.round(dmg * (Number(st.playerStats.coldAbsorbPct) / 100));
        dmg = Math.max(1, dmg - absAmt);
        st.playerHp = Math.min(Number(st.playerMaxHp) || 120, (st.playerHp || 0) + Math.max(1, Math.floor(absAmt * 0.5)));
      }

      const maxHp = Math.max(120, Number(st.playerMaxHp) || 120);
      if (!o.isBossFullUltimate) {
        const meltCap = Math.max(1, Math.floor(maxHp * 0.45));
        if (dmg > meltCap) {
          dmg = meltCap;
        }
      }
      if (portraitSystem && typeof portraitSystem.triggerHeroGrit === 'function') {
        portraitSystem.triggerHeroGrit(0.80);
      }

      if (st.telemetry && st.telemetry.damageSources) {
        st.telemetry.damageSources[sourceName] = (st.telemetry.damageSources[sourceName] || 0) + 1;
      }

      if (st.warSoul && st.warSoul.active && st.warSoul.hp > 0) {
        const tanked = Math.min(st.warSoul.hp, dmg);
        st.warSoul.hp = Math.max(0, st.warSoul.hp - tanked);
        dmg -= tanked;
        this.spawnBurstParticles(st, st.warSoul.x, st.warSoul.y - 24, '#ffd84d', 10);
        this.spawnFloatText(st, st.warSoul.x, st.warSoul.y - 52, `山海战魂硬扛 -${tanked}`, '#ffd84d', 15, true);
        if (st.warSoul.hp <= 0) {
          st.warSoul.active = false;
        }
        if (dmg <= 0) {
          return { survived: true, absorbedByWarSoul: true };
        }
      }

      if (st.playerShieldHp > 0 && dmg > 0) {
        const shAbs = Math.min(st.playerShieldHp, dmg);
        st.playerShieldHp = Math.max(0, st.playerShieldHp - shAbs);
        dmg -= shAbs;
        if (dmg <= 0) {
          this.spawnFloatText(st, st.width * 0.5, st.height * 0.46, '丹田护盾格挡！', '#7ef5dd', 15, true);
          return { survived: true, absorbedByShield: true };
        }
      }

      const scaledTimePenalty = timePenaltySec > 0
        ? Math.round(timePenaltySec * defMult * 10) / 10
        : 0;
      const effects = (st.playerStats && st.playerStats.legendaryEffects) || {};

      if (st.boss && st.boss.active && st.playerHp - dmg <= 0 && effects.qingqiu_death_defy && !st.nineTailShieldUsed) {
        st.nineTailShieldUsed = true;
        st.playerHp = Math.max(20, Math.round(maxHp * 0.25));
        st.playerInvulnTimer = 1.5;
        st.nineTailSlowTimer = 3.0;
        AudioManager.play('sky_beam');
        PlatformAdapter.vibrateShort('heavy');
        this.triggerBeamShake(0.12, 3.6);
        st.bannerText = '青丘九尾佩护主！抵挡致命一击，触发3秒凝神缓时！';
        st.bannerTimer = 3.2;
        this.spawnFloatText(st, st.width * 0.5, st.height * 0.40, '九尾护主 · 凝神缓时3秒！', '#D49B38', 18, true);
        return { survived: true, shieldTriggered: true };
      }

      if (o.hitFxType) {
        this.pushScreenFx(st, o.hitFxType);
      }
      if (o.applyChill) {
        if (st.playerStats && st.playerStats.cannotBeFrozen) {
          this.spawnFloatText(st, st.width * 0.5, st.height * 0.46, '寒鸦护体 · 免疫冰冻！', '#70d6ff', 14, true);
        } else {
          const chillMult = (st.playerStats && Number(st.playerStats.chillDurationMult)) || 1.0;
          st.chillSlowTimer = Math.max(st.chillSlowTimer || 0, 3.5 * chillMult);
        }
      }
      if (o.applyPoison) {
        const pRed = 1 - ((Number(st.playerStats && st.playerStats.poisonLengthReducePct) || 0) / 100);
        st.poisonTimer = Math.max(st.poisonTimer || 0, Math.max(0.8, 4.0 * pRed));
        st.poisonTickTimer = 1.0;
      }
      if (o.applySluggish) {
        st.sluggishTimer = Math.max(st.sluggishTimer || 0, 1.6);
      }

      const hadStreakBuff = Boolean(
        (st.perfectReloadBuffShots || 0) > 0 || (st.tripleVolleyTimer || 0) > 0
      );
      if (o.isBossFullUltimate || o.interruptStreak) {
        st.aim.isAiming = false;
        st.aim.drawElapsed = 0;
        st.aim.chargeRatio = 0;
        st.perfectReloadBuffShots = 0;
        st.holdAutoFireTimer = 0;
        st.tripleVolleyTimer = 0;
      }
      const rawNextHp = st.playerHp - dmg;
      if (st.godBowPrologue && st.godBowPrologue.active) {
        st.playerHp = st.godBowPrologue.clampTrialPlayerHp(rawNextHp, maxHp);
      } else if (st.isGodBowPrologue && st.prologueTransitionTimer > 0) {
        st.playerHp = Math.max(Math.ceil(maxHp * 0.25), rawNextHp);
      } else {
        st.playerHp = Math.max(0, rawNextHp);
      }
      if (scaledTimePenalty > 0) {
        st.timeLeft = Math.max(0, st.timeLeft - scaledTimePenalty);
      }
      PlatformAdapter.vibrateShort('heavy');
      AudioManager.play('boss_roar');
      this.triggerShake(o.hitFxType === 'rock_crack' ? 0.36 : 0.26);
      DiabloVfx.getShared().triggerImpactFlash(o.isBossFullUltimate ? 0.30 : 0.22);
      const lossLine = scaledTimePenalty > 0
        ? `${sourceName}重击 气血-${dmg} 余时-${scaledTimePenalty.toFixed(1)}秒`
        : ((o.interruptStreak && hadStreakBuff)
          ? `${sourceName}反击 气血-${dmg} · 连珠中断`
          : `${sourceName}袭击 气血-${dmg}`);
      this.spawnFloatText(st, st.width * 0.5, st.height * 0.42, lossLine, '#ff6b57', 16, true);

      if (
        !st.shenLowHpWhispered
        && st.playerHp > 0
        && (st.playerHp / maxHp) < 0.30
        && portraitSystem
        && typeof portraitSystem.triggerGuideCombatWhisper === 'function'
      ) {
        st.shenLowHpWhispered = true;
        portraitSystem.triggerGuideCombatWhisper(
          'low_hp',
          '气血跌破三成！速用凝神缓时避其锋芒！',
          1.5
        );
      }

      const d2mPct = Number(st.playerStats && st.playerStats.damageToManaPct) || 0;
      if (d2mPct > 0 && dmg > 0) {
        const addQi = Math.max(1, Math.round(dmg * (d2mPct / 100)));
        st.qi = Math.min((st.playerStats && st.playerStats.qiCap) || 100, (st.qi || 0) + addQi);
      }
      if (effects.kui_ox_drum_shock && Math.random() < 0.20 && Array.isArray(st.monsters)) {
        for (let ki = 0; ki < st.monsters.length; ki += 1) {
          const km = st.monsters[ki];
          if (km && km.alive) {
            const cut = Math.max(1, Math.round(km.hp * 0.15));
            km.hp = Math.max(1, km.hp - cut);
            km.hitFlashTimer = 0.08;
          }
        }
        this.spawnFloatText(st, st.width * 0.5, st.height * 0.38, '夔鼓震雷 · 群怪削血！', '#38E065', 16, true);
      }
      if (st.playerHp > 0 && (st.playerHp / maxHp) < 0.35 && (st.shennongWardCooldown || 0) <= 0) {
        if (effects.shennong_herbal_ward) {
          const wHeal = Math.max(1, Math.round(maxHp * 0.45));
          st.playerHp = Math.min(maxHp, st.playerHp + wHeal);
          st.poisonTimer = 0;
          st.chillSlowTimer = 0;
          st.shennongDrTimer = 1.5;
          st.shennongWardCooldown = 15.0;
          st.shennongWardMaxCd = 15.0;
          this.spawnFloatText(st, st.width * 0.5, st.height * 0.36, `神农护体！气血+${wHeal} 驱散冰毒`, '#38E065', 17, true);
        } else if ((Number(st.playerStats && st.playerStats.lowHpHitHealFlat) || 0) > 0) {
          const fHeal = Math.max(1, Math.round(Number(st.playerStats.lowHpHitHealFlat)));
          st.playerHp = Math.min(maxHp, st.playerHp + fHeal);
          st.shennongWardCooldown = 15.0;
          st.shennongWardMaxCd = 15.0;
          this.spawnFloatText(st, st.width * 0.5, st.height * 0.36, `残血回生 +${fHeal}`, '#7EE8C2', 15, true);
        }
      }

      if (st.playerHp <= 0) {
        if (st.isTowerMode && st.tower && !st.tower.p2ReviveUsed) {
          st.paused = true;
          st.aim.isAiming = false;
          st.desperateModal = {
            visible: true,
            reason: 'tower_p2_revive'
          };
          return { survived: false, desperateOpened: true };
        }
        if (st.boss && st.boss.active && this.getBossSupplyRemaining(st) > 0) {
          st.paused = true;
          st.aim.isAiming = false;
          const bossLow = Boolean(st.boss && st.boss.hp <= st.boss.maxHp * 0.38);
          st.desperateModal = {
            visible: true,
            reason: 'hp_zero',
            selectedPrescription: bossLow ? 'boss_finisher' : 'survive_bell'
          };
          return { survived: false, desperateOpened: true };
        }
        showToast('气血耗尽，暂且撤回营地整备！');
        this.concludeRound();
        return { survived: false, concluded: true };
      }
      return { survived: true, shieldTriggered: false, finalDamage: dmg };
    },

    renderMeleeOverlay(ctx) {
      const st = this.combat;
      if (!st || !st.meleeSystem || !ctx) return 0;
      return st.meleeSystem.renderMeleeOverlay(ctx);
    },

    renderWorld(ctx, renderOpts) {
      const st = this.combat;
      if (!st || !ctx) return;
      const canvasNode = getCanvas();
      const bossActive = Boolean(st.boss && st.boss.active);
      const hudLayout = this.syncCombatHudMetrics(st);

      const vfx = DiabloVfx.getShared({ width: st.width, height: st.height });
      const rawStep = this._lastRawDt > 0 ? this._lastRawDt : 0.016;
      const worldStep = typeof this._lastWorldDt === 'number' ? this._lastWorldDt : rawStep;
      vfx.stepCamera(rawStep);

      ctx.save();
      if (st.hitStopScalePulse > 0) {
        const pulseP = Math.max(0, Math.min(1, st.hitStopScalePulse / 0.085));
        const zoom = 1 + 0.03 * pulseP;
        ctx.translate(st.width * 0.5, st.height * 0.5);
        ctx.scale(zoom, zoom);
        ctx.translate(-st.width * 0.5, -st.height * 0.5);
      }
      if (vfx.shakeX !== 0 || vfx.shakeY !== 0 || vfx.shakeRot !== 0) {
        ctx.translate(vfx.shakeX, vfx.shakeY);
        if (Math.abs(vfx.shakeRot) > 0.0002) {
          ctx.translate(st.width * 0.5, st.height * 0.5);
          ctx.rotate(vfx.shakeRot);
          ctx.translate(-st.width * 0.5, -st.height * 0.5);
        }
      }

      HuntingRenderer.renderSceneBackground(ctx, st.actCfg, st.env, st.width, st.height, canvasNode, st.aim, st.pools.ambientPool);
      HuntingRenderer.renderWindVane(ctx, st.env.windForce, st.width, hudLayout.windVaneY);
      vfx.renderDecals(ctx, worldStep);
      HuntingRenderer.renderTowerBattleOverlays(ctx, st, canvasNode, st.env.clock);
      if (typeof HuntingRenderer.renderFrostTelegraphs === 'function') {
        HuntingRenderer.renderFrostTelegraphs(ctx, st.frostTelegraphs, st.env.clock);
      }
      if (typeof HuntingRenderer.renderPlayerMoveCircle === 'function') {
        HuntingRenderer.renderPlayerMoveCircle(ctx, st, st.env.clock);
      }

      st.monsters.sort((a, b) => (a.depthZ || 0.4) - (b.depthZ || 0.4));
      for (let i = 0; i < st.monsters.length; i += 1) {
        HuntingRenderer.renderMonsterEntity(ctx, st.monsters[i], st.playerStats, canvasNode, st.env.clock);
      }
      if (bossActive) {
        HuntingRenderer.renderBossEntity(ctx, st.boss, st.playerStats, canvasNode, st.env.clock);
      }
      if (st.tower && st.tower.cloneBoss && st.tower.cloneBoss.active) {
        HuntingRenderer.renderBossEntity(ctx, st.tower.cloneBoss, st.playerStats, canvasNode, st.env.clock);
      }
      if (st.petrifySystem) {
        st.petrifySystem.render(ctx);
      }
      if (typeof HuntingRenderer.renderStereoProjectiles === 'function') {
        HuntingRenderer.renderStereoProjectiles(ctx, st.enemyProjectiles, st.env.clock);
      }
      if (typeof HuntingRenderer.renderWarSoulAndSkillVfx === 'function') HuntingRenderer.renderWarSoulAndSkillVfx(ctx, st, st.env.clock);

      const themeKey = (st.actCfg && (st.actCfg.parallaxTheme || st.actCfg.id)) || '';
      const ambientDarkAlpha = (themeKey === 'tower_throne' || themeKey === 'tower')
        ? 0.34
        : ((themeKey === 'shennong_gorge' || themeKey === 'act3') ? 0.28 : (bossActive ? 0.22 : 0));
      const bossHeroMode = Boolean(
        bossActive && (
          (st.boss && (st.boss.id === 'boss_huodou_flame' || st.boss.id === 'boss_taotie' || st.boss.phase === 'attack' || st.boss.phase === 'telegraph'))
          || (st.tower && st.tower.cloneBoss && st.tower.cloneBoss.active)
        )
      );
      vfx.updateAndRender(ctx, rawStep, ambientDarkAlpha, bossHeroMode);
      if (typeof HuntingRenderer.renderProjectileInterceptRings === 'function') {
        HuntingRenderer.renderProjectileInterceptRings(ctx, st.enemyProjectiles);
      }
      if (typeof HuntingRenderer.renderPlayerMeleeSlash === 'function') {
        HuntingRenderer.renderPlayerMeleeSlash(ctx, st, st.env.clock);
      }
      HuntingRenderer.renderForegroundCombat(ctx, st, st.width, st.height, canvasNode);
      if (typeof HuntingRenderer.renderScreenHitEffects === 'function') {
        HuntingRenderer.renderScreenHitEffects(ctx, st.screenFxList, st.width, st.height, st);
      }
      if (!(renderOpts && renderOpts.deferMeleeOverlay)) {
        this.renderMeleeOverlay(ctx);
      }
      ctx.restore();
    },

    isMeleeManagedMonster(m) {
      if (!m || !m.alive) return false;
      if (m.mountType === 'canopy') return true;
      const t = m.combatTier || 'rusher';
      return t === 'heavy' || t === 'rusher';
    },

    ensureMeleeMonsterRegistered(st, m, bal) {
      if (!st || !m || !this.isMeleeManagedMonster(m)) return null;
      if (!st.meleeSystem) {
        st.meleeSystem = new MeleeAttackVfxSystem({ width: st.width, height: st.height });
      }
      let ms = st.meleeSystem.monsters.get(m.uid);
      if (!ms) {
        const mountType = m.mountType === 'canopy' ? 'canopy' : 'ground';
        const b = bal || st.combatBalance || { minDmgRatio: 0.08, maxDmgRatio: 0.16 };
        const dmgRatio = m.combatTier === 'heavy' ? b.maxDmgRatio : ((b.minDmgRatio + b.maxDmgRatio) * 0.55);
        const meleeDmg = typeof m.meleeDamage === 'number' && m.meleeDamage > 0
          ? m.meleeDamage
          : Math.max(m.combatTier === 'heavy' ? 10 : 8, Math.round((st.playerMaxHp || 120) * dmgRatio));
        const initCd = typeof m.attackCooldown === 'number'
          ? Math.max(0, m.attackCooldown)
          : (mountType === 'canopy' ? 0.9 : 0.75);
        ms = st.meleeSystem.registerMonster({
          id: m.uid,
          name: m.name,
          mountType,
          x: m.x,
          y: m.y,
          initialCooldownSec: initCd,
          damage: meleeDmg
        });
        if (m.attackPhase === 'telegraph') {
          ms.phase = 'WINDUP';
          ms.phaseTimer = 0;
          ms.weakspotOpen = true;
          ms.warningText = mountType === 'canopy' ? '飞扑！' : '重拍！';
        } else if (m.attackPhase === 'staggered') {
          ms.phase = 'STUNNED';
          ms.phaseTimer = Math.max(0.1, Number(m.attackTimer) || 1.1);
          ms.weakspotOpen = false;
        }
      }
      return ms;
    },

    stepMeleeAttackSystem(st, dtWorld, bal, dtRaw) {
      if (!st) return;
      const rawStep = typeof dtRaw === 'number' ? dtRaw : dtWorld;
      if (!st.meleeSystem) {
        st.meleeSystem = new MeleeAttackVfxSystem({ width: st.width, height: st.height });
      }
      const sys = st.meleeSystem;
      sys.viewport = { width: st.width, height: st.height };

      const aliveByUid = {};
      let meleeAliveCount = 0;
      for (let i = 0; i < st.monsters.length; i += 1) {
        const m = st.monsters[i];
        if (!m || !m.alive) continue;
        aliveByUid[m.uid] = m;
        if (this.isMeleeManagedMonster(m)) {
          meleeAliveCount += 1;
          const ms = this.ensureMeleeMonsterRegistered(st, m, bal);
          if (ms && (m.entryPauseLeft > 0 || m.freezeTimer > 0) && ms.phase === 'IDLE') {
            ms.cooldownTimer = Math.max(ms.cooldownTimer, 0.25);
          }
        }
      }

      let prunedAny = false;
      for (const uid of Array.from(sys.monsters.keys())) {
        if (!aliveByUid[uid]) {
          sys.monsters.delete(uid);
          prunedAny = true;
        }
      }
      if (prunedAny || meleeAliveCount <= 1) {
        let anyActiveSwing = false;
        for (const msCheck of sys.monsters.values()) {
          if (msCheck.phase === 'WINDUP' || msCheck.phase === 'LUNGE') {
            anyActiveSwing = true;
            break;
          }
        }
        if (!anyActiveSwing) {
          sys.globalStaggerLockSec = 0;
        }
      }

      if (st.playerInvulnTimer > 0) {
        sys.playerIframeSec = Math.max(sys.playerIframeSec, st.playerInvulnTimer);
      } else if (st._prevInvulnTimer > 0 && st.playerInvulnTimer <= 0) {
        sys.playerIframeSec = 0;
      }

      sys.update(dtWorld, (dmgEvt) => {
        const attacker = aliveByUid[dmgEvt.monsterId] || null;
        const res = this.applyPlayerDamage(st, dmgEvt.damage, 0, {
          sourceName: attacker ? attacker.name : '山海凶兽',
          hitFxType: (attacker && attacker.hitFxType) || 'bear_claw',
          isMelee: true,
          applySluggish: Boolean(attacker && attacker.hitFxType === 'rock_crack')
        });
        if (res && !res.invulnerable) {
          st.playerInvulnTimer = Math.max(st.playerInvulnTimer || 0, sys.playerIframeSec || 0.65);
        }
        if (attacker && attacker.combatTier === 'heavy') {
          attacker.depthZ = Math.max(0.56, (attacker.depthZ || 0.86) - 0.14);
        }
      }, {
        onImpactClaw: (_monster, info) => {
          const hitSec = (info && info.hitStopSec) || 0.045;
          this.triggerUnifiedHitStop(st, hitSec * 1000);
          DiabloVfx.getShared().addTrauma(0.42);
        }
      }, rawStep);

      st.meleeStatusLabel = sys.playerStatusLabel || '状态安宁';
      if (sys.shakeTimerSec > 0) {
        st.microShakeTimer = Math.max(st.microShakeTimer || 0, sys.shakeTimerSec);
        st.microShakeAmp = Math.max(st.microShakeAmp || 0, sys.shakeMagnitudePx || 8);
        DiabloVfx.getShared().addTrauma(Math.min(0.45, (sys.shakeMagnitudePx || 8) * 0.03));
      }

      for (let i = 0; i < st.monsters.length; i += 1) {
        const m = st.monsters[i];
        if (!m || !m.alive) continue;
        const ms = sys.monsters.get(m.uid);
        if (!ms) continue;
        m.meleePhase = ms.phase;
        m.meleeRenderScale = ms.renderScale;
        m.meleeRedFlashAlpha = ms.redFlashAlpha;
        m.meleeWarningText = ms.warningText;
        if (ms.phase === 'WINDUP') {
          m.attackPhase = 'telegraph';
          m.telegraphDuration = 0.60;
          m.attackTimer = Math.max(0, 0.60 - ms.phaseTimer);
          m.visualScaleX = ms.renderScale;
          m.visualScaleY = ms.renderScale;
          m.x = ms.renderX;
          m.y = ms.renderY;
        } else if (ms.phase === 'LUNGE') {
          m.attackPhase = 'telegraph';
          m.attackTimer = Math.max(0, 0.15 - ms.phaseTimer);
          m.x = ms.renderX;
          m.y = ms.renderY;
          m.visualScaleX = 1.0;
          m.visualScaleY = 1.0;
        } else if (ms.phase === 'RECOVERY') {
          m.attackPhase = 'advance';
          m.attackCooldown = ms.cooldownTimer || 2.0;
          m.x = ms.renderX;
          m.y = ms.renderY;
          m.visualScaleX = 1.0;
          m.visualScaleY = 1.0;
        } else if (ms.phase === 'STUNNED') {
          m.attackPhase = 'staggered';
          m.attackTimer = ms.phaseTimer;
          m.x = ms.renderX;
          m.y = ms.renderY;
        } else {
          m.attackPhase = 'advance';
          m.attackCooldown = Math.max(0, ms.cooldownTimer);
          m.meleeRenderScale = 1.0;
          m.meleeRedFlashAlpha = 0;
          m.meleeWarningText = '';
        }
      }
      st._prevInvulnTimer = st.playerInvulnTimer || 0;
    },

    spawnStage1MeleeEncounter(st, isPrologue) {
      if (!st) return;
      const allData = getAllData();
      const monstersList = (allData && allData.scenes && allData.scenes.monsters) || [];
      const bearCfg = monstersList.find((x) => x.id === 'crag_black_bear');
      const wolfCfg = monstersList.find((x) => x.id === 'blood_wolf');
      const groundCfg = (isPrologue && wolfCfg) ? wolfCfg : (bearCfg || wolfCfg);
      const canopyCfg = monstersList.find((x) => x.id === 'stone_shanxiao') || monstersList.find((x) => x.id === 'nuomask_shansao');
      const safeFloor = st.safeFloorY || (st.height - 40);
      const nearLineY = Math.min(st.height * 0.65, safeFloor - 132);
      const farLineY = st.height * 0.30;

      if (groundCfg) {
        const gZ = groundCfg.combatTier === 'heavy' ? 0.66 : 0.56;
        const gY = farLineY + (nearLineY - farLineY) * ((gZ - 0.22) / 0.68);
        const gm = {
          uid: `m_ground_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          id: groundCfg.id,
          name: groundCfg.name,
          archetype: groundCfg.archetype || 'heavy',
          combatTier: groundCfg.combatTier || 'heavy',
          mountType: 'ground',
          projectileType: '',
          hitFxType: groundCfg.hitFxType || 'bear_claw',
          elementAffinity: '',
          isPoisonBug: false,
          physResistPct: groundCfg.physResistPct || 20,
          armorMaxHp: groundCfg.armorHp || 0,
          armorHp: groundCfg.armorHp || 0,
          cfgBreakHits: groundCfg.breakHitsRequired || 1,
          isElite: false,
          eliteAffixes: [],
          hasStoneSkin: false,
          hasSoulShock: false,
          torsoPhysImmune: false,
          silhouetteType: groundCfg.silhouetteType || 'bear',
          color: groundCfg.color || '#3d2d24',
          drops: groundCfg.drops || [],
          score: groundCfg.score || 40,
          maxHp: groundCfg.hp || 64,
          hp: groundCfg.hp || 64,
          armor: groundCfg.armor || 4,
          baseSpeed: groundCfg.speed || 48,
          speed: Math.round((groundCfg.speed || 48) * 0.65),
          speedScale: 0.65,
          entryPauseLeft: 0.25,
          entryPauseTotal: 0.25,
          artKey: groundCfg.id,
          breathOmega: 2.8,
          breathPhase: 0.4,
          hitFlashTimer: 0,
          hitSquashTimer: 0,
          hitSquashDuration: 0.16,
          visualScaleX: 1.0,
          visualScaleY: 1.0,
          meleePhase: 'IDLE',
          meleeRenderScale: 1.0,
          meleeRedFlashAlpha: 0,
          meleeWarningText: '',
          attackPhase: 'advance',
          attackTimer: 0,
          attackCooldown: 0.75,
          telegraphDuration: 0.60,
          breakProgress: 0,
          breakRequired: 1,
          freezeTimer: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          stepShakeClock: 0,
          spawnedAtClock: st.env.clock,
          depthZ: gZ,
          targetDepthZ: 0.88,
          depth: 1 - gZ,
          perspectiveScale: Math.round((0.42 + gZ * 0.92) * 1000) / 1000,
          x: Math.round(st.width * 0.56),
          y: gY,
          baseY: gY,
          dir: -1,
          bodyRadius: groundCfg.bodyRadius || 38,
          weakspotRadius: groundCfg.weakspotRadius || 16,
          weakOffsetX: (groundCfg.weakspotOffset && groundCfg.weakspotOffset.x) || 0,
          weakOffsetY: (groundCfg.weakspotOffset && groundCfg.weakspotOffset.y) || -12,
          elapsed: 0,
          maxStaySec: 22,
          animPhase: 0.5,
          alive: true
        };
        st.monsters.push(gm);
        this.ensureMeleeMonsterRegistered(st, gm, st.combatBalance);
      }

      if (canopyCfg) {
        const cx = Math.round(st.width * 0.24);
        const cy = Math.max(118, Math.round(st.height * 0.22));
        const cm = {
          uid: `m_canopy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          id: canopyCfg.id,
          name: '树冠猿妖',
          archetype: 'agile',
          combatTier: 'rusher',
          mountType: 'canopy',
          canopyAnchorX: cx,
          canopyAnchorY: cy,
          projectileType: '',
          hitFxType: 'wolf_fang',
          elementAffinity: '',
          isPoisonBug: false,
          physResistPct: 0,
          armorMaxHp: 0,
          armorHp: 0,
          cfgBreakHits: 1,
          isElite: false,
          eliteAffixes: [],
          hasStoneSkin: false,
          hasSoulShock: false,
          torsoPhysImmune: false,
          silhouetteType: 'shansao',
          color: '#8b7355',
          drops: canopyCfg.drops || [],
          score: canopyCfg.score || 30,
          maxHp: canopyCfg.hp || 30,
          hp: canopyCfg.hp || 30,
          armor: canopyCfg.armor || 2,
          baseSpeed: 64,
          speed: 44,
          speedScale: 0.65,
          entryPauseLeft: 0.25,
          entryPauseTotal: 0.25,
          artKey: 'nuomask_shansao',
          breathOmega: 3.1,
          breathPhase: 1.8,
          hitFlashTimer: 0,
          hitSquashTimer: 0,
          hitSquashDuration: 0.16,
          visualScaleX: 1.0,
          visualScaleY: 1.0,
          meleePhase: 'IDLE',
          meleeRenderScale: 1.0,
          meleeRedFlashAlpha: 0,
          meleeWarningText: '',
          attackPhase: 'advance',
          attackTimer: 0,
          attackCooldown: 1.15,
          telegraphDuration: 0.60,
          breakProgress: 0,
          breakRequired: 1,
          freezeTimer: 0,
          poisonTimer: 0,
          poisonTickTimer: 0,
          stepShakeClock: 0,
          spawnedAtClock: st.env.clock,
          depthZ: 0.42,
          targetDepthZ: 0.42,
          depth: 0.58,
          perspectiveScale: 0.78,
          x: cx,
          y: cy,
          baseY: cy,
          dir: 1,
          bodyRadius: 30,
          weakspotRadius: 13,
          weakOffsetX: 4,
          weakOffsetY: -10,
          elapsed: 0,
          maxStaySec: 22,
          animPhase: 1.2,
          alive: true
        };
        st.monsters.push(cm);
        this.ensureMeleeMonsterRegistered(st, cm, st.combatBalance);
      }
    },

    spawnPrologueClimaxBear(st, bearMeta) {
      if (!st) return null;
      const safeFloor = st.safeFloorY || (st.height - 40);
      const nearLineY = Math.min(st.height * 0.65, safeFloor - 132);
      const farLineY = st.height * 0.30;
      const gZ = 0.72;
      const gY = farLineY + (nearLineY - farLineY) * ((gZ - 0.22) / 0.68);
      const climaxBear = {
        uid: (bearMeta && bearMeta.monsterId) || 'prologue_armored_bear',
        id: 'crag_black_bear',
        name: (bearMeta && bearMeta.name) || '披甲裂山熊',
        archetype: 'heavy',
        combatTier: 'heavy',
        mountType: 'ground',
        guaranteedTripleBeam: true,
        projectileType: '',
        hitFxType: 'bear_claw',
        elementAffinity: '',
        isPoisonBug: false,
        physResistPct: 15,
        armorMaxHp: 60,
        armorHp: 60,
        cfgBreakHits: 1,
        isElite: true,
        eliteAffixes: [],
        hasStoneSkin: false,
        hasSoulShock: false,
        torsoPhysImmune: false,
        silhouetteType: 'bear',
        color: '#3d2d24',
        drops: [{ itemId: 'meat_boar', name: '山猪肉', chance: 1.0, qty: 2 }],
        score: 88,
        maxHp: 240,
        hp: 240,
        armor: 6,
        baseSpeed: 42,
        speed: 28,
        speedScale: 0.6,
        entryPauseLeft: 0.1,
        entryPauseTotal: 0.1,
        artKey: 'iron_bear_king',
        breathOmega: 2.6,
        breathPhase: 0.2,
        hitFlashTimer: 0,
        hitSquashTimer: 0,
        hitSquashDuration: 0.16,
        visualScaleX: 1.0,
        visualScaleY: 1.0,
        meleePhase: 'IDLE',
        meleeRenderScale: 1.0,
        meleeRedFlashAlpha: 0,
        meleeWarningText: '',
        attackPhase: 'advance',
        attackTimer: 0,
        attackCooldown: 0.35,
        telegraphDuration: 0.60,
        breakProgress: 0,
        breakRequired: 1,
        freezeTimer: 0,
        poisonTimer: 0,
        poisonTickTimer: 0,
        stepShakeClock: 0,
        spawnedAtClock: st.env.clock,
        depthZ: gZ,
        targetDepthZ: 0.88,
        depth: 1 - gZ,
        perspectiveScale: Math.round((0.42 + gZ * 0.92) * 1000) / 1000,
        x: Math.round(st.width * 0.5),
        y: gY,
        baseY: gY,
        dir: 1,
        bodyRadius: 42,
        weakspotRadius: 18,
        weakOffsetX: 0,
        weakOffsetY: -12,
        elapsed: 0,
        maxStaySec: 25,
        animPhase: 0,
        alive: true
      };
      st.monsters.push(climaxBear);
      this.ensureMeleeMonsterRegistered(st, climaxBear, st.combatBalance);
      AudioManager.play('boss_roar');
      this.triggerShake(0.28);
      return climaxBear;
    },

    triggerPrologueTripleBeams(st, beams) {
      if (!st || !Array.isArray(beams) || beams.length === 0) return;
      const xs = [st.width * 0.25, st.width * 0.50, st.width * 0.75];
      const by = Math.min(st.height * 0.60, (st.safeFloorY || (st.height - 40)) - 150);
      for (let i = 0; i < beams.length; i += 1) {
        const bm = beams[i];
        const eq = LootEngine.generateEquipmentByRarity(i < 2 ? 'legendary' : 'rare', 'normal');
        const beamItem = Object.assign({}, eq || {}, {
          instanceId: bm.id || `prologue_beam_${i + 1}`,
          name: bm.label || '射日神弓残片·壹',
          rarity: i < 2 ? 'legendary' : 'rare'
        });
        this.spawnLegendaryBeam(st, beamItem, xs[i % xs.length], by);
      }
      st.prologueBeamsSpawned = beams.length;
      this.triggerBeamShake(0.22, 5.2);
    },

    completePrologueHandoff(st, payload) {
      const save = getSave();
      if (!payload) return;
      save.prologueCompleted = true;
      if (payload.starterReward && payload.starterReward.itemId) {
        const rid = payload.starterReward.itemId;
        const rqty = Math.max(1, Math.floor(Number(payload.starterReward.qty) || 1));
        save.materials[rid] = (save.materials[rid] || 0) + rqty;
      }
      if (!Array.isArray(save.bagEquipment) || save.bagEquipment.length === 0) {
        const starterLoot = LootEngine.generateEquipmentByRarity('magic', 'normal');
        if (starterLoot) {
          SaveContract.addEquipmentToBag(save, starterLoot);
        }
      }
      SaveContract.persistSave(save);
      if (st) {
        st.trialBuff = st.godBowPrologue ? st.godBowPrologue.getTrialBuffSnapshot() : null;
        st.prologueHandoffPayload = payload;
        st.bannerText = payload.transitionText || '神弓灵力散尽化作凡弓——集齐山海兽魂，重铸射日神威！';
        st.bannerTimer = 4.0;
        st.prologueTransitionTimer = 1.8;
        st.playerInvulnTimer = Math.max(st.playerInvulnTimer || 0, 2.2);
      }
      showToast('获赠【射日神弓残片·壹】！即将无缝切入第一境·第1关！');
    },

    spawnMonsterInAct(st) {
      const allData = getAllData();
      const save = getSave();
      const table = st.actCfg.spawnTable || [];
      const pickedId = StoryEngine.pickWeightedMonsterFromTable(
        table,
        allData.scenes.monsters || [],
        st.playerStats
      );
      if (!pickedId) return;

      const cfg = (allData.scenes.monsters || []).find((m) => m.id === pickedId);
      if (!cfg) return;

      const diffHpScale = save.difficulty === 'hell' ? 1.45 : (save.difficulty === 'nightmare' ? 1.2 : 1.0);
      const isPassivePrey = cfg.id === 'spotted_deer' || cfg.id === 'treasure_red_fox' || cfg.id === 'wild_hare';
      const hasAliveCanopy = st.monsters.some((xm) => xm && xm.alive && xm.mountType === 'canopy');
      const spawnAsCanopy = Boolean(
        st.actCfg && st.actCfg.id === 'forest_mist' &&
        !hasAliveCanopy &&
        (cfg.id === 'stone_shanxiao' || cfg.id === 'nuomask_shansao')
      );
      const combatTier = spawnAsCanopy
        ? 'rusher'
        : (isPassivePrey ? 'prey' : (cfg.combatTier || (cfg.archetype === 'heavy' ? 'heavy' : 'rusher')));
      const mountType = spawnAsCanopy ? 'canopy' : 'ground';
      const initDepthZ = spawnAsCanopy
        ? 0.42
        : (combatTier === 'ranged' ? 0.24 : (combatTier === 'heavy' ? 0.50 : (combatTier === 'prey' ? 0.42 : 0.48)));
      const targetDepthZ = spawnAsCanopy
        ? 0.42
        : (combatTier === 'ranged' ? (0.25 + Math.random() * 0.10) : (combatTier === 'heavy' ? 0.88 : 0.76));
      const depth = 1 - initDepthZ;
      const isFlying = cfg.silhouetteType === 'bird' || cfg.silhouetteType === 'bifang';
      const safeFloor = st.safeFloorY || (st.height - 40);
      const nearLineY = Math.min(st.height * 0.65, safeFloor - 132);
      const farLineY = st.height * (isFlying ? 0.23 : 0.30);
      const canopyAnchorX = Math.round(st.width * 0.24);
      const canopyAnchorY = Math.max(118, Math.round(st.height * 0.22));
      const baseY = spawnAsCanopy
        ? canopyAnchorY
        : (farLineY + (nearLineY - farLineY) * ((initDepthZ - 0.22) / 0.68));
      const pScale = spawnAsCanopy ? 0.78 : (Math.round((0.42 + initDepthZ * 0.92) * 1000) / 1000);
      const fromLeft = Math.random() < 0.5;
      const maxHp = Math.round(cfg.hp * diffHpScale);
      const armorMaxHp = Math.round((cfg.armorHp || 0) * diffHpScale);
      const tier = st.stageTier || {};
      const speedScale = typeof tier.speedScale === 'number' ? tier.speedScale : 0.65;
      const archMult = cfg.archetype === 'heavy'
        ? (typeof tier.heavySpeedMult === 'number' ? tier.heavySpeedMult : 0.85)
        : (typeof tier.agileSpeedMult === 'number' ? tier.agileSpeedMult : 1.0);
      const effSpeed = Math.round(cfg.speed * speedScale * archMult * (0.94 + Math.random() * 0.12) * 10) / 10;
      const entryPause = randomInRange(
        typeof tier.entryPauseMinSec === 'number' ? tier.entryPauseMinSec : 0.35,
        typeof tier.entryPauseMaxSec === 'number' ? tier.entryPauseMaxSec : 0.55
      );

      const isEliteTarget = Boolean(cfg.isElite);
      const eliteAffixes = isEliteTarget ? CharacterProgression.rollEliteAffixes(save.difficulty) : [];
      const hasSwiftWind = eliteAffixes.some((a) => a.id === 'swift_wind');
      const hasStoneSkin = eliteAffixes.some((a) => a.id === 'stone_skin');
      const hasSoulShock = eliteAffixes.some((a) => a.id === 'soul_shock');
      const finalSpeed = hasSwiftWind ? Math.round(effSpeed * 1.30 * 10) / 10 : effSpeed;

      const spawned = {
        uid: `m_${Date.now()}_${Math.random()}`,
        id: cfg.id,
        name: spawnAsCanopy ? '树冠猿妖' : (eliteAffixes.length > 0 ? `${cfg.name}·${eliteAffixes.map((a) => a.label).join('')}` : cfg.name),
        archetype: cfg.archetype || 'agile',
        combatTier,
        mountType,
        canopyAnchorX: spawnAsCanopy ? canopyAnchorX : undefined,
        canopyAnchorY: spawnAsCanopy ? canopyAnchorY : undefined,
        projectileType: spawnAsCanopy ? '' : (cfg.projectileType || ''),
        hitFxType: cfg.hitFxType || (combatTier === 'heavy' ? 'bear_claw' : 'wolf_fang'),
        elementAffinity: cfg.elementAffinity || '',
        isPoisonBug: Boolean(cfg.isPoisonBug),
        physResistPct: cfg.physResistPct || (combatTier === 'heavy' ? 24 : 0),
        armorMaxHp,
        armorHp: armorMaxHp,
        cfgBreakHits: cfg.breakHitsRequired || 2,
        isElite: isEliteTarget,
        eliteAffixes,
        hasStoneSkin,
        hasSoulShock,
        torsoPhysImmune: false,
        silhouetteType: spawnAsCanopy ? 'shansao' : cfg.silhouetteType,
        color: cfg.color,
        drops: cfg.drops || [],
        score: cfg.score || 20,
        maxHp,
        hp: maxHp,
        armor: cfg.armor || 0,
        baseSpeed: cfg.speed,
        speed: finalSpeed,
        speedScale,
        entryPauseLeft: entryPause,
        entryPauseTotal: entryPause,
        artKey: spawnAsCanopy ? 'nuomask_shansao' : cfg.id,
        breathOmega: 2.6 + Math.random() * 0.9,
        breathPhase: Math.random() * 6,
        hitFlashTimer: 0,
        hitSquashTimer: 0,
        hitSquashDuration: 0.16,
        visualScaleX: 1.0,
        visualScaleY: 1.0,
        meleePhase: 'IDLE',
        meleeRenderScale: 1.0,
        meleeRedFlashAlpha: 0,
        meleeWarningText: '',
        attackPhase: 'advance',
        attackTimer: 0,
        attackCooldown: combatTier === 'ranged' ? 1.5 : 0.8,
        telegraphDuration: 0.60,
        breakProgress: 0,
        breakRequired: cfg.breakHitsRequired || 2,
        freezeTimer: 0,
        poisonTimer: 0,
        poisonTickTimer: 0,
        stepShakeClock: 0,
        spawnedAtClock: st.env.clock,
        depthZ: initDepthZ,
        targetDepthZ,
        depth,
        perspectiveScale: pScale,
        x: spawnAsCanopy ? canopyAnchorX : (fromLeft ? 58 : st.width - 58),
        y: baseY,
        baseY,
        dir: spawnAsCanopy ? 1 : (fromLeft ? 1 : -1),
        bodyRadius: cfg.bodyRadius || 28,
        weakspotRadius: cfg.weakspotRadius || 11,
        weakOffsetX: (cfg.weakspotOffset && cfg.weakspotOffset.x) || 0,
        weakOffsetY: (cfg.weakspotOffset && cfg.weakspotOffset.y) || -8,
        elapsed: 0,
        maxStaySec: Math.max(10, (cfg.staySec || 8.5) * (1 + (st.playerStats.stayExtend || 0)) + 2.5),
        animPhase: Math.random() * 6.28,
        alive: true
      };
      st.monsters.push(spawned);
      if (this.isMeleeManagedMonster(spawned)) {
        this.ensureMeleeMonsterRegistered(st, spawned, st.combatBalance);
      }
    },

    summonActBoss(st) {
      const allData = getAllData();
      const save = getSave();
      st.bossSpawned = true;
      if (st.actCfg && st.actCfg.id === 'forest_mist' && st.stageLevel === 2) {
        st.boss = BossAI.createStage2FrostBoss(save.difficulty, st.width, st.height);
        st.bossSupplyMax = 2; st.bannerText = '警报！第一境第2关首领【寒林霜熊妖将】登场！'; st.bannerTimer = 3.5;
        AudioManager.playBgm('boss'); AudioManager.play('roar_bear'); PlatformAdapter.vibrateShort('heavy'); this.triggerShake(0.32);
        return;
      }
      if (st.actCfg && st.actCfg.id === 'kunlun_abyss') {
        const stLv = Number(st.stageLevel) || 5;
        let targetBossId = 'chaos_devourer_beast';
        if (stLv <= 2) targetBossId = 'fallen_general_xingyuan';
        else if (stLv <= 4) targetBossId = 'hellforge_guardian';
        else if (Array.isArray(st.chaosFourSeals)) {
          for (let si = 0; si < st.chaosFourSeals.length; si += 1) {
            st.chaosFourSeals[si].lit = true;
          }
        }
        const act4BossCfg = (allData.scenes.bosses || []).find((b) => b.id === targetBossId);
        if (act4BossCfg) {
          st.boss = BossAI.createBossInstance(act4BossCfg, save.difficulty, st.width, st.height);
          st.bossSupplyMax = AdManager.getBossSupplyLimit(act4BossCfg);
          st.bannerText = targetBossId === 'chaos_devourer_beast'
            ? '四象镇魔柱齐亮！终极凶兽【混沌吞天兽】震屏降世！'
            : `警报！赤焰深渊首领【${act4BossCfg.name}】现身！`;
          st.bannerTimer = 3.8;
          AudioManager.playBgm(targetBossId === 'chaos_devourer_beast' ? 'tower_baal' : 'boss');
          AudioManager.playStinger('stinger_boss_drum');
          AudioManager.play('boss_roar');
          PlatformAdapter.vibrateShort('heavy');
          this.triggerShake(0.42);
          return;
        }
      }
      const bossCfg = (allData.scenes.bosses || []).find((b) => b.id === st.actCfg.bossId);
      if (!bossCfg) return;
      st.boss = BossAI.createBossInstance(bossCfg, save.difficulty, st.width, st.height);
      st.bossSupplyMax = AdManager.getBossSupplyLimit(bossCfg);
      st.bannerText = `警报！镇关首领【${bossCfg.name}】震地登场！`;
      st.bannerTimer = 3.5;
      AudioManager.playBgm('boss');
      AudioManager.playStinger('stinger_boss_drum');
      AudioManager.play('boss_roar');
      PlatformAdapter.vibrateShort('heavy');
      this.triggerShake(0.35);
    },

    summonWorldBoss(st) {
      const allData = getAllData();
      const save = getSave();
      st.bossSpawned = true;
      st.worldBossSpawned = true;
      st.stageLevel = 40;
      const bossCfg = (allData.scenes.bosses || []).find((b) => b.id === 'taotie_world_boss');
      if (!bossCfg) return;
      st.boss = BossAI.createBossInstance(bossCfg, save.difficulty, st.width, st.height);
      st.bossSupplyMax = AdManager.getBossSupplyLimit(bossCfg);
      st.timeLeft = Math.min(60, st.timeLeft + 16);
      st.bannerText = '荒古凶威降世！第40重终极首领【吞天饕餮】三阶段试炼开启！';
      st.bannerTimer = 4.0;
      AudioManager.playBgm('boss');
      AudioManager.playStinger('stinger_boss_drum');
      AudioManager.play('boss_roar');
      PlatformAdapter.vibrateShort('heavy');
      this.triggerShake(0.4);
    },

    handleBossDefeated(st) {
      if (!st || !st.boss) return;
      if (st.petrifySystem) {
        st.petrifySystem.triggerKillPetrify({
          x: st.boss.x,
          y: st.boss.y,
          radius: Math.max(46, Number(st.boss.bodyRadius) || 56),
          hitX: st.boss.x,
          hitY: st.boss.y - 10,
          groundY: Math.min(st.height - 96, st.boss.y + 82),
          isBoss: true,
          name: st.boss.name
        });
      }
      if (st.isTowerMode && st.tower) {
        if (st.tower.phase === 'floor10_phase2') {
          st.bossDefeated = true;
          st.tower.floor10Cleared = true;
          st.tower.highestFloorClearedThisRun = 10;
          st.tower.phase = 'cleared';
          st.tower.cloneBoss = null;
          st.score += st.boss.score || 600;
          st.bannerText = '斩破太虚真身！第十层不周绝顶大捷！';
          st.bannerTimer = 3.5;
          this.concludeRound();
          return;
        }
        st.score += st.boss.score || 180;
        st.bannerText = `已击败【${st.boss.name}】，清理余孽推进下波车轮战！`;
        st.bannerTimer = 2.4;
        return;
      }
      st.bossDefeated = true;
      if (portraitSystem && typeof portraitSystem.triggerHeroWarcry === 'function') {
        portraitSystem.triggerHeroWarcry('破敌夺魁！', 1.2);
      }
      if (st.defeatedBossIdList && !st.defeatedBossIdList.includes(st.boss.id)) {
        st.defeatedBossIdList.push(st.boss.id);
      }
      st.score += st.boss.score || 200;
      this.grantCombatKillExp(st, Math.max(90, Math.round((st.boss.maxHp || 300) * 0.42)), st.boss.level);
      this.processKillLoot(st, st.boss, true, st.boss.x, st.boss.y);
      const tDrop = SaveContract.tryAwardBossTavernTicket(getSave());
      if (tDrop && tDrop.awarded) {
        st.tavernTicketAwarded = true;
        this.spawnFloatText(st, st.boss.x, st.boss.y - 48, '获赠【酒肆竹牌×1】！', '#ffd86b', 15, true);
      }
      st.bannerText = `成功震退镇关首领【${st.boss.name}】！继续射猎冲刺330分双倍丰收！`;
      st.bannerTimer = 3.8;
    },

    applyOnHitLegendaryAndAffixEffects(st, res, isBossHit, fromSentry) {
      const save = getSave();
      const effects = (st.playerStats && st.playerStats.legendaryEffects) || {};
      const charge = Number(res.chargeRatio) || 0;
      let refundedArrow = false;

      // 玩家本体命中双吸（神机弩卫绝不触发双吸）
      if (!fromSentry && res.damage > 0 && st.playerStats) {
        const lsPct = Number(st.playerStats.effectiveLifeStealPct) || 0;
        if (lsPct > 0) {
          const healLs = Math.max(1, Math.round(res.damage * (lsPct / 100)));
          st.playerHp = Math.min(st.playerMaxHp || 120, (st.playerHp || 0) + healLs);
        }
        const msPct = Number(st.playerStats.effectiveManaStealPct) || 0;
        if (msPct > 0) {
          const gainMs = Math.max(1, Math.round(res.damage * (msPct / 100)));
          st.qi = Math.min(st.playerStats.qiCap || 100, (st.qi || 0) + gainMs);
        }
      }

      // 【金乌落日弓】命中触发小范围阳炎溅射火伤 +18
      if (!fromSentry && effects.jinwu_sun_splash) {
        this.spawnBurstParticles(st, res.x, res.y, '#ff7b29', 9);
        const splashDmg = 18;
        if (Array.isArray(st.monsters)) {
          for (let si = 0; si < st.monsters.length; si += 1) {
            const sm = st.monsters[si];
            if (!sm || !sm.alive) continue;
            if (Math.hypot(sm.x - res.x, sm.y - res.y) <= 86) {
              sm.hp = Math.max(0, sm.hp - splashDmg);
              sm.hitFlashTimer = 0.06;
              if (sm.hp <= 0) this.handleMonsterKilled(st, sm, false);
            }
          }
        }
      }

      if (effects.houyi_sun_burn_pierce && charge >= 0.95) {
        this.spawnBurstParticles(st, res.x, res.y, '#ff9430', 10);
        if (isBossHit && st.boss && st.boss.active) {
          st.boss.burnTimer = 2.5;
          st.boss.burnTickTimer = 0.5;
          st.boss.burnTickDmg = Math.max(8, Math.round((st.playerStats.atk || 20) * 0.28));
          this.spawnFloatText(st, res.x, res.y - 26, res.isCrit ? '落日灼穿！首领要害+45%' : '落日灼烧！', '#ffaa44', 15, true);
        }
      }

      if (isBossHit && effects.kunlun_frost_slow && st.boss && st.boss.active) {
        st.boss.frostSlowTimer = 2.0;
        st.boss.frostSlowFactor = 0.65;
        this.spawnBurstParticles(st, res.x, res.y, '#59B2FF', 8);
        this.spawnFloatText(st, st.boss.x, st.boss.y - 46, '寒霜凝滞 · 减速35%', '#59B2FF', 14, true);
      }

      if (res.isCrit && effects.baibu_weakspot_recycle && Math.random() < 0.40) {
        refundedArrow = true;
        st.arrowsLeft += 1;
        st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + 1;
        SaveContract.addInFlightArrows(save, 1);
        st.armorPierceArrows = (st.armorPierceArrows || 0) + 1;
        if (!save.materials) save.materials = {};
        save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + 1;
        this.spawnFloatText(st, res.x, res.y - 42, '穿杨回箭+1 · 破甲灵箭+1', '#D49B38', 14, true);
      }

      const recoverChance = Number(st.playerStats && st.playerStats.arrowRecoverChance) || 0;
      if (!refundedArrow && recoverChance > 0 && Math.random() < recoverChance) {
        st.arrowsLeft += 1;
        st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + 1;
        SaveContract.addInFlightArrows(save, 1);
        this.spawnFloatText(st, res.x, res.y - 36, '箭矢回收 +1', '#FFD84D', 13, false);
      }
    },

    handleSingleArrowImpact(st, impactPoint) {
      const save = getSave();
      const effects = (st.playerStats && st.playerStats.legendaryEffects) || {};
      const hasXingtianBow = Boolean(effects.xingtian_earthbreaker_split_shield);
      const splitMult = impactPoint.isSplitArrow
        ? (0.35 * (hasXingtianBow ? 1.40 : 1.0))
        : 1.0;

      if (st.isTowerMode && st.tower) {
        const ix = impactPoint.x;
        const iy = impactPoint.y;
        const baseShotDmg = Math.max(10, Math.round(Ballistics.computeHitDamage(st.playerStats, 0, impactPoint.chargeRatio || 1.0, false) * splitMult));

        if (st.chaosArrayNode && st.chaosArrayNode.active) {
          if (Math.hypot(ix - st.chaosArrayNode.x, iy - st.chaosArrayNode.y) <= st.chaosArrayNode.radius + 14) {
            st.chaosArrayNode.hp = Math.max(0, st.chaosArrayNode.hp - Math.max(45, baseShotDmg));
            AudioManager.play('shield_break');
            if (st.chaosArrayNode.hp <= 0) {
              st.chaosArrayNode.active = false;
              this.spawnBurstParticles(st, ix, iy, '#ff6b9d', 14);
              this.spawnFloatText(st, ix, iy - 12, '阵眼击碎！混沌迟缓阵已破！', '#ffd166', 16, true);
            }
            return;
          }
        }

        if (st.iceNova && st.iceNova.active) {
          if (Math.hypot(ix - st.iceNova.x, iy - st.iceNova.y) <= st.iceNova.coreRadius + 14) {
            st.iceNova.hp = Math.max(0, st.iceNova.hp - Math.max(50, baseShotDmg));
            AudioManager.play('shield_break');
            if (st.iceNova.hp <= 0) {
              st.iceNova.active = false;
              this.spawnBurstParticles(st, ix, iy, '#80d8ff', 14);
              this.spawnFloatText(st, ix, iy - 12, '冰晶核粉碎！玄冰寒潮已化解！', '#8ef8ec', 16, true);
            }
            return;
          }
        }

        for (let ti = 0; ti < (st.tentacles || []).length; ti += 1) {
          const ten = st.tentacles[ti];
          if (!ten || !ten.alive) continue;
          if (Math.hypot(ix - ten.x, iy - (ten.y - 8)) <= (ten.radius || 20) + 12) {
            ten.hp = Math.max(0, ten.hp - Math.max(35, baseShotDmg));
            AudioManager.play('hit_meat');
            this.spawnBurstParticles(st, ix, iy, '#a78bfa', 8);
            if (ten.hp <= 0) {
              ten.alive = false;
              this.spawnFloatText(st, ten.x, ten.y - 24, '斩断幽冥触须！', '#d8b4fe', 14, true);
              const qDrop = LootEngine.rollTowerSpiritQuiverDrop('tentacle', st.tower.rng);
              this.spawnQuiverDrop(st, qDrop, ten.x, ten.y);
            }
            return;
          }
        }

        const clone = st.tower.cloneBoss;
        if (clone && clone.active) {
          const sc = clone.perspectiveScale || 1;
          const distBody = Math.hypot(ix - clone.x, iy - clone.y);
          const wx = clone.x + (clone.weakOffsetX || 0) * sc;
          const wy = clone.y + (clone.weakOffsetY || -16) * sc;
          const distWeak = Math.hypot(ix - wx, iy - wy);
          const weakR = (clone.weakspotRadius || 22) * sc * (1 + (st.playerStats.weakspotScale || 0));
          if (distWeak <= weakR || distBody <= (clone.bodyRadius || 54) * sc * 1.08) {
            const isCrit = distWeak <= weakR;
            let rawDmg = Math.round(Ballistics.computeHitDamage(st.playerStats, clone.armor || 8, impactPoint.chargeRatio || 1.0, isCrit, {
              isBoss: true,
              extraArmorPen: impactPoint.isArmorPierce ? 12 : 0,
              isMeteorPierce: Boolean(impactPoint.isMeteorPierce),
              elementalType: impactPoint.elementalType || ''
            }) * splitMult);
            if (st.tower.jinwuBuffTimer > 0 && isCrit) {
              rawDmg = Math.round(rawDmg * (1 + (st.tower.jinwuCritBonus || 0.35)));
            }
            const cloneOut = BossAI.applyBossHit(clone, rawDmg, isCrit, { hasXingtianBow });
            AudioManager.play(isCrit ? 'hit_crit' : 'hit_meat');
            this.spawnBurstParticles(st, ix, iy, '#9B6BFF', isCrit ? 14 : 8);
            this.spawnFloatText(st, ix, iy - 12, `幻身易伤 -${cloneOut.finalDamage}`, '#c9a6ff', isCrit ? 20 : 16, true);
            if (cloneOut.defeated) {
              const shatter = TowerController.resolveCloneShattered(st.tower, st);
              this.spawnBurstParticles(st, clone.x, clone.y, '#c084fc', 22);
              this.triggerShake(0.32);
              st.bannerText = '幻身破碎！掉落玄灵箭袋、回复一成五气血，真身陷入两秒半反噬僵直！';
              st.bannerTimer = 3.5;
              if (shatter) {
                this.spawnFloatText(st, clone.x, clone.y - 36, '幻身破碎 · 真身反噬僵直2.5秒！', '#ffd166', 17, true);
              }
            }
            return;
          }
        }
      }

      const res = Ballistics.resolveArrowImpact(impactPoint, st, st.playerStats);
      if (splitMult !== 1.0 && res.damage > 0) {
        res.damage = Math.max(1, Math.round(res.damage * splitMult));
      }
      if (st.isTowerMode && st.tower && st.tower.jinwuBuffTimer > 0 && res.isCrit && res.damage > 0) {
        res.damage = Math.round(res.damage * (1 + (st.tower.jinwuCritBonus || 0.35)));
      }

      if (res.hitType === 'miss') {
        this.spawnBurstParticles(st, res.x, res.y, '#9aa5b1', 4);
        return;
      }

      if (res.hitType === 'projectile_intercept') {
        const pr = res.target;
        if (pr && pr.active) {
          pr.hp = Math.max(0, (Number(pr.hp) || 1) - 1); if (pr.hp <= 0) pr.active = false;
          st.score += 12; if (st.telemetry) st.telemetry.projectilesIntercepted = (st.telemetry.projectilesIntercepted || 0) + 1;
          const isFrost = pr.type === 'frost_orb';
          AudioManager.play(isFrost ? 'ice_shatter' : 'hit_crit'); PlatformAdapter.vibrateShort('light');
          const pColor = (isFrost || pr.type === 'ice_feather') ? '#8cecff' : (pr.type === 'poison_sac' ? '#52e088' : '#ffd166');
          this.spawnBurstParticles(st, pr.x, pr.y, pColor, isFrost ? 18 : 14);
          if (isFrost) {
            st.qi = Math.min((st.playerStats && st.playerStats.qiCap) || 100, (Number(st.qi) || 0) + (pr.qiReward || 12));
            st.skillVfxList.push({ type: 'ice_ring', x: pr.x, y: pr.y, radius: 52, timer: 0.34, duration: 0.34 });
            DiabloVfx.getShared().spawnDecal(pr.x, pr.y + 18, 92, 3.0);
          }
          this.triggerDantianRejuvenate(st);
          if (pr.type === 'poison_sac') {
            const isFire = impactPoint.skillId === 'explosive_fire_crow' || impactPoint.elementalType === 'fire';
            const blastR = isFire ? 156 : 112, blastDmg = Math.max(18, Math.round((st.playerStats.atk || 20) * 1.15 * (isFire ? 2 : 1)));
            st.skillVfxList.push({ type: isFire ? 'fire_ring' : 'poison_ring', x: pr.x, y: pr.y, radius: blastR, timer: 0.45, duration: 0.45 });
            this.spawnFloatText(st, pr.x, pr.y - 16, isFire ? '火鸦毒囊双倍连爆！' : '空中毒爆反炸群怪！', isFire ? '#ff8c42' : '#52e088', 16, true);
            for (let mi = st.monsters.length - 1; mi >= 0; mi -= 1) {
              const om = st.monsters[mi];
              if (om && om.alive && Math.hypot(om.x - pr.x, om.y - pr.y) <= blastR) {
                om.hp = Math.max(0, om.hp - blastDmg); om.poisonTimer = Math.max(om.poisonTimer || 0, 3); om.hitFlashTimer = 0.075;
                if (om.hp <= 0) this.handleMonsterKilled(st, om, false);
              }
            }
          } else {
            this.spawnFloatText(st, pr.x, pr.y - 12, isFrost ? `碎冰破弹！凝神+${pr.qiReward || 12}` : '凌空拦截！', isFrost ? '#9cf2ff' : '#ffd84d', 15, true);
          }
          if (impactPoint.skillId === 'xuanming_freeze') this.triggerXuanmingFreeze(st, pr.x, pr.y);
        }
        return;
      }

      if (res.hitType === 'boulder_shatter') {
        BossAI.shatterBossBoulder(st.boss);
        st.score += 35;
        if (st.telemetry) {
          st.telemetry.projectilesIntercepted = (st.telemetry.projectilesIntercepted || 0) + 1;
          st.telemetry.breaksCount = (st.telemetry.breaksCount || 0) + 1;
        }
        this.triggerDantianRejuvenate(st);
        AudioManager.play('hit_crit');
        PlatformAdapter.vibrateShort('heavy');
        this.spawnBurstParticles(st, res.x, res.y, '#ffb347', 14);
        this.spawnFloatText(st, res.x, res.y, '凌空碎石！破招重创！', '#ffd166', 16, true);
        st.bannerText = '飞石已破！赤焰雪怪王陷入喘息硬直，速射头部红圈！';
        st.bannerTimer = 2.6;
        return;
      }

      if (res.hitType === 'boss') {
        const isIceBreak = impactPoint.elementalType === 'ice' || impactPoint.skillId === 'xuanming_freeze';
        const breakPower = (impactPoint.isArmorPierce ? 3.0 : 1.0) * (isIceBreak ? 1.30 : 1.0);
        const bossOutcome = BossAI.applyBossHit(st.boss, res.damage, res.isCrit, { hasXingtianBow, breakPower });
        if (bossOutcome.shieldBroken) {
          AudioManager.play('shield_break');
          this.spawnFloatText(st, st.boss.x, st.boss.y - 62, '破盾重击！烈焰护盾粉碎！', '#ffd166', 17, true);
        } else {
          AudioManager.play(res.isCrit ? 'hit_crit' : 'hit_meat');
        }
        PlatformAdapter.vibrateShort(res.isCrit ? 'heavy' : 'light');
        this.spawnBurstParticles(st, res.x, res.y, res.isCrit ? '#ffd166' : '#e07a5f', res.isCrit ? 12 : 6);
        this.spawnFloatText(
          st,
          res.x,
          res.y - 10,
          res.isCrit ? `破绽暴击 -${bossOutcome.finalDamage || res.damage}` : `-${bossOutcome.finalDamage || res.damage}`,
          res.isCrit ? '#ffd452' : '#f2e8dc',
          res.isCrit ? 19 : 15,
          res.isCrit
        );
        if (!impactPoint.skillId || impactPoint.skillId === 'normal') {
          st.qi = Math.min(st.playerStats.qiCap || 100, (st.qi || 0) + 2);
          this.maybeTriggerFreeEquipMartialProc(st, res.x, res.y, res.damage);
        }
        if (impactPoint.skillId === 'explosive_fire_crow' || impactPoint.skillId === 'flame_blast_arrow') {
          this.triggerFireCrowBlast(st, res.x, res.y, res.damage, 1.0);
        } else if (impactPoint.skillId === 'xuanming_freeze' || impactPoint.skillId === 'frost_nova_arrow') {
          this.triggerXuanmingFreeze(st, res.x, res.y);
        }
        this.checkBossOrbDropThresholds(st);
        if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(save, st.boss.id, true)) {
          recordBestiaryScrollDrop(st, st.boss.id, st.boss.name);
          this.spawnFloatText(st, st.boss.x, st.boss.y - 34, `拓得【${st.boss.name}残卷】`, '#7ef5dd', 14, true);
        }

        this.applyOnHitLegendaryAndAffixEffects(st, res, true);
        if (bossOutcome.brokeSkill) {
          st.score += 40;
          if (st.telemetry) {
            st.telemetry.breaksCount = (st.telemetry.breaksCount || 0) + 1;
          }
          AudioManager.playLayeredSfx('break_shatter');
          if (portraitSystem && typeof portraitSystem.triggerCombatCutin === 'function') {
            portraitSystem.triggerCombatCutin('boss_break', '重拍破招');
          }
          this.spawnFloatText(st, st.boss.x, st.boss.y - 52, '破招重创！硬直大破绽！', '#ffd84d', 18, true);
        }
        if (bossOutcome.defeated) {
          this.handleBossDefeated(st);
        }
        return;
      }

      if (res.hitType === 'monster') {
        const m = res.target;
        if (impactPoint.volleyId && (impactPoint.skillId === 'fan_volley' || impactPoint.skillId === 'multi_shot')) {
          const hitSet = st.volleyHitMap[impactPoint.volleyId] || (st.volleyHitMap[impactPoint.volleyId] = {});
          if (hitSet[m.uid]) {
            return;
          }
          hitSet[m.uid] = true;
        }

        let finalDmg = res.damage;
        const hadArmorBefore = m.armorHp > 0;
        let armorJustBroken = false;
        if (m.armorHp > 0) {
          const shredMult = impactPoint.isArmorPierce ? 3.0 : 1.0;
          const armorDamage = Math.round(finalDmg * shredMult);
          const absorbed = Math.min(m.armorHp, armorDamage);
          m.armorHp = Math.max(0, m.armorHp - absorbed);
          if (m.armorHp <= 0) {
            armorJustBroken = hadArmorBefore;
            if (armorJustBroken && portraitSystem && typeof portraitSystem.triggerHeroWarcry === 'function') {
              portraitSystem.triggerHeroWarcry('重甲粉碎！', 1.2);
            }
            this.spawnFloatText(st, m.x, m.y - 36, '重甲粉碎！', '#ffd84d', 14, true);
          } else if (!impactPoint.isArmorPierce) {
            finalDmg = Math.max(1, Math.round(finalDmg * 0.72));
          }
        }

        let brokeMonster = false;
        if (this.isMeleeManagedMonster(m)) {
          this.ensureMeleeMonsterRegistered(st, m, st.combatBalance);
          const parryRes = st.meleeSystem
            ? st.meleeSystem.onPlayerArrowHit(m.uid, {
              isWeakspotHit: Boolean(res.isCrit),
              armorJustBroken
            })
            : { interrupted: false };
          if (parryRes && parryRes.interrupted) {
            brokeMonster = true;
            m.attackPhase = 'staggered';
            m.meleePhase = 'STUNNED';
            m.attackTimer = 1.10;
            m.depthZ = Math.max(0.24, (m.depthZ || 0.76) - 0.20);
            m.depth = 1 - m.depthZ;
            m.breakProgress = 0;
            finalDmg = Math.round(finalDmg * 1.65);
            if (st.telemetry) {
              st.telemetry.breaksCount = (st.telemetry.breaksCount || 0) + 1;
            }
            st.score += 25;
            AudioManager.playLayeredSfx('break_shatter');
            if (portraitSystem && typeof portraitSystem.triggerCombatCutin === 'function') {
              portraitSystem.triggerCombatCutin('melee_parry', '重拍破招');
            }
            this.spawnBurstParticles(st, m.x, m.y - 10, '#ffd84d', 16);
            this.spawnFloatText(
              st,
              m.x,
              m.y - 44,
              parryRes.reason === 'armor_break' ? `破甲打断！-${finalDmg}` : `破招重创！-${finalDmg}`,
              '#ffd84d',
              18,
              true
            );
          }
        } else if (m.attackPhase === 'telegraph' && (res.isCrit || armorJustBroken)) {
          brokeMonster = true;
          m.attackPhase = 'staggered';
          m.attackTimer = 1.6;
          m.depthZ = Math.max(0.24, (m.depthZ || 0.76) - 0.20);
          m.depth = 1 - m.depthZ;
          m.breakProgress = 0;
          finalDmg = Math.round(finalDmg * 1.65);
          if (st.telemetry) {
            st.telemetry.breaksCount = (st.telemetry.breaksCount || 0) + 1;
          }
          st.score += 25;
          this.spawnBurstParticles(st, m.x, m.y - 10, '#ffd84d', 16);
          this.spawnFloatText(st, m.x, m.y - 44, `破招重创！-${finalDmg}`, '#ffd84d', 18, true);
        }

        m.hp = Math.max(0, m.hp - finalDmg);
        m.hitFlashTimer = brokeMonster ? 0.14 : 0.075;
        m.hitSquashTimer = m.hitSquashDuration || 0.16;
        AudioManager.play(res.isCrit || brokeMonster ? 'hit_crit' : 'hit_meat');
        PlatformAdapter.vibrateShort(res.isCrit || brokeMonster ? 'medium' : 'light');
        this.spawnBurstParticles(st, res.x, res.y, res.isCrit ? '#ffd166' : '#d9a066', res.isCrit ? 10 : 5);
        if (!brokeMonster) {
          this.spawnFloatText(
            st,
            res.x,
            res.y - 8,
            res.isCrit ? `要害暴击 -${finalDmg}` : `-${finalDmg}`,
            res.isCrit ? '#ffd452' : '#ffffff',
            res.isCrit ? 18 : 14,
            res.isCrit
          );
        }
        this.applyOnHitLegendaryAndAffixEffects(st, res, false);
        if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(save, m.id, Boolean(m.isElite))) {
          recordBestiaryScrollDrop(st, m.id, m.name);
          this.spawnFloatText(st, m.x, m.y - 28, `拓得【${m.name}残卷】`, '#7ef5dd', 13, true);
        }

        if (!impactPoint.skillId || impactPoint.skillId === 'normal') {
          st.qi = Math.min(st.playerStats.qiCap || 100, (st.qi || 0) + 2);
          this.maybeTriggerFreeEquipMartialProc(st, res.x, res.y, finalDmg);
        }

        const equipPierceChance = ((Number(st.playerStats && st.playerStats.piercePct) || 0) / 100);
        const totalPierceChance = Math.max(Number(impactPoint.pierceChance) || 0, equipPierceChance);
        if (impactPoint.skillId === 'explosive_fire_crow' || impactPoint.skillId === 'flame_blast_arrow') {
          this.triggerFireCrowBlast(st, res.x, res.y, finalDmg, 1.0);
        } else if (impactPoint.skillId === 'xuanming_freeze' || impactPoint.skillId === 'frost_nova_arrow') {
          this.triggerXuanmingFreeze(st, res.x, res.y);
        } else if (!impactPoint.fromSentry && totalPierceChance > 0 && Math.random() < totalPierceChance) {
          let backTarget = null;
          for (let bi = 0; bi < st.monsters.length; bi += 1) {
            const bm = st.monsters[bi];
            if (!bm || !bm.alive || bm.uid === m.uid) continue;
            if ((bm.depthZ || 0.3) <= (m.depthZ || 0.5) + 0.05) {
              if (!backTarget || Math.abs(bm.x - m.x) < Math.abs(backTarget.x - m.x)) {
                backTarget = bm;
              }
            }
          }
          if (backTarget) {
            const pDmg = Math.max(8, Math.round(finalDmg * 0.85));
            backTarget.hp = Math.max(0, backTarget.hp - pDmg);
            backTarget.hitFlashTimer = 0.09;
            this.spawnBurstParticles(st, backTarget.x, backTarget.y, '#ffe066', 8);
            this.spawnFloatText(st, backTarget.x, backTarget.y - 24, `追魂贯穿 -${pDmg}`, '#ffe066', 15, true);
            if (backTarget.hp <= 0) {
              this.handleMonsterKilled(st, backTarget, false);
            }
          }
        }

        if (res.isCrit) {
          st.weakspotHitsCount = (st.weakspotHitsCount || 0) + 1;
          CampProfessions.recordDailyLotProgress(save, 'lot_weakspot', 1);
          this.triggerUnifiedHitStop(st, 34);
          DiabloVfx.getShared().addTrauma(0.24);
        }
        if (impactPoint.elementalType) {
          st.usedElementalCoating = true;
          const vfxEl = DiabloVfx.getShared();
          if (impactPoint.elementalType === 'fire') {
            this.spawnBurstParticles(st, res.x, res.y, '#ff6b35', 10);
            for (let fk = 0; fk < 3; fk += 1) {
              vfxEl.spawnFlame(res.x + (fk - 1) * 14, res.y, (fk - 1) * 16, -34, 52, 0.42, 0);
              vfxEl.spawnSpark(res.x, res.y, (fk - 1) * 42, -72 - fk * 14, 10, 0.52, 0);
            }
          } else if (impactPoint.elementalType === 'frost' || impactPoint.elementalType === 'ice') {
            m.speed = Math.max(18, Math.round(m.speed * 0.72 * 10) / 10);
            this.spawnBurstParticles(st, res.x, res.y, '#70d6ff', 10);
            vfxEl.spawnDecal(res.x, res.y + 16, 104, 3.2);
          } else if (impactPoint.elementalType === 'thunder') {
            this.spawnBurstParticles(st, res.x, res.y, '#c084fc', 10);
            vfxEl.spawnBolt(res.x, Math.max(24, res.y - 160), res.x, res.y, 0.16, 0.30);
          }
        }
        if (m.hp <= 0) {
          this.handleMonsterKilled(st, m, Boolean(res.isCrit));
        }
      }
    },

    handleMonsterKilled(st, m, isCrit) {
      if (!st || !m || !m.alive) return;
      const save = getSave();
      m.alive = false;
      if (st.meleeSystem && st.meleeSystem.monsters) {
        st.meleeSystem.monsters.delete(m.uid);
      }
      if (st.petrifySystem && (m.isElite || m.combatTier === 'heavy' || isCrit)) {
        st.petrifySystem.triggerKillPetrify({
          x: m.x,
          y: m.y,
          radius: Math.max(28, Number(m.bodyRadius) || 36),
          hitX: m.x,
          hitY: m.y - 8,
          groundY: Math.min(st.height - 96, m.y + 66),
          isBoss: Boolean(m.isElite),
          name: m.name
        });
      }
      // 赤焰分裂虫死亡分裂为 2 只次生熔虫（不再二次分裂）
      if (m.splitsOnDeath && !m.isSplitChild && Array.isArray(st.monsters) && st.monsters.length < 10) {
        for (let ci = 0; ci < 2; ci += 1) {
          const child = Object.assign({}, m, {
            uid: `split_${Date.now()}_${ci}_${Math.floor(Math.random() * 999)}`,
            name: '次生熔虫',
            isSplitChild: true,
            splitsOnDeath: false,
            alive: true,
            maxHp: Math.max(12, Math.round((m.maxHp || 40) * 0.35)),
            hp: Math.max(12, Math.round((m.maxHp || 40) * 0.35)),
            bodyRadius: Math.max(18, Math.round((m.bodyRadius || 28) * 0.72)),
            x: Math.max(36, Math.min((st.width || 390) - 36, m.x + (ci === 0 ? -22 : 22))),
            score: 12
          });
          st.monsters.push(child);
        }
      }
      // 第5关护法精英击破同步点亮一尊四象镇魔柱
      if (Array.isArray(st.chaosFourSeals) && m.isElite) {
        for (let si = 0; si < st.chaosFourSeals.length; si += 1) {
          if (!st.chaosFourSeals[si].lit) {
            st.chaosFourSeals[si].lit = true;
            break;
          }
        }
      }
      st.killsCount = (st.killsCount || 0) + 1;
      st.score += (m.score || 20) + (isCrit ? 8 : 0);
      this.grantCombatKillExp(st, Math.max(16, Math.round((m.maxHp || 45) * (m.isElite ? 0.55 : 0.32))), m.level);
      if (Math.random() < (m.isElite ? 0.75 : 0.36)) {
        this.spawnSustainOrb(st, 'hp', m.x - 8, m.y);
      }
      if (Math.random() < (m.isElite ? 0.70 : 0.32)) {
        this.spawnSustainOrb(st, 'qi', m.x + 8, m.y);
      }
      if (st.playerStats && (Number(st.playerStats.lifeOnKill) || 0) > 0) {
        st.playerHp = Math.min(st.playerMaxHp || 120, (st.playerHp || 0) + Number(st.playerStats.lifeOnKill));
      }
      if (m.guaranteedTripleBeam && st.isGodBowPrologue && st.godBowPrologue && st.godBowPrologue.active) {
        st.godBowPrologue.triggerClimaxLootBeams({
          onLootBeamBurst: (beams) => this.triggerPrologueTripleBeams(st, beams)
        });
      }
      if (st.isTowerMode && st.tower) {
        const qDrop = LootEngine.rollTowerSpiritQuiverDrop(m.isGauntletGuard ? 'gauntlet_guard' : 'minion', st.tower.rng);
        this.spawnQuiverDrop(st, qDrop, m.x, m.y);
        if (st.tower.phase === 'climb') {
          st.tower.floorKills += 1;
          if (st.tower.floorKills >= st.tower.floorTargetKills) {
            const flCfg = TowerController.getFloorCfg(st.tower.floor);
            st.tower.accumulatedGold += (flCfg && flCfg.goldReward) || 45;
            st.tower.accumulatedEssence += (flCfg && flCfg.essenceReward) || 5;
            st.tower.highestFloorClearedThisRun = Math.max(st.tower.highestFloorClearedThisRun, st.tower.floor);
            if (st.tower.floor === 5) {
              TowerController.maybeActivateP1ResupplyBanner(st.tower, st);
            }
            AudioManager.playStinger('stinger_tower_clear');
            st.tower.floor += 1;
            st.tower.floorKills = 0;
            const nextCfg = TowerController.getFloorCfg(st.tower.floor);
            st.tower.floorName = nextCfg ? nextCfg.name : `第${st.tower.floor}层`;
            st.tower.floorTargetKills = (nextCfg && nextCfg.targetKills) || 8;
            st.actCfg.name = st.tower.floorName;
            st.actCfg.parallaxTheme = (nextCfg && nextCfg.theme) || 'tower_throne';
            seedAmbientParticles(st.pools.ambientPool, st.actCfg.parallaxTheme, st.width, st.height);
            if (st.tower.floor === 10) {
              AudioManager.playBgm('tower_gauntlet');
              this.spawnTowerGauntletWave(st, 1);
            } else {
              st.bannerText = `破层登顶！踏入【${st.tower.floorName}】！`;
              st.bannerTimer = 2.8;
            }
          }
        }
      } else {
        const lDrop = LootEngine.rollMainlineLeatherQuiverDrop(m, Boolean(isCrit), st.arrowsLeft);
        this.spawnQuiverDrop(st, lDrop, m.x, m.y);
        this.processKillLoot(st, m, false, m.x, m.y);
      }
    },

    spawnSustainOrb(st, kind, x, y) {
      if (!st) return;
      if (!Array.isArray(st.sustainOrbs)) st.sustainOrbs = [];
      if (st.sustainOrbs.length >= 24) return;
      st.sustainOrbs.push({
        kind: kind === 'qi' ? 'qi' : 'hp',
        x: Math.max(24, Math.min((st.width || 390) - 24, Number(x) || 195)),
        y: Math.max(84, Math.min((st.height || 844) - 110, Number(y) || 260)),
        vx: (Math.random() - 0.5) * 34,
        vy: -24 + Math.random() * 18,
        age: 0
      });
    },

    checkBossOrbDropThresholds(st) {
      if (!st || !st.boss || !st.boss.active) return;
      const b = st.boss;
      const ratio = (Number(b.hp) || 0) / Math.max(1, Number(b.maxHp) || 1);
      const mask = Number(b._orbThresholdMask) || 0;
      const thresholds = [
        { bit: 1, pct: 0.75 },
        { bit: 2, pct: 0.50 },
        { bit: 4, pct: 0.25 }
      ];
      let nextMask = mask;
      for (let i = 0; i < thresholds.length; i += 1) {
        const th = thresholds[i];
        if (ratio <= th.pct && (nextMask & th.bit) === 0) {
          nextMask |= th.bit;
          this.spawnSustainOrb(st, 'hp', b.x - 16, b.y + 12);
          this.spawnSustainOrb(st, 'qi', b.x + 16, b.y + 12);
        }
      }
      b._orbThresholdMask = nextMask;
    },

    fireMohistSentryBolt(st, sen) {
      if (!st || !sen) return;
      let target = null;
      let bestDist = Infinity;
      for (let i = 0; i < (st.monsters || []).length; i += 1) {
        const m = st.monsters[i];
        if (!m || !m.alive) continue;
        const d = Math.hypot(m.x - sen.x, m.y - sen.y);
        if (d < bestDist) {
          bestDist = d;
          target = { kind: 'monster', ref: m };
        }
      }
      if (!target && st.boss && st.boss.active) {
        target = { kind: 'boss', ref: st.boss };
      }
      if (!target) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const soloDps = Math.max(12, Number(st.playerStats && st.playerStats.estDps) || 30);
      const ratio = Math.min(0.144, Number(mp.sentrySingleDpsRatio) || 0.10);
      const boltDmg = Math.max(2, Math.round(soloDps * ratio));
      st.skillVfxList.push({
        type: 'thunder_chain',
        points: [{ x: sen.x, y: sen.y - 10 }, { x: target.ref.x, y: target.ref.y }],
        timer: 0.14,
        duration: 0.14
      });
      if (target.kind === 'monster') {
        const tm = target.ref;
        tm.hp = Math.max(0, tm.hp - boltDmg);
        tm.speed = Math.max(16, Math.round((tm.speed || 32) * 0.85 * 10) / 10);
        tm.hitFlashTimer = 0.05;
        // 严格锁死：fromSentry = true，绝不调用双吸与主动技触发器
        if (tm.hp <= 0) this.handleMonsterKilled(st, tm, false);
      } else {
        const tb = target.ref;
        const bOut = BossAI.applyBossHit(tb, boltDmg, false);
        tb.frostSlowTimer = Math.max(tb.frostSlowTimer || 0, 1.0);
        tb.frostSlowFactor = Math.min(tb.frostSlowFactor || 1.0, 0.85);
        this.checkBossOrbDropThresholds(st);
        if (bOut.defeated) this.handleBossDefeated(st);
      }
    },

    grantCombatKillExp(st, rawExp, explicitMonsterLv) {
      if (!st || st.isTutorial || st.isGodBowPrologue) return;
      const save = getSave();
      if (!save) return;
      const diffBaseLv = save.difficulty === 'hell' ? 49 : (save.difficulty === 'nightmare' ? 30 : 3);
      const stageOff = Math.max(0, (Number(st.stageLevel) || 1) - 1) * 2;
      const mLv = explicitMonsterLv !== undefined && Number(explicitMonsterLv) > 0
        ? Math.floor(Number(explicitMonsterLv))
        : Math.min(60, diffBaseLv + stageOff);
      const expRes = CharacterProgression.grantExp(save, rawExp, { monsterLevel: mLv });
      if (!expRes || expRes.gained <= 0) return;
      st.realtimeExpGranted = (st.realtimeExpGranted || 0) + expRes.gained;
      const prog = CharacterProgression.ensureProgressionState(save);
      const expReq = CharacterProgression.getExpRequiredForLevel(prog.level);
      const isParagon = prog.level >= CharacterProgression.MAX_LEVEL;
      st.playerLevel = prog.level;
      st.playerExp = isParagon ? (prog.paragonExp % expReq) : prog.exp;
      st.playerExpRequired = expReq;
      st.playerIsParagon = isParagon;
      st.unspentAttrPoints = prog.unspentPoints || 0;
      st.unspentSkillPoints = MartialArts.getAvailableMartialPoints(save);
      if (expRes.levelsGained > 0) {
        AudioManager.play('sfx_levelup_bangqing');
        if (!Array.isArray(st.skillVfxList)) st.skillVfxList = [];
        st.skillVfxList.push({
          type: 'levelup_ring',
          x: st.playerPosX || (st.width * 0.5),
          y: st.bowY || ((st.safeFloorY || (st.height - 40)) - 76),
          radius: 112,
          timer: 1.35,
          duration: 1.35
        });
        this.spawnFloatText(
          st,
          st.playerPosX || (st.width * 0.5),
          (st.bowY || ((st.safeFloorY || (st.height - 40)) - 76)) - 54,
          `晋升${prog.level}级！`,
          '#FAF6EA',
          15,
          true
        );
      }
    },

    triggerDantianRejuvenate(st) {
      if (!st) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const qiGain = Number(mp.rejuvenateQiGain) || 0;
      const shieldGain = Number(mp.rejuvenateShieldGain) || 0;
      if (qiGain > 0) {
        st.qi = Math.min(st.playerStats.qiCap || 100, (st.qi || 0) + qiGain);
      }
      if (shieldGain > 0) {
        st.playerShieldHp = Math.min(Math.round((st.playerMaxHp || 120) * 0.35), (st.playerShieldHp || 0) + shieldGain);
        st.playerShieldTimer = 4.5;
      }
    },

    maybeTriggerFreeEquipMartialProc(st, x, y, baseDmg) {
      if (!st || !st.playerStats) return;
      const fireCh = Number(st.playerStats.freeFireCrowChance) || 0;
      const thunderCh = Number(st.playerStats.freeThunderChance) || 0;
      if (fireCh > 0 && Math.random() < fireCh) {
        this.spawnFloatText(st, x, y - 34, '神兵触发·免费爆裂火鸦！', '#ff8c42', 14, true);
        this.triggerFireCrowBlast(st, x, y, baseDmg, 1.0);
      } else if (thunderCh > 0 && Math.random() < thunderCh) {
        this.spawnFloatText(st, x, y - 34, '神兵触发·免费九天雷罚！', '#d0a2ff', 14, true);
        this.triggerThunderChains(st, x, y, baseDmg);
      }
    },

    triggerFireCrowBlast(st, x, y, baseDmg, mult) {
      if (!st) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const rad = Math.max(82, Number(mp.fireCrowRadius) || 90);
      const dmgMult = Math.max(1.1, Number(mp.fireCrowDmgMult) || 1.2) * (mult || 1.0);
      const snowBonus = (st.actCfg && st.actCfg.id === 'snow_peak') ? 1.30 : 1.0;
      const aoeDmg = Math.max(12, Math.round((baseDmg || st.playerStats.atk || 20) * dmgMult * snowBonus * 0.72));
      st.skillVfxList.push({ type: 'fire_ring', x, y, radius: rad, timer: 0.42, duration: 0.42 });
      const vfxFire = DiabloVfx.getShared();
      for (let fk = 0; fk < 8; fk += 1) {
        const ang = (Math.PI * 2 * fk) / 8;
        vfxFire.spawnFlame(x + Math.cos(ang) * rad * 0.55, y + Math.sin(ang) * rad * 0.42, Math.cos(ang) * 28, -42, 64, 0.52, 0);
        vfxFire.spawnSpark(x, y, Math.cos(ang) * 76, Math.sin(ang) * 48 - 64, 10, 0.58, 0);
      }
      vfxFire.addTrauma(0.30);
      this.spawnBurstParticles(st, x, y, '#ff6b35', 14);
      for (let i = st.monsters.length - 1; i >= 0; i -= 1) {
        const om = st.monsters[i];
        if (!om || !om.alive) continue;
        if (Math.hypot(om.x - x, om.y - y) <= rad) {
          om.hp = Math.max(0, om.hp - aoeDmg);
          om.hitFlashTimer = 0.08;
          if (om.hp <= 0) {
            this.handleMonsterKilled(st, om, false);
          }
        }
      }
      // 留存 3.0 秒灼烧火海（专破高物抗精英）
      const fireDur = Number(mp.fireGroundDurationSec) || 3.0;
      const fireTickRatio = Number(mp.fireGroundDpsRatio) || 0.42;
      if (!Array.isArray(st.fireGroundZones)) st.fireGroundZones = [];
      if (st.fireGroundZones.length >= 4) st.fireGroundZones.shift();
      st.fireGroundZones.push({
        x,
        y,
        radius: Math.round(rad * 0.85),
        timer: fireDur,
        duration: fireDur,
        tickTimer: 0.5,
        tickDmg: Math.max(6, Math.round((st.playerStats.atk || 20) * fireTickRatio * 0.5))
      });
      if (st.boss && st.boss.active && Math.hypot(st.boss.x - x, st.boss.y - y) <= rad + 36) {
        const bRes = BossAI.applyBossHit(st.boss, aoeDmg, false);
        if (bRes.defeated) this.handleBossDefeated(st);
      }
    },

    triggerXuanmingFreeze(st, x, y) {
      if (!st) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const rad = Math.max(100, Number(mp.freezeRadius) || 112);
      const freezeDur = Math.max(1.2, Number(mp.freezeDurationSec) || 1.4);
      st.skillVfxList.push({ type: 'ice_ring', x, y, radius: rad, timer: 0.55, duration: 0.55 });
      const vfxIce = DiabloVfx.getShared();
      vfxIce.spawnDecal(x, y + 14, Math.max(116, rad * 1.45), 3.6);
      for (let ik = 0; ik < 6; ik += 1) {
        const ia = (Math.PI * 2 * ik) / 6;
        vfxIce.spawnSpark(x, y, Math.cos(ia) * 62, Math.sin(ia) * 42 - 36, 9, 0.46, 2);
      }
      this.spawnBurstParticles(st, x, y, '#70d6ff', 14);
      for (let i = 0; i < st.monsters.length; i += 1) {
        const m = st.monsters[i];
        if (m && m.alive && Math.hypot(m.x - x, m.y - y) <= rad) {
          m.freezeTimer = Math.max(m.freezeTimer || 0, freezeDur);
        }
      }
      for (let pi = 0; pi < (st.enemyProjectiles || []).length; pi += 1) {
        const pr = st.enemyProjectiles[pi];
        if (pr && pr.active && Math.hypot(pr.x - x, pr.y - y) <= rad) {
          pr.frozenTimer = Math.max(pr.frozenTimer || 0, freezeDur);
        }
      }
      if (st.boss && st.boss.active && Math.hypot(st.boss.x - x, st.boss.y - y) <= rad + 42) {
        st.boss.frostSlowTimer = Math.max(st.boss.frostSlowTimer || 0, freezeDur + 1.2);
        st.boss.frostSlowFactor = 0.60;
        this.spawnFloatText(st, st.boss.x, st.boss.y - 42, '玄冥冰封 · 首领迟缓！', '#70d6ff', 15, true);
      }
    },

    triggerThunderChains(st, originX, originY, baseDmg) {
      if (!st) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const chainCount = Math.max(4, Number(mp.thunderChainCount) || 5);
      const dmgMult = Math.max(1.1, Number(mp.thunderDmgMult) || 1.25);
      const hitDmg = Math.max(14, Math.round((baseDmg || st.playerStats.atk || 25) * dmgMult));
      const targets = [];
      for (let i = 0; i < st.monsters.length; i += 1) {
        if (st.monsters[i] && st.monsters[i].alive) targets.push({ kind: 'monster', ref: st.monsters[i] });
      }
      if (st.boss && st.boss.active) {
        targets.push({ kind: 'boss', ref: st.boss });
      }
      const points = [{ x: originX, y: originY }];
      let hits = 0;
      for (let k = 0; k < chainCount && targets.length > 0; k += 1) {
        const pick = targets[k % targets.length];
        const t = pick.ref;
        if (pick.kind === 'monster' && !t.alive) continue;
        if (pick.kind === 'boss' && !t.active) continue;
        points.push({ x: t.x, y: t.y });
        hits += 1;
        if (pick.kind === 'monster') {
          t.hp = Math.max(0, t.hp - hitDmg);
          t.freezeTimer = Math.max(t.freezeTimer || 0, 0.85);
          if (t.attackPhase === 'telegraph') {
            t.attackTimer = Math.min(t.telegraphDuration || 2.2, (t.attackTimer || 1) + 0.45);
          }
          t.hitFlashTimer = 0.09;
          if (t.hp <= 0) this.handleMonsterKilled(st, t, false);
        } else {
          const bRes = BossAI.applyBossHit(t, hitDmg, false, { breakPower: 1.2 });
          if (t.phase === 'telegraph') {
            t.phaseTimer = Math.min(t.phaseDuration || 3.2, t.phaseTimer + 0.35);
          }
          if (bRes.defeated) this.handleBossDefeated(st);
        }
      }
      if (points.length > 1) {
        st.skillVfxList.push({ type: 'thunder_chain', points, timer: 0.48, duration: 0.48 });
        const vfxBolt = DiabloVfx.getShared();
        for (let bk = 1; bk < points.length; bk += 1) {
          const bp0 = points[bk - 1];
          const bp1 = points[bk];
          vfxBolt.spawnBolt(bp0.x, bp0.y, bp1.x, bp1.y, 0.17, 0.46);
          vfxBolt.spawnSpark(bp1.x, bp1.y, (bk % 2 ? 1 : -1) * 48, -56, 11, 0.42, 2);
          vfxBolt.spawnSpark(bp1.x, bp1.y, (bk % 2 ? -1 : 1) * 36, -78, 9, 0.48, 2);
        }
        vfxBolt.addTrauma(0.32);
      }
      AudioManager.play('sky_beam');
      this.spawnFloatText(st, originX, originY - 24, `九天雷罚 · ${hits}道紫金电链！`, '#d6a2ff', 16, true);
    },

    triggerGaleArrowRain(st) {
      if (!st) return;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const dmgMult = Math.max(1.35, Number(mp.arrowRainDmgMult) || 1.5);
      const armorShred = Math.max(35, Number(mp.arrowRainArmorShred) || 45);
      const rainDmg = Math.max(20, Math.round((st.playerStats.atk || 25) * dmgMult));

      let clearedProjs = 0;
      for (let pi = 0; pi < (st.enemyProjectiles || []).length; pi += 1) {
        const pr = st.enemyProjectiles[pi];
        if (pr && pr.active) {
          pr.active = false;
          clearedProjs += 1;
          this.spawnBurstParticles(st, pr.x, pr.y, '#ffd84d', 6);
        }
      }
      if (clearedProjs > 0 && st.telemetry) {
        st.telemetry.projectilesIntercepted = (st.telemetry.projectilesIntercepted || 0) + clearedProjs;
        this.triggerDantianRejuvenate(st);
      }

      for (let i = st.monsters.length - 1; i >= 0; i -= 1) {
        const m = st.monsters[i];
        if (!m || !m.alive) continue;
        if (m.armorHp > 0) m.armorHp = Math.max(0, m.armorHp - armorShred);
        m.hp = Math.max(0, m.hp - rainDmg);
        m.hitFlashTimer = 0.12;
        if (m.hp <= 0) this.handleMonsterKilled(st, m, false);
      }
      if (st.boss && st.boss.active) {
        const bRes = BossAI.applyBossHit(st.boss, rainDmg, true, { breakPower: 2.0 });
        if (bRes.defeated) this.handleBossDefeated(st);
      }
      st.skillVfxList.push({ type: 'arrow_rain', timer: 0.95, duration: 0.95 });
      AudioManager.play('sky_beam');
      PlatformAdapter.vibrateShort('heavy');
      this.triggerBeamShake(0.16, 4.0);
      this.spawnFloatText(st, st.width * 0.5, st.height * 0.34, '疾风箭雨 · 清扫弹幕群削护甲！', '#ffd84d', 18, true);
    },

    spawnLegendaryBeam(st, equipmentItem, dropX, dropY) {
      if (!st || !equipmentItem) return null;
      const beam = st.pools.skyBeamPool.acquire();
      beam.id = equipmentItem.instanceId || `leg_${Date.now()}`;
      beam.x = Math.max(72, Math.min(st.width - 72, Number(dropX) || st.width * 0.5));
      beam.y = Math.max(st.height * 0.40, Math.min(st.height * 0.72, (Number(dropY) || st.height * 0.60) + 14));
      beam.rarity = equipmentItem.rarity || 'legendary';
      beam.itemData = equipmentItem;
      beam.label = equipmentItem.name;
      beam.spawnTime = st.env.clock;
      beam.age = 0;
      beam.collected = false;
      beam.collecting = false;
      beam.collectAnim = 0;

      this.triggerBeamShake(0.12, 3.8);
      this.spawnBurstParticles(st, beam.x, beam.y, '#F5C058', 16);
      AudioManager.play('sky_beam');
      PlatformAdapter.vibrateShort('heavy');
      st.bannerText = `暗金通天光束冲霄！爆出古宝传奇【${equipmentItem.name}】！点击光柱收入行囊！`;
      st.bannerTimer = 4.6;
      return beam;
    },

    processKillLoot(st, target, isBoss, dropX, dropY) {
      const save = getSave();
      const isAct1Stage3FirstClear = Boolean(
        isBoss &&
        st.actCfg &&
        st.actCfg.id === 'forest_mist' &&
        st.stageLevel === 3 &&
        !(save.statsRecord && save.statsRecord.act1Stage3FirstCleared)
      );
      const dropRes = LootEngine.rollKillDrops({
        target,
        isBoss,
        difficulty: save.difficulty,
        totalMF: st.playerStats.mf,
        unlockedBlueprints: save.unlockedBlueprints,
        isAct1Stage3FirstClear,
        enableBossLegendaryPity: Boolean(isBoss),
        bossKillsSinceLegendary: (save.statsRecord && save.statsRecord.bossKillsSinceLegendary) || 0
      });

      if (dropRes.guaranteedAct1Stage3Rare) {
        st.pendingAct1Stage3FirstClear = true;
        if (dropRes.equipment && dropRes.equipment.instanceId) {
          st.firstClearRewardItemId = dropRes.equipment.instanceId;
        }
      }
      if (isBoss) {
        const droppedLeg = Boolean(dropRes.equipment && LootEngine.isLegendaryRarity(dropRes.equipment.rarity));
        SaveContract.recordBossKillPity(save, droppedLeg);
      }

      for (let i = 0; i < dropRes.materials.length; i += 1) {
        const mat = dropRes.materials[i];
        st.lootBag.materials[mat.itemId] = (st.lootBag.materials[mat.itemId] || 0) + mat.qty;
      }
      if (dropRes.charm) {
        st.lootBag.charms.push(dropRes.charm);
        this.spawnFloatText(st, dropX, dropY - 26, `掉落【${dropRes.charm.name}】`, '#7ef5dd', 14, true);
      }
      if (dropRes.blueprint) {
        st.lootBag.blueprints.push(dropRes.blueprint);
        this.spawnFloatText(st, dropX, dropY - 42, `秘卷【${dropRes.blueprint.name}】`, '#ffd166', 15, true);
      }
      if (st.isTutorial && !st.tutorialGuaranteedDropGiven && !dropRes.equipment) {
        st.tutorialGuaranteedDropGiven = true;
        const starterMagic = LootEngine.generateEquipmentByRarity('magic', 'normal');
        if (starterMagic) {
          dropRes.equipment = starterMagic;
        }
      } else if (st.isTutorial && dropRes.equipment) {
        st.tutorialGuaranteedDropGiven = true;
      }
      if (dropRes.equipment) {
        if (dropRes.spawnSkyBeam) {
          this.spawnLegendaryBeam(st, dropRes.equipment, dropX, dropY);
        } else {
          st.lootBag.equipments.push(dropRes.equipment);
          if (!LootEngine.isCommonRarity(dropRes.equipment.rarity)) {
            const meta = LootEngine.getRarityMeta(dropRes.equipment.rarity);
            const prefix = dropRes.guaranteedAct1Stage3Rare ? '首通必掉珍品！' : '猎获 ';
            this.spawnFloatText(st, dropX, dropY - 24, `${prefix}${dropRes.equipment.name}`, meta.color, 15, true);
          }
        }
      }
    },

    spawnBurstParticles(st, x, y, color, count) {
      for (let i = 0; i < count; i += 1) {
        const p = st.pools.particlePool.acquire();
        const ang = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 110;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 30;
        p.size = 2 + Math.random() * 2.5;
        p.color = color;
        p.maxLife = 0.32 + Math.random() * 0.22;
      }
    },

    spawnFloatText(st, x, y, text, color, fontSize, isCrit) {
      const ft = st.pools.floatTextPool.acquire();
      ft.x = Math.max(46, Math.min(st.width - 46, x));
      ft.y = y;
      ft.vy = isCrit ? -48 : -34;
      ft.text = text;
      ft.color = color;
      ft.fontSize = fontSize || 15;
      ft.isCrit = Boolean(isCrit);
      ft.maxLife = isCrit ? 0.95 : 0.72;
    },

    triggerManualReload() {
      const st = this.combat;
      if (!st || st.paused) return { ok: false, message: '当前不在猎场中' };
      if (st.combatUnlocks && st.combatUnlocks.activeReload === false) {
        return { ok: false, message: '第3关解锁探囊换箭' };
      }
      if (st.reloading) {
        return this.tryActiveReloadTap();
      }
      if (st.magAmmo >= st.magMax) {
        return { ok: false, message: '连珠槽已满，无需换箭' };
      }
      st.reloading = true;
      st.reloadElapsed = 0;
      st.reloadProgress = 0;
      st.reloadTapMissed = false;
      st.reloadDuration = computeReloadDuration(st.playerStats, st.chillSlowTimer > 0);
      AudioManager.play('bow_draw');
      return { ok: true, duration: st.reloadDuration, message: '探囊换箭中，金色区轻点触发妙手连珠' };
    },

    tryActiveReloadTap() {
      const st = this.combat;
      if (!st || !st.reloading) return { ok: false, triggered: false };
      if (st.reloadTapMissed) {
        return { ok: false, triggered: false, missed: true };
      }
      const p = Number(st.reloadProgress) || 0;
      if (p >= 0.65 && p <= 0.85) {
        st.reloading = false;
        st.reloadElapsed = 0;
        st.reloadProgress = 0;
        st.reloadTapMissed = false;
        st.magAmmo = st.magMax || 6;
        st.perfectReloadBuffShots = 3;
        if (st.telemetry) {
          st.telemetry.perfectReloads = (st.telemetry.perfectReloads || 0) + 1;
        }
        this.triggerDantianRejuvenate(st);
        AudioManager.play('hit_crit');
        PlatformAdapter.vibrateShort('medium');
        this.spawnBurstParticles(st, st.width * 0.5, (st.bowY || st.height * 0.8) - 24, '#ffd84d', 12);
        this.spawnFloatText(st, st.width * 0.5, (st.bowY || st.height * 0.8) - 46, '妙手连珠！下三箭金芒+25%', '#ffd84d', 16, true);
        return { ok: true, triggered: true, perfectReloadBuffShots: 3 };
      }
      st.reloadTapMissed = true;
      this.spawnFloatText(st, st.width * 0.5, (st.bowY || st.height * 0.8) - 42, '稍偏时机，继续换箭', '#c0cad4', 12, false);
      return { ok: false, triggered: false, missed: true };
    },

    selectArrowSkill(skillId) {
      const st = this.combat;
      if (!st) return { ok: false };
      if (st.combatUnlocks && st.combatUnlocks.arrowSkills === false) {
        st.selectedArrowSkill = 'normal';
        return { ok: false, selected: 'normal', message: '第3关解锁主动箭技' };
      }
      if (!skillId || skillId === 'normal') {
        st.selectedArrowSkill = 'normal';
        return { ok: true, selected: 'normal' };
      }
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const effLv = (mp.effectiveLevels && mp.effectiveLevels[skillId]) || 0;
      if (effLv <= 0) {
        showToast('请先于修行加点中点亮此武艺心法');
        return { ok: false };
      }
      st.selectedArrowSkill = st.selectedArrowSkill === skillId ? 'normal' : skillId;
      AudioManager.play('hit_meat');
      return { ok: true, selected: st.selectedArrowSkill };
    },

    castUltimateSkill() {
      const st = this.combat;
      if (!st || st.paused) return { ok: false, message: '当前不在猎场中' };
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      const ultId = mp.ultSlot || '';
      const meta = MartialArts.getSkillMeta(ultId);
      const effLv = (mp.effectiveLevels && mp.effectiveLevels[ultId]) || 0;
      if (!meta || effLv <= 0) {
        showToast('请先参悟并装配二十级武艺大招');
        return { ok: false, message: '尚未装配大招' };
      }
      if (st.ultCooldown > 0) {
        showToast(`【${meta.name}】调息冷却中（余${st.ultCooldown.toFixed(1)}秒）`);
        return { ok: false, message: '大招冷却中' };
      }
      if ((st.qi || 0) < meta.qiCost) {
        showToast(`丹田内力不足（需内力${meta.qiCost}点）`);
        return { ok: false, message: '内力不足' };
      }
      st.qi = Math.max(0, (st.qi || 0) - meta.qiCost);
      st.ultCooldown = meta.cooldownSec || 12;
      st.ultCooldownMax = meta.cooldownSec || 12;
      if (st.telemetry) {
        st.telemetry.skillsCastCount = (st.telemetry.skillsCastCount || 0) + 1;
      }
      if (portraitSystem && typeof portraitSystem.triggerCombatCutin === 'function') {
        portraitSystem.triggerCombatCutin('ultimate', meta.name || '神弓绝技');
      }

      if (ultId === 'mohist_sentry') {
        const curCharges = st.sentryCharges === undefined ? 2 : st.sentryCharges;
        if (curCharges <= 0) {
          const waitSec = Math.max(1, Math.ceil(8.0 - (st.sentryRechargeTimer || 0)));
          showToast(`神机弩卫充能中（余${waitSec}秒恢复一发）`);
          return { ok: false, message: '弩卫充能中' };
        }
        st.sentryCharges = curCharges - 1;
        st.ultCooldown = 0.6;
        st.ultCooldownMax = 8.0;
        const maxTurrets = Math.max(2, Number(mp.sentryMaxTurrets) || (st.playerStats && st.playerStats.sentryMaxCount) || 2);
        if (!Array.isArray(st.mohistSentries)) st.mohistSentries = [];
        if (st.mohistSentries.length >= maxTurrets) {
          st.mohistSentries.shift(); // 超过在场上限时旧台自动解体腾位
        }
        const idxSlot = st.mohistSentries.length;
        const offsets = [-86, 86, 0];
        const sx = Math.max(36, Math.min(st.width - 36, (st.width * 0.5) + offsets[idxSlot % 3]));
        const sy = Math.min(st.height * 0.68, (st.safeFloorY || (st.height - 40)) - 122);
        st.mohistSentries.push({
          x: sx,
          y: sy,
          timer: 20.0,
          duration: 20.0,
          fireCd: 0.25
        });
        AudioManager.play('smith_hammer');
        this.spawnFloatText(st, sx, sy - 34, `神机弩卫架设（20秒）`, '#FFE29A', 15, true);
      } else if (ultId === 'gale_arrow_rain') {
        this.triggerGaleArrowRain(st);
      } else if (ultId === 'shanhai_war_soul') {
        const soulHp = Math.max(80, Math.round((st.playerMaxHp || 120) * Math.max(0.55, Number(mp.warSoulHpRatio) || 0.65)));
        const dur = Math.max(10, Number(mp.warSoulDurationSec) || 12);
        st.warSoul = {
          active: true,
          hp: soulHp,
          maxHp: soulHp,
          timer: dur,
          duration: dur,
          x: st.width * 0.5,
          y: Math.min(st.height * 0.66, (st.safeFloorY || st.height - 40) - 118)
        };
        AudioManager.play('sky_beam');
        PlatformAdapter.vibrateShort('heavy');
        this.spawnFloatText(st, st.warSoul.x, st.warSoul.y - 46, `山海战魂护法降临！气血${soulHp}`, '#ffd84d', 17, true);
      } else if (ultId === 'nine_heavens_thunder') {
        this.triggerThunderChains(st, st.width * 0.5, st.height * 0.45, st.playerStats.atk || 30);
      }
      return { ok: true, ultId, cooldown: st.ultCooldown };
    },

    toggleAutoPatrol() {
      const st = this.combat;
      if (!st) return { ok: false, enabled: false };
      if (!st.autoPatrolUnlocked) {
        showToast('首通本境镇关首领后即可解锁【巡山托管】');
        return { ok: false, enabled: false };
      }
      st.autoPatrolEnabled = !Boolean(st.autoPatrolEnabled);
      AudioManager.play('hit_meat');
      showToast(st.autoPatrolEnabled ? '巡山托管已开启（七成半射速，随时手控接管）' : '巡山托管已关闭');
      return { ok: true, enabled: st.autoPatrolEnabled };
    },

    stepAutoPatrolShot(st) {
      if (!st || st.paused || st.reloading) return false;
      if (st.magAmmo <= 0) {
        this.triggerManualReload();
        return false;
      }
      let tx = null;
      let ty = null;
      let bestPr = null;
      for (let i = 0; i < (st.enemyProjectiles || []).length; i += 1) {
        const pr = st.enemyProjectiles[i];
        if (!pr || !pr.active) continue;
        if (!bestPr || (pr.depthZ || 0) > (bestPr.depthZ || 0)) bestPr = pr;
      }
      if (bestPr) {
        tx = bestPr.x;
        ty = bestPr.y;
      } else if (st.boss && st.boss.active && st.boss.phase === 'telegraph') {
        const sc = st.boss.perspectiveScale || 1;
        tx = st.boss.x + (st.boss.weakOffsetX || 0) * sc;
        ty = st.boss.y + (st.boss.weakOffsetY || 0) * sc;
      } else {
        let bestM = null;
        for (let i = 0; i < st.monsters.length; i += 1) {
          const m = st.monsters[i];
          if (!m || !m.alive) continue;
          if (!bestM || (m.attackPhase === 'telegraph' && bestM.attackPhase !== 'telegraph') || ((m.depthZ || 0) > (bestM.depthZ || 0))) {
            bestM = m;
          }
        }
        if (bestM) {
          tx = bestM.x;
          ty = bestM.y;
        } else if (st.boss && st.boss.active) {
          tx = st.boss.x;
          ty = st.boss.y;
        }
      }
      if (tx === null || ty === null) return false;
      const autoAim = Object.assign({}, st.aim, {
        isAiming: true,
        drawElapsed: 0.30,
        chargeRatio: 0.90,
        crosshairX: tx,
        crosshairY: ty,
        impactX: tx,
        impactY: ty,
        impactCalibrated: true,
        windDrift: 0,
        gravityDrop: 0,
        arcHeight: 16,
        flightDuration: 0.14
      });
      this.fireCurrentArrow(st, true, autoAim);
      if (st.telemetry) {
        st.telemetry.autoPatrolShots = (st.telemetry.autoPatrolShots || 0) + 1;
      }
      return true;
    },

    fireCurrentArrow(st, isAutoPatrol, overrideAim) {
      const save = getSave();
      if (!st || st.paused || st.reloading) return false;
      if (st.magAmmo <= 0) {
        this.triggerManualReload();
        return false;
      }
      const baseAim = overrideAim || st.aim;
      const mp = (st.playerStats && st.playerStats.martialProfile) || {};
      let activeSkill = isAutoPatrol ? 'normal' : (st.selectedArrowSkill || 'normal');
      const skMeta = activeSkill !== 'normal' ? MartialArts.getSkillMeta(activeSkill) : null;
      if (skMeta) {
        if ((st.qi || 0) >= skMeta.qiCost && ((mp.effectiveLevels && mp.effectiveLevels[activeSkill]) || 0) > 0) {
          st.qi = Math.max(0, (st.qi || 0) - skMeta.qiCost);
          if (st.telemetry) st.telemetry.skillsCastCount = (st.telemetry.skillsCastCount || 0) + 1;
        } else {
          activeSkill = 'normal';
        }
      }

      let aimToUse = baseAim;
      if (activeSkill === 'soul_pierce' || mp.homingBossElite) {
        let bestWx = null;
        let bestWy = null;
        let bestD = mp.homingBossElite ? 220 : 180;
        if (st.boss && st.boss.active) {
          const sc = st.boss.perspectiveScale || 1;
          bestWx = st.boss.phase === 'telegraph' ? (st.boss.x + (st.boss.weakOffsetX || 0) * sc) : st.boss.x;
          bestWy = st.boss.phase === 'telegraph' ? (st.boss.y + (st.boss.weakOffsetY || 0) * sc) : st.boss.y;
          bestD = Math.hypot(bestWx - baseAim.crosshairX, bestWy - baseAim.crosshairY);
          if (bestD > 220) { bestWx = null; bestWy = null; }
        }
        if (bestWx === null) {
          for (let i = 0; i < st.monsters.length; i += 1) {
            const m = st.monsters[i];
            if (!m || !m.alive) continue;
            if (mp.homingBossElite && activeSkill !== 'soul_pierce' && !m.isElite) continue;
            const d = Math.hypot(m.x - baseAim.crosshairX, m.y - baseAim.crosshairY);
            const bonusD = m.attackPhase === 'telegraph' ? d * 0.5 : d;
            if (bonusD < bestD) {
              bestD = bonusD;
              bestWx = m.x;
              bestWy = m.y - 6;
            }
          }
        }
        if (bestWx !== null) {
          aimToUse = Object.assign({}, baseAim, {
            crosshairX: bestWx,
            crosshairY: bestWy,
            impactX: bestWx,
            impactY: bestWy,
            impactCalibrated: true
          });
        }
      }

      const isGodBowTrial = Boolean(st.trialBuff && st.trialBuff.isTrial);
      const perfectShot = isGodBowTrial || (st.perfectReloadBuffShots || 0) > 0;
      if (isGodBowTrial) {
        st.perfectReloadBuffShots = Math.max(3, st.perfectReloadBuffShots || 0);
      } else if (perfectShot) {
        st.perfectReloadBuffShots = Math.max(0, st.perfectReloadBuffShots - 1);
      }

      const shotArrow = Ballistics.spawnArrowShot(st.pools.arrowPool, aimToUse, st.width, st.height, st.env.windForce, st.playerStats, st.stageTier);
      shotArrow.isSplitArrow = false;
      shotArrow.skillId = activeSkill;
      shotArrow.perfectReload = perfectShot;
      const trialDmgMult = isGodBowTrial ? (Number(st.trialBuff.damageMultiplier) || 4.5) : 1.0;
      const isMulti = activeSkill === 'fan_volley' || activeSkill === 'multi_shot';
      shotArrow.skillDmgMult = (activeSkill === 'soul_pierce'
        ? (mp.soulPierceDmgBonus || 1.0)
        : (isMulti ? (mp.fanDmgScale || 0.75) : 1.0)) * trialDmgMult;
      shotArrow.pierceChance = Math.max(
        activeSkill === 'soul_pierce' ? (mp.soulPierceChance || 0.25) : 0,
        Number(mp.soulPierceChance) || 0
      );
      if (isGodBowTrial) {
        shotArrow.isArmorPierce = true;
      }

      if (activeSkill === 'explosive_fire_crow' || activeSkill === 'flame_blast_arrow') {
        shotArrow.elementalType = 'fire';
      } else if (activeSkill === 'xuanming_freeze' || activeSkill === 'frost_nova_arrow') {
        shotArrow.elementalType = 'ice';
      }

      if ((st.meteorPierceArrows || 0) > 0) {
        shotArrow.isMeteorPierce = true;
        shotArrow.isArmorPierce = true;
        st.meteorPierceArrows -= 1;
        if (!st.isTowerMode && save.materials && (Number(save.materials.arrow_meteor_pierce) || 0) > 0) {
          save.materials.arrow_meteor_pierce -= 1;
          if (save.materials.arrow_meteor_pierce <= 0) delete save.materials.arrow_meteor_pierce;
        }
      } else if (st.armorPierceArrows > 0) {
        shotArrow.isArmorPierce = true;
        st.armorPierceArrows -= 1;
        if (!st.isTowerMode && save.materials && (Number(save.materials.arrow_armor_pierce) || 0) > 0) {
          save.materials.arrow_armor_pierce -= 1;
          if (save.materials.arrow_armor_pierce <= 0) delete save.materials.arrow_armor_pierce;
        }
      }

      if (!shotArrow.elementalType) {
        const usedCoat = CampProfessions.consumeOneElementalCoatingCharge(save);
        if (usedCoat) {
          shotArrow.elementalType = usedCoat.element;
          st.usedElementalCoating = true;
        }
      }

      if (isGodBowTrial && activeSkill !== 'fan_volley') {
        const trialCount = Math.max(3, Math.floor(Number(st.trialBuff.multiShotCount) || 5));
        const halfSpread = Math.floor(trialCount / 2);
        for (let ti = -halfSpread; ti <= halfSpread; ti += 1) {
          if (ti === 0) continue;
          const offX = ti * 30;
          const trialAim = Object.assign({}, aimToUse, {
            crosshairX: Math.max(20, Math.min(st.width - 20, aimToUse.crosshairX + offX)),
            impactX: Math.max(20, Math.min(st.width - 20, aimToUse.impactX + offX))
          });
          const trialArr = Ballistics.spawnArrowShot(st.pools.arrowPool, trialAim, st.width, st.height, st.env.windForce, st.playerStats, st.stageTier);
          trialArr.isSplitArrow = false;
          trialArr.skillId = 'normal';
          trialArr.perfectReload = true;
          trialArr.skillDmgMult = shotArrow.skillDmgMult;
          trialArr.isArmorPierce = true;
          trialArr.elementalType = 'ice';
        }
      }

      if (activeSkill === 'fan_volley' || activeSkill === 'multi_shot') {
        const vid = (st.volleySeq = (st.volleySeq || 1) + 1);
        shotArrow.volleyId = vid;
        st.volleyHitMap[vid] = {};
        const totalFan = Math.max(5, Math.min(15, Number(mp.fanArrowCount) || 5));
        const half = Math.floor(totalFan / 2);
        const stepPx = Math.max(16, Math.round(160 / Math.max(2, totalFan - 1)));
        for (let fi = -half; fi <= half; fi += 1) {
          if (fi === 0) continue;
          const offX = fi * stepPx;
          const fanAim = Object.assign({}, aimToUse, {
            crosshairX: Math.max(20, Math.min(st.width - 20, aimToUse.crosshairX + offX)),
            impactX: Math.max(20, Math.min(st.width - 20, aimToUse.impactX + offX))
          });
          const fanArr = Ballistics.spawnArrowShot(st.pools.arrowPool, fanAim, st.width, st.height, st.env.windForce, st.playerStats, st.stageTier);
          fanArr.isSplitArrow = false;
          fanArr.skillId = activeSkill;
          fanArr.volleyId = vid;
          fanArr.perfectReload = perfectShot;
          fanArr.skillDmgMult = shotArrow.skillDmgMult;
          fanArr.isArmorPierce = shotArrow.isArmorPierce;
          fanArr.elementalType = shotArrow.elementalType;
        }
      }

      if (st.tripleVolleyTimer > 0 || st.fiveGoldenVolleyTimer > 0) {
        const offsets = st.fiveGoldenVolleyTimer > 0 ? [-42, -21, 21, 42] : [-28, 28];
        for (let si = 0; si < offsets.length; si += 1) {
          const cloneAim = Object.assign({}, aimToUse, {
            crosshairX: Math.max(24, Math.min(st.width - 24, aimToUse.crosshairX + offsets[si])),
            impactX: Math.max(24, Math.min(st.width - 24, aimToUse.impactX + offsets[si]))
          });
          const splitArrow = Ballistics.spawnArrowShot(st.pools.arrowPool, cloneAim, st.width, st.height, st.env.windForce, st.playerStats, st.stageTier);
          splitArrow.isSplitArrow = true;
          splitArrow.isArmorPierce = shotArrow.isArmorPierce;
        }
      }

      st.lastArrowShot = {
        startX: shotArrow.startX,
        startY: shotArrow.startY,
        targetX: shotArrow.targetX,
        targetY: shotArrow.targetY,
        windDrift: shotArrow.windDrift,
        gravityDrop: shotArrow.gravityDrop,
        angle: shotArrow.angle
      };

      const reloadUnlocked = !st.combatUnlocks || st.combatUnlocks.activeReload !== false;
      if (reloadUnlocked) {
        st.magAmmo = Math.max(0, (st.magAmmo || 1) - 1);
      } else {
        st.magAmmo = st.magMax || 6;
      }
      st.arrowsFired = (st.arrowsFired || 0) + 1;
      if (!st.infiniteBaseArrows && st.arrowsLeft > 0) {
        st.arrowsLeft -= 1;
        SaveContract.consumeInFlightArrow(save);
      }
      AudioManager.play('arrow_shot');
      if (reloadUnlocked && st.magAmmo <= 0) {
        this.triggerManualReload();
      }
      return true;
    },

    handleAimStart(touchId, tx, ty) {
      const st = this.combat;
      if (!st || st.paused) return false;
      const metrics = getMetrics();

      const collectedBeam = LootEngine.tryCollectSkyBeamAt(st.pools.skyBeamPool.getActiveList(), tx, ty);
      if (collectedBeam && collectedBeam.itemData) {
        collectedBeam.collecting = true;
        collectedBeam.collectAnim = 0;
        st.lootBag.equipments.unshift(collectedBeam.itemData);
        AudioManager.play('sky_beam');
        PlatformAdapter.vibrateShort('medium');
        this.spawnFloatText(st, collectedBeam.x, collectedBeam.y - 36, `已收入行囊：${collectedBeam.label}`, '#D49B38', 16, true);
        return true;
      }

      if (st.reloading) {
        this.tryActiveReloadTap();
        return true;
      }

      const ringY = Math.round(Math.min(st.height * 0.72, (st.safeFloorY || (st.height - 34)) - 92));
      if (Math.abs(ty - ringY) <= 26 && tx >= 42 && tx <= st.width - 42) {
        this.triggerPlayerSidestep(tx);
        return true;
      }

      if (st.aim.isAiming) return false;

      if (st.isTowerMode && st.tower && st.tower.p1Banner && st.tower.p1Banner.visible) {
        st.tower.p1Banner.visible = false;
      }

      st.aim.isAiming = true;
      st.aim.touchId = touchId;
      st.aim.rawTouchX = tx;
      st.aim.rawTouchY = ty;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.holdAutoFireTimer = 0;
      st.autoFiredThisHold = false;
      Ballistics.updateAimState(st.aim, 0.001, st.width, st.height, st.playerStats, metrics.safeTop, {
        windForce: st.env.windForce,
        stageTier: st.stageTier,
        monsters: st.monsters,
        boss: st.boss
      });
      AudioManager.play('bow_draw');
      return true;
    },

    handleAimMove(touchId, tx, ty) {
      const st = this.combat;
      if (!st || st.paused || !st.aim.isAiming) return;
      if (st.aim.touchId !== null && st.aim.touchId !== undefined && touchId !== st.aim.touchId) {
        return;
      }
      const metrics = getMetrics();
      st.aim.rawTouchX = tx;
      st.aim.rawTouchY = ty;
      Ballistics.updateAimState(st.aim, 0.001, st.width, st.height, st.playerStats, metrics.safeTop, {
        windForce: st.env.windForce,
        stageTier: st.stageTier,
        monsters: st.monsters,
        boss: st.boss
      });
    },

    triggerPlayerSidestep(tx0) {
      const st = this.combat; if (!st || st.paused) return { ok: false };
      if (st.playerBoneCage && st.playerBoneCage.active && st.playerBoneCage.hp > 0) {
        showToast('身陷白骨牢笼！请连射三箭粉碎牢笼后再闪身！');
        return { ok: false, caged: true };
      }
      const tx = Math.max(48, Math.min(st.width - 48, Number(tx0) || st.width * 0.5)), fx = typeof st.playerPosX === 'number' ? st.playerPosX : st.width * 0.5;
      st.playerMoveFromX = fx; st.playerMoveTargetX = tx; st.playerMoveElapsed = 0; st.playerMoveDuration = 0.16;
      st.playerMoveTrail = [{ x: fx, timer: 0.22, duration: 0.22 }, { x: fx + (tx - fx) * 0.45, timer: 0.18, duration: 0.18 }];
      AudioManager.play('melee_light');
      if (AutoEquipSystem.isMeleeWeapon(getSave() && getSave().equipped && getSave().equipped.mainHand)) this.triggerPlayerMeleeAttack('thrust', tx, st.height * 0.5);
      return { ok: true, fromX: fx, targetX: tx };
    },
    triggerPlayerMeleeAttack(mk, tx0, ty0) {
      const st = this.combat; if (!st || st.paused) return { ok: false };
      let k = mk || 'auto';
      if (k === 'auto') { st.meleeComboStep = ((st.meleeComboStep || 0) % 3) + 1; st.meleeComboResetTimer = 1.4; k = st.meleeComboStep === 3 ? 'heavy' : 'light'; }
      const hv = k === 'heavy' || k === 'slam', th = k === 'thrust', sx = typeof st.playerPosX === 'number' ? st.playerPosX : st.width * 0.5, sy = Math.min(st.height * 0.72, (st.safeFloorY || (st.height - 34)) - 92), tx = typeof tx0 === 'number' ? tx0 : sx, ty = typeof ty0 === 'number' ? ty0 : st.height * 0.48;
      st.playerMeleeAction = { moveKind: k, comboStep: st.meleeComboStep || 1, phase: 'windup', phaseTimer: 0, elapsed: 0, totalDuration: 0.42, startX: sx, startY: sy, targetX: tx, targetY: ty, afterimages: [0.25, 0.55, 0.82].map((f) => ({ x: sx + (tx - sx) * f, y: sy + (ty - sy) * f })) };
      AudioManager.play('melee_' + (hv || th ? k : 'light'));
      const rch = k === 'slam' ? 145 : (hv ? 120 : 100), dmg = Math.max(8, Math.round(((st.playerStats && st.playerStats.atk) || 24) * (k === 'slam' ? 2.1 : (k === 'heavy' ? 1.55 : (th ? 1.25 : 1)))));
      let hc = 0, so = 0;
      (st.enemyProjectiles || []).forEach((pr) => {
        if (!pr || !pr.active || Math.hypot(pr.x - tx, pr.y - ty) > rch + (pr.radius || 15)) return;
        if ((pr.hp = Math.max(0, (Number(pr.hp) || 1) - 1)) <= 0) {
          pr.active = false; so += 1; hc += 1;
          if (st.telemetry) st.telemetry.projectilesIntercepted = (st.telemetry.projectilesIntercepted || 0) + 1;
          const qg = pr.qiReward || 12; st.qi = Math.min((st.playerStats && st.playerStats.qiCap) || 100, (Number(st.qi) || 0) + qg);
          AudioManager.play('ice_shatter'); this.spawnBurstParticles(st, pr.x, pr.y, '#9cf2ff', 16);
          st.skillVfxList.push({ type: 'ice_ring', x: pr.x, y: pr.y, radius: 48, timer: 0.34, duration: 0.34 });
          DiabloVfx.getShared().spawnDecal(pr.x, pr.y + 16, 86, 2.8);
          this.spawnFloatText(st, pr.x, pr.y - 14, `劈碎冰球！凝神+${qg}`, '#9cf2ff', 15, true);
        }
      });
      st.monsters.forEach((m) => {
        if (!m || !m.alive || Math.hypot(m.x - tx, m.y - ty) > rch + (m.bodyRadius || 32)) return;
        m.hp = Math.max(0, m.hp - dmg); m.hitFlashTimer = 0.075; m.hitSquashTimer = 0.14; hc += 1;
        this.spawnBurstParticles(st, m.x, m.y, hv ? '#ffb830' : '#7ef5dd', hv ? 14 : 8);
        this.spawnFloatText(st, m.x, m.y - 16, `${hv ? '重劈' : '斩击'} -${dmg}`, hv ? '#ffd452' : '#d6f8ff', hv ? 17 : 14, hv);
        if (m.hp <= 0) this.handleMonsterKilled(st, m, hv);
      });
      if (st.boss && st.boss.active && Math.hypot(st.boss.x - tx, st.boss.y - ty) <= rch + (st.boss.bodyRadius || 54)) {
        const b = BossAI.applyBossHit(st.boss, dmg, hv, {}); st.boss.hitFlashTimer = 0.075; hc += 1;
        this.spawnBurstParticles(st, st.boss.x, st.boss.y, hv ? '#ffb830' : '#7ef5dd', 14);
        this.spawnFloatText(st, st.boss.x, st.boss.y - 24, `${hv ? '重劈' : '斩击'} -${b.finalDamage || dmg}`, '#ffd452', 17, hv);
        if (b.defeated) this.handleBossDefeated(st);
      }
      DiabloVfx.getShared().spawnSlash(tx, ty, hv ? 172 : 138, hv ? -0.32 : -0.16, 0.24, (st.meleeComboStep % 2 === 1) ? -1 : 1);
      if (hc > 0 && (hv || th)) {
        const msHit = k === 'slam' ? 65 : (k === 'heavy' ? 55 : 45);
        this.triggerUnifiedHitStop(st, msHit);
        DiabloVfx.getShared().addTrauma(k === 'slam' ? 0.48 : (k === 'heavy' ? 0.38 : 0.26));
        st.verticalShakeTimer = 0.15; st.verticalShakeAmp = k === 'slam' ? 4 : (k === 'heavy' ? 3.5 : 3);
        PlatformAdapter.vibrateShort(hv ? 'heavy' : 'light');
      }
      return { ok: true, moveKind: k, hitCount: hc, shatteredOrbs: so, hitStopMs: Math.round((st.hitStopTimer || 0) * 1000) };
    },

    handleAimEnd(touchId) {
      const st = this.combat;
      if (!st || st.paused || !st.aim.isAiming) return;
      if (st.aim.touchId !== null && st.aim.touchId !== undefined && touchId !== undefined && touchId !== st.aim.touchId) {
        return;
      }
      const save = getSave();
      const mainEq = save && save.equipped ? save.equipped.mainHand : null;
      if (AutoEquipSystem.isMeleeWeapon(mainEq)) {
        const kind = (st.aim.chargeRatio || 0) >= 0.65 ? 'heavy' : 'auto';
        this.triggerPlayerMeleeAttack(kind, st.aim.crosshairX, st.aim.crosshairY);
      } else if (!st.autoFiredThisHold && !st.reloading) {
        this.fireCurrentArrow(st, false);
      }
      st.aim.isAiming = false;
      st.aim.touchId = null;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.aim.isLocked = false;
      st.holdAutoFireTimer = 0;
      st.autoFiredThisHold = false;
    },

    cancelAim(touchId) {
      const st = this.combat;
      if (!st || !st.aim || !st.aim.isAiming) return;
      if (st.aim.touchId !== null && st.aim.touchId !== undefined && touchId !== undefined && touchId !== st.aim.touchId) {
        return;
      }
      st.aim.isAiming = false;
      st.aim.touchId = null;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.aim.isLocked = false;
    },

    cancelAllInputs() {
      const st = this.combat;
      if (!st || !st.aim) return;
      st.aim.isAiming = false;
      st.aim.touchId = null;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.aim.isLocked = false;
      st.aim.focusHeld = false;
      st.nineTailSlowTimer = 0;
      st.timeScale = 1.0;
      this._focusTouchId = null;
      this._focusToggleLocked = false;
    },

    handleFocusStart(touchId) {
      const st = this.combat;
      if (!st || st.paused) return;
      if (st.aim.focusHeld && this._focusToggleLocked) {
        st.aim.focusHeld = false;
        this._focusToggleLocked = false;
        this._focusTouchId = null;
        return;
      }
      if (st.qi <= 4) {
        showToast('丹田内力不足，稍候回气或回村服食蛇胆熊胆');
        return;
      }
      this._focusTouchId = touchId;
      this._focusTouchDownMs = Date.now();
      this._focusToggleLocked = false;
      st.aim.focusHeld = true;
      if (portraitSystem && typeof portraitSystem.triggerCombatCutin === 'function') {
        portraitSystem.triggerCombatCutin('focus', '凝神屏息');
      }
      if (st.isTutorial) {
        st.tutorialFocusUsed = true;
      }
    },

    handleFocusEnd(touchId) {
      const st = this.combat;
      if (!st) return;
      if (this._focusTouchId !== null && touchId !== undefined && touchId !== this._focusTouchId) {
        return;
      }
      this._focusTouchId = null;
      const heldMs = Date.now() - (this._focusTouchDownMs || 0);
      if (st.aim.focusHeld && heldMs > 0 && heldMs < 240) {
        this._focusToggleLocked = true;
        return;
      }
      this._focusToggleLocked = false;
      st.aim.focusHeld = false;
    },

    useBeltTaixuElixir() {
      return { ok: false, message: '已全面移除手动药水，击败怪物自动磁吸赤血珠与青灵珠' };
    },

    selectDesperatePrescription(rxId) {
      const st = this.combat;
      if (!st || !st.desperateModal || !RESCUE_PRESCRIPTIONS[rxId]) return false;
      st.desperateModal.selectedPrescription = rxId;
      return true;
    },

    requestBossSupplyAd(entrySource, explicitPrescriptionId) {
      const st = this.combat;
      const save = getSave();
      if (!st || !st.boss || !st.boss.active) {
        showToast('首领现身后方可调取军需补给包');
        return false;
      }
      const remain = this.getBossSupplyRemaining(st);
      if (remain <= 0) {
        showToast('本场首领战军需补给次数已用尽');
        return false;
      }
      const fromDesperate = entrySource === 'desperate';
      const rxId = (explicitPrescriptionId && RESCUE_PRESCRIPTIONS[explicitPrescriptionId])
        ? explicitPrescriptionId
        : ((st.desperateModal && st.desperateModal.selectedPrescription) || 'survive_bell');
      const rxSpec = RESCUE_PRESCRIPTIONS[rxId] || RESCUE_PRESCRIPTIONS.survive_bell;
      st.paused = true;
      st.aim.isAiming = false;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;

      const applyGrantedRescue = (channelTag) => {
        const rw = AdManager.BOSS_SUPPLY_REWARDS;
        const maxHp = st.playerMaxHp || 120;
        st.bossSupplyUsed = (Number(st.bossSupplyUsed) || 0) + 1;
        if (!save.materials || typeof save.materials !== 'object') {
          save.materials = {};
        }

        if (fromDesperate && rxId === 'survive_bell') {
          st.playerHp = maxHp;
          st.playerInvulnTimer = 3.0;
          st.playerShieldHp = Math.max(st.playerShieldHp || 0, Math.round(maxHp * 0.35));
          st.playerShieldTimer = 3.0;
          st.armorPierceArrows = (Number(st.armorPierceArrows) || 0) + rw.armorPierceArrows;
          save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + rw.armorPierceArrows;
          st.arrowsLeft = (Number(st.arrowsLeft) || 0) + rw.ironArrows;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + rw.ironArrows;
          SaveContract.addInFlightArrows(save, rw.ironArrows);
          st.enemyProjectiles = [];
          if (st.boss && st.boss.active) {
            st.boss.phase = 'staggered';
            st.boss.phaseTimer = 3.0;
            st.boss.warningLabel = '金钟震岳 · 震晕破绽 3.0秒';
          }
          (st.monsters || []).forEach((m) => {
            if (m && m.alive) m.freezeTimer = Math.max(m.freezeTimer || 0, 3.0);
          });
          st.heroBuffTimer = rw.heroBuffDurationSec;
          st.heroBuffDuration = rw.heroBuffDurationSec;
          st.heroBuffDmgBonus = rw.heroBuffDmgBonus;
          st.heroBuffDrawSpeedBonus = rw.heroBuffDrawSpeedBonus;
        } else if (fromDesperate && rxId === 'boss_finisher') {
          const halfHp = Math.round(maxHp * 0.50);
          st.playerHp = st.playerHp <= 0 ? halfHp : Math.min(maxHp, Math.max(halfHp, st.playerHp + halfHp));
          st.playerInvulnTimer = 1.8;
          st.fiveGoldenVolleyTimer = 12.0;
          st.tripleVolleyTimer = Math.max(st.tripleVolleyTimer || 0, 12.0);
          st.armorPierceArrows = (Number(st.armorPierceArrows) || 0) + rw.armorPierceArrows;
          save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + rw.armorPierceArrows;
          st.arrowsLeft = (Number(st.arrowsLeft) || 0) + rw.ironArrows;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + rw.ironArrows;
          SaveContract.addInFlightArrows(save, rw.ironArrows);
          st.heroBuffTimer = 15.0;
          st.heroBuffDuration = 15.0;
          st.heroBuffDmgBonus = 0.45;
          st.heroBuffDrawSpeedBonus = 0.30;
        } else if (fromDesperate && rxId === 'quiver_pierce') {
          const apGain = 20;
          const addIron = Math.max(rw.ironArrows, 48 - Math.max(0, Number(st.arrowsLeft) || 0));
          st.armorPierceArrows = (Number(st.armorPierceArrows) || 0) + apGain;
          save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + apGain;
          st.arrowsLeft = (Number(st.arrowsLeft) || 0) + addIron;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + addIron;
          SaveContract.addInFlightArrows(save, rw.ironArrows);
          const healAmt = Math.round(maxHp * rw.hpHealRatio);
          st.playerHp = st.playerHp <= 0 ? healAmt : Math.min(maxHp, st.playerHp + healAmt);
          st.playerInvulnTimer = rw.reviveInvulnSec;
          st.heroBuffTimer = rw.heroBuffDurationSec;
          st.heroBuffDuration = rw.heroBuffDurationSec;
          st.heroBuffDmgBonus = rw.heroBuffDmgBonus;
          st.heroBuffDrawSpeedBonus = rw.heroBuffDrawSpeedBonus;
        } else {
          st.armorPierceArrows = (Number(st.armorPierceArrows) || 0) + rw.armorPierceArrows;
          save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + rw.armorPierceArrows;
          st.arrowsLeft = (Number(st.arrowsLeft) || 0) + rw.ironArrows;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + rw.ironArrows;
          SaveContract.addInFlightArrows(save, rw.ironArrows);
          const healAmt = Math.round(maxHp * rw.hpHealRatio);
          st.playerHp = st.playerHp <= 0 ? healAmt : Math.min(maxHp, st.playerHp + healAmt);
          if (st.playerHp <= healAmt) st.playerInvulnTimer = rw.reviveInvulnSec;
          st.heroBuffTimer = rw.heroBuffDurationSec;
          st.heroBuffDuration = rw.heroBuffDurationSec;
          st.heroBuffDmgBonus = rw.heroBuffDmgBonus;
          st.heroBuffDrawSpeedBonus = rw.heroBuffDrawSpeedBonus;
        }

        st.desperateModal = { visible: false, reason: '', selectedPrescription: 'survive_bell' };
        this.outOfArrowsPrompt = false;
        st.paused = false;
        SaveContract.persistSave(save);

        const nextRemain = this.getBossSupplyRemaining(st);
        AudioManager.play('sky_beam');
        PlatformAdapter.vibrateShort('heavy');
        this.triggerHeroAssistBanner(
          'lu_qingzhou',
          fromDesperate ? `【${rxSpec.shortTitle}】生效！${rxSpec.desc}` : '军需补给已到！破甲箭十五、羽箭二十、侠气贯弓十五秒！',
          `${channelTag || '侠客急援'} · 本场余 ${nextRemain}/${st.bossSupplyMax}`
        );
        showToast(fromDesperate
          ? `【${rxSpec.shortTitle}】救援成功！${rxSpec.desc}`
          : '军需补给生效！破甲灵箭+15、羽箭+20、侠气贯弓15秒！');
      };

      if (fromDesperate && SaveContract.getRescueVoucherCount(save) > 0) {
        const vr = SaveContract.consumeRescueVoucher(save);
        if (vr && vr.ok) {
          applyGrantedRescue('免费救急券核销');
          return true;
        }
      }

      const fallbackMode = AdManager.getNoAdFallbackMode ? AdManager.getNoAdFallbackMode({ saveState: save }) : 'free';
      return AdManager.showBossSupplyAd(
        {
          saveState: save,
          noAdFallbackMode: fallbackMode === 'free' ? true : undefined,
          reasonLabel: fromDesperate
            ? (fallbackMode === 'free' ? `限时免费救援·${rxSpec.shortTitle}` : `观驿报领${rxSpec.shortTitle}`)
            : '侠客急援·补给包'
        },
        (res) => {
          if (!this.combat || this.combat !== st) return;
          if (!res || res.rewarded !== true) {
            showToast((res && res.message) || '提前关闭驿报，未发放军需补给');
            if (fromDesperate && st.desperateModal && st.desperateModal.visible) {
              st.paused = true;
            } else {
              st.paused = false;
            }
            return;
          }
          applyGrantedRescue(fallbackMode === 'free' ? '限时免费救援' : '驿报救援');
        }
      );
    },

    retreatFromDesperate() {
      const st = this.combat;
      if (!st) return;
      st.desperateModal = { visible: false, reason: '' };
      st.paused = false;
      this.concludeRound();
    },

    requestAssistRefill() {
      const st = this.combat;
      const save = getSave();
      if (!st) return;
      const assistHeroes = ['lu_qingzhou', 'xiao_hanyi', 'heroine_archer'];
      const pickedHero = assistHeroes[(save.dailyAssist ? save.dailyAssist.usedCount : 0) % assistHeroes.length];
      AdGuard.requestRewardedAction(
        save,
        '猎场紧急补箭',
        (res) => {
          if (!this.combat || this.combat !== st) return;
          st.arrowsLeft += 18;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + 18;
          SaveContract.addInFlightArrows(save, 18);
          st.paused = false;
          this.outOfArrowsPrompt = false;
          SaveContract.persistSave(save);
          const assistState = AdGuard.ensureDailyAssistState(save);
          const maxCnt = assistState.maxCount || ReleaseConfig.DAILY_FREE_ASSIST_MAX;
          const remainCnt = res.remaining !== null && res.remaining !== undefined
            ? res.remaining
            : AdGuard.getRemainingFreeAssists(save);
          const quotaLine = res.mode === 'free_hero_assist'
            ? `今日剩余免费援助 ${remainCnt}/${maxCnt} 次`
            : '侠客飞援羽箭已入囊';
          AudioManager.play('hit_crit');
          this.triggerHeroAssistBanner(pickedHero, '侠客仗义援手（猎场紧急补箭 +18支）！', quotaLine);
        },
        (errMsg, code) => {
          showToast(errMsg);
          if (code !== 'user_cancelled' && this.combat === st && st.arrowsLeft <= 0) {
            this.outOfArrowsPrompt = false;
            this.concludeRound();
          }
        }
      );
    },

    concludeRound() {
      if (this.isConcluding) return null;
      const st = this.combat;
      if (!st) return null;
      this.isConcluding = true;
      this.combat = null;
      this.outOfArrowsPrompt = false;
      this._focusTouchId = null;
      this._focusToggleLocked = false;
      this.hideAssistBanner();
      AudioManager.playBgm('camp');

      try {
        const allData = getAllData();
        const save = getSave();

        if (st.isTowerMode && st.tower) {
          const tRes = TowerController.settleTowerRun(save, st.tower);
          const gearLines = (tRes.equipments || []).map((eq, eqIdx) => {
            const rMeta = LootEngine.getRarityMeta(eq.rarity);
            const effectPart = eq.legendaryEffectName ? ` · 特效：${eq.legendaryEffectName}` : '';
            const isFcFirst = Boolean(tRes.floor10Cleared && !st.wasStageClearedBeforeRun && eqIdx === 0);
            return {
              entryType: 'gear',
              equipmentId: eq.instanceId || '',
              uniqueId: eq.uniqueId || '',
              baseId: eq.baseId || '',
              slot: eq.slot || '',
              subType: eq.subType || '',
              name: eq.name,
              rarity: eq.rarity,
              firstClearStatus: isFcFirst ? 'first_clear' : '',
              label: `[${rMeta.label}] ${eq.name}（${formatStatsLine(eq.stats)}${effectPart}）`
            };
          });
          if (tRes.floor10Cleared && st.wasStageClearedBeforeRun) {
            gearLines.push({
              entryType: 'first_clear_claimed',
              equipmentId: 'bow_xingtian_earthbreaker',
              uniqueId: 'bow_xingtian_earthbreaker',
              slot: 'mainHand',
              subType: 'two_hand_bow',
              name: '刑天断岳弓',
              rarity: 'legendary',
              firstClearStatus: 'already_claimed',
              alreadyClaimed: true,
              label: '[首通已领] 刑天断岳弓'
            });
          }
          appendBestiaryScrollGearLines(st, gearLines, allData);
          const towerDefeated = Boolean(st.playerHp <= 0 && !tRes.floor10Cleared);
          let towerDefeatSummary = null;
          if (towerDefeated) {
            SaveContract.applyDefeatWoundedState(save, Date.now(), { skipPersist: true });
            const bossRemovedPct = (st.boss && st.boss.maxHp > 0)
              ? Math.round(Math.max(0, Math.min(100, (1 - Math.max(0, st.boss.hp) / st.boss.maxHp) * 100)))
              : Math.round(Math.max(0, Math.min(100, ((st.tower && st.tower.floor ? st.tower.floor : 1) / 10) * 100)));
            const tIronAdd = 2;
            const tMeatAdd = 1;
            save.materials.refined_iron = (Number(save.materials.refined_iron) || 0) + tIronAdd;
            save.materials.meat_boar = (Number(save.materials.meat_boar) || 0) + tMeatAdd;
            SaveContract.persistSave(save);
            towerDefeatSummary = {
              reason: 'hp_zero',
              targetType: st.boss ? 'boss' : 'wave',
              targetName: st.boss ? st.boss.name : `通天塔第${(st.tower && st.tower.floor) || 1}层`,
              removedPct: bossRemovedPct,
              remainingPct: Math.max(0, 100 - bossRemovedPct),
              killsCount: st.killsCount || 0,
              weaknessTip: '短板提示：塔内妖魔攻势凶猛，建议先赴药圃调息熬汤，并往铁匠铺淬炼护甲后再登塔！',
              guaranteedLoot: [
                { itemId: 'refined_iron', name: '基础碎铁', qty: tIronAdd, rarity: 'magic' },
                { itemId: 'meat_boar', name: '山猪肉', qty: tMeatAdd, rarity: 'magic' }
              ]
            };
          } else {
            SaveContract.restoreCampHealthFull(save, Date.now(), { skipPersist: true });
            SaveContract.persistSave(save);
          }
          const settlement = Object.assign({}, tRes, {
            score: st.score,
            bossDefeated: Boolean(tRes.floor10Cleared),
            isDefeat: towerDefeated,
            defeatReason: towerDefeated ? 'hp_zero' : '',
            defeatSummary: towerDefeatSummary,
            isFirstClear: Boolean(tRes.floor10Cleared && !st.wasStageClearedBeforeRun),
            isRepeatClear: Boolean(tRes.floor10Cleared && st.wasStageClearedBeforeRun),
            doubleApplied: false,
            materialLines: [
              { itemId: 'gold', kind: 'gold', name: '猎金', qty: tRes.goldGain, goldAmount: tRes.goldGain, rarity: 'rare' },
              { itemId: 'essence', kind: 'essence', name: '玄铁精粹', qty: tRes.essenceGain, essenceAmount: tRes.essenceGain, rarity: 'unique' }
            ],
            gearLines,
            bountyClaimed: false
          });
          onConcluded({ settlement, followup: null });
          return { settlement, followup: null };
        }

        const activeBeams = st.pools.skyBeamPool.getActiveList();
        for (let i = 0; i < activeBeams.length; i += 1) {
          if (!activeBeams[i].collected && activeBeams[i].itemData) {
            activeBeams[i].collected = true;
            st.lootBag.equipments.unshift(activeBeams[i].itemData);
          }
        }

        SaveContract.refundInFlightArrows(save, { skipPersist: true });

        if (st.isGodBowPrologue && st.godBowPrologue && st.godBowPrologue.active) {
          const earlyPayload = st.godBowPrologue.finishTrial({});
          save.prologueCompleted = true;
          if (earlyPayload && earlyPayload.starterReward && earlyPayload.starterReward.itemId) {
            const rid = earlyPayload.starterReward.itemId;
            st.lootBag.materials[rid] = (st.lootBag.materials[rid] || 0) + (earlyPayload.starterReward.qty || 1);
          }
        } else if (st.isGodBowPrologue) {
          save.prologueCompleted = true;
        }

        if ((st.isTutorial || st.isGodBowPrologue) && st.lootBag.equipments.length === 0) {
          const starterLoot = LootEngine.generateEquipmentByRarity('magic', 'normal');
          if (starterLoot) {
            st.lootBag.equipments.push(starterLoot);
          }
        }

        const rules = allData.scenes.rules;
        const doubleApplied = st.score >= (rules.doubleHarvestScore || 330);
        const mult = doubleApplied ? 2 : 1;

        const prices = allData.equipment.lootPrices || {};
        const materialLines = [];
        const matKeys = Object.keys(st.lootBag.materials);
        for (let i = 0; i < matKeys.length; i += 1) {
          const k = matKeys[i];
          const finalQty = st.lootBag.materials[k] * mult;
          save.materials[k] = (save.materials[k] || 0) + finalQty;
          const matMeta = SaveContract.getMaterialMeta(k);
          materialLines.push({
            itemId: k,
            kind: 'material',
            name: (prices[k] && prices[k].name) || (matMeta && matMeta.name) || '山海奇珍',
            qty: finalQty,
            rarity: (matMeta && matMeta.rarity) || (prices[k] && prices[k].rarity) || 'magic'
          });
        }

        const gearLines = [];
        const autoSmeltOn = Boolean(save.settings && save.settings.autoSmeltCommon);
        let autoSmeltedCount = 0;
        let autoSmeltedEssence = 0;
        let autoSmeltedIron = 0;
        for (let i = 0; i < st.lootBag.equipments.length; i += 1) {
          const eq = st.lootBag.equipments[i];
          if (autoSmeltOn && LootEngine.isCommonRarity(eq.rarity)) {
            const sm = SaveContract.smeltCommonEquipmentToEssence(save, eq);
            if (sm.smelted) {
              autoSmeltedCount += 1;
              autoSmeltedEssence += sm.essenceGain;
              autoSmeltedIron += sm.ironGain || 0;
              continue;
            }
          }
          const bagRes = SaveContract.addEquipmentToBag(save, eq);
          if (bagRes.added) {
            const rMeta = LootEngine.getRarityMeta(eq.rarity);
            const effectPart = eq.legendaryEffectName ? ` · 特效：${eq.legendaryEffectName}` : '';
            const isFcEq = Boolean(
              st.bossDefeated
              && !st.wasStageClearedBeforeRun
              && st.firstClearRewardItemId
              && eq.instanceId === st.firstClearRewardItemId
            );
            gearLines.push({
              entryType: 'gear',
              equipmentId: eq.instanceId || '',
              uniqueId: eq.uniqueId || '',
              baseId: eq.baseId || '',
              slot: eq.slot || '',
              subType: eq.subType || '',
              name: eq.name,
              rarity: eq.rarity,
              firstClearStatus: isFcEq ? 'first_clear' : '',
              label: `[${rMeta.label}] ${eq.name}（${formatStatsLine(eq.stats)}${effectPart}）`
            });
          }
          if (bagRes.notice) {
            gearLines.push({
              entryType: 'overflow_convert',
              goldGain: bagRes.goldGain || 0,
              essenceGain: bagRes.essenceGain || 0,
              rarity: 'magic',
              label: `[折算] ${bagRes.notice}`
            });
          }
        }
        if (autoSmeltedCount > 0) {
          gearLines.push({
            entryType: 'auto_smelt',
            essenceGain: autoSmeltedEssence,
            ironGain: autoSmeltedIron,
            rarity: 'magic',
            label: `[凡品熔炉] ${autoSmeltedCount}件凡品已自动熔为玄铁精粹 ×${autoSmeltedEssence}`
          });
        }

        for (let i = 0; i < st.lootBag.charms.length; i += 1) {
          const ch = st.lootBag.charms[i];
          const chRes = SaveContract.addCharmToStash(save, ch);
          if (chRes.added) {
            gearLines.push({ entryType: 'charm', charmId: ch.charmId || ch.type || 'small_charm', name: ch.name, rarity: 'rare', label: `[灵符] ${ch.name}` });
          }
          if (chRes.notice) {
            gearLines.push({
              entryType: 'overflow_convert',
              goldGain: chRes.goldGain || 0,
              essenceGain: 0,
              rarity: 'magic',
              label: `[折算] ${chRes.notice}`
            });
          }
        }

        for (let i = 0; i < st.lootBag.blueprints.length; i += 1) {
          const bp = st.lootBag.blueprints[i];
          if (!save.unlockedBlueprints.includes(bp.blueprintId)) {
            save.unlockedBlueprints.push(bp.blueprintId);
          }
          gearLines.push({ entryType: 'blueprint', blueprintId: bp.blueprintId, name: bp.name, rarity: 'unique', label: `[新图谱] ${bp.name}` });
        }

        appendBestiaryScrollGearLines(st, gearLines, allData);

        const isFirstClear = Boolean(st.bossDefeated && !st.wasStageClearedBeforeRun);
        const isRepeatClear = Boolean(st.bossDefeated && st.wasStageClearedBeforeRun);
        if (st.bossDefeated && st.stageClearKey) {
          if (!save.statsRecord.clearedStageKeys || typeof save.statsRecord.clearedStageKeys !== 'object') {
            save.statsRecord.clearedStageKeys = {};
          }
          save.statsRecord.clearedStageKeys[st.stageClearKey] = true;
          if (st.pendingAct1Stage3FirstClear || st.stageClearKey === 'forest_mist_s3') {
            save.statsRecord.act1Stage3FirstCleared = true;
          }
          if (isFirstClear && !gearLines.some((g) => g && g.firstClearStatus === 'first_clear')) {
            const firstGearLine = gearLines.find((g) => g && (g.entryType === 'gear' || g.entryType === 'blueprint' || g.entryType === 'charm'));
            if (firstGearLine) firstGearLine.firstClearStatus = 'first_clear';
          } else if (isRepeatClear) {
            const repeatSigByAct = {
              forest_mist: { id: 'bp_twin_star_hxbow', name: '《双星连珠轻弩图谱》', rarity: 'rare', subType: 'blueprint' },
              snow_peak: { id: 'leg_houyi_sun_bow', name: '后羿落日弓', rarity: 'legendary', subType: 'two_hand_bow' },
              shennong_gorge: { id: 'leg_qingqiu_nine_tail_pendant', name: '青丘九尾佩', rarity: 'legendary', subType: 'talisman' }
            };
            const actKey = st.actCfg ? st.actCfg.id : 'forest_mist';
            const sig = repeatSigByAct[actKey] || repeatSigByAct.forest_mist;
            gearLines.push({
              entryType: 'first_clear_claimed',
              equipmentId: sig.id,
              uniqueId: sig.id,
              blueprintId: sig.subType === 'blueprint' ? sig.id : '',
              subType: sig.subType,
              name: sig.name,
              rarity: sig.rarity,
              firstClearStatus: 'already_claimed',
              alreadyClaimed: true,
              label: `[首通已领] ${sig.name}`
            });
          }
        }

        SaveContract.consumeRoundBuffAfterHunt(save);
        const pkgAfterHunt = AssetLoader.getSubpackageExport('pkg_loot');
        if (pkgAfterHunt && pkgAfterHunt.GhostMerchantSystem && typeof pkgAfterHunt.GhostMerchantSystem.markPostHuntFreeRefresh === 'function') {
          pkgAfterHunt.GhostMerchantSystem.markPostHuntFreeRefresh(save);
        }

        save.statsRecord.roundsPlayed = (save.statsRecord.roundsPlayed || 0) + 1;
        if (st.bossDefeated) {
          save.statsRecord.bossesDefeated = (save.statsRecord.bossesDefeated || 0) + 1;
          if (!Array.isArray(save.statsRecord.defeatedBossIds)) {
            save.statsRecord.defeatedBossIds = [];
          }
          const defeatedIds = st.defeatedBossIdList || [];
          for (let i = 0; i < defeatedIds.length; i += 1) {
            if (!save.statsRecord.defeatedBossIds.includes(defeatedIds[i])) {
              save.statsRecord.defeatedBossIds.push(defeatedIds[i]);
            }
          }
        }
        if (st.score > (save.statsRecord.highestScore || 0)) {
          save.statsRecord.highestScore = st.score;
        }

        const fullRoundExp = Math.max(
          25,
          Math.round((st.score || 0) * 0.65 + (st.killsCount || 0) * 18 + (st.bossDefeated ? 160 : 0))
        );
        const alreadyRealtime = Math.max(0, Math.floor(Number(st.realtimeExpGranted) || 0));
        const remainExpGain = Math.max(st.bossDefeated ? 40 : 10, fullRoundExp - alreadyRealtime);
        const expRes = CharacterProgression.grantExp(save, remainExpGain);
        const totalExpThisHunt = alreadyRealtime + (expRes ? expRes.gained : 0);
        const questUpdate = QuestEngine.recordQuestEvent(save, 'hunt_complete', {
          actId: st.actCfg ? st.actCfg.id : '',
          difficulty: save.difficulty,
          kills: Math.max(1, st.killsCount || 0),
          bossDefeated: Boolean(st.bossDefeated),
          defeatedBossIds: st.defeatedBossIdList || [],
          usedElementalCoating: Boolean(st.usedElementalCoating),
          defeatedTorsoImmuneElite: Boolean(st.defeatedTorsoImmuneElite)
        });
        if (st.isDailyAffixChallenge && st.bossDefeated && typeof SaveContract.completeDailyFixedAffixChallenge === 'function') {
          const dcOut = SaveContract.completeDailyFixedAffixChallenge(save);
          if (dcOut && dcOut.ok && !dcOut.alreadyCleared) {
            materialLines.push({
              itemId: 'gold',
              kind: 'gold',
              name: '每日词缀赏金',
              qty: dcOut.goldGain,
              goldAmount: 0,
              rarity: 'rare'
            });
          }
        }
        OnlineSeedSync.postOpenDataScore(save, st.score);

        let campaignCutsceneActId = '';
        if (st.bossDefeated) {
          const pkgLoot = AssetLoader.getSubpackageExport('pkg_loot');
          if (pkgLoot && pkgLoot.CampaignFourActsV2 && typeof pkgLoot.CampaignFourActsV2.settleFourActMilestoneRewards === 'function') {
            const cOut = pkgLoot.CampaignFourActsV2.settleFourActMilestoneRewards(save, {
              actId: st.actCfg ? st.actCfg.id : '',
              stageLevel: st.stageLevel || 1,
              bossDefeated: true,
              defeatedBossIds: st.defeatedBossIdList || []
            });
            if (cOut && Array.isArray(cOut.rewardMessages) && cOut.rewardMessages.length > 0) {
              showToast(cOut.rewardMessages[0]);
            }
            if (cOut && cOut.triggerCutsceneActId) {
              campaignCutsceneActId = cOut.triggerCutsceneActId;
            }
          }
        }

        let followup = null;
        if (campaignCutsceneActId) {
          followup = { type: 'cutscene25d', actId: campaignCutsceneActId };
        }
        const allowFollowup = !ReleaseConfig.isFeatureEnabled || ReleaseConfig.isFeatureEnabled('ENABLE_FOLLOWUP_STORY');
        if (!followup && allowFollowup && !st.isTutorial) {
          if (st.bossDefeated && save.difficulty !== 'normal') {
            const encCfg = allData.dialogues.encounters;
            if (Math.random() < (encCfg.triggerChanceOnBossWin || 0.18)) {
              const pool = encCfg.pool || [];
              followup = {
                type: 'encounter',
                data: pool[Math.floor(Math.random() * pool.length)]
              };
              save.statsRecord.encountersMet = (save.statsRecord.encountersMet || 0) + 1;
            }
          } else if (!st.bossDefeated && st.timeLeft <= 0.05) {
            followup = { type: 'comfort' };
          }
          if (!followup) {
            const bfTalk = StoryEngine.rollPostHuntBonfire(save);
            if (bfTalk) {
              followup = {
                type: 'bonfire',
                data: Object.assign({}, bfTalk, {
                  artMeta: AssetManifest.getPortraitRenderMeta(bfTalk.charId)
                })
              };
            }
          }
        }

        const isOutOfArrowsFail = Boolean(
          !st.bossDefeated
          && !st.isTutorial
          && !st.isGodBowPrologue
          && !st.infiniteBaseArrows
          && !st.normalArrowsInfinite
          && (Number(st.arrowsLeft) || 0) <= 0
        );
        const isHpZeroFail = Boolean(st.playerHp <= 0);
        const isTimeOutFail = Boolean(!st.bossDefeated && !st.isTutorial && !st.isGodBowPrologue && st.timeLeft <= 0.05);
        const hasAnyLootBeforeFloor = (gearLines.length + materialLines.length) > 0;
        const isDefeat = Boolean(
          isHpZeroFail
          || isOutOfArrowsFail
          || isTimeOutFail
          || (!st.bossDefeated && !st.isTutorial && !st.isGodBowPrologue && !hasAnyLootBeforeFloor)
        );
        const defeatReason = isHpZeroFail
          ? 'hp_zero'
          : (isOutOfArrowsFail ? 'arrows_empty' : (isTimeOutFail ? 'time_up' : (isDefeat ? 'retreat_empty' : '')));

        let defeatSummary = null;
        if (isDefeat) {
          SaveContract.applyDefeatWoundedState(save, Date.now(), { skipPersist: true });

          const guaranteedLoot = [];
          let hasIronLine = false;
          let hasMeatLine = false;
          for (let mi = 0; mi < materialLines.length; mi += 1) {
            const ml = materialLines[mi];
            if (!ml) continue;
            if (ml.itemId === 'refined_iron' || ml.itemId === 'ore_cold_iron') hasIronLine = true;
            if (ml.itemId === 'meat_boar' || ml.itemId === 'meat_deer' || ml.itemId === 'meat_hare' || ml.itemId === 'meat_boss_prime') hasMeatLine = true;
            guaranteedLoot.push({ itemId: ml.itemId, name: ml.name, qty: ml.qty, rarity: ml.rarity || 'magic' });
          }
          if (!hasIronLine) {
            const ironFloor = 2;
            save.materials.refined_iron = (Number(save.materials.refined_iron) || 0) + ironFloor;
            materialLines.push({ itemId: 'refined_iron', kind: 'material', name: '基础碎铁', qty: ironFloor, rarity: 'magic' });
            guaranteedLoot.unshift({ itemId: 'refined_iron', name: '基础碎铁', qty: ironFloor, rarity: 'magic' });
          }
          if (!hasMeatLine) {
            const meatFloor = 1;
            save.materials.meat_boar = (Number(save.materials.meat_boar) || 0) + meatFloor;
            materialLines.push({ itemId: 'meat_boar', kind: 'material', name: '山猪肉', qty: meatFloor, rarity: 'magic' });
            guaranteedLoot.push({ itemId: 'meat_boar', name: '山猪肉', qty: meatFloor, rarity: 'magic' });
          }

          let removedPct = 0;
          let targetType = 'wave';
          let targetName = (st.actCfg && st.actCfg.name) || '迷雾荒野波次';
          if (st.boss && st.boss.maxHp > 0) {
            targetType = 'boss';
            targetName = st.boss.name || '镇关首领';
            removedPct = Math.round(Math.max(0, Math.min(100, (1 - Math.max(0, st.boss.hp) / st.boss.maxHp) * 100)));
          } else {
            const spawnScore = Math.max(80, Number(rules && rules.bossSpawnScore) || 150);
            const scoreRatio = Math.min(0.95, (Number(st.score) || 0) / spawnScore);
            let monsterDmgRatio = 0;
            if (Array.isArray(st.monsters) && st.monsters.length > 0) {
              let totM = 0;
              let dmgM = 0;
              for (let mIdx = 0; mIdx < st.monsters.length; mIdx += 1) {
                const mm = st.monsters[mIdx];
                if (mm && mm.maxHp > 0) {
                  totM += mm.maxHp;
                  dmgM += Math.max(0, mm.maxHp - Math.max(0, mm.hp));
                }
              }
              if (totM > 0) monsterDmgRatio = dmgM / totM;
            }
            removedPct = Math.round(Math.max(0, Math.min(98, Math.max(scoreRatio, monsterDmgRatio * 0.65) * 100)));
          }

          const breaksDone = (st.telemetry && Number(st.telemetry.breaksCount)) || 0;
          let weaknessTip = '短板提示：输出火力仍差火候，建议赴铁匠铺淬炼长弓与箭矢破甲后再战！';
          if (defeatReason === 'hp_zero') {
            if (breaksDone === 0) {
              weaknessTip = '短板提示：未能及时射破蓄力红圈遭重击，善用【凝神屏息】锁定破绽或淬炼护甲！';
            } else if ((st.playerMaxHp || 120) <= 160) {
              weaknessTip = '短板提示：当前护体气血偏薄，建议赴药圃熬制固本灵汤(+15%气血)并强化防具！';
            } else {
              weaknessTip = '短板提示：强敌连番猛攻失守，建议先赴药圃调息并前往铁匠铺淬炼护甲再战！';
            }
          } else if (defeatReason === 'arrows_empty') {
            weaknessTip = '短板提示：箭囊提前耗尽未及破关，出猎前请补足羽箭并多瞄准要害暴击节箭！';
          } else if (defeatReason === 'time_up') {
            weaknessTip = '短板提示：时限已至未能破敌，建议前往铁匠铺强化弓箭攻击并优先击杀精英！';
          }

          defeatSummary = {
            reason: defeatReason,
            bossId: (st.boss && st.boss.id) || (st.actCfg && st.actCfg.bossId) || '',
            targetType,
            targetName,
            removedPct,
            remainingPct: Math.max(0, 100 - removedPct),
            killsCount: st.killsCount || 0,
            weaknessTip,
            guaranteedLoot: guaranteedLoot.slice(0, 4)
          };
        } else {
          SaveContract.restoreCampHealthFull(save, Date.now(), { skipPersist: true });
        }

        SaveContract.persistSave(save);

        const settlement = {
          actId: st.actCfg ? st.actCfg.id : '',
          stageLevel: st.stageLevel || 1,
          score: st.score,
          bossDefeated: st.bossDefeated,
          isDefeat,
          defeatReason,
          defeatSummary,
          isFirstClear,
          isRepeatClear,
          isTutorialSettlement: Boolean(st.isTutorial),
          doubleApplied,
          materialLines,
          gearLines,
          expGained: totalExpThisHunt,
          levelsGained: expRes ? expRes.levelsGained : 0,
          currentLevel: expRes ? expRes.level : 1,
          questNewlyReady: (questUpdate && questUpdate.newlyReady) || [],
          combatTelemetry: st.telemetry ? Object.assign({}, st.telemetry) : {},
          bountyClaimed: false
        };
        onConcluded({ settlement, followup: isDefeat ? null : followup });
        return { settlement, followup: isDefeat ? null : followup };
      } finally {
        this.isConcluding = false;
      }
    }
  };

  return controller;
}

module.exports = {
  HUNT_BASE_QUIVER_FLOOR,
  CALIBRATED_STAGE_BATCH_COUNT,
  STAGE_WAVE_PRESSURE_30,
  RESCUE_PRESCRIPTIONS,
  resolveStageWavePressure,
  createHuntController,
  formatStatsLine,
  resolveStageCombatBalance,
  resolveCombatUnlocks,
  computePlayerHitbox,
  isProjectileInPlayerHitbox,
  computeReloadDuration,
  isStageAutoPatrolUnlocked
};
