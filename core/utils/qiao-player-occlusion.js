'use strict';
// Render the animated actor against the existing world depth, before its opaque
// pass. No wall is made transparent and no extra scene/depth target is needed.
function withOccludedPlayer(gl,draw){
 if(!gl||typeof gl.isEnabled!=='function'||typeof gl.blendFuncSeparate!=='function'||gl.GREATER===undefined)return 0;
 const old={depth:gl.isEnabled(gl.DEPTH_TEST),blend:gl.isEnabled(gl.BLEND),cull:gl.isEnabled(gl.CULL_FACE),write:gl.getParameter(gl.DEPTH_WRITEMASK),func:gl.getParameter(gl.DEPTH_FUNC),cullMode:gl.getParameter(gl.CULL_FACE_MODE),srcRGB:gl.getParameter(gl.BLEND_SRC_RGB),dstRGB:gl.getParameter(gl.BLEND_DST_RGB),srcAlpha:gl.getParameter(gl.BLEND_SRC_ALPHA),dstAlpha:gl.getParameter(gl.BLEND_DST_ALPHA),equationRGB:gl.getParameter(gl.BLEND_EQUATION_RGB),equationAlpha:gl.getParameter(gl.BLEND_EQUATION_ALPHA)};
 try{gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.GREATER);gl.depthMask(false);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.enable(gl.BLEND);gl.blendEquationSeparate(gl.FUNC_ADD,gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);return draw()||0;}
 finally{gl.depthFunc(old.func);gl.depthMask(old.write);gl.cullFace(old.cullMode);gl.blendEquationSeparate(old.equationRGB,old.equationAlpha);gl.blendFuncSeparate(old.srcRGB,old.dstRGB,old.srcAlpha,old.dstAlpha);for(const [key,cap]of[['depth',gl.DEPTH_TEST],['blend',gl.BLEND],['cull',gl.CULL_FACE]]){if(old[key])gl.enable(cap);else gl.disable(cap);}}
}
function currentRoomRoofCut(world,player,room){
 const b=room&&room.bounds;if(!b||!player||player.y>(room.floorY||.05)+1.2||player.x<=b.minX+.10||player.x>=b.maxX-.10||player.z<=b.minZ+.10||player.z>=b.maxZ-.10)return null;
 // The shipped authoring model uses 3.00 game-unit ordinary rooms and 3.95
 // exhibit halls. Expose the occupied room, while retaining its floor and
 // central furnishings. A thin perimeter band removes its walls, not neighbours.
 const height=Number.isFinite(room.wallHeight)?room.wallHeight:(world.treasureSpots||[]).some(t=>t.roomId===room.id)?3.95:3;
 const cut=room.roofCutBounds||b;
 // Rafters in the authored rooms begin at wallHeight-.28. Include those and
 // the ceiling boards, while the tallest ordinary furniture stays below 2.35.
 // Horizontal authoring scale is 1.6: exterior window frames protrude up to
 // .254 game units beyond the wall centre line. Include those outer faces.
 return {min:[cut.minX-.30,.105,cut.minZ-.30],max:[cut.maxX+.30,30,cut.maxZ+.30],roofY:height-.31,wallBand:.60,kind:'current-room-interior',roomId:room.id};
}
module.exports={withOccludedPlayer,currentRoomRoofCut};
