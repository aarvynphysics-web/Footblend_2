/* ═══════════════════════════════════════
   engine.js — Match Engine
   Footblend Manager
═══════════════════════════════════════ */

var matchDay = 1;
var matchOpp = null;
var matchEvents = [];
var firstHalfEvents = [];
var secondHalfEvents = [];
var htHomeGoals = 0, htAwayGoals = 0;
var ftHomeGoals = 0, ftAwayGoals = 0;
var matchRunning = false;
var matchInterval = null;

/* ─── Get player objects for a club from PLAYERS data ─── */
function getClubPlayers_engine(clubName){
  var list = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm === clubName) list.push(PLAYERS[i]);
    }
  }
  return list;
}

/* ─── Get just names for a club (fallback use) ─── */
function getClubNames(club){
  var list = getClubPlayers_engine(club.name);
  var names = list.map(function(p){ return p.n.split(' ').slice(-1)[0]; });
  if(names.length === 0) names = ['Silva','Costa','Ramos','Torres','Kane','Mbappe','Vinicius','Bellingham','Haaland','De Bruyne','Son'];
  return names;
}

/* ═══════════════════════════════════════
   WEIGHTED PLAYER PICKER
   Uses real stats + fitness + morale
   to weight who is likely to score/assist
═══════════════════════════════════════ */

/* Get fitness value for a player (0-100) */
function getPlayerFitness(playerName){
  if(trPlayerCondition && trPlayerCondition[playerName]){
    return trPlayerCondition[playerName].fitness || 85;
  }
  return 85; // default if never trained
}

/* Get morale multiplier for a player (0.7 to 1.15) */
function getMoraleMultiplier(playerName){
  if(trPlayerCondition && trPlayerCondition[playerName]){
    var m = trPlayerCondition[playerName].morale;
    if(m === 'Very Happy') return 1.15;
    if(m === 'Happy')      return 1.05;
    if(m === 'Content')    return 1.0;
    if(m === 'Unhappy')    return 0.8;
    return 1.0;
  }
  return 1.0;
}

/* Get current stats for a player — uses training upgrades if available */
function getPlayerStats(player){
  if(trPlayerStats && trPlayerStats[player.n]){
    return trPlayerStats[player.n];
  }
  return {
    pac: player.pac || 70,
    sho: player.sho || 70,
    pas: player.pas || 70,
    dri: player.dri || 70,
    def: player['def_'] !== undefined ? player['def_'] : (player.def || 50),
    phy: player.phy || 70,
    ovr: player.ovr || 70
  };
}

/* 
  Pick a scorer from a pool of player objects
  Weight = (shooting * 0.5 + dribbling * 0.3 + pace * 0.2) * fitness_factor * morale_multiplier
  Higher weight = more likely to score
*/
function pickWeightedPlayer(players, statKey){
  if(!players || players.length === 0) return 'Unknown';

  var weights = [];
  var total = 0;

  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);

    var weight;
    var def_ = stats.def!==undefined?stats.def:(p['def_']!==undefined?p['def_']:60);
    if(statKey === 'scorer'){
      // Strikers/attackers score more — Shooting carries most weight (Finishing proxy)
      weight = (stats.sho * 0.5 + stats.dri * 0.3 + stats.pac * 0.2);
    } else if(statKey === 'assister'){
      // Midfielders assist more — Passing carries most weight (Vision proxy)
      weight = (stats.pas * 0.5 + stats.dri * 0.3 + stats.sho * 0.2);
    } else if(statKey === 'card'){
      // Cards: weighted by Physical + tackling involvement (Defending+Physical),
      // not pure OVR — high-defending players make more challenges, hence more cards
      weight = (def_ * 0.5 + stats.phy * 0.5);
    } else {
      weight = stats.ovr;
    }

    // Fitness below 70 significantly hurts contribution
    var fitFactor = fitness >= 85 ? 1.0 : fitness >= 70 ? 0.85 : 0.65;
    weight = weight * fitFactor * morale;

    // Position weights — realistic distribution like real football
    // Strikers score most but midfielders, defenders, fullbacks all chip in
    if(statKey === 'scorer'){
      if(p.pos === 'ST' || p.pos === 'CF')       weight *= 1.35; // strikers score most
      else if(p.pos === 'LW' || p.pos === 'RW')  weight *= 1.15; // wingers score often
      else if(p.pos === 'CAM')                   weight *= 1.05; // attacking mids score
      else if(p.pos === 'CM' || p.pos === 'CDM') weight *= 0.75; // mids score sometimes
      else if(p.pos === 'LB' || p.pos === 'RB')  weight *= 0.55; // fullbacks score occasionally
      else if(p.pos === 'LWB'|| p.pos === 'RWB') weight *= 0.60; // wingbacks score occasionally
      else if(p.pos === 'CB')                    weight *= 0.40; // defenders score from set pieces
      else if(p.pos === 'GK')                    weight *= 0.02; // keeper scoring is very rare
    } else if(statKey === 'assister'){
      if(p.pos === 'CAM')                        weight *= 1.35; // attacking mids assist most
      else if(p.pos === 'CM')                    weight *= 1.20; // central mids assist a lot
      else if(p.pos === 'LW' || p.pos === 'RW')  weight *= 1.15; // wingers assist often
      else if(p.pos === 'LB' || p.pos === 'RB')  weight *= 1.05; // fullbacks cross and assist
      else if(p.pos === 'LWB'|| p.pos === 'RWB') weight *= 1.05;
      else if(p.pos === 'CDM')                   weight *= 0.80; // defensive mids assist sometimes
      else if(p.pos === 'ST' || p.pos === 'CF')  weight *= 0.70; // strikers can lay off
      else if(p.pos === 'CB')                    weight *= 0.35; // defenders rarely assist
      else if(p.pos === 'GK')                    weight *= 0.05; // keepers almost never assist
    }

    weights.push(Math.max(weight, 1)); // minimum weight of 1
    total += weights[i];
  }

  // Weighted random pick
  var rand = Math.random() * total;
  var cumulative = 0;
  for(var j=0;j<weights.length;j++){
    cumulative += weights[j];
    if(rand <= cumulative) return players[j].n.split(' ').slice(-1)[0];
  }
  return players[players.length-1].n.split(' ').slice(-1)[0];
}

/* ═══════════════════════════════════════
   MATCH OUTCOME CALCULATOR
   Team strength = avg of lineup stats
   weighted by fitness and morale
═══════════════════════════════════════ */

function calcTeamStrength(players, baseRating){
  if(!players || players.length === 0) return baseRating;
  var totalStrength = 0, count = 0;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats  = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var fitFactor = fitness >= 85 ? 1.0 : fitness >= 70 ? 0.9 : 0.75;
    totalStrength += stats.ovr * fitFactor * morale;
    count++;
  }
  return count > 0 ? totalStrength / count : baseRating;
}

/* ══════════════════════════════════════════════════════
   ATTACK / DEFENSE RATING SPLIT
   Weight reasoning (tunable):
   - Attack:  Shooting 0.35, Dribbling 0.25, Passing 0.25, Pace 0.15
     Shooting carries most weight since it directly converts
     chances to goals. Dribbling/Passing drive chance creation.
     Pace adds counter-attacking threat.
   - Defense: Defending 0.45, Physical 0.30, Pace 0.15, fitness-scaled
     Defending is the core actions (tackles/interceptions).
     Physical covers duels and aerial battles.
════════════════════════════════════════════════════════ */
function calcAttackRating(players, mentalityMult){
  if(!players || players.length === 0) return 70;
  var total = 0, count = 0;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats   = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var contribution =
      (stats.sho||70) * 0.35 +
      (stats.dri||70) * 0.25 +
      (stats.pas||70) * 0.25 +
      (stats.pac||70) * 0.15;
    var fitFactor = fitness >= 85 ? 1.0 : fitness >= 70 ? 0.9 : 0.75;
    contribution *= fitFactor * morale;
    total += contribution; count++;
  }
  var avg = count>0 ? total/count : 70;
  return avg * (mentalityMult||1.0);
}

function calcDefenseRating(players, mentalityMult){
  if(!players || players.length === 0) return 70;
  var total = 0, count = 0;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats   = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var def_ = stats.def!==undefined?stats.def:(p['def_']!==undefined?p['def_']:60);
    var contribution =
      def_            * 0.45 +
      (stats.phy||70) * 0.30 +
      (stats.pac||70) * 0.15 +
      70              * 0.10; // baseline aggression component (no dedicated stat field)
    var fitFactor = fitness >= 85 ? 1.0 : fitness >= 70 ? 0.9 : 0.75;
    contribution *= fitFactor * morale;
    total += contribution; count++;
  }
  var avg = count>0 ? total/count : 70;
  return avg * (mentalityMult||1.0);
}

/* ══════════════════════════════════════════════════════
   MENTALITY MULTIPLIERS
   Attacking mentality boosts attack output but weakens
   defense, and vice versa — creates a genuine tactical
   tradeoff rather than a free stat boost.
════════════════════════════════════════════════════════ */
function getMentalityMultipliers(mentality){
  if(mentality === 'defensive') return {atk:0.85, def:1.15};
  if(mentality === 'attacking') return {atk:1.18, def:0.82};
  return {atk:1.0, def:1.0}; // balanced
}

/* ══════════════════════════════════════════════════════
   EXPECTED GOALS (xG) — logistic-style curve
   Base 1.3 reflects real-world average goals/team/game.
   diff/60 scaling: a +30 attack-vs-defense gap → ~1.95x xG,
   a -30 gap → ~0.65x xG. Floor of 0.15 keeps defense from
   ever fully nullifying attack (always some chance).
════════════════════════════════════════════════════════ */
function calcExpectedGoals(attackRating, oppDefenseRating){
  var diff = attackRating - oppDefenseRating;
  var xg = 1.3 * (1 + diff/60);
  return Math.max(0.15, xg);
}

/* ══════════════════════════════════════════════════════
   POISSON GOAL SAMPLER
   Standard statistical model for football goal counts —
   weighted random, not uniform RNG. A 2.1 xG team usually
   scores 1-3 but can score 0 or 5; this is what makes
   results feel organic instead of formulaic.
════════════════════════════════════════════════════════ */
function samplePoissonGoals(xg){
  var L = xg, k = 0;
  var p = Math.exp(-L);
  var cumulative = p;
  var r = Math.random();
  while(r > cumulative && k < 8){
    k++;
    p *= L/k;
    cumulative += p;
  }
  return k;
}

/* ─── Open match flow ─── */
function openMatch(){
  if(!selClub) return;
  playClick();
  if(matchInterval){ clearInterval(matchInterval); matchInterval = null; }
  matchRunning = false;

  var clubs = LEAGUES[selLeague].clubs;
  var myIdx = 0;
  for(var i=0;i<clubs.length;i++){ if(clubs[i].name===selClub.name){ myIdx=i; break; } }

  var oppIdx = (myIdx + matchDay) % clubs.length;
  if(oppIdx === myIdx) oppIdx = (oppIdx + 1) % clubs.length;
  matchOpp = clubs[oppIdx];

  matchEvents = [];
  firstHalfEvents = [];
  secondHalfEvents = [];
  htHomeGoals=0; htAwayGoals=0; ftHomeGoals=0; ftAwayGoals=0;

  document.getElementById('pmDayLabel').textContent      = 'MATCHDAY ' + matchDay;
  document.getElementById('pmCompLabel').textContent     = selLeague.toUpperCase();
  document.getElementById('pmMatchdayBadge').textContent = 'Matchday ' + matchDay + ' \u2022 ' + selLeague;
  document.getElementById('pmComp').textContent          = selLeague;
  document.getElementById('pmStadium').textContent       = selClub.stadium + ' \u2022 Capacity 60,000+';
  document.getElementById('pmHomeName').textContent      = selClub.name;
  document.getElementById('pmAwayName').textContent      = matchOpp.name;
  document.getElementById('pmHomeOvr').textContent       = 'OVR ' + selClub.rating;
  document.getElementById('pmAwayOvr').textContent       = 'OVR ' + matchOpp.rating;

  document.getElementById('pmNextBtn').onclick = function(){ openLineupScreen(); };
  showScreen('preMatchScreen');
}

/* ─── Lineup screen ─── */
function openLineupScreen(){
  playClick();
  document.getElementById('luMatchLabel').textContent = selClub.name + ' vs ' + matchOpp.name;
  renderLuPitch();
  renderLuSubs();

  renderLuSubs();

  document.getElementById('luStartBtn').textContent = 'START MATCH \u25B6';
  document.getElementById('luStartBtn').onclick = function(){ simulateFirstHalf(); };
  showScreen('lineupScreen');
  // Init drag AFTER screen shown so elements exist in DOM
  setTimeout(function(){ initLuDrag(); }, 100);
}

/* ─── Render lineup screen subs — vertical scroll with Subs + Reserves ─── */
function renderLuSubs(){
  var luSubs = document.getElementById('luSubsRow');
  luSubs.innerHTML = '';

  var subs     = sqBench.slice(0, 7);
  var reserves = sqBench.slice(7);

  var subsHeader = document.createElement('div');
  subsHeader.className = 'bench-section-label';
  subsHeader.textContent = 'SUBSTITUTES';
  luSubs.appendChild(subsHeader);

  var subsGrid = document.createElement('div');
  subsGrid.className = 'bench-grid';
  subs.forEach(function(player, i){
    if(!player) return;
    (function(player, idx){
      var isInjured = trPlayerCondition && trPlayerCondition[player.n] && trPlayerCondition[player.n].injured;
      var el = document.createElement('div');
      el.className = 'sub-slot';
      el.setAttribute('data-bench', idx);
      el.innerHTML =
        '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':'')+'">'+player.ovr+'</div>'+
        '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="sub-pos-lbl">'+(isInjured?'INJ':player.pos)+'</div>';
      subsGrid.appendChild(el);
    })(player, i);
  });
  luSubs.appendChild(subsGrid);

  if(reserves.length > 0){
    var resHeader = document.createElement('div');
    resHeader.className = 'bench-section-label';
    resHeader.style.marginTop = '10px';
    resHeader.textContent = 'RESERVES';
    luSubs.appendChild(resHeader);

    var resGrid = document.createElement('div');
    resGrid.className = 'bench-grid';
    reserves.forEach(function(player, i){
      if(!player) return;
      (function(player, idx){
        var isInjured = trPlayerCondition && trPlayerCondition[player.n] && trPlayerCondition[player.n].injured;
        var el = document.createElement('div');
        el.className = 'sub-slot';
        el.setAttribute('data-bench', idx);
        el.innerHTML =
          '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':'')+'">'+player.ovr+'</div>'+
          '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
          '<div class="sub-pos-lbl">'+(isInjured?'INJ':player.pos)+'</div>';
        resGrid.appendChild(el);
      })(player, 7+i);
    });
    luSubs.appendChild(resGrid);
  }
}

/* ─── Re-render lineup pitch ─── */
function renderLuPitch(){
  var luPitch = document.getElementById('luPitch');
  luPitch.innerHTML = '';
  var fmn = FORMATIONS[currentFormation];
  fmn.rows.forEach(function(row){
    var rowEl = document.createElement('div');
    rowEl.className = 'pitch-row';
    row.forEach(function(sk){
      var pl = sqLineup[sk];
      var slot = document.createElement('div');
      slot.className = 'pitch-slot';
      slot.id = 'lu-slot-'+sk;
      slot.setAttribute('data-slot', sk);
      slot.innerHTML =
        '<div class="ps-rating" id="lu-rating-'+sk+'">'+(pl?pl.ovr:'--')+'</div>'+
        '<div class="ps-name" id="lu-name-'+sk+'">'+(pl?pl.n.split(' ').slice(-1)[0]:sk)+'</div>'+
        '<div class="ps-pos-lbl">'+sk.replace(/[0-9]/g,'')+'</div>';
      rowEl.appendChild(slot);
    });
    luPitch.appendChild(rowEl);
  });
}

/* ─── Drag and drop for LINEUP SCREEN ─── */
var luIsDragging = false;
var luDragSrc = null;
var luDragGhost = null;
var luHoldTimer = null;

function killLuGhost(){
  luIsDragging = false;
  clearTimeout(luHoldTimer);
  var ghosts = document.querySelectorAll('.drag-ghost');
  ghosts.forEach(function(g){ try{ document.body.removeChild(g); }catch(e){} });
  luDragGhost = null;
  if(luDragSrc && luDragSrc.el) luDragSrc.el.classList.remove('dragging');
  luDragSrc = null;
  document.querySelectorAll('#luPitch .drag-over, #luSubsRow .drag-over').forEach(function(e){
    e.classList.remove('drag-over','dragging');
  });
}

function initLuDrag(){
  killLuGhost();

  // Pitch slots
  document.querySelectorAll('#luPitch .pitch-slot').forEach(function(el){
    var sk = el.getAttribute('data-slot');
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var player = sqLineup[sk];
      if(!player) return;
      var sx = t.clientX, sy = t.clientY;
      luHoldTimer = setTimeout(function(){
        luBeginDrag('pitch', sk, player, el, sx, sy);
      }, 500);
    };
  });

  // Bench slots
  document.querySelectorAll('#luSubsRow .sub-slot').forEach(function(el){
    var idx = parseInt(el.getAttribute('data-bench'));
    if(isNaN(idx) || !sqBench[idx]) return;
    var player = sqBench[idx];
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var sx = t.clientX, sy = t.clientY;
      luHoldTimer = setTimeout(function(){
        luBeginDrag('bench', idx, player, el, sx, sy);
      }, 500);
    };
  });

  // Touch move
  var luPitch = document.getElementById('luPitch');
  var luSubs  = document.getElementById('luSubsRow');

  luPitch.ontouchmove = luSubs.ontouchmove = function(e){
    clearTimeout(luHoldTimer);
    if(!luIsDragging) return;
    e.preventDefault();
    var t = e.touches[0];
    if(luDragGhost){ luDragGhost.style.left = t.clientX+'px'; luDragGhost.style.top = t.clientY+'px'; }
    document.querySelectorAll('#luPitch .drag-over, #luSubsRow .drag-over').forEach(function(el){ el.classList.remove('drag-over'); });
    var hit = document.elementFromPoint(t.clientX, t.clientY);
    if(hit){
      // FIX: closest() doesn't support compound selectors on Android
      // Check simple class then verify parent manually
      var ps = hit.closest('.pitch-slot');
      var ss = hit.closest('.sub-slot');
      var luPitchEl = document.getElementById('luPitch');
      var luSubsEl  = document.getElementById('luSubsRow');
      if(ps && luPitchEl && luPitchEl.contains(ps) && ps !== luDragSrc.el) ps.classList.add('drag-over');
      if(ss && luSubsEl  && luSubsEl.contains(ss)  && ss !== luDragSrc.el) ss.classList.add('drag-over');
    }
  };

  luPitch.ontouchend = luSubs.ontouchend = function(e){
    clearTimeout(luHoldTimer);
    if(!luIsDragging){ killLuGhost(); return; }
    var t = e.changedTouches[0];
    var hit = document.elementFromPoint(t.clientX, t.clientY);
    if(hit && luDragSrc){
      var ps = hit.closest('.pitch-slot');
      var ss = hit.closest('.sub-slot');
      var luPitchEl = document.getElementById('luPitch');
      var luSubsEl  = document.getElementById('luSubsRow');
      // Only accept drops inside the correct containers
      if(ps && !luPitchEl.contains(ps)) ps = null;
      if(ss && !luSubsEl.contains(ss))  ss = null;
      if(ps && ps !== luDragSrc.el){
        var tk = ps.getAttribute('data-slot');
        if(tk) luDoSwap(luDragSrc.type, luDragSrc.key, 'pitch', tk);
      } else if(ss && ss !== luDragSrc.el){
        var ti = parseInt(ss.getAttribute('data-bench'));
        if(!isNaN(ti)) luDoSwap(luDragSrc.type, luDragSrc.key, 'bench', ti);
      }
    }
    killLuGhost();
  };

  luPitch.ontouchcancel = luSubs.ontouchcancel = function(){ clearTimeout(luHoldTimer); killLuGhost(); };
}

function luBeginDrag(type, key, player, el, x, y){
  killLuGhost();
  luIsDragging = true;
  luDragSrc = {type:type, key:key, player:player, el:el};
  el.classList.add('dragging');
  luDragGhost = document.createElement('div');
  luDragGhost.className = 'drag-ghost';
  luDragGhost.innerHTML = '<div class="dg-circle">'+player.ovr+'</div><div class="dg-name">'+player.n.split(' ').slice(-1)[0]+'</div>';
  luDragGhost.style.left = x+'px';
  luDragGhost.style.top  = y+'px';
  document.body.appendChild(luDragGhost);
  if(navigator.vibrate) navigator.vibrate(40);
}

function luDoSwap(st, sk, tt, tk){
  var sp = (st==='pitch') ? sqLineup[sk] : sqBench[sk];
  var tp = (tt==='pitch') ? sqLineup[tk] : sqBench[tk];
  if(st==='pitch' && tt==='pitch')      { sqLineup[sk]=tp; sqLineup[tk]=sp; }
  else if(st==='pitch' && tt==='bench') { sqLineup[sk]=tp||null; sqBench[tk]=sp; }
  else if(st==='bench' && tt==='pitch') { sqBench[sk]=tp||null; sqLineup[tk]=sp; }
  else                                  { sqBench[sk]=tp; sqBench[tk]=sp; }
  if(navigator.vibrate) navigator.vibrate([20,10,20]);
  renderLuPitch();
  renderLuSubs();
  initLuDrag();
}

/* ─── First half ─── */
function simulateFirstHalf(){
  playClick();

  // Build events AFTER lineup confirmed — sqLineup is fully set
  matchEvents = buildEvents(selClub, matchOpp);
  firstHalfEvents  = matchEvents.filter(function(e){ return e.m <= 45; });
  secondHalfEvents = matchEvents.filter(function(e){ return e.m > 45; });

  htHomeGoals = 0; htAwayGoals = 0;
  firstHalfEvents.forEach(function(e){
    if(e.t==='goal'){ if(e.h) htHomeGoals++; else htAwayGoals++; }
  });

  document.getElementById('htScore').textContent = htHomeGoals + ' - ' + htAwayGoals;
  document.getElementById('htHomeName').textContent = selClub.name;
  document.getElementById('htAwayName').textContent = matchOpp.name;
  document.getElementById('htMatchLabel').textContent = selClub.name + ' vs ' + matchOpp.name;

  document.getElementById('htLineupBtn').onclick = function(){ openLineupScreenHT(); };
  document.getElementById('htProceedBtn').onclick = function(){ simulateSecondHalf(); };
  showScreen('halftimeScreen');
}

function openLineupScreenHT(){
  playClick();
  openLineupScreen();
  document.getElementById('luStartBtn').textContent = 'PROCEED TO 2ND HALF \u25B6';
  document.getElementById('luStartBtn').onclick = function(){ simulateSecondHalf(); };
}

/* ─── Second half ─── */
function simulateSecondHalf(){
  playClick();
  ftHomeGoals = htHomeGoals; ftAwayGoals = htAwayGoals;
  secondHalfEvents.forEach(function(e){
    if(e.t==='goal'){ if(e.h) ftHomeGoals++; else ftAwayGoals++; }
  });
  showFulltime();
}

/* ─── Fulltime ─── */
function showFulltime(){
  document.getElementById('ftHomeName').textContent  = selClub.name;
  document.getElementById('ftAwayName').textContent  = matchOpp.name;
  document.getElementById('ftHomeScore').textContent = ftHomeGoals;
  document.getElementById('ftAwayScore').textContent = ftAwayGoals;

  var res = ftHomeGoals > ftAwayGoals ? 'VICTORY!' : ftHomeGoals === ftAwayGoals ? 'DRAW' : 'DEFEAT';
  var col = ftHomeGoals > ftAwayGoals ? '#10b981' : ftHomeGoals === ftAwayGoals ? '#f59e0b' : '#ef4444';
  var el = document.getElementById('ftResult');
  el.textContent = res; el.style.color = col;
  document.getElementById('ftHomeScore').style.color = col;

  var tl = document.getElementById('ftTimeline');
  tl.innerHTML = '';
  matchEvents.forEach(function(e){
    if(e.t === 'sub') return;
    var row = document.createElement('div');
    row.className = 'ft-timeline-row';

    var leftDiv   = document.createElement('div'); leftDiv.className  = 'ft-left-ev';
    var rightDiv  = document.createElement('div'); rightDiv.className = 'ft-right-ev';
    var centreDiv = document.createElement('div'); centreDiv.className = 'ft-centre-dot';

    var iconClass = e.t==='goal'?'ft-icon-goal':e.t==='yellow'?'ft-icon-yellow':e.t==='red'?'ft-icon-red':e.t==='injury'?'ft-icon-red':'ft-icon-sub';
    var iconChar  = e.t==='goal'?'G':e.t==='yellow'?'Y':e.t==='red'?'R':e.t==='injury'?'INJ':'SUB';

    var iconWrap = document.createElement('div');
    iconWrap.className = 'ft-ev-icon-wrap '+iconClass;
    iconWrap.textContent = iconChar;

    var nameEl = document.createElement('div'); nameEl.className = 'ft-ev-name'; nameEl.textContent = e.p;
    var minEl  = document.createElement('div'); minEl.className  = 'ft-ev-min';  minEl.textContent  = e.m+"'";

    // Injury extra label
    if(e.t === 'injury'){
      var injLbl = document.createElement('div');
      injLbl.style.cssText = 'font-size:9px;color:#ef4444;margin-top:1px;';
      injLbl.textContent = e.injuryType + ' · ' + e.injuryDays + ' days';
      nameEl.appendChild(injLbl);

      // Apply injury to trPlayerCondition
      if(e.fullName){
        if(!trPlayerCondition[e.fullName]){
          trPlayerCondition[e.fullName] = {fitness:60, morale:'Unhappy', moraleColor:'#f59e0b', injured:false, injuryType:null, injuryDaysLeft:0};
        }
        trPlayerCondition[e.fullName].injured       = true;
        trPlayerCondition[e.fullName].injuryType    = e.injuryType;
        trPlayerCondition[e.fullName].injuryDaysLeft = e.injuryDays;
        trPlayerCondition[e.fullName].fitness       = Math.max(0, (trPlayerCondition[e.fullName].fitness||85) - 40);
      }
    }

    // Add assist to goal events
    if(e.t === 'goal' && e.a){
      var assistEl = document.createElement('div');
      assistEl.style.cssText = 'font-size:9px;color:rgba(130,150,185,0.5);';
      assistEl.textContent = 'Assist: ' + e.a;
      if(e.h){
        leftDiv.appendChild(nameEl);
        leftDiv.appendChild(assistEl);
        leftDiv.appendChild(minEl);
        leftDiv.appendChild(iconWrap);
      } else {
        rightDiv.appendChild(iconWrap);
        rightDiv.appendChild(minEl);
        rightDiv.appendChild(nameEl);
        rightDiv.appendChild(assistEl);
      }
    } else {
      if(e.h){
        leftDiv.appendChild(nameEl);
        leftDiv.appendChild(minEl);
        leftDiv.appendChild(iconWrap);
      } else {
        rightDiv.appendChild(iconWrap);
        rightDiv.appendChild(minEl);
        rightDiv.appendChild(nameEl);
      }
    }

    row.appendChild(leftDiv);
    row.appendChild(centreDiv);
    row.appendChild(rightDiv);
    tl.appendChild(row);
  });

  if(matchEvents.filter(function(e){return e.t!=='sub';}).length===0){
    var ph = document.createElement('div');
    ph.style.cssText='text-align:center;color:rgba(130,150,185,0.3);font-size:11px;padding:24px;';
    ph.textContent = '0 - 0 No events this match';
    tl.appendChild(ph);
  }

  updateTableAfterMatch(ftHomeGoals, ftAwayGoals);

  var r = ftHomeGoals>ftAwayGoals?'W':ftHomeGoals===ftAwayGoals?'D':'L';
  trPoints += r==='W'?20:r==='D'?10:5;

  /* ═══ PLAYER RATINGS + MOTM ═══ */
  var ratings = calcPlayerRatings(r);
  showRatingsAndMOTM(ratings);

  /* ═══ PLAYER GROWTH & DECLINE + AI TRANSFERS ═══ */
  if(typeof applyPlayerGrowthAfterMatch==='function') applyPlayerGrowthAfterMatch();
  if(typeof simulateAITransferInterest==='function')  simulateAITransferInterest();
  if(typeof simulateAISignings==='function')          simulateAISignings();

  matchDay++;
  updateNextMatchDisplay();

  document.getElementById('ftNextBtn').onclick = function(){ openMatch(); };
  switchFtTab('timeline');
  showScreen('fulltimeScreen');
}

/* ─── Calculate ratings for every lineup player ─── */
/* ══════════════════════════════════════════════════════
   PLAYER PERFORMANCE RATING
   1-10 rating derived from stat-weighted contribution
   RELATIVE TO POSITION — a CB is judged on defending
   contributions, a striker on goal threat, etc.
   Formula: base (position floor) + team result swing
            + stat-quality floor + fitness modifier
            + goal/assist bonuses + small variance
   This mirrors how real match ratings work: a CB who
   keeps a clean sheet rates well even with 0 goals,
   while a striker is judged mostly on goal threat.
════════════════════════════════════════════════════════ */
function calcPlayerRatings(result){
  var ratings = [];
  var slotKeys = Object.keys(sqLineup);

  var goalMap = {}, assistMap = {};
  matchEvents.forEach(function(e){
    if(e.t === 'goal' && e.h){
      goalMap[e.p]   = (goalMap[e.p]   || 0) + 1;
      if(e.a) assistMap[e.a] = (assistMap[e.a] || 0) + 1;
    }
  });

  slotKeys.forEach(function(sk){
    var pl = sqLineup[sk];
    if(!pl) return;
    var shortName = pl.n.split(' ').slice(-1)[0];
    var stats = (trPlayerStats && trPlayerStats[pl.n]) ? trPlayerStats[pl.n] : pl;
    var cond  = (trPlayerCondition && trPlayerCondition[pl.n]) ? trPlayerCondition[pl.n] : null;
    var fitness = cond ? cond.fitness : 85;
    var def_ = stats.def!==undefined ? stats.def : (pl['def_']!==undefined?pl['def_']:60);

    /* ── Position-relative base rating ──
       Weight reasoning: each position is judged on the
       attribute(s) that actually matter for that role,
       not a generic average. Clean sheets matter most
       for GK/CB; chance creation for mids; goal threat
       for attackers. */
    var base;
    if(pl.pos === 'GK'){
      base = ftAwayGoals === 0 ? 7.6 : ftAwayGoals === 1 ? 6.6 : ftAwayGoals === 2 ? 5.9 : 5.3;
      base += (stats.def_||def_||60)/300; // shot-stopping proxy
    } else if(pl.pos === 'CB'){
      base = ftAwayGoals === 0 ? 7.3 : ftAwayGoals <= 1 ? 6.7 : ftAwayGoals <= 2 ? 6.1 : 5.5;
      base += (def_-60)*0.012 + ((stats.phy||70)-60)*0.006;
    } else if(pl.pos==='LB'||pl.pos==='RB'||pl.pos==='LWB'||pl.pos==='RWB'){
      base = 6.3 + (def_-60)*0.008 + ((stats.pac||70)-60)*0.010 + ((stats.pas||70)-60)*0.006;
    } else if(pl.pos === 'CDM'){
      base = 6.2 + (def_-60)*0.014 + ((stats.pas||70)-60)*0.006;
    } else if(pl.pos === 'CM'){
      base = 6.3 + ((stats.pas||70)-60)*0.014 + ((stats.dri||70)-60)*0.007;
    } else if(pl.pos === 'CAM'){
      base = 6.3 + ((stats.dri||70)-60)*0.013 + ((stats.pas||70)-60)*0.009;
    } else if(pl.pos==='LW'||pl.pos==='RW'){
      base = 6.2 + ((stats.dri||70)-60)*0.011 + ((stats.pac||70)-60)*0.009;
    } else {
      // ST, CF — judged primarily on shooting threat
      base = 6.1 + ((stats.sho||70)-60)*0.015 + ((stats.dri||70)-60)*0.007;
    }

    /* Team result swing — bigger margins move the needle more */
    var goalDiff = ftHomeGoals - ftAwayGoals;
    var resultBonus = result==='W' ? (0.3 + Math.min(Math.abs(goalDiff)*0.08, 0.4))
                    : result==='D' ? 0
                    : -(0.3 + Math.min(Math.abs(goalDiff)*0.08, 0.4));
    base += resultBonus;

    /* High-OVR players have a higher rating floor — consistency */
    base += ((stats.ovr||70) - 70) * 0.018;

    /* Fitness modifier — tired players make more errors */
    if(fitness < 60)      base -= 0.8;
    else if(fitness < 75) base -= 0.35;
    else if(fitness >= 92) base += 0.15;

    /* Goal/assist bonuses */
    var goals   = goalMap[shortName]   || 0;
    var assists = assistMap[shortName] || 0;
    base += goals * 1.3;
    base += assists * 0.8;

    /* Small organic variance ±0.25 — real ratings aren't perfectly predictable */
    base += (Math.random() * 0.5) - 0.25;

    var rating = Math.round(Math.max(4.0, Math.min(10.0, base)) * 10) / 10;

    ratings.push({
      name: shortName,
      fullName: pl.n,
      pos: pl.pos,
      rating: rating,
      goals: goals,
      assists: assists
    });
  });

  ratings.sort(function(a,b){ return b.rating - a.rating; });
  return ratings;
}

/* ─── Render ratings and MOTM on fulltime screen ─── */
function showRatingsAndMOTM(ratings){
  if(!ratings || ratings.length === 0) return;

  var motm = ratings[0];

  // MOTM card
  var motmEl = document.getElementById('ftMOTM');
  if(motmEl){
    var ratingColor = motm.rating >= 8.5 ? '#f59e0b' : motm.rating >= 7.5 ? '#10b981' : '#60a5fa';
    motmEl.innerHTML =
      '<div style="font-size:9px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:'+ratingColor+';margin-bottom:6px;">MAN OF THE MATCH</div>'+
      '<div style="display:flex;align-items:center;gap:10px;">'+
        '<div style="width:46px;height:46px;border-radius:50%;background:linear-gradient(135deg,rgba(59,130,246,0.2),rgba(96,165,250,0.1));border:2px solid '+ratingColor+';display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+ratingColor+';">'+motm.rating.toFixed(1)+'</div>'+
        '<div>'+
          '<div style="font-size:14px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#eef2ff;">'+motm.name+'</div>'+
          '<div style="font-size:10px;color:rgba(130,150,185,0.6);margin-top:1px;">'+motm.pos+
            (motm.goals > 0 ? ' &middot; G '+motm.goals : '')+
            (motm.assists > 0 ? ' &middot; A '+motm.assists : '')+
          '</div>'+
        '</div>'+
      '</div>';
    motmEl.style.display = 'block';
  }

  // Ratings list
  var ratingsList = document.getElementById('ftRatingsList');
  if(!ratingsList) return;
  ratingsList.innerHTML = '';

  ratings.forEach(function(p){
    var rc = p.rating >= 8.5 ? '#f59e0b' : p.rating >= 7.5 ? '#10b981' : p.rating >= 6.5 ? '#60a5fa' : p.rating >= 5.5 ? 'rgba(180,200,235,0.6)' : '#ef4444';
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:5px 0;';
    row.innerHTML =
      '<div style="display:flex;align-items:center;gap:7px;flex:1;min-width:0;">'+
        '<div style="font-size:9px;color:rgba(130,150,185,0.4);width:28px;flex-shrink:0;">'+p.pos+'</div>'+
        '<div style="font-size:12px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+p.name+'</div>'+
        
        
      '</div>'+
      '<div style="font-size:14px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+rc+';flex-shrink:0;">'+p.rating.toFixed(1)+'</div>';
    ratingsList.appendChild(row);
  });
}

/* ═══════════════════════════════════════
   BUILD EVENTS
   Everything weighted — nothing random
═══════════════════════════════════════ */
function buildEvents(home, away){

  /* ── Home team players from actual lineup ── */
  var homePlayers = [];
  var slotKeys = Object.keys(sqLineup);
  for(var i=0;i<slotKeys.length;i++){
    if(sqLineup[slotKeys[i]]) homePlayers.push(sqLineup[slotKeys[i]]);
  }
  if(homePlayers.length === 0) homePlayers = getClubPlayers_engine(home.name);

  /* ── Away team players from PLAYERS data ── */
  var awayPlayers = getClubPlayers_engine(away.name);

  /* ── Fallback names if no player data ── */
  var homeNamesFallback = homePlayers.length > 0
    ? homePlayers.map(function(p){ return p.n.split(' ').slice(-1)[0]; })
    : ['Silva','Kane','Salah','Bruno','Rashford'];
  var awayNamesFallback = awayPlayers.length > 0
    ? awayPlayers.map(function(p){ return p.n.split(' ').slice(-1)[0]; })
    : ['Costa','Ramos','Torres','Mbappe','Vinicius'];

  /* ══════════════════════════════════════════════════════
     CORE MATCH ALGORITHM — attack vs defense xG model
     1. Split each team into attack rating and defense rating
        (separate weighted formulas, see calcAttackRating /
        calcDefenseRating above)
     2. Apply tactical mentality multipliers (defensive/
        balanced/attacking) — attacking boosts your attack
        but weakens your defense, and vice versa
     3. Convert attack-vs-opponent-defense gap into xG using
        a dampened curve, with home advantage applied to xG
     4. Sample actual goals from a true Poisson distribution
        — weighted random, not uniform RNG, so a 2.1 xG team
        usually scores 1-3 but the occasional 0 or 5 keeps
        results feeling organic instead of formulaic
  ══════════════════════════════════════════════════════ */
  var homeMentality = (typeof currentMentality !== 'undefined') ? currentMentality : 'balanced';
  var awayMentality  = 'balanced'; // AI opponent — could be tied to club identity later

  var homeMult = getMentalityMultipliers ? getMentalityMultipliers(homeMentality) : {atk:1,def:1};
  var awayMult = getMentalityMultipliers ? getMentalityMultipliers(awayMentality) : {atk:1,def:1};

  var homeAttack  = calcAttackRating(homePlayers, homeMult.atk);
  var homeDefense = calcDefenseRating(homePlayers, homeMult.def);
  var awayAttack  = calcAttackRating(awayPlayers, awayMult.atk);
  var awayDefense = calcDefenseRating(awayPlayers, awayMult.def);

  var homeXg = calcExpectedGoals(homeAttack, awayDefense) * 1.04; // home advantage ~+4%
  var awayXg = calcExpectedGoals(awayAttack, homeDefense);

  var hG = samplePoissonGoals(homeXg);
  var aG = samplePoissonGoals(awayXg);
  hG = Math.max(0, Math.min(hG, 7));
  aG = Math.max(0, Math.min(aG, 7));

  // Kept for compatibility with any other code referencing strength
  var homeStrength = calcTeamStrength(homePlayers, home.rating);
  var awayStrength = calcTeamStrength(awayPlayers, away.rating);

  var ev = [];

  /* ── Generate goal events with weighted scorers and assisters ── */
  for(var g=0;g<hG;g++){
    var scorer  = homePlayers.length > 0 ? pickWeightedPlayer(homePlayers, 'scorer')   : homeNamesFallback[Math.floor(Math.random()*homeNamesFallback.length)];
    var assister = homePlayers.length > 0 ? pickWeightedPlayer(homePlayers, 'assister') : null;
    // Don't credit same player as scorer and assister
    if(assister === scorer && homePlayers.length > 1){
      assister = pickWeightedPlayer(homePlayers, 'assister');
    }
    // Occasionally no assist (solo goal)
    if(Math.random() < 0.2) assister = null;
    ev.push({m:5+Math.floor(Math.random()*84), t:'goal', h:true, p:scorer, a:assister});
  }

  for(var ag=0;ag<aG;ag++){
    var scorer   = awayPlayers.length > 0 ? pickWeightedPlayer(awayPlayers, 'scorer')   : awayNamesFallback[Math.floor(Math.random()*awayNamesFallback.length)];
    var assister = awayPlayers.length > 0 ? pickWeightedPlayer(awayPlayers, 'assister') : null;
    if(assister === scorer && awayPlayers.length > 1){
      assister = pickWeightedPlayer(awayPlayers, 'assister');
    }
    if(Math.random() < 0.2) assister = null;
    ev.push({m:5+Math.floor(Math.random()*84), t:'goal', h:false, p:scorer, a:assister});
  }

  /* ── Yellow cards — weighted by physical stat (high PHY = more tackles = more cards) ── */
  var numYellows = Math.floor(Math.random() * 4); // 0-3 yellows
  for(var y=0;y<numYellows;y++){
    var isHome = Math.random() > 0.5;
    var pool   = isHome ? homePlayers : awayPlayers;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    var carded = pool.length > 0 ? pickWeightedPlayer(pool, 'card') : names[Math.floor(Math.random()*names.length)];
    ev.push({m:10+Math.floor(Math.random()*75), t:'yellow', h:isHome, p:carded});
  }

  /* ── Red card — rare (7% chance) ── */
  if(Math.random() < 0.07){
    var isHome = Math.random() > 0.5;
    var pool   = isHome ? homePlayers : awayPlayers;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    var carded = pool.length > 0 ? pickWeightedPlayer(pool, 'card') : names[Math.floor(Math.random()*names.length)];
    ev.push({m:20+Math.floor(Math.random()*60), t:'red', h:isHome, p:carded});
  }

  /* ── Substitutions ── */
  var numSubs = 2 + Math.floor(Math.random() * 3);
  for(var s=0;s<numSubs;s++){
    var isHome = Math.random() > 0.5;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    ev.push({m:55+Math.floor(Math.random()*30), t:'sub', h:isHome,
      p:names[Math.floor(Math.random()*names.length)]});
  }

  /* ══════════════════════════════════════════════════════
     INJURY PROBABILITY MODEL
     Per-player risk, NOT a flat coin flip. Each player's
     individual injury chance is computed from:
     - Fitness (primary driver): tired players break down
     - Physical stat (inverse): higher PHY = more durable
     - Age: 30+ players carry 50% more risk, U22s 40% less
     - Position: ST/winger get muscle strains, CB/GK get
       contact injuries (different injury pools)
     Only 1 injury max per match — matches real frequency
     (top-flight teams average roughly 1 injury every 2-3
     games across a 20+ man squad).
  ══════════════════════════════════════════════════════ */
  var injuryTypesMuscle = [
    {type:'Muscle Strain',  days:7},  {type:'Thigh Strain', days:12},
    {type:'Calf Injury',    days:8},  {type:'Groin Pull',   days:9},
    {type:'Hamstring',      days:14}
  ];
  var injuryTypesContact = [
    {type:'Ankle Sprain',   days:10}, {type:'Knee Bruise',  days:5},
    {type:'Fractured Rib',  days:21}, {type:'Broken Ankle', days:56},
    {type:'Concussion',     days:7}
  ];
  var injuryTypesSerious = [
    {type:'Knee Ligament',  days:56}, {type:'Stress Fracture', days:42},
    {type:'Torn Hamstring', days:35}
  ];

  var injCandidates = [];
  for(var ip=0; ip<homePlayers.length; ip++){
    var hpp = homePlayers[ip];
    var hStats = getPlayerStats(hpp);
    var hFit = getPlayerFitness(hpp.n);
    var hAge = hpp.age || 26;
    var hPhy = hStats.phy || 70;

    // Base risk from fitness (primary driver)
    var risk = 0;
    if(hFit < 60)       risk = 0.30;
    else if(hFit < 75)  risk = 0.15;
    else if(hFit < 85)  risk = 0.06;
    else                risk = 0.02;

    // Physical stat — durability factor (inverse relationship)
    // PHY 90 reduces risk by ~25%, PHY 50 increases it by ~25%
    risk *= (1.5 - hPhy/100);

    // Age modifier
    if(hAge >= 32) risk *= 1.5;
    else if(hAge <= 22) risk *= 0.6;

    // Position modifier — attackers/wide players sprint more (muscle risk),
    // defenders/GK take more contact (different injury pool, similar overall rate)
    if(hpp.pos==='ST'||hpp.pos==='CF'||hpp.pos==='LW'||hpp.pos==='RW') risk *= 1.2;
    if(hpp.pos==='CB'||hpp.pos==='GK') risk *= 0.7;

    if(Math.random() < risk){
      injCandidates.push({player:hpp, age:hAge, pos:hpp.pos});
    }
  }

  if(injCandidates.length > 0){
    var inj_victim = injCandidates[0].player;
    var inj_age    = injCandidates[0].age;
    var inj_pos    = injCandidates[0].pos;
    var inj_pool;
    var sevRoll = Math.random();
    if(sevRoll < 0.05){
      inj_pool = injuryTypesSerious; // 5% chance of a serious long-term injury
    } else if(inj_pos==='CB'||inj_pos==='CDM'||inj_pos==='GK'){
      inj_pool = injuryTypesContact;
    } else {
      inj_pool = injuryTypesMuscle;
    }
    var inj_pick = inj_pool[Math.floor(Math.random()*inj_pool.length)];
    // Age 32+ takes 30% longer to recover
    var inj_days = inj_age >= 32 ? Math.round(inj_pick.days * 1.3) : inj_pick.days;
    ev.push({
      m: 5 + Math.floor(Math.random() * 85),
      t: 'injury',
      h: true,
      p: inj_victim.n.split(' ').slice(-1)[0],
      fullName: inj_victim.n,
      injuryType: inj_pick.type,
      injuryDays: inj_days
    });
  }

  ev.sort(function(a,b){ return a.m - b.m; });
  return ev;
}

function exitMatch(){
  if(matchInterval){ clearInterval(matchInterval); matchInterval=null; }
  matchRunning = false;
  showScreen('homeScreen');
}

/* ─── Fulltime tab switcher ─── */
function switchFtTab(tab){
  var tlBtn  = document.getElementById('ftTabTimelineBtn');
  var rtBtn  = document.getElementById('ftTabRatingsBtn');
  var tlPane = document.getElementById('ftTabTimeline');
  var rtPane = document.getElementById('ftTabRatings');
  if(!tlPane || !rtPane) return;
  if(tab === 'timeline'){
    tlPane.style.display = 'flex';
    rtPane.style.display = 'none';
    if(tlBtn) tlBtn.style.color = '#c8d6f0';
    if(rtBtn) rtBtn.style.color = 'rgba(160,175,205,0.4)';
  } else {
    tlPane.style.display = 'none';
    rtPane.style.display = 'block';
    if(rtBtn) rtBtn.style.color = '#c8d6f0';
    if(tlBtn) tlBtn.style.color = 'rgba(160,175,205,0.4)';
  }
}
