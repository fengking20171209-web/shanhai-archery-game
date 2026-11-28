/**
 * 提审纯净模式与快速部署热插拔开关
 */
const ReleaseConfig = Object.freeze({
  VERSION: '2.0.0',
  // 联机与热配模式开关（未配云函数地址时零报错静默回退自然周确定性种子）
  ONLINE_MODE: true,
  CLOUD_SEED_ENDPOINT: '',
  // 首版提审默认开启纯净模式：隐藏调试光柱开关，未填真实广告ID时自动平滑降级为每日3次免费侠客援助
  AUDIT_SAFE_MODE: true,
  // 首版默认纯本地离线零延迟秒开；待36首CDN配乐与SSR立绘压制完成后改为 true 即可热接管
  ENABLE_CLOUD_CDN: false,
  // 调试暗金光柱开关（AUDIT_SAFE_MODE 为 true 时强制不生效）
  DEBUG_SKY_BEAM: false,
  // 微信流量主激励视频广告位 ID（留空时保持 noAdFallbackMode: 'free' 显示“限时免费救援”保审包零报错）
  REWARDED_VIDEO_AD_UNIT_ID: '',
  NO_AD_FALLBACK_MODE: 'free',
  // 前 60 秒与前 15 关零开屏零插屏风控硬锁
  ZERO_SPLASH_INTERSTITIAL_BEFORE_SEC: 60,
  ZERO_SPLASH_INTERSTITIAL_BEFORE_STAGE: 15,
  // 填写真实 adUnitId 后收紧 ad.onError 兜底每日上限（最多 1 次，防飞行模式断网刷奖）
  REAL_AD_ERROR_DAILY_FALLBACK_MAX: 1,
  // 新号唯一赠送免费救急券数量（永不自动恢复）
  INITIAL_FREE_RESCUE_VOUCHERS: 1,
  // 每日免费侠客援助上限
  DAILY_FREE_ASSIST_MAX: 3,
  // 激励视频 1004 无广告填充时的分享兜底每日上限
  SHARE_FALLBACK_DAILY_MAX: 2,
  // L5 服务端激励核验（SSV）预埋开关（首版纯本地离线默认关闭，接入云端时置为 true）
  ENABLE_AD_SSV: false,
  // 通天塔每日固定入塔上限（严禁出售第4次）
  TOWER_DAILY_LIMIT: 3,
  // V1.0 精简刷宝版（方案 2）总开关与外围系统热插拔封存清单（不删 V2 代码，SaveContract 平滑升级）
  MVP_MODE: true,
  MVP_FEATURES: Object.freeze({
    SKIP_NEWBIE_GIFT_POPUP: true,
    FIRST_SHOT_TUTORIAL: true,
    PROGRESSIVE_COMBAT_UNLOCK: true,
    ENABLE_QIANKUN_STASH: false,
    ENABLE_MANUAL_ATTRS: false,
    ENABLE_MARTIAL_TREE: false,
    ENABLE_QUEST_SCROLL: false,
    ENABLE_TOWER: false,
    ENABLE_MINING: false,
    ENABLE_ALCHEMY: false,
    ENABLE_WILLOW: false,
    ENABLE_DAILY_LOTS: false,
    ENABLE_BESTIARY: false,
    ENABLE_FOLLOWUP_STORY: false
  }),
  isFeatureEnabled(featureKey) {
    if (!ReleaseConfig.MVP_MODE) {
      if (featureKey === 'SKIP_NEWBIE_GIFT_POPUP' || featureKey === 'FIRST_SHOT_TUTORIAL' || featureKey === 'PROGRESSIVE_COMBAT_UNLOCK') {
        return false;
      }
      return true;
    }
    const map = ReleaseConfig.MVP_FEATURES || {};
    return map[featureKey] === true;
  },
  // 跨游戏统一矩阵背包存储键
  MATRIX_SAVE_KEY: 'guofeng_matrix_save_v1',
  // 本游戏主存档存储键
  LOCAL_SAVE_KEY: 'shanhai_archery_save_v1',
  // 本游戏主存档双槽原子备份键（.bak）
  LOCAL_SAVE_BAK_KEY: 'shanhai_archery_save_v1_bak',
  // 防外部篡改影子校验存档键
  SHADOW_SAVE_KEY: 'shanhai_save_shadow_v1'
});

module.exports = ReleaseConfig;
