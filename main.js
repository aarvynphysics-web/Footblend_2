/* ═══════════════════════════════════════
   main.js — Core App, Navigation, Home
   Footblend Manager
═══════════════════════════════════════ */

/* ─── Budget helper: data.js stores "250M" strings, not numbers ─── */
function parseBudgetStr(val){
  if(typeof val==='number') return val;
  if(typeof val!=='string') return 0;
  var v=val.trim().toUpperCase();
  if(v.endsWith('B')) return parseFloat(v)*1000000000;
  if(v.endsWith('M')) return parseFloat(v)*1000000;
  if(v.endsWith('K')) return parseFloat(v)*1000;
  return parseFloat(v)||0;
}
function formatBudgetDisplay(val){
  var n=parseBudgetStr(val);
  if(isNaN(n)||n===0) return (val||'--');
  if(n>=1000000000) return 'EUR '+(n/1000000000).toFixed(1)+'B';
  if(n>=1000000)    return 'EUR '+(n/1000000).toFixed(0)+'M';
  if(n>=1000)       return 'EUR '+(n/1000).toFixed(0)+'K';
  return 'EUR '+n;
}

/* ─── Global state ─── */
var selLeague = null;
var selClub   = null;
var lcardEls  = {};

/* ─── Screen transitions ─── */
function showScreen(id){
  clearTimeout(holdTimer);
  killGhost();
  var next = document.getElementById(id);
  document.querySelectorAll('.screen').forEach(function(s){
    if(s.classList.contains('active') && s!==next){
      s.classList.add('exit');
      setTimeout(function(){s.classList.remove('active');s.classList.remove('exit');},350);
    }
  });
  setTimeout(function(){
    next.style.display='flex';
    next.offsetHeight;
    next.classList.add('active');
  },60);
}

/* ─── Click sound ─── */
function playClick(){
  try{
    var a=new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3");
    a.volume=0.1; a.play().catch(function(){});
  }catch(e){}
}

/* ─── Toast notification ─── */
var toastTimer = null;
function showToast(msg){
  var t = document.getElementById('toast');
  if(!t){
    t = document.createElement('div');
    t.id = 'toast';
    t.style.cssText = 'position:fixed;bottom:55px;left:50%;transform:translateX(-50%) translateY(10px);background:rgba(15,20,32,0.95);border:1px solid rgba(59,130,246,0.3);color:#eef2ff;font-size:12px;font-weight:700;letter-spacing:1px;padding:8px 18px;border-radius:10px;z-index:9999;opacity:0;transition:opacity .25s,transform .25s;backdrop-filter:blur(10px);pointer-events:none;white-space:nowrap;';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  t.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){
    t.style.opacity = '0';
    t.style.transform = 'translateX(-50%) translateY(10px)';
  },2200);
}

/* ─── Loading bar ─── */
var loadMsgs = ['Initialising...','Loading squads...','Building tactics...','Almost ready...'];
function runLoader(cb){
  var fill   = document.getElementById('loadFill');
  var status = document.getElementById('loadStatus');
  var pct=0, step=0;
  fill.style.width='0%';
  var iv = setInterval(function(){
    pct += Math.random()*10+5;
    if(pct>=100){ pct=100; clearInterval(iv); setTimeout(cb,250); }
    fill.style.width = pct+'%';
    status.textContent = loadMsgs[Math.min(step,loadMsgs.length-1)];
    if(pct>25*step) step++;
  },90);
}

/* ─── Start screen ─── */
document.getElementById('startScreen').addEventListener('click',function(){
  showScreen('loadingScreen');
  runLoader(function(){ buildLeagues(); showScreen('leagueScreen'); });
});

/* ═══════════════════════════════════════
   LEAGUE SELECT
═══════════════════════════════════════ */

function buildLeagues(){
  var list = document.getElementById('leagueList');
  list.innerHTML = ''; lcardEls = {}; selLeague = null;
  document.getElementById('leagueNextBtn').classList.remove('show');
  for(var lname in LEAGUES){
    (function(name){
      var L = LEAGUES[name];
      var el = document.createElement('div');
      el.className = 'lcard';
      el.innerHTML =
        '<div class="lc-row1"><div class="lc-flag">'+L.flag+'</div><div class="lc-name">'+name+'</div></div>'+
        '<div class="lc-meta"><span><span class="lc-dot"></span>'+L.country+'</span><span>&#9917; '+L.clubs.length+' clubs</span></div>';
      el.addEventListener('click',function(){pickLeague(name,el);});
      lcardEls[name] = el;
      list.appendChild(el);
    })(lname);
  }
}

function pickLeague(name, el){
  Object.keys(lcardEls).forEach(function(k){lcardEls[k].classList.remove('sel');});
  el.classList.add('sel'); selLeague = name;
  var L = LEAGUES[name];
  document.getElementById('lpFlag').innerHTML  = L.flag;
  document.getElementById('lpName').textContent   = name;
  document.getElementById('lpClubs').textContent  = L.clubs.length+' clubs - '+L.country;
  document.getElementById('leagueNextBtn').classList.add('show');
  playClick();
}

function confirmLeague(){
  if(!selLeague) return;
  playClick();
  buildClubs(selLeague);
  showScreen('clubScreen');
}

/* ═══════════════════════════════════════
   CLUB SELECT
═══════════════════════════════════════ */

function buildClubs(lname){
  var L = LEAGUES[lname];
  document.getElementById('csLeagueName').textContent = '&#9917; '+lname;
  document.getElementById('ciEmpty').style.display = 'flex';
  document.getElementById('ciCard').classList.remove('show');
  document.getElementById('clubConfirmBtn').classList.remove('show');
  selClub = null;
  var list = document.getElementById('clubList');
  list.innerHTML = '';
  L.clubs.forEach(function(club){
    var tab = document.createElement('div');
    tab.className = 'ctab';
    tab.innerHTML = '<div class="ct-name">'+club.name+'</div><div class="ct-rat">&#11088; '+club.rating+'</div>';
    tab.addEventListener('click',function(){pickClub(club,lname,tab);});
    list.appendChild(tab);
  });
}

function pickClub(club, lname, tabEl){
  document.querySelectorAll('.ctab').forEach(function(t){t.classList.remove('active');});
  tabEl.classList.add('active'); selClub = club; playClick();
  document.getElementById('ciEmpty').style.display = 'none';
  document.getElementById('ciCard').classList.add('show');
  document.getElementById('ciLeague').textContent  = lname;
  document.getElementById('ciName').textContent    = club.name;
  document.getElementById('ciRating').textContent  = club.rating;
  document.getElementById('ciStadium').textContent = club.stadium;
  document.getElementById('ciBudget').textContent  = formatBudgetDisplay(club.budget);
  document.getElementById('ciBudgetBar').style.width = (club.bval||50)+'%';
  document.getElementById('clubConfirmBtn').classList.add('show');
}

function confirmClub(){
  if(!selClub) return;
  playClick();
  loadHome();
}

/* ═══════════════════════════════════════
   HOME SCREEN
═══════════════════════════════════════ */

function loadHome(){
  // Reset table and re-init fresh for this career
  leagueTable = {};
  leagueTableInitDone = false;
  matchDay = 1;

  // Pre-populate sqLineup so match engine has players immediately
  var clubPlayers = getClubPlayers(selClub.name);
  clubPlayers.sort(function(a,b){ return b.ovr - a.ovr; });
  fillLineup(clubPlayers);

  // Init league table NOW so all clubs exist before first match runs
  initLeagueTable();

  document.getElementById('hClubName').textContent   = selClub.name;
  document.getElementById('hLeagueName').textContent = selLeague+' - '+LEAGUES[selLeague].country;
  // FIX: budget is stored as "250M" string in data.js — parse before displaying
  document.getElementById('hBudget').textContent     = formatBudgetDisplay(selClub.budget);
  document.getElementById('hOvr').textContent        = selClub.rating;
  document.getElementById('hOvrBig').textContent     = selClub.rating;
  updateNextMatchDisplay();
  showScreen('homeScreen');
}

function updateNextMatchDisplay(){
  var clubs = LEAGUES[selLeague].clubs;
  var myIdx = 0;
  for(var i=0;i<clubs.length;i++){ if(clubs[i].name===selClub.name){myIdx=i;break;} }
  var oppIdx = (myIdx+matchDay) % clubs.length;
  var opp = clubs[oppIdx];
  document.getElementById('hNextMatchTitle').textContent = selClub.name+' vs '+opp.name;
  document.getElementById('hNextMatchSub').textContent   = selLeague+' - Matchday '+matchDay;
}

function homeTap(id){
  playClick();
  var soon = ['calendar'];
  if(soon.indexOf(id) > -1){ showToast('Coming soon!'); return; }
  if(id==='squad')    { buildSquadScreen();    showScreen('squadScreen');    return; }
  if(id==='training') { buildTrainingScreen(); showScreen('trainingScreen'); return; }
  if(id==='nextmatch'){ openMatch(); return; }
  if(id==='table')    { buildLeagueTable();    showScreen('leagueTableScreen'); return; }
  if(id==='transfers'){ openTransferScreen(); return; }
  if(id==='finances') { openFinancesScreen();  return; }
}

/* ════════════════════════════════════════════
   PLAYER GROWTH & POTENTIAL SYSTEM
   - Hidden potential generated per player
   - Young (≤23) → can grow toward potential
   - Peak (24–29) → stable or tiny growth
   - Declining (30+) → slow stat decay
   - Growth happens after each match
════════════════════════════════════════════ */
var playerPotentials = {}; // cache: playerName → potential OVR

/* Calculate potential once and cache it */
function getPlayerPotential(player){
  if(playerPotentials[player.n] !== undefined) return playerPotentials[player.n];

  var ovr = player.ovr || 70;
  var age = player.age || 25;
  var pot;

  if(age <= 17){
    // Wonderkids — huge ceiling
    pot = Math.min(99, ovr + 12 + Math.floor(Math.random()*8));
  } else if(age <= 19){
    pot = Math.min(99, ovr + 8  + Math.floor(Math.random()*7));
  } else if(age <= 21){
    pot = Math.min(99, ovr + 5  + Math.floor(Math.random()*6));
  } else if(age <= 23){
    pot = Math.min(99, ovr + 3  + Math.floor(Math.random()*5));
  } else if(age <= 26){
    // Peak years — potential ≈ current (tiny upside)
    pot = Math.min(99, ovr + 1  + Math.floor(Math.random()*3));
  } else if(age <= 29){
    // Mature — potential = current
    pot = ovr;
  } else if(age <= 32){
    // Starting to decline
    pot = Math.max(50, ovr - 1 - Math.floor(Math.random()*2));
  } else {
    // Veteran — decline faster
    pot = Math.max(50, ovr - 2 - Math.floor(Math.random()*3));
  }

  playerPotentials[player.n] = pot;
  return pot;
}

/* Apply match growth / decline to your squad players.
   Called automatically after each match. */
function applyPlayerGrowthAfterMatch(){
  if(!sqLineup || !sqBench) return;

  var allMyPlayers = [];
  var slotKeys = Object.keys(sqLineup);
  slotKeys.forEach(function(sk){ if(sqLineup[sk]) allMyPlayers.push(sqLineup[sk]); });
  sqBench.forEach(function(p){ if(p) allMyPlayers.push(p); });

  allMyPlayers.forEach(function(player){
    var pot = getPlayerPotential(player);
    var age = player.age || 25;
    var stats = (typeof trPlayerStats!=='undefined'&&trPlayerStats&&trPlayerStats[player.n])
               ? trPlayerStats[player.n]
               : null;

    // Work on the live stats object or the player directly
    var target = stats || player;
    var curOvr = target.ovr || player.ovr || 70;

    if(age <= 23 && curOvr < pot){
      // Young players: 30% chance of +1 OVR per match when below potential
      if(Math.random() < 0.30){
        if(stats) stats.ovr = Math.min(pot, curOvr + 1);
        else player.ovr = Math.min(pot, curOvr + 1);
        // Also bump a random key stat slightly
        var keys = ['pac','sho','pas','dri','phy'];
        var k = keys[Math.floor(Math.random()*keys.length)];
        if(stats) stats[k] = Math.min(99, (stats[k]||player[k]||70)+1);
        else if(player[k]) player[k] = Math.min(99, player[k]+1);
      }
    } else if(age >= 30 && curOvr > pot){
      // Older players: 15% chance of -1 OVR per match
      if(Math.random() < 0.15){
        if(stats) stats.ovr = Math.max(pot, curOvr - 1);
        else player.ovr = Math.max(pot, curOvr - 1);
      }
    }
    // Age 24–29: no automatic change — training handles it

    // Age birthday: once every ~38 matches simulate aging
    if(Math.random() < 0.026){ // ~1/38 chance per match = 1 per season
      player.age = (player.age||25) + 1;
      // Recalculate potential after aging
      delete playerPotentials[player.n];
      getPlayerPotential(player);
    }
  });
}

/* ═══════════════════════════════════════
   PLAYER INFO SCREEN
   Separate full screen, centered card
   Slide: Info pane ↔ Stats pane
   Shows potential bar prominently
═══════════════════════════════════════ */
var piCurrentPlayer = null;

function openPlayerInfo(player){
  if(!player){ showToast('No player selected!'); return; }
  piCurrentPlayer = player;

  var c = (typeof trPlayerCondition!=='undefined'&&trPlayerCondition&&trPlayerCondition[player.n])?trPlayerCondition[player.n]:null;
  var s = (typeof trPlayerStats!=='undefined'&&trPlayerStats&&trPlayerStats[player.n])?trPlayerStats[player.n]:null;

  var fitness     = c?c.fitness:(75+Math.floor(Math.random()*20));
  var morale      = c?(c.morale||'Good'):'Good';
  var moraleColor = c?(c.moraleColor||'#0ea872'):'#0ea872';
  var isInjured   = c&&c.injured;
  var fitCol      = fitness>=85?'#0ea872':fitness>=65?'#e8a020':'#e84040';

  // Use live trained stats if available, otherwise base player stats
  var pac = (s&&s.pac)||player.pac||0;
  var sho = (s&&s.sho)||player.sho||0;
  var pas = (s&&s.pas)||player.pas||0;
  var dri = (s&&s.dri)||player.dri||0;
  var def = (s&&s.def)||(player['def_']!==undefined?player['def_']:(player.def||0));
  var phy = (s&&s.phy)||player.phy||0;
  var ovr = (s&&s.ovr)||player.ovr||0;

  var pot = getPlayerPotential(player);

  var mv  = (typeof calcMarketValue==='function')  ? calcMarketValue(player)        : 0;
  var rc  = (typeof calcReleaseClause==='function') ? calcReleaseClause(player, mv) : 0;
  var fmv = (typeof formatVal==='function')         ? formatVal(mv)                 : '--';
  var frc = (typeof formatVal==='function')         ? formatVal(rc)                 : '--';

  /* ── Hero ── */
  document.getElementById('piOvr').textContent   = ovr;
  document.getElementById('piName').textContent  = player.n;
  document.getElementById('piPos').textContent   = player.pos;
  document.getElementById('piClub').textContent  = (player.tm||'Free Agent')+' · Age '+(player.age||'--');

  /* ── Injury ── */
  var injEl = document.getElementById('piInjuryBanner');
  if(isInjured && c){
    injEl.textContent   = (c.injuryType||'Injured')+' &middot; '+(c.injuryDaysLeft||'?')+'d remaining';
    injEl.style.display = 'block';
  } else {
    injEl.style.display = 'none';
  }

  /* ── Potential bar ── */
  var potPct    = Math.round((pot / 99) * 100);
  var ovrPct    = Math.round((ovr / 99) * 100);
  var potDiff   = pot - ovr;
  var potColor  = potDiff > 5  ? '#0ea872'    // high potential
                : potDiff > 0  ? '#e8a020'    // small upside
                : potDiff === 0? '#c8d6f0'    // peak
                               : '#e84040';   // declining
  var potLabel  = potDiff > 5  ? 'High Potential'
                : potDiff > 0  ? 'Room to Grow'
                : potDiff === 0? 'At Peak'
                               : 'In Decline';
  var potHTML =
    '<div class="pi-section-title">Potential</div>'+
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">'+
      '<div style="font-size:18px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+potColor+';">'+pot+'</div>'+
      '<div style="flex:1;">'+
        '<div style="height:5px;background:rgba(255,255,255,0.05);border-radius:3px;overflow:hidden;position:relative;">'+
          '<div style="position:absolute;height:100%;width:'+ovrPct+'%;background:#c8d6f0;border-radius:3px;"></div>'+
          (pot>ovr?'<div style="position:absolute;height:100%;left:'+ovrPct+'%;width:'+(potPct-ovrPct)+'%;background:'+potColor+';opacity:0.4;border-radius:3px;"></div>':'')+
        '</div>'+
      '</div>'+
      '<div style="font-size:8px;color:'+potColor+';font-weight:700;white-space:nowrap;">'+potLabel+'</div>'+
    '</div>';

  /* ── Form dots ── */
  var formDots = '<div class="pi-form-dots">';
  for(var i=0;i<5;i++){
    var r=Math.random(), res=r<0.5?'W':r<0.75?'D':'L';
    var col=res==='W'?'#0ea872':res==='D'?'#e8a020':'#e84040';
    formDots+='<div style="width:15px;height:15px;border-radius:50%;background:'+col+';display:flex;align-items:center;justify-content:center;font-size:7px;font-weight:900;color:#fff;">'+res+'</div>';
  }
  formDots += '</div>';

  /* ── Info body ── */
  function iRow(lbl, val, color){
    return '<div class="pi-info-row">'+
      '<div class="pi-info-lbl">'+lbl+'</div>'+
      '<div class="pi-info-val" style="color:'+(color||'#f0f4ff')+';">'+val+'</div>'+
    '</div>';
  }

  document.getElementById('piInfoBody').innerHTML =
    '<div class="pi-section-title">Personal</div>'+
    iRow('NATIONALITY', player.nat||'--')+
    iRow('AGE',         player.age||'--')+
    iRow('HEIGHT',      player.ht||'--')+
    iRow('WEIGHT',      player.wt||'--')+
    iRow('PREF FOOT',   player.ft||'--')+
    '<div class="pi-section-title">Condition</div>'+
    iRow('MORALE',  morale,        moraleColor)+
    iRow('FITNESS', fitness+'%',   fitCol)+
    iRow('STATUS',  isInjured?'Injured':'Available', isInjured?'#e84040':'#0ea872')+
    '<div class="pi-fit-bar-track"><div class="pi-fit-bar-fill" style="width:'+fitness+'%;background:'+fitCol+';"></div></div>'+
    '<div class="pi-section-title">Form (last 5)</div>'+
    formDots+
    '<div class="pi-section-title">Value</div>'+
    iRow('MARKET VAL',  fmv, '#0ea872')+
    iRow('RELEASE CL.', frc, '#e8a020');

  /* ── Stats card ── */
  document.getElementById('piStatsTitle').textContent = player.n.split(' ').slice(-1)[0]+' — Attributes';

  function sBar(abbr, val){
    var col = val>=80?'#0ea872':val>=65?'#e8a020':'#e84040';
    return '<div class="pi-stat-row">'+
      '<div class="pi-stat-lbl">'+abbr+'</div>'+
      '<div class="pi-stat-bar"><div class="pi-stat-fill" style="width:'+val+'%;background:'+col+';"></div></div>'+
      '<div class="pi-stat-val">'+val+'</div>'+
    '</div>';
  }

  document.getElementById('piStatsBody').innerHTML =
    sBar('PAC', pac)+sBar('SHO', sho)+sBar('PAS', pas)+
    sBar('DRI', dri)+sBar('DEF', def)+sBar('PHY', phy)+
    '<div style="margin-top:8px;">'+potHTML+'</div>';

  document.getElementById('piValSection').innerHTML =
    '<div class="pi-value-row"><div class="pi-value-lbl">OVR</div><div class="pi-value-val" style="color:#f0f4ff;">'+ovr+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Potential</div><div class="pi-value-val" style="color:'+potColor+';">'+pot+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Market Value</div><div class="pi-value-val" style="color:#0ea872;">'+fmv+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Release Clause</div><div class="pi-value-val" style="color:#e8a020;">'+frc+'</div></div>';

  /* Reset stats panel to hidden, then open screen */
  piHideStats();
  document.getElementById('playerInfoScreen').classList.add('open');
}

/* Slide stats card in — both cards now visible side by side */
function piShowStats(){
  document.getElementById('playerInfoScreen').classList.add('stats-open');
}

/* Slide stats card back out */
function piHideStats(){
  document.getElementById('playerInfoScreen').classList.remove('stats-open');
}

function closePlayerInfo(){
  var el = document.getElementById('playerInfoScreen');
  el.classList.remove('open');
  el.classList.remove('stats-open');
  piCurrentPlayer = null;
}

/* ════════════════════════════════════════════
   SQUAD SETTINGS SCREEN
   Two tabs: LINEUPS (active) | ROLES (placeholder)
   Left box = formation preview pitch
   Right box = formation list (20 formations)
   Select button applies to squad + match engine
════════════════════════════════════════════ */

var ssCurrentTab        = 'lineups';
var ssPreviewFormation  = null; // formation key being previewed (not yet applied)

/* Friendly display names for all 20 formations */
var FORMATION_LABELS = {
  '433':   '4-3-3',
  '442':   '4-4-2',
  '4231':  '4-2-3-1',
  '352':   '3-5-2',
  '532':   '5-3-2',
  '4141':  '4-1-4-1',
  '4222':  '4-2-2-2',
  '41212': '4-1-2-1-2',
  '343':   '3-4-3',
  '4312':  '4-3-1-2',
  '4411':  '4-4-1-1',
  '451':   '4-5-1',
  '541':   '5-4-1',
  '4321':  '4-3-2-1',
  '3421':  '3-4-2-1',
  '3511':  '3-5-1-1',
  '4132':  '4-1-3-2',
  '4213':  '4-2-1-3',
  '3241':  '3-2-4-1'
};

function openSquadSettings(){
  ssPreviewFormation = currentFormation;
  switchSsTab('lineups');
  document.getElementById('squadSettingsScreen').style.display = 'flex';
}

function closeSquadSettings(){
  document.getElementById('squadSettingsScreen').style.display = 'none';
}

function switchSsTab(tab){
  ssCurrentTab = tab;

  // Update floating tab text colors (no background box anymore)
  var tabs = ['lineups','roles'];
  tabs.forEach(function(t){
    var btn = document.getElementById('ssTab-'+t);
    if(!btn) return;
    btn.style.color = (t === tab) ? '#c8d6f0' : 'rgba(160,175,205,0.4)';
  });

  var content = document.getElementById('ssContent');
  if(tab === 'lineups'){
    content.style.display = 'flex';
    buildFormationList();
    buildPreviewPitch(ssPreviewFormation || currentFormation);
  } else {
    // ROLES tab — placeholder, nothing yet
    content.style.display = 'none';
  }
}

/* Build the right-box list of 20 formations */
function buildFormationList(){
  var list = document.getElementById('ssFormationList');
  if(!list) return;
  list.innerHTML = '';

  var fmnKeys = Object.keys(FORMATIONS);
  fmnKeys.forEach(function(key){
    var label = FORMATION_LABELS[key] || key;
    var isActive   = key === currentFormation;
    var isPreviewed = key === ssPreviewFormation;

    var row = document.createElement('div');
    row.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;'+
      'padding:8px 12px;border-radius:9px;cursor:pointer;transition:background .15s;'+
      'border:1px solid '+(isPreviewed?'rgba(200,214,240,0.25)':'rgba(255,255,255,0.04)')+';'+
      'background:'+(isPreviewed?'rgba(200,214,240,0.06)':'rgba(255,255,255,0.02)')+';';

    row.innerHTML =
      '<div style="font-family:\'Arial Black\',Arial,sans-serif;font-size:13px;font-weight:900;'+
        'color:'+(isPreviewed?'#f0f4ff':'rgba(160,175,205,0.6)')+';">'+label+'</div>'+
      (isActive?'<div style="font-size:8px;font-weight:700;letter-spacing:1px;color:#0ea872;text-transform:uppercase;">Active</div>':
       isPreviewed?'<div style="font-size:8px;font-weight:700;letter-spacing:1px;color:#c8d6f0;text-transform:uppercase;">Selected</div>':
       '<div style="font-size:9px;color:rgba(160,175,205,0.3);">&#9656;</div>');

    row.onclick = function(){
      ssPreviewFormation = key;
      buildFormationList();
      buildPreviewPitch(key);
    };
    list.appendChild(row);
  });
}

/* Build the left-box pitch preview for a given formation */
function buildPreviewPitch(fmnKey){
  var labelEl = document.getElementById('ssPreviewLabel');
  var pitch   = document.getElementById('ssPreviewPitch');
  if(!pitch || !FORMATIONS[fmnKey]) return;

  labelEl.textContent = FORMATION_LABELS[fmnKey] || fmnKey;
  pitch.innerHTML = '';

  var fmn = FORMATIONS[fmnKey];
  // Render rows bottom-to-top (GK at bottom visually = last in array display)
  var rows = fmn.rows.slice().reverse();

  rows.forEach(function(row){
    var rowEl = document.createElement('div');
    rowEl.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:6px;width:100%;flex-shrink:0;';

    row.forEach(function(slotKey){
      // Try to show the actual player assigned to this slot
      var player = sqLineup ? sqLineup[slotKey] : null;

      var dot = document.createElement('div');
      dot.style.cssText =
        'display:flex;flex-direction:column;align-items:center;gap:2px;flex-shrink:0;';

      // Circle
      var circle = document.createElement('div');
      circle.style.cssText =
        'width:28px;height:28px;border-radius:50%;'+
        'background:rgba(200,214,240,0.10);'+
        'border:1.5px solid rgba(200,214,240,0.25);'+
        'display:flex;align-items:center;justify-content:center;'+
        'font-family:\'Arial Black\',Arial,sans-serif;font-size:9px;font-weight:900;color:#f0f4ff;';
      circle.textContent = slotKey.replace(/[0-9]/g,'');

      // Name label
      var name = document.createElement('div');
      name.style.cssText =
        'font-size:7px;font-weight:700;color:rgba(160,175,205,0.5);'+
        'max-width:34px;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;';
      name.textContent = player ? player.n.split(' ').slice(-1)[0] : '';

      dot.appendChild(circle);
      dot.appendChild(name);
      rowEl.appendChild(dot);
    });

    pitch.appendChild(rowEl);
  });
}

/* Apply the previewed formation to squad + match engine */
function applySelectedFormation(){
  if(!ssPreviewFormation){ showToast('Pick a formation first!'); return; }
  changeFormation(ssPreviewFormation);
  // Also rebuild lineup screen in match engine if it exists
  if(typeof renderLuPitch === 'function')   renderLuPitch();
  if(typeof renderLuSubs  === 'function')   renderLuSubs();
  showToast('Formation changed to '+(FORMATION_LABELS[ssPreviewFormation]||ssPreviewFormation)+'!');
  closeSquadSettings();
}

/* ════════════════════════════════════════════
   FINANCES SCREEN
   Three tabs: Overview | Budget | Transactions
════════════════════════════════════════════ */
var finCurrentTab = 'overview';

/* Transaction log — populated automatically whenever
   a transfer completes (hooked from transfers.js applyTransfer
   and acceptReceivedOffer). Each entry:
   {month, type:'buy'|'sell', playerName, club, amount, budgetAfter} */
if(typeof financeTransactions === 'undefined') var financeTransactions = [];

/* Monthly spend tracker — 12 buckets for the bar chart.
   Index 0 = month the save started, wraps every 12 matchdays
   for simplicity since there's no real calendar date system yet. */
if(typeof financeMonthlySpend === 'undefined') var financeMonthlySpend = new Array(12).fill(0);

function openFinancesScreen(){
  document.getElementById('finClubName').textContent = selClub ? selClub.name : 'Club';
  switchFinTab('overview');
  showScreen('financesScreen');
}

function switchFinTab(tab){
  finCurrentTab = tab;
  var tabs = ['overview','budget','transactions'];
  tabs.forEach(function(t){
    var btn  = document.getElementById('finTab-'+t);
    var pane = document.getElementById('finPane-'+t);
    if(btn)  btn.classList.toggle('active', t===tab);
    if(pane) pane.style.display = (t===tab) ? 'flex' : 'none';
  });
  if(tab === 'overview')     buildFinOverview();
  if(tab === 'budget')       buildFinBudgetChart();
  if(tab === 'transactions') buildFinTransactions();
}

/* ── Overview tab: budget + sponsorship + shirts + tickets ── */
function buildFinOverview(){
  var budget = (typeof parseBudgetStr==='function') ? parseBudgetStr(selClub.budget) : (selClub.budget||0);
  document.getElementById('finOvBudget').textContent = formatBudgetDisplay(budget);

  // Derive realistic-feeling seasonal income from club rating —
  // bigger/better clubs earn more from sponsors, shirts, tickets
  var rating = selClub.rating || 75;
  var sponsorIncome = Math.round((rating - 60) * 1500000 + 8000000);
  var shirtIncome   = Math.round((rating - 60) * 900000  + 4000000);
  var ticketIncome  = Math.round((rating - 60) * 700000  + 5000000);

  document.getElementById('finOvSponsor').textContent = formatBudgetDisplay(Math.max(2000000, sponsorIncome));
  document.getElementById('finOvShirts').textContent  = formatBudgetDisplay(Math.max(1500000, shirtIncome));
  document.getElementById('finOvTickets').textContent = formatBudgetDisplay(Math.max(2000000, ticketIncome));
}

/* ── Budget tab: empty left box + monthly spend bar chart ── */
function buildFinBudgetChart(){
  var area = document.getElementById('finChartArea');
  if(!area) return;
  area.innerHTML = '';

  var maxVal = Math.max.apply(null, financeMonthlySpend.concat([1]));
  var monthLabels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  financeMonthlySpend.forEach(function(amount, i){
    var pct = maxVal > 0 ? Math.round((amount / maxVal) * 100) : 0;
    var bar = document.createElement('div');
    bar.className = 'fin-bar-col';
    bar.innerHTML =
      '<div class="fin-bar-val">'+(amount>0?formatBudgetDisplay(amount):'')+'</div>'+
      '<div class="fin-bar-track"><div class="fin-bar-fill" style="height:'+Math.max(pct,2)+'%;"></div></div>'+
      '<div class="fin-bar-month">'+monthLabels[i]+'</div>';
    area.appendChild(bar);
  });
}

/* ── Transactions tab: full transfer history ── */
function buildFinTransactions(){
  var list = document.getElementById('finTxList');
  if(!list) return;
  list.innerHTML = '';

  if(financeTransactions.length === 0){
    list.innerHTML = '<div class="fin-tx-empty">No transactions yet this season.</div>';
    return;
  }

  // Most recent first
  financeTransactions.slice().reverse().forEach(function(tx){
    var row = document.createElement('div');
    row.className = 'fin-tx-row';
    var isBuy = tx.type === 'buy';
    var icon  = isBuy ? '&#11015;' : '&#11014;'; // down arrow for spend, up for income
    var color = isBuy ? '#e84040' : '#0ea872';
    var verb  = isBuy ? 'Signed' : 'Sold';

    row.innerHTML =
      '<div class="fin-tx-ico" style="color:'+color+';">'+icon+'</div>'+
      '<div class="fin-tx-info">'+
        '<div class="fin-tx-title">'+verb+' '+(tx.playerName||'Unknown')+'</div>'+
        '<div class="fin-tx-sub">'+(isBuy?'from ':'to ')+(tx.club||'Unknown Club')+' &middot; '+(tx.label||'')+'</div>'+
      '</div>'+
      '<div class="fin-tx-amounts">'+
        '<div class="fin-tx-amount" style="color:'+color+';">'+(isBuy?'-':'+')+formatBudgetDisplay(tx.amount||0)+'</div>'+
        '<div class="fin-tx-balance">Bal: '+formatBudgetDisplay(tx.budgetAfter||0)+'</div>'+
      '</div>';
    list.appendChild(row);
  });
}

/* ── Called by transfers.js whenever a deal completes ──
   type: 'buy' or 'sell'
   label: extra context e.g. "Bid accepted", "Release clause", "Swap deal" */
function logFinanceTransaction(type, playerName, club, amount, budgetAfter, label){
  financeTransactions.push({
    type: type,
    playerName: playerName,
    club: club,
    amount: amount,
    budgetAfter: budgetAfter,
    label: label || '',
    matchDay: (typeof matchDay !== 'undefined') ? matchDay : 0
  });

  // Track spend in the monthly bucket (only for buys — money going out)
  if(type === 'buy'){
    var md = (typeof matchDay !== 'undefined') ? matchDay : 0;
    var monthIdx = md % 12;
    financeMonthlySpend[monthIdx] = (financeMonthlySpend[monthIdx] || 0) + amount;
  }
}
