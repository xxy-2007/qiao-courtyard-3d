'use strict';
function joystickLayout(height,left,bottom,railBottom=0){
 const r=height<355?50:60,knob=height<355?22:25,hitRadius=r+7;
 const y=height-bottom-hitRadius;
 let x=left+hitRadius;
 // On short displays the top left of the circle sits beside the view tabs.
 if(y-hitRadius<railBottom+3){
  const dy=Math.max(0,y-railBottom-3);
  x=Math.max(x,left+58+Math.sqrt(Math.max(0,hitRadius*hitRadius-dy*dy)));
 }
 return {x,y,r,knob,travel:r-knob,hit:{x:x-hitRadius,y:y-hitRadius,w:2*hitRadius,h:2*hitRadius}};
}
module.exports={joystickLayout};
