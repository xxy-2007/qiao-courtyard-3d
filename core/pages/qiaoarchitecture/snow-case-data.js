'use strict';
// Story anchors use the existing model's units; they are not survey measurements.
const point=(x,y,z)=>({x,y,z});
const DATA={
 id:'snow-cipher',version:1,title:'乔家大院雪夜案',storageKey:'qiao-snow-cipher-v1',
 subtitle:'院内查案 · 屋顶追踪 · 全院地图',
 boundary:'本案剧情、人物、账目与密码均为虚构，仅用于游戏推理。',
 opening:'大雪封门，乔家大掌柜意外死在东北院正房里。房门从里面反锁，门外雪地没有新脚印，桌上留着一张写了错字密码的十万两假汇票。\n护院破门后保留了现场。你可以自由切换「白天」和「夜晚」调查，听听大家怎么说、夜晚谁在走动。',
 spawn:require('../../utils/qiao-estate').spawn,
 clueOrder:['SN_THRESHOLD','SN_WORKSHOP','SN_ROOF','SN_ABACUS','SN_BILL'],
 abacus:{digits:5,target:10000,question:'今年每份干股分 1 万两。二掌柜钱贵从 4 份减成 1 份，他能分多少万两？',explanation:'上面一颗算5，下面每颗算1，拨到横梁计入数字。',answerDigits:[1,0,0,0,0]},
 dial:{characters:['生','意','兴','隆','通','财','源','广'],answer:'财',outerLabel:'十万两',instruction:'对照改密码回执，把“财”转到上方红针下。'},
 clues:[
  {id:'SN_THRESHOLD',label:'东北院正房门槛',shortLabel:'门槛丝线',mode:'ground',prop:'threshold',roomId:'zz-home-3-main',position:point(17.92,.16,-2.72),approach:point(17.92,.05,-1.75),radius:1.65,lantern:true,
   hint:'门槛上挂着一段蓝丝线，打灯仔细看看。',
   surface:'高门槛边缘挂着蓝色绸丝，请打开风灯看清划痕是新是旧。',
   evidence:'蓝丝线和乔景泰袖口一样，但划痕压在旧蜡里。记录显示他 19:35 吵架摔倒在门槛边，19:40 到 20:20 都在南厅对账，不具备作案时间。',
   knowledgeTitle:'高门槛的作用',knowledge:'大院正房门槛较高，可以防风挡灰，也提醒进出注意礼节。'},
  {id:'SN_WORKSHOP',label:'西厢工房与入口照壁',shortLabel:'借走的折叠梯',mode:'ground',prop:'workshop',roomId:'zz-home-3-west-2',position:point(11.45,.05,5.70),approach:point(12.41,.05,5.70),radius:1.7,
   hint:'进西厢工房查木梯记录。',
   surface:'架子上少了一架「乙九折叠梯」。查完领用记录，再去照壁旁边看看门房视野。',
   evidence:'记录本写明：钱贵 19:50 借走梯子，20:10 才还回来，梯脚还沾着新雪。站在照壁旁边就能发现高墙挡住了门房视线，钱贵扛梯爬墙不会被发现。',
   knowledgeTitle:'照壁与视线遮挡',knowledge:'入口照壁能挡住从门口直看院内的视线，不同站位会留下观察死角。'},
  {id:'SN_ROOF',label:'屋顶平台与后窗风口',shortLabel:'屋顶香灰脚印',mode:'roof',prop:'footprints',position:point(17.92,4.73,-7),approach:point(17.92,4.70,-7),radius:1.8,lantern:true,
   hint:'切换屋顶视角，打灯查看后屋顶脚印和风口。',
   surface:'屋顶风大雪薄，开风灯铺香灰才能印出脚印和鞋底特征。',
   evidence:'撒下的香灰印出了一串往返靴印，左脚后跟缺了一角，和钱贵被查封的靴子完全一致。后窗风口有新划痕，说明凶手就是从屋顶翻过来的。',
   knowledgeTitle:'屋顶通道',knowledge:'正房坡顶和厢房平顶相连，站在地面院子里看不见上面的人走动。'},
  {id:'SN_ABACUS',label:'正房紫檀算盘',shortLabel:'算盘查账 · 削减分红',mode:'ground',prop:'abacus',roomId:'zz-home-3-main',position:point(16.35,.05,-4.65),approach:point(16.50,.05,-3.60),radius:1.7,puzzle:'abacus',
   hint:'去正房柜台拨算盘，算出钱贵被减后的分红。',
   surface:'红账本押在算盘下。先用五档算盘拨出他的分红数额，再看折叠的批注。',
   evidence:'钱贵实际只能分 1 万两。账本批注写明：因为包头分号做假账，他的分红从 4 份减到 1 份，还要追赔十万两——这正是他急着拿走十万两的动机。',
   knowledgeTitle:'银股与干股',knowledge:'出钱入股叫银股，干活分红叫干股。账目和分红都会清清楚楚记在红账里。'},
  {id:'SN_BILL',label:'假十万两调银票',shortLabel:'密码盘 · 写错的旧密码',mode:'ground',prop:'bill',roomId:'zz-home-3-main',position:point(19.35,.05,-4.65),approach:point(19.30,.05,-3.60),radius:1.7,puzzle:'dial',
   hint:'核对汇票密码，把“财”转到最上方红针位置。',
   surface:'汇票上用的是旧密码“生”，可三天前密码回执已经改成“财”。转动密码盘核对。',
   evidence:'三天前“十万两”的密码已改成“财”，钱贵刚到还不清楚新密码。假票边缘也能和他行李里的练笔碎纸片接在一起，铁证如山。',
   knowledgeTitle:'汇票密码防伪',knowledge:'票号除了盖章还要定期改密码，偷了空白汇票和印章不懂新密码也取不出钱。'}
 ],
 supports:[{id:'SN_SCREEN',clueId:'SN_WORKSHOP',label:'入口照壁 · 检查视线',kind:'support',prop:'screen',mode:'ground',position:point(31.76,1.4,11.2),approach:point(29.7,.05,11.2),radius:1.9,hint:'回到门口照壁旁，看看门房看不见哪边。'}],
 people:[
  {id:'SN_QIAO',name:'乔景泰',label:'少东家乔景泰',role:'少东家',kind:'npc',prop:'npc',mode:'ground',position:point(17.92,.05,20),approach:point(17.92,.05,19),radius:2,color:[.25,.38,.65],
   testimony:'我昨晚一直待在南厅，根本没进过正房。穿蓝绸衣服的又不是只有我一个！',
   required:['SN_THRESHOLD'],contradiction:'蓝丝线和你袖口一样，你确实来过。乔景泰承认 19:35 吵架摔倒在门口，但 19:40 后一直在南厅对账，有人证明他没有时间作案。'},
  {id:'SN_QIAN',name:'钱贵',label:'二掌柜钱贵',role:'分号二掌柜',kind:'npc',prop:'npc',mode:'ground',position:point(23.43,.05,.45),approach:point(23.43,.05,.45),radius:1.9,color:[.37,.27,.18],
   testimony:'门从里面锁着，雪地没脚印，谁能进去害人？我昨晚早早睡了，没借梯子，也不懂什么假汇票。',
   required:['SN_WORKSHOP','SN_ROOF','SN_ABACUS','SN_BILL'],contradiction:'借梯记录、缺角靴印、碎纸片和旧密码全指向你，还有削减分红的批注作为动机。钱贵无法再用“门前没人”圆谎。'},
  {id:'SN_CUI',name:'崔先生',label:'老账房崔先生',role:'老账房',kind:'npc',prop:'npc',mode:'ground',position:point(5.51,.05,20.27),approach:point(5.51,.05,20.27),radius:1.9,color:[.31,.34,.30],
   testimony:'密码根本没改过，票上写“生”没问题吧？账房的规矩不好乱说。',
   required:['SN_BILL'],contradiction:'改密码的回执上有崔先生的签字。他承认因为怕担责任才故意隐瞒，拿出了发信记录，不过两名伙计也证明他昨晚一直在账房里。'}
 ],
 questions:[
  {id:'path',prompt:'门从里面锁着、雪地没脚印，凶手怎么进屋？',answer:'roof',options:[{id:'door',label:'走大门进来再扫掉脚印'},{id:'roof',label:'架梯爬上屋顶，从后窗风口投毒'},{id:'tunnel',label:'走秘密地道'}],hint:'对比门口雪地、屋顶脚印和后窗风口痕迹。'},
  {id:'blind',prompt:'护院没看到人经过，为什么还是能爬梯子？',answer:'screen',options:[{id:'asleep',label:'护院睡着了'},{id:'screen',label:'照壁挡住了门口往工房看的视线'},{id:'fog',label:'大雾遮住了视线'}],hint:'想想门口照壁左右两边的视线差别。'},
  {id:'killer',prompt:'证据、路线和动机指向哪一位？',answer:'SN_QIAN',options:[{id:'SN_QIAO',label:'少东家乔景泰'},{id:'SN_QIAN',label:'二掌柜钱贵'},{id:'SN_CUI',label:'老账房崔先生'}],hint:'结合靴印、借梯记录、练笔残纸和减分红批注来判断。'}
 ],
 timeline:[
  {time:'三天前',event:'总号双人签字改密码：十万两从“生”改成“财”。',requires:['SN_BILL']},
  {time:'19:35',event:'乔景泰吵架后在门槛前摔倒，留下蓝丝线。',requires:['SN_THRESHOLD']},
  {time:'19:40—20:20',event:'乔景泰和两名伙计在南厅核对货物。',requires:['SN_THRESHOLD']},
  {time:'19:50—20:10',event:'钱贵借走又归还乙九梯，梯脚沾着新雪。',requires:['SN_WORKSHOP']},
  {time:'19:55',event:'大掌柜亲手签收热水，证明当时还活着。',requires:['SN_THRESHOLD']},
  {time:'20:00—20:15',event:'雪停后屋顶出现往返靴印和后窗投毒痕迹。',requires:['SN_ROOF']},
  {time:'20:15',event:'护院破门封存现场和桌面半张假汇票。',requires:[]}
 ],
 overviewLabels:[
  {id:'north1',label:'东北院案发地',position:point(17.92,5.6,-2)},
  {id:'north2',label:'北二院',position:point(0,5.5,3)},
  {id:'north3',label:'北三院',position:point(-17.92,5.5,3)},
  {id:'south1',label:'南一院 · 核货厅',position:point(17.92,5.5,20)},
  {id:'south2',label:'南二院 · 账房',position:point(0,5.5,20)},
  {id:'south3',label:'南三院',position:point(-17.92,5.5,20)},
  {id:'axis',label:'八十米主路 · 空间示意',position:point(0,1.3,11.2)},
  {id:'plan',label:'囍字大院格局',position:point(0,7.5,-4)}
 ],
 ending:'钱贵趁护院不注意躲在照壁后，再爬上屋顶绕到正房后窗，所以大门始终锁着。减分红和追赔说明了作案动机，旧密码汇票和缺角靴印揭穿了一切。\n天亮了，真相和账目一样清楚明白，诚信与规矩还得由活着的人继续守下去。'
};
function targets(){return DATA.clues.map(c=>({...c,kind:'clue'})).concat(DATA.supports.map(t=>({...t})),DATA.people.map(p=>({...p})));}
module.exports={DATA,targets};
