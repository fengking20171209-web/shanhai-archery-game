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
  // 微信流量主激励视频广告位 ID（留空时由 AdGuard 自动降级为每日免费侠客援助）
  REWARDED_VIDEO_AD_UNIT_ID: '',
  // 每日免费侠客援助上限
  DAILY_FREE_ASSIST_MAX: 3,
  // 激励视频 1004 无广告填充时的分享兜底每日上限
  SHARE_FALLBACK_DAILY_MAX: 2,
  // L5 服务端激励核验（SSV）预埋开关（首版纯本地离线默认关闭，接入云端时置为 true）
  ENABLE_AD_SSV: false,
  // 通天塔每日固定入塔上限（严禁出售第4次）
  TOWER_DAILY_LIMIT: 3,
  // 跨游戏统一矩阵背包存储键
  MATRIX_SAVE_KEY: 'guofeng_matrix_save_v1',
  // 本游戏主存档存储键
  LOCAL_SAVE_KEY: 'shanhai_archery_save_v1',
  // 防外部篡改影子校验存档键
  SHADOW_SAVE_KEY: 'shanhai_save_shadow_v1'
});

module.exports = ReleaseConfig;
