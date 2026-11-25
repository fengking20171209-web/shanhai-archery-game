const PlatformAdapter = require('./PlatformAdapter');

/**
 * 统一美术贴图热插拔注册表与国风印章回退底座
 * 1. 当 assets/art/*.webp 已由 tools/build_art_assets.py 生成时，自动加载真实透明贴图
 * 2. 当 raw_art/ 尚未放入原图时，零报错回退至国风朱砂/泥金圆印铭牌与改良矢量剪影
 */
const PACKAGED_ART_READY = {
  /* AUTO_ART_READY_START */
  /* AUTO_ART_READY_END */
};

const SLOT_ALIASES = {
  taotie_world_boss: 'boss_taotie',
  forest_mist: 'bg_forest_mist',
  snow_peak: 'bg_snow_peak',
  shennong_gorge: 'bg_shennong_gorge'
};

const ASSET_SLOTS = {
  // 主角与第一人称持弓
  hero_hunter: {
    key: 'hero_hunter',
    category: 'portrait',
    path: '/assets/art/hero_hunter.webp',
    name: '秦烈',
    title: '束发唐甲猎魂师',
    sealText: '秦烈',
    sealColor: '#d6b065'
  },
  bow_fp: {
    key: 'bow_fp',
    category: 'weapon_fp',
    path: '/assets/art/bow_fp.webp',
    name: '反曲猎弓',
    title: '第一人称持弓',
    sealText: '神弓',
    sealColor: '#e6be74'
  },

  // 五美五杰其余九人 + 郑庖丁（合计 11 人立绘）
  heroine_archer: {
    key: 'heroine_archer',
    category: 'portrait',
    path: '/assets/art/heroine_archer.webp',
    name: '云惊鸿',
    title: '飞羽女猎师',
    sealText: '惊鸿',
    sealColor: '#e69c56'
  },
  su_yueniang: {
    key: 'su_yueniang',
    category: 'portrait',
    path: '/assets/art/su_yueniang.webp',
    name: '苏月娘',
    title: '迎客掌柜',
    sealText: '月娘',
    sealColor: '#f28b82'
  },
  shen_qingming: {
    key: 'shen_qingming',
    category: 'portrait',
    path: '/assets/art/shen_qingming.webp',
    name: '沈清茗',
    title: '清风茶博士',
    sealText: '清茗',
    sealColor: '#81c995'
  },
  bai_zhi: {
    key: 'bai_zhi',
    category: 'portrait',
    path: '/assets/art/bai_zhi.webp',
    name: '白芷',
    title: '山林医女',
    sealText: '白芷',
    sealColor: '#78d9ec'
  },
  qingqiu_fox: {
    key: 'qingqiu_fox',
    category: 'portrait',
    path: '/assets/art/qingqiu_fox.webp',
    name: '青丘灵狐',
    title: '秘林瑞兽',
    sealText: '灵狐',
    sealColor: '#f6ad55'
  },
  lu_qingzhou: {
    key: 'lu_qingzhou',
    category: 'portrait',
    path: '/assets/art/lu_qingzhou.webp',
    name: '陆轻舟',
    title: '四海行商',
    sealText: '轻舟',
    sealColor: '#63b3ed'
  },
  xiao_hanyi: {
    key: 'xiao_hanyi',
    category: 'portrait',
    path: '/assets/art/xiao_hanyi.webp',
    name: '萧寒衣',
    title: '孤峰剑客',
    sealText: '寒衣',
    sealColor: '#a3bffa'
  },
  tieshou_laohu: {
    key: 'tieshou_laohu',
    category: 'portrait',
    path: '/assets/art/tieshou_laohu.webp',
    name: '铁手老胡',
    title: '百炼匠师',
    sealText: '老胡',
    sealColor: '#ed8936'
  },
  river_fisher: {
    key: 'river_fisher',
    category: 'portrait',
    path: '/assets/art/river_fisher.webp',
    name: '江畔渔翁',
    title: '寒江隐士',
    sealText: '渔翁',
    sealColor: '#4fd1c5'
  },
  zheng_paoding: {
    key: 'zheng_paoding',
    category: 'portrait',
    path: '/assets/art/zheng_paoding.webp',
    name: '郑庖丁',
    title: '解兽名庖',
    sealText: '庖丁',
    sealColor: '#e59866'
  },

  // 山海精怪（全覆盖 11 种核心物种及精英变体）
  wild_hare: {
    key: 'wild_hare',
    category: 'monster',
    path: '/assets/art/wild_hare.webp',
    name: '林间野兔',
    sealText: '林兔',
    sealColor: '#c8b094'
  },
  spotted_deer: {
    key: 'spotted_deer',
    category: 'monster',
    path: '/assets/art/spotted_deer.webp',
    name: '梅花灵鹿',
    sealText: '灵鹿',
    sealColor: '#e0a96d'
  },
  fierce_boar: {
    key: 'fierce_boar',
    category: 'monster',
    path: '/assets/art/fierce_boar.webp',
    name: '铁鬃猛山猪',
    sealText: '山彘',
    sealColor: '#a98467'
  },
  emerald_mingshe: {
    key: 'emerald_mingshe',
    category: 'monster',
    path: '/assets/art/emerald_mingshe.webp',
    name: '翠翼鸣蛇',
    sealText: '鸣蛇',
    sealColor: '#52d19c'
  },
  high_goose: {
    key: 'high_goose',
    category: 'monster',
    path: '/assets/art/high_goose.webp',
    name: '高空云雁',
    sealText: '云雁',
    sealColor: '#dce6ed'
  },
  snow_hare: {
    key: 'snow_hare',
    category: 'monster',
    path: '/assets/art/snow_hare.webp',
    fallbackKey: 'wild_hare',
    name: '寒原雪兔',
    sealText: '雪兔',
    sealColor: '#e6eff7'
  },
  cliff_bharal: {
    key: 'cliff_bharal',
    category: 'monster',
    path: '/assets/art/cliff_bharal.webp',
    name: '冰脊岩羊',
    sealText: '岩羊',
    sealColor: '#adc2d6'
  },
  crimson_bifang: {
    key: 'crimson_bifang',
    category: 'monster',
    path: '/assets/art/crimson_bifang.webp',
    name: '赤羽毕方',
    sealText: '毕方',
    sealColor: '#ff785a'
  },
  nuomask_shansao: {
    key: 'nuomask_shansao',
    category: 'monster',
    path: '/assets/art/nuomask_shansao.webp',
    name: '傩面山臊',
    sealText: '山臊',
    sealColor: '#d49a6a'
  },
  lantern_muke: {
    key: 'lantern_muke',
    category: 'monster',
    path: '/assets/art/lantern_muke.webp',
    name: '灯笼木客',
    sealText: '木客',
    sealColor: '#6be39f'
  },
  lantern_muke_elite: {
    key: 'lantern_muke_elite',
    category: 'monster',
    path: '/assets/art/lantern_muke_elite.webp',
    fallbackKey: 'lantern_muke',
    name: '精英·青灯老木客',
    sealText: '木魁',
    sealColor: '#4be39b'
  },
  obsidian_stone_elite: {
    key: 'obsidian_stone_elite',
    category: 'monster',
    path: '/assets/art/obsidian_stone_elite.webp',
    name: '精英·玄角石魁',
    sealText: '石魁',
    sealColor: '#90b4d4'
  },
  treasure_red_fox: {
    key: 'treasure_red_fox',
    category: 'monster',
    path: '/assets/art/treasure_red_fox.webp',
    name: '奇珍·招财赤狸',
    sealText: '赤狸',
    sealColor: '#ff9f43'
  },

  // 三大镇关首领 + 第40重吞天饕餮
  iron_bear_king: {
    key: 'iron_bear_king',
    category: 'boss',
    path: '/assets/art/iron_bear_king.webp',
    name: '玄铁黑熊王',
    sealText: '熊王',
    sealColor: '#e8a85a'
  },
  sky_eagle_king: {
    key: 'sky_eagle_king',
    category: 'boss',
    path: '/assets/art/sky_eagle_king.webp',
    name: '苍穹金雕王',
    sealText: '雕王',
    sealColor: '#ffd666'
  },
  flame_yeti_king: {
    key: 'flame_yeti_king',
    category: 'boss',
    path: '/assets/art/flame_yeti_king.webp',
    name: '赤焰巨野人',
    sealText: '炎魁',
    sealColor: '#ff6a33'
  },
  boss_taotie: {
    key: 'boss_taotie',
    category: 'boss',
    path: '/assets/art/boss_taotie.webp',
    name: '吞天饕餮',
    sealText: '饕餮',
    sealColor: '#ff9f43'
  },

  // 三境背景
  bg_forest_mist: {
    key: 'bg_forest_mist',
    category: 'background',
    path: '/assets/art/bg_forest_mist.webp',
    name: '第一境·迷雾深林',
    sealText: '深林',
    sealColor: '#8bd4a6'
  },
  bg_snow_peak: {
    key: 'bg_snow_peak',
    category: 'background',
    path: '/assets/art/bg_snow_peak.webp',
    name: '第二境·绝顶雪山',
    sealText: '雪巅',
    sealColor: '#9ad0ff'
  },
  bg_shennong_gorge: {
    key: 'bg_shennong_gorge',
    category: 'background',
    path: '/assets/art/bg_shennong_gorge.webp',
    name: '第三境·神农幽谷',
    sealText: '幽谷',
    sealColor: '#d3a6ff'
  }
};

const availabilityMemo = {};
const canvasSpriteCache = {};

function normalizeSlotKey(rawKey) {
  if (!rawKey) return '';
  const k = String(rawKey);
  return SLOT_ALIASES[k] || k;
}

function getAssetEntry(rawKey) {
  const key = normalizeSlotKey(rawKey);
  return ASSET_SLOTS[key] || null;
}

function probeSinglePathAvailable(slotEntry) {
  if (!slotEntry) return false;
  const k = slotEntry.key;
  if (Object.prototype.hasOwnProperty.call(availabilityMemo, k)) {
    return availabilityMemo[k];
  }
  if (PACKAGED_ART_READY[k] === true) {
    availabilityMemo[k] = true;
    return true;
  }
  if (PlatformAdapter.hasWx() && typeof wx.getFileSystemManager === 'function') {
    try {
      const fsm = wx.getFileSystemManager();
      const relPath = slotEntry.path.replace(/^\//, '');
      fsm.accessSync(relPath);
      availabilityMemo[k] = true;
      return true;
    } catch (e) {
      availabilityMemo[k] = false;
      return false;
    }
  }
  availabilityMemo[k] = false;
  return false;
}

function isAssetAvailable(rawKey) {
  const entry = getAssetEntry(rawKey);
  if (!entry) return false;
  if (probeSinglePathAvailable(entry)) return true;
  if (entry.fallbackKey && ASSET_SLOTS[entry.fallbackKey]) {
    return probeSinglePathAvailable(ASSET_SLOTS[entry.fallbackKey]);
  }
  return false;
}

function resolveEffectiveEntry(rawKey) {
  const entry = getAssetEntry(rawKey);
  if (!entry) return null;
  if (probeSinglePathAvailable(entry)) return entry;
  if (entry.fallbackKey && ASSET_SLOTS[entry.fallbackKey] && probeSinglePathAvailable(ASSET_SLOTS[entry.fallbackKey])) {
    return ASSET_SLOTS[entry.fallbackKey];
  }
  return entry;
}

function markAssetFailed(rawKey) {
  const key = normalizeSlotKey(rawKey);
  if (!key) return;
  availabilityMemo[key] = false;
  if (canvasSpriteCache[key]) {
    canvasSpriteCache[key].failed = true;
    canvasSpriteCache[key].loaded = false;
  }
}

function getPortraitRenderMeta(rawKey) {
  const eff = resolveEffectiveEntry(rawKey);
  const orig = getAssetEntry(rawKey) || eff;
  if (!orig) {
    return {
      artKey: String(rawKey || ''),
      hasArt: false,
      artPath: '',
      sealText: '山海',
      sealColor: '#e6be74',
      name: '山海侠士'
    };
  }
  const ready = isAssetAvailable(rawKey);
  return {
    artKey: orig.key,
    hasArt: ready,
    artPath: ready && eff ? eff.path : '',
    sealText: orig.sealText || orig.name.slice(0, 2),
    sealColor: orig.sealColor || '#e6be74',
    name: orig.name
  };
}

/**
 * 画布零分配热插拔贴图解析：未就绪时立即返回 null 走矢量光影与国风印章回退
 */
function resolveCanvasSprite(canvasNode, rawKey) {
  if (!canvasNode || typeof canvasNode.createImage !== 'function') {
    return null;
  }
  const eff = resolveEffectiveEntry(rawKey);
  if (!eff || !probeSinglePathAvailable(eff)) {
    return null;
  }
  const cacheKey = eff.key;
  const cached = canvasSpriteCache[cacheKey];
  if (cached) {
    if (cached.failed) return null;
    return cached.loaded ? cached.img : null;
  }

  const record = { loaded: false, failed: false, img: null };
  canvasSpriteCache[cacheKey] = record;
  try {
    const img = canvasNode.createImage();
    img.onload = () => {
      record.img = img;
      record.loaded = true;
    };
    img.onerror = () => {
      record.failed = true;
      availabilityMemo[cacheKey] = false;
    };
    img.src = eff.path;
  } catch (err) {
    record.failed = true;
    availabilityMemo[cacheKey] = false;
  }
  return null;
}

/**
 * 在画布上绘制国风朱砂/泥金圆印文字铭牌（无外部贴图时的雅致回退标识）
 */
function drawGuofengSealBadge(ctx, x, y, radius, sealText, borderColor) {
  if (!ctx || !sealText) return;
  const r = radius || 14;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(138, 34, 26, 0.86)';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = borderColor || '#f0cf8e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff1d6';
  ctx.font = `bold ${Math.max(9, Math.round(r * 0.78))}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(sealText).slice(0, 2), 0, 0.5);
  ctx.restore();
}

module.exports = {
  PACKAGED_ART_READY,
  SLOT_ALIASES,
  ASSET_SLOTS,
  normalizeSlotKey,
  getAssetEntry,
  isAssetAvailable,
  markAssetFailed,
  getPortraitRenderMeta,
  resolveCanvasSprite,
  drawGuofengSealBadge
};
