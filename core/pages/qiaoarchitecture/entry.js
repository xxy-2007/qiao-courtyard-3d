'use strict';
const {resolveCase,TITLES}=require('../../utils/case-catalog');
const definition=require('./qiaoarchitecture');
const {startGame}=require('../../runtime/bootstrap');
Page({
 data:{bootError:''},
 onLoad(options){this._active=true;this._gone=false;this.caseId=resolveCase(options&&options.case);
  const profile=require('../../utils/detective-profile');
  this.detective=profile.valid(options&&options.detective)?options.detective:profile.readProfile(wx);
  if(!this.detective){this._picking=true;wx.redirectTo({url:'/pages/launch/index?choose=1&case='+this.caseId,fail:e=>this.setData({bootError:e.errMsg||'选角页暂时未能打开'})});}
 },
 onReady(){if(this._picking)return;this.createSelectorQuery().select('#gameCanvas').fields({node:true,size:true}).select('#uiCanvas').fields({node:true,size:true}).exec(nodes=>{
  if(this._gone)return;
  try{
   const canvas=nodes[0]&&nodes[0].node;if(!canvas)throw Error('没有找到 WebGL 画布');
   let uiCanvas=nodes[1]&&nodes[1].node;
   if(wx.createOffscreenCanvas)try{uiCanvas=wx.createOffscreenCanvas({type:'2d',width:1,height:1});}catch(e){}
   if(!uiCanvas)throw Error('没有找到操作界面画布');
   this.runtime=startGame(wx,{canvas,uiCanvas,definition,caseId:this.caseId,detective:this.detective,bindTouches:false,bindLifecycle:false});
   if(!this._active)this.runtime.hide();
  }catch(e){console.error('[游戏入口]',e);this.setData({bootError:e.message||String(e)});}
 });},
 touchStart(e){if(this.runtime)this.runtime.touch('touchStart',e);},
 touchMove(e){if(this.runtime)this.runtime.touch('touchMove',e);},
 touchEnd(e){if(this.runtime)this.runtime.touch('touchEnd',e);},
 touchCancel(e){if(this.runtime)this.runtime.touch('touchCancel',e);},
 onShow(){this._active=true;if(this.runtime)this.runtime.show();},
 onHide(){this._active=false;if(this.runtime)this.runtime.hide();},
 onResize(){if(this.runtime)this.runtime.resize();},
 onUnload(){this._gone=true;this._active=false;if(this.runtime){this.runtime.destroy();this.runtime=null;}},
 retry(){wx.redirectTo({url:'/pages/qiaoarchitecture/entry?case='+this.caseId+'&detective='+(this.detective||'')});},
 onShareAppMessage(){return{title:TITLES[this.caseId],path:'/pages/launch/index?case='+this.caseId};}
});
