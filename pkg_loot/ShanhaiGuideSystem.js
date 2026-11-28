'use strict';

/**
 * pkg_loot/ShanhaiGuideSystem.js
 * 《山海猎魂录》司南灵使·苏九黎三态全彩立绘与 24 条本地山海百晓知识库（分包 0 KB 主包占用）
 * 严格遵循：
 * - 100% 简体中文（零英文缩写、零敏感血腥词）
 * - 三态独立全彩立绘/矢量程序化兜底（无黑底硬阈值抠图、无五官贴片拼缝）
 * - 支持战败/绝境【问灵使破招】一键直跳对应首领与致败对策词条
 */

const PlatformAdapter = require('../core/PlatformAdapter');

const GUIDE_SU_STATES = Object.freeze({
  idle: { id: 'idle', label: '温婉指迷', shortLabel: '指迷', accent: '#f5c76e', robeTop: '#2c3e5a', robeBot: '#162030', aura: 'rgba(245, 199, 110, 0.32)' },
  insight: { id: 'insight', label: '司南窥破', shortLabel: '窥破', accent: '#6cf0e2', robeTop: '#1d4d4f', robeBot: '#0f2629', aura: 'rgba(108, 240, 226, 0.36)' },
  warn: { id: 'warn', label: '凛然示警', shortLabel: '示警', accent: '#ff9671', robeTop: '#56262a', robeBot: '#291215', aura: 'rgba(255, 150, 113, 0.36)' }
});

const GUIDE_SU_PORTRAIT_PATHS = Object.freeze({
  idle: 'assets_main/art/heroine_linghu.webp',
  insight: 'assets_main/art/heroine_yixian.webp',
  warn: 'assets_main/art/heroine_jinghong.webp'
});

const GUIDE_CATEGORIES = Object.freeze([
  { key: 'boss', label: '首领破招' },
  { key: 'combat', label: '实战玄机' },
  { key: 'build', label: '刷宝养成' },
  { key: 'camp', label: '护肝秘籍' }
]);

// 24 条纯简体中文山海百晓知识库（6 首领破招 + 6 实战玄机 + 6 刷宝养成 + 6 护肝秘籍 = 24 条）
const SHANHAI_GUIDE_ENTRIES_24 = Object.freeze([
  // 一、首领破招（6条）
  {
    id: 'boss_prologue_sunbow',
    category: 'boss',
    state: 'insight',
    bossId: 'prologue_armored_bear',
    title: '射日序章 · 披甲裂山熊',
    weakness: '胸腹赤金裂隙红圈',
    counter: '序章附体享五连神矢与二成五锁血保底，瞄准胸口红圈一击碎甲必落射日神弓残片·壹。'
  },
  {
    id: 'boss_stage2_frost',
    category: 'boss',
    state: 'warn',
    bossId: 'stage2_frost_boss',
    title: '寒霜削峰 · 寒林霜熊妖将',
    weakness: '常态二颗、狂暴三颗寒冰球与胸首红圈',
    counter: '冰球落地前零点六五秒亮起冰蓝预警线，一箭射爆冰球可瞬回十二点内力并化解寒潮减速。'
  },
  {
    id: 'boss_iron_bear',
    category: 'boss',
    state: 'warn',
    bossId: 'iron_bear_king',
    title: '第一境首领 · 玄铁黑熊王',
    weakness: '人立咆哮时胸口玄铁护心镜红圈',
    counter: '黑熊王蓄力折线扑击前有充足红圈预警，连中两箭破招可令其仰天僵直并承受双倍要害重创。'
  },
  {
    id: 'boss_sky_eagle',
    category: 'boss',
    state: 'insight',
    bossId: 'sky_eagle_king',
    title: '第二境首领 · 苍穹金雕王',
    weakness: '盘旋变线俯冲刹那的胸腹金羽红圈',
    counter: '雪山横风剧烈，先观顶部风向标逆风微偏半身位，待其悬停收翼时开启凝神屏息一箭贯胸。'
  },
  {
    id: 'boss_flame_yeti',
    category: 'boss',
    state: 'warn',
    bossId: 'flame_yeti_king',
    title: '第三境首领 · 赤焰雪怪王',
    weakness: '举石蓄力眉心红圈与凌空赤焰巨石',
    counter: '切莫长按死锁准星逾零点九秒以免触发侧滚闪避；巨石抛飞途中射碎巨石可反震其进入破绽态。'
  },
  {
    id: 'boss_taotie_baal',
    category: 'boss',
    state: 'warn',
    bossId: 'taotie_world_boss',
    title: '终极凶兽 · 吞天饕餮与太虚幻身',
    weakness: '二阶噬灵旋涡风眼与幽紫幻身本体',
    counter: '二阶旋涡会偏折箭轨，宜用追魂穿云或爆裂火鸦；通天塔遇幽紫分身优先击碎幻身触发真身反噬僵直。'
  },

  // 二、实战玄机（6条）
  {
    id: 'combat_active_reload',
    category: 'combat',
    state: 'insight',
    bossId: '',
    title: '妙手连珠 · 探囊极速换箭',
    weakness: '换箭进度条金色高亮甜区',
    counter: '箭匣打空自动换箭时，看准金色区间轻点换箭钮即可瞬满箭匣，并赋予后续数箭暴击锋芒加成。'
  },
  {
    id: 'combat_focus_bullet_time',
    category: 'combat',
    state: 'idle',
    bossId: '',
    title: '凝神屏息 · 缓时稳弓锁要害',
    weakness: '高速移动飞禽与首领变线俯冲',
    counter: '左手拉弓瞄准的同时右手按住右下凝神屏息，全场流速减缓四成五且消除呼吸晃动，专克疾风猎物。'
  },
  {
    id: 'combat_melee_parry',
    category: 'combat',
    state: 'warn',
    bossId: '',
    title: '近身凶扑 · 红圈打断防裂屏',
    weakness: '地面猛兽与树冠猿妖蓄力红圈',
    counter: '前排凶兽逼近亮起红圈时优先转火打断；若不幸被扑致残，可启用金钟护体震晕全场转危为安。'
  },
  {
    id: 'combat_intercept_orb',
    category: 'combat',
    state: 'insight',
    bossId: '',
    title: '弹幕拦截 · 扇影清场回丹田',
    weakness: '敌方投射毒刺、冰羽与火弹',
    counter: '敌方弹幕皆可凌空射爆！装配扇影连珠一次齐射三至七矢，既可清扫漫天弹幕又能稳回丹田内力。'
  },
  {
    id: 'combat_wind_gravity',
    category: 'combat',
    state: 'idle',
    bossId: '',
    title: '朔风坠矢 · 七枚弹道预测点',
    weakness: '中高阶猎场横风与远距下坠',
    counter: '拉弓时七枚金色预测点已实时算入当前风力与重力下坠，只需将末端光点压住红圈即可百步穿杨。'
  },
  {
    id: 'combat_arrows_conservation',
    category: 'combat',
    state: 'warn',
    bossId: '',
    title: '箭壶续航 · 破甲神箭斩重甲',
    weakness: '石肤精英与厚甲镇关王',
    counter: '起始箭壶备足四十八支羽箭，遇高护甲首领切忌刮痧空射，配合破甲灵箭或铁匠铺破甲词缀事半功倍。'
  },

  // 三、刷宝养成（6条）
  {
    id: 'build_resist_cap60',
    category: 'build',
    state: 'insight',
    bossId: '',
    title: '护体玄元 · 六成减伤与元素克制',
    weakness: '凶兽境抗性折损与元素词缀怪',
    counter: '全游已废除免疫死局，护体减伤与玄元全抗上限均为六成；善用火鸦克寒兽、冰封制狂猿可获正收益增伤。'
  },
  {
    id: 'build_three_schools_nine',
    category: 'build',
    state: 'idle',
    bossId: '',
    title: '三宗九招 · 攻防法自由配装',
    weakness: '不同关卡波次压力差异',
    counter: '穿杨主攻群扫贯云、金钟主防缓矢替身、玄术主修火冰雷三法，三十级共三十二点心法可随时猎金重修。'
  },
  {
    id: 'build_auto_best_equip',
    category: 'build',
    state: 'idle',
    bossId: '',
    title: '最佳披挂 · 等比例锁血换装',
    weakness: '五槽装备更替与气血波动',
    counter: '行囊内点一键最佳披挂即可智能择优穿戴五槽与灵符；换装改变气血上限时严格按当前气血比例平滑换算。'
  },
  {
    id: 'build_first_clear_pity',
    category: 'build',
    state: 'insight',
    bossId: '',
    title: '首通金标 · 古宝保底与概率公示',
    weakness: '非酋久刷不出金装之忧',
    counter: '镇关首领与通天塔十层首通必得金标重宝，重复通关清晰标注首通已领；宝箱与铁匠铺点击问号可查透明掉率。'
  },
  {
    id: 'build_smith_three_hammers',
    category: 'build',
    state: 'idle',
    bossId: '',
    title: '炉火百炼 · 三锤赤金巧夺天工',
    weakness: '神兵突破与定向词缀打造',
    counter: '老胡铁匠铺先择破甲、稳弦或寻宝偏向，三锤落入赤金温区即可锻出巧夺天工极品属性。'
  },
  {
    id: 'build_five_legendaries',
    category: 'build',
    state: 'insight',
    bossId: '',
    title: '五大古宝 · 传世神兵特效联动',
    weakness: '三十关凶兽试炼高难卡点',
    counter: '后羿落日弓灼烧贯体、昆仑寒霜弩迟缓冰封、百步穿杨壶扩充箭匣、青丘九尾佩绝境护盾、刑天断岳弓碎甲破敌。'
  },

  // 四、护肝秘籍（6条）
  {
    id: 'camp_qiankun_stash_120',
    category: 'camp',
    state: 'idle',
    bossId: '',
    title: '乾坤大箱 · 百廿格传世宝匣',
    weakness: '随身行囊满溢整理繁琐',
    counter: '营地乾坤大箱提供一百二十格独立储物位，神兵、灵材、秘宝分栏典藏，加锁古宝永防误熔。'
  },
  {
    id: 'camp_auto_smelt',
    category: 'camp',
    state: 'idle',
    bossId: '',
    title: '自动熔炉 · 凡品结算化玄铁',
    weakness: '中后期刷宝频繁手动分解',
    counter: '在随身行囊开启凡品自动熔炉后，出猎结算所得凡品器械将自动折算为玄铁精粹，零操作清爽刷宝。'
  },
  {
    id: 'camp_auto_patrol',
    category: 'camp',
    state: 'insight',
    bossId: '',
    title: '巡山托管 · 首通解锁省心速刷',
    weakness: '已通关猎场重复刷材料疲劳',
    counter: '击败对应境域镇关首领后即可在猎场右下开启巡山托管，自动索敌拉弓放箭，轻松收割锻造灵材。'
  },
  {
    id: 'camp_bonfire_12h',
    category: 'camp',
    state: 'idle',
    bossId: '',
    title: '篝火巡猎 · 十二时辰离线收益',
    weakness: '忙碌离线期间养成掉队',
    counter: '青松营地篝火最长累积十二小时离线巡猎收益，上线轻点营地顶栏篝火角标即可一键领取猎金与玄铁。'
  },
  {
    id: 'camp_herb_shen_clinic',
    category: 'camp',
    state: 'idle',
    bossId: '',
    title: '青松药圃 · 免费施针与固本灵汤',
    weakness: '重创归营残血等待调息',
    counter: '战败归营可赴药圃请沈清茗免费施针瞬满气血，更能消耗一份山猪肉或鹿肉熬制固本灵汤提升一成五气血上限。'
  },
  {
    id: 'camp_tavern_my_miniapp',
    category: 'camp',
    state: 'insight',
    bossId: '',
    title: '听风辨骨与添加我的小程序厚礼',
    weakness: '稀缺紫金图纸与神弓残片获取',
    counter: '喘息关不妨赴村口酒肆听风辨骨赢百炼图纸；首通第三关或营地顶栏添加到我的小程序更可领珍品神弓厚礼。'
  }
]);

const spriteCache = Object.create(null);

function resolveGuideSprite(canvas, path) {
  if (!path) return null;
  const rec = spriteCache[path];
  if (rec) return rec.loaded ? rec.img : null;
  const img = PlatformAdapter.createImage(canvas);
  if (!img) return null;
  const entry = { loaded: false, img: null };
  spriteCache[path] = entry;
  try {
    img.onload = () => {
      if ((img.naturalWidth || img.width) > 0) {
        entry.loaded = true;
        entry.img = img;
      }
    };
    img.onerror = () => { entry.loaded = false; };
    img.src = path;
  } catch (e) {
    entry.loaded = false;
  }
  return null;
}

function findEntryForBossOrReason(bossId, defeatReason) {
  const bId = String(bossId || '').trim();
  if (bId) {
    if (bId.includes('taotie') || bId.includes('tower')) {
      const m = SHANHAI_GUIDE_ENTRIES_24.find((e) => e.id === 'boss_taotie_baal');
      if (m) return m;
    }
    const exact = SHANHAI_GUIDE_ENTRIES_24.find((e) => e.bossId === bId);
    if (exact) return exact;
  }
  if (defeatReason === 'arrows_empty') {
    return SHANHAI_GUIDE_ENTRIES_24.find((e) => e.id === 'combat_arrows_conservation') || SHANHAI_GUIDE_ENTRIES_24[0];
  }
  if (defeatReason === 'time_up') {
    return SHANHAI_GUIDE_ENTRIES_24.find((e) => e.id === 'combat_active_reload') || SHANHAI_GUIDE_ENTRIES_24[0];
  }
  return SHANHAI_GUIDE_ENTRIES_24.find((e) => e.id === 'boss_iron_bear') || SHANHAI_GUIDE_ENTRIES_24[0];
}

function renderSuJiuliPortrait(ctx, canvas, rect, stateKey, clock, fillRoundRect) {
  const st = GUIDE_SU_STATES[stateKey] || GUIDE_SU_STATES.idle;
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  const w = Math.round(rect.w);
  const h = Math.round(rect.h);
  const pulse = 0.5 + 0.5 * Math.sin((Number(clock) || 0) * 2.6);

  ctx.save();
  fillRoundRect(ctx, x, y, w, h, 10, st.robeBot, st.accent, 1.5);
  fillRoundRect(ctx, x + 2, y + 2, w - 4, h - 4, 8, st.robeTop, st.aura, 1.0);

  const img = resolveGuideSprite(canvas, GUIDE_SU_PORTRAIT_PATHS[st.id]);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 3, y + 3, w - 6, h - 22);
    ctx.clip();
    ctx.drawImage(img, x + 3, y + 3, w - 6, h - 20);
    ctx.restore();
  } else {
    // 零破洞东方古风全彩立绘矢量兜底（绝不用黑底硬阈值抠图）
    const cx = x + w * 0.5;
    const headY = y + h * 0.34;
    const r = Math.max(12, Math.round(w * 0.21));
    ctx.fillStyle = st.aura;
    ctx.beginPath();
    ctx.arc(cx, headY, r * (1.45 + 0.08 * pulse), 0, Math.PI * 2);
    if (typeof ctx.fill === 'function') ctx.fill();

    ctx.fillStyle = st.id === 'warn' ? '#7c2d36' : (st.id === 'insight' ? '#1f6e72' : '#435c82');
    ctx.beginPath();
    ctx.arc(cx, y + h * 0.78, w * 0.36, Math.PI, Math.PI * 2);
    if (typeof ctx.fill === 'function') ctx.fill();

    ctx.fillStyle = '#1d1822';
    ctx.beginPath();
    ctx.arc(cx, headY - 2, r * 1.12, 0, Math.PI * 2);
    if (typeof ctx.fill === 'function') ctx.fill();

    ctx.fillStyle = '#f4d7c2';
    ctx.beginPath();
    ctx.arc(cx, headY + 1, r * 0.88, 0, Math.PI * 2);
    if (typeof ctx.fill === 'function') ctx.fill();

    // 司南发簪
    fillRoundRect(ctx, cx - r * 0.45, headY - r * 1.35, r * 0.9, 5, 2.5, st.accent, null, 0);
  }

  // 底部三态铭牌
  const tagH = 18;
  fillRoundRect(ctx, x + 4, y + h - tagH - 3, w - 8, tagH, 5, 'rgba(12, 15, 22, 0.92)', st.accent, 1);
  ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 10px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`苏九黎·${st.shortLabel}`, x + w * 0.5, y + h - tagH * 0.5 - 2.5, w - 12);
  ctx.restore();
}

function drawSuGuideModal(env, rect, startY) {
  const { ctx, canvas, ui, fillRoundRect, wrapChineseLines, drawButton } = env;
  let y = startY;
  if (!ui.suGuideCategory) ui.suGuideCategory = 'boss';
  const focusEntry = SHANHAI_GUIDE_ENTRIES_24.find((e) => e.id === ui.suGuideSelectedId)
    || SHANHAI_GUIDE_ENTRIES_24.find((e) => e.category === ui.suGuideCategory)
    || SHANHAI_GUIDE_ENTRIES_24[0];
  const stateKey = (focusEntry && focusEntry.state) || 'insight';

  // 1. 顶部司南灵使·苏九黎三态全彩半身对白卡
  const heroCardH = 128;
  const stMeta = GUIDE_SU_STATES[stateKey] || GUIDE_SU_STATES.insight;
  fillRoundRect(ctx, rect.x, y, rect.w, heroCardH, 11, 'rgba(18, 26, 36, 0.96)', stMeta.accent, 1.4);
  const pRect = { x: rect.x + 10, y: y + 10, w: 82, h: heroCardH - 20 };
  renderSuJiuliPortrait(ctx, canvas, pRect, stateKey, Date.now() * 0.001, fillRoundRect);

  const tx = pRect.x + pRect.w + 10;
  const tw = Math.max(120, rect.x + rect.w - 10 - tx);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = stMeta.accent;
  ctx.font = 'bold 13px serif';
  ctx.fillText(`司南灵使·苏九黎（${stMeta.label} · 共二十四卷）`, tx, y + 10, tw);

  ctx.fillStyle = '#fff3d4';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(`当前详批：【${focusEntry.title}】`, tx, y + 31, tw);

  ctx.fillStyle = '#92f2e4';
  ctx.font = '11px sans-serif';
  ctx.fillText(`破绽要害：${focusEntry.weakness}`, tx, y + 51, tw);

  ctx.fillStyle = '#dce6f2';
  ctx.font = '10.5px sans-serif';
  const cLines = wrapChineseLines(ctx, focusEntry.counter, tw, 3);
  for (let i = 0; i < cLines.length; i += 1) {
    ctx.fillText(cLines[i], tx, y + 70 + i * 15, tw);
  }
  ctx.restore();
  y += heroCardH + 10;

  // 2. 四大分类页签（首领破招 / 实战玄机 / 刷宝养成 / 护肝秘籍）
  const tabGap = 6;
  const tabW = Math.floor((rect.w - tabGap * (GUIDE_CATEGORIES.length - 1)) / GUIDE_CATEGORIES.length);
  for (let i = 0; i < GUIDE_CATEGORIES.length; i += 1) {
    const cat = GUIDE_CATEGORIES[i];
    const active = ui.suGuideCategory === cat.key;
    drawButton(`su_guide_tab_${cat.key}`, rect.x + i * (tabW + tabGap), y, tabW, 28, cat.label, {
      bg: active ? 'rgba(152, 58, 26, 0.96)' : 'rgba(26, 34, 46, 0.92)',
      border: active ? '#ffd875' : 'rgba(182, 196, 214, 0.45)',
      textColor: active ? '#fff8e2' : '#cad6e4',
      fontSize: 11,
      radius: 8,
      clipRect: rect,
      onTap: () => {
        ui.suGuideCategory = cat.key;
        const firstInCat = SHANHAI_GUIDE_ENTRIES_24.find((e) => e.category === cat.key);
        if (firstInCat) ui.suGuideSelectedId = firstInCat.id;
        ui.modalScrollY = 0;
      }
    });
  }
  y += 36;

  // 3. 当前分类词条列表
  const list = SHANHAI_GUIDE_ENTRIES_24.filter((e) => e.category === ui.suGuideCategory);
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const isSel = focusEntry && focusEntry.id === item.id;
    const cardH = 82;
    fillRoundRect(
      ctx,
      rect.x,
      y,
      rect.w,
      cardH,
      9,
      isSel ? 'rgba(38, 32, 22, 0.96)' : 'rgba(22, 28, 38, 0.92)',
      isSel ? '#ffd86b' : 'rgba(168, 184, 204, 0.38)',
      isSel ? 1.5 : 1.0
    );
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isSel ? '#ffe28a' : '#f2e4c8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${i + 1}. ${item.title}`, rect.x + 10, y + 8, rect.w - 84);

    ctx.fillStyle = '#7ef5dd';
    ctx.font = '10px sans-serif';
    ctx.fillText(`要害：${item.weakness}`, rect.x + 10, y + 27, rect.w - 20);

    ctx.fillStyle = '#c8d4e2';
    ctx.font = '10px sans-serif';
    const dLines = wrapChineseLines(ctx, item.counter, rect.w - 20, 2);
    for (let li = 0; li < dLines.length; li += 1) {
      ctx.fillText(dLines[li], rect.x + 10, y + 44 + li * 15, rect.w - 20);
    }
    ctx.restore();

    drawButton(`su_guide_pick_${item.id}`, rect.x + rect.w - 68, y + 6, 58, 22, isSel ? '详批中' : '问破招', {
      bg: isSel ? 'rgba(42, 96, 82, 0.94)' : 'rgba(54, 66, 84, 0.92)',
      border: isSel ? '#7ef5dd' : '#d6b676',
      fontSize: 10,
      radius: 6,
      clipRect: rect,
      onTap: () => {
        ui.suGuideSelectedId = item.id;
      }
    });
    y += cardH + 8;
  }

  return y;
}

module.exports = {
  GUIDE_SU_STATES,
  GUIDE_CATEGORIES,
  SHANHAI_GUIDE_ENTRIES_24,
  findEntryForBossOrReason,
  renderSuJiuliPortrait,
  drawSuGuideModal
};
