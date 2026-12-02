'use strict';
const pt=(x,z,y=.05)=>({x,y,z});
const stop=(x,z,wait=0,action='',y=.05)=>({...pt(x,z,y),wait,action});
const gate=()=>stop(17.92,11.2), court=()=>stop(17.92,5.70), guest=()=>stop(23.43,.45,2);
const screen=()=>stop(30.6,11.2,5,'screen');
const roof=()=>stop(14.1,-7,1,'climb',4.70);
const room='zz-home-3-main',workshop='zz-home-3-west-2';
const env=(id,label,verb,x,z,radius=1.8,mode='ground')=>({id,label,verb,kind:'environment',mode,radius,position:pt(x,z,mode==='roof'?4.70:.05),approach:pt(x,z,mode==='roof'?4.70:.05)});
const SCRIPT_DATA={
 phases:{DAY:'白天',NIGHT:'夜晚',DAWN:'清晨'},
 actors:[
 {id:'SN_GUARD',label:'巡夜护院',color:[.30,.35,.42],speed:2.45,NIGHT:[stop(24,11.2,.5),stop(-6,11.2,1)]},
 {id:'SN_QIAN',label:'二掌柜钱贵',color:[.42,.23,.17],speed:2.15,
 DAY:[guest(),stop(21,.45),stop(17.92,-1.45,3),stop(21,.45)],
 NIGHT:[guest(),stop(20,.45),court(),gate(),screen(),gate(),court(),stop(13.9,5.70,1),stop(12.41,5.70,1,'vanish'),roof(),stop(19.5,-7,1,'tracks',4.70),stop(14.1,-7,1,'tracks',4.70),stop(12.41,5.70,1,'descend'),court(),stop(20,.45)]},
 {id:'SN_QIAO',label:'少东家乔景泰',color:[.26,.39,.55],speed:.93,DAY:[stop(18.4,-1.4,3),stop(18.6,5.5,2),stop(17.92,8,2)],NIGHT:[stop(11.5,6.25,6),stop(11.5,5.9,4)]},
 {id:'SN_CUI',label:'老账房崔先生',color:[.32,.37,.30],speed:.82,DAY:[stop(15,-1.65,3),stop(18.8,-1.65,4)],NIGHT:[stop(12.38,4.90,4),stop(12.38,4.7,5)]}
 ],
 objects:[
 {...env('MAIN_DOOR','正房木门','开门',17.92,-2.72),room,hinge:pt(17.18,-2.72),angle:0},
 {...env('WEST_DOOR','西厢木门','开门',13.13,5.6975),room:workshop,hinge:pt(13.13,6.4375),angle:Math.PI/2},
 env('WINDOW','西厢窗户','偷听',13.55,4.02,1.45),
 env('CENSER','院门香炉','取香灰',19.15,8.0),
 env('ASH_SITE','后屋顶','撒香灰',17.92,-7,2,'roof'),
 env('SCREEN_HIDE','照壁暗处','躲避观察',30.65,13.15,2.2),
 env('LAMP_GATE','门口灯笼','关灯',30.45,14.6,2),
 env('LAMP_COURT','西厢灯笼','关灯',14.2,7.15,2)
 ],
 extraEvidence:{
 SN_WITNESS:{label:'照壁旁偷看发现',evidence:'钱贵躲在照壁背面等巡灯转开，然后拐去西厢。照壁遮住了门房的视线。',knowledgeTitle:'照壁遮挡',knowledge:'从大门外往里看，照壁截断了直视院内的视线。'},
 SN_EAVES:{label:'西厢窗下偷听',evidence:'乔景泰承认亏空了五万两，但否认伪造十万两汇票。崔先生小声提到刚换了新密码。',knowledgeTitle:'窗户隔音',knowledge:'晚上透出的灯光能让人分辨屋里还有谁在说话。'}
 },
 rounds:[
 {line:'正房从里面反锁，门口又没脚印，主路还有人巡逻，我怎么进去？',accept:['SN_ROOF','SN_WITNESS'],reply:'护院看得见主路却看不穿照壁背后，连通各院的屋顶平台能直通正房后窗。'},
 {line:'我刚回来只是为了领分红，跟大掌柜无冤无仇，有什么动机？',accept:['SN_ABACUS'],reply:'账本批注写着你被削减分红和撤职，还面临追赔，这就是你的作案动机。'},
 {line:'汇票上是真印章，别人偷盖也有可能，凭什么指认我？',accept:['SN_BILL'],reply:'印章是真的，密码却用错了旧字。三天前改密码的回执和你行李里的练笔碎纸全都对上了。'}
 ],
 dialogue:{
 SN_QIAO:[['问昨晚穿着','袖口是在高门槛边钩破的，门房看见我摔在地上。'],['问江南账目','江南那边周转紧张，几万两的事你问我父亲去。']],
 SN_CUI:[['问分红','股东出钱，伙计出力算干股。今年每份分红看账本就行。'],['问密码','盖了真印章也要对暗码，哪天改的密码都有双人签字。']],
 SN_QIAN:[['问门房','门闩在屋里插着，门口雪地连猫爪印都没有，我还能飞进去不成？'],['问包头分号','我有车马回执作证，刚一进门就听说要查账。']]
 },
 progressDialogue:{
 SN_QIAO:[
  {requires:['SN_THRESHOLD'],topic:'19:35门口吵架',reply:'乔景泰说：“好吧我不瞒你，我昨晚在门槛边跟大掌柜吵过架，说完就去南厅核对货物了，有人能证明。”'}
 ],
 SN_CUI:[
  {requires:['SN_ABACUS'],topic:'削减分红批注',reply:'崔先生翻开账本：“钱贵分红从四份减成一份，还要被撤职和追赔十万两——他最怕这件事被查出来。”'},
  {requires:['SN_BILL'],topic:'出示改密码回执',reply:'崔先生不好意思地说：“是我瞒着没说……钱贵刚回来，还不知道十万位已经从‘生’改成了‘财’。”'}
 ],
 SN_QIAN:[
  {requires:['SN_WORKSHOP'],topic:'乙九梯去向',reply:'钱贵斜眼说：“西厢人那么多谁都能借梯子，你看见我爬墙了吗？”'},
  {requires:['SN_ROOF'],topic:'屋顶缺角靴印',reply:'钱贵神色紧张：“屋顶风大雪化得快，别拿模糊脚印乱咬人！”'}
 ]
 },
 inspiration:['同一扇窗，人声吵杂和夜深人静时听到的内容完全不同。','地面被墙挡住走不通的地方，屋顶上可能是连着的。','香炉里的细灰能留住脚印。','风灯能照亮证据，也可能暴露自己。'],
 whispers:['乔景泰小声说：“江南亏的五万两我认，但十万两假汇票不是我开的。”','崔先生：“小点声，新密码在我这里，拿真印章不懂新密码也兑不了。”']
};
module.exports={SCRIPT_DATA};
