/* ═══════════════════════════════════════
   training.js — Training Screen
   Footblend Manager
═══════════════════════════════════════ */

var trPoints = 100;
var trSelectedPlayer = null;
var trPlayerStats = {};
var trPlayerXP = {};
var trPlayerCondition = {};
var currentTrTab = 'drills';

var DRILL_MAP = {
  pac:{label:'Pace',cost:10},
  sho:{label:'Shooting',cost:10},
  pas:{label:'Passing',cost:10},
  dri:{label:'Dribbling',cost:10},
  def:{label:'Defending',cost:10},
  phy:{label:'Physical',cost:10},
  all:{label:'All Stats',cost:40}
};

function switchTrTab(tab){
  currentTrTab = tab;
  document.querySelectorAll('.tr-tab').forEach(function(t){t.classList.remove('active');});
  document.querySelectorAll('.tr-tab-content').forEach(function(t){t.classList.remove('show');});
  var tabs = ['drills','rest','focus'];
  var idx = tabs.indexOf(tab);
  if(idx > -1){
    document.querySelectorAll('.tr-tab')[idx].classList.add('active');
    var contentId = 'trTab'+tab.charAt(0).toUpperCase()+tab.slice(1);
    var c = document.getElementById(contentId);
    if(c) c.classList.add('show');
  }
  updateAllTrBanners();
}

function updateAllTrBanners(){
  if(!trSelectedPlayer) return;
  var s = trPlayerStats[trSelectedPlayer.n];
  var html = s ?
    '<span class="tr-sel-name">'+trSelectedPlayer.n+'</span><span class="tr-sel-pos">'+trSelectedPlayer.pos+'</span><span class="tr-sel-ovr">OVR '+s.ovr+'</span>' :
    '<div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:rgba(130,150,185,0.35);">No player selected</div>';
  ['trSelectedPlayer','trSelectedPlayer2','trSelectedPlayer3'].forEach(function(id){
    var el = document.getElementById(id); if(el) el.innerHTML = html;
  });
}

function buildTrainingScreen(){
  if(!selClub) return;
  document.getElementById('trClubName').textContent = selClub.name;
  document.getElementById('trPoints').textContent   = trPoints+' TP';

  var clubPlayers = getClubPlayers(selClub.name);
  clubPlayers.sort(function(a,b){return b.ovr-a.ovr;});

  var list = document.getElementById('trPlayerList');
  list.innerHTML = '';
  clubPlayers.forEach(function(player){
    var item = document.createElement('div');
    item.className = 'tr-player-item';
    item.innerHTML =
      '<div class="tr-pi-ovr">'+player.ovr+'</div>'+
      '<div class="tr-pi-info">'+
        '<div class="tr-pi-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="tr-pi-pos">'+player.pos+'</div>'+
      '</div>';
    item.addEventListener('click', function(){
      document.querySelectorAll('.tr-player-item').forEach(function(e){e.classList.remove('active');});
      item.classList.add('active');
      selectTrainingPlayer(player);
    });
    list.appendChild(item);
  });

  trSelectedPlayer = null;
  ['trResult','trResult2','trResult3'].forEach(function(id){
    var el = document.getElementById(id); if(el) el.textContent = '';
  });
  document.getElementById('trStatsEmpty').style.display = 'flex';
  document.getElementById('trStatsCard').classList.remove('show');
  ['trSelectedPlayer','trSelectedPlayer2','trSelectedPlayer3'].forEach(function(id){
    var el = document.getElementById(id);
    if(el) el.innerHTML = '<div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:rgba(130,150,185,0.35);">No player selected</div>';
  });
}

function selectTrainingPlayer(player){
  trSelectedPlayer = player;
  if(!trPlayerStats[player.n]){
    trPlayerStats[player.n] = {
      pac:player.pac, sho:player.sho, pas:player.pas,
      dri:player.dri,
      def:player['def_']!==undefined ? player['def_'] : (player.def||0),
      phy:player.phy, ovr:player.ovr
    };
  }
  if(!trPlayerXP[player.n]) trPlayerXP[player.n] = 0;
  if(!trPlayerCondition[player.n]) trPlayerCondition[player.n] = {
    fitness: 85+Math.floor(Math.random()*15),
    morale: 'Happy',
    moraleColor: '#10b981',
    injured: false,
    injuryType: null,
    injuryDaysLeft: 0
  };
  document.getElementById('trStatsEmpty').style.display = 'none';
  document.getElementById('trStatsCard').classList.add('show');
  updateAllTrBanners();
  refreshTrainingStats();
}

function refreshTrainingStats(){
  if(!trSelectedPlayer) return;
  var s = trPlayerStats[trSelectedPlayer.n];
  var c = trPlayerCondition[trSelectedPlayer.n] || {fitness:85, morale:'Happy', moraleColor:'#10b981'};
  document.getElementById('trOvr').textContent  = s.ovr;
  document.getElementById('trName').textContent = trSelectedPlayer.n;
  document.getElementById('trPos').textContent  = trSelectedPlayer.pos;
  var fitEl = document.getElementById('trFitness');
  fitEl.textContent = c.fitness+'%';
  fitEl.style.color = c.fitness>=85?'#10b981':c.fitness>=70?'#f59e0b':'#ef4444';
  var morEl = document.getElementById('trMorale');
  morEl.textContent = c.morale; morEl.style.color = c.moraleColor;
  // Injury status
  var injEl = document.getElementById('trInjury');
  if(injEl){
    if(c.injured){
      injEl.textContent = c.injuryType + ' — ' + c.injuryDaysLeft + ' days';
      injEl.style.color = '#ef4444';
    } else {
      injEl.textContent = 'Fit';
      injEl.style.color = '#10b981';
    }
  }
  setTrainBar('pac',s.pac); setTrainBar('sho',s.sho); setTrainBar('pas',s.pas);
  setTrainBar('dri',s.dri); setTrainBar('def',s.def); setTrainBar('phy',s.phy);
  var xp = trPlayerXP[trSelectedPlayer.n]||0;
  document.getElementById('trXpFill').style.width = Math.min(xp,100)+'%';
  document.getElementById('trXpVal').textContent  = xp+' / 100';
}

function setTrainBar(id, val){
  var v = val||0;
  var b  = document.getElementById('tr-bar-'+id);
  var vl = document.getElementById('tr-val-'+id);
  if(b)  b.style.width = v+'%';
  if(vl) vl.textContent = v;
  var c = v>=75?'linear-gradient(90deg,#10b981,#34d399)':v>=60?'linear-gradient(90deg,#f59e0b,#fbbf24)':'linear-gradient(90deg,#ef4444,#f87171)';
  if(b)  b.style.background = c;
}

function showTrResult(id, msg, color){
  var el = document.getElementById(id); if(!el) return;
  el.innerHTML = msg; el.style.color = color; el.style.opacity = '1';
  setTimeout(function(){
    el.style.opacity = '0';
    setTimeout(function(){el.innerHTML='';el.style.opacity='1';},400);
  },2500);
}

function runDrill(drillKey){
  if(!trSelectedPlayer){showToast('Select a player first!');return;}
  var drill = DRILL_MAP[drillKey];
  if(trPoints < drill.cost){showToast('Not enough TP!');return;}
  trPoints -= drill.cost;
  document.getElementById('trPoints').textContent = trPoints+' TP';
  var s = trPlayerStats[trSelectedPlayer.n];
  var gain = Math.floor(Math.random()*3)+1; var msg = '';
  if(drillKey === 'all'){
    s.pac=Math.min(99,s.pac+1); s.sho=Math.min(99,s.sho+1); s.pas=Math.min(99,s.pas+1);
    s.dri=Math.min(99,s.dri+1); s.def=Math.min(99,s.def+1); s.phy=Math.min(99,s.phy+1);
    msg = '&#11088; All stats +1!';
  } else {
    s[drillKey] = Math.min(99,s[drillKey]+gain);
    msg = '&#9650; '+drill.label+' +'+gain+'!';
  }
  s.ovr = Math.round((s.pac+s.sho+s.pas+s.dri+s.def+s.phy)/6);
  trPlayerXP[trSelectedPlayer.n] = (trPlayerXP[trSelectedPlayer.n]||0)+drill.cost;
  updateAllTrBanners(); refreshTrainingStats();
  showTrResult('trResult', msg, '#10b981');
}

function runRecovery(type){
  if(!trSelectedPlayer){showToast('Select a player first!');return;}
  var costs = {rest:5, physio:15, mental:10, fullrecover:50, clearinjury:30};
  var cost = costs[type];
  if(trPoints < cost){showToast('Not enough TP!');return;}
  trPoints -= cost;
  document.getElementById('trPoints').textContent = trPoints+' TP';
  var c = trPlayerCondition[trSelectedPlayer.n];
  var msg = '';
  if(type==='rest')        {c.fitness=Math.min(100,c.fitness+20); msg='😴 Rest day! Fitness +20%';}
  else if(type==='physio') {c.fitness=Math.min(100,c.fitness+30); msg='💊 Physio session! Fitness +30%';}
  else if(type==='mental') {c.morale='Very Happy';c.moraleColor='#34d399'; msg='🧠 Mental coaching! Morale boosted';}
  else if(type==='fullrecover'){c.fitness=100;c.morale='Very Happy';c.moraleColor='#34d399'; msg='🏆 Full recovery! Fitness 100%';}
  else if(type==='clearinjury'){
    if(c.injured){
      c.injured=false; c.injuryType=null; c.injuryDaysLeft=0;
      c.fitness=Math.min(100,c.fitness+20);
      msg='Player cleared by medical team!';
    } else {
      trPoints += cost; // refund — not injured
      document.getElementById('trPoints').textContent = trPoints+' TP';
      showToast('Player is not injured!');
      return;
    }
  }
  refreshTrainingStats();
  showTrResult('trResult2', msg, '#60a5fa');
}

function runFocus(type){
  if(!trSelectedPlayer){showToast('Select a player first!');return;}
  var costs = {attack:25, defense:25, superstar:60, retire:0};
  var cost = costs[type];
  if(trPoints < cost){showToast('Not enough TP!');return;}
  trPoints -= cost;
  document.getElementById('trPoints').textContent = trPoints+' TP';
  var s = trPlayerStats[trSelectedPlayer.n]; var msg = '';
  if(type==='attack'){
    s.pac=Math.min(99,s.pac+1); s.sho=Math.min(99,s.sho+1); s.dri=Math.min(99,s.dri+1);
    msg = '&#128247; Attack focus! Pac/Sho/Dri +1';
  } else if(type==='defense'){
    s.def=Math.min(99,s.def+1); s.phy=Math.min(99,s.phy+1); s.pas=Math.min(99,s.pas+1);
    msg = '&#128737; Defense focus! Def/Phy/Pas +1';
  } else if(type==='superstar'){
    var attrs = ['pac','sho','pas','dri','def','phy'];
    var best = attrs[0]; var bestV = s[attrs[0]];
    for(var a=1;a<attrs.length;a++){if(s[attrs[a]]>bestV){bestV=s[attrs[a]];best=attrs[a];}}
    s[best] = Math.min(99,s[best]+3);
    msg = '&#127775; Superstar! '+best.toUpperCase()+' +3!';
  } else if(type==='retire'){
    showToast(trSelectedPlayer.n+' sent on loan!');
    trSelectedPlayer = null;
    document.getElementById('trStatsEmpty').style.display = 'flex';
    document.getElementById('trStatsCard').classList.remove('show');
    return;
  }
  if(type !== 'retire'){
    s.ovr = Math.round((s.pac+s.sho+s.pas+s.dri+s.def+s.phy)/6);
  }
  trPlayerXP[trSelectedPlayer.n] = (trPlayerXP[trSelectedPlayer.n]||0)+cost;
  updateAllTrBanners(); refreshTrainingStats();
  showTrResult('trResult3', msg, '#f59e0b');
}
