'use strict';

const PANEL_TITLES = {
  wallSight: '百寿图照壁 · 视线转折模拟',
  stepDrain: '北一院 · 连升三级排水实验',
  trussForce: '北二院 · 抬梁木构勘验',
  slopeGutter: '北三院 · 单坡收水明沟筛查',
  pillarTap: '南二院 · 柱础敲击与斗院隔音',
  doubleXiMap: '乔家祠堂 · 双囍中轴视野推演',
  mortisePuzzle: '德兴堂 · 犀牛望月镜榫卯拆解',
  chimneyDraft: '保元堂 · 九龙灯烟道拔风显影',
  sphereMirror: '宁守堂 · 万人球凸曲面视域校准',
  archBridge: '乔家花园 · 五石拱券桥与暗渠'
};

const SUBMIT_LABELS = {
  wallSight: '记录影壁盲区',
  stepDrain: '确认外排干燥',
  trussForce: '收录梁架痕迹',
  slopeGutter: '收起明沟物证',
  pillarTap: '拆穿柱础谎言',
  doubleXiMap: '锁定穿行盲窗',
  mortisePuzzle: '取出《险工暗账》',
  chimneyDraft: '收起屋脊改装图',
  sphereMirror: '记录证人视域',
  archBridge: '收起木楔与铜匙'
};

const PUZZLE_IDS = Object.keys(PANEL_TITLES);
const isArchPuzzle = id => PUZZLE_IDS.includes(id);

function renderArchPuzzle(p, f, d, ui) {
  const { ctx, C, cut, grad, circle, line, h } = ui;
  const st = (d.snPuzzles && d.snPuzzles[p]) || {};
  const tight = f.availableHeight < 210;
  const boxH = Math.min(122, Math.max(72, f.availableHeight - 80));
  const caption = label => f.custom((x,y,w) => line(label,x,y+7,w,12,C.text),16);
  const slider = (x,y,w,height,action,min,max,vertical=false) => {
    h.hit({x,y,w,h:height},'@archSlider',{tool:p,action,min,max,vertical},{kind:'archSlider',label:'现场标尺'});
  };
  const row = items => f.custom((x,y,w) => {
    const gap=5, bw=(w-(items.length-1)*gap)/items.length;
    items.forEach(([label,action,val,selected], i) => h.button(label,x+i*(bw+gap),y,bw,44,'snArchAct',{tool:p,action,val},{selected,size:12}));
  },46);

  if (p === 'wallSight') {
    const ang = Number(st.angle) || 0, rad = ang * Math.PI / 180;
    caption('先点正对位置，再沿图横拖，比较壁面遮蔽范围');
    f.custom((x, y, w) => {
      const cx = x + w / 2, cy = y + boxH * .50;
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#221a12'], [1, '#140f0b']], C.card), C.gold, 6);
      cut(cx - 8, cy - 30, 16, 12, '#5b3922', C.bright, 2); line('东门', cx, cy - 37, 60, 10.5, C.muted, 'center');
      const wallHalf = 19, wallY = cy + 1, eyeY = cy - 22;
      ctx.fillStyle = 'rgba(95,114,138,.18)'; ctx.beginPath();
      ctx.moveTo(cx - wallHalf, wallY + 7); ctx.lineTo(cx + wallHalf, wallY + 7);
      ctx.lineTo(cx + 68, y + boxH - 4); ctx.lineTo(cx - 68, y + boxH - 4); ctx.closePath(); ctx.fill();
      cut(cx - wallHalf, wallY, wallHalf * 2, 7, '#6e6556', C.bright, 2); line('百寿照壁', cx, wallY - 7, 90, 10.5, C.bright, 'center');
      slider(x,y,w,boxH,'move',-75,75);
      const px = cx + Math.sin(rad) * 66, py = cy + Math.cos(rad) * (tight ? 26 : 38);
      const t = (wallY - eyeY) / Math.max(1, py - eyeY), hitX = cx + (px - cx) * t;
      const blocked = Math.abs(hitX - cx) <= wallHalf && py > wallY;
      ctx.strokeStyle = blocked ? C.gold : '#8ee08e';
      ctx.beginPath(); ctx.moveTo(cx, eyeY); ctx.lineTo(blocked ? hitX : px, blocked ? wallY : py); ctx.stroke();
      if (blocked) {
        ctx.strokeStyle = 'rgba(184,85,62,.72)'; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(hitX, wallY + 7); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
      }
      circle(px, py, Math.abs(ang) >= 35 ? 12 : 10, Math.abs(ang) >= 35 ? 'rgba(245,217,155,.22)' : 'rgba(104,132,160,.3)', C.bright);
      circle(px, py, 4.5, C.bright);
      line(Math.abs(ang) >= 35 ? '侧向样本已记录' : '视线被壁面截断，向两侧绕看', cx, y + boxH - 11, w - 16, 11.5, Math.abs(ang) >= 35 ? C.gold : C.muted, 'center');
    }, boxH + 4);
    f.custom((x, y, w) => {
      const opts = [['正对 (0°)', 0], ['北拐角 (-48°)', -48], ['南背阴 (+48°)', 48]], gap = 8, bw = Math.floor((w - gap * 2) / 3);
      opts.forEach(([lbl, val], i) => h.button(lbl, x + i * (bw + gap), y, bw, 44, 'snArchAct', { tool: p, action: 'move', val: String(val) }, { selected: Math.abs(ang - val) < 12, size: 12 }));
    }, 46);
    return;
  }

  if (p === 'stepDrain') {
    caption('检验「连升三级」高门槛台阶剖面，选出坡向，再放雨验证');
    f.custom((x, y, w) => {
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#18242e'], [1, '#12181f']], C.card), C.gold, 6);
      const base = y + boxH - 12;
      cut(x + 26, base - 56, 46, 56, '#3d2817', C.bright, 2); line('正房内', x + 49, base - 28, 46, 11.5, C.text, 'center');
      cut(x + 72, base - 46, 15, 46, '#8d5b34', C.bright, 2); line('高门槛', x + 80, base - 56, 56, 10.5, C.gold, 'center');
      for (let i = 0; i < 3; i++) cut(x + 87 + i * 36, base - 38 + i * 11, 36, 38 - i * 11, '#5c6166', C.gold, 2);
      if (st.slopeSet) {
        ctx.strokeStyle = '#6ec8f0'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(x + 92, base - 42); ctx.lineTo(x + 206, base - 8); ctx.stroke(); ctx.lineWidth = 1;
        line('向外倾坡排水 →', x + 216, base - 36, 120, 11.5, '#8ae0ff');
      }
      if (st.rainTested) {
        for (let r = 0; r < 5; r++) { ctx.strokeStyle = 'rgba(130,210,255,.55)'; ctx.beginPath(); ctx.moveTo(x + 92 + r * 26, y + 10); ctx.lineTo(x + 84 + r * 26, y + 36); ctx.stroke(); }
        line('✓ 门槛槽内干爽无泥印！', x + w - 108, base - 10, 175, 11.5, C.gold, 'center');
      }
    }, boxH + 4);
    row([['向门内','slope',-1],['水平','slope',0],['向院心','slope',1,st.slopeSet],['放雨验证','rain',1,st.rainTested]]);
    return;
  }

  if (p === 'trussForce') {
    const parts = Array.isArray(st.parts) ? st.parts : [false, false, false, false];
    const names = ['落地柱', '四架梁', '矮瓜柱', '脊檩条'];
    caption('从下往上点构件，再在剖面点选红痕高度');
    f.custom((x, y, w) => {
      const th = tight ? 72 : boxH;
      cut(x, y, w, th, grad(x, y, x, y + th, [[0, '#261b12'], [1, '#140e0a']], C.card), C.gold, 6);
      const cx = x + w / 2, sy = y + th * .18;
      const col = idx => parts[idx] ? '#e6b86a' : 'rgba(207,169,104,.28)';
      const colH = Math.max(18, (y + th - 8) - (sy + 24));
      cut(cx - 102, y + th - 8, 204, 2, 'rgba(207,169,104,.32)', null, 1);
      cut(cx - 84, sy + 24, 11, colH, col(0), null, 2); cut(cx + 73, sy + 24, 11, colH, col(0), null, 2);
      cut(cx - 92, sy + 19, 184, 8, col(1), null, 2);
      cut(cx - 42, sy + 7, 9, 12, col(2), null, 2); cut(cx + 33, sy + 7, 9, 12, col(2), null, 2);
      cut(cx - 52, sy + 2, 104, 6, col(3), null, 2);
      circle(cx, sy, 5, parts[3] ? C.bright : C.gold);
      const markY=y+th*.18;
      for(let i=1;i<=5;i++)cut(cx+104,y+th*i/6,10,1,C.muted);
      cut(cx+94,markY,15,3,C.red);
      line(st.ropeUp?'已记录':'红痕',cx+125,markY,66,11,C.bright);
      slider(x,y,w,th,'measure',0,1,true);
    }, (tight ? 72 : boxH) + 4);
    row(names.map((n,i)=>[n,'part',i,parts[i]]));
    return;
  }

  if (p === 'slopeGutter') {
    const swept = Array.isArray(st.swept) ? st.swept : [false, false];
    caption('「肥水不流外人田」向内单坡屋顶：放雨集水并清理西院明沟两段滤网');
    f.custom((x, y, w) => {
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#17232c'], [1, '#10161c']], C.card), C.gold, 6);
      const base = y + boxH - 10;
      cut(x + 22, base - 64, 20, 64, '#5c554c', C.bright, 2);
      ctx.beginPath(); ctx.moveTo(x + 42, base - 62); ctx.lineTo(x + 170, base - 26); ctx.lineTo(x + 170, base - 18); ctx.lineTo(x + 42, base - 52); ctx.closePath();
      ctx.fillStyle = '#474f54'; ctx.fill(); ctx.strokeStyle = C.gold; ctx.stroke();
      cut(x + 158, base - 18, 120, 14, '#133142', C.bright, 3); line('院内明沟', x + 218, base - 11, 90, 10.5, C.text, 'center');
      if (st.rainOn) {
        ctx.strokeStyle = '#62ccf5'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(x + 52, base - 64); ctx.lineTo(x + 170, base - 30); ctx.lineTo(x + 170, base - 10); ctx.stroke(); ctx.lineWidth = 1;
      }
      line((swept[0] ? '✓ 麻绳截段' : '◇ 北滤网淤叶') + ' · ' + (swept[1] ? '✓ 瓦灰鞋带' : '◇ 南滤网砂石'), x + w / 2, y + 14, w - 20, 11.5, st.solved ? C.gold : C.muted, 'center');
    }, boxH + 4);
    f.custom((x, y, w) => {
      const gap = 6, bw = Math.floor((w - gap * 2) / 3);
      h.button(st.rainOn ? '✓ 暴雨冲檐已开' : '开启单坡骤雨', x, y, bw, 44, 'snArchAct', { tool: p, action: 'rain', val: '1' }, { selected: !!st.rainOn, size: 12 });
      h.button(swept[0] ? '✓ 麻绳截段' : '清扫北段滤网', x + bw + gap, y, bw, 44, 'snArchAct', { tool: p, action: 'sweep', val: '0' }, { selected: swept[0], size: 12 });
      h.button(swept[1] ? '✓ 瓦灰鞋带' : '清扫南段滤网', x + (bw + gap) * 2, y, w - (bw + gap) * 2, 44, 'snArchAct', { tool: p, action: 'sweep', val: '1' }, { selected: swept[1], size: 12 });
    }, 46);
    return;
  }

  if (p === 'pillarTap') {
    const tapped = Array.isArray(st.tapped) ? st.tapped : [false, false, false];
    caption('木槌叩击南二四合斗院立柱与石墩辨声，并检验斗院隔音伪证');
    f.custom((x, y, w) => {
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#241b13'], [1, '#140f0b']], C.card), C.gold, 6);
      const specs = [['承重木柱', '浑厚实心 · 上托梁', tapped[0], '#6e4526'], ['真青石柱础', '沉实隔潮 · 稳垫木柱', tapped[1], '#5f6368'], ['旁置假石墩', '咚咚空响！内藏泥鞋', tapped[2], '#8c3b2b']];
      const cw = Math.floor((w - 36) / 3), ch = boxH - 16;
      specs.forEach(([name, desc, done, c], i) => {
        const bx = x + 12 + i * (cw + 6);
        cut(bx, y + 8, cw, ch, done ? 'rgba(207,169,104,.16)' : 'rgba(255,255,255,.03)', done ? C.bright : C.gold, 4);
        cut(bx + cw / 2 - 12, y + 14, 24, ch - 46, c, C.bright, 2);
        line(name, bx + cw / 2, y + ch - 20, cw - 8, 12, C.text, 'center');
        line(done ? desc : '待木槌轻叩', bx + cw / 2, y + ch - 4, cw - 8, 10.5, done ? C.gold : C.muted, 'center');
      });
    }, boxH + 4);
    f.custom((x, y, w) => {
      const gap = 6, bw = Math.floor((w - gap * 3) / 4);
      ['叩木柱', '叩石础', '叩假石墩'].forEach((lbl, i) => h.button((tapped[i] ? '✓' : '') + lbl, x + i * (bw + gap), y, bw, 44, 'snArchAct', { tool: p, action: 'tap', val: String(i) }, { selected: tapped[i], size: 12 }));
      h.button(st.echoTested ? '✓ 隔音破谎' : '测斗院回音', x + 3 * (bw + gap), y, w - 3 * (bw + gap), 44, 'snArchAct', { tool: p, action: 'echo', val: '1' }, { selected: !!st.echoTested, size: 12 });
    }, 46);
    return;
  }

  if (p === 'doubleXiMap') {
    const wings = Array.isArray(st.wings) ? st.wings : [false, false], pa = Number(st.patrolAngle) || 0;
    caption('选院排，再点图中长街两侧放置；两排就位后横拖转巡灯');
    f.custom((x, y, w) => {
      const cx = x + w / 2, rowH = tight ? 15 : 25;
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#211912'], [1, '#120e0a']], C.card), C.gold, 6);
      for (let i = 0; i < 3; i++) cut(cx - 92 + i * 64, y + 8, 52, rowH, wings[0] ? '#6e4e2a' : 'rgba(255,255,255,.04)', wings[0] ? C.bright : C.gold, 3);
      line('北一 · 北二 · 北三', cx, y + 8 + rowH / 2, 180, 11.5, wings[0] ? C.bright : C.muted, 'center');
      const midY = y + rowH + 14;
      cut(cx - 102, midY, 204, 15, '#3f4348', C.gold, 2); line('八十米青石中轴长街', cx, midY + 7.5, 180, 10.5, C.text, 'center');
      const botY = midY + 20;
      for (let i = 0; i < 3; i++) cut(cx - 92 + i * 64, botY, 52, rowH, wings[1] ? '#6e4e2a' : 'rgba(255,255,255,.04)', wings[1] ? C.bright : C.gold, 3);
      line('南一 · 南二 · 南三', cx, botY + rowH / 2, 180, 11.5, wings[1] ? C.bright : C.muted, 'center');
      if (wings.every(Boolean)) slider(x,y,w,boxH,'patrol',0,180);
      else for(let i=0;i<2;i++) h.hit({x,y:y+i*boxH/2,w,h:boxH/2},'snArchAct',{tool:p,action:'place',val:i},{label:i?'南侧':'北侧'});
      const rad = pa * Math.PI / 180;
      ctx.strokeStyle = 'rgba(255,196,100,.65)'; ctx.beginPath(); ctx.moveTo(cx + 40, midY + 7.5);
      ctx.lineTo(cx + 40 + Math.cos(rad) * 52, midY + 7.5 - Math.sin(rad) * 32); ctx.stroke();
      line('灯向 ' + pa + '°' + (pa >= 45 && pa <= 155 ? ' · 东转盲窗！' : ''), cx, y + boxH - 9, w, 10.5, pa >= 45 && pa <= 155 ? C.gold : C.muted, 'center');
    }, boxH + 4);
    row([['北院排','select',0,st.selected===0],['南院排','select',1,st.selected===1],['转灯 +30°','patrol',(pa+30)%180]]);
    return;
  }

  if (p === 'mortisePuzzle') {
    const step = Number(st.step) || 0, names = ['暗闩锁定', '穿带木栓', '燕尾斜榫'];
    caption('对照周匠头手中燕尾木楔，按木工无钉拆榫先后顺序逐件脱出');
    f.custom((x, y, w) => {
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#2a1d13'], [1, '#17100b']], C.card), C.gold, 6);
      const stepH = Math.floor((boxH - 16) / 3);
      names.forEach((n, i) => {
        const done = step > i, ry = y + 8 + i * stepH;
        cut(x + 16, ry + 2, 104, stepH - 6, '#3b2818', C.gold, 3); line(n, x + 68, ry + stepH / 2, 96, 11.5, C.text, 'center');
        cut(x + 128 + (done ? 48 : 0), ry + 4, 114, stepH - 10, done ? '#b88642' : '#5e4228', C.bright, 3);
        line(done ? '已脱榫 →' : '咬合吃力中', x + 185 + (done ? 48 : 0), ry + stepH / 2, 104, 10.5, C.bright, 'center');
      });
    }, boxH + 4);
    f.custom((x, y, w) => {
      const gap = 8, bw = Math.floor((w - gap * 2) / 3);
      names.forEach((n, i) => h.button((step > i ? '✓ ' : '') + '抽' + n, x + i * (bw + gap), y, bw, 44, 'snArchAct', { tool: p, action: 'pull', val: String(i) }, { selected: step > i, size: 12 }));
    }, 46);
    return;
  }

  if (p === 'chimneyDraft') {
    const heat = Number(st.heat) || 0;
    caption('控制书房隔扇利用「热空气拔风效应」，把火温抽升至九龙灯镂空烟道');
    f.custom((x, y, w) => {
      const cx = x + w / 2;
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#261c14'], [1, '#140f0b']], C.card), C.gold, 6);
      circle(cx, y + boxH * .28, 20, heat >= .95 ? 'rgba(255,190,82,.28)' : 'rgba(255,150,50,.10)', C.bright);
      line('九龙灯罩', cx, y + boxH * .28, 76, 11.5, C.bright, 'center');
      cut(x + 16, y + boxH * .38, 70, 36, st.southOpen ? 'rgba(110,180,140,.22)' : 'rgba(80,60,40,.4)', C.gold, 3);
      line(st.southOpen ? '南窗引风→' : '南窗紧闭', x + 51, y + boxH * .38 + 18, 66, 10.5, C.text, 'center');
      cut(x + w - 86, y + boxH * .38, 70, 36, st.northClosed ? 'rgba(207,169,104,.20)' : 'rgba(184,59,42,.22)', C.gold, 3);
      line(st.northClosed ? '北缝已封' : '北窗漏风', x + w - 51, y + boxH * .38 + 18, 66, 10.5, C.text, 'center');
      line(heat >= .95 ? '✓ 显影：《北二屋脊气窗改装草图》！' : '烟道拔风升温：' + Math.round(heat * 100) + '%', cx, y + boxH - 11, w - 20, 11.5, heat >= .95 ? C.gold : C.muted, 'center');
    }, boxH + 4);
    f.custom((x, y, w) => {
      const gap = 6, bw = Math.floor((w - gap * 2) / 3);
      h.button(st.southOpen ? '✓ 南格扇已开' : '开南窗引风', x, y, bw, 44, 'snArchAct', { tool: p, action: 'south', val: '1' }, { selected: !!st.southOpen, size: 12 });
      h.button(st.northClosed ? '✓ 北窗已封' : '关北窗防散气', x + bw + gap, y, bw, 44, 'snArchAct', { tool: p, action: 'north', val: '1' }, { selected: !!st.northClosed, size: 12 });
      h.button('升热烟 (' + Math.round(heat * 100) + '%)', x + (bw + gap) * 2, y, w - (bw + gap) * 2, 44, 'snArchAct', { tool: p, action: 'fan', val: '1' }, { selected: heat >= .95, size: 12 });
    }, 46);
    return;
  }

  if (p === 'sphereMirror') {
    const marks = Array.isArray(st.marks) ? st.marks : [false, false, false], ang = Math.round(Number(st.angle) || 0);
    const aligned = Math.abs((((ang - 120) + 540) % 360) - 180) <= 14;
    caption('横拖镜球，依标尺校准东窗、南门、西架，最后复核便门');
    f.custom((x, y, w) => {
      const cx = x + w / 2, r = tight ? 32 : 44, cy = y + r + 8;
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#1e2228'], [1, '#111418']], C.card), C.gold, 6);
      circle(cx, cy, r + 3, '#473623', C.bright);
      circle(cx, cy, r, grad(cx - 14, cy - 14, cx + r, cy + r, [[0, '#dce6ec'], [.6, '#84919b'], [1, '#2f373e']], '#8f9ba6'), C.gold);
      slider(x,y,w,boxH,'rotate',-180,180);
      line('东 −90°',x+w*.25,y+15,80,11,C.bright,'center');
      line('西 +90°',x+w*.75,y+15,80,11,C.bright,'center');
      const shift = (((ang - 120 + 540) % 360) - 180) * .9, fx = cx - shift;
      if (Math.abs(shift) < r - 6) { circle(fx, cy - 4, 6, 'rgba(18,22,28,.85)'); cut(fx - 7, cy + 2, 14, 16, 'rgba(18,22,28,.85)'); }
      line('球面角 ' + ang + '° · ' + (marks.every(Boolean) ? (aligned ? '✓ 对准北便门盲区！' : '旋对北门角 (+120°)') : '南门 0° · 横拖转动'), cx, y + boxH - 9, w, 11, aligned && marks.every(Boolean) ? C.gold : C.muted, 'center');
    }, boxH + 4);
    f.custom((x, y, w) => {
      const gap = 6, bw = Math.floor((w - gap * 4) / 5);
      ['东窗', '南门', '西架'].forEach((n, i) => h.button((marks[i] ? '✓' : '') + n, x + i * (bw + gap), y, bw, 44, 'snArchAct', { tool: p, action: 'mark', val: String(i) }, { selected: marks[i], size: 11.5 }));
      h.button('+30°', x + 3 * (bw + gap), y, bw, 44, 'snArchAct', { tool: p, action: 'rotate', val: (ang+30)%360 }, { selected: aligned, size: 11.5 });
      h.button(st.caught ? '✓ 已复核' : '确认视域', x + 4 * (bw + gap), y, w - 4 * (bw + gap), 44, 'snArchAct', { tool: p, action: 'catch', val: '1' }, { selected: !!st.caught, size: 11.5 });
    }, 46);
    return;
  }

  if (p === 'archBridge') {
    const placed=st.placed||Array(5).fill(false),stones=placed.filter(Boolean).length;
    caption('卡紧五块梯形拱石与中央「拱心石」体会传力稳固，再撬开假山暗渠水闸');
    f.custom((x, y, w) => {
      const cx = x + w / 2;
      cut(x, y, w, boxH, grad(x, y, x, y + boxH, [[0, '#162933'], [1, '#0e1a21']], C.card), C.gold, 6);
      const spring=y+boxH-27, rise=boxH-36;
      for (let i=0;i<5;i++) {
        const left=Math.PI*(1-i/5),right=Math.PI*(1-(i+1)/5),mid=(left+right)/2;
        const point=(a,k)=>[cx+Math.cos(a)*101*k,spring-Math.sin(a)*rise*k];
        const corners=[point(left,1),point(right,1),point(right,.58),point(left,.58)];
        ctx.beginPath();corners.forEach(([px,py],j)=>j?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();
        ctx.fillStyle=placed[i]?(i===2?'#b68d4c':'#63645f'):'rgba(255,255,255,.045)';ctx.fill();
        ctx.strokeStyle=placed[i]?C.bright:C.gold;ctx.lineWidth=1;ctx.stroke();
        const [lx,ly]=point(mid,.81);
        line(['左脚','左肩','拱心','右肩','右脚'][i],lx,ly,38,10,placed[i]?C.text:C.muted,'center');
      }
      cut(x + 24, y + boxH - 28, w - 48, 22, st.sluiceOpen ? 'rgba(207,169,104,.22)' : 'rgba(18,30,38,.7)', C.gold, 4);
      line(st.sluiceOpen ? '✓ 暗渠开启：截获染血燕尾楔 + 赵修文铜匙！' : (stones >= 5 ? '五石已紧锁成拱！开启假山暗渠闸门' : '先卡齐五石成拱，越压越稳'), cx, y + boxH - 17, w - 64, 11.5, st.sluiceOpen ? C.gold : C.text, 'center');
    }, boxH + 4);
    row([...[ '左脚','左肩','拱心','右肩','右脚' ].map((n,i)=>[n,'stone',i,placed[i]]),['开闸','sluice',1,st.sluiceOpen]]);
  }
}

module.exports = { PANEL_TITLES, SUBMIT_LABELS, PUZZLE_IDS, isArchPuzzle, renderArchPuzzle };
