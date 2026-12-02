const PlatformAdapter = require('./PlatformAdapter');
let clubBtn = null;
let visibleState = false;
function syncGameClubButton(metrics, shouldShow) {
if (!PlatformAdapter.hasWx() || typeof wx.createGameClubButton !== 'function') {
return false;
}
const m = metrics || PlatformAdapter.getSystemMetrics();
const menu = m.menuRect || { top: 48, bottom: 80, left: (m.windowWidth || 375) - 94 };
const size = 30;
const navCenterY = (menu.top + menu.bottom) * 0.5;
const rightSafeX = (m.windowWidth || 375) - Math.max(96, m.capsuleRightReserve || 98);
const left = Math.max(12, Math.round(rightSafeX - 72 - size));
const top = Math.round(navCenterY - size * 0.5);
if (!clubBtn) {
try {
clubBtn = wx.createGameClubButton({
icon: 'white',
style: {
left,
top,
width: size,
height: size
}
});
} catch (e) {
clubBtn = null;
return false;
}
} else if (clubBtn.style) {
clubBtn.style.left = left;
clubBtn.style.top = top;
}
if (clubBtn) {
try {
if (shouldShow && !visibleState && typeof clubBtn.show === 'function') {
clubBtn.show();
visibleState = true;
} else if (!shouldShow && visibleState && typeof clubBtn.hide === 'function') {
clubBtn.hide();
visibleState = false;
}
} catch (e) {}
}
return Boolean(clubBtn);
}
function destroyGameClubButton() {
if (clubBtn && typeof clubBtn.destroy === 'function') {
try { clubBtn.destroy(); } catch (e) {}
}
clubBtn = null;
visibleState = false;
}
module.exports = {
syncGameClubButton,
destroyGameClubButton
};
