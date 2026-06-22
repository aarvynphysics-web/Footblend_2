/* ═══════════════════════════════════════
   table.js — League Table
   Footblend Manager
═══════════════════════════════════════ */

var leagueTable        = {};
var leagueTableInitDone = false;

/* ─── Init table with all clubs at 0 ─── */
function initLeagueTable(){
  leagueTable = {};
  leagueTableInitDone = true;
  if(!selLeague) return;
  var clubs = LEAGUES[selLeague].clubs;
  clubs.forEach(function(c){
    leagueTable[c.name] = {p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  });
  // Do NOT pre-simulate any games here
  // Everything now simulates in sync with the player's matchday
}

/* ════════════════════════════════════════
   REALISTIC AI MATCHDAY SIMULATION
   Called once per matchday after YOUR match
   Every other club plays exactly 1 game
   Results weighted by club rating
════════════════════════════════════════ */
function simulateAIMatchday(){
  if(!selLeague) return;
  var clubs = LEAGUES[selLeague].clubs;

  // Pair up all clubs except ours into fixtures for this matchday
  var others = clubs.filter(function(c){ return c.name !== selClub.name; });

  // Shuffle so pairings vary each matchday
  for(var i=others.length-1;i>0;i--){
    var j=Math.floor(Math.random()*(i+1));
    var tmp=others[i]; others[i]=others[j]; others[j]=tmp;
  }

  // Pair them up — club[0] vs club[1], club[2] vs club[3] etc.
  for(var k=0;k+1<others.length;k+=2){
    var home = others[k];
    var away = others[k+1];
    simulateAIFixture(home, away);
  }

  // If odd number of remaining clubs one club gets a bye (no game)
}

/* ═══════════════════════════════════════
   AI FIXTURE SIMULATION — realistic
   Uses same weighted goal table as player
   match engine so results match real
   football distributions
═══════════════════════════════════════ */
/* ══════════════════════════════════════════════════════
   AI FIXTURE SIMULATION
   Uses the SAME xG + Poisson core as the player's own
   match engine (calcExpectedGoals / samplePoissonGoals
   in engine.js), so background results follow the exact
   same statistical model — no separate "fake" table logic.
   Falls back to a local equivalent if engine.js functions
   aren't loaded yet (e.g. simulating before squad screen).
══════════════════════════════════════════════════════ */
function simulateAIFixture(home, away){
  if(!leagueTable[home.name]) leagueTable[home.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  if(!leagueTable[away.name]) leagueTable[away.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};

  var ht = leagueTable[home.name];
  var at = leagueTable[away.name];

  /* Club .rating is used as a stand-in for attack/defense —
     AI clubs don't have individual player breakdowns simulated
     every matchday for performance reasons, so we treat their
     overall rating as both attack and defense strength. */
  var homeAttack  = home.rating;
  var homeDefense = home.rating;
  var awayAttack  = away.rating;
  var awayDefense = away.rating;

  var homeXg, awayXg;
  if(typeof calcExpectedGoals === 'function' && typeof samplePoissonGoals === 'function'){
    homeXg = calcExpectedGoals(homeAttack, awayDefense) * 1.04; // home advantage
    awayXg = calcExpectedGoals(awayAttack, homeDefense);
  } else {
    // Fallback if engine.js hasn't loaded these yet
    var diff = (homeAttack - awayDefense);
    homeXg = Math.max(0.15, 1.3 * (1 + diff/60)) * 1.04;
    var diff2 = (awayAttack - homeDefense);
    awayXg = Math.max(0.15, 1.3 * (1 + diff2/60));
  }

  var hg, ag;
  if(typeof samplePoissonGoals === 'function'){
    hg = samplePoissonGoals(homeXg);
    ag = samplePoissonGoals(awayXg);
  } else {
    // Local Poisson fallback (identical formula to engine.js)
    function localPoisson(L){
      var k=0, p=Math.exp(-L), c=p, r=Math.random();
      while(r>c && k<8){ k++; p*=L/k; c+=p; }
      return k;
    }
    hg = localPoisson(homeXg);
    ag = localPoisson(awayXg);
  }

  hg = Math.max(0, Math.min(7, hg));
  ag = Math.max(0, Math.min(7, ag));

  var result = hg>ag ? 'H' : hg<ag ? 'A' : 'D';

  ht.p++; ht.gf+=hg; ht.ga+=ag;
  at.p++; at.gf+=ag; at.ga+=hg;

  if(result==='H'){
    ht.w++; ht.pts+=3; ht.form.push('W');
    at.l++;            at.form.push('L');
  } else if(result==='D'){
    ht.d++; ht.pts+=1; ht.form.push('D');
    at.d++; at.pts+=1; at.form.push('D');
  } else {
    ht.l++;            ht.form.push('L');
    at.w++; at.pts+=3; at.form.push('W');
  }

  if(ht.form.length>5) ht.form.shift();
  if(at.form.length>5) at.form.shift();
}

/* ─── Update table after YOUR match ─── */
function updateTableAfterMatch(hg, ag){
  // Make sure table is initialised before we write anything
  if(!leagueTableInitDone) initLeagueTable();

  if(!leagueTable[selClub.name])
    leagueTable[selClub.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  if(matchOpp && !leagueTable[matchOpp.name])
    leagueTable[matchOpp.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};

  var ht = leagueTable[selClub.name];
  var at = matchOpp ? leagueTable[matchOpp.name] : null;

  ht.p++; ht.gf+=hg; ht.ga+=ag;
  if(at){ at.p++; at.gf+=ag; at.ga+=hg; }

  if(hg>ag){
    ht.w++; ht.pts+=3; ht.form.push('W');
    if(at){at.l++; at.form.push('L');}
  } else if(hg===ag){
    ht.d++; ht.pts+=1; ht.form.push('D');
    if(at){at.d++; at.pts+=1; at.form.push('D');}
  } else {
    ht.l++; ht.form.push('L');
    if(at){at.w++; at.pts+=3; at.form.push('W');}
  }

  if(ht.form.length>5) ht.form.shift();
  if(at && at.form.length>5) at.form.shift();

  // Simulate this same matchday for all other AI clubs
  simulateAIMatchday();
}

/* ─── Build and render league table ─── */
function buildLeagueTable(){
  if(!selLeague) return;
  // Always init if not done — should already be done from loadHome
  if(!leagueTableInitDone) initLeagueTable();

  // Double check every club exists in table — fill any missing ones
  var clubs = LEAGUES[selLeague].clubs;
  clubs.forEach(function(c){
    if(!leagueTable[c.name])
      leagueTable[c.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  });
  document.getElementById('ltLeagueName').textContent = selLeague;

  var sorted = clubs.slice().sort(function(a,b){
    var ta = leagueTable[a.name]||{pts:0,gf:0,ga:0,w:0};
    var tb = leagueTable[b.name]||{pts:0,gf:0,ga:0,w:0};
    var gdA = (ta.gf||0)-(ta.ga||0);
    var gdB = (tb.gf||0)-(tb.ga||0);
    // Sort by: Points → GD → Goals For → Wins
    if(tb.pts !== ta.pts) return (tb.pts||0)-(ta.pts||0);
    if(gdB !== gdA) return gdB - gdA;
    if((tb.gf||0) !== (ta.gf||0)) return (tb.gf||0)-(ta.gf||0);
    return (tb.w||0)-(ta.w||0);
  });

  var rows = document.getElementById('ltRows');
  rows.innerHTML = '';

  sorted.forEach(function(club, idx){
    var t    = leagueTable[club.name]||{p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
    var isMe = club.name === selClub.name;
    var gd   = t.gf - t.ga;
    var pos  = idx + 1;
    var total= sorted.length;

    var posColor =
      pos===1?'#f59e0b':
      pos===2?'#94a3b8':
      pos===3?'#b87333':
      pos>total-3?'#ef4444':'rgba(130,150,185,0.4)';

    var formHTML = '';
    (t.form||[]).forEach(function(f){
      var fc = f==='W'?'#10b981':f==='D'?'#f59e0b':'#ef4444';
      formHTML += '<div style="width:7px;height:7px;border-radius:50%;background:'+fc+';flex-shrink:0;"></div>';
    });

    var gdStr   = gd>0?'+'+gd:''+gd;
    var gdColor = gd>0?'#10b981':gd<0?'#ef4444':'rgba(130,150,185,0.4)';
    var rowBg   = isMe?'background:rgba(59,130,246,0.1);':'background:rgba(255,255,255,0.02);';
    var accent  = isMe?'border-left:2px solid #3b82f6;':'border-left:2px solid transparent;';
    var topGap  = (pos===5||pos===total-2)?'margin-top:6px;':'';

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;padding:8px 10px 8px 8px;border-radius:10px;'+rowBg+accent+'gap:4px;cursor:default;'+topGap;
    row.innerHTML =
      '<div style="width:22px;text-align:center;font-size:12px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+posColor+';flex-shrink:0;">'+pos+'</div>'+
      '<div style="flex:1;min-width:0;overflow:hidden;">'+
        '<div style="font-size:12px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+(isMe?'&#9654; ':'')+club.name+'</div>'+
        '<div style="display:flex;gap:3px;margin-top:3px;">'+formHTML+'</div>'+
      '</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.p+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.w+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.d+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.l+'</div>'+
      '<div style="width:28px;text-align:center;font-size:11px;color:'+gdColor+';font-weight:700;flex-shrink:0;">'+gdStr+'</div>'+
      '<div style="width:30px;text-align:center;font-size:14px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#eef2ff;flex-shrink:0;">'+t.pts+'</div>';
    rows.appendChild(row);

    if(pos===4){
      var lbl=document.createElement('div');
      lbl.style.cssText='font-size:8px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(59,130,246,0.3);text-align:right;padding:3px 10px 0;';
      lbl.textContent='CHAMPIONS LEAGUE';
      rows.appendChild(lbl);
    }
    if(pos===total-3){
      var lbl2=document.createElement('div');
      lbl2.style.cssText='font-size:8px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(239,68,68,0.3);text-align:right;padding:3px 10px 0;';
      lbl2.textContent='RELEGATION ZONE';
      rows.appendChild(lbl2);
    }
  });
}
