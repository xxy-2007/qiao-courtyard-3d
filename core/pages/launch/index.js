const {resolveCase,TITLES}=require('../../utils/case-catalog');
const profile=require('../../utils/detective-profile');
Page({
 data:{error:'',title:TITLES['architect-murder'],caseId:'architect-murder',cases:[{id:'architect-murder',label:'新案 · 囍院悬梁案'},{id:'missing-cipher',label:'失踪案'},{id:'snow-cipher',label:'雪夜案'},{id:'jiangxin-act1',label:'匠心遗恨'}],choosing:false,selected:'',selectedName:'',entering:false},
 onLoad(options){
  this.caseId=resolveCase(options&&options.case);
  const saved=profile.readProfile(wx);
  this.setData({caseId:this.caseId,title:TITLES[this.caseId],choosing:!saved||!options?.case||options.choose==='1',selected:saved,selectedName:profile.NAMES[saved]||''});
 },
 onReady(){if(!this.data.choosing)this.enter();},
 selectCase(e){const id=e&&e.currentTarget&&e.currentTarget.dataset.id;if(this.data.entering||!TITLES[id])return;this.caseId=id;this.setData({caseId:id,title:TITLES[id]});},
 selectDetective(e){const id=e&&e.currentTarget&&e.currentTarget.dataset.id;if(this.data.entering||!profile.valid(id))return;this.setData({selected:id,selectedName:profile.NAMES[id],error:''});},
 enter(){
  const id=this.data.selected;if(this.data.entering||!profile.valid(id))return;
  if(this.data.choosing)profile.storeProfile(wx,id);
  this.setData({entering:true,error:''});
  wx.redirectTo({url:'/pages/qiaoarchitecture/entry?case='+this.caseId+'&detective='+id,fail:e=>this.setData({entering:false,error:e.errMsg||'暂时未能打开，请重试'})});
 }
});
