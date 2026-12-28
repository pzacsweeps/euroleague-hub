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
  const TABS = ['schedule', 'standings', 'matchup', 'log', 'injuries', 'teams', 'team', 'duel'], LAB = ['teams', 'team', 'log', 'duel'];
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
    if (g === undefined) g = D.games.find(x => String(x.code) === $('#mGame').value) || null;   // redraw of the same game (e.g. another team picked)
    const h = state.mHome, a = state.mAway, th = T[h], ta = T[a];
    const form = t => `<div class="form">${(t.form || []).map(r => `<span class="${r}">${r}</span>`).join('')}</div>`;
    const d = g?.utc ? new Date(g.utc) : null;
    $('#mHead').innerHTML = `
      <div class="mside" data-side="${esc(h)}">${crest(h, '')}<div class="nm"><a class="tml" data-t="${esc(h)}" title="Team page">${esc(th.short)}</a></div><div class="rec">${th.w}-${th.l} · Home</div>${form(th)}</div>
      <div class="vs">VS<small>${g ? (g.played ? `Final ${g.hs}-${g.as}` : d ? `${fmtDay(d)}, ${fmtTime(d)}` : '') : 'Custom'}</small>${g ? `<small>Round ${g.round}</small>` : ''}</div>
      <div class="mside" data-side="${esc(a)}">${crest(a, '')}<div class="nm"><a class="tml" data-t="${esc(a)}" title="Team page">${esc(ta.short)}</a></div><div class="rec">${ta.w}-${ta.l} · Away</div>${form(ta)}</div>`;

    GP.pair = '';
    renderGameProps();

    $('#mCompare').innerHTML = cmpBars(h, a);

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
        return `<tr class="${z}${zones && (i === 5 || i === 9) ? ' cut' : ''}"><td class="c rk">${i + 1}</td><td class="t tm">${crest(r.c)}<a class="tml nm" data-t="${esc(r.c)}" title="Team page">${esc(short(r.c))}</a></td>${nba ? '' : `<td class="hide-s">${r.gp}</td>`}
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
  function renderH2H() { if (mSub === 'h2h') pastMeet($('#mH2H'), state.mHome, state.mAway, renderH2H); }
  function pastMeet(el, A, B, again) {
    const key = A + '|' + B;
    if (!el.innerHTML || el.dataset.k !== key) el.innerHTML = '<div class="empty">Loading every meeting…</div>';
    el.dataset.k = key;
    h2hData(A).then(j => {
      if (el.dataset.k !== key) return;
      const curLab = (s => `${s.slice(1)}-${String(+s.slice(1) + 1).slice(2)}`)(D.season);
      let gs = [];
      if (j) { const F = Object.fromEntries(j.fields.map((f, i) => [f, i]));
        gs = j.games.filter(r => (r[F.home] === A && r[F.away] === B) || (r[F.home] === B && r[F.away] === A))
          .map(r => ({ date: r[F.date], season: r[F.season], phase: r[F.phase], home: r[F.home], hs: r[F.hs], as: r[F.as], neutral: F.neutral != null && r[F.neutral]  })); }
      D.games.filter(g => g.played && ((g.home === A && g.away === B) || (g.home === B && g.away === A)))
        .forEach(g => gs.push({ date: (g.local || g.day || g.utc || '').slice(0, 10), season: curLab, phase: g.phase || 'RS', home: g.home, hs: g.hs, as: g.as, neutral: false, cur: true, code: g.code }));
      gs.sort((x, y) => y.date.localeCompare(x.date));
      const all = gs.length;
      if (h2hOpt.last) gs = gs.slice(0, h2hOpt.last);
      const sel = `<label class="fld h2h-sel">Meetings <select class="h2hLast">${[[0, 'All since ' + (j ? j.from : curLab)], [10, 'Last 10'], [5, 'Last 5']].map(([v, l]) => `<option value="${v}"${v === h2hOpt.last ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
      const head = `<div class="h2h-h"><h2 class="h2">Past meetings</h2>${sel}</div>`;
      if (!gs.length) { el.innerHTML = head + `<div class="empty">${j ? 'No meetings between these teams since ' + j.from + '.' : 'History not available yet.'}</div>`; bind(); return; }
      const r = gs.map(g => { const aH = g.home === A, af = aH ? g.hs : g.as, bf = aH ? g.as : g.hs; return { ...g, aH, af, bf, m: af - bf, tot: g.hs + g.as }; });
      const rec = a => `${a.filter(x => x.m > 0).length}-${a.filter(x => x.m < 0).length}`;
      const avg = k => r.reduce((s, x) => s + x[k], 0) / r.length;
      const ha = r.filter(x => !x.neutral && x.aH), aw = r.filter(x => !x.neutral && !x.aH), last = r[0];
      const wn = a2 => a2.filter(x => x.m > 0).length, ls = a2 => a2.filter(x => x.m < 0).length;
      // summary as a side-by-side table: A's number, the measure, B's number, with a bar for each side's share
      const row = (lab, x, y, f = v => v) => { const t = (+x || 0) + (+y || 0), px = t ? Math.round(x / t * 100) : 0, py = t ? 100 - px : 0, l = +x > +y ? 'lead' : '', q = +y > +x ? 'lead' : '';
        return `<tr><td class="r"><b class="${l}">${f(x, 0)}</b></td><td class="bar l"><i class="${l}" style="width:${px}%"></i></td><td class="lab">${lab}</td><td class="bar"><i class="${q}" style="width:${py}%"></i></td><td class="l"><b class="${q}">${f(y, 1)}</b></td></tr>`; };
      const kp = `<table class="tot"><thead><tr><th class="r" colspan="2"><span class="tot-t">${crest(A, '')}${esc(tAb(A))}</span></th><th class="lab">${r.length} meeting${r.length === 1 ? '' : 's'}</th><th class="l" colspan="2"><span class="tot-t">${esc(tAb(B))}${crest(B, '')}</span></th></tr></thead><tbody>
        ${row('Head to head wins', wn(r), ls(r))}${ha.length ? row(`Wins at ${esc(tAb(A))}`, wn(ha), ls(ha)) : ''}${row(`Points per game <em>avg total ${avg('tot').toFixed(1)}</em>`, avg('af').toFixed(1), avg('bf').toFixed(1))}</tbody></table>`;
      const rows = r.map(x => { const hm = x.home, aw = hm === A ? B : A, hw = x.hs > x.as;
        return `<tr class="${x.cur ? 'venue bxr' : ''}"${x.cur ? ` data-g="${esc(x.code)}" title="Box score"` : ''}><td>${esc(x.season)}</td><td class="t">${PHASE[x.phase] || esc(x.phase || '')}</td>
        <td>${new Date(x.date + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</td>
        <td class="t pm-match"><span class="${hw ? 'w' : ''}">${crest(hm, '')}${esc(tAb(hm))}</span><i>${x.neutral ? 'v' : 'vs'}</i><span class="${hw ? '' : 'w'}">${crest(aw, '')}${esc(tAb(aw))}</span></td>
        <td class="pm-score"><b class="${hw ? 'w' : ''}">${x.hs}</b>–<b class="${hw ? '' : 'w'}">${x.as}</b></td>
        <td>${x.tot}</td></tr>`; }).join('');
      el.innerHTML = head + kp + `<div class="tablewrap" style="border:0;background:none"><table class="gpl pm-tbl"><thead><tr><th>Season</th><th class="t">Stage</th><th>Date</th><th class="t">Home vs away</th><th>Score</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      bind();
      function bind() { const s = el.querySelector('.h2hLast'); if (s) s.onchange = e => { h2hOpt.last = +e.target.value; again(); }; }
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
      return `<div class="injt"><div class="injt-h">${crest(c, '')}<a class="tml" data-t="${esc(c)}" title="Team page">${esc(short(c))}</a>${nx}</div>${rows || '<p class="hint" style="padding:8px 0 2px">No players listed.</p>'}</div>`;
    }).join('');
    $('#injList').innerHTML = html || '<div class="empty">No players match these filters.</div>';
    $('#injList').querySelectorAll('.pn').forEach(n => n.onclick = () => openLogFor(n.dataset.id));
  }

  // ---------- GAME LOG ----------
  const PSTATS = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['fg3m', '3PT made'], ['pra', 'Pts+Reb+Ast'],
    ['stl', 'Steals'], ['blk', 'Blocks'], ['tov', 'Turnovers'], ['fgm', 'FG made'], ['fga', 'FG attempted'],
    ['fg2m', '2PT made'], ['fg2a', '2PT attempted'], ['fg3a', '3PT attempted'], ['ftm', 'FT made'], ['fta', 'FT attempted'],
    ['pf', 'Fouls'], ['dd', 'Double-double'], ['td', 'Triple-double']];
  const YESNO = { dd: 1, td: 1 };
  const sval = (r, k) => k === 'pra' ? r.pts + r.reb + r.ast : (r[k] || 0);
  // columns lit up in the log for each stat
  const LIT = { pra: ['pts', 'reb', 'ast'], dd: ['pts', 'reb', 'ast', 'stl', 'blk'], td: ['pts', 'reb', 'ast', 'stl', 'blk'], fg2m: ['fgm'], fg2a: ['fga'] };
  const COLS = [['round', 'Rd'], ['utc', 'Date', 't'], ['name', 'Player', 't'], ['pos', 'Pos'], ['team', 'Team', 't'], ['opp', 'Opp', 't'], ['res', 'Res'],
    ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fgm', 'FGM'], ['fga', 'FGA'], ['fg3m', '3PM'], ['fg3a', '3PA'], ['ftm', 'FTM'], ['fta', 'FTA'], ['stl', 'STL'], ['blk', 'BLK'], ['tov', 'TOV'], ['pf', 'PF'], ['pir', 'PIR']];

  /* ---------- STATS LAB > PLAYER STATS: league leaders, then one player's stats and game log ---------- */
  const pc1 = (rs, m, a) => { const A = rs.reduce((s, r) => s + (r[a] || 0), 0); return A ? 100 * rs.reduce((s, r) => s + (r[m] || 0), 0) / A : null; };
  const av = (rs, k) => rs.length ? rs.reduce((s, r) => s + sval(r, k), 0) / rs.length : null;
  // [key, name, column title, value over a set of games, suffix, attempts needed per game (shooting only)]
  const LEAD = [['pts', 'Points', 'PTS'], ['reb', 'Rebounds', 'REB'], ['ast', 'Assists', 'AST'], ['fg3m', '3PT made', '3PM'], ['stl', 'Steals', 'STL'], ['blk', 'Blocks', 'BLK'], ['pra', 'Pts+Reb+Ast', 'PRA'],
    ['fgp', 'FG%', 'FG%', rs => pc1(rs, 'fgm', 'fga'), '%', rs => av(rs, 'fga') >= 5], ['tpp', '3PT%', '3P%', rs => pc1(rs, 'fg3m', 'fg3a'), '%', rs => av(rs, 'fg3a') >= 3], ['ftp', 'FT%', 'FT%', rs => pc1(rs, 'ftm', 'fta'), '%', rs => av(rs, 'fta') >= 2],
    ['min', 'Minutes', 'MIN'], ['tov', 'Turnovers', 'TOV'], ['dd', 'Double-doubles', 'DD', rs => rs.filter(r => r.dd).length, '#'], ['td', 'Triple-doubles', 'TD', rs => rs.filter(r => r.td).length, '#'], ['pir', 'PIR', 'PIR']];
  const LK = Object.fromEntries(LEAD.map(x => [x[0], x])), lval = (k, rs) => LK[k][3] ? LK[k][3](rs) : av(rs, k);
  const lfmt = (k, v) => v == null ? '–' : LK[k][4] === '#' ? '' + v : v.toFixed(1) + (LK[k][4] || '');
  const LCOLS = ['min', 'pts', 'reb', 'ast', 'fg3m', 'stl', 'blk', 'tov', 'fgp', 'tpp', 'ftp'];
  const pl = { id: null, stat: 'pts', pos: '', team: '', q: '', n: 50 };
  let PAGG = null;
  function pagg() {
    if (PAGG) return PAGG;
    const by = {}; L.forEach(r => (by[r.id] ||= []).push(r));
    const need = Math.max(1, Math.round(0.35 * Math.max(...Object.values(T).map(t => t.gp || 0))));
    PAGG = D.players.filter(p => by[p.id]).map(p => { const rs = by[p.id].sort((a, b) => (a.utc || '').localeCompare(b.utc || ''));
      return { p, rs, ok: rs.length >= need && !p.left, v: Object.fromEntries(LEAD.map(([k]) => [k, lval(k, rs)])) }; });
    PAGG.rank = {};
    LEAD.forEach(([k, , , , , q]) => { const l = PAGG.filter(x => x.ok && x.v[k] != null && (!q || q(x.rs))).sort((a, b) => b.v[k] - a.v[k]); PAGG.rank[k] = {}; l.forEach((x, i) => { PAGG.rank[k][x.p.id] = i && l[i - 1].v[k] === x.v[k] ? PAGG.rank[k][l[i - 1].p.id] : i + 1; }); });
    return PAGG;
  }
  const inj1 = id => { const ij = INJP[id]; return ij && ij.status !== 'Ready' ? ` <span class="st-pill st-${esc(ij.status)}" title="${esc(ij.reason || '')}">${esc(ij.status)}</span>` : ''; };
  function initLog() {
    const codes = Object.keys(T).sort((a, b) => short(a).localeCompare(short(b)));
    $('#lTeam').innerHTML = '<option value="">All teams</option>' + codes.map(c => `<option value="${c}">${esc(short(c))}</option>`).join('');
    $('#lTeam').onchange = e => { pl.team = e.target.value; pl.n = 50; renderLog(); };
    // search: suggestions under the box, on the list and on every player's own page
    const q = $('#lPlayer'), box = $('#lSug'), nk = x => x.normalize('NFD').toLowerCase().replace(/[^a-z ]/g, '');
    const sug = () => { const v = nk(q.value).trim(); if (v.length < 2) { box.hidden = true; return; }
      const l = pagg().map(x => { const n = nk(x.p.name), i = n.split(' ').findIndex((_, k, a) => a.slice(k).join(' ').startsWith(v)); return [x, i < 0 ? (n.includes(v) ? 9 : -1) : i]; }).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1] || (b[0].v.min || 0) - (a[0].v.min || 0)).slice(0, 8);
      box.innerHTML = l.map(([x]) => `<a data-sp="${esc(x.p.id)}">${crest(x.p.team, '')}<b>${esc(x.p.name)}</b><span>${esc(short(x.p.team))} · ${x.p.pos}</span></a>`).join('') || '<p>No player found.</p>'; box.hidden = false; };
    q.oninput = q.onfocus = sug;
    q.onkeydown = e => { if (e.key === 'Enter') { const a = box.querySelector('a'); if (a && !box.hidden) { box.hidden = true; openPlayer(a.dataset.sp); } } else if (e.key === 'Escape') box.hidden = true; };
    document.addEventListener('click', e => { const a = e.target.closest('#lSug a'); if (a || !e.target.closest('.pl-f')) box.hidden = true; if (a) openPlayer(a.dataset.sp); });
    renderLog();
  }
  function openPlayer(id) {
    if (!D.players.some(x => x.id === id)) return;
    const here = curTab === 'log';
    if (here) tabScroll.list = pl.id ? tabScroll.list : scrollY; else showTab('log');
    $('#lPlayer').value = ''; $('#lPlayer').blur(); pl.id = id; try { history[here ? 'pushState' : 'replaceState']({ tab: 'log' }, '', '#log?p=' + encodeURIComponent(id)); } catch (e) {}
    renderLog(); window.scrollTo(0, 0);
  }
  const openLogFor = id => { const p = D.players.find(x => x.id === id); if (p && !hpOpen(p)) openPlayer(id); };
  const pidFromUrl = () => new URLSearchParams(location.hash.split('?')[1] || '').get('p');
  window.addEventListener('popstate', () => { if (curTab === 'log') { pl.id = pidFromUrl(); renderLog(); const y = pl.id ? 0 : tabScroll.list || 0; requestAnimationFrame(() => window.scrollTo(0, y)); } });
  function renderLog() {
    const x = pl.id && pagg().find(a => a.p.id === pl.id);
    $('#lList').classList.toggle('solo', !!x); $('#logBody').innerHTML = x ? playerPage(x) : leaders(); if (x) careerBox(x);
    $('#logBody').querySelectorAll('.pn').forEach(n => n.onclick = () => openPlayer(n.dataset.id));
  }
  /* season by season, per game */
  let CAR = null, carBusy = null;
  const cpc = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '';
  const CSEC = [['Averages by season', 'PTS', [['MIN', s => s.min], ['PTS', s => s.pts], ['REB', s => s.reb], ['OREB', s => s.oreb], ['AST', s => s.ast], ['STL', s => s.stl], ['BLK', s => s.blk], ['TOV', s => s.tov], ['PF', s => s.pf], ['PIR', s => s.pir]]],
    ['Shooting by season', '3PM', [['FGM', s => s.fgm], ['FGA', s => s.fga], ['FG%', s => cpc(s.fgm, s.fga), 1], ['3PM', s => s.fg3m], ['3PA', s => s.fg3a], ['3P%', s => cpc(s.fg3m, s.fg3a), 1], ['2P%', s => cpc(s.fgm - s.fg3m, s.fga - s.fg3a), 1], ['FTM', s => s.ftm], ['FTA', s => s.fta], ['FT%', s => cpc(s.ftm, s.fta), 1], ['eFG%', s => cpc(s.fgm + 0.5 * s.fg3m, s.fga), 1]]]];
  function careerBox({ p, rs }) {
    (carBusy ||= fetch('data/career.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { CAR = j; })).then(() => {
      const box = $('#plCar'); if (!box || pl.id !== p.id) return;
      const K = CAR.f.slice(3), by = new Map(), obj = r => Object.fromEntries(CAR.f.map((f, i) => [f, r[i]]));
      (CAR.players[p.id] || []).map(obj).forEach(r => { const x = by.get(r.year) || { rows: [] }; x.rows.push(r); by.set(r.year, x); });
      const rows = [...by].sort((a, b) => a[0] - b[0]).map(([y, { rows: l }]) => { const all = l.find(r => /totals/i.test(r.team)), parts = l.filter(r => r !== all), s = { gp: 0 }; (all ? [all] : l).forEach(r => { s.gp += r.gp; K.forEach(k => s[k] = (s[k] || 0) + r[k]); }); return { y, t: parts.map(r => r.team.replace(/;/g, ', ')).join(', '), s }; });
      const now = { gp: rs.length }; K.forEach(k => now[k] = rs.reduce((a, r) => a + (k === 'gs' ? r.start : r[k] || 0), 0)); rows.push({ y: +D.season.replace(/\D*(\d{4}).*/, '$1') + 1, t: [...new Set(rs.map(r => abbr(r.team)))].join(', '), s: now });
      const tot = { gp: 0 }; rows.forEach(r => { tot.gp += r.s.gp; K.forEach(k => tot[k] = (tot[k] || 0) + r.s[k]); });
      box.innerHTML = CSEC.map(([title, main, cols], n) => { const cell = s => (n ? '' : `<td>${s.gs}</td>`) + cols.map(([l, f, pc]) => `<td class="${l === main ? 'k' : ''}">${pc ? f(s) : (f(s) / s.gp).toFixed(1)}</td>`).join('');
        return `<div class="card"><h2 class="h2">${title}</h2><div class="tablewrap ldw"><table class="ld tmt"><thead><tr><th class="t">Season</th><th class="t">Team</th><th>GP</th>${n ? '' : '<th>GS</th>'}${cols.map(c => `<th class="${c[0] === main ? 'k' : ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td class="t">${r.y - 1}-${String(r.y).slice(2)}</td><td class="t">${esc(r.t)}</td><td>${r.s.gp}</td>${cell(r.s)}</tr>`).join('')}</tbody><tfoot><tr><td class="t">Career</td><td></td><td>${tot.gp}</td>${cell(tot)}</tr></tfoot></table></div></div>`; }).join('');
    }).catch(e => { console.error(e); carBusy = null; });
  }
  function leaders() {
    const q = pl.q.trim().toLowerCase(), k = pl.stat, R = pagg().rank[k], A = pagg();
    $('#lPos').innerHTML = [['', 'All'], ['G', 'Guards'], ['F', 'Forwards'], ['C', 'Centers']].map(([v, l]) => `<button data-v="${v}" class="${v === pl.pos ? 'on' : ''}" aria-pressed="${v === pl.pos}">${l}</button>`).join('');
    let l = A.filter(x => (q ? x.p.name.toLowerCase().includes(q) : pl.team ? !x.p.left : R[x.p.id]) && (!pl.pos || x.p.pos === pl.pos) && (!pl.team || x.p.team === pl.team));
    l.sort((a, b) => (R[a.p.id] || 9999) - (R[b.p.id] || 9999) || (b.v[k] ?? -1) - (a.v[k] ?? -1));
    const C = LCOLS.filter(c => c !== k);
    return `<div class="card"><h2 class="h2">${esc(LK[k][1])}${pl.pos ? ', ' + { G: 'guards', F: 'forwards', C: 'centers' }[pl.pos] : ''}</h2><div class="ts-stats" id="plStats">${PK.pills(LEAD.map(r => [r[0], esc(r[1])]), k, 'sm')}</div>
      <div class="tablewrap ldw"><table class="ld"><thead><tr><th class="no">#</th><th class="t">Player</th><th class="k">${LK[k][2]}</th><th>GP</th>${C.map(c => `<th>${LK[c][2]}</th>`).join('')}</tr></thead><tbody>${l.slice(0, pl.n).map((x, i) => `<tr><td class="no">${q || pl.team ? (R[x.p.id] || '–') : i + 1}</td><td class="t"><span class="ld-p">${crest(x.p.team, '')}<span><a class="pn" data-id="${esc(x.p.id)}">${esc(x.p.name)}</a>${inj1(x.p.id)}<small>${x.p.left ? 'Left ' + esc(short(x.p.left)) : esc(short(x.p.team))} · ${x.p.pos}</small></span></span></td><td class="k">${lfmt(k, x.v[k])}</td><td>${x.rs.length}</td>${C.map(c => `<td>${lfmt(c, x.v[c])}</td>`).join('')}</tr>`).join('') || `<tr><td class="t" colspan="${C.length + 4}">No player found.</td></tr>`}</tbody></table></div>${l.length > pl.n ? '<button class="ghost" id="plMore">Show more</button>' : ''}</div>`;
  }
  document.addEventListener('click', e => {
    const s = e.target.closest('#plStats button'); if (s) { pl.stat = s.dataset.v; pl.n = 50; renderLog(); return; }
    const p = e.target.closest('#lPos button'); if (p) { pl.pos = p.dataset.v; pl.n = 50; renderLog(); return; }
    if (e.target.closest('#plMore')) { pl.n += 100; renderLog(); return; }
    if (e.target.closest('#plBack')) { pl.keep = 1; showTab('log'); pl.keep = 0; window.scrollTo(0, tabScroll.list || 0); }
  });
  function playerPage({ p, rs, v }) {
    const R = pagg().rank, own = r => r.ha === 'H', W = r => r.res === 'W', ng = nextGameOf(p.team), last = rs.slice().reverse();
    const tile = (l, val, k) => `<div><span>${l}</span><b>${val}</b><i>${k && R[k][p.id] <= 50 ? PK.ord(R[k][p.id]) : ''}</i></div>`;
    const SP = [['Season', rs], ['Home', rs.filter(own)], ['Away', rs.filter(r => !own(r))]].filter(x => x[1].length);
    const moved = last.find(r => r.team !== p.team), from = moved ? moved.utc : '', have = new Set(rs.map(r => String(r.game)));
    const dnp = p.left ? [] : D.games.filter(g => g.played && (g.home === p.team || g.away === p.team) && !have.has(String(g.code)) && (g.utc || '') > from).map(g => { const h = g.home === p.team; return { dnp: 1, game: g.code, utc: g.utc, round: g.round, opp: h ? g.away : g.home, ha: h ? 'H' : 'A', res: (h ? g.hs > g.as : g.as > g.hs) ? 'W' : 'L' }; });
    const all = last.concat(dnp).sort((a, b) => (b.utc || '').localeCompare(a.utc || ''));
    const line = r => `<td>${(+r.min).toFixed(0)}</td><td class="k">${r.pts}</td><td>${r.reb}</td><td>${r.ast}</td><td>${r.fgm}-${r.fga}</td><td>${r.fg3m}-${r.fg3a}</td><td>${r.ftm}-${r.fta}</td><td>${r.stl}</td><td>${r.blk}</td><td>${r.tov}</td><td>${r.pf}</td><td>${r.pir}</td>`;
    const SC = ['min', 'pts', 'reb', 'ast', 'fg3m', 'stl', 'blk', 'tov', 'fgp', 'tpp', 'ftp', 'pir'];
    return `<div class="crumb"><button id="plBack">‹ All players</button></div>
      <div class="card pl-h">${crest(p.team, '')}<div><b>${esc(p.name)}</b><span><a class="tml" data-t="${esc(p.team)}">${esc(p.left ? 'Left ' + short(p.left) : T[p.team]?.name || short(p.team))}</a> · ${POS[p.pos]}${inj1(p.id)}</span></div>${ng && !p.left ? `<a class="pl-n" data-ng="${esc(ng.code)}"><span>Next game</span><b>${ng.home === p.team ? 'vs' : '@'} ${esc(short(ng.home === p.team ? ng.away : ng.home))}</b><i>${ng.utc ? new Date(ng.utc).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + fmtTime(new Date(ng.utc)) : ''}</i></a>` : ''}</div>
      <div class="pl-k">${tile('Games', rs.length)}${['min', 'pts', 'reb', 'ast', 'fg3m', 'fgp', 'tpp', 'ftp', 'stl', 'blk', 'tov'].map(k => tile(LK[k][1], lfmt(k, v[k]), k === 'tov' ? '' : k)).join('')}</div>
      <div class="card"><h2 class="h2">Per game</h2><div class="tablewrap ldw"><table class="ld"><thead><tr><th class="t">Games</th><th>GP</th>${SC.map(k => `<th class="${k === 'pts' ? 'k' : ''}">${LK[k][2]}</th>`).join('')}</tr></thead><tbody>${SP.map(([l, x]) => `<tr><td class="t">${l}</td><td>${x.length}</td>${SC.map(k => `<td class="${k === 'pts' ? 'k' : ''}">${lfmt(k, lval(k, x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
      <div id="plCar"></div>
      <div class="card"><h2 class="h2">Game log</h2><div class="tablewrap ldw"><table class="ld lg"><thead><tr><th class="t">Date</th><th class="t">Opponent</th><th>Res</th><th>MIN</th><th class="k">PTS</th><th>REB</th><th>AST</th><th>FG</th><th>3PT</th><th>FT</th><th>STL</th><th>BLK</th><th>TOV</th><th>PF</th><th>PIR</th></tr></thead><tbody>${all.map(r => `<tr class="bxr${r.dnp ? ' dnp' : ''}" data-g="${esc(r.game)}" title="Box score"><td class="t">${r.utc ? new Date(r.utc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : gDate(r)}</td><td class="t"><span class="ld-o"><i>${r.ha === 'A' ? '@' : 'vs'}</i>${crest(r.opp, '')}${esc(short(r.opp))}</span></td><td><span class="tag ${(r.res || '').toLowerCase()}">${r.res || ''}</span></td>${r.dnp ? '<td class="t" colspan="12">Did not play</td>' : line(r)}</tr>`).join('')}</tbody></table></div></div>`;
  }
  document.addEventListener('click', e => { const a = e.target.closest('[data-ng]'); if (!a) return; const g = D.games.find(x => String(x.code) === a.dataset.ng); if (g) { setMatchup(g.home, g.away, g.code); showTab('matchup'); } });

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
  stepper('gpLine', () => [5, 10]);
  $('#gpLine').addEventListener('input', () => { let v = parseFloat($('#gpLine').value); if (isNaN(v)) return; if (GP.m !== 'hcp' && v < 0.5) { v = 0.5; $('#gpLine').value = v; } GP.l[GP.m] = v; renderGameProps(); if (mSub === 'h2h') renderH2H(); });
  PK.onN(() => { renderGameProps(); renderHP(); });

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
    const lt = e.target.closest('#mLt button'); if (lt) { state.lt = lt.dataset.v; renderMatchup(); }
  });

  /* ---------- STATS LAB: Team stats (league rankings) ---------- */
  const CMP_ROWS = [['ppg', 'Points', 1], ['oppg', 'Points allowed', 0], ['diff', 'Point diff', 1], ['pace', 'Pace', 1],
      ['ortg', 'Off. rating', 1], ['drtg', 'Def. rating', 0], ['fgp', 'FG%', 1, '%'], ['tpp', '3PT%', 1, '%'],
      ['tpm', '3PT made', 1], ['opp_tpp', 'Opp 3PT%', 0, '%'], ['rpg', 'Rebounds', 1], ['orpg', 'Off. rebounds', 1],
      ['opp_rpg', 'Opp rebounds', 0], ['apg', 'Assists', 1], ['tpg', 'Turnovers', 0], ['spg', 'Steals', 1], ['ftp', 'FT%', 1, '%']];
  function cmpBars(h, a) { const th = T[h], ta = T[a]; if (!th || !ta) return '';
    const rows = CMP_ROWS.filter(([k]) => th[k] != null && ta[k] != null).map(([k, lab, hib, suf = '']) => { const x = th[k], y = ta[k];
      return { lab, a: n1(x) + suf, b: n1(y) + suf, ra: th.rank?.[k], rb: ta.rank?.[k], flat: k === 'pace', lead: x === y || k === 'pace' ? 0 : (hib ? x > y : x < y) ? -1 : 1 }; });
    return PK.versus(`${crest(h, '')}${esc(short(h))}`, `${esc(short(a))}${crest(a, '')}`, rows, Object.keys(T).length); }
  function dvpTableT(team, vsName) {
      const dv = D.dvp[team]; if (!dv) return '';
      return `<div class="dvp"><h3><b>${esc(short(team))}</b> defence · what ${esc(vsName)} can expect</h3>
        <table class="mini"><thead><tr><th>Pos</th>${STATS4.map(s => `<th>${s[1]}</th>`).join('')}</tr></thead><tbody>` +
        ['G', 'F', 'C'].map(p => `<tr><td><span class="pos ${p}">${p}</span> ${POS[p]}s</td>` + STATS4.map(([k]) => {
          const r = dv[p].rank?.[k];
          return `<td><span class="cell ${rankCls(r)}"><b>${n1(dv[p][k])}</b><i>#${r ?? '–'} · lg ${n1(D.dvpLeague[p][k])}</i></span></td>`;
        }).join('') + '</tr>').join('') + '</tbody></table></div>';
    }
  const ts = { sort: 'ppg' };
  function renderTeams() {
    if (!D) return;
    const codes = Object.keys(T).sort((x, y) => short(x).localeCompare(short(y)));
    const row = CMP_ROWS.find(r => r[0] === ts.sort) || CMP_ROWS[0], [key, lab, hib, suf = ''] = row;
    const list = codes.filter(c => T[c][key] != null).sort((x, y) => (T[x].rank?.[key] ?? 99) - (T[y].rank?.[key] ?? 99) || (hib ? T[y][key] - T[x][key] : T[x][key] - T[y][key]));
    $('#tsLeague').innerHTML = `<h2 class="h2">${esc(lab)}</h2><div class="ts-stats">${PK.pills(CMP_ROWS.map(r => [r[0], esc(r[1])]), key, 'sm')}</div>
      <div class="tablewrap" style="border:0;background:none"><table class="gpl ts-tbl"><thead><tr><th>#</th><th class="t">Team</th><th>${esc(lab)}</th><th>W-L</th><th>Points</th><th>Allowed</th><th>Diff</th></tr></thead><tbody>${list.map((c, i) => { const t = T[c], df = (t.ppg ?? 0) - (t.oppg ?? 0);
        return `<tr><td><span class="cell ${rankCls(t.rank?.[key])}"><b>${t.rank?.[key] ?? i + 1}</b></span></td><td class="t"><span class="ts-t">${crest(c, '')}<a class="tml" data-t="${esc(c)}">${esc(short(c))}</a></span></td><td><b>${n1(t[key])}${suf}</b></td><td>${t.w}-${t.l}</td><td>${n1(t.ppg)}</td><td>${n1(t.oppg)}</td><td class="${df > 0 ? 'y' : df < 0 ? 'n' : ''}">${df > 0 ? '+' : ''}${n1(df)}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  /* ---------- STATS LAB > TEAM PAGES ---------- */
  const tp = { t: null, per: 'g', all: false };
  const TF = ['pts', 'reb', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'pf', 'sec'];
  const TS = {}, GMIN = 40, PERM = 40; let GT = null;
  const poss = x => x.fga - x.oreb + x.tov + 0.44 * x.fta;
  // season totals of a team and of its opponents, with points by quarter
  function tsum(t) {
    if (TS[t]) return TS[t];
    const z = a => Object.fromEntries(TF.map((k, i) => [k, a ? a[i] : 0])), own = z(T[t].own), opp = z(T[t].opp), g = T[t].gp || 0;
    const q = [own, opp].map(x => (x.q = [0, 0, 0, 0], x.qn = 0, x.g = g, x));
    D.games.forEach(m => { if (!m.played || !m.q || (m.home !== t && m.away !== t)) return; const h = m.home === t; [m.q[h ? 'home' : 'away'], m.q[h ? 'away' : 'home']].forEach((l, i) => { for (let j = 0; j < 4; j++) q[i].q[j] += l[j] || 0; q[i].qn++; }); });
    const p = (poss(own) + poss(opp)) / 2; own.poss = opp.poss = p; own.r = opp; opp.r = own;
    return TS[t] = { own, opp, g };
  }
  const P = (a, b) => x => b(x) ? 100 * a(x) / b(x) : NaN;
  // [name, value, format, better when high (1), low (-1) or neither (0), shown per game]
  const EFG = x => 100 * (x.fgm + 0.5 * x.fg3m) / x.fga, FOUR = [['Points per 100 possessions', x => 100 * x.pts / x.poss, '1', 1], ['Effective FG%', EFG, '%', 1], ['Turnovers per 100 plays', x => 100 * x.tov / (x.fga + 0.44 * x.fta + x.tov), '1', -1], ['Offensive rebounds won', x => 100 * x.oreb / (x.oreb + x.r.dreb), '%', 1], ['Free throws made per 100 shots', x => 100 * x.ftm / x.fga, '1', 1]];
  const ROWS = [['Shooting'], ['Points', x => x.pts, '0', 1, 1], ['Field goals made', x => x.fgm, '0', 1, 1], ['Field goals tried', x => x.fga, '0', 0, 1], ['Field goal %', P(x => x.fgm, x => x.fga), '%', 1], ['3 pointers made', x => x.fg3m, '0', 1, 1], ['3 pointers tried', x => x.fg3a, '0', 0, 1], ['3 point %', P(x => x.fg3m, x => x.fg3a), '%', 1],
    ['2 pointers made', x => x.fgm - x.fg3m, '0', 1, 1], ['2 pointers tried', x => x.fga - x.fg3a, '0', 0, 1], ['2 point %', P(x => x.fgm - x.fg3m, x => x.fga - x.fg3a), '%', 1], ['Free throws made', x => x.ftm, '0', 1, 1], ['Free throws tried', x => x.fta, '0', 1, 1], ['Free throw %', P(x => x.ftm, x => x.fta), '%', 1],
    ['Rebounds and the rest'], ['Rebounds', x => x.reb, '0', 1, 1], ['Offensive rebounds', x => x.oreb, '0', 1, 1], ['Defensive rebounds', x => x.dreb, '0', 1, 1], ['Assists', x => x.ast, '0', 1, 1], ['Steals', x => x.stl, '0', 1, 1], ['Blocks', x => x.blk, '0', 1, 1], ['Turnovers', x => x.tov, '0', -1, 1], ['Fouls', x => x.pf, '0', -1, 1],
    ['Points by quarter'], ...[0, 1, 2, 3].map(i => [['1st', '2nd', '3rd', '4th'][i] + ' quarter', x => x.q[i] / x.qn, '1', 1]), ['1st half', x => (x.q[0] + x.q[1]) / x.qn, '1', 1], ['2nd half', x => (x.q[2] + x.q[3]) / x.qn, '1', 1]];
  const tmf = (v, f) => v == null || !isFinite(v) ? '–' : f === '0' ? Math.round(v).toLocaleString('en-US') : v.toFixed(1) + (f === '%' ? '%' : '');
  const NT = () => Object.keys(T).length;
  const trank = (t, side, f, hi) => { const me = f(tsum(t)[side]); if (!isFinite(me)) return null; const d = (side === 'own' ? 1 : -1) * (hi || 1); return 1 + Object.keys(T).filter(c => { const v = T[c].gp ? f(tsum(c)[side]) : NaN; return isFinite(v) && (v - me) * d > 1e-9; }).length; };
  const trk = (r, hi) => r == null ? '' : hi === 0 ? `<span class="pk-rk">${PK.ord(r)}</span>` : PK.rank(r, NT());
  const sect = (id, title, body, r = '') => `<section class="card tm-s" id="tm-${id}"><div class="tm-t"><h2 class="h2">${title}</h2>${r}</div>${body}</section>`;
  const seg = (id, l, on) => `<div class="lseg sm" id="${id}">${l.map(([v, n]) => `<button data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${n}</button>`).join('')}</div>`;
  // what every team did in every game, from the player lines
  function gtot() { if (GT) return GT; GT = {}; L.forEach(r => { const k = r.game + '|' + r.team, x = GT[k] ||= { min: 0, pts: 0, reb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, pf: 0 }; for (const f in x) x[f] += r[f] || 0; }); return GT; }
  // the official team line of every game (in the EuroLeague it also counts team rebounds and turnovers)
  const BX = {}, gbox = (g, t) => BX[g + '|' + t] ||= (l => l && Object.fromEntries(TF.map((k, i) => [k, l[i]])))(D.box?.[g]?.[T_SIDE(g, t)]);
  const T_SIDE = (g, t) => D.games.find(x => x.code == g).home === t ? 0 : 1;
  function statBox(t) {
    const { own, opp, g } = tsum(t), cut = ROWS.findIndex(x => x[0] === 'Rebounds and the rest');
    const tb = l => `<table class="ld tm-st"><thead><tr><th class="t"></th><th>${esc(short(t))}</th><th>Rank</th><th>Opp</th><th>Rank</th></tr></thead><tbody>${l.map(([n, f, m, hi, pg]) => { if (!f) return `<tr class="gr"><td class="t" colspan="5">${n}</td></tr>`;
      const v = x => pg && tp.per !== 't' ? tmf(f(x) / g, '1') : tmf(f(x), m); return `<tr><td class="t">${n}</td><td class="v">${v(own)}</td><td>${trk(trank(t, 'own', f, hi), hi)}</td><td class="v">${v(opp)}</td><td>${trk(trank(t, 'opp', f, hi), hi)}</td></tr>`; }).join('')}</tbody></table>`;
    return `<div class="tm-2 in">${tb(ROWS.slice(0, cut))}${tb(ROWS.slice(cut))}</div>`;
  }
  function fourBox(t) {
    const { own, opp } = tsum(t), pace = x => x.poss / (x.sec / 60) * GMIN;
    return `<div class="ldw"><table class="ld tm-cv"><thead><tr><th class="t"></th><th colspan="2" class="gh">Offence</th><th colspan="2" class="gh">Defence</th></tr></thead><tbody>${FOUR.map(([n, f, m, hi]) => `<tr><td class="t">${n}</td><td class="v">${tmf(f(own), m)}</td><td>${trk(trank(t, 'own', f, hi))}</td><td class="v">${tmf(f(opp), m)}</td><td>${trk(trank(t, 'opp', f, hi))}</td></tr>`).join('')}
      <tr><td class="t">Pace, possessions per game</td><td class="v">${tmf(pace(own), '1')}</td><td>${trk(trank(t, 'own', pace, 0), 0)}</td><td></td><td></td></tr></tbody></table></div>`;
  }
  function injBox(t) {
    const l = INJ ? (INJ.teams[t] || []) : [];
    const tb = x => `<table class="ld"><tbody>${x.map(e => `<tr><td class="no">${esc(e.pos || '')}</td><td class="t">${e.pid ? `<a class="pl-a" data-pl="${esc(e.pid)}">${esc(e.name)}</a>` : esc(e.name)}</td><td class="t in">${esc(e.reason || '')}${e.back ? `<small>${esc(e.back)}</small>` : ''}</td><td><span class="st-pill st-${esc(e.status)}">${esc(e.status)}</span></td></tr>`).join('')}</tbody></table>`, h = Math.ceil(l.length / 2);
    return l.length ? `<div class="tm-inj${l.length > 3 ? ' tm-2 in' : ''}">${l.length > 3 ? tb(l.slice(0, h)) + tb(l.slice(h)) : tb(l)}</div>` : '<p class="hint">No players listed.</p>';
  }
  function splitBox(t) {
    const gs = teamGames(t), C = [['PTS', (o, p, n) => o.pts / n], ['OPP', (o, p, n) => p.pts / n], ['FG%', o => 100 * o.fgm / o.fga], ['3P%', o => 100 * o.fg3m / o.fg3a], ['REB', (o, p, n) => o.reb / n], ['AST', (o, p, n) => o.ast / n], ['TOV', (o, p, n) => o.tov / n]];
    const S = [['Season', gs], ['Home', gs.filter(x => x.home)], ['Away', gs.filter(x => !x.home)]].filter(x => x[1].length);
    const add = (l, k) => l.reduce((a, x) => { const v = gbox(x.g.code, k ? x.oppCode : t); if (v) for (const f in v) a[f] = (a[f] || 0) + v[f]; return a; }, {});
    return `<div class="tablewrap ldw"><table class="ld tmt"><thead><tr><th class="t"></th><th>W-L</th>${C.map(c => `<th>${c[0]}</th>`).join('')}<th>Diff</th></tr></thead><tbody>${S.map(([l, x]) => { const o = add(x), p = add(x, 1), w = x.filter(y => y.margin > 0).length, d = (o.pts - p.pts) / x.length; return `<tr><td class="t">${l}</td><td class="v">${w}-${x.length - w}</td>${C.map(c => `<td>${tmf(c[1](o, p, x.length), '1')}</td>`).join('')}<td class="${d > 0 ? 'res-W' : 'res-L'}">${d > 0 ? '+' : ''}${tmf(d, '1')}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  const dstr = g => g.utc ? new Date(g.utc).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : gDate(g);
  function schedBox(t) {
    const gs = D.games.filter(g => g.home === t || g.away === t).sort((a, b) => (a.utc || 'z').localeCompare(b.utc || 'z')), np = gs.filter(g => g.played).length; let w = 0, l = 0;
    const five = x => x ? [(100 * x.fgm / x.fga).toFixed(1), (100 * x.fg3m / (x.fg3a || 1)).toFixed(1), x.reb, x.ast, x.tov] : ['', '', '', '', ''], H = ['FG%', '3P%', 'REB', 'AST', 'TOV'];
    return `<div class="tablewrap ldw"><table class="ld tmt tm-sc"><thead><tr><th class="t" colspan="4"></th><th colspan="5" class="gh">${esc(short(t))}</th><th colspan="5" class="gh">Opponent</th></tr><tr><th class="t">Date</th><th class="t">Opponent</th><th>Result</th><th>Rec</th>${H.map(h => `<th>${h}</th>`).join('').repeat(2)}</tr></thead><tbody>${gs.map((g, i) => { const home = g.home === t, o = home ? g.away : g.home, hid = i < np - 10 || i >= np + 6 ? ' hidden' : '', op = `<span class="ld-o"><i>${home ? 'vs' : '@'}</i>${crest(o, '')}${esc(short(o))}</span>`;
      if (!g.played) return `<tr class="go" data-ng="${esc(g.code)}"${hid}><td class="t">${dstr(g)}</td><td class="t">${op}</td><td class="t" colspan="12">${g.utc ? fmtTime(new Date(g.utc)) : 'TBC'}</td></tr>`;
      const a = home ? g.hs : g.as, b = home ? g.as : g.hs, r = a > b ? 'W' : 'L'; a > b ? w++ : l++;
      return `<tr class="bxr" data-g="${esc(g.code)}" title="Box score"${hid}><td class="t">${dstr(g)}</td><td class="t">${op}</td><td><span class="res-${r}">${r}</span> ${a}-${b}</td><td>${w}-${l}</td>${[...five(gbox(g.code, t)), ...five(gbox(g.code, o))].map((x, j) => `<td class="${j === 5 ? 'gl' : ''}">${x}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>${gs.length > 16 ? `<button class="ghost tm-all">Show all ${gs.length} games</button>` : ''}`;
  }
  function rosterRows(t) {
    const by = {}; L.forEach(r => { if (r.team === t) (by[r.id] ||= []).push(r); }); const G = gtot();
    return Object.entries(by).map(([id, rs]) => { const s = {}; ['min', 'pts', 'reb', 'oreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'pir', 'start'].forEach(k => s[k] = rs.reduce((a, r) => a + (+r[k] || 0), 0)); s.dreb = s.reb - s.oreb;
      const m = {}, o = {}; rs.forEach(r => { const a = G[r.game + '|' + t], b = G[r.game + '|' + r.opp]; for (const f in a) { m[f] = (m[f] || 0) + a[f]; o[f] = (o[f] || 0) + (b ? b[f] : 0); } });
      return { id, name: rs.at(-1).name, pos: rs.at(-1).pos, n: rs.length, s, m, o }; }).sort((a, b) => b.s.min / b.n * Math.min(1, b.n / 5) - a.s.min / a.n * Math.min(1, a.n / 5));
  }
  function rosterBox(t) {
    const rows = rosterRows(t), pc = (a, b) => b ? (100 * a / b).toFixed(1) : '', a = tp.per === 'a';
    const base = [['MIN', s => s.min], ['PTS', s => s.pts], ['FG', s => s.fgm], ['FGA', s => s.fga], ['FG%', s => pc(s.fgm, s.fga), 1], ['3P', s => s.fg3m], ['3PA', s => s.fg3a], ['3P%', s => pc(s.fg3m, s.fg3a), 1], ['FT', s => s.ftm], ['FTA', s => s.fta], ['FT%', s => pc(s.ftm, s.fta), 1], ['OREB', s => s.oreb], ['DREB', s => s.dreb], ['REB', s => s.reb], ['AST', s => s.ast], ['STL', s => s.stl], ['BLK', s => s.blk], ['TOV', s => s.tov], ['PF', s => s.pf], ['PIR', s => s.pir]];
    const sh = (s, m) => s.min / (m.min / 5);
    const adv = [['MIN', x => (x.s.min / x.n).toFixed(1)], ['TS%', ({ s }) => pc(s.pts, 2 * (s.fga + 0.44 * s.fta)), 'True shooting %'], ['eFG%', ({ s }) => pc(s.fgm + 0.5 * s.fg3m, s.fga), 'Effective field goal %'], ['3PA rate', ({ s }) => pc(s.fg3a, s.fga), 'Share of his shots that are 3 pointers'], ['FT rate', ({ s }) => pc(s.fta, s.fga), 'Free throws tried per 100 shots'],
      ['USG%', ({ s, m }) => pc((s.fga + 0.44 * s.fta + s.tov) * (m.min / 5), s.min * (m.fga + 0.44 * m.fta + m.tov)), 'Share of team plays he finished while on the floor'], ['AST%', ({ s, m }) => pc(s.ast, sh(s, m) * m.fgm - s.fgm), 'Share of teammate baskets he assisted while on the floor'], ['OREB%', ({ s, m, o }) => pc(s.oreb, sh(s, m) * (m.oreb + o.reb - o.oreb)), 'Share of offensive rebounds while on the floor'], ['DREB%', ({ s, m, o }) => pc(s.dreb, sh(s, m) * (m.reb - m.oreb + o.oreb)), 'Share of defensive rebounds while on the floor'], ['TOV%', ({ s }) => pc(s.tov, s.fga + 0.44 * s.fta + s.tov), 'Turnovers per 100 plays'], ['STL per ' + PERM, ({ s }) => (s.stl / s.min * PERM).toFixed(1)], ['BLK per ' + PERM, ({ s }) => (s.blk / s.min * PERM).toFixed(1)]];
    const C = a ? adv : base, val = (x, c) => { if (a) return c[1](x); if (c[2]) return c[1](x.s); const v = c[1](x.s); return tp.per === 't' ? Math.round(v) : (tp.per === 'm' ? (c[0] === 'MIN' ? v / x.n : v / x.s.min * PERM) : v / x.n).toFixed(1); };
    return `<div class="tablewrap ldw"><table class="ld tmt tm-ro"><thead><tr><th class="t">Player</th><th>Pos</th><th>GP</th><th>GS</th>${C.map(c => `<th${a && c[2] ? ` title="${c[2]}"` : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(x => `<tr><td class="t"><a class="pl-a" data-pl="${esc(x.id)}">${esc(x.name)}</a></td><td>${x.pos}</td><td>${x.n}</td><td>${x.s.start}</td>${C.map(c => { const v = val(x, c); return `<td class="${c[0] === 'PTS' ? 'v' : +v === 0 ? 'z' : ''}">${v}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const EASTC = [];
  let COACH = {}; fetch('data/coaches.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).then(j => { COACH = j; if (curTab === 'team' && tp.t && T && L) renderTeamPage(); }).catch(() => {});
  const posIn = (t, l) => PK.ord(standings(l).findIndex(r => r.c === t) + 1);
  function teamPage(t) {
    const { own, opp, g } = tsum(t), x = T[t], ng = nextGameOf(t), gs = teamGames(t), rec = f => { const l = gs.filter(f), w = l.filter(y => y.margin > 0).length; return w + '-' + (l.length - w); };
    const tile = (l, v, r) => `<div><span>${l}</span><b>${v}</b><i>${r ? trk(r) : ''}</i></div>`, nav = [['inj', 'Injuries'], ['sched', 'Schedule'], ['stats', 'Team stats'], ['four', 'Four factors'], ['split', 'Splits'], ['roster', 'Players']];
    const net = c => 100 * (tsum(c).own.pts - tsum(c).opp.pts) / tsum(c).own.poss;
    const fact = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`; 
    return `<div class="crumb"><button data-t0="1">‹ All teams</button></div>
      <div class="card tm-h">${crest(t, '')}<div class="tm-n"><b>${esc(x.name || short(t))}</b><dl class="tm-f">${fact('Record', x.w + '-' + x.l)}${fact('Position', posIn(t, Object.keys(T)))}${COACH[t] ? fact('Head coach', esc(COACH[t])) : ''}</dl></div>${ng ? `<a class="pl-n" data-ng="${esc(ng.code)}"><span>Next game</span><b>${ng.home === t ? 'vs' : '@'} ${esc(short(ng.home === t ? ng.away : ng.home))}</b><i>${ng.utc ? dstr(ng) + ', ' + fmtTime(new Date(ng.utc)) : ''}</i></a>` : ''}</div>
      <div class="pl-k tm-k">${tile('Points per game', tmf(own.pts / g, '1'), trank(t, 'own', y => y.pts / y.g, 1))}${tile('Points allowed', tmf(opp.pts / g, '1'), trank(t, 'opp', y => y.pts / y.g, 1))}${tile('Net rating', (net(t) > 0 ? '+' : '') + tmf(net(t), '1'), 1 + Object.keys(T).filter(c => T[c].gp && net(c) > net(t)).length)}${tile('Home', rec(y => y.home))}${tile('Away', rec(y => !y.home))}${tile('Last 10', rec((y, i) => i >= gs.length - 10))}</div>
      <nav class="tm-nav">${nav.map(([k, l]) => `<button data-j="${k}">${l}</button>`).join('')}</nav>
      ${sect('inj', 'Injury report', injBox(t))}
      ${sect('sched', 'Schedule and results', schedBox(t))}
      ${sect('stats', 'Team stats and rankings', statBox(t), seg('tmPer', [['t', 'Total'], ['g', 'Per game']], tp.per === 't' ? 't' : 'g'))}
      <div class="tm-2">${sect('four', 'Ratings and four factors', fourBox(t))}${sect('split', 'Splits', splitBox(t))}</div>
      ${sect('roster', 'Players', rosterBox(t), seg('tmPl', [['g', 'Per game'], ['m', 'Per ' + PERM + ' minutes'], ['t', 'Total'], ['a', 'Advanced']], tp.per))}`;
  }
  const GROUPS = () => [['EuroLeague', Object.keys(T)]];
  function renderTeamPage() {
    if (!T || !L) return;
    $('#tmBody').innerHTML = tp.t && T[tp.t] ? teamPage(tp.t) : `<div class="tm-grid one">${GROUPS().map(([n, c]) => `<div class="card"><h2 class="h2">${n}</h2>${standings(c).map(r => `<a class="tml tm-c" data-t="${esc(r.c)}">${crest(r.c, '')}<b>${esc(T[r.c].name || short(r.c))}</b></a>`).join('')}</div>`).join('')}</div>`;
  }
  const tFromUrl = () => { const t = new URLSearchParams(location.hash.split('?')[1] || '').get('t'); return T && T[t] ? t : null; };
  function openTeam(t) { const here = curTab === 'team'; closeBox(); if (!here) showTab('team'); tp.t = t || null; try { history[here ? 'pushState' : 'replaceState']({ tab: 'team' }, '', '#team' + (t ? '?t=' + t : '')); } catch (e) {} renderTeamPage(); window.scrollTo(0, 0); }
  window.addEventListener('popstate', () => { if (curTab === 'team') { tp.t = tFromUrl(); renderTeamPage(); } });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-pl]'); if (a) { openPlayer(a.dataset.pl); return; }
    if (e.target.closest('[data-t0]')) { openTeam(null); return; }
    const j = e.target.closest('.tm-nav [data-j]'); if (j) { const x = $('#tm-' + j.dataset.j); if (x) window.scrollTo({ top: x.getBoundingClientRect().top + scrollY - (innerWidth < 900 ? 64 : 106), behavior: 'smooth' }); return; }
    const al = e.target.closest('.tm-all'); if (al) { al.previousElementSibling.querySelectorAll('tr[hidden]').forEach(r => r.hidden = false); al.remove(); return; }
    const p = e.target.closest('#tmPer button, #tmPl button'); if (p) { tp.per = p.dataset.v; const y = scrollY; renderTeamPage(); window.scrollTo(0, y); }
  });

  /* ---------- STATS LAB > HEAD TO HEAD: any two teams ---------- */
  const hh = { a: null, b: null };
  function renderDuel() {
    if (!D) return;
    const codes = Object.keys(T).sort((x, y) => short(x).localeCompare(short(y)));
    if (!$('#hhA').options.length) { const o = codes.map(c => `<option value="${c}">${esc(T[c].name || short(c))}</option>`).join(''); $('#hhA').innerHTML = o; $('#hhB').innerHTML = o; }
    hh.a ||= state.mHome || codes[0]; hh.b ||= state.mAway || codes[1]; if (hh.a === hh.b) hh.b = codes.find(c => c !== hh.a);
    const A = hh.a, B = hh.b; $('#hhA').value = A; $('#hhB').value = B;
    const st = Object.fromEntries(standings(Object.keys(T)).map((r, i) => [r.c, [i + 1, r]])), tg = {}; [A, B].forEach(c => { tg[c] = teamGames(c); });
    const ng = D.games.filter(g => !g.played && ((g.home === A && g.away === B) || (g.home === B && g.away === A))).sort((x, y) => (x.utc || '').localeCompare(y.utc || ''))[0];
    const side = c => `<div>${crest(c, '')}<a class="tml" data-t="${esc(c)}">${esc(T[c].name || short(c))}</a><span>${T[c].w}-${T[c].l}</span><span class="form">${(T[c].form || []).map(r => `<span class="${r}">${r}</span>`).join('')}</span></div>`;
    $('#hhHead').innerHTML = `${side(A)}<div class="mid">${ng ? `<a data-ng="${esc(ng.code)}"><span>Next meeting</span><b>${ng.utc ? new Date(ng.utc).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : ''}</b><i>at ${esc(short(ng.home))}</i></a>` : '<b>vs</b>'}</div>${side(B)}`;
    const sp = (c, f) => { const g = tg[c].filter(f); return [g.filter(x => x.margin > 0).length, g.length - g.filter(x => x.margin > 0).length]; };
    const rows = [['All games', () => 1], ['Home', x => x.home], ['Away', x => !x.home], ['Close games, 5 points or less', x => Math.abs(x.margin) <= 5]].map(([l, f]) => { const a = sp(A, f), b = sp(B, f), p = x => x[0] + x[1] ? x[0] / (x[0] + x[1]) : -1; return { lab: l, a: a.join('-'), b: b.join('-'), lead: p(a) === p(b) ? 0 : p(a) > p(b) ? -1 : 1 }; });
    ['Last 5', 'Last 10'].forEach((l, i) => { const f = c => { const g = tg[c].slice(i ? -10 : -5), w = g.filter(x => x.margin > 0).length; return [w, g.length - w]; }, a = f(A), b = f(B); rows.push({ lab: l, a: a.join('-'), b: b.join('-'), lead: a[0] === b[0] ? 0 : a[0] > b[0] ? -1 : 1 }); });
    const h = `${crest(A, '')}${esc(short(A))}`, h2 = `${esc(short(B))}${crest(B, '')}`;
    $('#hhRec').innerHTML = PK.versus(h, h2, rows, codes.length);
    $('#hhCmp').innerHTML = cmpBars(A, B);
    $('#hhDvp').innerHTML = dvpTableT(B, short(A)) + dvpTableT(A, short(B));
    const recent = c => `<div><h3 class="hh-t">${crest(c, '')}${esc(short(c))}</h3><table class="ld"><tbody>${tg[c].slice(-10).reverse().map(x => `<tr class="bxr" data-g="${esc(x.g.code)}" title="Box score"><td class="t">${x.g.utc ? new Date(x.g.utc).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}</td><td class="t"><span class="ld-o"><i>${x.home ? 'vs' : '@'}</i>${crest(x.oppCode, '')}${esc(short(x.oppCode))}</span></td><td><span class="tag ${x.margin > 0 ? 'w' : 'l'}">${x.margin > 0 ? 'W' : 'L'}</span></td><td class="k">${x.own}-${x.opp}</td></tr>`).join('')}</tbody></table></div>`;
    $('#hhLast').innerHTML = recent(A) + recent(B);
    pastMeet($('#hhMeet'), A, B, renderDuel);
  }
  document.addEventListener('change', e => { if (e.target.id === 'hhA') { if (e.target.value === hh.b) hh.b = hh.a; hh.a = e.target.value; renderDuel(); } if (e.target.id === 'hhB') { if (e.target.value === hh.a) hh.a = hh.b; hh.b = e.target.value; renderDuel(); } });
  document.addEventListener('click', e => {
    const sp = e.target.closest('#tsLeague .ts-stats button'); if (sp) { ts.sort = sp.dataset.v; renderTeams(); return; }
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
  function labGrp() { const ic = document.querySelector('.tabs button[data-tab="teams"] svg')?.outerHTML || '';
    return `<div class="sd-grp${LAB.includes(curTab) ? ' on' : ''}"><button class="sd-main" data-tab="teams">${ic}<span>Stats Lab</span></button>
      ${[['teams', 'Team rankings'], ['team', 'Teams'], ['log', 'Player stats'], ['duel', 'Head to head']].map(([t, l]) => `<button class="sd-sub${curTab === t ? ' on' : ''}" data-tab="${t}">${l}</button>`).join('')}</div>`; }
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
    const logo = document.querySelector('.brand .logo');
    side.innerHTML = `<div class="sd-brand">${logo ? logo.outerHTML : ''}</div>
      <nav>${it('schedule')}${it('standings', stand)}${it('matchup', msub)}${labGrp()}${it('injuries')}</nav>`;
  }
  function playersOf(team) { hp.team = team; hp.id = null; showTab('matchup'); showSub('players'); window.scrollTo({ top: 0 }); }
  document.addEventListener('click', e => {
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
  }
  document.addEventListener('click', e => { const b = e.target.closest('.crumb [data-back]'); if (!b) return;
    if (b.dataset.back === 'schedule') { const g = curGame(); if (g) { state.round = g.round; $('#roundSel').value = g.round; state.team = ''; renderSchedule(); } }
    showTab(b.dataset.back); });
  // keep the menu and breadcrumbs in step with whatever changes
  const after = f => function () { const r = f.apply(this, arguments); try { renderSide(); renderCrumbs(); } catch (err) { console.error(err); } return r; };
  showTab = after((f => function (n) { const r = f.apply(this, arguments); if (n === 'teams') renderTeams(); if (n === 'duel') renderDuel(); if (n === 'team' && T && L) { if (!arguments[1]) tp.t = null; renderTeamPage(); } if (n === 'log' && !arguments[1] && L) { pl.id = null; if (!pl.keep) { pl.q = pl.pos = pl.team = $('#lPlayer').value = $('#lTeam').value = ''; pl.n = 50; } renderLog(); } document.querySelector('.tabs button[data-tab="teams"]')?.classList.toggle('on', LAB.includes(n)); return r; })(showTab)); showSub = after((f => function () { const r = f.apply(this, arguments); renderHP(); headPick(); return r; })(showSub)); renderMatchup = after(renderMatchup);  renderStandings = after(renderStandings);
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
    const h = location.hash.replace('#', '').split('?')[0], pid = pidFromUrl();
    if (h === 'log' && pid) { pl.id = pid; renderLog(); }
    if (h === 'team') tp.t = tFromUrl();
    showTab(TABS.includes(h) ? h : 'schedule', true);
      try { history.replaceState({ tab: curTab }, '', '#' + curTab + (curTab === 'log' && pl.id ? '?p=' + encodeURIComponent(pl.id) : curTab === 'team' && tp.t ? '?t=' + tp.t : '')); } catch (e) {}
    });
  }).catch(err => {
    $('#schedList').innerHTML = `<div class="empty">Couldn't load the data (${esc(err.message)}).</div>`;
  });
})();
