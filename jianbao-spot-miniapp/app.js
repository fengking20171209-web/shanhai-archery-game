const PlatformAdapter = require('./core/PlatformAdapter');
const SpotSaveAdapter = require('./core/SpotSaveAdapter');
const AudioManager = require('./core/AudioManager');
const ReleaseConfig = require('./core/ReleaseConfig');

const appSpec = {
  globalData: {
    version: ReleaseConfig.VERSION,
    metrics: null,
    saveState: null
  },

  onLaunch() {
    const metrics = PlatformAdapter.getSystemMetrics();
    const saveState = SpotSaveAdapter.loadSpotSave();
    this.globalData.metrics = metrics;
    this.globalData.saveState = saveState;
    AudioManager.init(Boolean(saveState.settings && saveState.settings.muted));
  },

  onHide() {
    if (this.globalData.saveState) {
      SpotSaveAdapter.persistSpotSave(this.globalData.saveState);
    }
  }
};

if (typeof App === 'function') {
  App(appSpec);
}

module.exports = appSpec;
