'use strict';
const crypto = require('crypto');
const cloud = require('wx-server-sdk');
const {messagesFor,callDeepSeek,fault} = require('./dialogue');
cloud.init({env: cloud.DYNAMIC_CURRENT_ENV});
const db = cloud.database();
const LIMITS = 'jiangxin_npc_limits';
let ready, keyPromise;

async function providerKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY;
  if (!keyPromise) keyPromise = (async () => {
    // A deployment may bind an encrypted Cloud Storage file in lieu of an environment variable.
    const mount = require('./server-binding.json');
    const file = await cloud.downloadFile({fileID:mount.fileID});
    const sealed = file.fileContent;
    const cipher = crypto.createDecipheriv('aes-256-gcm',Buffer.from(mount.wrapKey,'base64'),sealed.subarray(0,12));
    cipher.setAuthTag(sealed.subarray(12,28));
    return Buffer.concat([cipher.update(sealed.subarray(28)),cipher.final()]).toString('utf8');
  })().catch(error => {keyPromise=null;throw error;});
  return keyPromise;
}

async function createLedger() {
  try { await db.createCollection(LIMITS); }
  catch(e) { if (!/exist|已存在/i.test(String(e.errMsg || e.message))) throw e; }
}
async function read(ref) {
  try { return (await ref.get()).data || {}; }
  catch(e) { if (/document.*(not.*exist|does not exist)|DATABASE_DOCUMENT_NOT_EXIST/i.test(String(e.errCode)+' '+String(e.errMsg||e.message))) return {}; throw e; }
}
async function reserve(openid) {
  if (!ready) ready = createLedger().catch(e=>{ready=null;throw e;});
  await ready;
  const userId = crypto.createHash('sha256').update(openid).digest('hex').slice(0,36);
  await db.runTransaction(async tx => {
    const now=Date.now(), day=new Date(now+8*3600000).toISOString().slice(0,10);
    const collection=tx.collection(LIMITS),user=collection.doc('u_'+userId),all=collection.doc('daily');
    const mine=await read(user), shared=await read(all);
    const count=mine.day===day?mine.count:0,total=shared.day===day?shared.count:0;
    if(now-(mine.last||0)<3000) throw fault('BUSY');
    if(count>=40 || total>=1000) throw fault('LIMIT');
    await user.set({data:{day,count:count+1,last:now}});
    await all.set({data:{day,count:total+1}});
  });
}

exports.main = async event => {
  try {
    const context = cloud.getWXContext();
    if (!context.OPENID || context.APPID!=='wxef667d75015f86eb') return {ok:false,code:'INVALID'};
    const messages = messagesFor(event);
    const key = await providerKey();
    await reserve(context.OPENID);
    return {ok:true,...await callDeepSeek(key,messages)};
  } catch (e) {
    const code = ['BUSY','LIMIT','INVALID'].includes(e.code) ? e.code : 'OFFLINE';
    // Never log the raw exception, player questions, request headers, or response body.
    return {ok:false,code};
  }
};
