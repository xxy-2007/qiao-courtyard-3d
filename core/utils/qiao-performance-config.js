'use strict';

module.exports = {
  contextAttributes(device,quality){
    const phone=/android|ios|ohos|harmony/i.test(device.platform||device.system||'');
    const reduced=phone&&quality!=='high'&&(quality==='smooth'||
      require('./qiao-atmosphere').resolveVisualState({deviceInfo:device}).deviceLow);
    return {antialias:!reduced,alpha:false};
  },
  ui: {
    frameIntervalMs: 33,
    textLayoutCacheEntries: 128
  },
  rendering: {
    mobileFrustumGuard: .55, // world metres; 0 restores exact fine culling on every move.
    // On WebGL1 without multi-draw, bridge short index gaps to limit draw calls.
    mobileIndexGap: 384,
    maxPixelRatio: {smooth: 1, balanced: 1.5, high: 2},
    maxPixels: {smooth: 440000, balanced: 900000, high: 1500000},
    lowDevicePixelRatio: {smooth: 1, balanced: 1.25, high: 1.5},
    lowDevicePixels: {smooth: 440000, balanced: 620000, high: 820000},
    minScale: {smooth: .72, balanced: .60, high: .55},
    downStep: .10,
    severeDownStep: .16,
    upStep: .06,
    sampleWindowMs: 1000,
    minimumSamples: 12,
    slowFrameMs: 36,
    severeFrameMs: 48,
    slowWindows: 2,
    recoverFrameMs: 34,
    recoveryWindows: 4,
    anisotropy: {smooth: 2, balanced: 4, high: 8}
  }
};
