/**
 * 提审纯净模式与快速部署热插拔开关
 */
const ReleaseConfig = Object.freeze({
  VERSION: '2.0.0',
  ONLINE_MODE: true,
  CLOUD_SEED_ENDPOINT: '',
  AUDIT_SAFE_MODE: true,
  ENABLE_CLOUD_CDN: false,
  DEBUG_SKY_BEAM: false,
  REWARDED_VIDEO_AD_UNIT_ID: '',
  NO_AD_FALLBACK_MODE: 'free',
  ZERO_SPLASH_INTERSTITIAL_BEFORE_SEC: 60,
  ZERO_SPLASH_INTERSTITIAL_BEFORE_STAGE: 15,
  REAL_AD_ERROR_DAILY_FALLBACK_MAX: 1,
  INITIAL_FREE_RESCUE_VOUCHERS: 1,
  DAILY_FREE_ASSIST_MAX: 3,
  SHARE_FALLBACK_DAILY_MAX: 2,
  ENABLE_AD_SSV: false,
  TOWER_DAILY_LIMIT: 3,
  MVP_MODE: true,
  MVP_FEATURES: Object.freeze({
    SKIP_NEWBIE_GIFT_POPUP: true,
    FIRST_SHOT_TUTORIAL: true,
    PROGRESSIVE_COMBAT_UNLOCK: true,
    ENABLE_QIANKUN_STASH: true,
    ENABLE_MANUAL_ATTRS: true,
    ENABLE_MARTIAL_TREE: true,
    ENABLE_QUEST_SCROLL: true,
    ENABLE_TOWER: true,
    ENABLE_MINING: false,
    ENABLE_ALCHEMY: false,
    ENABLE_WILLOW: false,
    ENABLE_DAILY_LOTS: false,
    ENABLE_BESTIARY: true,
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
  MATRIX_SAVE_KEY: 'guofeng_matrix_save_v1',
  LOCAL_SAVE_KEY: 'shanhai_archery_save_v1',
  LOCAL_SAVE_BAK_KEY: 'shanhai_archery_save_v1_bak',
  SHADOW_SAVE_KEY: 'shanhai_save_shadow_v1'
});

module.exports = ReleaseConfig;
