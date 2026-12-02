'use strict';
const KEY='qiao-detective-profile-v1';
const NAMES={male:'林砚',female:'沈知微'};
const valid=id=>id==='male'||id==='female';
function readProfile(api){try{const value=api.getStorageSync(KEY);return valid(value)?value:'';}catch(_){return '';}}
function storeProfile(api,id){if(!valid(id))return false;try{api.setStorageSync(KEY,id);return true;}catch(_){return false;}}
module.exports={KEY,NAMES,valid,readProfile,storeProfile};
