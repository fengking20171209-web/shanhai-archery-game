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
  if (stats.allResist) parts.push(`全抗+${stats.allResist}%`);
  if (stats.mf) parts.push(`寻宝率+${stats.mf}%`);
  if (stats.bossTimeSave) parts.push(`减扣时${stats.bossTimeSave}秒`);
  if (stats.stayExtend) parts.push(`停留+${Math.round(stats.stayExtend * 100)}%`);
  return parts.length > 0 ? parts.join(' · ') : '朴实无华';
}

/**
 * 三境 60 FPS 狩猎核心实战与结算控制器（纯 JS、零 DOM，适配微信小游戏 Canvas 2D）
 * 完整承载：写实抛物线横风拉弓、多指凝神屏息、三大镇关首领破招、第40重三阶段【吞天饕餮】、
 * 暗金通天光柱、侠客援手补箭与人声播报、在途羽箭托管与防重入结算闭环。
 */
function createHuntController(deps) {
  const getSave = deps.getSave;
  const getAllData = deps.getAllData;
  const getMetrics = deps.getMetrics;
  const getCanvas = deps.getCanvas;
  const showToast = deps.showToast || (() => {});
  const onConcluded = deps.onConcluded || (() => {});

  const controller = {
    combat: null,
    isConcluding: false,
    outOfArrowsPrompt: false,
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
      this.shakeTimer = Math.max(this.shakeTimer, Number(durationSec) || 0.3);
    },

    triggerBeamShake(durationSec, maxAmpPx) {
      const dur = Number(durationSec) || 0.12;
      this.beamShakeDuration = dur;
      this.beamShakeTimer = dur;
      this.beamShakeMaxAmp = Number(maxAmpPx) || 3.8;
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

      const effStats = SaveContract.computeEffectiveStats(save);
      if (save.materials && (Number(save.materials.arrow_armor_pierce) || 0) > 0) {
        effStats.armorPen = (effStats.armorPen || 0) + 6;
      }
      if ((save.arrows || 0) + (effStats.extraArrows || 0) <= 0) {
        const msg = '羽箭已耗尽！请先购置羽箭或点侠客援手补箭';
        showToast(msg);
        return { ok: false, message: msg };
      }

      AudioManager.stopVoice();
      AudioManager.playBgm(actCfg.id);
      const stageProfile = resolveStageProfile(allData, actCfg, save, opts && opts.stageLevel);
      const tier = stageProfile.tier;
      const bringBase = SaveContract.reserveHuntArrows(save, 36);
      const totalRoundArrows = bringBase + effStats.extraArrows;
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

      const windScale = typeof tier.windScale === 'number' ? tier.windScale : 1.0;
      const rawInitWind = actCfg.windRange[0] + Math.random() * (actCfg.windRange[1] - actCfg.windRange[0]);
      const initWind = windScale <= 0.001 ? 0 : rawInitWind * windScale;
      const firstNextInterval = randomInRange(tier.spawnIntervalMinSec || 2.2, tier.spawnIntervalMaxSec || 3.0);

      this.combat = {
        actCfg,
        isTowerMode: false,
        infiniteBaseArrows: false,
        tower: null,
        quiverDrops: [],
        tripleVolleyTimer: 0,
        towerOverseerActive: false,
        chaosArrayNode: null,
        iceNova: null,
        tentacles: [],
        enemyProjectiles: [],
        stageLevel: stageProfile.stageLevel,
        stageTier: tier,
        lastSpawnIntervalSec: Math.round(firstNextInterval * 100) / 100,
        playerStats: effStats,
        width: w,
        height: h,
        timeLeft: allData.scenes.rules.roundDurationSec || 60,
        score: 0,
        initialArrows: totalRoundArrows,
        arrowsLeft: totalRoundArrows,
        arrowsFired: 0,
        arrowsGainedInCombat: 0,
        armorPierceArrows: Math.max(0, Math.floor(Number(save.materials && save.materials.arrow_armor_pierce) || 0)),
        meteorPierceArrows: Math.max(0, Math.floor(Number(save.materials && save.materials.arrow_meteor_pierce) || 0)),
        extraArrowsGranted: effStats.extraArrows,
        qi: effStats.qiCap,
        playerMaxHp: Math.max(100, Number(effStats.maxHp) || 100),
        playerHp: Math.max(100, Number(effStats.maxHp) || 100),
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
          reason: ''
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
        bannerText: `踏入${actCfg.name}：按住拖动指哪瞄哪，松手即发箭！`,
        bannerTimer: 3.2,
        scrollsDropped: 0,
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
      this.beamShakeTimer = 0;
      this._focusTouchId = null;
      this._focusToggleLocked = false;
      this.hideAssistBanner();

      if (opts && opts.directBoss) {
        this.combat.score = Math.max(this.combat.score, allData.scenes.rules.bossSpawnScore || 150);
        this.summonActBoss(this.combat);
      }

      return { ok: true, combat: this.combat };
    },

    /**
     * 启动通天塔·不周试炼（1-10 层 / 第 10 层毁灭王座·巴尔战）
     */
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

      this.combat = {
        actCfg: towerActCfg,
        isTowerMode: true,
        infiniteBaseArrows: true,
        tower: session,
        quiverDrops: [],
        tripleVolleyTimer: 0,
        towerOverseerActive: session.phase === 'floor10_phase1',
        chaosArrayNode: null,
        iceNova: null,
        tentacles: [],
        enemyProjectiles: [],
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
        playerMaxHp: Math.max(120, Number(effStats.maxHp) || 120),
        playerHp: Math.max(120, Number(effStats.maxHp) || 120),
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
      this.beamShakeTimer = 0;
      this._focusTouchId = null;
      this._focusToggleLocked = false;
      this.hideAssistBanner();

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

      // 五波全灭恢复 25% 气血进入阶段二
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
      // 模拟真身气血跌破 75% 触发召唤幽紫幻身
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

    resize(width, height) {
      if (!this.combat) return;
      this.combat.width = width;
      this.combat.height = height;
    },

    update(dtReal) {
      const st = this.combat;
      if (!st) return;

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dtReal);
      }
      if (this.beamShakeTimer > 0) {
        this.beamShakeTimer = Math.max(0, this.beamShakeTimer - dtReal);
      }
      // 推进暗金通天光束计时与收囊收束动画（即使暂停亦保持丝滑观感）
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

      // 1. 凝神屏息内力消耗与微幅子弹时间（青丘九尾佩缓时不耗内力）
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
      const dtWorld = dtReal * timeScale;

      st.env.clock += dtWorld;
      if (!st.isTowerMode) {
        st.timeLeft = Math.max(0, st.timeLeft - dtReal);
      }
      if (st.tripleVolleyTimer > 0) {
        st.tripleVolleyTimer = Math.max(0, st.tripleVolleyTimer - dtReal);
      }

      // 推进 24 颗零 GC 幕次环境微粒子池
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

      // 推进地面【兽皮箭袋 / 玄灵箭袋】生命周期与 1.2s 自动吸附
      const magnetX = st.width * 0.5;
      const magnetY = st.height - 64;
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

      // 2. 横风动态演变与天气粒子（第1~5关新手期关闭风偏保持静风）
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

      // 3. 直觉化「指哪瞄哪」准心与真实弹着点校准（含轻微瞄准吸附、侠气贯弓加速、寒潮/混沌减速）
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

      // 4. 刷怪与通天塔推进逻辑
      if (st.isTowerMode && st.tower) {
        const tw = st.tower;
        // 通天塔不周劫数契约「朔风乱流」：周期性剧烈侧风改道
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
          // 远景饕餮定期释放「混沌迟缓阵」（45 气血阵眼可一箭射爆解除）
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
          // 检测当前波次是否全灭（首领 + 护卫）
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
          // 检测 75% / 40% 血量阈值与 22.0s 冷却触发【太虚幻身】
          const spawnedClone = TowerController.checkBaalCloneTrigger(tw, st.boss, dtWorld, st.width, st.height);
          if (spawnedClone) {
            st.bannerText = '太虚幻身降世！幽紫幻身承受两倍二伤害，击碎必掉玄灵箭袋！';
            st.bannerTimer = 3.6;
          }
          // 同步推进幻身 AI
          if (tw.cloneBoss && tw.cloneBoss.active) {
            BossAI.updateBossAI(tw.cloneBoss, dtWorld, {
              canvasWidth: st.width,
              canvasHeight: st.height,
              aimState: st.aim,
              playerStats: st.playerStats
            });
          }
          // 每 11.0s 地面钻出 3 根 35 气血「幽冥触须」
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
          // 每 13.5s 释放「玄冰寒潮」（中心 50 气血冰晶核可射爆化解）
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
          // 真假双王同步妖火弹幕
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
          for (let pi = st.enemyProjectiles.length - 1; pi >= 0; pi -= 1) {
            const fb = st.enemyProjectiles[pi];
            if (!fb || !fb.active) {
              st.enemyProjectiles.splice(pi, 1);
              continue;
            }
            fb.x += fb.vx * dtWorld;
            fb.y += fb.vy * dtWorld;
            if (fb.y >= st.height - 68) {
              fb.active = false;
              st.enemyProjectiles.splice(pi, 1);
              if (st.playerInvulnTimer <= 0) {
                this.applyPlayerDamage(st, fb.fromClone ? 12 : 16, 0);
                if (st.paused || this.isConcluding) return;
              }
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

      for (let i = st.monsters.length - 1; i >= 0; i -= 1) {
        const m = st.monsters[i];
        if (!m.alive) {
          st.monsters.splice(i, 1);
          continue;
        }
        if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dtReal);
        if (m.hitSquashTimer > 0) m.hitSquashTimer = Math.max(0, m.hitSquashTimer - dtReal);
        if (m.entryPauseLeft > 0) {
          m.entryPauseLeft = Math.max(0, m.entryPauseLeft - dtWorld);
          m.animPhase += dtWorld * 3.5;
          continue;
        }
        m.elapsed += dtWorld;
        m.animPhase += dtWorld * 6.5;
        m.x += m.dir * m.speed * dtWorld;
        if (m.silhouetteType === 'bird' || m.silhouetteType === 'bifang') {
          m.y = m.baseY + Math.sin(m.animPhase * 0.8) * 10;
        }
        if (m.x < 36) {
          m.x = 36;
          m.dir = 1;
        } else if (m.x > st.width - 36) {
          m.x = st.width - 36;
          m.dir = -1;
        }
        if (m.elapsed >= m.maxStaySec) {
          m.alive = false;
          st.monsters.splice(i, 1);
        }
      }

      // 5. 满 150 分召唤镇关首领（仅主线三幕模式）
      if (!st.isTowerMode) {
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

      // 6. 推进镇关首领与吞天饕餮三阶段状态机
      if (st.boss && st.boss.active) {
        const bossEvent = BossAI.updateBossAI(st.boss, dtWorld, {
          canvasWidth: st.width,
          canvasHeight: st.height,
          aimState: st.aim,
          playerStats: st.playerStats
        });

        if (bossEvent.windImpulse !== null) {
          st.env.windForce = Math.round(bossEvent.windImpulse * 100) / 100;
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
            const bossDmg = st.boss.id === 'taotie_world_boss' ? 42 : 34;
            this.applyPlayerDamage(st, bossDmg, bossEvent.timePenaltySec);
            if (st.paused || this.isConcluding) return;
          }
        }

        // 后羿落日弓灼烧持续伤害结算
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

      // 7. 推进飞箭抛物线 + 连续线段扫掠碰撞检测（含吞天饕餮二阶段旋涡吸箭偏折）
      Ballistics.stepArrows(st.pools.arrowPool, dtWorld, this._landedScratch, st.boss, st);
      for (let i = 0; i < this._landedScratch.length; i += 1) {
        this.handleSingleArrowImpact(st, this._landedScratch[i]);
      }

      // 8. 粒子、飘字与横幅生命周期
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

      if (st.bannerTimer > 0) {
        st.bannerTimer = Math.max(0, st.bannerTimer - dtReal);
        if (st.bannerTimer <= 0) {
          st.bannerText = '';
        }
      }

      // 9. 检查时间到或羽箭耗尽救援闭环（通天塔基础羽箭无限且无 60 秒限时）
      if (!st.isTowerMode && st.timeLeft <= 0) {
        this.concludeRound();
        return;
      }

      if (!st.infiniteBaseArrows && st.arrowsLeft <= 0 && st.pools.arrowPool.activeCount() === 0 && !st.paused) {
        // 首领战箭矢耗尽且有剩余军需补给次数 -> 弹出入口B绝境续战二选一弹窗
        if (st.boss && st.boss.active && this.getBossSupplyRemaining(st) > 0) {
          st.paused = true;
          st.aim.isAiming = false;
          st.desperateModal = {
            visible: true,
            reason: 'arrows_empty'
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

    applyPlayerDamage(st, damage, timePenaltySec) {
      if (!st) return { survived: false, shieldTriggered: false };
      const resistMult = (st.playerStats && typeof st.playerStats.resistDamageMult === 'number')
        ? st.playerStats.resistDamageMult
        : 1.0;
      const dmg = Math.max(1, Math.round((Number(damage) || 0) * resistMult));
      const scaledTimePenalty = timePenaltySec > 0
        ? Math.round(timePenaltySec * resistMult * 10) / 10
        : 0;
      const effects = (st.playerStats && st.playerStats.legendaryEffects) || {};

      // 【青丘九尾佩】：每场首领战自动抵挡1次致命伤害，并触发3秒「凝神缓时」
      if (st.boss && st.boss.active && st.playerHp - dmg <= 0 && effects.qingqiu_death_defy && !st.nineTailShieldUsed) {
        st.nineTailShieldUsed = true;
        st.playerHp = Math.max(20, Math.round((st.playerMaxHp || 100) * 0.25));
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

      st.aim.isAiming = false;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.playerHp = Math.max(0, st.playerHp - dmg);
      if (scaledTimePenalty > 0) {
        st.timeLeft = Math.max(0, st.timeLeft - scaledTimePenalty);
      }
      PlatformAdapter.vibrateShort('heavy');
      AudioManager.play('boss_roar');
      this.triggerShake(0.32);
      const lossLine = scaledTimePenalty > 0
        ? `首领重击 气血-${dmg} 余时-${scaledTimePenalty.toFixed(1)}秒`
        : `首领重击 气血-${dmg}`;
      this.spawnFloatText(st, st.width * 0.5, st.height * 0.42, lossLine, '#ff6b57', 17, true);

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
          st.desperateModal = {
            visible: true,
            reason: 'hp_zero'
          };
          return { survived: false, desperateOpened: true };
        }
        showToast('气血耗尽，暂且撤回营地整备！');
        this.concludeRound();
        return { survived: false, concluded: true };
      }
      return { survived: true, shieldTriggered: false };
    },

    renderWorld(ctx) {
      const st = this.combat;
      if (!st || !ctx) return;
      const metrics = getMetrics();
      const canvasNode = getCanvas();
      const bossActive = Boolean(st.boss && st.boss.active);
      const hasBanner = Boolean(st.bannerText);
      const hudLayout = PlatformAdapter.computeHuntHudLayout(
        metrics.safeTop,
        metrics.safeBottom,
        bossActive,
        hasBanner
      );

      ctx.save();
      if (this.beamShakeTimer > 0) {
        const decay = Math.max(0, this.beamShakeTimer / Math.max(0.01, this.beamShakeDuration));
        const amp = this.beamShakeMaxAmp * decay;
        ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
      } else if (this.shakeTimer > 0) {
        const amp = Math.min(7, this.shakeTimer * 24);
        ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
      }

      HuntingRenderer.renderSceneBackground(ctx, st.actCfg, st.env, st.width, st.height, canvasNode, st.aim, st.pools.ambientPool);
      HuntingRenderer.renderWindVane(ctx, st.env.windForce, st.width, hudLayout.windVaneY);
      HuntingRenderer.renderTowerBattleOverlays(ctx, st, canvasNode, st.env.clock);

      st.monsters.sort((a, b) => b.depth - a.depth);
      for (let i = 0; i < st.monsters.length; i += 1) {
        HuntingRenderer.renderMonsterEntity(ctx, st.monsters[i], st.playerStats, canvasNode, st.env.clock);
      }
      if (bossActive) {
        HuntingRenderer.renderBossEntity(ctx, st.boss, st.playerStats, canvasNode, st.env.clock);
      }
      if (st.tower && st.tower.cloneBoss && st.tower.cloneBoss.active) {
        HuntingRenderer.renderBossEntity(ctx, st.tower.cloneBoss, st.playerStats, canvasNode, st.env.clock);
      }
      HuntingRenderer.renderForegroundCombat(ctx, st, st.width, st.height, canvasNode);
      ctx.restore();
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
      const depth = cfg.depthRange[0] + Math.random() * (cfg.depthRange[1] - cfg.depthRange[0]);
      const isFlying = cfg.silhouetteType === 'bird' || cfg.silhouetteType === 'bifang';
      const baseY = isFlying
        ? st.height * (0.24 + (1 - depth) * 0.14)
        : st.height * (0.68 - depth * 0.25);
      const pScale = 1.15 - depth * 0.48;
      const fromLeft = Math.random() < 0.5;
      const maxHp = Math.round(cfg.hp * diffHpScale);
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

      // 凶兽境精英附带 1 条凶煞词缀；荒神境精英附带 2 条复合词缀且带「躯干玄甲」
      const isEliteTarget = Boolean(cfg.isElite);
      const eliteAffixes = isEliteTarget ? CharacterProgression.rollEliteAffixes(save.difficulty) : [];
      const hasSwiftWind = eliteAffixes.some((a) => a.id === 'swift_wind');
      const hasStoneSkin = eliteAffixes.some((a) => a.id === 'stone_skin');
      const hasSoulShock = eliteAffixes.some((a) => a.id === 'soul_shock');
      const torsoPhysImmune = Boolean(isEliteTarget && save.difficulty === 'hell');
      const finalSpeed = hasSwiftWind ? Math.round(effSpeed * 1.30 * 10) / 10 : effSpeed;

      st.monsters.push({
        uid: `m_${Date.now()}_${Math.random()}`,
        id: cfg.id,
        name: eliteAffixes.length > 0 ? `${cfg.name}·${eliteAffixes.map((a) => a.label).join('')}` : cfg.name,
        archetype: cfg.archetype || 'agile',
        isElite: isEliteTarget,
        eliteAffixes,
        hasStoneSkin,
        hasSoulShock,
        torsoPhysImmune,
        silhouetteType: cfg.silhouetteType,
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
        artKey: cfg.id,
        breathOmega: 2.6 + Math.random() * 0.9,
        breathPhase: Math.random() * 6,
        hitFlashTimer: 0,
        hitSquashTimer: 0,
        hitSquashDuration: 0.16,
        spawnedAtClock: st.env.clock,
        depth,
        perspectiveScale: pScale,
        x: fromLeft ? 58 : st.width - 58,
        y: baseY,
        baseY,
        dir: fromLeft ? 1 : -1,
        bodyRadius: cfg.bodyRadius || 28,
        weakspotRadius: cfg.weakspotRadius || 11,
        weakOffsetX: (cfg.weakspotOffset && cfg.weakspotOffset.x) || 0,
        weakOffsetY: (cfg.weakspotOffset && cfg.weakspotOffset.y) || -8,
        elapsed: 0,
        maxStaySec: (cfg.staySec || 5.5) * (1 + (st.playerStats.stayExtend || 0)) + 1.5,
        animPhase: Math.random() * 6.28,
        alive: true
      });
    },

    summonActBoss(st) {
      const allData = getAllData();
      const save = getSave();
      st.bossSpawned = true;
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
        // 阶段一五凶车轮战波次首领倒下，由 update 检测首领+护卫全灭后进下一波
        st.score += st.boss.score || 180;
        st.bannerText = `已击败【${st.boss.name}】，清理余孽推进下波车轮战！`;
        st.bannerTimer = 2.4;
        return;
      }
      st.bossDefeated = true;
      if (st.defeatedBossIdList && !st.defeatedBossIdList.includes(st.boss.id)) {
        st.defeatedBossIdList.push(st.boss.id);
      }
      st.score += st.boss.score || 200;
      this.processKillLoot(st, st.boss, true, st.boss.x, st.boss.y);
      st.bannerText = `成功震退镇关首领【${st.boss.name}】！继续射猎冲刺330分双倍丰收！`;
      st.bannerTimer = 3.8;
    },

    applyOnHitLegendaryAndAffixEffects(st, res, isBossHit) {
      const save = getSave();
      const effects = (st.playerStats && st.playerStats.legendaryEffects) || {};
      const charge = Number(res.chargeRatio) || 0;
      let refundedArrow = false;

      // 【后羿落日弓】：满蓄力射击附带灼烧穿透，对首领要害伤害 +45%（暴击加伤已在 Ballistics 生效）
      if (effects.houyi_sun_burn_pierce && charge >= 0.95) {
        this.spawnBurstParticles(st, res.x, res.y, '#ff9430', 10);
        if (isBossHit && st.boss && st.boss.active) {
          st.boss.burnTimer = 2.5;
          st.boss.burnTickTimer = 0.5;
          st.boss.burnTickDmg = Math.max(8, Math.round((st.playerStats.atk || 20) * 0.28));
          this.spawnFloatText(st, res.x, res.y - 26, res.isCrit ? '落日灼穿！首领要害+45%' : '落日灼烧！', '#ffaa44', 15, true);
        }
      }

      // 【昆仑寒霜弩】：命中首领令其移速与攻击前摇减速 35%（持续 2 秒）
      if (isBossHit && effects.kunlun_frost_slow && st.boss && st.boss.active) {
        st.boss.frostSlowTimer = 2.0;
        st.boss.frostSlowFactor = 0.65;
        this.spawnBurstParticles(st, res.x, res.y, '#59B2FF', 8);
        this.spawnFloatText(st, st.boss.x, st.boss.y - 46, '寒霜凝滞 · 减速35%', '#59B2FF', 14, true);
      }

      // 【百步穿杨壶】：命中要害有 40% 概率不消耗箭矢，并额外回收 1 支破甲灵箭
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

      // 亮黄珍品词条：箭矢回收概率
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

      // 优先检测通天塔专属机关目标：混沌阵眼（45 HP）、玄冰冰晶核（50 HP）、幽冥触须（35 HP）、太虚幻身（220% 易伤）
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

        // 命中【吞天饕餮·太虚幻身】（220% 易伤，击碎必掉玄灵箭袋 + 回血 15% + 真身 2.5s 反噬僵直）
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

      if (res.hitType === 'boulder_shatter') {
        BossAI.shatterBossBoulder(st.boss);
        st.score += 35;
        AudioManager.play('hit_crit');
        PlatformAdapter.vibrateShort('heavy');
        this.spawnBurstParticles(st, res.x, res.y, '#ffb347', 14);
        this.spawnFloatText(st, res.x, res.y, '凌空碎石！首领喘息破绽！', '#ffd166', 16, true);
        st.bannerText = '飞石已破！赤焰雪怪王陷入喘息硬直，速射头部红圈！';
        st.bannerTimer = 2.6;
        return;
      }

      if (res.hitType === 'boss') {
        const bossOutcome = BossAI.applyBossHit(st.boss, res.damage, res.isCrit, { hasXingtianBow });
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
        if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(save, st.boss.id, true)) {
          st.scrollsDropped = (st.scrollsDropped || 0) + 1;
          this.spawnFloatText(st, st.boss.x, st.boss.y - 34, `拓得【${st.boss.name}残卷】`, '#7ef5dd', 14, true);
        }

        this.applyOnHitLegendaryAndAffixEffects(st, res, true);
        if (bossOutcome.brokeSkill) {
          st.score += 40;
          this.spawnFloatText(st, st.boss.x, st.boss.y - 52, '破招震退！硬直大破绽！', '#6ef2d6', 17, true);
        }
        if (bossOutcome.defeated) {
          this.handleBossDefeated(st);
        }
        return;
      }

      if (res.hitType === 'monster') {
        const m = res.target;
        m.hp = Math.max(0, m.hp - res.damage);
        m.hitFlashTimer = 0.075;
        m.hitSquashTimer = m.hitSquashDuration || 0.16;
        AudioManager.play(res.isCrit ? 'hit_crit' : 'hit_meat');
        PlatformAdapter.vibrateShort(res.isCrit ? 'medium' : 'light');
        this.spawnBurstParticles(st, res.x, res.y, res.isCrit ? '#ffd166' : '#d9a066', res.isCrit ? 10 : 5);
        this.spawnFloatText(
          st,
          res.x,
          res.y - 8,
          res.isCrit ? `要害暴击 -${res.damage}` : `-${res.damage}`,
          res.isCrit ? '#ffd452' : '#ffffff',
          res.isCrit ? 18 : 14,
          res.isCrit
        );
        this.applyOnHitLegendaryAndAffixEffects(st, res, false);
        if (res.isCrit && CampMinigames.rollBestiaryScrollOnCrit(save, m.id, Boolean(m.isElite))) {
          st.scrollsDropped = (st.scrollsDropped || 0) + 1;
          this.spawnFloatText(st, m.x, m.y - 28, `拓得【${m.name}残卷】`, '#7ef5dd', 13, true);
        }

        if (res.isCrit) {
          st.weakspotHitsCount = (st.weakspotHitsCount || 0) + 1;
          CampProfessions.recordDailyLotProgress(save, 'lot_weakspot', 1);
        }
        if (impactPoint.elementalType) {
          st.usedElementalCoating = true;
          if (impactPoint.elementalType === 'fire') {
            this.spawnBurstParticles(st, res.x, res.y, '#ff6b35', 10);
          } else if (impactPoint.elementalType === 'frost') {
            m.speed = Math.max(18, Math.round(m.speed * 0.72 * 10) / 10);
            this.spawnBurstParticles(st, res.x, res.y, '#70d6ff', 10);
          } else if (impactPoint.elementalType === 'thunder') {
            this.spawnBurstParticles(st, res.x, res.y, '#c084fc', 10);
          }
        }
        if (m.hp <= 0) {
          m.alive = false;
          st.killsCount = (st.killsCount || 0) + 1;
          if (m.torsoPhysImmune && impactPoint.elementalType) {
            st.defeatedTorsoImmuneElite = true;
            QuestEngine.recordQuestEvent(save, 'elemental_pierce_kill', {
              difficulty: save.difficulty,
              defeatedTorsoImmuneElite: true,
              usedElementalCoating: true
            });
          }
          st.score += m.score + (res.isCrit ? 8 : 0);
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
            const lDrop = LootEngine.rollMainlineLeatherQuiverDrop(m, Boolean(res.isCrit), st.arrowsLeft);
            this.spawnQuiverDrop(st, lDrop, m.x, m.y);
            this.processKillLoot(st, m, false, m.x, m.y);
          }
        }
      }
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

      // 0.0s ~ 0.18s 触发冲击：120ms 轻度震屏（3~4px 衰减）+ 落点爆发金尘 + 重击高亮音效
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

      if (dropRes.guaranteedAct1Stage3Rare && save.statsRecord) {
        save.statsRecord.act1Stage3FirstCleared = true;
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

      if (!st.infiniteBaseArrows && st.arrowsLeft <= 0) return false;
      if (st.aim.isAiming) return false;

      // P1 神坛紧急整备侧边栏：拉弓瞬间即刻自动收起不挡视线
      if (st.isTowerMode && st.tower && st.tower.p1Banner && st.tower.p1Banner.visible) {
        st.tower.p1Banner.visible = false;
      }

      st.aim.isAiming = true;
      st.aim.touchId = touchId;
      st.aim.rawTouchX = tx;
      st.aim.rawTouchY = ty;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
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

    handleAimEnd(touchId) {
      const st = this.combat;
      const save = getSave();
      if (!st || st.paused || !st.aim.isAiming) return;
      if (st.aim.touchId !== null && st.aim.touchId !== undefined && touchId !== undefined && touchId !== st.aim.touchId) {
        return;
      }
      if (st.infiniteBaseArrows || st.arrowsLeft > 0) {
        const shotArrow = Ballistics.spawnArrowShot(st.pools.arrowPool, st.aim, st.width, st.height, st.env.windForce, st.playerStats, st.stageTier);
        shotArrow.isSplitArrow = false;
        // 消耗破甲陨铁箭簇（优先）或常规破甲灵箭
        if ((st.meteorPierceArrows || 0) > 0) {
          shotArrow.isMeteorPierce = true;
          shotArrow.isArmorPierce = true;
          st.meteorPierceArrows -= 1;
          if (!st.isTowerMode && save.materials && (Number(save.materials.arrow_meteor_pierce) || 0) > 0) {
            save.materials.arrow_meteor_pierce -= 1;
            if (save.materials.arrow_meteor_pierce <= 0) {
              delete save.materials.arrow_meteor_pierce;
            }
          }
        } else if (st.armorPierceArrows > 0) {
          shotArrow.isArmorPierce = true;
          st.armorPierceArrows -= 1;
          if (!st.isTowerMode && save.materials && (Number(save.materials.arrow_armor_pierce) || 0) > 0) {
            save.materials.arrow_armor_pierce -= 1;
            if (save.materials.arrow_armor_pierce <= 0) {
              delete save.materials.arrow_armor_pierce;
            }
          }
        }
        // 消耗炼金元素涂矢膏附魔充能（可全额击穿荒神境躯干玄甲物免）
        const usedCoat = CampProfessions.consumeOneElementalCoatingCharge(save);
        if (usedCoat) {
          shotArrow.elementalType = usedCoat.element;
          st.usedElementalCoating = true;
        }
        // 玄灵箭袋「三连贯月」：每次放箭额外分裂 2 道 35% 伤害灵矢
        if (st.tripleVolleyTimer > 0) {
          const offsets = [-28, 28];
          for (let si = 0; si < offsets.length; si += 1) {
            const cloneAim = Object.assign({}, st.aim, {
              crosshairX: Math.max(24, Math.min(st.width - 24, st.aim.crosshairX + offsets[si])),
              impactX: Math.max(24, Math.min(st.width - 24, st.aim.impactX + offsets[si]))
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
        if (!st.infiniteBaseArrows) {
          st.arrowsLeft -= 1;
          st.arrowsFired = (st.arrowsFired || 0) + 1;
          SaveContract.consumeInFlightArrow(save);
        } else {
          st.arrowsFired = (st.arrowsFired || 0) + 1;
        }
        AudioManager.play('arrow_shot');
      }
      st.aim.isAiming = false;
      st.aim.touchId = null;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;
      st.aim.isLocked = false;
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
      const st = this.combat;
      const save = getSave();
      if (!st || st.paused) return { ok: false, message: '当前不在猎场中' };
      const qty = Math.floor(Number(save.materials && save.materials.item_taixu_elixir) || 0);
      if (qty < 1) {
        showToast('行囊中暂无【太乙紫金丹】，可赴白芷丹炉炼制');
        return { ok: false, message: '行囊中暂无太乙紫金丹' };
      }
      save.materials.item_taixu_elixir = qty - 1;
      if (save.materials.item_taixu_elixir <= 0) {
        delete save.materials.item_taixu_elixir;
      }
      const maxHp = st.playerMaxHp || 100;
      const maxQi = (st.playerStats && st.playerStats.qiCap) || 100;
      const healHp = Math.round(maxHp * 0.60);
      const healQi = Math.round(maxQi * 0.60);
      st.playerHp = Math.min(maxHp, (st.playerHp || 0) + healHp);
      st.qi = Math.min(maxQi, (st.qi || 0) + healQi);
      SaveContract.persistSave(save);
      AudioManager.play('sky_beam');
      this.spawnFloatText(st, st.width * 0.5, st.height * 0.44, `太乙紫金丹！气血+${healHp} 内力+${healQi}`, '#ffd166', 16, true);
      showToast(`服食太乙紫金丹，瞬回气血${healHp}与内力${healQi}！`);
      return { ok: true, healHp, healQi, playerHp: st.playerHp, qi: st.qi };
    },

    requestBossSupplyAd(entrySource) {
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
      st.paused = true;
      st.aim.isAiming = false;
      st.aim.drawElapsed = 0;
      st.aim.chargeRatio = 0;

      return AdManager.showBossSupplyAd(
        {
          reasonLabel: fromDesperate
            ? (AdManager.isPreviewRewardedAdAvailable() ? '观驿报领急救补给' : '侠客急援·急救补给')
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

          const rw = AdManager.BOSS_SUPPLY_REWARDS;
          st.bossSupplyUsed = (Number(st.bossSupplyUsed) || 0) + 1;
          st.armorPierceArrows = (Number(st.armorPierceArrows) || 0) + rw.armorPierceArrows;
          if (!save.materials || typeof save.materials !== 'object') {
            save.materials = {};
          }
          save.materials.arrow_armor_pierce = (Number(save.materials.arrow_armor_pierce) || 0) + rw.armorPierceArrows;

          st.arrowsLeft = (Number(st.arrowsLeft) || 0) + rw.ironArrows;
          st.arrowsGainedInCombat = (st.arrowsGainedInCombat || 0) + rw.ironArrows;
          SaveContract.addInFlightArrows(save, rw.ironArrows);

          const healAmt = Math.round((st.playerMaxHp || 100) * rw.hpHealRatio);
          const wasDeadOrDesperate = st.playerHp <= 0;
          if (wasDeadOrDesperate) {
            st.playerHp = healAmt;
            st.playerInvulnTimer = rw.reviveInvulnSec;
          } else {
            st.playerHp = Math.min(st.playerMaxHp || 100, st.playerHp + healAmt);
          }

          st.heroBuffTimer = rw.heroBuffDurationSec;
          st.heroBuffDuration = rw.heroBuffDurationSec;
          st.heroBuffDmgBonus = rw.heroBuffDmgBonus;
          st.heroBuffDrawSpeedBonus = rw.heroBuffDrawSpeedBonus;

          st.desperateModal = { visible: false, reason: '' };
          this.outOfArrowsPrompt = false;
          st.paused = false;
          SaveContract.persistSave(save);

          const nextRemain = this.getBossSupplyRemaining(st);
          AudioManager.play('sky_beam');
          PlatformAdapter.vibrateShort('heavy');
          this.triggerHeroAssistBanner(
            'lu_qingzhou',
            '军需补给已到！破甲箭十五、羽箭二十、侠气贯弓十五秒！',
            `本场剩余补给 ${nextRemain}/${st.bossSupplyMax}`
          );
          showToast(wasDeadOrDesperate
            ? '绝境续战成功！已回复五成气血并获一点五秒无敌！'
            : '军需补给生效！破甲灵箭+15、羽箭+20、侠气贯弓15秒！');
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
          const gearLines = (tRes.equipments || []).map((eq) => {
            const rMeta = LootEngine.getRarityMeta(eq.rarity);
            const effectPart = eq.legendaryEffectName ? ` · 特效：${eq.legendaryEffectName}` : '';
            return {
              rarity: eq.rarity,
              label: `[${rMeta.label}] ${eq.name}（${formatStatsLine(eq.stats)}${effectPart}）`
            };
          });
          const settlement = Object.assign({}, tRes, {
            score: st.score,
            bossDefeated: Boolean(tRes.floor10Cleared),
            doubleApplied: false,
            materialLines: [
              { name: '猎金', qty: tRes.goldGain },
              { name: '玄铁精粹', qty: tRes.essenceGain }
            ],
            gearLines,
            bountyClaimed: false
          });
          onConcluded({ settlement, followup: null });
          return { settlement, followup: null };
        }

        // 自动拾取地面未手点的暗金光柱
        const activeBeams = st.pools.skyBeamPool.getActiveList();
        for (let i = 0; i < activeBeams.length; i += 1) {
          if (!activeBeams[i].collected && activeBeams[i].itemData) {
            activeBeams[i].collected = true;
            st.lootBag.equipments.unshift(activeBeams[i].itemData);
          }
        }

        // 归还在途托管羽箭
        SaveContract.refundInFlightArrows(save, { skipPersist: true });

        // 满 330 分野味药材双倍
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
          materialLines.push({
            name: (prices[k] && prices[k].name) || k,
            qty: finalQty
          });
        }

        const gearLines = [];
        for (let i = 0; i < st.lootBag.equipments.length; i += 1) {
          const eq = st.lootBag.equipments[i];
          const bagRes = SaveContract.addEquipmentToBag(save, eq);
          if (bagRes.added) {
            const rMeta = LootEngine.getRarityMeta(eq.rarity);
            const effectPart = eq.legendaryEffectName ? ` · 特效：${eq.legendaryEffectName}` : '';
            gearLines.push({
              rarity: eq.rarity,
              label: `[${rMeta.label}] ${eq.name}（${formatStatsLine(eq.stats)}${effectPart}）`
            });
          }
          if (bagRes.notice) {
            gearLines.push({
              rarity: 'magic',
              label: `[折算] ${bagRes.notice}`
            });
          }
        }

        for (let i = 0; i < st.lootBag.charms.length; i += 1) {
          const ch = st.lootBag.charms[i];
          const chRes = SaveContract.addCharmToStash(save, ch);
          if (chRes.added) {
            gearLines.push({ rarity: 'rare', label: `[灵符] ${ch.name}` });
          }
          if (chRes.notice) {
            gearLines.push({ rarity: 'magic', label: `[折算] ${chRes.notice}` });
          }
        }

        for (let i = 0; i < st.lootBag.blueprints.length; i += 1) {
          const bp = st.lootBag.blueprints[i];
          if (!save.unlockedBlueprints.includes(bp.blueprintId)) {
            save.unlockedBlueprints.push(bp.blueprintId);
          }
          gearLines.push({ rarity: 'unique', label: `[新图谱] ${bp.name}` });
        }

        if (st.scrollsDropped && st.scrollsDropped > 0) {
          gearLines.push({
            rarity: 'magic',
            label: `[博物] 本局要害拓得山海兽谱残卷 ×${st.scrollsDropped}`
          });
        }

        SaveContract.consumeRoundBuffAfterHunt(save);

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

        // v2.0 结算修行历练、升级潜能点、推进五幕主线任务并同步开放数据域
        const rawExpGain = Math.max(
          25,
          Math.round((st.score || 0) * 0.65 + (st.killsCount || 0) * 18 + (st.bossDefeated ? 160 : 0))
        );
        const expRes = CharacterProgression.grantExp(save, rawExpGain);
        const questUpdate = QuestEngine.recordQuestEvent(save, 'hunt_complete', {
          actId: st.actCfg ? st.actCfg.id : '',
          difficulty: save.difficulty,
          kills: Math.max(1, st.killsCount || 0),
          bossDefeated: Boolean(st.bossDefeated),
          defeatedBossIds: st.defeatedBossIdList || [],
          usedElementalCoating: Boolean(st.usedElementalCoating),
          defeatedTorsoImmuneElite: Boolean(st.defeatedTorsoImmuneElite)
        });
        OnlineSeedSync.postOpenDataScore(save, st.score);

        let followup = null;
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

        SaveContract.persistSave(save);

        const settlement = {
          score: st.score,
          bossDefeated: st.bossDefeated,
          doubleApplied,
          materialLines,
          gearLines,
          expGained: expRes ? expRes.gained : 0,
          levelsGained: expRes ? expRes.levelsGained : 0,
          currentLevel: expRes ? expRes.level : 1,
          questNewlyReady: (questUpdate && questUpdate.newlyReady) || [],
          bountyClaimed: false
        };
        onConcluded({ settlement, followup });
        return { settlement, followup };
      } finally {
        this.isConcluding = false;
      }
    }
  };

  return controller;
}

module.exports = {
  createHuntController,
  formatStatsLine
};
