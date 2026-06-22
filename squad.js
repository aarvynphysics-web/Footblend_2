/* ═══════════════════════════════════════
   squad.js — Squad Screen & Drag and Drop
   Footblend Manager
═══════════════════════════════════════ */

var currentFormation = '433';
var SLOT_POS = FORMATIONS['433'].posMap;
var sqLineup = {}, sqBench = [];

/* ─── Build squad screen ─── */
function buildSquadScreen(){
  if(!selClub) return;
  document.getElementById('sqClubName').textContent = selClub.name;
  document.getElementById('sqLeagueName').textContent = selLeague;

  var clubPlayers = getClubPlayers(selClub.name);
  clubPlayers.sort(function(a,b){return b.ovr-a.ovr;});
  fillLineup(clubPlayers);

  document.getElementById('sqrEmpty').style.display = 'flex';
  document.getElementById('sqrCard').classList.remove('show');
  renderPitch();
  renderBench();
  initDrag();
}

/* ─── Get players for a club ─── */
function getClubPlayers(clubName){
  var clubPlayers = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm === clubName) clubPlayers.push(PLAYERS[i]);
    }
    if(clubPlayers.length === 0){
      var nameLow = clubName.toLowerCase();
      for(var i=0;i<PLAYERS.length;i++){
        if(PLAYERS[i].tm && PLAYERS[i].tm.toLowerCase().indexOf(nameLow) > -1)
          clubPlayers.push(PLAYERS[i]);
      }
    }
  }
  return clubPlayers;
}

/* ─── Fill lineup from players array ─── */
function fillLineup(clubPlayers){
  var fmn = FORMATIONS[currentFormation];
  SLOT_POS = fmn.posMap;
  sqLineup = {}; sqBench = []; var used = {};
  var slotKeys = fmn.slots;
  for(var s=0;s<slotKeys.length;s++){
    var slot=slotKeys[s], posArr=SLOT_POS[slot], found=null;
    for(var p=0;p<posArr.length&&!found;p++){
      for(var j=0;j<clubPlayers.length;j++){
        if(!used[j]&&clubPlayers[j].pos===posArr[p]){found=clubPlayers[j];used[j]=true;break;}
      }
    }
    if(!found){for(var k=0;k<clubPlayers.length;k++){if(!used[k]){found=clubPlayers[k];used[k]=true;break;}}}
    sqLineup[slot] = found;
  }
  for(var b=0;b<clubPlayers.length;b++){if(!used[b])sqBench.push(clubPlayers[b]);}
}

/* ─── Change formation ─── */
function changeFormation(fmn){
  currentFormation = fmn;
  var all = [];
  var sk = Object.keys(sqLineup);
  for(var i=0;i<sk.length;i++){if(sqLineup[sk[i]])all.push(sqLineup[sk[i]]);}
  for(var b=0;b<sqBench.length;b++){if(sqBench[b])all.push(sqBench[b]);}
  fillLineup(all);
  var emptyEl = document.getElementById('sqrEmpty');
  var cardEl  = document.getElementById('sqrCard');
  if(emptyEl) emptyEl.style.display = 'flex';
  if(cardEl)  cardEl.classList.remove('show');
  renderPitch();
  renderBench();
  initDrag();
  playClick();
}

/* ─── Render pitch ─── */
function renderPitch(){
  var fmn = FORMATIONS[currentFormation];
  var pitch = document.getElementById('sqPitch');
  pitch.innerHTML = '';
  fmn.rows.forEach(function(row){
    var rowEl = document.createElement('div');
    rowEl.className = 'pitch-row';
    row.forEach(function(slotKey){
      var pl = sqLineup[slotKey];
      var isInjured = pl && trPlayerCondition[pl.n] && trPlayerCondition[pl.n].injured;
      var slotEl = document.createElement('div');
      slotEl.className = 'pitch-slot' + (isInjured ? ' slot-injured' : '');
      slotEl.id = 'slot-'+slotKey;
      slotEl.setAttribute('data-slot', slotKey);
      slotEl.onclick = (function(sk){return function(){selectSlot(sk);};})(slotKey);
      slotEl.innerHTML =
        '<div class="ps-rating" id="rating-'+slotKey+'" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':'')+'">'+(pl?pl.ovr:'--')+'</div>'+
        '<div class="ps-name" id="name-'+slotKey+'">'+(pl?pl.n.split(' ').slice(-1)[0]:slotKey)+'</div>'+
        '<div class="ps-pos-lbl">'+(isInjured?'INJ':slotKey.replace(/[0-9]/g,''))+'</div>';
      rowEl.appendChild(slotEl);
    });
    pitch.appendChild(rowEl);
  });
}

/* ─── Render bench ─── */
function renderBench(){
  var subsRow = document.getElementById('subsRow');
  subsRow.innerHTML = '';

  /* Split bench: first 7 = Substitutes, rest = Reserves */
  var subs     = sqBench.slice(0, 7);
  var reserves = sqBench.slice(7);

  /* ── Substitutes section ── */
  var subsHeader = document.createElement('div');
  subsHeader.className = 'bench-section-label';
  subsHeader.textContent = 'SUBSTITUTES';
  subsRow.appendChild(subsHeader);

  var subsGrid = document.createElement('div');
  subsGrid.className = 'bench-grid';
  subs.forEach(function(player, i){
    if(!player) return;
    var idx = i;
    (function(player, idx){
      var isInjured = trPlayerCondition[player.n] && trPlayerCondition[player.n].injured;
      var el = document.createElement('div');
      el.className = 'sub-slot';
      el.setAttribute('data-bench', idx);
      el.innerHTML =
        '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':'')+'">'+player.ovr+'</div>'+
        '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="sub-pos-lbl">'+(isInjured?'INJ':player.pos)+'</div>';
      el.onclick = function(){ selectSub(player, el); };
      subsGrid.appendChild(el);
    })(player, idx);
  });
  subsRow.appendChild(subsGrid);

  /* ── Reserves section (only if any exist) ── */
  if(reserves.length > 0){
    var resHeader = document.createElement('div');
    resHeader.className = 'bench-section-label';
    resHeader.style.marginTop = '10px';
    resHeader.textContent = 'RESERVES';
    subsRow.appendChild(resHeader);

    var resGrid = document.createElement('div');
    resGrid.className = 'bench-grid';
    reserves.forEach(function(player, i){
      if(!player) return;
      var idx = 7 + i;
      (function(player, idx){
        var isInjured = trPlayerCondition[player.n] && trPlayerCondition[player.n].injured;
        var el = document.createElement('div');
        el.className = 'sub-slot';
        el.setAttribute('data-bench', idx);
        el.innerHTML =
          '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':'')+'">'+player.ovr+'</div>'+
          '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
          '<div class="sub-pos-lbl">'+(isInjured?'INJ':player.pos)+'</div>';
        el.onclick = function(){ selectSub(player, el); };
        resGrid.appendChild(el);
      })(player, idx);
    });
    subsRow.appendChild(resGrid);
  }
}


/* ─── Select pitch slot ─── */
function selectSlot(sk){
  playClick();
  document.querySelectorAll('.pitch-slot,.sub-slot').forEach(function(s){s.classList.remove('sel-player');});
  var el = document.getElementById('slot-'+sk);
  if(el) el.classList.add('sel-player');
  var player = sqLineup[sk];
  if(player) showPlayerInfo(player);
}

/* ─── Select bench player ─── */
function selectSub(player, el){
  playClick();
  document.querySelectorAll('.pitch-slot,.sub-slot').forEach(function(s){s.classList.remove('sel-player');});
  el.classList.add('sel-player');
  showPlayerInfo(player);
}

/* ─── Show player info in right panel ─── */
function showPlayerInfo(p){
  currentSqrPlayer = p; // track for transfer market actions
  document.getElementById('sqrEmpty').style.display = 'none';
  document.getElementById('sqrCard').classList.add('show');
  var s = (trPlayerStats && trPlayerStats[p.n]) ? trPlayerStats[p.n] : null;
  var c = (trPlayerCondition && trPlayerCondition[p.n]) ? trPlayerCondition[p.n] : null;
  document.getElementById('sqrOvr').textContent   = s ? s.ovr : p.ovr;
  document.getElementById('sqrPos').textContent   = p.pos;
  document.getElementById('sqrName').textContent  = p.n;
  document.getElementById('sqrNat').textContent   = p.nat;
  document.getElementById('sqrAge').textContent   = p.age;
  document.getElementById('sqrHt').textContent    = p.ht  || '--';
  document.getElementById('sqrWt').textContent    = p.wt  || '--';
  document.getElementById('sqrFt').textContent    = p.ft  || '--';
  setBar('pac', s?s.pac:p.pac);
  setBar('sho', s?s.sho:p.sho);
  setBar('pas', s?s.pas:p.pas);
  setBar('dri', s?s.dri:p.dri);
  setBar('def', s?s.def:(p['def_']!==undefined?p['def_']:(p.def||0)));
  setBar('phy', s?s.phy:p.phy);

  // Morale — use real condition if available
  var sqrM = document.getElementById('sqrMorale');
  if(c && c.morale){
    sqrM.textContent = c.morale; sqrM.style.color = c.moraleColor || '#10b981';
  } else {
    var morales = ['Happy','Very Happy','Content'];
    var mcolors = ['#10b981','#34d399','#60a5fa'];
    var mi = Math.floor(Math.random()*3);
    sqrM.textContent = morales[mi]; sqrM.style.color = mcolors[mi];
  }

  // Fitness — use real condition if available
  var sqrF = document.getElementById('sqrFitness');
  var fit = c ? c.fitness : 75 + Math.floor(Math.random()*26);
  sqrF.textContent = fit+'%';
  sqrF.style.color = fit>=85?'#10b981':fit>=70?'#f59e0b':'#ef4444';

  // Injury status in squad card
  var sqrInj = document.getElementById('sqrInjury');
  if(sqrInj){
    if(c && c.injured){
      sqrInj.textContent = c.injuryType + ' — ' + c.injuryDaysLeft + ' days out';
      sqrInj.style.color = '#ef4444';
      sqrInj.style.display = 'block';
    } else {
      sqrInj.style.display = 'none';
    }
  }

  var formEl = document.getElementById('sqrForm'); formEl.innerHTML = '';
  for(var f=0;f<5;f++){
    var r=Math.random(), res=r<0.5?'W':r<0.75?'D':'L';
    var dot=document.createElement('div'); dot.className='form-dot form-'+res; formEl.appendChild(dot);
  }
  // Update transfer list button state
  var btn = document.getElementById('sqrListBtn');
  if(btn && typeof tmListedPlayers !== 'undefined'){
    var isListed = tmListedPlayers.some(function(lp){ return lp.n === p.n; });
    if(isListed){ btn.textContent = 'Listed — Remove'; btn.style.color = '#e84040'; }
    else { btn.textContent = 'List for Transfer'; btn.style.color = '#0ea872'; }
  }
}

function setBar(id, val){
  var v = val||0;
  var el1 = document.getElementById('bar-'+id);
  var el2 = document.getElementById('val-'+id);
  if(el1) el1.style.width = v+'%';
  if(el2) el2.textContent = v;
  var c = v>=75?'linear-gradient(90deg,#10b981,#34d399)':v>=60?'linear-gradient(90deg,#f59e0b,#fbbf24)':'linear-gradient(90deg,#ef4444,#f87171)';
  if(el1) el1.style.background = c;
}

/* ═══════════════════════════════════════
   DRAG AND DROP
═══════════════════════════════════════ */

var isDragging = false;
var dragSrc = null;
var dragGhost = null;
var holdTimer = null;

function killGhost(){
  isDragging = false;
  clearTimeout(holdTimer);
  var ghosts = document.querySelectorAll('.drag-ghost');
  ghosts.forEach(function(g){try{document.body.removeChild(g);}catch(e){}});
  dragGhost = null;
  if(dragSrc && dragSrc.el) dragSrc.el.classList.remove('dragging');
  dragSrc = null;
  document.querySelectorAll('.drag-over,.dragging').forEach(function(e){
    e.classList.remove('drag-over','dragging');
  });
}

function initDrag(){
  document.querySelectorAll('.pitch-slot').forEach(function(el){
    var sk = el.getAttribute('data-slot');
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var player = sqLineup[sk];
      if(!player) return;
      var sx=t.clientX, sy=t.clientY;
      holdTimer = setTimeout(function(){
        beginDrag('pitch', sk, player, el, sx, sy);
      }, 500);
    };
  });

  var subsRow = document.getElementById('subsRow');
  if(subsRow){
    subsRow.ontouchstart = function(e){
      var subEl = e.target.closest('.sub-slot');
      if(!subEl) return;
      var idx = parseInt(subEl.getAttribute('data-bench'));
      if(isNaN(idx)||!sqBench[idx]) return;
      var t = e.touches[0];
      var sx=t.clientX, sy=t.clientY;
      var player = sqBench[idx];
      holdTimer = setTimeout(function(){
        beginDrag('bench', idx, player, subEl, sx, sy);
      }, 500);
    };
  }
}

function beginDrag(type, key, player, el, x, y){
  killGhost();
  isDragging = true;
  dragSrc = {type:type, key:key, player:player, el:el};
  el.classList.add('dragging');
  dragGhost = document.createElement('div');
  dragGhost.className = 'drag-ghost';
  dragGhost.innerHTML = '<div class="dg-circle">'+player.ovr+'</div><div class="dg-name">'+player.n.split(' ').slice(-1)[0]+'</div>';
  dragGhost.style.left = x+'px';
  dragGhost.style.top  = y+'px';
  document.body.appendChild(dragGhost);
  if(navigator.vibrate) navigator.vibrate(40);
}

document.addEventListener('touchmove', function(e){
  clearTimeout(holdTimer);
  if(!isDragging) return;
  e.preventDefault();
  var t = e.touches[0];
  if(dragGhost){ dragGhost.style.left=t.clientX+'px'; dragGhost.style.top=t.clientY+'px'; }
  document.querySelectorAll('.drag-over').forEach(function(el){el.classList.remove('drag-over');});
  var hit = document.elementFromPoint(t.clientX, t.clientY);
  if(hit){
    var ps = hit.closest('.pitch-slot'); var ss = hit.closest('.sub-slot');
    if(ps && ps!==dragSrc.el) ps.classList.add('drag-over');
    if(ss && ss!==dragSrc.el) ss.classList.add('drag-over');
  }
},{passive:false});

document.addEventListener('touchend', function(e){
  clearTimeout(holdTimer);
  if(!isDragging){killGhost();return;}
  var t = e.changedTouches[0];
  var hit = document.elementFromPoint(t.clientX, t.clientY);
  if(hit && dragSrc){
    var ps = hit.closest('.pitch-slot'); var ss = hit.closest('.sub-slot');
    if(ps && ps!==dragSrc.el){
      var tk = ps.getAttribute('data-slot');
      if(tk) doSwap(dragSrc.type, dragSrc.key, 'pitch', tk);
    } else if(ss && ss!==dragSrc.el){
      var ti = parseInt(ss.getAttribute('data-bench'));
      if(!isNaN(ti)) doSwap(dragSrc.type, dragSrc.key, 'bench', ti);
    }
  }
  killGhost();
},{passive:true});

document.addEventListener('touchcancel', function(){
  clearTimeout(holdTimer); killGhost();
},{passive:true});

function doSwap(st, sk, tt, tk){
  var sp = (st==='pitch') ? sqLineup[sk] : sqBench[sk];
  var tp = (tt==='pitch') ? sqLineup[tk] : sqBench[tk];
  if(st==='pitch'&&tt==='pitch'){sqLineup[sk]=tp; sqLineup[tk]=sp;}
  else if(st==='pitch'&&tt==='bench'){sqLineup[sk]=tp||null; sqBench[tk]=sp;}
  else if(st==='bench'&&tt==='pitch'){sqBench[sk]=tp||null; sqLineup[tk]=sp;}
  else{sqBench[sk]=tp; sqBench[tk]=sp;}
  if(navigator.vibrate) navigator.vibrate([20,10,20]);
  renderPitch(); renderBench(); initDrag();
  document.getElementById('sqrEmpty').style.display = 'flex';
  document.getElementById('sqrCard').classList.remove('show');
}
