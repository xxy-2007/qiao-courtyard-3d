'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const profile=require('../utils/detective-profile');
const launch=fs.readFileSync(path.join(__dirname,'../pages/launch/index.js'),'utf8');
function open(storage,options,failWrite=false){
 const routes=[];let def;
 const wx={getStorageSync:k=>storage.get(k),setStorageSync(k,v){if(failWrite)throw Error('full');storage.set(k,v);},redirectTo({url}){routes.push(url);}};
 vm.runInNewContext(launch,{Page:p=>{def=p;},wx,require:id=>id.endsWith('case-catalog')?require('../utils/case-catalog'):profile});
 const p={...def,data:{...def.data},setData(delta){Object.assign(this.data,delta);}};
 p.onLoad(options);p.onReady();return {p,routes,select:id=>p.selectDetective({currentTarget:{dataset:{id}}})};
}
test('fresh or invalid preference requires an explicit detective; duplicate taps open only once',()=>{
 const store=new Map([[profile.KEY,'bogus']]);const r=open(store,{});assert.ok(r.p.data.choosing);
 r.select('unknown');r.p.enter();assert.deepEqual(r.routes,[]);
 r.select('female');r.p.enter();r.p.enter();assert.deepEqual(r.routes,['/pages/qiaoarchitecture/entry?case=architect-murder&detective=female']);
 assert.equal(store.get(profile.KEY),'female');assert.deepEqual(open(store,{}).routes,[]);assert.deepEqual(open(store,{case:'architect-murder'}).routes,r.routes);
 const pick=open(store,{choose:'1'});pick.p.selectCase({currentTarget:{dataset:{id:'missing-cipher'}}});assert.equal(pick.p.data.caseId,'missing-cipher');
});
test('reselecting in an existing investigation keeps both chapters and all evidence intact',()=>{
 const store=new Map([[profile.KEY,'female'],['qiao-snow-cipher-v1',{clues:['SN_THRESHOLD'],started:true}],['unrelated-case',{complete:true}]]);
 const before=JSON.stringify([...store].slice(1));const r=open(store,{choose:'1',case:'jiangxin-act1'});
 assert.deepEqual(r.routes,[]);assert.equal(r.p.data.selected,'female');r.select('male');r.p.enter();
 assert.deepEqual(r.routes,['/pages/qiaoarchitecture/entry?case=jiangxin-act1&detective=male']);
 assert.equal(JSON.stringify([...store].slice(1)),before);
});
test('when writing preferences is unavailable the chosen detective still opens this session',()=>{
 const s=new Map(),r=open(s,{},true);r.select('female');r.p.enter();
 assert.match(r.routes[0],/detective=female$/);assert.equal(s.size,0);
});
