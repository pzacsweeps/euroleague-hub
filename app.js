(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const POS = { G: 'Guard', F: 'Forward', C: 'Center' };
  const STATS4 = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fg3m', '3PM']];

  let D, T, L, F;   // data, teams, log rows (objects), log field index
  let INJ = null, INJP = {};   // injury report, injury entry by player id
  const state = { round: null, team: '', mHome: '', mAway: '', sort: { k: 'round', dir: -1 }, pView: 'rank', rSort: { k: 'pct', dir: -1 } };

  // ---------- helpers ----------
  const crest = (code, cls = 'crest') => T[code]?.crest ? `<img class="${cls}" src="${esc(T[code].crest)}" alt="" loading="lazy">` : '';
  const short = c => T[c]?.short || c;
  const rec = c => T[c] ? `${T[c].w}-${T[c].l}` : '';
  const fmtDay = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  const fmtTime = d => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  // five shades by where the opponent ranks: much softer / softer / neutral / tougher / much tougher
  const rankCls = r => { if (!r) return ''; const f = r / Object.keys(D.teams).length;
    return f <= 0.15 ? 'vsoft' : f <= 0.33 ? 'soft' : f <= 0.67 ? '' : f <= 0.85 ? 'tough' : 'vtough'; };
  const n1 = v => v == null ? '–' : (+v).toFixed(1);

  function nextRound() {
    const up = D.games.filter(g => !g.played).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''))[0];
    return up ? up.round : D.lastRound;
  }

  // ---------- tabs ----------
  // Each tab switch is a step in the browser history, so Back / Forward move between tabs.
  // Every tab remembers its scroll position for when you come back to it.
  const TABS = ['schedule', 'standings', 'matchup', 'log', 'injuries', 'teams'];
  const tabScroll = {};
  let curTab = 'schedule';
  try { history.scrollRestoration = 'manual'; } catch (e) {}
  function showTab(name, fromHistory) {
    if (!TABS.includes(name)) name = 'schedule';
    tabScroll[curTab] = window.scrollY;
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'tab-' + name));
    if (!fromHistory && location.hash !== '#' + name) { try { history.pushState({ tab: name }, '', '#' + name); } catch (e) {} }
    curTab = name;
    const y = fromHistory ? (tabScroll[name] || 0) : 0;
    requestAnimationFrame(() => window.scrollTo({ top: y }));
  }
  const tabFromUrl = () => location.hash.replace('#', '').split('?')[0] || 'schedule';
  window.addEventListener('popstate', () => showTab(tabFromUrl(), true));
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

  // ---------- SCHEDULE ----------
  function initSchedule() {
    const sel = $('#roundSel');
    sel.innerHTML = D.rounds.map(r => `<option value="${r}">Round ${r}${r === D.lastRound ? ' · latest' : ''}</option>`).join('');
    state.round = nextRound();
    sel.value = state.round;
    sel.onchange = () => { state.round = +sel.value; state.team = ''; renderSchedule(); };
    $('#rPrev').onclick = () => step(-1);
    $('#rNext').onclick = () => step(1);
    const chips = $('#teamChips');
    const codes = Object.keys(T).sort((a, b) => short(a).localeCompare(short(b)));
    chips.innerHTML = `<button class="chip all on" data-t="">All teams</button>` +
      codes.map(c => `<button class="chip" data-t="${c}">${crest(c)}${esc(short(c))}</button>`).join('');
    chips.onclick = e => {
      const b = e.target.closest('.chip'); if (!b) return;
      state.team = b.dataset.t;
      chips.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
      renderSchedule();
    };
    renderSchedule();
  }
  function step(d) {
    const i = D.rounds.indexOf(state.round) + d;
    if (i < 0 || i >= D.rounds.length) return;
    state.round = D.rounds[i]; $('#roundSel').value = state.round; renderSchedule();
  }

  function gameCard(g, forTeam) {
    const d = g.utc ? new Date(g.utc) : null;
    const hw = g.played && g.hs > g.as, aw = g.played && g.as > g.hs;
    let tag = g.played ? '<span class="tag final">Final</span>' : '';
    if (forTeam && g.played) {
      const won = (forTeam === g.home && hw) || (forTeam === g.away && aw);
      tag = `<span class="tag ${won ? 'w' : 'l'}">${won ? 'W' : 'L'}</span>`;
    }
    const c = el('div', 'game');
    c.innerHTML = `
      <div class="tm ${g.played && !hw ? 'lose' : ''}">${crest(g.home)}<span class="nm">${esc(short(g.home))}</span><span class="rec">${rec(g.home)}</span></div>
      <div class="sc ${hw ? 'win' : ''}">${g.played ? g.hs : ''}</div>
      <div class="tm ${g.played && !aw ? 'lose' : ''}">${crest(g.away)}<span class="nm">${esc(short(g.away))}</span><span class="rec">${rec(g.away)}</span></div>
      <div class="sc ${aw ? 'win' : ''}">${g.played ? g.as : ''}</div>
      <div class="gmeta"><span class="when">${forTeam ? 'R' + g.round + ' · ' : ''}${d ? (forTeam ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · ' : '') + fmtTime(d) : 'TBC'}</span><span>${tag || esc(g.venue || '')}</span></div>`;
    c.onclick = () => { if (g.played) openBox(g.code); else { setMatchup(g.home, g.away, g.code); showTab('matchup'); } };
    if (g.played) c.title = 'Box score';
    return c;
  }

  function renderSchedule() {
    const list = $('#schedList'); list.innerHTML = '';
    const nav = document.querySelector('.round-nav');
    if (state.team) {
      nav.style.visibility = 'hidden';
      const gs = D.games.filter(g => g.home === state.team || g.away === state.team);
      const t = T[state.team];
      $('#schedHint').textContent = `${t.name} · ${t.w}-${t.l} · full season`;
      let lastR = null;
      gs.forEach(g => {
        if (!g.played && lastR !== 'up') { list.append(el('div', 'day', 'Upcoming')); lastR = 'up'; }
        else if (g.played && lastR === null) { list.append(el('div', 'day', 'Played')); lastR = 'played'; }
        list.append(gameCard(g, state.team));
      });
      return;
    }
    nav.style.visibility = '';
    const gs = D.games.filter(g => g.round === state.round).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
    const played = gs.filter(g => g.played).length;
    $('#schedHint').textContent = `${gs.length} games · ${played === gs.length ? 'all played' : played ? played + ' played' : 'upcoming'}`;
    let day = '';
    gs.forEach(g => {
      const d = g.utc ? fmtDay(new Date(g.utc)) : 'Date TBC';
      if (d !== day) { list.append(el('div', 'day', d)); day = d; }
      list.append(gameCard(g));
    });
    if (!gs.length) list.append(el('div', 'empty', 'No games in this round.'));
  }

  // usual three-letter abbreviations (the league's own club codes are mostly internal ones: IST, ULK, PAM...)
  const ABR = { HTA: 'HAP', MUN: 'BAY', DUB: 'DUB', MAD: 'RMB', RED: 'CZV', ZAL: 'ZAL', PAN: 'PAO', PRS: 'PRS', BAS: 'BKN', OLY: 'OLY',
    BAR: 'BAR', IST: 'EFS', ASV: 'ASV', TEL: 'MTA', BES: 'BJK', PAM: 'VAL', ULK: 'FEN', VIR: 'VIR', PAR: 'PAR', MIL: 'MIL' };
  // ---------- links: box scores and team schedules from anywhere ----------
  function openTeam(code) {
    closeBox(); showTab('schedule'); state.team = code;
    document.querySelectorAll('#teamChips .chip').forEach(x => x.classList.toggle('on', x.dataset.t === code));
    renderSchedule(); window.scrollTo(0, 0);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('a.tml'), bx = e.target.closest('a.bxl, tr.bxr');
    if (t) { e.preventDefault(); e.stopPropagation(); openTeam(t.dataset.t); }
    else if (bx && bx.dataset.g) { e.preventDefault(); e.stopPropagation(); openBox(bx.dataset.g); }
  }, true);

  // ---------- BOX SCORE (built from the game log rows of that game) ----------
  function openBox(code) {
    const g = D.games.find(x => String(x.code) === String(code));
    if (!g || !g.played) return;
    const rows = L.filter(r => String(r.game) === String(code));
    const first = 'home';
    const d = g.utc ? new Date(g.utc) : null;
    const pct = (m, a) => a ? (m / a * 100).toFixed(1) + '%' : '–';
    const side = team => {
      const ps = rows.filter(r => r.team === team).sort((a, b) => (b.start || 0) - (a.start || 0) || b.min - a.min);
      const sum = k => ps.reduce((s, r) => s + (r[k] || 0), 0);
      const won = team === g.home ? g.hs > g.as : g.as > g.hs;
      const line = r => `<td>${n1(r.min)}</td><td class="b">${r.pts}</td><td>${r.reb}</td><td>${r.ast}</td><td>${r.fgm}-${r.fga}</td><td>${r.fg3m}-${r.fg3a}</td><td>${r.ftm}-${r.fta}</td><td>${r.stl}</td><td>${r.blk}</td><td>${r.tov}</td><td>${r.pf || 0}</td><td class="${r.pir > 0 && !true ? 'up' : r.pir < 0 && !true ? 'dn' : ''}">${!true && r.pir > 0 ? '+' : ''}${r.pir}</td>`;
      const body = ps.map((r, i) => `${i === 5 && ps[4] && ps[4].start ? '<tr class="bx-sep"><td colspan="13">Bench</td></tr>' : ''}<tr class="${r.start ? 'st' : ''}"><td class="t"><span class="pn" data-id="${esc(r.id)}">${esc(r.name)}</span> <span class="pos ${r.pos}">${r.pos}</span></td>${line(r)}</tr>`).join('');
      const tot = `<tr class="bx-tot"><td class="t">Team totals</td><td></td><td class="b">${sum('pts')}</td><td>${sum('reb')}</td><td>${sum('ast')}</td><td>${sum('fgm')}-${sum('fga')}<i>${pct(sum('fgm'), sum('fga'))}</i></td><td>${sum('fg3m')}-${sum('fg3a')}<i>${pct(sum('fg3m'), sum('fg3a'))}</i></td><td>${sum('ftm')}-${sum('fta')}<i>${pct(sum('ftm'), sum('fta'))}</i></td><td>${sum('stl')}</td><td>${sum('blk')}</td><td>${sum('tov')}</td><td>${sum('pf')}</td><td></td></tr>`;
      return `<div class="bx-team"><h3>${crest(team)}${esc(T[team] ? T[team].name : team)} <span class="bx-res ${won ? 'w' : 'l'}">${won ? 'W' : 'L'}</span></h3>
        <div class="tablewrap"><table class="bx-tbl"><thead><tr><th class="t">Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>FG</th><th>3PT</th><th>FT</th><th>STL</th><th>BLK</th><th>TOV</th><th>PF</th><th>PIR</th></tr></thead><tbody>${body}${tot}</tbody></table></div></div>`;
    };
    const [a, b] = first === 'away' ? [g.away, g.home] : [g.home, g.away];
    const sc = t => t === g.home ? g.hs : g.as;
    // record (overall, and at this venue) and standings place after this game
    const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const recOf = t => { const codes = Object.keys(D.teams);
      const rows = standings(codes, g.utc), i = rows.findIndex(r => r.c === t), r = rows[i];
      if (!r) return '';
      const home = t === g.home;
      return `${r.w}-${r.l}, ${home ? r.hw + '-' + r.hl + ' Home' : r.aw + '-' + r.al + ' Away'}<br>${ord(i + 1)} in ${'EuroLeague'}`; };
    const q = g.q && g.q.home && g.q.away ? g.q : null;
    const lab = n => n < 4 ? String(n + 1) : (n === 4 ? 'OT' : 'OT' + (n - 3));
    const lineScore = q ? `<table class="bx-ls"><thead><tr><th></th>${q[first === 'away' ? 'away' : 'home'].map((_, i) => `<th>${lab(i)}</th>`).join('')}<th>T</th></tr></thead><tbody>
      ${[a, b].map(t => { const s = q[t === g.home ? 'home' : 'away']; return `<tr><td class="t">${esc(ABR[t] || t)}</td>${s.map(x => `<td>${x}</td>`).join('')}<td class="b">${sc(t)}</td></tr>`; }).join('')}</tbody></table>` : '<em>Final</em>';
    let box = $('#boxModal');
    if (!box) { box = el('div', 'bx-back'); box.id = 'boxModal'; document.body.append(box);
      box.onclick = e => { if (e.target === box || e.target.closest('.bx-x')) closeBox(); };
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); }); }
    box.innerHTML = `<div class="bx" role="dialog" aria-label="Box score"><button class="bx-x" aria-label="Close">✕</button>
      <div class="bx-head bx-head2">
        <div class="bx-side">${crest(a)}<div><b><a class="tml" data-t="${esc(a)}">${esc(short(a))}</a></b><small>${recOf(a)}</small></div></div>
        <div class="bx-big ${sc(a) > sc(b) ? 'win' : ''}">${sc(a) > sc(b) ? '<i class="tri l"></i>' : ''}${sc(a)}</div>
        <div class="bx-mid"><span class="bx-final">Final</span>${lineScore}</div>
        <div class="bx-big ${sc(b) > sc(a) ? 'win' : ''}">${sc(b)}${sc(b) > sc(a) ? '<i class="tri r"></i>' : ''}</div>
        <div class="bx-side r"><div><b><a class="tml" data-t="${esc(b)}">${esc(short(b))}</a></b><small>${recOf(b)}</small></div>${crest(b)}</div>
      </div>
      <p class="bx-meta">${d ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : ''}${` · Round ${g.round}`}${g.venue ? ' · ' + esc(g.venue) : ''}</p>
      ${rows.length ? side(a) + side(b) : '<div class="empty">No box score stored for this game.</div>'}
      <div class="bx-foot"><button class="btn" id="bxMatch">Open head to head</button></div></div>`;
    box.querySelectorAll('.pn').forEach(n => n.onclick = () => { closeBox(); openLogFor(n.dataset.id); });
    $('#bxMatch').onclick = () => { closeBox(); setMatchup(g.home, g.away, g.code); showTab('matchup'); };
    box.classList.add('on'); document.body.classList.add('bx-open');
  }
  function closeBox() { const b = $('#boxModal'); if (b) b.classList.remove('on'); document.body.classList.remove('bx-open'); }

  // ---------- MATCHUP ----------
  function initMatchup() {
    const codes = Object.keys(T).sort((a, b) => short(a).localeCompare(short(b)));
    const opts = codes.map(c => `<option value="${c}">${esc(short(c))}</option>`).join('');
    $('#mHome').innerHTML = opts; $('#mAway').innerHTML = opts;
    const nr = nextRound();
    MG.rounds = [...new Set(D.games.filter(g => !g.played).map(g => g.round))].filter(r => r >= nr).sort((a, b) => a - b).slice(0, 3);
    if (!MG.rounds.length) MG.rounds = [D.lastRound];
    $('#mGame').onchange = e => { const g = D.games.find(x => x.code == e.target.value); if (g) setMatchup(g.home, g.away, g.code); };
    $('#mHome').onchange = () => setMatchup($('#mHome').value, $('#mAway').value);
    $('#mAway').onchange = () => setMatchup($('#mHome').value, $('#mAway').value);

    const first = D.games.filter(g => g.round === nr && !g.played).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''))[0]
      || D.games.find(g => g.round === nr);
    if (first) setMatchup(first.home, first.away, first.code);
    showSub(mSub);
  }

  const MG = { rounds: [], r: null };
  function renderGames() {
    const g0 = $('#mGame').value, rs = MG.r != null && !MG.rounds.includes(MG.r) ? [...MG.rounds, MG.r].sort((a, b) => a - b) : MG.rounds, r = MG.r ?? rs[0];
    const gs = D.games.filter(g => g.round === r).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
    const when = g => g.played ? `${g.hs}–${g.as} · final` : g.utc ? new Date(g.utc).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'TBD';
    $('#mDays').innerHTML = PK.pills(rs.map(x => [x, 'Round ' + x]), r);
    $('#mGames').innerHTML = PK.scroll(PK.pills(gs.map(g => [g.code, `<span class="wg-t">${crest(g.home, '')}<b>${esc(tAb(g.home))}</b><i>vs</i><b>${esc(tAb(g.away))}</b>${crest(g.away, '')}</span><small>${when(g)}</small>`]), g0, 'wg-pills'));
  }
  $('#mDays').addEventListener('click', e => { const b = e.target.closest('.pk-pills button'); if (b) { MG.r = +b.dataset.v; renderGames(); } });
  $('#mGames').addEventListener('click', e => { const b = e.target.closest('.pk-pills button'), g = b && D.games.find(x => String(x.code) === b.dataset.v); if (g) setMatchup(g.home, g.away, g.code); });

  function setMatchup(h, a, code) {
    state.mHome = h; state.mAway = a;
    $('#mHome').value = h; $('#mAway').value = a;
    const g = code ? D.games.find(x => x.code === code) : D.games.find(x => x.home === h && x.away === a && !x.played) || null;
    $('#mGame').innerHTML = g ? `<option value="${esc(g.code)}"></option>` : '<option value=""></option>';
    $('#mGame').value = g ? g.code : '';
    MG.r = g ? g.round : null; renderGames();
    renderMatchup(g);
  }

  function renderMatchup(g) {
    const h = state.mHome, a = state.mAway, th = T[h], ta = T[a];
    const form = t => `<div class="form">${(t.form || []).map(r => `<span class="${r}">${r}</span>`).join('')}</div>`;
    const d = g?.utc ? new Date(g.utc) : null;
    $('#mHead').innerHTML = `
      <div class="mside" data-side="${esc(h)}">${crest(h, '')}<div class="nm"><a class="tml" data-t="${esc(h)}" title="Schedule & results">${esc(th.short)}</a></div><div class="rec">${th.w}-${th.l} · Home</div>${form(th)}</div>
      <div class="vs">VS<small>${g ? (g.played ? `Final ${g.hs}-${g.as}` : d ? `${fmtDay(d)}, ${fmtTime(d)}` : '') : 'Custom'}</small>${g ? `<small>Round ${g.round}</small>` : ''}</div>
      <div class="mside" data-side="${esc(a)}">${crest(a, '')}<div class="nm"><a class="tml" data-t="${esc(a)}" title="Schedule & results">${esc(ta.short)}</a></div><div class="rec">${ta.w}-${ta.l} · Away</div>${form(ta)}</div>`;

    GP.pair = '';
    renderGameProps();

    // comparison rows: [key, label, higherIsBetter, suffix]
    const rows = CMP_ROWS;
    $('#mCompare').innerHTML = rows.map(([k, lab, hib, suf = '']) => {
      const vh = th[k], va = ta[k];
      if (vh == null || va == null) return '';
      const better = vh === va ? 0 : (hib ? vh > va : vh < va) ? -1 : 1;
      const max = Math.max(Math.abs(vh), Math.abs(va)) || 1;
      const side = (v, r, cls, b) => `<div class="v ${cls} ${b ? 'better' : ''}"><span class="num">${n1(v)}${suf}<small>(${r ?? '–'})</small></span><span class="trk"><span class="fill" style="width:${Math.max(4, Math.abs(v) / max * 100)}%"></span></span></div>`;
      return `<div class="cmp">${side(vh, th.rank?.[k], 'l', better === -1)}<div class="lab">${lab}</div>${side(va, ta.rank?.[k], 'r', better === 1)}</div>`;
    }).join('');

    // DvP tables: what each defence allows
    const dvpTable = (team, vsName) => {
      const dv = D.dvp[team]; if (!dv) return '';
      return `<div class="dvp"><h3><b>${esc(short(team))}</b> defence · what ${esc(vsName)} can expect</h3>
        <table class="mini"><thead><tr><th>Pos</th>${STATS4.map(s => `<th>${s[1]}</th>`).join('')}</tr></thead><tbody>` +
        ['G', 'F', 'C'].map(p => `<tr><td><span class="pos ${p}">${p}</span> ${POS[p]}s</td>` + STATS4.map(([k]) => {
          const r = dv[p].rank?.[k];
          return `<td><span class="cell ${rankCls(r)}"><b>${n1(dv[p][k])}</b><i>#${r ?? '–'} · lg ${n1(D.dvpLeague[p][k])}</i></span></td>`;
        }).join('') + '</tr>').join('') + '</tbody></table></div>';
    };
    $('#mDvp').innerHTML = dvpTable(a, short(h)) + dvpTable(h, short(a));
    if (state.lt !== h && state.lt !== a) state.lt = h;
    const LT = state.lt, LO = LT === h ? a : h;
    $('#mLt').innerHTML = ''; headPick();
    $('#mVsDef').innerHTML = `vs ${crest(LO, '')}${esc(short(LO))} defence`;
    $('#mDvp2').innerHTML = dvpTable(LO, short(LT));
    $('#mDepthHome').innerHTML = depthChart(LT);
    document.querySelectorAll('.dc .pn').forEach(n => n.onclick = e => { e.stopPropagation(); const p0 = D.players.find(x => x.id === n.dataset.id); if (p0) hpOpen(p0); });
    renderH2H(); renderHP();
  }

  // ---------- DEPTH CHART ----------
  // Starting five = the five who started the team's most recent game (box-score start flags), so it is a real
  // lineup, not a guess from minutes. Anyone now listed Out is replaced by the healthy player who started most of
  // the last 10 games. Bench rows use the EuroLeague's own positions (Guard / Forward / Center), most minutes first.
  const DC_ROWS = [['G', 'Guards'], ['F', 'Forwards'], ['C', 'Centers']];
  function depthChart(team) {
    const F = Object.fromEntries(D.logFields.map((f, i) => [f, i]));
    const rows = D.log.filter(r => r[F.team] === team);
    const games = [...new Set(rows.map(r => r[F.utc] + '|' + r[F.game]))].sort().map(x => x.split('|')[1]);
    const gl10 = new Set(games.slice(-10)), lastG = games[games.length - 1], played = {}, st10 = {}, lastFive = [];
    rows.forEach(r => { const g = String(r[F.game]);
      if (g === String(lastG) && r[F.start]) lastFive.push(r[F.id]);
      if (!gl10.has(g)) return; if (r[F.min] > 0) played[r[F.id]] = (played[r[F.id]] || 0) + 1; if (r[F.start]) st10[r[F.id]] = (st10[r[F.id]] || 0) + 1; });
    const out = id => INJP[id] && INJP[id].status === 'Out';
    // players no longer on the club's roster are left out; a newcomer from another club is in even before his first game here
    const ps = D.players.filter(p => p.team === team && p.gp > 0 && !p.left && (played[p.id] || p.from || (INJP[p.id] && INJP[p.id].status !== 'Ready')));
    const byId = Object.fromEntries(ps.map(p => [p.id, p]));
    const five = lastFive.filter(id => byId[id] && !out(id)).map(id => byId[id]);
    const spare = ps.filter(p => !five.includes(p) && !out(p.id)).sort((x, y) => (st10[y.id] || 0) - (st10[x.id] || 0) || y.min - x.min);
    while (five.length < 5 && spare.length) five.push(spare.shift());
    const PO = { G: 0, F: 1, C: 2 };
    five.sort((x, y) => (PO[x.pos] ?? 1) - (PO[y.pos] ?? 1) || y.min - x.min);
    const cell = p => { if (!p) return '<td class="dc-e">–</td>'; const ij = INJP[p.id];
      const pill = ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}" title="${esc(ij.reason || '')}">${esc(ij.status)}</span>` : '';
      return `<td><span class="pn" data-id="${esc(p.id)}">${esc(p.name)}</span> <span class="pos ${p.pos}">${p.pos}</span>${pill}<i>${n1(p.min)} min · ${st10[p.id] || 0} start${st10[p.id] === 1 ? '' : 's'} in last 10</i></td>`; };
    const bench = DC_ROWS.map(([k]) => ps.filter(p => p.pos === k && !five.includes(p)).sort((x, y) => y.min - x.min));
    const cols = Math.max(5, ...bench.map(b => b.length));
    const th = Array.from({ length: cols }, (_, i) => `<th></th>`).join('');
    return `<h2 class="h2">${crest(team)}${esc(short(team))} depth chart <small>starting five from the last game · bench by minutes per game</small></h2>
      <div class="tablewrap" style="border:0;background:none"><table class="dc"><thead><tr><th class="t"></th>${th}</tr></thead><tbody>
      <tr class="dc-five"><th class="t">Starting five</th>${Array.from({ length: cols }, (_, i) => i < 5 ? cell(five[i]) : '<td class="dc-e"></td>').join('')}</tr>
      ${bench.map((b, i) => `<tr><th class="t">${DC_ROWS[i][1]}</th>${Array.from({ length: cols }, (_, k) => b[k] ? cell(b[k]) : '<td class="dc-e">–</td>').join('')}</tr>`).join('')}
      </tbody></table></div>`;
  }



  function playersVs(team, opp) {
    const ps = D.players.filter(p => p.team === team && p.gp > 0).sort((x, y) => y.min - x.min).slice(0, 10);   // the rotation: top 10 by minutes
    const dv = D.dvp[opp];
    const injList = (INJ?.teams?.[team] || []).filter(e => e.status !== 'Ready');
    const strip = injList.length ? `<div class="mi">${injList.map(e => `<span><span class="st-pill st-${esc(e.status)}">${esc(e.status)}</span> <b>${esc(e.name)}</b>${e.reason ? ' · ' + esc(e.reason) : ''}</span>`).join('')}</div>` : '';
    const body = ps.map(p => { const ij = INJP[p.id]; const pill = ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}" title="${esc(ij.reason || '')}">${esc(ij.status)}</span>` : '';
      return `<tr class="${ij && ij.status === 'Out' ? 'inj-out' : ''}">
      <td class="t"><span class="nm"><span class="pos ${p.pos}">${p.pos}</span><span><span class="pn" data-id="${esc(p.id)}">${esc(p.name)}</span>${pill}<span class="sub2">${p.gp} GP · ${n1(p.min)} min</span></span></span></td>` +
      STATS4.map(([k]) => {
        const r = dv?.[p.pos]?.rank?.[k];
        return `<td><div class="st"><b>${n1(p[k])}</b><span class="${rankCls(r)}" title="${esc(short(opp))} allows ${n1(dv?.[p.pos]?.[k])} ${k.toUpperCase()} per game to ${POS[p.pos]}s">#${r ?? '–'}</span></div></td>`;
      }).join('') + '</tr>'; }).join('');
    return `<h2 class="h2">${crest(team)}${esc(short(team))} lineup <small>top 10 by minutes · vs ${esc(short(opp))} defence </small></h2>
      ${strip}<div class="tablewrap" style="border:0;background:none"><table class="pm"><thead><tr><th class="t">Player</th>${STATS4.map(s => `<th>${s[1]}</th>`).join('')}</tr></thead>
      <tbody>${body || `<tr><td colspan="5" class="empty">No games played yet.</td></tr>`}</tbody></table></div>`;
  }

  // ---------- STANDINGS (worked out from the results) ----------
  const stState = { conf: 'E' };
  function standings(codes, upto) {
    const S = {};
    Object.keys(D.teams).forEach(c => S[c] = { c, w: 0, l: 0, pf: 0, pa: 0, hw: 0, hl: 0, aw: 0, al: 0, res: [] });
    const gs = D.games.filter(g => g.played && (g.phase || 'RS') === 'RS' && S[g.home] && S[g.away] && !/championship/i.test(g.note || '') && (!upto || (g.utc || '') <= upto))
      .sort((x, y) => (x.utc || '').localeCompare(y.utc || ''));
    gs.forEach(g => {
      const h = S[g.home], a = S[g.away], hw = g.hs > g.as;
      h.pf += g.hs; h.pa += g.as; a.pf += g.as; a.pa += g.hs;
      if (hw) { h.w++; h.hw++; a.l++; a.al++; } else { a.w++; a.aw++; h.l++; h.hl++; }
      h.res.push(hw ? 'W' : 'L'); a.res.push(hw ? 'L' : 'W');
    });
    const rows = codes.map(c => S[c]);
    rows.forEach(r => { r.gp = r.w + r.l; r.pct = r.gp ? r.w / r.gp : 0; r.diff = r.pf - r.pa;
      const last = r.res[r.res.length - 1]; let n = 0; for (let i = r.res.length - 1; i >= 0 && r.res[i] === last; i--) n++; r.strk = last ? last + n : '–'; });
    // order: win % (wins in the EuroLeague), ties broken by head-to-head wins then point difference among the tied teams
    const key = r => r.w;
    rows.sort((x, y) => key(y) - key(x));
    const out = [];
    for (let i = 0; i < rows.length;) {
      let j = i; while (j < rows.length && key(rows[j]) === key(rows[i])) j++;
      const grp = rows.slice(i, j);
      if (grp.length > 1) {
        const set = new Set(grp.map(r => r.c)), hh = {};
        grp.forEach(r => hh[r.c] = { w: 0, d: 0 });
        gs.forEach(g => { if (set.has(g.home) && set.has(g.away)) { const hw = g.hs > g.as;
          hh[hw ? g.home : g.away].w++; hh[g.home].d += g.hs - g.as; hh[g.away].d += g.as - g.hs; } });
        grp.sort((x, y) => hh[y.c].w - hh[x.c].w || hh[y.c].d - hh[x.c].d || y.diff - x.diff || y.pf - x.pf);
      }
      out.push(...grp); i = j;
    }
    return out;
  }
  function renderStandings() {
    const all = Object.keys(D.teams), EAST = [];
    const conf = stState.conf, codes = conf === 'L' || !EAST.length ? all : all.filter(c => (conf === 'E') === EAST.includes(c));
    const rows = standings(codes), zones = conf !== 'L';
    const lead = rows[0] || { w: 0, l: 0 };
    const pct = v => v.toFixed(3).replace(/^0/, '');
    const tags = r => r.res.slice(-5).map(x => `<span class="tag ${x === 'W' ? 'w' : 'l'}">${x}</span>`).join('');
    const nba = false;
    $('#stTable').innerHTML = `<thead><tr><th class="c">#</th><th class="t">Team</th>${nba ? '' : '<th class="hide-s">GP</th>'}<th>W</th><th>L</th><th class="hide-s">${nba ? 'Pct' : 'Win %'}</th>${nba ? '<th>GB</th>' : ''}
      <th class="hide-s">${nba ? 'PPG' : 'PF'}</th><th class="hide-s">${nba ? 'OPPG' : 'PA'}</th><th>${nba ? 'Diff' : '+/-'}</th><th class="hide-s">Home</th><th class="hide-s">Away</th><th class="t hide-s">Last ${5}</th><th>Strk</th></tr></thead><tbody>` +
      rows.map((r, i) => { const gb = ((lead.w - r.w) + (r.l - lead.l)) / 2, z = !zones ? '' : i < 6 ? 'po' : i < 10 ? 'pi' : '';
        const per = v => nba ? (r.gp ? (v / r.gp).toFixed(1) : '–') : v, df = nba ? (r.gp ? (r.diff / r.gp) : 0) : r.diff;
        return `<tr class="${z}${zones && (i === 5 || i === 9) ? ' cut' : ''}"><td class="c rk">${i + 1}</td><td class="t tm">${crest(r.c)}<a class="tml nm" data-t="${esc(r.c)}" title="Schedule & results">${esc(short(r.c))}</a></td>${nba ? '' : `<td class="hide-s">${r.gp}</td>`}
          <td><b>${r.w}</b></td><td>${r.l}</td><td class="hide-s">${pct(r.pct)}</td>${nba ? `<td>${gb ? gb.toFixed(1) : '–'}</td>` : ''}
          <td class="hide-s">${per(r.pf)}</td><td class="hide-s">${per(r.pa)}</td><td class="${df > 0 ? 'sp' : df < 0 ? 'sn' : ''}">${df > 0 ? '+' : ''}${nba ? df.toFixed(1) : df}</td>
          <td class="hide-s">${r.hw}-${r.hl}</td><td class="hide-s">${r.aw}-${r.al}</td><td class="t hide-s last">${tags(r)}</td><td class="${r.strk[0] === 'W' ? 'sp' : r.strk[0] === 'L' ? 'sn' : ''}">${r.strk}</td></tr>`; }).join('') + '</tbody>';
    const played = D.games.filter(g => g.played && (g.phase || 'RS') === 'RS').length;
    $('#stSub').textContent = `Regular season · after Round ${D.lastRound}`;
    document.querySelector('.st-legend').style.display = zones ? '' : 'none';
  }
  { const sc = $('#stConf'); if (sc) sc.onclick = e => { const b = e.target.closest('button'); if (!b) return; stState.conf = b.dataset.c;
      sc.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderStandings(); }; }

  // ---------- MATCHUP SUB-PAGES ----------
  const SUBS = ['cmp', 'h2h', 'props', 'lineups', 'players'];
  let mSub = 'cmp';
  try { mSub = localStorage.getItem('hubMSub') || 'cmp'; } catch (e) {}
  function showSub(v) {
    if (!SUBS.includes(v)) v = 'cmp';
    mSub = v; try { localStorage.setItem('hubMSub', v); } catch (e) {}
    document.querySelectorAll('#mSubtabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.s === v));
    SUBS.forEach(k => { $('#ms-' + k).hidden = k !== v; });
    if (v === 'h2h') renderH2H();
  }
  $('#mSubtabs').onclick = e => { const b = e.target.closest('button'); if (b) showSub(b.dataset.s); };

  // ---------- HEAD TO HEAD: every meeting in the stored history + this season's results ----------
  const H2H_URL = () => 'data/h2h.json';
  const PHASE = { RS: 'Regular', TS: 'Top 16', PI: 'Play-in', PO: 'Playoffs', FF: 'Final Four' };
  const h2hCache = {}, h2hOpt = { last: 0 };
  const h2hData = team => { const u = H2H_URL(team); return h2hCache[u] ||= fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null); };
  function renderH2H() {
    if (mSub !== 'h2h') return;
    const A = state.mHome, B = state.mAway, key = A + '|' + B, el = $('#mH2H');
    if (!el.innerHTML || el.dataset.k !== key) el.innerHTML = '<div class="empty">Loading every meeting…</div>';
    el.dataset.k = key;
    h2hData(A).then(j => {
      if (mSub !== 'h2h' || state.mHome + '|' + state.mAway !== key) return;
      const curLab = (s => `${s.slice(1)}-${String(+s.slice(1) + 1).slice(2)}`)(D.season);
      let gs = [];
      if (j) { const F = Object.fromEntries(j.fields.map((f, i) => [f, i]));
        gs = j.games.filter(r => (r[F.home] === A && r[F.away] === B) || (r[F.home] === B && r[F.away] === A))
          .map(r => ({ date: r[F.date], season: r[F.season], phase: r[F.phase], home: r[F.home], hs: r[F.hs], as: r[F.as], neutral: F.neutral != null && r[F.neutral] })); }
      D.games.filter(g => g.played && ((g.home === A && g.away === B) || (g.home === B && g.away === A)))
        .forEach(g => gs.push({ date: (g.local || g.day || g.utc || '').slice(0, 10), season: curLab, phase: g.phase || 'RS', home: g.home, hs: g.hs, as: g.as, neutral: false, cur: true, code: g.code }));
      gs.sort((x, y) => y.date.localeCompare(x.date));
      const all = gs.length;
      if (h2hOpt.last) gs = gs.slice(0, h2hOpt.last);
      const sel = `<label class="fld h2h-sel">Meetings <select id="h2hLast">${[[0, 'All since ' + (j ? j.from : curLab)], [10, 'Last 10'], [5, 'Last 5']].map(([v, l]) => `<option value="${v}"${v === h2hOpt.last ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
      const head = `<div class="h2h-h"><h2 class="h2">Past meetings</h2>${sel}</div>`;
      if (!gs.length) { el.innerHTML = head + `<div class="empty">${j ? 'No meetings between these teams since ' + j.from + '.' : 'History not available yet.'}</div>`; bind(); return; }
      const r = gs.map(g => { const aH = g.home === A, af = aH ? g.hs : g.as, bf = aH ? g.as : g.hs; return { ...g, aH, af, bf, m: af - bf, tot: g.hs + g.as }; });
      const rec = a => `${a.filter(x => x.m > 0).length}-${a.filter(x => x.m < 0).length}`;
      const avg = k => r.reduce((s, x) => s + x[k], 0) / r.length;
      const ha = r.filter(x => !x.neutral && x.aH), aw = r.filter(x => !x.neutral && !x.aH), last = r[0];
      const wn = a2 => a2.filter(x => x.m > 0).length, ls = a2 => a2.filter(x => x.m < 0).length;
      if (GP.pair !== A + '|' + B) { GP.pair = A + '|' + B; setProjection(); }
      const LA = GP.l.hcp, TL = GP.l.tot;
      // summary as a side-by-side table: A's number, the measure, B's number, with a bar for each side's share
      const row = (lab, x, y, f = v => v) => { const t = (+x || 0) + (+y || 0), px = t ? Math.round(x / t * 100) : 0, py = t ? 100 - px : 0, l = +x > +y ? 'lead' : '', q = +y > +x ? 'lead' : '';
        return `<tr><td class="r"><b class="${l}">${f(x, 0)}</b></td><td class="bar l"><i class="${l}" style="width:${px}%"></i></td><td class="lab">${lab}</td><td class="bar"><i class="${q}" style="width:${py}%"></i></td><td class="l"><b class="${q}">${f(y, 1)}</b></td></tr>`; };
      const cvA = r.filter(x => x.m + LA > 0).length, cvB = r.filter(x => x.m + LA < 0).length, ovN = r.filter(x => x.tot > TL).length, unN = r.filter(x => x.tot < TL).length;
      const kp = `<table class="tot"><thead><tr><th class="r" colspan="2"><span class="tot-t">${crest(A, '')}${esc(tAb(A))}</span></th><th class="lab">${r.length} meeting${r.length === 1 ? '' : 's'}</th><th class="l" colspan="2"><span class="tot-t">${esc(tAb(B))}${crest(B, '')}</span></th></tr></thead><tbody>
        ${row('Head to head wins', wn(r), ls(r))}${ha.length ? row(`Wins at ${esc(tAb(A))}`, wn(ha), ls(ha)) : ''}${row(`Points per game <em>avg total ${avg('tot').toFixed(1)}</em>`, avg('af').toFixed(1), avg('bf').toFixed(1))}
        ${row(`Covers at ${esc(tAb(A))} ${sgn(LA)}`, cvA, cvB)}${row(`Over / under ${TL}`, ovN, unN, (v, i) => v + (i ? ' under' : ' over'))}</tbody></table>`;
      const rows = r.map(x => { const hm = x.home, aw = hm === A ? B : A, hw = x.hs > x.as;
        const cA = x.m + LA, cov = cA > 0 ? A : cA < 0 ? B : null, ou = x.tot > TL ? 'Over' : x.tot < TL ? 'Under' : 'Push';
        return `<tr class="${x.cur ? 'venue bxr' : ''}"${x.cur ? ` data-g="${esc(x.code)}" title="Box score"` : ''}><td>${esc(x.season)}</td><td class="t">${PHASE[x.phase] || esc(x.phase || '')}</td>
        <td>${new Date(x.date + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</td>
        <td class="t pm-match"><span class="${hw ? 'w' : ''}">${crest(hm, '')}${esc(tAb(hm))}</span><i>${x.neutral ? 'v' : 'vs'}</i><span class="${hw ? '' : 'w'}">${crest(aw, '')}${esc(tAb(aw))}</span></td>
        <td class="pm-score"><b class="${hw ? 'w' : ''}">${x.hs}</b>–<b class="${hw ? '' : 'w'}">${x.as}</b></td>
        <td class="t">${cov ? `<span class="cov">${crest(cov, '')}${esc(tAb(cov))} ${sgn(cov === A ? LA : -LA)}</span>` : 'Push'}</td>
        <td>${x.tot}</td><td>${TL}</td><td class="${ou === 'Over' ? 'y' : ou === 'Under' ? 'n' : ''}">${ou}</td></tr>`; }).join('');
      el.innerHTML = head + kp + `<div class="tablewrap" style="border:0;background:none"><table class="gpl pm-tbl"><thead><tr><th>Season</th><th class="t">Stage</th><th>Date</th><th class="t">Home vs away</th><th>Score</th><th class="t">Covered (${esc(tAb(A))} ${sgn(LA)})</th><th>Total</th><th>O/U line</th><th>O/U</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      bind();
      function bind() { const s = $('#h2hLast'); if (s) s.onchange = e => { h2hOpt.last = +e.target.value; renderH2H(); }; }
    });
  }

  // ---------- GAME PROP CHECK ----------
  const half = x => Math.round(x * 2) / 2;
  const toHalf = x => Math.floor(x) + 0.5;   // totals always end in .5, so no pushes
  const sgn = x => (x > 0 ? '+' : '') + x;
  function teamGames(t) {
    return D.games.filter(g => g.played && (g.home === t || g.away === t))
      .sort((a, b) => (a.utc || '').localeCompare(b.utc || ''))
      .map(g => {
        const home = g.home === t, own = home ? g.hs : g.as, opp = home ? g.as : g.hs;
        return { g, home, own, opp, margin: own - opp, total: g.hs + g.as, oppCode: home ? g.away : g.home };
      });
  }
  // one market at a time, each with its own line (the defaults come from season scoring; overwrite with your bookie's)
  const GPS = [];
  const GP = { m: localStorage.getItem('gp.m') || 'hcp', l: {}, pair: '' };
  const GPM = [['hcp', 'Handicap'], ['tot', 'Total over/under'], ['home', 'Home over/under'], ['away', 'Away over/under']];
  const gDate = g => typeof dayLab === 'function' ? dayLab(g.round, { day: 'numeric', month: 'short' }) : 'R' + g.round;
  const tAb = c => (typeof ABR !== 'undefined' && ABR[c]) || c;
  function setProjection() {
    const h = T[state.mHome], a = T[state.mAway];
    GP.l = { hcp: -0.5, tot: 160.5, home: 80.5, away: 79.5 };
    if (!h?.gp || !a?.gp) return;
    const hp = (h.ppg + a.oppg) / 2 + 1, ap = (a.ppg + h.oppg) / 2 - 1;
    const spread = half(-(hp - ap));
    GP.l = { hcp: spread === 0 ? -0.5 : halfLine(spread), tot: toHalf(hp + ap), home: toHalf(hp), away: toHalf(ap) };
  }
  function gpBlock(t, o) {
    const rows = teamGames(t).map(r => ({ r, v: o.metric(r) }));
    const head = `<div class="pk-bh">${crest(t, '')}${esc(short(t))} game log</div>`;
    if (!rows.length) return `<div class="pk-block">${head}<p class="pk-empty">No games yet.</p></div>`;
    const ok = x => o.hit(x.v), ven = rows.filter(x => x.r.home === o.isHome);
    const avg = rows.reduce((s, x) => s + x.v, 0) / rows.length;
    GPS.push({ name: esc(short(t)) + (/points/.test(o.title) ? ` <i>${o.title.replace('points ', '')}</i>` : ''), line: o.lineLab, all: [rows.filter(ok).length, rows.length], ven: [ven.filter(ok).length, ven.length, o.isHome ? 'home' : 'away'],
      avg: o.col === 'Margin' ? sgn(+avg.toFixed(1)) : avg.toFixed(1), games: rows.map(x => ({ d: x.v - o.line, hit: ok(x) })) });
    const hl = /^[+-]/.test(o.lineLab) ? 'Cover ' + o.lineLab : 'Over ' + o.lineLab;
    const log = `<div class="tablewrap pk-log"><table class="gpl"><thead><tr><th>Date</th><th class="t">Opponent</th><th>Score</th><th>${o.col}</th><th>${hl}</th></tr></thead><tbody>${rows.slice().reverse().map(x => { const r = x.r, hit = ok(x);
      return `<tr class="${r.home === o.isHome ? 'venue' : ''} bxr" data-g="${esc(r.g.code)}" title="Box score"><td>${gDate(r.g)}</td><td class="t">${r.home ? 'vs' : '@'} ${crest(r.oppCode)}${esc(short(r.oppCode))}</td>
        <td><span class="tag ${r.margin > 0 ? 'w' : 'l'}">${r.margin > 0 ? 'W' : 'L'}</span> ${r.own}-${r.opp}</td><td>${o.col === 'Margin' ? sgn(x.v) : x.v}</td><td class="${hit ? 'y' : 'n'}">${hit ? '✓' : '✗'}</td></tr>`; }).join('')}</tbody></table></div>`;
    return `<div class="pk-block">${head}${log}</div>`;
  }
  function renderGameProps() {
    const H = state.mHome, W = state.mAway, m = GP.m;
    if (GP.pair !== H + '|' + W || GP.l[m] == null) { GP.pair = H + '|' + W; setProjection(); }
    $('#gpMkts').innerHTML = PK.pills(GPM, m);
    const inp = $('#gpLine'); if (document.activeElement !== inp) inp.value = GP.l[m]; inp._jumps && inp._jumps();
    const L = parseFloat(inp.value);
    $('#gpLineLab').textContent = { hcp: 'Handicap ' + tAb(H), tot: 'Total points', home: tAb(H) + ' points', away: tAb(W) + ' points' }[m];
    const B = (t, o) => gpBlock(t, { isHome: t === H, ...o });
    let out = ''; GPS.length = 0;
    if (m === 'hcp') out = [[H, L], [W, -L]].map(([t, l]) => B(t, { col: 'Margin', title: 'margin', chip: `${esc(tAb(t))} ${sgn(l)}`, metric: r => r.margin, hit: v => v + l > 0, line: -l, lineLab: sgn(l), chartT: 'Margin' })).join('');
    else if (m === 'tot') out = [H, W].map(t => B(t, { col: 'Total', title: 'game totals', chip: 'o' + L, metric: r => r.total, hit: v => v > L, line: L, lineLab: '' + L, chartT: 'Game total' })).join('');
    else { const S = m === 'home' ? H : W, O = S === H ? W : H;
      out = B(S, { col: 'Scored', title: 'points scored', chip: `${esc(tAb(S))} scores o${L}`, metric: r => r.own, hit: v => v > L, line: L, lineLab: '' + L, chartT: 'Points scored' })
          + B(O, { col: 'Allowed', title: 'points allowed', chip: `${esc(tAb(O))} allows o${L}`, metric: r => r.opp, hit: v => v > L, line: L, lineLab: '' + L, chartT: 'Points allowed' }); }
    $('#gpOut').innerHTML = PK.cover(GPS, { title: m === 'hcp' ? 'Cover rate' : 'Over rate', avgLab: { hcp: 'Avg margin', tot: 'Avg total', home: 'Avg points', away: 'Avg points' }[m] }) + `<div class="pk-two">${out}</div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('#gpMkts button'); if (!b) return; GP.m = b.dataset.v; try { localStorage.setItem('gp.m', GP.m); } catch (err) {} renderGameProps(); });

  // ---------- INJURIES ----------
  const ST = ['Out', 'Doubtful', 'Uncertain', 'Game-time', 'Ready'];
  const iState = { status: '' };
  function initInjuries() {
    if (!INJ) { $('#injList').innerHTML = '<div class="empty">No injury report loaded yet.</div>'; return; }
    const pub = INJ.published || INJ.fetched;
    $('#injStamp').textContent = `Updated ${new Date(pub).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` +
      (INJ.fetched ? ` · pulled ${new Date(INJ.fetched).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '');
    if (INJ.source) $('#injCredit').href = INJ.source;
    const codes = Object.keys(T).sort((a, b) => short(a).localeCompare(short(b)));
    $('#iTeam').innerHTML = '<option value="">All</option>' + codes.map(c => `<option value="${c}">${esc(short(c))}</option>`).join('');
    const counts = s => Object.values(INJ.teams).flat().filter(e => !s || e.status === s).length;
    $('#iStatus').innerHTML = `<button class="chip all on" data-s="">All ${counts('')}</button>` +
      ST.map(s => `<button class="chip" data-s="${s}"><span class="st-pill st-${s}">${s}</span> ${counts(s)}</button>`).join('');
    $('#iStatus').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; iState.status = b.dataset.s;
      $('#iStatus').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); renderInjuries(); };
    $('#iTeam').onchange = renderInjuries;
    $('#iTeamChips').innerHTML = `<button class="chip all on" data-t="">All teams</button>` + codes.map(c => `<button class="chip" data-t="${c}">${crest(c)}${esc(short(c))}</button>`).join('');
    $('#iTeamChips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; $('#iTeam').value = b.dataset.t;
      $('#iTeamChips').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); renderInjuries(); };
    renderInjuries();
  }
  // Owner-only manual update: the button shows on devices that opened the hub once with ?admin
  // (?admin=0 hides it again). It opens the GitHub workflow page, where the owner taps
  // "Run workflow"; no key lives in this public page. The page then waits for the new report.
  function initInjRun() {
    let admin = false;
    try {
      const q = new URLSearchParams(location.search).get('admin');
      if (q !== null) localStorage.setItem('hubAdmin', q === '0' ? '' : '1');
      admin = !!localStorage.getItem('hubAdmin');
    } catch (e) {}
    const btn = $('#injRun'); btn.hidden = !admin;
    btn.onclick = () => {
      window.open('https://github.com/pzacsweeps/euroleague-hub/actions/workflows/update-injuries.yml', '_blank', 'noopener');
      const was = INJ?.fetched || '', t0 = Date.now(), w = $('#injWait');
      w.hidden = false; w.textContent = 'On GitHub tap "Run workflow". This page reloads when the new report is live (2-4 min)…';
      clearInterval(initInjRun.timer);
      initInjRun.timer = setInterval(async () => {
        try {
          const j = await (await fetch('data/injuries.json?t=' + Date.now(), { cache: 'no-store' })).json();
          if (j.fetched && j.fetched !== was) { clearInterval(initInjRun.timer); location.reload(); return; }
        } catch (e) {}
        if (Date.now() - t0 > 10 * 60 * 1000) { clearInterval(initInjRun.timer); w.textContent = 'No new report yet. Check the run on GitHub, then refresh.'; }
      }, 20000);
    };
  }
  function nextGameOf(t) {
    return D.games.filter(g => !g.played && (g.home === t || g.away === t)).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''))[0];
  }
  function renderInjuries() {
    const team = $('#iTeam').value;
    const codes = team ? [team] : Object.keys(T);
    const cards = codes.map(c => ({ c, g: nextGameOf(c), list: (INJ.teams[c] || []).filter(e => !iState.status || e.status === iState.status) }))
      .sort((a, b) => ((a.g?.utc || 'z').localeCompare(b.g?.utc || 'z')) || short(a.c).localeCompare(short(b.c)));
    const html = cards.map(({ c, g, list }) => {
      if (iState.status && !list.length) return '';
      const nx = g ? `<span class="nx">R${g.round} ${g.home === c ? 'vs' : '@'} <b>${esc(short(g.home === c ? g.away : g.home))}</b><br>${new Date(g.utc).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} ${fmtTime(new Date(g.utc))}</span>` : '';
      const rows = list.map(e => `<div class="injr">
          <span class="pos ${e.pos.includes('C') ? 'C' : /F/.test(e.pos) ? 'F' : 'G'}">${esc(e.pos)}</span>
          <span class="who">${e.pid ? `<span class="pn" data-id="${esc(e.pid)}">${esc(e.name)}</span>` : `<span class="nm0">${esc(e.name)}</span>`}
            <span class="st-pill st-${esc(e.status)}">${esc(e.status)}</span>
            <span class="meta">${e.reason ? `<em>${esc(e.reason)}</em>` : 'No reason given'}${e.pid ? ` · ${n1(e.pts)} pts, ${n1(e.min)} min in ${e.gp} GP` : ' · no EuroLeague minutes'}</span></span>
          <span class="rt"><b>${esc(e.round)}</b>${e.back ? 'Back: ' + esc(e.back) : ''}</span>
        </div>`).join('');
      return `<div class="injt"><div class="injt-h">${crest(c, '')}<a class="tml" data-t="${esc(c)}" title="Schedule & results">${esc(short(c))}</a>${nx}</div>${rows || '<p class="hint" style="padding:8px 0 2px">No players listed.</p>'}</div>`;
    }).join('');
    $('#injList').innerHTML = html || '<div class="empty">No players match these filters.</div>';
    $('#injList').querySelectorAll('.pn').forEach(n => n.onclick = () => openLogFor(n.dataset.id));
  }

  // ---------- GAME LOG ----------
  const PSTATS = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['fg3m', '3PT made'], ['pra', 'Pts+Reb+Ast'],
    ['stl', 'Steals'], ['blk', 'Blocks'], ['tov', 'Turnovers'], ['fgm', 'FG made'], ['fga', 'FG attempted'],
    ['fg2m', '2PT made'], ['fg2a', '2PT attempted'], ['fg3a', '3PT attempted'], ['ftm', 'FT made'], ['fta', 'FT attempted'],
    ['pf', 'Fouls'], ['dd', 'Double-double'], ['td', 'Triple-double']];
  const STATLAB = Object.fromEntries(PSTATS.map(([k, l]) => [k, l.toLowerCase()]));
  const YESNO = { dd: 1, td: 1 };
  const sval = (r, k) => k === 'pra' ? r.pts + r.reb + r.ast : (r[k] || 0);
  // columns lit up in the log for each stat
  const LIT = { pra: ['pts', 'reb', 'ast'], dd: ['pts', 'reb', 'ast', 'stl', 'blk'], td: ['pts', 'reb', 'ast', 'stl', 'blk'], fg2m: ['fgm'], fg2a: ['fga'] };
  // a sensible line for a stat: the player's average (in the games shown) rounded to the nearest .5;
  // with no player picked, the average of regular rotation players (20+ minutes)
  function suggestLine(k) {
    if (YESNO[k]) return 0.5;
    const q = $('#lPlayer').value.trim().toLowerCase(), p = q && D.players.find(x => x.name.toLowerCase() === q);
    let rows = p ? L.filter(r => r.id === p.id) : L.filter(r => r.min >= 20);
    const last = +$('#lLast').value;
    if (p && last) rows = rows.slice().sort((a, b) => b.round - a.round).slice(0, last);
    if (!rows.length) return parseFloat($('#pLine').value) || 0.5;
    const avg = rows.reduce((s, r) => s + sval(r, k), 0) / rows.length;
    return Math.max(0.5, Math.round(avg - 0.5) + 0.5);
  }
  const setLine = () => { $('#pLine').value = suggestLine($('#pStat').value); if ($('#pLine')._jumps) $('#pLine')._jumps(); };
  function initLog() {
    const codes = Object.keys(T).sort((a, b) => short(a).localeCompare(short(b)));
    $('#lTeam').innerHTML = '<option value="">All teams</option>' + codes.map(c => `<option value="${c}">${esc(short(c))}</option>`).join('');
    fillPlayerList();
    $('#lTeam').onchange = () => { $('#lPlayer').value = ''; fillPlayerList(); renderLog(); };
    $('#lPos').onchange = renderLog;
    $('#lLast').onchange = renderLog;
    $('#lPlayer').oninput = () => { const q = $('#lPlayer').value.trim().toLowerCase(); if (D.players.some(x => x.name.toLowerCase() === q)) setLine(); renderLog(); };
    $('#lReset').onclick = () => { $('#lTeam').value = ''; $('#lPos').value = ''; $('#lPlayer').value = ''; $('#lLast').value = '0'; fillPlayerList(); renderLog(); };
    $('#pStat').innerHTML = PSTATS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    $('#pStat').onchange = () => { setLine(); renderLog(); }; setLine(); $('#pLine').oninput = renderLog;
    $('#pStats').onclick = e => { const b = e.target.closest('.pk-pills button'); if (!b) return; $('#pStat').value = b.dataset.v; $('#pStat').dispatchEvent(new Event('change')); };
    $('#pLine').onchange = () => { const v = parseFloat($('#pLine').value); if (!isNaN(v)) $('#pLine').value = toHalf(v); renderLog(); }; $('#pMin').onchange = renderLog;
    // no player picked: the hit rate ranking; one player picked: his game log (all games are in the box scores)
    renderLog();
  }
  function fillPlayerList() {
    const t = $('#lTeam').value;
    $('#lPlayers').innerHTML = D.players.filter(p => !t || p.team === t).sort((a, b) => a.name.localeCompare(b.name))
      .map(p => `<option value="${esc(p.name)}">${p.left ? 'Left ' + esc(short(p.left)) : esc(short(p.team))} · ${POS[p.pos]}</option>`).join('');
  }
  function openLogFor(id) {
    const p = D.players.find(x => x.id === id); if (!p) return;
    $('#lTeam').value = ''; $('#lPos').value = ''; fillPlayerList(); $('#lPlayer').value = p.name;
    setLine(); showTab('log'); renderLog();
  }

  // one player: hit rate in all games and at the venue of his team's next game, plus the last 5 / 10 chart
  function playerDetail(p) {
    const k = $('#pStat').value; let line = parseFloat($('#pLine').value); if (isNaN(line)) return ''; line = toHalf(line);
    const rows = L.filter(r => r.id === p.id).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
    if (!rows.length) return '';
    const ok = r => sval(r, k) > line, ng = nextGameOf(p.team), nh = ng ? ng.home === p.team : true;
    const ven = rows.filter(r => (r.ha === 'H') === nh);
    const avg = rows.reduce((s, r) => s + sval(r, k), 0) / rows.length;
    const lab = PSTATS.find(x => x[0] === k)[1];
    const tiles = `<div class="pk-tiles">${PK.tile('All games', rows.filter(ok).length, rows.length)}${PK.tile(nh ? 'Home games' : 'Away games', ven.filter(ok).length, ven.length, ng ? 'next game ' + (nh ? 'home' : 'away') : '')}${PK.stat('Season avg', YESNO[k] ? Math.round(avg * 100) + '%' : avg.toFixed(1), rows.length + ' games')}</div>`;
    const ch = PK.chart(rows.map(r => ({ v: sval(r, k), hit: ok(r), lab: (r.ha === 'H' ? '' : '@') + esc(tAb(r.opp)), sub: gDate(r), cls: 'bxl', attrs: `data-g="${esc(r.game)}" title="Box score"` })), line, { title: esc(lab), lineLab: '' + line });
    return `<div class="card pk-card">${tiles}${ch}</div>`;
  }

  const COLS = [['round', 'Rd'], ['utc', 'Date', 't'], ['name', 'Player', 't'], ['pos', 'Pos'], ['team', 'Team', 't'], ['opp', 'Opp', 't'], ['res', 'Res'],
    ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fgm', 'FGM'], ['fga', 'FGA'], ['fg3m', '3PM'], ['fg3a', '3PA'], ['ftm', 'FTM'], ['fta', 'FTA'], ['stl', 'STL'], ['blk', 'BLK'], ['tov', 'TOV'], ['pf', 'PF'], ['pir', 'PIR']];

  function renderLog() {
    const t = $('#lTeam').value, pos = $('#lPos').value, q = $('#lPlayer').value.trim().toLowerCase(), last = +$('#lLast').value;
    let rows = L.filter(r => (!t || r.team === t) && (!pos || r.pos === pos) && (!q || r.name.toLowerCase().includes(q)));
    const exact = q && D.players.find(p => p.name.toLowerCase() === q);
    if (exact) rows = rows.filter(r => r.id === exact.id);
    if (last) {
      // last N games per player
      const by = {}; rows.slice().sort((a, b) => b.round - a.round).forEach(r => { (by[r.id] ||= []); if (by[r.id].length < last) by[r.id].push(r); });
      rows = Object.values(by).flat();
    }
    const { k, dir } = state.sort;
    rows.sort((a, b) => { const x = a[k], y = b[k]; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir || b.round - a.round || b.pts - a.pts; });

    // single player: summary + prop check
    const ids = new Set(rows.map(r => r.id));
    const single = ids.size === 1 && rows.length;
    $('#pViewWrap').hidden = !!single;
    $('#pStats').innerHTML = PK.scroll(PK.pills(PSTATS, $('#pStat').value));
    $('#pDetail').innerHTML = single && exact ? playerDetail(exact) : '';
    let hitKey = $('#pStat').value, line = parseFloat($('#pLine').value);
    if (!isNaN(line)) line = toHalf(line);
    if (!single && state.pView === 'rank') { $('#logSummary').innerHTML = ''; return renderRanking(rows, hitKey, line); }
    if (single) {
      const r0 = rows[0], n = rows.length, avg = f => (rows.reduce((s, r) => s + r[f], 0) / n).toFixed(1);
      const pct = (m, a) => { const A = rows.reduce((s, r) => s + (r[a] || 0), 0); return A ? (100 * rows.reduce((s, r) => s + (r[m] || 0), 0) / A).toFixed(1) + '%' : '–'; };
      const pl0 = D.players.find(x => x.id === r0.id) || {};
      const tm0 = pl0.left ? `Left ${esc(short(pl0.left))}` : pl0.from ? `${esc(short(pl0.team))} (from ${esc(short(pl0.from))})` : esc(short(r0.team));
      $('#logSummary').innerHTML = `<div class="stat who"><span>${tm0} · ${POS[r0.pos]}</span><b>${esc(r0.name)}</b></div>` +
        [['GP', n], ['MIN', avg('min')], ['PTS', avg('pts')], ['REB', avg('reb')], ['AST', avg('ast')], ['3PM', avg('fg3m')],
         ['FG%', pct('fgm', 'fga')], ['3P%', pct('fg3m', 'fg3a')], ['FT%', pct('ftm', 'fta')],
         ['STL', avg('stl')], ['BLK', avg('blk')], ['TOV', avg('tov')]]
          .map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
      const val = r => sval(r, hitKey);
      if (!isNaN(line)) {
        const hits = rows.filter(r => val(r) > line).length;
        $('#pOut').textContent = hits >= 0 ? '' : '';   // the tiles below show it
      } else $('#pOut').textContent = '';
    } else {
      $('#logSummary').innerHTML = '';
      const pv = r => sval(r, hitKey);
      $('#pOut').innerHTML = isNaN(line) ? '' : `<b>${rows.filter(r => pv(r) > line).length}/${rows.length}</b> lines went over`;
    }

    // single player: every game his team played since he joined, with DNP for the ones he sat out
    let all = rows;
    if (single && exact) {
      const mine = L.filter(r => r.id === exact.id).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
      const moved = [...mine].reverse().find(r => r.team !== exact.team);           // traded: start after his last game for the old team
      const from = last && rows.length ? rows.reduce((m, r) => (r.utc < m ? r.utc : m), rows[0].utc) : (moved ? moved.utc : '');
      const have = new Set(mine.map(r => String(r.game)));
      const dnp = D.games.filter(g => g.played && (g.home === exact.team || g.away === exact.team) && !have.has(String(g.code)) && (g.utc || '') > from)
        .map(g => { const h = g.home === exact.team, won = h ? g.hs > g.as : g.as > g.hs;
          return { dnp: true, round: g.round, game: g.code, utc: g.utc, team: exact.team, opp: h ? g.away : g.home, ha: h ? 'H' : 'A', res: won ? 'W' : 'L', id: exact.id, name: exact.name, pos: exact.pos }; });
      if (dnp.length) {
        all = rows.concat(dnp);
        const byDate = k === 'utc' || k === 'round';
        all.sort((a, b) => byDate ? ((a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * dir) : (!!a.dnp - !!b.dnp) || ((typeof a[k] === 'string' ? a[k].localeCompare(b[k]) : a[k] - b[k]) * dir) || (b.utc || '').localeCompare(a.utc || ''));
      }
    }
    const shown = all.slice(0, 600);
    const head = `<thead><tr>${COLS.map(([c, lab, cls]) => `<th class="${cls || ''} ${c === k ? 'sorted' : ''}" data-k="${c}">${lab}${c === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead>`;
    const statCls = (r, c) => {
      if (!hitKey || isNaN(line)) return '';
      if (!(LIT[hitKey] || [hitKey]).includes(c)) return '';
      const v = sval(r, hitKey);
      return v > line ? 'hit' : 'miss';
    };
    const statStart = COLS.findIndex(c => c[0] === 'min');
    const body = shown.map(r => r.dnp ? `<tr class="dnp">` + COLS.slice(0, statStart).map(([c, , cls]) => {
      let v = r[c];
      if (c === 'utc') v = r.utc ? `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${new Date(r.utc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</a>` : '';
      else if (c === 'name') v = esc(r.name);
      else if (c === 'pos') v = `<span class="pos ${r.pos}">${r.pos}</span>`;
      else if (c === 'team') v = `<a class="tml" data-t="${esc(r.team)}" title="Schedule & results">${crest(r.team)}${esc(short(r.team))}</a>`;
      else if (c === 'opp') v = `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${(r.ha === 'A' ? '@ ' : 'vs ') + esc(short(r.opp))}</a>`;
      else if (c === 'res') v = `<span class="tag ${r.res.toLowerCase()}">${r.res}</span>`;
      return `<td class="${cls || ''}">${v}</td>`; }).join('') + `<td class="t dnp-c" colspan="${COLS.length - statStart}">DNP · did not play</td></tr>` : `<tr>` + COLS.map(([c, , cls]) => {
      let v = r[c];
      if (c === 'utc') v = r.utc ? `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${new Date(r.utc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</a>` : '';
      else if (c === 'name') v = `<span class="pn" data-id="${esc(r.id)}">${esc(r.name)}</span>`;
      else if (c === 'pos') v = `<span class="pos ${r.pos}">${r.pos}</span>`;
      else if (c === 'team') v = `<a class="tml" data-t="${esc(r.team)}" title="Schedule & results">${crest(r.team)}${esc(short(r.team))}</a>`;
      else if (c === 'opp') v = `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${(r.ha === 'A' ? '@ ' : 'vs ') + esc(short(r.opp))}</a>`;
      else if (c === 'res') v = `<span class="tag ${r.res.toLowerCase()}">${r.res}</span>`;
      else if (c === 'min') v = (+v).toFixed(1);
      return `<td class="${cls || ''} ${statCls(r, c)}">${v}</td>`;
    }).join('') + '</tr>').join('');
    $('#logTable').innerHTML = head + `<tbody>${body || `<tr><td colspan="${COLS.length}" class="empty">No games match these filters.</td></tr>`}</tbody>`;
    $('#logTable').querySelectorAll('th').forEach(th => th.onclick = () => {
      const kk = th.dataset.k;
      state.sort = { k: kk, dir: state.sort.k === kk ? -state.sort.dir : (['name', 'team', 'opp', 'pos'].includes(kk) ? 1 : -1) };
      renderLog();
    });
    $('#logTable').querySelectorAll('.pn').forEach(n => n.onclick = () => openLogFor(n.dataset.id));
    const dnpN = all.length - rows.length;
    $('#logCount').textContent = (dnpN ? `${dnpN} game${dnpN > 1 ? 's' : ''} missed (DNP) · ` : '') + (rows.length > shown.length ? `Showing ${shown.length} of ${rows.length} rows` : '');
  }

  function renderRanking(rows, hitKey, line) {
    const minG = +$('#pMin').value;
    const val = r => sval(r, hitKey);
    const by = {};
    rows.slice().sort((a, b) => a.round - b.round).forEach(r => (by[r.id] ||= []).push(r));
    const gone = new Set(D.players.filter(p => p.left).map(p => p.id));   // no longer on a roster: not in the ranking
    let list = Object.values(by).filter(g => g.length >= minG && !gone.has(g[0].id)).map(g => {
      const r0 = g[g.length - 1], n = g.length, hits = isNaN(line) ? 0 : g.filter(r => val(r) > line).length;
      return { id: r0.id, name: r0.name, pos: r0.pos, team: r0.team, n, hits, pct: isNaN(line) ? 0 : hits / n * 100,
        avg: g.reduce((s, r) => s + val(r), 0) / n, min: g.reduce((s, r) => s + r.min, 0) / n,
        l5: g.slice(-5).map(r => !isNaN(line) && val(r) > line) };
    });
    const { k, dir } = state.rSort;
    list.sort((a, b) => ((typeof a[k] === 'string' ? a[k].localeCompare(b[k]) : a[k] - b[k]) * dir) || (b.pct - a.pct) || (b.hits - a.hits) || (b.avg - a.avg));
    const cls = p => p >= 70 ? 'good' : p <= 35 ? 'bad' : '';
    const RC = [['rk', '#'], ['name', 'Player', 't'], ['pos', 'Pos'], ['team', 'Team', 't'], ['n', 'GP'], ['hits', 'Over'], ['pct', 'Hit %'], ['avg', 'Avg'], ['l5', 'Last 5', 't'], ['min', 'MIN']];
    const head = `<thead><tr>${RC.map(([c, lab, cl]) => `<th class="${cl || ''} c-${c} ${c === k ? 'sorted' : ''}" data-k="${c}">${lab}${c === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead>`;
    const body = list.slice(0, 400).map((p, i) => { const ij = INJP[p.id];
      const pill = ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}" title="${esc(ij.reason || '')}">${esc(ij.status)}</span>` : '';
      return `<tr><td class="rk c-rk">${i + 1}</td>
        <td class="t c-name"><span class="mcrest">${crest(p.team)}</span><span class="pn" data-id="${esc(p.id)}">${esc(p.name)}</span>${pill}</td>
        <td class="c-pos"><span class="pos ${p.pos}">${p.pos}</span></td>
        <td class="t c-team">${crest(p.team)}<span class="tn">${esc(short(p.team))}</span></td>
        <td class="c-n">${p.n}</td><td>${isNaN(line) ? '–' : p.hits + '/' + p.n}</td>
        <td class="hr ${isNaN(line) ? '' : cls(p.pct)}">${isNaN(line) ? '–' : Math.round(p.pct) + '%'}</td>
        <td>${p.avg.toFixed(1)}</td>
        <td class="t c-l5"><span class="l5">${p.l5.map(h => `<i class="${h ? 'y' : ''}"></i>`).join('')}</span></td>
        <td class="c-min">${p.min.toFixed(1)}</td></tr>`; }).join('');
    $('#logTable').innerHTML = head + `<tbody>${body || `<tr><td colspan="${RC.length}" class="empty">No players match these filters.</td></tr>`}</tbody>`;
    $('#logTable').querySelectorAll('th').forEach(th => th.onclick = () => {
      const kk = th.dataset.k; if (kk === 'rk' || kk === 'l5') return;
      state.rSort = { k: kk, dir: state.rSort.k === kk ? -state.rSort.dir : (['name', 'team', 'pos'].includes(kk) ? 1 : -1) };
      renderLog();
    });
    $('#logTable').querySelectorAll('.pn').forEach(n => n.onclick = () => openLogFor(n.dataset.id));
    const strong = isNaN(line) ? 0 : list.filter(p => p.pct >= 70).length;
    $('#pOut').innerHTML = isNaN(line) ? '' : `<b>${strong}</b> of ${list.length} players over in 70%+ of games`;
    const what = YESNO[hitKey] ? `had a ${STATLAB[hitKey]}` : `went over ${isNaN(line) ? '' : line + ' '}${STATLAB[hitKey]}`;
    $('#logCount').textContent = '';
  }

  /* ---------- line steppers ----------
     Big − / + buttons either side of every line (1 per tap; hold to keep going, faster the longer you hold),
     quick jumps underneath (e.g. −10 −5 +5 +10), keyboard arrows and the mouse wheel. Every line ends in .5. */
  const halfLine = v => { v = parseFloat(v); return isNaN(v) ? v : Math.floor(v) + 0.5; };
  function stepper(id, jumps, min) {
    const inp = document.getElementById(id);
    if (!inp || inp.dataset.stp) return;
    inp.dataset.stp = '1'; inp.type = 'text'; inp.setAttribute('inputmode', 'decimal'); inp.autocomplete = 'off';
    const live = () => document.getElementById(id) || inp;          // the page may redraw the input while a button is held
    const box = document.createElement('div'); box.className = 'stp-box';
    const wrap = document.createElement('div'); wrap.className = 'stp';
    inp.parentNode.insertBefore(box, inp); box.append(wrap);
    const btn = (t, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'stp-b'; b.textContent = t; b.dataset.d = d; b.setAttribute('aria-label', d > 0 ? 'Raise line' : 'Lower line'); return b; };
    { const lb = inp.closest('label'); if (lb) lb.addEventListener('click', e => { if (!e.target.closest('button, input')) e.preventDefault(); }); }   // the caption must not press the first button
    const minus = btn('−', -1), plus = btn('+', 1);
    wrap.append(minus, inp, plus);
    const jn = document.createElement('div'); jn.className = 'stp-j jneg'; box.insertBefore(jn, wrap);
    const jw = document.createElement('div'); jw.className = 'stp-j jpos'; box.append(jw);
    const cur = () => { const v = parseFloat(live().value); return isNaN(v) ? (min != null ? min : 0.5) : v; };
    const set = v => { if (min != null && v < min) v = min; const el = live(); el.value = halfLine(v);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const draw = () => { const js = jumps ? jumps() : []; jn.hidden = jw.hidden = !js.length;
      jn.innerHTML = js.slice().reverse().map(j => `<button type="button" data-d="${-j}">−${j}</button>`).join('');
      jw.innerHTML = js.map(j => `<button type="button" data-d="${j}">+${j}</button>`).join(''); };
    draw(); inp._jumps = draw;
    [jn, jw].forEach(x => x.addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(cur() + Number(b.dataset.d)); }));
    let t = null, n = 0;
    const stop = () => { clearTimeout(t); t = null; };
    const go = d => { set(cur() + d); n++; t = setTimeout(() => go(d), n < 3 ? 380 : n < 10 ? 140 : 60); };
    // a tap moves one step; holding for half a second keeps going. Acting on the tap (not on touch-down) means scrolling past a button never changes the line.
    let held = false;
    [minus, plus].forEach(b => {
      b.addEventListener('pointerdown', () => { stop(); n = 0; held = false; t = setTimeout(() => { held = true; go(Number(b.dataset.d)); }, 450); });
      b.addEventListener('click', () => { stop(); if (held) { held = false; return; } set(cur() + Number(b.dataset.d)); });
      b.addEventListener('contextmenu', e => e.preventDefault());
      ['touchend', 'touchcancel'].forEach(x => b.addEventListener(x, stop));   // still reaches the button if the page redrew under the finger
    });
    ['pointerup', 'pointercancel', 'blur'].forEach(x => window.addEventListener(x, stop));
    wrap.addEventListener('pointerleave', stop);
    inp.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(cur() + (e.key === 'ArrowUp' ? 1 : -1)); } });
    inp.addEventListener('wheel', e => { if (document.activeElement !== inp) return; e.preventDefault(); set(cur() + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (!isNaN(v) && v !== halfLine(v)) { inp.value = halfLine(v); inp.dispatchEvent(new Event('input', { bubbles: true })); } });
  }

  // which quick jumps each player stat gets (the − / + buttons always move 1)
  const JUMPS = { pts: [5], pra: [5, 10], reb: [3], ast: [3], fga: [3], fg2a: [3], fgm: [2], fg2m: [2], fg3a: [2], fta: [2], ftm: [2] };
  stepper('pLine', () => JUMPS[$('#pStat').value] || [], 0.5);
  stepper('gpLine', () => [5, 10]);
  $('#gpLine').addEventListener('input', () => { let v = parseFloat($('#gpLine').value); if (isNaN(v)) return; if (GP.m !== 'hcp' && v < 0.5) { v = 0.5; $('#gpLine').value = v; } GP.l[GP.m] = v; renderGameProps(); if (mSub === 'h2h') renderH2H(); });
  PK.onN(() => { renderGameProps(); renderHP(); if (curTab === 'log') renderLog(); });
  $('#pStat').addEventListener('change', () => $('#pLine')._jumps && $('#pLine')._jumps());

  /* ---------- player picker: a team's players by position (most minutes first), opens and closes ---------- */
  const PICKN = { G: 2, F: 2, C: 1 };
  let pickOpen = false;
  function renderPick() {
    const box = $('#lPick'); if (!box || !D) return;
    { const who0 = $('#lPlayer').value.trim().toLowerCase(), wp0 = who0 && D.players.find(p => p.name.toLowerCase() === who0);
      const cur = $('#lTeam').value || (wp0 && wp0.team) || '';
      const codes = Object.keys(T).sort((a, b) => tAb(a).localeCompare(tAb(b)));
      $('#lTeams').innerHTML = PK.pills([['', 'All'], ...codes.map(c => [c, `${crest(c, '')}${esc(tAb(c))}`])], cur, 'team-pills');
      const row = $('#lTeams .pk-pills'), on = row && row.querySelector('.on'); if (on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2; }
    const who = $('#lPlayer').value.trim().toLowerCase(), wp = who && D.players.find(p => p.name.toLowerCase() === who);
    const team = $('#lTeam').value || (wp && wp.team);
    if (!team) { box.hidden = true; return; }
    box.hidden = false; box.classList.toggle('shut', !pickOpen);
    const ps = D.players.filter(p => p.team === team && p.gp > 0 && !p.left);
    const out = p => INJP[p.id] && INJP[p.id].status === 'Out' ? 1 : 0;
    const chip = (p, cls = '') => { const ij = INJP[p.id];
      return `<button class="pchip ${cls}${wp && wp.id === p.id ? ' on' : ''}" data-id="${esc(p.id)}">${esc(p.name)}${ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}">${esc(ij.status)}</span>` : ''}</button>`; };
    box.innerHTML = `<div class="pick-h">${crest(team)}<b>${esc(T[team]?.name || short(team))}</b><button class="pick-tg">${pickOpen ? 'Hide players ▴' : 'Show players ▾'}</button></div>` +
      ['G', 'F', 'C'].map(pos => {
        const list = ps.filter(p => p.pos === pos).sort((a, b) => out(a) - out(b) || b.min - a.min);
        if (!list.length) return '';
        const top = list.slice(0, PICKN[pos]), rest = list.slice(PICKN[pos]), open = wp && rest.some(p => p.id === wp.id);
        return `<div class="pick-row"><span class="pick-pos">${pos}</span><div class="pick-list">${top.map(p => chip(p, 'top')).join('')}${rest.length ? `<span class="pick-more"${open ? '' : ' hidden'}>${rest.map(p => chip(p)).join('')}</span>${open ? '' : `<button class="pchip more">+${rest.length} more</button>`}` : ''}</div></div>`;
      }).join('');
  }
  document.addEventListener('click', e => {
    const tb = e.target.closest('#lTeams button');
    if (tb) { $('#lTeam').value = tb.dataset.v; $('#lPlayer').value = ''; pickOpen = !!tb.dataset.v; fillPlayerList(); renderLog(); return; }
    const box = e.target.closest('#lPick'); if (!box) return;
    if (e.target.closest('.pick-tg')) { pickOpen = !pickOpen; renderPick(); return; }
    const b = e.target.closest('.pchip'); if (!b) return;
    if (b.classList.contains('more')) { b.previousElementSibling.hidden = false; b.remove(); return; }
    const p = D.players.find(x => x.id === b.dataset.id); if (!p) return;
    $('#lTeam').value = p.team; $('#lPos').value = ''; fillPlayerList(); $('#lPlayer').value = p.name; setLine(); renderLog();
  });

  /* ---------- Head to Head > Player props: the two teams' rosters, one player's prop check and log ---------- */
  const hp = { team: null, id: null, stat: 'pts', line: NaN, open: false };
  const HPN = { G: 2, F: 2, C: 1 };
  stepper('hpLine', () => JUMPS[hp.stat] || [], 0.5);
  $('#hpLine').addEventListener('input', () => { const v = parseFloat($('#hpLine').value); if (isNaN(v)) return; hp.line = toHalf(v); renderHP(); });
  function hpSuggest(p, k) { if (YESNO[k]) return 0.5; const rs = L.filter(r => r.id === p.id); if (!rs.length) return 0.5;
    return Math.max(0.5, Math.round(rs.reduce((a, r) => a + sval(r, k), 0) / rs.length - 0.5) + 0.5); }
  function renderHP() {
    if (!D || mSub !== 'players' || !$('#hpOut')) return;
    const H = state.mHome, W = state.mAway; if (!H || !W) return;
    if (hp.team !== H && hp.team !== W) { hp.team = H; hp.id = null; }
    const team = hp.team;
    $('#hpTeam').innerHTML = ''; headPick();
    const ps = D.players.filter(p => p.team === team && p.gp > 0 && !p.left);
    const out = p => INJP[p.id] && INJP[p.id].status === 'Out' ? 1 : 0;
    if (!ps.some(p => p.id === hp.id)) { const top = ps.slice().sort((a, b) => out(a) - out(b) || b.min - a.min)[0]; hp.id = top ? top.id : null; hp.line = NaN; }
    const chip = (p, cls = '') => { const ij = INJP[p.id];
      return `<button class="pchip ${cls}${p.id === hp.id ? ' on' : ''}" data-id="${esc(p.id)}">${esc(p.name)}${ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}">${esc(ij.status)}</span>` : ''}</button>`; };
    $('#hpPick').classList.toggle('shut', !hp.open);
    $('#hpPick').innerHTML = `<div class="pick-h"><button class="pick-tg hp-tg">${hp.open ? 'Hide players ▴' : 'Show players ▾'}</button></div>` + ['G', 'F', 'C'].map(pos => {
      const list = ps.filter(p => p.pos === pos).sort((a, b) => out(a) - out(b) || b.min - a.min); if (!list.length) return '';
      const top = list.slice(0, HPN[pos]), rest = list.slice(HPN[pos]), open = rest.some(p => p.id === hp.id);
      return `<div class="pick-row"><span class="pick-pos">${pos}</span><div class="pick-list">${top.map(p => chip(p, 'top')).join('')}${rest.length ? `<span class="pick-more"${open ? '' : ' hidden'}>${rest.map(p => chip(p)).join('')}</span>${open ? '' : `<button class="pchip more">+${rest.length} more</button>`}` : ''}</div></div>`;
    }).join('');
    const p = D.players.find(x => x.id === hp.id);
    $('#hpStats').innerHTML = PK.scroll(PK.pills(PSTATS, hp.stat));
    if (!p) { $('#hpHero').innerHTML = ''; $('#hpOut').innerHTML = '<p class="hint">No players with minutes yet.</p>'; return; }
    if (isNaN(hp.line)) hp.line = hpSuggest(p, hp.stat);
    const inp = $('#hpLine'); if (document.activeElement !== inp) inp.value = hp.line; inp._jumps && inp._jumps();
    const k = hp.stat, line = hp.line, lab = PSTATS.find(x => x[0] === k)[1];
    const rows = L.filter(r => r.id === p.id).sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
    const ok = r => sval(r, k) > line, home = team === H;
    const ven = rows.filter(r => (r.ha === 'H') === home), n = rows.length;
    const avg = f => n ? rows.reduce((a, r) => a + (f === 'stat' ? sval(r, k) : r[f]), 0) / n : 0;
    const ij = INJP[p.id];
    const pc = (m, a2) => { const A2 = rows.reduce((t, r) => t + (r[a2] || 0), 0); return A2 ? (100 * rows.reduce((t, r) => t + (r[m] || 0), 0) / A2).toFixed(1) + '%' : '–'; };
    const headr = `<div class="pp-hero">${crest(p.team, '')}<div class="pp-hero-t"><span class="pp-hero-pos">${POS[p.pos]}</span><b>${esc(p.name)}</b><span class="pp-hero-sub">${esc(short(p.team))}${ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}">${esc(ij.status)}</span>` : ''}</span></div></div>
      <div class="summary hp-sum">${[['GP', n], ['MIN', avg('min').toFixed(1)], ['PTS', avg('pts').toFixed(1)], ['REB', avg('reb').toFixed(1)], ['AST', avg('ast').toFixed(1)], ['3PM', avg('fg3m').toFixed(1)],
        ['FG%', pc('fgm', 'fga')], ['3P%', pc('fg3m', 'fg3a')], ['FT%', pc('ftm', 'fta')], ['STL', avg('stl').toFixed(1)], ['BLK', avg('blk').toFixed(1)], ['TOV', avg('tov').toFixed(1)]]
        .map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
    const tiles = `<div class="pk-tiles">${PK.tile('All games', rows.filter(ok).length, n)}${PK.tile(home ? 'Home games' : 'Away games', ven.filter(ok).length, ven.length, home ? 'home in this game' : 'away in this game')}${PK.stat('Season avg', YESNO[k] ? Math.round(avg('stat') * 100) + '%' : avg('stat').toFixed(1), n + ' games')}</div>`;
    const ch = PK.chart(rows.map(r => ({ v: sval(r, k), hit: ok(r), lab: (r.ha === 'H' ? '' : '@') + esc(tAb(r.opp)), sub: gDate(r), cls: 'bxl', attrs: `data-g="${esc(r.game)}" title="Box score"` })), line, { title: esc(lab), lineLab: '' + line });
    const LC = COLS.filter(c => !['name', 'pos', 'team'].includes(c[0]));
    const cls2 = (r, c) => (LIT[k] || [k]).includes(c) ? (ok(r) ? 'hit' : 'miss') : '';
    const log = `<div class="tablewrap pk-log"><table class="tbl"><thead><tr>${LC.map(([c, lab, cl]) => `<th class="${cl || ''}">${lab}</th>`).join('')}</tr></thead><tbody>${rows.slice().reverse().map(r => '<tr>' + LC.map(([c, , cl]) => {
      let v = r[c];
      if (c === 'utc') v = r.utc ? `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${new Date(r.utc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</a>` : gDate(r);
      else if (c === 'opp') v = `<a class="bxl" data-g="${esc(r.game)}" title="Box score">${(r.ha === 'A' ? '@ ' : 'vs ') + esc(short(r.opp))}</a>`;
      else if (c === 'res') v = `<span class="tag ${(r.res || '').toLowerCase()}">${r.res || ''}</span>`;
      else if (c === 'min') v = (+v).toFixed(1);
      return `<td class="${cl || ''} ${cls2(r, c)}">${v ?? 0}</td>`; }).join('') + '</tr>').join('')}</tbody></table></div>`;
    $('#hpHero').innerHTML = headr;
    $('#hpOut').innerHTML = tiles + ch + log;
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('#hpTeam button'); if (t) { hp.team = t.dataset.v; hp.id = null; renderHP(); return; }
    const m = e.target.closest('#hpPick .pchip.more'); if (m) { m.previousElementSibling.hidden = false; m.remove(); return; }
    if (e.target.closest('.hp-tg')) { hp.open = !hp.open; renderHP(); return; }
    const c = e.target.closest('#hpPick .pchip'); if (c) { hp.id = c.dataset.id; hp.line = NaN; hp.open = false; renderHP(); return; }
    const st = e.target.closest('#hpStats .pk-pills button'); if (st) { hp.stat = st.dataset.v; hp.line = NaN; renderHP(); return; }
    const f = e.target.closest('.hp-full'); if (f) { openLogFor(f.dataset.id); return; }
    const lt = e.target.closest('#mLt button'); if (lt) { state.lt = lt.dataset.v; renderMatchup(); }
  });

  /* ---------- STATS LAB: Team stats (league rankings + compare any two teams) ---------- */
  const CMP_ROWS = [['ppg', 'Points', 1], ['oppg', 'Points allowed', 0], ['diff', 'Point diff', 1], ['pace', 'Pace', 1],
      ['ortg', 'Off. rating', 1], ['drtg', 'Def. rating', 0], ['fgp', 'FG%', 1, '%'], ['tpp', '3PT%', 1, '%'],
      ['tpm', '3PT made', 1], ['opp_tpp', 'Opp 3PT%', 0, '%'], ['rpg', 'Rebounds', 1], ['orpg', 'Off. rebounds', 1],
      ['opp_rpg', 'Opp rebounds', 0], ['apg', 'Assists', 1], ['tpg', 'Turnovers', 0], ['spg', 'Steals', 1], ['ftp', 'FT%', 1, '%']];
  function cmpBars(h, a) { const th = T[h], ta = T[a]; if (!th || !ta) return '';
    return CMP_ROWS.map(([k, lab, hib, suf = '']) => {
      const vh = th[k], va = ta[k];
      if (vh == null || va == null) return '';
      const better = vh === va ? 0 : (hib ? vh > va : vh < va) ? -1 : 1;
      const max = Math.max(Math.abs(vh), Math.abs(va)) || 1;
      const side = (v, r, cls, b) => `<div class="v ${cls} ${b ? 'better' : ''}"><span class="num">${n1(v)}${suf}<small>(${r ?? '–'})</small></span><span class="trk"><span class="fill" style="width:${Math.max(4, Math.abs(v) / max * 100)}%"></span></span></div>`;
      return `<div class="cmp">${side(vh, th.rank?.[k], 'l', better === -1)}<div class="lab">${lab}</div>${side(va, ta.rank?.[k], 'r', better === 1)}</div>`;
    }).join(''); }
  function dvpTableT(team, vsName) {
      const dv = D.dvp[team]; if (!dv) return '';
      return `<div class="dvp"><h3><b>${esc(short(team))}</b> defence · what ${esc(vsName)} can expect</h3>
        <table class="mini"><thead><tr><th>Pos</th>${STATS4.map(s => `<th>${s[1]}</th>`).join('')}</tr></thead><tbody>` +
        ['G', 'F', 'C'].map(p => `<tr><td><span class="pos ${p}">${p}</span> ${POS[p]}s</td>` + STATS4.map(([k]) => {
          const r = dv[p].rank?.[k];
          return `<td><span class="cell ${rankCls(r)}"><b>${n1(dv[p][k])}</b><i>#${r ?? '–'} · lg ${n1(D.dvpLeague[p][k])}</i></span></td>`;
        }).join('') + '</tr>').join('') + '</tbody></table></div>';
    }
  const ts = { a: null, b: null, sort: 'ppg' };
  function renderTeams() {
    if (!D) return;
    const codes = Object.keys(T).sort((x, y) => short(x).localeCompare(short(y)));
    if (!$('#tsA').options.length) { const o = codes.map(c => `<option value="${c}">${esc(short(c))}</option>`).join(''); $('#tsA').innerHTML = o; $('#tsB').innerHTML = o; }
    ts.a ||= state.mHome || codes[0]; ts.b ||= state.mAway || codes[1]; if (ts.a === ts.b) ts.b = codes.find(c => c !== ts.a);
    $('#tsA').value = ts.a; $('#tsB').value = ts.b;
    const row = CMP_ROWS.find(r => r[0] === ts.sort) || CMP_ROWS[0], [key, lab, hib, suf = ''] = row;
    const list = codes.filter(c => T[c][key] != null).sort((x, y) => (T[x].rank?.[key] ?? 99) - (T[y].rank?.[key] ?? 99) || (hib ? T[y][key] - T[x][key] : T[x][key] - T[y][key]));
    $('#tsLeague').innerHTML = `<h2 class="h2">League rankings</h2><div class="ts-stats">${PK.pills(CMP_ROWS.map(r => [r[0], esc(r[1])]), key, 'sm')}</div>
      <div class="tablewrap" style="border:0;background:none"><table class="gpl ts-tbl"><thead><tr><th>#</th><th class="t">Team</th><th>${esc(lab)}</th><th>W-L</th><th>Points</th><th>Allowed</th><th>Diff</th></tr></thead><tbody>${list.map((c, i) => { const t = T[c], df = (t.ppg ?? 0) - (t.oppg ?? 0);
        return `<tr><td><span class="cell ${rankCls(t.rank?.[key])}"><b>${t.rank?.[key] ?? i + 1}</b></span></td><td class="t"><span class="ts-t">${crest(c, '')}<a class="tml" data-t="${esc(c)}">${esc(short(c))}</a></span></td><td><b>${n1(t[key])}${suf}</b></td><td>${t.w}-${t.l}</td><td>${n1(t.ppg)}</td><td>${n1(t.oppg)}</td><td class="${df > 0 ? 'y' : df < 0 ? 'n' : ''}">${df > 0 ? '+' : ''}${n1(df)}</td></tr>`; }).join('')}</tbody></table></div>`;
    const A = ts.a, B = ts.b;
    $('#tsCmp').innerHTML = `<div class="ts-vs">${crest(A, '')}<b>${esc(short(A))}</b><span>${T[A].w}-${T[A].l}</span><i>vs</i><span>${T[B].w}-${T[B].l}</span><b>${esc(short(B))}</b>${crest(B, '')}</div>
      <div class="cmp-wrap">${cmpBars(A, B)}</div><div class="dvp-grid">${dvpTableT(B, short(A))}${dvpTableT(A, short(B))}</div>`;
  }
  document.addEventListener('change', e => { if (e.target.id === 'tsA') { ts.a = e.target.value; renderTeams(); } if (e.target.id === 'tsB') { ts.b = e.target.value; renderTeams(); } });
  document.addEventListener('click', e => {
    if (e.target.closest('#tsSwap')) { [ts.a, ts.b] = [ts.b, ts.a]; renderTeams(); return; }
    const sp = e.target.closest('.ts-stats button'); if (sp) { ts.sort = sp.dataset.v; renderTeams(); return; }
    const lt = e.target.closest('.lab-tabs button'); if (lt) { showTab(lt.dataset.tab); }
  });

  // a player's name anywhere but Player stats opens Head to Head > Player props for his team's next game
  function hpOpen(p) {
    const H = state.mHome, W = state.mAway;
    if (!(p.team === H || p.team === W)) {
      const g = nextGameOf(p.team); if (!g) return false;
      if (typeof closeBox === 'function') closeBox();
      setMatchup(g.home, g.away, g.code);
    }
    hp.team = p.team; hp.id = p.id; hp.line = NaN;
    showTab('matchup'); showSub('players'); window.scrollTo({ top: 0 });
    return true;
  }

  // on Lineups and Player props the two halves of the head box pick the team to show
  function headPick() {
    const mh = $('#mHead'); if (!mh) return; const on = mSub === 'lineups' || mSub === 'players';
    const cur = mSub === 'lineups' ? (state.lt || state.mHome) : (hp.team || state.mHome);
    mh.classList.toggle('pickable', on); mh.querySelectorAll('.mside').forEach(x => x.classList.toggle('sel', on && x.dataset.side === cur));
  }
  document.getElementById('mHead').addEventListener('click', e => {
    const mh = e.target.closest('.mhead.pickable'), sd = e.target.closest('.mside'); if (!mh || !sd) return;
    e.preventDefault(); e.stopPropagation(); const t = sd.dataset.side;
    if (mSub === 'lineups') { state.lt = t; renderMatchup(); } else { hp.team = t; hp.id = null; renderHP(); }
  });

  /* ---------- side menu (desktop) / bottom bar (phone): schedule -> game -> players ---------- */
  const SUBL = { cmp: 'Team comparison', h2h: 'Past meetings', props: 'Prop check', players: 'Player props', lineups: 'Lineups' };
  const TABL = { schedule: 'Schedule', standings: 'Standings', matchup: 'Head to Head', log: 'Player Stats', injuries: 'Injuries', teams: 'Stats Lab' };
  const abbr = c => (typeof ABR !== 'undefined' && ABR[c]) || c;
  const curGame = () => D.games.find(g => String(g.code) === String($('#mGame').value));
  function logSections() {
    const one = new Set([...document.querySelectorAll('#logTable .pn')].map(x => x.dataset.id)).size === 1 || ($('#lPlayer').value && D.players.some(p => p.name.toLowerCase() === $('#lPlayer').value.trim().toLowerCase()));
    return [['propBox', 'Prop check'], ['logWrap', one ? 'Game log' : 'Hit rate ranking']];
  }
  function labGrp(lsub) { const on = curTab === 'teams' || curTab === 'log';
    const ic = document.querySelector('.tabs button[data-tab="teams"] svg')?.outerHTML || '';
    return `<div class="sd-grp${on ? ' on' : ''}"><button class="sd-main" data-tab="teams">${ic}<span>Stats Lab</span></button>
      <button class="sd-sub${curTab === 'teams' ? ' on' : ''}" data-tab="teams">Team stats</button><button class="sd-sub${curTab === 'log' ? ' on' : ''}" data-tab="log">Player stats</button>${curTab === 'log' ? `<div class="sd-nest">${lsub}</div>` : ''}</div>`; }
  function renderSide() {
    const side = $('#side'); if (!side || !D) return;
    const icon = t => document.querySelector(`.tabs button[data-tab="${t}"] svg`)?.outerHTML || '';
    const it = (t, kids = '') => `<div class="sd-grp${curTab === t ? ' on' : ''}"><button class="sd-main" data-tab="${t}">${icon(t)}<span>${TABL[t]}</span></button>${kids}</div>`;
    const kid = (attr, l, on) => `<button class="sd-sub${on ? ' on' : ''}" ${attr}>${esc(l)}</button>`;
    const confs = [...document.querySelectorAll('#stConf button')];
    const stand = confs.map(b => kid(`data-c="${b.dataset.c}"`, b.textContent, curTab === 'standings' && b.classList.contains('on'))).join('');
    const h = state.mHome, a = state.mAway;
    const msub = (h && a ? `<div class="sd-game" data-tab="matchup">${crest(h)}<b>${esc(abbr(h))}</b><i>vs</i><b>${esc(abbr(a))}</b>${crest(a)}</div>` : '')
      + SUBS.map(k => kid(`data-s="${k}"`, SUBL[k], curTab === 'matchup' && mSub === k)).join('')
      + '';
    const who = $('#lPlayer').value.trim(), wp = who && D.players.find(p => p.name.toLowerCase() === who.toLowerCase());
    const tsel = $('#lTeam').value;
    const lhead = wp ? `<div class="sd-who">${crest(wp.team)}<b>${esc(wp.name)}</b><i>${wp.pos}</i></div>` : tsel ? `<div class="sd-who">${crest(tsel)}<b>${esc(short(tsel))}</b><i>players</i></div>` : '';
    const lsub = lhead + logSections().map(([id, l]) => kid(`data-j="${id}"`, l, false)).join('');
    const logo = document.querySelector('.brand .logo');
    side.innerHTML = `<div class="sd-brand">${logo ? logo.outerHTML : ''}<div><b>EuroLeague <span>Hub</span></b></div></div>
      <nav>${it('schedule')}${it('standings', stand)}${it('matchup', msub)}${labGrp(lsub)}${it('injuries')}</nav>`;
    spy();
  }
  function jumpTo(id) { const e = document.getElementById(id); if (e) window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - (innerWidth >= 900 ? 16 : 70), behavior: 'smooth' }); }
  function spy() { if (curTab !== 'log') return; let cur = null;
    for (const [id] of logSections()) { const e = document.getElementById(id); if (e && e.getBoundingClientRect().top < 160) cur = id; }
    document.querySelectorAll('#side [data-j],.pc-jump [data-j]').forEach(b => b.classList.toggle('on', b.dataset.j === cur)); }
  addEventListener('scroll', spy, { passive: true });
  function playersOf(team) { hp.team = team; hp.id = null; showTab('matchup'); showSub('players'); window.scrollTo({ top: 0 }); }
  document.addEventListener('click', e => {
    const j = e.target.closest('[data-j]');
    if (j && (j.closest('#side') || j.closest('.pc-jump'))) { if (curTab !== 'log') showTab('log'); setTimeout(() => jumpTo(j.dataset.j), 30); return; }
    const pt = e.target.closest('[data-pt]'); if (pt && (pt.closest('#side') || pt.closest('.crumb'))) { playersOf(pt.dataset.pt); return; }
    if (!e.target.closest('#side')) return;
    const b = e.target.closest('button,[data-tab]'); if (!b) return;
    if (b.dataset.c) { showTab('standings'); document.querySelector(`#stConf button[data-c="${b.dataset.c}"]`)?.click(); renderSide(); return; }
    if (b.dataset.s) { showTab('matchup'); showSub(b.dataset.s); return; }
    if (b.dataset.tab) showTab(b.dataset.tab);
  });
  function renderCrumbs() {
    if (!D) return;
    const g = curGame(), h = state.mHome, a = state.mAway;
    $('#mCrumb').innerHTML = `<button data-back="schedule">‹ Schedule</button>${g ? `<span>${'Round ' + g.round}</span>` : ''}${h && a ? `<span class="here">${esc(short(h))} vs ${esc(short(a))}</span>` : ''}`;
    const f = state.from;
    $('#lCrumb').innerHTML = f ? `<button data-back="matchup">‹ ${esc(short(f.h))} vs ${esc(short(f.a))} head to head</button><span class="crumb-sw">${[f.h, f.a].map(t => `<button class="crumb-t${$('#lTeam').value === t ? ' on' : ''}" data-pt="${esc(t)}">${crest(t)}${esc(short(t))}</button>`).join('')}</span>` : '';
    const jb = $('#pcJump');
    if (jb) jb.innerHTML = logSections().map(([id, l]) => `<button data-j="${id}">${esc(l)}</button>`).join('');
  }
  document.addEventListener('click', e => { const b = e.target.closest('.crumb [data-back]'); if (!b) return;
    if (b.dataset.back === 'matchup' && state.from) setMatchup(state.from.h, state.from.a, (D.games.find(g => !g.played && g.home === state.from.h && g.away === state.from.a) || {}).code);
    if (b.dataset.back === 'schedule') { const g = curGame(); if (g) { state.round = g.round; $('#roundSel').value = g.round; state.team = ''; renderSchedule(); } }
    showTab(b.dataset.back); });
  // keep the menu and breadcrumbs in step with whatever changes
  const after = f => function () { const r = f.apply(this, arguments); try { renderSide(); renderCrumbs(); } catch (err) { console.error(err); } return r; };
  showTab = after((f => function (n) { const r = f.apply(this, arguments); if (n === 'teams') renderTeams(); document.querySelector('.tabs button[data-tab="teams"]')?.classList.toggle('on', n === 'teams' || n === 'log'); return r; })(showTab)); showSub = after((f => function () { const r = f.apply(this, arguments); renderHP(); headPick(); return r; })(showSub)); renderMatchup = after(renderMatchup); renderLog = after((f => function () { const r = f.apply(this, arguments); renderPick(); return r; })(renderLog)); renderStandings = after(renderStandings);
  const _olf = openLogFor;
  openLogFor = function (id) { if (curTab !== 'log') { const p0 = D.players.find(x => x.id === id); if (p0 && hpOpen(p0)) return; } if (curTab === 'matchup') state.from = { h: state.mHome, a: state.mAway }; else if (curTab !== 'log') state.from = null; return _olf(id); };
  document.addEventListener('click', e => { if (e.target.closest('#stConf button')) setTimeout(renderSide, 0); });

  // ---------- boot ----------
  fetch('data/hub.json', { cache: 'no-cache' }).then(r => r.json()).then(data => {
    D = data; T = D.teams;
    F = D.logFields;
    L = D.log.map(row => Object.fromEntries(F.map((f, i) => [f, row[i]])));
    L.forEach(r => { r.fg2m = r.fgm - r.fg3m; r.fg2a = r.fga - r.fg3a; r.pf = r.pf || 0;
      const tens = ['pts', 'reb', 'ast', 'stl', 'blk'].filter(k => r[k] >= 10).length; r.dd = tens >= 2 ? 1 : 0; r.td = tens >= 3 ? 1 : 0; });
    const yr = (D.season || '').replace(/^E/, '');
    $('#seasonLine').textContent = `${yr}-${String((+yr + 1) % 100).padStart(2, '0')} season · through Round ${D.lastRound}`;
    $('#updated').textContent = D.updated ? 'Updated ' + new Date(D.updated).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    return fetch('data/injuries.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(inj => {
      INJ = inj;
      if (INJ) Object.values(INJ.teams).flat().forEach(e => { if (e.pid) INJP[e.pid] = e; });
      initSchedule(); initMatchup(); renderStandings(); initLog(); initInjuries(); initInjRun();
    const h = location.hash.replace('#', '').split('?')[0];
    showTab(TABS.includes(h) ? h : 'schedule', true);
      try { history.replaceState({ tab: curTab }, '', '#' + curTab); } catch (e) {}
    });
  }).catch(err => {
    $('#schedList').innerHTML = `<div class="empty">Couldn't load the data (${esc(err.message)}).</div>`;
  });
})();
