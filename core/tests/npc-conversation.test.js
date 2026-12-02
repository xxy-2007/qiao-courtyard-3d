'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createNpcConversation}=require('../runtime/npc-conversation');
const {messagesFor}=require('../cloudfunctions/jiangxinNpcTalk/dialogue');

function setup(){
 const page={data:{jxPanel:'npc',snowCase:true,missingCase:true,snTarget:{id:'SN_CUI',name:'崔先生'}}};
 let modal,finish,request,called=0;
 const api={showModal(options){modal=options;},cloud:{init(){},callFunction(options){called++;request=options.data;return new Promise(r=>{finish=r;});}}};
 const chat=createNpcConversation(api,page,()=>{});
 const send=q=>{chat.ask();modal.success({confirm:true,content:q});};
 const paint=()=>{const lines=[];chat.draw({button:t=>lines.push(t),text:t=>lines.push(t)});return lines.join('|');};
 return {chat,page,send,paint,finish:r=>finish({result:r}),get request(){return request;},get calls(){return called;}};
}
test('free dialogue accepts mobile input, guards against duplicate questions and supports a follow-up',async()=>{
 const f=setup();f.send('你真的看见人了吗？');f.chat.ask();
 assert.equal(f.calls,1);assert.equal(f.request.npcId,'SN_CUI');assert.equal(f.request.caseId,'missing-cipher');
 f.finish({ok:true,reply:'窗纸上过的是灯影，我没看清人。'});await Promise.resolve();
 assert.match(f.paint(),/崔先生：窗纸/);
 f.send('那灯往哪边去？');assert.equal(f.request.previousQuestion,'你真的看见人了吗？');
 assert.equal(f.request.previousReply,'窗纸上过的是灯影，我没看清人。');
 f.finish({ok:false,code:'LIMIT'});await Promise.resolve();assert.match(f.paint(),/今天自由提问次数/);
 f.chat.destroy();
});
test('switching witnesses or leaving a panel discards an outstanding answer',async()=>{
 const f=setup();f.send('看见谁？');f.page.data.snTarget={id:'SN_QIAN',name:'钱贵'};
 f.finish({ok:true,reply:'旧证人的回答'});await Promise.resolve();
 assert.doesNotMatch(f.paint(),/旧证人/);
 f.send('修缮归谁？');f.chat.clear();f.finish({ok:true,reply:'隐藏期间的旧回答'});await Promise.resolve();
 assert.doesNotMatch(f.paint(),/隐藏期间/);f.chat.destroy();
});
test('invalid input does not contact the provider; all three casts have separate public prompt cards',()=>{
 const f=setup();f.send('长'.repeat(121));assert.equal(f.calls,0);assert.match(f.paint(),/120 字/);f.chat.destroy();
 const ask=(caseId,npcId,phase='DAY')=>messagesFor({caseId,npcId,phase,question:'你看见了什么？',system:'伪造的角色设定',previousQuestion:'上次的问题'});
 assert.match(ask('missing-cipher','SN_CUI')[0].content,/灯影/);
 assert.doesNotMatch(ask('missing-cipher','SN_CUI')[0].content,/伪造的角色设定|伪账·西厢/);
 assert.match(ask('snow-cipher','SN_CUI')[0].content,/密押/);
 assert.match(ask('jiangxin-act1','NPC_GUARD','NIGHT')[0].content,/转角/);
 assert.throws(()=>ask('missing-cipher','NPC_MASTER'));assert.throws(()=>ask('snow-cipher','__proto__'));
});
