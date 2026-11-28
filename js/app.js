(function(){
'use strict';
document.documentElement.classList.add('js');
const S = window.CinemaSim;
const $ = id => document.getElementById(id);
const stage = $('stage'), ctx = stage.getContext('2d');
const chart = $('chart'), cctx = chart.getContext('2d');
const fmt = (x,d) => x.toFixed(d).replace('.',',');
const SALAS = [
  {n:'01',cap:174,occ:128,fmt:'3D dublado',short:'3D dub.'}, // taste-skill-ignore: nome real da sala
  {n:'02',cap:164,occ:121,fmt:'2D dublado',short:'2D dub.'}, // taste-skill-ignore: nome real da sala
  {n:'03',cap:159,occ:60, fmt:'2D legendado',short:'2D leg.'}]; // taste-skill-ignore: nome real da sala
const OCC_HINT = {obs:'309 ingressos, dado real dos prints de 27/11', c85:'422 ingressos, cenário assumido', c100:'497 ingressos, sessão esgotada'};
const C = {wait:'#ffffff', serve:'#a7ff9c', move:'#a3a3a3', moveTxt:'#d4d4d4', late:'#ff6831', staff:'#f5c542', seat:'#a7ff9c', seatWait:'#6e6e6e', seatEmpty:'#353535', block:'#262626', mut:'#a6a6a6'};
const FONT = getComputedStyle(document.body).fontFamily;

const state = { c:2, occ:'obs', seed:7, t:-1200, playing:false, speed:60 };
let sim, G = [], series = [], salaTot = [0,0,0], L, snap = true;

function rebuild(){
  const base = S.gerarGrupos(S.CENARIOS[state.occ], S.rng(state.seed));
  sim = S.simular(base, state.c);
  G = sim.grupos.slice().sort((a,b)=>a.tArr-b.tArr||a.id-b.id);
  salaTot = cotasSalas(state.occ, sim.presentes);
  atribuirSalas(G, salaTot);
  series = [];
  for(let t=-5400;t<=600;t+=30){ let n=0; for(const g of G){ if(g.compra && g.tArr<=t && t<g.bIni) n++; } series.push(n); }
}
/* ---------- salas: presentes por sala = round(ingressos da sala × comparecimento) ---------- */
// arredonda mantendo a soma (maiores restos)
function repartir(pesos, total){
  const s = pesos.reduce((a,b)=>a+b,0), x = pesos.map(p=>p*total/s), r = x.map(Math.floor);
  let falta = total - r.reduce((a,b)=>a+b,0);
  x.map((v,i)=>[v-r[i],i]).sort((a,b)=>b[0]-a[0]).forEach(([,i])=>{ if(falta>0){ r[i]++; falta--; } });
  return r;
}
function cotasSalas(occ, presentes){
  const ingressos = occ === 'obs' ? SALAS.map(s=>s.occ) : repartir(SALAS.map(s=>s.cap), S.CENARIOS[occ]);
  const cota = ingressos.map(n=>Math.round(n*S.COMPARECIMENTO));
  let dif = presentes - cota.reduce((a,b)=>a+b,0);            // se o arredondamento não fechar, acerta na maior sala
  for(let i=0; dif!==0; i=(i+1)%3){ const s = Math.sign(dif); cota[i] += s; dif -= s; }
  return cota;
}
// distribui os grupos inteiros para que a soma de cada sala bata com a cota:
// maiores primeiro (os de 1 pessoa fecham as cotas no fim), sempre na sala mais vazia em proporção à cota.
// A ordem de chegada não entra no critério, então as salas ficam misturadas ao longo da noite.
function atribuirSalas(gs, cota){
  const rest = cota.slice(), mix = g => (g.id*0.6180339887)%1;
  gs.slice().sort((a,b)=>b.tam-a.tam || mix(a)-mix(b)).forEach(g=>{
    let k = -1;
    for(let i=0;i<3;i++) if(rest[i] >= g.tam && (k<0 || rest[i]/cota[i] > rest[k]/cota[k])) k = i;
    if(k<0) k = rest.indexOf(Math.max(...rest));                // não acontece nos testes; garante que todo grupo tem sala
    g.sala = k; rest[k] -= g.tam;
  });
}
function stageOf(g,t){
  if(t < g.tArr) return 'out';
  if(g.compra){ if(t < g.bIni) return 'bq'; if(t < g.bFim) return 'bs'; }
  if(t < g.pIni) return 'pq';
  if(t < g.pFim) return 'ps';
  if(t < g.senta) return 'walk';
  return 'seat';
}
function metrics(t){
  let q=0, wSum=0, wN=0, outside=0;
  for(const g of G){
    const st = stageOf(g,t);
    if(st==='bq') q++;
    if(st!=='seat' && st!=='out') outside+=g.tam;
    if(g.compra && g.bIni<=t){ wSum+=g.fila; wN++; }
  }
  return { q, avg: wN? wSum/wN : 0, outside };
}

/* ---------- layout do palco: largo (saguão + salas ao lado) ou estreito (salas embaixo) ---------- */
function layout(){
  const cw = stage.clientWidth || stage.parentNode.clientWidth;
  const narrow = cw < 620;
  L = narrow
    ? { W:480, H:520, s:0.8, lx:0, ly:0, clipW:480, clipH:386, seat:8, salas:[{x:6,y:398},{x:166,y:398},{x:326,y:398}], lab:12, short:true }
    : { W:960, H:480, s:1, lx:340, ly:0, clipW:960, clipH:480, seat:12, salas:[{x:64,y:334},{x:64,y:176},{x:64,y:18}], lab:13, short:false, rooms:true };
  const d = window.devicePixelRatio || 1;
  stage.style.height = (cw * L.H / L.W) + 'px';
  stage.width = Math.round(cw * d); stage.height = Math.round(cw * L.H / L.W * d);
}

// planta do saguão (Havan Joaçaba), sistema local de 600 × 480
// esquerda: entrada das salas (portaria) · topo: caixa da bomboniere · meio: fila da pipoca · direita: bilheteria
const WX0 = 60, WX1 = 596, WY0 = 10, WY1 = 470;          // paredes do saguão
const CY = 46, CH = 30;                                   // balcão do caixa
const QL = 228, QR = 384, QT = 112, QB = 448, NL = 7, NS = 6; // fila da pipoca: 7 corredores em zigue-zague, 6 lugares cada
const LH = (QB-QT)/NL, SP = (QR-QL-20)/(NS-1);
function qPos(i){ const lane = Math.floor(i/NS), k = i%NS; const x = lane%2===0 ? QL+10+k*SP : QR-10-k*SP; return [x, QT + LH*lane + LH/2]; }
const stationX = (k,c) => c === 1 ? 296 : 196 + k * (200 / (c - 1));
const PORT_Y = [236, 236];
const ENT0 = 96, ENT1 = 206;                              // abertura para o corredor da Havan


// ---------- trilhos (caminhos fixos que as bolinhas percorrem) ----------
const SY = CY + CH + 16, YX = 120, PY = 236, PSX = 40;   // YX: corredor junto à parede esquerda, longe do zigue-zague
const ENTP = [(ENT0+ENT1)/2, WY1 - 4];
const YPTS = [[PSX,PY],[YX,PY],[YX,SY]];   // trilho amarelo: portaria → corredor da parede esquerda → frente do caixa
const YLEN = YPTS.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-YPTS[i][0], q[1]-YPTS[i][1]),0);
function yAt(d){ d = Math.max(0, Math.min(YLEN, d));
  for(let i=1;i<YPTS.length;i++){ const a=YPTS[i-1], b=YPTS[i], l=Math.hypot(b[0]-a[0],b[1]-a[1]); if(d<=l) return [a[0]+(b[0]-a[0])*d/l, a[1]+(b[1]-a[1])*d/l]; d-=l; }
  return YPTS[YPTS.length-1].slice(); }
function ySeg(d1,d2){ const out=[], n=Math.max(1,Math.ceil(Math.abs(d2-d1)/10)); for(let i=1;i<=n;i++) out.push(yAt(d1+(d2-d1)*i/n)); return out; }
const pqD = j => Math.min(YLEN, 24 + j*22);
const D_ARROW = 56; // ponto do trilho amarelo onde a seta chega
function qSeg(i1,i2){ const out=[]; if(i1===i2) return out; const s = i2<i1?-1:1; for(let i=i1+s;;i+=s){ out.push(qPos(i)); if(i===i2) break; } return out; }
const ARROW = [[150,400],[132,336],[96,PY]];
const psPt = i => [PSX, PY + (i%2 ? 12 : -12)];   // os 2 atendentes da portaria, um acima e outro abaixo do trilho
function locPt(l){ return l.k==='q' ? qPos(l.i) : l.k==='b' ? [stationX(l.i,state.c), SY] : l.k==='pq' ? yAt(pqD(l.i)) : psPt(l.i); }
// estilo de cada trecho do caminho: a cor da bolinha segue o trecho que ela está andando, não o estágio do modelo
const styleOf = k => (k==='q' || k==='b') ? 'wait' : 'move';
const tagged = (pts, st) => pts.map(p=>[p[0], p[1], st]);
function pathFrom(l, n){
  const toB = () => [[qPos(0)[0], SY],[stationX(n.i,state.c), SY]];
  if(!l){
    if(n.k==='q') return [qPos(NL*NS)].concat(qSeg(NL*NS, n.i));
    if(n.k==='b') return [qPos(NL*NS)].concat(qSeg(NL*NS, 0), toB());
    if(n.k==='pq') return ARROW.concat(ySeg(D_ARROW, pqD(n.i)));
    return ARROW.concat(ySeg(D_ARROW, 0), [psPt(n.i)]);
  }
  if(l.k==='q'){ if(n.k==='q') return qSeg(l.i, n.i); if(n.k==='b') return qSeg(l.i, 0).concat(toB()); }
  if(l.k==='b'){ const back = [[YX,SY]]; if(n.k==='pq') return back.concat(ySeg(YLEN, pqD(n.i))); if(n.k==='ps') return back.concat(ySeg(YLEN, 0), [psPt(n.i)]); }
  if(l.k==='pq'){ if(n.k==='pq') return ySeg(pqD(l.i), pqD(n.i)); if(n.k==='ps') return ySeg(pqD(l.i), 0).concat([psPt(n.i)]); }
  return [locPt(n)];
}
// velocidade visual das bolinhas, em unidades do saguão por segundo real (não depende da velocidade da simulação).
// Só acelera quando a bolinha está atrás de onde o modelo diz que o grupo está: o atraso é medido em segundos
// simulados; até LAG_OK anda normal, e o multiplicador cresce suave até MAX_MULT em LAG_FULL.
const SEP_MAX = 9;   // afastamento visual máximo entre bolinhas encostadas
const WALK_V = 150, MAX_MULT = 5, LAG_OK = 30, LAG_FULL = 150;
let movers = [];   // bolinhas que estavam andando no quadro anterior
function moveAlong(g, dt){
  let rem = 0, px = g.px, py = g.py;
  for(const q of g.path){ rem += Math.hypot(q[0]-px, q[1]-py); px=q[0]; py=q[1]; }
  const lagSim = rem/WALK_V * state.speed;                     // atraso em segundos simulados se andasse na velocidade normal
  const target = 1 + (MAX_MULT-1) * Math.max(0, Math.min(1, (lagSim-LAG_OK)/(LAG_FULL-LAG_OK)));
  g.mult = g.mult == null ? target : g.mult + (target-g.mult) * (1-Math.exp(-dt/0.25)); // sem soluço
  let step = WALK_V * g.mult * dt;
  // não ultrapassa quem anda no mesmo sentido logo à frente (parados ou em sentido contrário não bloqueiam).
  // Se ficar travada mais de 0,4 s (bolo de bolinhas numa esquina), ignora a regra por 0,6 s e passa.
  if(g.path.length){
    const q = g.path[0], d0 = Math.hypot(q[0]-g.px, q[1]-g.py);
    if(d0 > 0.01){
      const ux = (q[0]-g.px)/d0, uy = (q[1]-g.py)/d0, rg = 5 + g.tam*1.6, want = step;
      if(g.pass > 0) g.pass -= dt;
      else {
        for(const h of movers){
          if(h === g || h.ux == null || h.ux*ux + h.uy*uy < 0.7) continue;
          const rx = h.px-g.px, ry = h.py-g.py, along = rx*ux + ry*uy, need = rg + 5 + h.tam*1.6 + 2;
          if(along <= 0 || along > need + step || Math.abs(rx*uy - ry*ux) > need) continue;
          step = Math.min(step, Math.max(0, along - need));
        }
        g.blockT = step < want*0.25 ? (g.blockT||0) + dt : 0;
        if(g.blockT > 0.4){ g.pass = 0.6; g.blockT = 0; }
      }
      g.ux = ux; g.uy = uy;
    }
  }
  while(g.path.length && step>0){
    const q = g.path[0], d = Math.hypot(q[0]-g.px, q[1]-g.py);
    if(d<=step){ g.px=q[0]; g.py=q[1]; step-=d; g.path.shift(); }
    else { g.px += (q[0]-g.px)*step/d; g.py += (q[1]-g.py)*step/d; step=0; }
  }
}

function person(x, y, col){
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, 11, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8d2b4'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
}
function label(txt, sub, x, y, align){
  ctx.textAlign = align || 'center';
  ctx.fillStyle = '#fff'; ctx.font = '600 14px '+FONT; ctx.fillText(txt, x, y);
  if(sub){ ctx.fillStyle = C.mut; ctx.font = '500 12px '+FONT; ctx.fillText(sub, x, y+15); }
}

function drawLobby(t, dt){
  // entrada das salas (vermelho do croqui)
  ctx.fillStyle = '#3a1414'; ctx.fillRect(0, WY0, 52, WY1-WY0);
  ctx.save(); ctx.translate(30, 420); ctx.rotate(-Math.PI/2);
  ctx.fillStyle = '#fff'; ctx.font = '600 14px '+FONT; ctx.textAlign='left'; ctx.fillText('Entrada das salas', 0, 0);
  ctx.fillStyle = C.mut; ctx.font = '500 12px '+FONT; ctx.fillText('confere o ingresso', 0, 16); ctx.restore();
  // paredes (com abertura embaixo para o corredor do shopping)
  ctx.strokeStyle = '#4a4a4a'; ctx.lineWidth = 3; ctx.beginPath();
  ctx.moveTo(WX0, WY0); ctx.lineTo(WX1, WY0); ctx.lineTo(WX1, WY1); ctx.lineTo(ENT1, WY1);
  ctx.moveTo(ENT0, WY1); ctx.lineTo(WX0, WY1); ctx.stroke();
  label('Entrada', 'corredor da Havan', (ENT0+ENT1)/2, WY1-22);
  // caixa da bomboniere (azul do croqui)
  ctx.fillStyle = '#4a2f1c'; ctx.fillRect(WX0+40, CY, WX1-WX0-40, CH);
  ctx.fillStyle = '#6b4428'; ctx.fillRect(WX0+40, CY+CH-5, WX1-WX0-40, 5);
  ctx.fillStyle = '#fff'; ctx.font = '600 14px '+FONT; ctx.textAlign='left'; ctx.fillText('Caixa da bomboniere', WX0+50, CY+20);
  const busy = new Set(); for(const g of G){ if(stageOf(g,t)==='bs' && !(g.path && g.path.length)) busy.add(g.srvB); }
  for(let k=0;k<state.c;k++){ // atendente: dourado cheio quando atende, só contorno quando livre
    const x = stationX(k,state.c), y = CY-14; ctx.beginPath(); ctx.moveTo(x, y-9); ctx.lineTo(x+9, y); ctx.lineTo(x, y+9); ctx.lineTo(x-9, y); ctx.closePath();
    if(busy.has(k)){ ctx.fillStyle = C.staff; ctx.fill(); } else { ctx.strokeStyle = C.staff; ctx.lineWidth = 2; ctx.stroke(); }
  }
  // fila da pipoca (lilás do croqui): cordão
  ctx.strokeStyle = '#5c5c5c'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(QL, QT); ctx.lineTo(QL, QB); ctx.moveTo(QR, QT); ctx.lineTo(QR, QB); ctx.stroke();
  ctx.strokeStyle = '#7a8fd9'; ctx.lineWidth = 3; ctx.beginPath();
  for(let d=1; d<NL; d++){ const y = QT + LH*d; if(d%2===1){ ctx.moveTo(QL, y); ctx.lineTo(QR-34, y); } else { ctx.moveTo(QL+34, y); ctx.lineTo(QR, y); } }
  ctx.stroke();
  ctx.fillStyle = '#8a8a8a'; [[QL,QT],[QR,QT],[QL,QB],[QR,QB]].forEach(([x,y])=>{ ctx.beginPath(); ctx.arc(x,y,4,0,7); ctx.fill(); });
  label('Fila da pipoca', 'entra por baixo, sai no caixa', QR+10, QT+10, 'left');
  // seta: quem não compra nada vai direto para as salas
  ctx.strokeStyle = '#6b6b6b'; ctx.lineWidth = 4; ctx.beginPath();
  ctx.moveTo(150, 440); ctx.quadraticCurveTo(150, 260, 92, PY+2); ctx.stroke();
  ctx.fillStyle = '#6b6b6b'; ctx.beginPath(); ctx.moveTo(80, PY+2); ctx.lineTo(96, PY-8); ctx.lineTo(96, PY+12); ctx.closePath(); ctx.fill();

  const late = t > 0, vis = []; let rq = 0, rp = 0, hidden = 0, shown = 0;
  // portaria: cada grupo fica no mesmo atendente (vaga 0 ou 1) enquanto é atendido, sem trocar de lugar com o outro
  const naPortaria = G.filter(g=>stageOf(g,t)==='ps'), vagas = new Set();
  for(const g of naPortaria){ if(snap || g.psSlot == null || vagas.has(g.psSlot)) g.psSlot = null; else vagas.add(g.psSlot); }
  for(const g of naPortaria) if(g.psSlot == null){ g.psSlot = vagas.has(0) ? 1 : 0; vagas.add(g.psSlot); }
  for(const g of G){
    const st = stageOf(g,t);
    if(snap) g.mult = null;
    if(st==='out' || (st==='seat' && (snap || g.key!=='w' || !g.path || !g.path.length))){ g.loc = null; g.path = []; g.ox = null; continue; }
    let n = null;
    if(st==='bq'){ if(rq>=NL*NS){ hidden++; rq++; g.loc = null; g.ox = null; continue; } n = {k:'q', i:rq++}; }
    else if(st==='bs') n = {k:'b', i:g.srvB};
    else if(st==='pq') n = {k:'pq', i:rp++};
    else if(st==='ps') n = {k:'ps', i:g.psSlot};
    if(n){
      const key = n.k+n.i;
      if(snap || g.loc === undefined && false){ [g.px,g.py] = locPt(n); g.path = []; }
      else if(!g.loc){ [g.px,g.py] = ENTP; g.path = tagged(pathFrom(null, n), styleOf(n.k)); }
      else if(g.key !== key){ g.path = (g.path||[]).concat(tagged(pathFrom(g.loc, n), styleOf(n.k))); }
      g.loc = n; g.key = key;
      if(!snap) moveAlong(g, dt);
    } else { // indo para a sala (ou terminando de entrar): corredor até a porta e entra
      const dy = L.rooms ? L.salas[g.sala].y + 64 : 24;
      const y0 = g.psSlot == null ? PY : psPt(g.psSlot)[1];   // sai da portaria na altura do seu atendente
      const wp = tagged(L.rooms ? [[26,y0],[26,dy],[-14,dy]] : [[26,y0],[26,dy]], 'move');
      if(snap || !g.loc){ // encaixa direto pela fração do tempo de caminhada (scrub)
        const p = Math.min(1,(t-g.pFim)/Math.max(1,(g.senta-g.pFim)));
        if(L.rooms){ if(p<0.75){ g.px = 26; g.py = PY + (dy-PY)*(p/0.75); g.path = wp.slice(1); } else { g.py = dy; g.px = 26 - 40*((p-0.75)/0.25); g.path = wp.slice(2); } }
        else { g.px = 26; g.py = PY - (PY-24)*p; g.path = wp.slice(1); }
        g.inRoom = false;
      } else if(g.key !== 'w'){ g.path = (g.path||[]).concat(wp); }
      g.loc = {k:'w', i:0}; g.key = 'w';
      if(g.inRoom){ g.ox = null; continue; }                   // já passou pela porta da sala
      if(!snap){ moveAlong(g, dt); if(!g.path.length){ g.inRoom = true; g.ox = null; continue; } }
    }
    shown++;
    const look = g.path && g.path.length ? g.path[0][2] : (st==='bq' ? 'wait' : st==='bs' ? 'serve' : 'move');
    vis.push({ g, look, rad: look==='move' ? 4 + g.tam*1.4 : 5 + g.tam*1.6, tx: 0, ty: 0 });
  }
  // afastamento visual: bolinhas que se encostam são empurradas um pouco (até SEP_MAX) para os números não se sobreporem.
  // Só o desenho se desloca; o deslocamento é suavizado para não dar saltos.
  for(let i=0;i<vis.length;i++) for(let j=i+1;j<vis.length;j++){
    const a = vis[i], b = vis[j], need = a.rad + b.rad + 2;
    let ux = b.g.px - a.g.px, uy = b.g.py - a.g.py; const d = Math.hypot(ux, uy);
    if(d >= need) continue;
    if(d < 0.01){ const ang = ((a.g.id*0.618 + b.g.id*0.382) % 1) * 2*Math.PI; ux = Math.cos(ang); uy = Math.sin(ang); } else { ux /= d; uy /= d; }
    const push = (need - d) / 2;
    a.tx -= ux*push; a.ty -= uy*push; b.tx += ux*push; b.ty += uy*push;
  }
  const kf = 1 - Math.exp(-(dt||0)/0.1);
  for(const a of vis){
    const g = a.g, m = Math.hypot(a.tx, a.ty);
    if(m > SEP_MAX){ a.tx *= SEP_MAX/m; a.ty *= SEP_MAX/m; }
    if(snap || g.ox == null){ g.ox = a.tx; g.oy = a.ty; } else { g.ox += (a.tx-g.ox)*kf; g.oy += (a.ty-g.oy)*kf; }
    const x = g.dx = g.px + g.ox, y = g.dy = g.py + g.oy;
    ctx.beginPath(); ctx.arc(x, y, a.rad, 0, 7);
    if(a.look === 'move'){ // indo para a sala: só contorno, um pouco menor
      ctx.strokeStyle = late ? C.late : C.move; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = late ? C.late : C.moveTxt;
    } else {
      ctx.fillStyle = late ? C.late : C[a.look]; ctx.fill();
      ctx.fillStyle = '#000';
    }
    ctx.font='600 10px '+FONT; ctx.textAlign='center'; ctx.fillText(String(g.tam), x, y+3.5);
  }
  movers = snap ? [] : vis.filter(a=>a.g.path && a.g.path.length).map(a=>a.g);
  if(hidden){ ctx.fillStyle = late ? C.late : '#fff'; ctx.font = '600 14px '+FONT; ctx.textAlign='center'; ctx.fillText('+'+hidden+' grupos chegando', (QL+QR)/2, QB+20); }
  snap = false;
  if(!shown && t<0){ // aviso num cartão por cima do desenho, para as linhas não cortarem o texto
    const msg = 'Saguão vazio. Aperte Reproduzir.', cx = (QL+QR)/2;
    ctx.font='500 14px '+FONT; ctx.textAlign='center';
    const w = ctx.measureText(msg).width + 32;
    ctx.fillStyle = '#2e2e2e'; ctx.fillRect(cx-w/2, 235, w, 40);
    ctx.fillStyle = '#fff'; ctx.fillText(msg, cx, 260);
  }
}

function drawSalas(t){
  const late = t > 0, cols = 18, sp = L.seat, sz = sp - 3;
  SALAS.forEach((s,k)=>{
    const o = L.salas[k];
    if(L.rooms){ ctx.fillStyle = '#1b1b1b'; ctx.fillRect(o.x-28, o.y-8, 300, 148); ctx.fillStyle = '#3a1414'; ctx.fillRect(o.x+272, o.y+48, 4, 32); ctx.fillStyle = '#fff'; ctx.fillRect(o.x+268, o.y+48, 4, 32); }
    let seated = 0; for(const g of G){ if(g.sala===k && stageOf(g,t)==='seat') seated+=g.tam; }
    const present = Math.min(salaTot[k], s.cap); seated = Math.min(seated, present);
    ctx.textAlign='left'; ctx.fillStyle='#fff'; ctx.font = '600 '+L.lab+'px '+FONT;
    ctx.fillText(L.short ? 'Sala '+s.n : 'Sala '+s.n+' · '+s.short, o.x, o.y+L.lab);
    // sentados / presentes · lotação real da sala (no estreito, a lotação vai numa segunda linha)
    const rx = L.rooms ? o.x + 262 : o.x + cols*sp - 3, lot = 'lotação '+s.cap;
    ctx.textAlign='right'; ctx.font = '500 '+L.lab+'px '+FONT;
    if(L.rooms){
      ctx.fillStyle = C.mut; ctx.fillText(' · '+lot, rx, o.y+L.lab);
      const w = ctx.measureText(' · '+lot).width;
      ctx.fillStyle = '#e6e6e6'; ctx.fillText(seated+' / '+present, rx - w, o.y+L.lab);
    } else {
      ctx.fillStyle = '#e6e6e6'; ctx.fillText(seated+' / '+present, rx, o.y+L.lab);
      ctx.textAlign='left'; ctx.fillStyle = C.mut; ctx.font = '500 11px '+FONT; ctx.fillText(lot, o.x, o.y+L.lab+14);
    }
    const gy = o.y + L.lab + (L.rooms ? 9 : 22);
    for(let i=0;i<s.cap;i++){
      ctx.fillStyle = i<seated ? C.seat : (i<present ? (late ? C.late : C.seatWait) : C.seatEmpty);
      ctx.fillRect(o.x + (i%cols)*sp, gy + Math.floor(i/cols)*sp, sz, sz);
    }
  });
}

function drawScene(t, dt){
  const k = stage.width / L.W;
  ctx.setTransform(k,0,0,k,0,0); ctx.clearRect(0,0,L.W,L.H);
  ctx.save(); ctx.translate(L.lx, L.ly); ctx.scale(L.s, L.s); drawLobby(t, dt||0); ctx.restore();
  drawSalas(t);
}

function drawChart(t){
  const cw = chart.clientWidth, ch = chart.clientHeight, d = window.devicePixelRatio||1;
  if(chart.width !== Math.round(cw*d) || chart.height !== Math.round(ch*d)){ chart.width = Math.round(cw*d); chart.height = Math.round(ch*d); }
  cctx.setTransform(d,0,0,d,0,0); cctx.clearRect(0,0,cw,ch);
  const padL=58, padB=30, padT=28, padR=10, iw=cw-padL-padR, ih=ch-padT-padB;
  const top = Math.max(...series), stepV = top<=20 ? 5 : top<=60 ? 10 : 20;
  const maxV = Math.max(20, Math.ceil(top/stepV)*stepV);
  const X = i => padL + iw*i/(series.length-1), Y = v => padT + ih*(1-v/maxV);
  // eixo vertical: grade, marcas e rótulo
  cctx.font='500 13px '+FONT; cctx.textAlign='right';
  for(let v=0; v<=maxV; v+=stepV){
    cctx.fillStyle = v ? '#262626' : '#4a4a4a'; cctx.fillRect(padL, Math.round(Y(v))-0.5, iw, 1);
    cctx.fillStyle='#d4d4d4'; cctx.fillText(String(v), padL-8, Y(v)+4);
  }
  cctx.save(); cctx.translate(14, padT+ih/2); cctx.rotate(-Math.PI/2); cctx.textAlign='center'; cctx.fillStyle='#d4d4d4'; cctx.fillText('grupos na fila', 0, 0); cctx.restore();
  // eixo horizontal: horas
  const ticks = iw < 520 ? [-5400,-3600,-1800,0] : [-5400,-4500,-3600,-2700,-1800,-900,0,600];
  cctx.textAlign='center';
  ticks.forEach(tt=>{ const x = X((tt+5400)/30); cctx.fillStyle='#4a4a4a'; cctx.fillRect(Math.round(x)-0.5, padT+ih, 1, 5); cctx.fillStyle = tt===0 ? '#ff6831' : '#d4d4d4'; cctx.textAlign = tt===600 ? 'right' : 'center'; cctx.fillText(S.relogio(tt).slice(0,5), tt===600 ? x+padR : x, ch-6); });
  // área: noite inteira (apagada) e até o relógio atual (menta)
  const cur = Math.max(0, Math.min(series.length-1, Math.floor((t+5400)/30)));
  cctx.beginPath(); cctx.moveTo(X(0),Y(0));
  for(let i=0;i<series.length;i++) cctx.lineTo(X(i),Y(series[i]));
  cctx.lineTo(X(series.length-1),Y(0)); cctx.closePath(); cctx.fillStyle='rgba(167,255,156,.2)'; cctx.fill();
  cctx.beginPath(); cctx.moveTo(X(0),Y(0));
  for(let i=0;i<=cur;i++) cctx.lineTo(X(i),Y(series[i]));
  cctx.lineTo(X(cur),Y(0)); cctx.closePath(); cctx.fillStyle='#a7ff9c'; cctx.fill();
  // início da sessão
  const x0 = X(180); cctx.fillStyle='#ff6831'; cctx.fillRect(x0-1.5, padT, 3, ih);
  cctx.textAlign='right'; cctx.font='600 13px '+FONT; cctx.fillText('00:01 (início da sessão)', x0-8, padT-10);
  // relógio da simulação
  const xt = X(Math.max(0, Math.min(series.length-1, (t+5400)/30)));
  cctx.fillStyle='#fff'; cctx.fillRect(xt-0.75, padT-4, 1.5, ih+4);
}

function render(dt){
  const t = state.t, m = metrics(t);
  if(!dt) snap = true;
  drawScene(t, dt); drawChart(t);
  $('clockTxt').textContent = S.relogio(t);
  $('clock').classList.toggle('late', t>0);
  $('clockNote').textContent = t<0 ? 'faltam '+Math.ceil(-t/60)+' min para a sessão' : (t<60?'a sessão começou':'a sessão começou há '+Math.floor(t/60)+' min');
  $('mQueue').textContent = m.q;
  $('mWait').textContent = fmt(m.avg,0)+' s';
  if(t>0){
    $('mOut').textContent = sim.atrasados;
    $('lOut').textContent = 'pessoas atrasadas ('+fmt(sim.atrasadosPct,1)+'% do público)';
  } else {
    $('mOut').textContent = m.outside;
    $('lOut').textContent = 'pessoas ainda a caminho do assento';
  }
  $('tOut').classList.toggle('warn', t>0 && sim.atrasadosPct>=1);
  $('tOut').classList.toggle('good', t>0 && sim.atrasadosPct<1);
  $('scrub').value = t;
  stage.setAttribute('aria-label','Saguão às '+S.relogio(t)+': '+m.q+' grupos na fila da bomboniere, '+m.outside+' pessoas a caminho do assento.');
}

let last = 0, raf = 0;
function tick(ts){
  if(!state.playing){ raf = 0; return; }
  const dt = Math.min(0.1,(ts-last)/1000); last = ts;
  state.t = Math.min(600, state.t + dt*state.speed);
  render(dt);
  if(state.t>=600){ raf = 0; setPlaying(false); return; }
  raf = requestAnimationFrame(tick);
}
function setPlaying(p){
  state.playing = p;
  $('play').textContent = p ? 'Pausar' : (state.t>=600 ? 'Ver de novo' : 'Reproduzir');
  if(p){ if(state.t>=600) state.t = -5400; last = performance.now(); if(!raf) raf = requestAnimationFrame(tick); }
}
function note(){
  $('simNote').textContent = 'Este público: '+sim.presentes+' pessoas em '+sim.grupos.length+' grupos, '+sim.pedidos+' pedidos na bomboniere. Espera média: '+fmt(sim.TF,0)+' s; fila máxima: '+sim.filaMax+' grupos.';
}
function changeScenario(){ rebuild(); state.t = -1200; setPlaying(false); note(); highlight(); render(); }

/* tabela */
let TAB = RESULTADOS;
function buildTable(){
  const nome = {obs:'62% (309)', c85:'85% (422)', c100:'100% (497)'};
  let h = '<thead><tr><th>Ocupação</th><th>Atendentes</th><th>Espera média (s)</th><th>Grupos na fila (média)</th><th>Fila máxima</th><th>Atrasados (%)</th><th>Utilização (<span class="rho">&rho;</span>)</th></tr></thead><tbody>';
  for(const k of ['obs','c85','c100']) for(const c of [1,2,3,4]){
    const r = TAB[k].r[c], at = r.atrasadosPct.mean;
    h += '<tr data-k="'+k+'" data-c="'+c+'"><td>'+nome[k]+'</td><td>'+c+'</td><td>'+fmt(r.TF.mean,1)+'</td><td>'+fmt(r.NF.mean,2)+'</td><td>'+fmt(r.filaMax.mean,1)+'</td><td class="'+(at>=5?'bad':(at<1?'ok':''))+'">'+fmt(at,1)+'</td><td>'+fmt(r.rho.mean,2)+'</td></tr>';
  }
  $('tbl').innerHTML = h + '</tbody>'; highlight();
}
function highlight(){ document.querySelectorAll('#tbl tbody tr').forEach(tr=>tr.classList.toggle('hl', tr.dataset.k===state.occ && +tr.dataset.c===state.c)); }

/* dado real */
$('salas').innerHTML = SALAS.map(s=>{ const p = 100*s.occ/s.cap;
  return '<div class="sala"><span class="big">'+s.occ+'<span class="of"> de '+s.cap+'</span></span><span class="what">Sala '+s.n+', '+s.fmt+' · '+fmt(p,1)+'% vendida</span><div class="bar" role="img" aria-label="'+fmt(p,1)+'% vendida"><i style="width:'+p+'%"></i></div></div>'; }).join('');

/* eventos */
$('play').addEventListener('click',()=>setPlaying(!state.playing));
$('reset').addEventListener('click',()=>{ state.t=-5400; setPlaying(false); render(); });
$('speed').addEventListener('change',e=>{ state.speed=+e.target.value; });
$('scrub').addEventListener('input',e=>{ state.t=+e.target.value; setPlaying(false); render(); });
$('segC').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; state.c=+b.dataset.c; document.querySelectorAll('#segC button').forEach(x=>x.setAttribute('aria-pressed', String(x===b))); changeScenario(); });
$('segO').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; state.occ=b.dataset.o; document.querySelectorAll('#segO button').forEach(x=>x.setAttribute('aria-pressed', String(x===b))); $('occHint').textContent = OCC_HINT[state.occ]; changeScenario(); });
$('seed').addEventListener('click',()=>{ state.seed = (state.seed*7 + 13) % 100000; changeScenario(); });
$('rerun').addEventListener('click',()=>{
  const b = $('rerun'); b.disabled = true; $('rerunNote').textContent = 'Calculando 12 cenários × 1000 repetições…';
  setTimeout(()=>{
    const t0 = performance.now(), out = {};
    for(const [k,ing] of Object.entries(S.CENARIOS)) out[k] = { ingressos: ing, r: S.replicar(ing,[1,2,3,4],1000, ing*100003) };
    TAB = out; buildTable(); b.disabled = false;
    $('rerunNote').textContent = 'Recalculado no seu navegador em '+fmt((performance.now()-t0)/1000,1)+' s. Os valores são os mesmos do documento.';
  }, 30);
});
let rt = 0; window.addEventListener('resize',()=>{ clearTimeout(rt); rt = setTimeout(()=>{ layout(); render(); }, 80); });

/* entrada das seções */
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.15}) : null;
document.querySelectorAll('.rv').forEach(el=> io ? io.observe(el) : el.classList.add('in'));

layout(); rebuild(); buildTable(); note(); render();
if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>render());
})();
