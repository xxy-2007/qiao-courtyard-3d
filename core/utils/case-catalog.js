'use strict';
const TITLES={
 'architect-murder':'乔家大院 · 囍院悬梁案',
 'missing-cipher':'乔家大院失踪案',
 'snow-cipher':'乔家大院雪夜案',
 'jiangxin-act1':'乔家大院：匠心遗恨'
};
const resolveCase=id=>Object.prototype.hasOwnProperty.call(TITLES,id)?id:'architect-murder';
module.exports={resolveCase,TITLES};
