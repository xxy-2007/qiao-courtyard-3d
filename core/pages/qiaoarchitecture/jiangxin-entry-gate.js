'use strict';
// Gameplay entry check, independent of last night's historical courtyard lock.
// Coordinates match the built main arch: X 27.325..28.675, opening Z 10.075..12.325.
const ENTRY_FLAG='FLAG_PASSED_MAIN_GATE';
const ENTRY_SPAWN={x:30,y:.05,z:11.2,yaw:-Math.PI/2};
const ENTRY_APPROACH={x:29.7,y:.05,z:11.2};
const ENTRY_GUARD={x:29.65,y:.05,z:10.6};
const ENTRY_GATE={
 id:'GATE_MAIN_ENTRY',name:'乔家大院正门 · 入院登记',type:'SOCIAL_COURTYARD',challenge:'IDENTITY_AND_PRETEXT',guardId:'NPC_GUARD',roomId:null,regionId:null,
 position:{x:28.6,y:.05,z:11.2},approachLocationId:'L_MAIN_ENTRY_CHECK',insideLocationId:'L_ENTRY',
 collider:{id:'jiangxin-main-entry-door',minX:28.5,maxX:28.7,minY:.05,maxY:2.65,minZ:10.075,maxZ:12.325},
 egressAlwaysAllowed:false,permitPersistent:true,
 prompt:'正门还未放行。护院赵成武在门外拦住你：“先别往里走。你叫什么差事身份，拿着工单进院做什么？”\n你的随身临时工牌写着“修缮学徒”，工单写着“檐下木构尺寸复核”。',
 validCombinations:[{identityId:'IDENTITY_APPRENTICE',pretextId:'PRETEXT_BRACKET',conditions:{itemsAll:['ITEM_WORK_CARD']},result:{permitId:'PERMIT_MAIN_ENTRY',grantsFlags:[ENTRY_FLAG,'FLAG_PASSED_INNER'],line:'赵成武核过工牌与尺寸单：“身份、差事相符，登记好了。进院后先去北一西厢核验，凭这次登记可过修缮院门；档房钥匙和封存试样仍须另办手续。”'}}],
 wrongChoice:{raiseSuspicion:1,loseItems:false,permanentFailure:false,hint:'护院没有开门：“工牌写的是修缮学徒，工单写的是檐下木构尺寸复核。请把身份与差事说明白。”'},
 callGuard:{availableBeforeEntry:true,fromLocationId:'L_MAIN_ENTRY_CHECK',opensNoOtherGate:true}
};
function entryPassed(state){const flags=state&&state.flags;return flags instanceof Set?flags.has(ENTRY_FLAG):Array.isArray(flags)&&flags.includes(ENTRY_FLAG);}
function entryCombination(identity,pretext){return ENTRY_GATE.validCombinations.find(c=>c.identityId===identity&&c.pretextId===pretext)||null;}
function entryLocation(id){return id===ENTRY_GATE.approachLocationId?{id,name:'大院正门外登记处',position:{...ENTRY_APPROACH},roomId:null}:null;}
function guardSchedule(npc,state,schedule){return npc.id==='NPC_GUARD'&&!entryPassed(state)?{...schedule,position:{...ENTRY_GUARD},roomId:null,locationId:ENTRY_GATE.approachLocationId,state:'CHECKING_MAIN_ENTRANCE',activity:'守在正门外核对来人的工牌与差事，登记前不准入院。'}:schedule;}
const sceneConfigs=new WeakMap();
function withEntryGate(config){if(config.gates.some(g=>g.id===ENTRY_GATE.id))return config;let adapted=sceneConfigs.get(config);if(!adapted){adapted={...config,gates:[ENTRY_GATE,...config.gates],locations:[entryLocation(ENTRY_GATE.approachLocationId),...config.locations]};sceneConfigs.set(config,adapted);}return adapted;}
module.exports={ENTRY_FLAG,ENTRY_GATE,ENTRY_SPAWN,ENTRY_APPROACH,ENTRY_GUARD,entryPassed,entryCombination,entryLocation,guardSchedule,withEntryGate};
