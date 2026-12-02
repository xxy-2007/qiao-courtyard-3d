'use strict';
// Native WebGL1 transfer of the courtyard browser look. No DOM, composer,
// network resources or second full-scene colour pass are required.
const VERSION='courtyard-pbr-20261022';
const QUALITY_KEY='qiao-native-render-quality-v1';
const QUALITY_LABELS={smooth:'流畅',balanced:'均衡',high:'精细'};
const LOOK={exposure:1.12,wetness:.22,bump:1,environment:.72,sun:[1.60,1.43,1.20],sky:[.22,.275,.32]};
function normalizeQuality(value){return Object.prototype.hasOwnProperty.call(QUALITY_LABELS,value)?value:'balanced';}
function readQuality(platform){try{return normalizeQuality(platform&&platform.getStorageSync(QUALITY_KEY));}catch(e){return 'balanced';}}
function saveQuality(platform,value){const quality=normalizeQuality(value);try{if(platform&&platform.setStorageSync)platform.setStorageSync(QUALITY_KEY,quality);}catch(e){}return quality;}
function nextQuality(value){const levels=['smooth','balanced','high'];return levels[(levels.indexOf(normalizeQuality(value))+1)%levels.length];}
function isDevtools(platform){try{const info=platform.getDeviceInfo?platform.getDeviceInfo():platform.getSystemInfoSync?platform.getSystemInfoSync():{};return String(info.platform||'').toLowerCase()==='devtools';}catch(e){return false;}}
module.exports={VERSION,QUALITY_KEY,QUALITY_LABELS,LOOK,normalizeQuality,readQuality,saveQuality,nextQuality,isDevtools};
