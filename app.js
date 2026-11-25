const PlatformAdapter = require('./core/PlatformAdapter');
const SaveContract = require('./core/SaveContract');
const AudioManager = require('./core/AudioManager');
const ReleaseConfig = require('./core/ReleaseConfig');

App({
  globalData: {
    version: ReleaseConfig.VERSION,
    metrics: null,
    saveState: null
  },

  onLaunch() {
    const metrics = PlatformAdapter.getSystemMetrics();
    const saveState = SaveContract.loadSave();
    this.globalData.metrics = metrics;
    this.globalData.saveState = saveState;
    AudioManager.init(saveState.settings && saveState.settings.muted);
  },

  onHide() {
    if (this.globalData.saveState) {
      SaveContract.persistSave(this.globalData.saveState);
    }
  }
});
