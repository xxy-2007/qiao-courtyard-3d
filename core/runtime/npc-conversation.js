'use strict';

const {labels,startGesture,sampleGesture}=require('./npc-gesture');
const ENV = 'cloud1-d8gbh655uf11690fc';
const FUNCTION = 'jiangxinNpcTalk';
const MAX_QUESTION = 120;
const errors = {
  LIMIT: '今天自由提问次数用完了，可以直接选下面的问题。',
  BUSY: '请等一下，再问下一句。',
  OFFLINE: '暂时连不上网络，可以重试或直接点选问题。',
  INVALID: '请用不超过 120 字的一句话提问。'
};

function createNpcConversation(api, page, redraw) {
  let target = null, phase = '', ticket = 0, busy = false, draft = '', answer = '', error = '', previous = null;
  let gesture=null;
  let cloudReady = false, timer = null, disposed = false;
  function sync() {
    const d = page.data;
    const next = d.jxPanel === 'npc' ? (d.snowCase ? d.snTarget : d.jxTarget) : null;
    const time = d.snPhase || d.jxPhase || 'DAY';
    if (next !== target || phase !== time) {
      reset(); target = next; phase = time;
    }
  }
  function reset() {
    gesture=null; ticket++; clearTimeout(timer); timer = null; busy = false;
    target = null; draft = ''; answer = ''; error = ''; previous = null;
  }
  function valid(id) { sync(); return !disposed && id === ticket && !!target; }
  function stateError(id, message) {
    if (!valid(id)) return;
    clearTimeout(timer); busy = false; error = message; redraw(true);
  }
  async function submit(id, content) {
    if (!valid(id)) return;
    const question = String(content || '').trim();
    if (!question) { busy = false; redraw(true); return; }
    draft = question; error = ''; answer = ''; gesture=null;
    if(page.data.architectCase)page.setData({snNpcSection:'record',snLeaf:0});
    if (Array.from(question).length > MAX_QUESTION) return stateError(id, errors.INVALID);
    if (!api.cloud || !api.cloud.callFunction) return stateError(id, errors.OFFLINE);
    try {
      if (!cloudReady) { api.cloud.init({env: ENV}); cloudReady = true; }
      const d = page.data;
      const data = {caseId: d.architectCase ? 'architect-murder' : d.missingCase ? 'missing-cipher' : d.snowCase ? 'snow-cipher' : 'jiangxin-act1',
        ...(d.architectCase ? {clues:(d.snClues||[]).map(c=>c.id)} : {}),
        npcId: target.id, phase, question, previousQuestion: previous ? previous.question : '',
        previousReply: previous ? previous.reply : ''};
      redraw(true);
      timer = setTimeout(() => {
        if (valid(id)) { stateError(id, errors.OFFLINE); ticket++; }
      }, 23000);
      const response = await api.cloud.callFunction({name: FUNCTION, config: {env: ENV}, data});
      if (!valid(id)) return;
      clearTimeout(timer); busy = false;
      const result = response && response.result;
      if (result && result.ok && typeof result.reply === 'string' && result.reply.trim()) {
        answer = result.reply.trim(); previous = {question, reply:answer};
        gesture = startGesture(result.gesture,Date.now());
      } else error = errors[result && result.code] || errors.OFFLINE;
      redraw(true);
    } catch (_) { stateError(id, errors.OFFLINE); }
  }
  function ask() {
    sync(); if (disposed || !target || busy) return;
    const id = ++ticket;
    if (!api.showModal) return stateError(id, '请在手机微信中输入问题。');
    busy = true;
    try {
      api.showModal({
        title: '向' + (target.name || String(target.label || '证人').split(' · ')[0]) + '提问',
        editable: true, placeholderText: '输入你的问题（最多 120 字）', content: error ? draft : '',
        confirmText: '提问', cancelText: '取消',
        success(r) {
          if (!valid(id)) return;
          if (r.confirm) submit(id, r.content);
          else { busy = false; redraw(true); }
        },
        fail() { stateError(id, '输入框未能打开，请重试。'); }
      });
    } catch (_) { stateError(id, '输入框未能打开，请重试。'); }
  }
  function speaker() {
    sync(); if (!target || disposed) return null;
    const scene=page.data.snowCase?page.snowScene:page.jiangxinScene;
    return scene&&scene.speakerMesh?scene.speakerMesh(target.id):null;
  }
  function frame(rect,width,height) {
    const mesh=rect&&speaker(), game=page.viewer&&page.viewer.game;
    if(!mesh||!game)return null;
    return {mesh,rect,width,height,pose:sampleGesture(gesture,Date.now(),mesh.position,game.player)};
  }
  function replay(){
    if(!speaker()||!gesture)return;
    gesture=startGesture(gesture.name,Date.now());redraw(true);
  }
  function gestureLabel(){return gesture?labels[gesture.name]:'';}
  function draw(flow) {
    sync(); if (!target) return;
    flow.button(busy ? '等待回答…' : previous ? '继续追问' : '自由提问', '@npcAsk', {}, {disabled: busy});
    if (draft) flow.text('你问：' + draft);
    if (answer) {
      flow.text((target.name || target.label) + '：' + answer);
      flow.text('AI 角色回答 · 线索请以现场核对为准。', undefined, 12);
    }
    if (error) flow.text(error);
    if (!answer && !busy && !error) flow.text('AI 自由对话 · 可以直接输入问题询问。', undefined, 12);
  }
  return {sync, ask, draw, speaker, frame, replay, gestureLabel, reading:()=>({busy,reply:answer||error,asked:!!draft}), clear: reset, destroy() { disposed = true; reset(); }};
}
module.exports = {createNpcConversation};
