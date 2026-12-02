'use strict';
const {SITES,LINKS,ENDINGS}=require('./case-content');
class CourtyardCase{
 constructor(saved){const s=saved&&saved.version===1&&saved.game==='yanxia'?saved:{};this.started=!!s.started;this.heard=[];this.solved=[];this.links=[];this.records={};
  for(const site of SITES.slice(0,5)){if((s.heard||[]).includes(site.id))this.heard.push(site.id);if(this.heard.includes(site.id)&&(s.solved||[]).includes(site.id)){this.solved.push(site.id);this.records[site.id]=true;}}
  this.links=LINKS.filter(l=>(s.links||[]).includes(l.id)&&l.clues.every(id=>this.clues().some(e=>e.id===id))).map(l=>l.id);
  if(this.links.length===3&&(s.heard||[]).includes('S6')){this.heard.push('S6');if((s.solved||[]).includes('S6'))this.solved.push('S6');}
  this.ending=this.solved.includes('S6')&&ENDINGS[s.ending]?s.ending:'';this.trials={};this.active='';this.selection='';this.observed=false;
 }
 result(ok,message){return {ok,message};}
 start(){this.started=true;}
 clues(){return SITES.filter(s=>this.solved.includes(s.id)).map(s=>({id:s.clue,title:s.clueTitle,text:s.fact,siteId:s.id}));}
 available(id){return this.started&&SITES.some(s=>s.id===id)&&(id!=='S6'||this.links.length===3);}
 enter(id,player,mode,world){const s=SITES.find(s=>s.id===id);if(!s||!this.available(id))return this.result(false,'先核对前五处现场，在案卷中完成三条证据链。');
  if(mode!=='ground'||!player||!Number.isFinite(player.x)||!Number.isFinite(player.y)||!Number.isFinite(player.z)||Math.hypot(player.x-s.groundAnchor.x,player.z-s.groundAnchor.z)>s.radius||Math.abs(player.y-s.groundAnchor.y)>1.3)return this.result(false,'请先沿院门走到现场附近，再开始问询。');
  if(s.roomId){const room=world&&world.rooms&&world.rooms.find(r=>r.id===s.roomId),b=room&&room.bounds;if(!b||player.x<b.minX||player.x>b.maxX||player.z<b.minZ||player.z>b.maxZ)return this.result(false,'请先从门口走进大厅，再核对箱子。');}
  this.active=id;this.selection='';this.observed=false;this.trials[id]=[];return this.result(true,s.opening);
 }
 ask(){if(!this.active)return this.result(false,'先到现场询问。');const s=SITES.find(s=>s.id===this.active);if(!this.heard.includes(s.id))this.heard.push(s.id);return this.result(true,this.solved.includes(s.id)?s.after:s.reply);}
 select(id){const s=SITES.find(s=>s.id===this.active);if(!s||!this.heard.includes(s.id)||!s.choices.some(c=>c[0]===id))return this.result(false,'先询问证人的具体见闻。');this.selection=id;this.observed=false;return this.result(true,'条件已改变。播放现场复演，再记录观察。');}
 observe(){const s=SITES.find(s=>s.id===this.active);if(!s||!this.selection||!this.heard.includes(s.id))return this.result(false,'先选一种现场条件。');this.observed=true;if(!this.trials[s.id].includes(this.selection))this.trials[s.id].push(this.selection);return this.result(true,s.choices.find(c=>c[0]===this.selection)[2]);}
 conclude(answer){const s=SITES.find(s=>s.id===this.active);if(!s||!this.observed||!this.heard.includes(s.id)||(this.trials[s.id]||[]).length<2)return this.result(false,'两种条件都要在现场复验，才能排除另一种解释。');if(answer!==s.answer)return this.result(false,s.hint);if(!this.solved.includes(s.id))this.solved.push(s.id);return this.result(true,s.fact);}
 link(id,ids){const l=LINKS.find(l=>l.id===id),owned=this.clues().map(e=>e.id);if(!l||!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2||ids.some(i=>!owned.includes(i))||!l.clues.every(i=>ids.includes(i)))return this.result(false,'这两份材料还不能回答这个问题。先区分现场现象、证人猜测和经手记录。');if(!this.links.includes(id))this.links.push(id);return this.result(true,l.result);}
 finish(id){if(!this.solved.includes('S6')||!ENDINGS[id])return this.result(false,'先当面核对箱内原簿与换料记录。');this.ending=id;return this.result(true,ENDINGS[id].text);}
 next(){return SITES.find(s=>!this.solved.includes(s.id)&&this.available(s.id))||null;}
 snapshot(){return {version:1,game:'yanxia',started:this.started,heard:this.heard.slice(),solved:this.solved.slice(),links:this.links.slice(),ending:this.ending};}
}
module.exports={CourtyardCase};
