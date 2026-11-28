/**
 * GameClubManager.js
 * 提炼自 wechat-minigame-publisher-skill 游戏圈最佳实践（零第三方依赖，原生 Canvas / 矩阵通用）
 * 解决四大真机痛点：
 *   1. Web 预览环境 (:18090 / :18094) 无 wx 接口时安全静默降级，绝不报错阻断
 *   2. 自动读取手机安全区与右上角微信胶囊位置，换算真实屏幕逻辑像素，绝不遮挡准星或胶囊
 *   3. 严格全局单例：回营地 show()，进战斗/开全屏弹窗 hide()，彻底杜绝返回营地叠出重影按钮
 *   4. 配套 <= 50KB 图标体积门禁约定
 */

class GameClubManager {
  constructor() {
    this._btn = null;
    this._visible = false;
    this._currentIcon = '';
  }

  /**
   * 检测当前环境是否支持微信原生游戏圈按钮
   */
  isSupported(wxEnv) {
    const api = wxEnv || (typeof wx !== 'undefined' ? wx : null);
    return Boolean(api && typeof api.createGameClubButton === 'function');
  }

  /**
   * 计算避开右上角胶囊与刘海屏安全区的屏幕逻辑像素位置
   * 默认放在屏幕左侧偏上或右上胶囊正下方安全空白处（远离营地中央「出猎」大按钮）
   */
  computeSafeRect(wxEnv, options = {}) {
    const api = wxEnv || (typeof wx !== 'undefined' ? wx : null);
    const size = options.size || 44;
    const margin = options.margin || 12;

    let windowWidth = 375;
    let safeTop = 44;

    if (api) {
      if (typeof api.getWindowInfo === 'function') {
        const info = api.getWindowInfo() || {};
        windowWidth = info.windowWidth || windowWidth;
        safeTop = (info.safeArea && info.safeArea.top) ? info.safeArea.top : safeTop;
      } else if (typeof api.getSystemInfoSync === 'function') {
        const sys = api.getSystemInfoSync() || {};
        windowWidth = sys.windowWidth || windowWidth;
        safeTop = (sys.safeArea && sys.safeArea.top) ? sys.safeArea.top : safeTop;
      }
    }

    let capsuleBottom = safeTop + 36;
    if (api && typeof api.getMenuButtonBoundingClientRect === 'function') {
      const rect = api.getMenuButtonBoundingClientRect();
      if (rect && rect.bottom) {
        capsuleBottom = rect.bottom;
      }
    }

    const anchor = options.anchor || 'right-below-capsule';
    const left = anchor === 'left-top'
      ? margin
      : Math.max(margin, windowWidth - size - margin);
    const top = capsuleBottom + margin;

    return { left: Math.round(left), top: Math.round(top), width: size, height: size };
  }

  /**
   * 进入营地主界面时调用：只创建一次，后续复用 show()
   */
  showInCamp(options = {}, wxEnv = null) {
    const api = wxEnv || (typeof wx !== 'undefined' ? wx : null);
    if (!this.isSupported(api)) {
      return { active: false, reason: 'non_wechat_or_unsupported' };
    }

    const icon = options.icon || 'assets/ui/btn_game_club.png';
    const rect = this.computeSafeRect(api, options);

    if (!this._btn) {
      this._btn = api.createGameClubButton({
        type: 'image',
        image: icon,
        style: rect,
      });
      this._currentIcon = icon;
    } else if (this._btn.style) {
      this._btn.style.left = rect.left;
      this._btn.style.top = rect.top;
      this._btn.style.width = rect.width;
      this._btn.style.height = rect.height;
    }

    if (this._btn && typeof this._btn.show === 'function') {
      this._btn.show();
    }
    this._visible = true;
    return { active: true, rect, reused: Boolean(this._currentIcon) };
  }

  /**
   * 进入出猎战斗、打开铁匠铺/药圃全屏弹窗时必须调用，防止原生悬浮层挡准星
   */
  hideForBattleOrModal() {
    if (this._btn && typeof this._btn.hide === 'function') {
      this._btn.hide();
    }
    this._visible = false;
  }

  /**
   * 跨小游戏切换或销毁场景时彻底清理实例
   */
  dispose() {
    if (this._btn && typeof this._btn.destroy === 'function') {
      this._btn.destroy();
    }
    this._btn = null;
    this._visible = false;
  }

  getState() {
    return {
      hasInstance: Boolean(this._btn),
      visible: this._visible,
      icon: this._currentIcon,
    };
  }
}

const gameClubManager = new GameClubManager();
module.exports = { GameClubManager, gameClubManager };
