/* PropKit: shared pieces for the prop checks on every hub (market pills, hit-rate tiles, last 5 / 10 bar chart). */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let N = 5;
  try { N = +localStorage.getItem('pk.n') || 5; } catch (e) {}
  const subs = [];
  const PK = {
    esc,
    get n() { return N; },
    // a row of pill buttons, like the bookmaker market tabs
    pills(items, cur, cls = '') {
      return `<div class="pk-pills ${cls}" role="tablist">${items.map(([v, l]) => `<button type="button" role="tab" data-v="${esc(v)}" aria-selected="${String(v) === String(cur)}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    },
    pct(y, n) { return n ? Math.round(y / n * 100) : null; },
    // a hit-rate tile: label, % and y/n
    tile(label, y, n, note) {
      const p = PK.pct(y, n), c = p == null ? '' : p >= 60 ? 'good' : p <= 40 ? 'bad' : '';
      return `<div class="pk-tile ${c}"><span>${label}</span><b>${p == null ? '–' : p + '%'}</b><i>${n ? y + '/' + n : 'no games'}${note ? ' · ' + note : ''}</i></div>`;
    },
    stat(label, value, note) { return `<div class="pk-tile plain"><span>${label}</span><b>${value}</b><i>${note || '&nbsp;'}</i></div>`; },
    // rows: [{v, lab, sub, hit, attrs, cls}] oldest first; line drawn across; only the last N are shown
    chart(rows, line, opts = {}) {
      const r = rows.slice(-N);
      const head = `<div class="pk-ch-h"><span class="pk-ch-t">${opts.title || 'Last games'}</span>${PK.pills([[5, 'Last 5'], [10, 'Last 10']], N, 'pk-n')}</div>`;
      if (!r.length) return `<div class="pk-chart">${head}<p class="pk-empty">No games yet.</p></div>`;
      const vals = r.map(x => x.v), avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const ln = isNaN(line) ? null : line;
      let lo = Math.min(0, ...vals, ln ?? 0), hi = Math.max(...vals, ln ?? 0, 0);
      if (hi === lo) hi = lo + 1;
      const pad = (hi - lo) * 0.14; hi += pad; if (lo < 0) lo -= pad;
      const y = v => (v - lo) / (hi - lo) * 100, y0 = y(0);
      const fmt = opts.fmt || (v => Number.isInteger(v) ? v : v.toFixed(1));
      const cols = r.map(x => {
        const top = Math.max(y(x.v), y0), bot = Math.min(y(x.v), y0), h = Math.max(top - bot, 1.2);
        const cls = x.hit == null ? 'nil' : x.hit ? 'hit' : 'miss';
        const tag = x.attrs ? 'a' : 'div';
        return `<${tag} class="pk-col ${x.cls || ''}" ${x.attrs || ''}><div class="pk-bar ${cls}" style="bottom:${bot}%;height:${h}%"><b class="${x.v < 0 ? 'neg' : ''}">${fmt(x.v)}</b></div></${tag}>`;
      }).join('');
      const labs = r.map(x => `<div class="pk-lab"><b>${x.lab}</b>${x.sub ? `<i>${x.sub}</i>` : ''}</div>`).join('');
      const hits = r.filter(x => x.hit === true).length, dec = r.filter(x => x.hit != null).length;
      return `<div class="pk-chart">${head}
        <div class="pk-plot">${lo < 0 ? `<div class="pk-zero" style="bottom:${y0}%"></div>` : ''}
          ${ln != null ? `<div class="pk-line" style="bottom:${y(ln)}%"><em>${esc(opts.lineLab || ln)}</em></div>` : ''}
          <div class="pk-avg" style="bottom:${y(avg)}%"></div>
          <div class="pk-cols">${cols}</div></div>
        <div class="pk-labs">${labs}</div>
        <div class="pk-ch-f">${!PK.avgOnly && dec ? `<b>${hits}/${dec}</b> hit in the last ${r.length}` : ''}<span>avg <b>${fmt(+avg.toFixed(1))}</b></span></div></div>`;
    },
    // cover-rate table: one row per team with all / venue / last N rates, average and a small bar per recent game
    // rows: [{name, line, all:[y,n], ven:[y,n,label], avg, games:[{d, hit}]}] (games oldest first; d = distance from the line)
    cover(rows, opts = {}) {
      const rate = (y, n) => { const p = PK.pct(y, n); return p == null ? ['–', ''] : [p + '%', p >= 60 ? 'good' : p <= 40 ? 'bad' : '']; };
      const mx = Math.max(1, ...rows.flatMap(r => r.games.slice(-N).map(g => Math.abs(g.d))));
      const sp = gs => `<span class="pk-spark">${gs.slice(-N).map(g => { const h = Math.max(2, Math.round(Math.abs(g.d) / mx * 18)) + 'px', u = `<u class="${g.hit ? '' : 'm'}" style="height:${h}"></u>`;
        return `<span><i>${g.d > 0 ? u : ''}</i><i>${g.d <= 0 ? u : ''}</i></span>`; }).join('')}</span>`;
      const body = rows.map(r => { const l = r.games.slice(-N), ly = l.filter(g => g.hit).length, a = rate(...r.all), v = rate(r.ven[0], r.ven[1]), lr = rate(ly, l.length);
        return `<tr><td>${r.name}${r.line ? `<span>${r.line}</span>` : ''}</td><td class="${a[1]}">${a[0]}<i>${r.all[0]}/${r.all[1]}</i></td><td class="${v[1]}">${v[0]}<i>${r.ven[0]}/${r.ven[1]} ${r.ven[2] || ''}</i></td><td class="${lr[1]}">${ly}/${l.length}</td><td>${r.avg}</td><td class="sp">${sp(r.games)}</td></tr>`; }).join('');
      return `<div class="pk-cover"><div class="pk-ch-h"><span class="pk-ch-t">${opts.title || 'Hit rate'}</span>${PK.pills([[5, 'Last 5'], [10, 'Last 10']], N, 'pk-n')}</div>
        <div style="overflow-x:auto"><table><thead><tr><th>Team</th><th>All</th><th>Venue</th><th>Last ${N}</th><th>${opts.avgLab || 'Avg'}</th><th class="sp">Last ${N} games</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    },
    // league rank as a label: 1st, 2nd ... in one of five steps (t1 = top of the league, t5 = bottom)
    cuts(n) { const a = Math.round(n / 6), b = Math.round(n / 3); return [a, b, n - b, n - a]; },
    tier(r, n) { if (r == null) return ''; const c = PK.cuts(n), i = c.findIndex(x => r <= x); return 't' + (i < 0 ? 5 : i + 1); },
    ord(r) { if (r == null) return '–'; const t = r % 100; return r + (t > 10 && t < 14 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[r % 10] || 'th')); },
    rank(r, n) { return `<span class="pk-rk ${PK.tier(r, n)}">${PK.ord(r)}</span>`; },
    rankKey(n) { const c = PK.cuts(n); return `<div class="pk-key">${[`Top ${c[0]}`, `${c[0] + 1}–${c[1]}`, `${c[1] + 1}–${c[2]}`, `${c[2] + 1}–${c[3]}`, `Bottom ${n - c[3]}`].map((l, i) => `<span><i class="t${i + 1}"></i>${l}</span>`).join('')}</div>`; },
    // two teams side by side. The bar is the league position (1st = full, last = empty), not the raw number.
    // rows: [{lab, a, b, ra, rb, lead}] (lead: -1 first team, 1 second team, 0 level); rows without ranks show the values only
    versus(A, B, rows, n) {
      const bar = (r, x) => r == null ? '' : `<div><i class="${x.flat ? '' : PK.tier(r, n)}" style="width:${Math.max(3, Math.round((n - r + 1) / n * 100))}%"></i></div>`;
      const lab = (r, x) => r == null ? '' : x.flat ? `<span class="pk-rk">${PK.ord(r)}</span>` : PK.rank(r, n);   // flat: neither good nor bad (pace)
      return `<table class="pk-vs"><thead><tr><th class="r" colspan="3"><span>${A}</span></th><th></th><th class="l" colspan="3"><span>${B}</span></th></tr></thead><tbody>${rows.map(x => x.head ? `<tr class="hd"><td colspan="7">${x.head}</td></tr>` :
        `<tr><td class="v r${x.lead < 0 ? ' lead' : ''}">${x.a}</td><td class="k">${lab(x.ra, x)}</td><td class="b r">${bar(x.ra, x)}</td><td class="lab">${x.lab}</td><td class="b l">${bar(x.rb, x)}</td><td class="k">${lab(x.rb, x)}</td><td class="v l${x.lead > 0 ? ' lead' : ''}">${x.b}</td></tr>`).join('')}</tbody></table>${PK.rankKey(n)}`;
    },
    onN(fn) { subs.push(fn); },
    // a long pill row with arrows either side to scroll through it
    scroll(html, cls = '') { return `<div class="pk-scroller ${cls}"><button class="pk-arr l" type="button" aria-label="Scroll left">‹</button><div>${html}</div><button class="pk-arr r" type="button" aria-label="Scroll right">›</button></div>`; },
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('.pk-arr');
    if (a) { const row = a.parentNode.querySelector('.pk-pills'); if (row) row.scrollBy({ left: (a.classList.contains('l') ? -1 : 1) * row.clientWidth * 0.8, behavior: 'smooth' }); return; }
    const b = e.target.closest('.pk-n button'); if (!b) return;
    N = +b.dataset.v; try { localStorage.setItem('pk.n', N); } catch (err) {}
    subs.forEach(f => { try { f(); } catch (err) { console.error(err); } });
  });
  // keep the picked pill of a scrolling row in view whenever a row is drawn
  const centre = root => root.querySelectorAll && root.querySelectorAll('.pk-scroller .pk-pills').forEach(row => {
    const on = row.querySelector('.on'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2; });
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) centre(n.parentNode || n); }).observe(document.documentElement, { childList: true, subtree: true });
  window.PK = PK;
})();

/* the line above the menu that links the four hubs */
window.PK.hubs = cur => `<nav class="hubs" aria-label="Hubs"><div class="hubs-in">${[["nfl-hub", "NFL", "#ef4a56", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghnfl\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#d9713c\"/><stop offset=\".55\" stop-color=\"#d9713c\"/><stop offset=\"1\" stop-color=\"#9a4420\"/></radialGradient><clipPath id=\"chnfl\"><path d=\"M-20 0C-14 -9.6 -6.5 -12.4 0 -12.4S14 -9.6 20 0C14 9.6 6.5 12.4 0 12.4S-14 9.6 -20 0Z\"/></clipPath></defs><g transform=\"translate(20 20) rotate(-32) scale(1.0632)\"><path d=\"M-20 0C-14 -9.6 -6.5 -12.4 0 -12.4S14 -9.6 20 0C14 9.6 6.5 12.4 0 12.4S-14 9.6 -20 0Z\" fill=\"url(#ghnfl)\"/><g clip-path=\"url(#chnfl)\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.6\"><path d=\"M-13.2 -13Q-9.6 0 -13.2 13M13.2 -13Q9.6 0 13.2 13\"/></g><path d=\"M-6.4 0H6.4M-4.5 -2.7V2.7M-1.5 -2.7V2.7M1.5 -2.7V2.7M4.5 -2.7V2.7\" stroke=\"#fff\" stroke-width=\"1.7\" stroke-linecap=\"round\"/></g></svg>"], ["nba-hub", "NBA", "#ff5f45", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghnba\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#f26a3d\"/><stop offset=\".55\" stop-color=\"#f26a3d\"/><stop offset=\"1\" stop-color=\"#b83a1b\"/></radialGradient><clipPath id=\"chnba\"><circle r=\"20\"/></clipPath></defs><g transform=\"translate(20 20) scale(0.9250)\"><circle r=\"20\" fill=\"url(#ghnba)\"/><g clip-path=\"url(#chnba)\"><g transform=\"rotate(-22)\" fill=\"none\" stroke=\"#0b0f14\" stroke-width=\"2.3\"><path d=\"M0 -21V21M-21 0H21M-15.5 -15.5Q-3.5 0 -15.5 15.5M15.5 -15.5Q3.5 0 15.5 15.5\"/></g></g></g></svg>"], ["euroleague-hub", "EuroLeague", "#ff8a1f", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghel\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#ff8f2a\"/><stop offset=\".55\" stop-color=\"#ff8f2a\"/><stop offset=\"1\" stop-color=\"#d45f06\"/></radialGradient><clipPath id=\"chel\"><circle r=\"20\"/></clipPath></defs><g transform=\"translate(20 20) scale(0.9250)\"><circle r=\"20\" fill=\"url(#ghel)\"/><g clip-path=\"url(#chel)\"><g transform=\"rotate(38)\" fill=\"none\" stroke=\"#0b0f14\" stroke-width=\"2.3\"><path d=\"M0 -21V21M-21 0H21M-15.5 -15.5Q-3.5 0 -15.5 15.5M15.5 -15.5Q3.5 0 15.5 15.5\"/></g></g></g></svg>"], ["tennis-hub", "Tennis", "#cbe63a", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghtennis\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#c9e23f\"/><stop offset=\".55\" stop-color=\"#c9e23f\"/><stop offset=\"1\" stop-color=\"#8fb21f\"/></radialGradient><clipPath id=\"chtennis\"><circle r=\"20\"/></clipPath></defs><g transform=\"translate(20 20) scale(0.9250)\"><circle r=\"20\" fill=\"url(#ghtennis)\"/><g clip-path=\"url(#chtennis)\"><g transform=\"rotate(8)\" fill=\"#fdfff2\"><path d=\"M-20.5 -7C-9 -9.5 -1.8 -14 .2 -22L3.4 -22C2 -11.2 -7.5 -4.6 -20.5 -3.4Z\"/><path d=\"M-20.5 -7C-9 -9.5 -1.8 -14 .2 -22L3.4 -22C2 -11.2 -7.5 -4.6 -20.5 -3.4Z\" transform=\"rotate(180)\"/></g></g></g></svg>"]].map(([r, n, c, s]) => `<a href="../${r}/" style="--h:${c}"${n === cur ? ' class="on" aria-current="page"' : ''}><img src="data:image/svg+xml,${encodeURIComponent(s)}" alt="" width="17" height="17">${n}</a>`).join('')}</div></nav>`;


/* top menu of the NFL, NBA and EuroLeague hubs on a computer: the sections of #side in one line, the sub menu of the open one right under it */
document.addEventListener('DOMContentLoaded', () => {
  const side = document.getElementById('side'), lg = document.querySelector('.brand .logo'); if (!side || !lg) return;
  const hx = document.createElement('div'); hx.className = 'hx'; document.body.prepend(hx);
  const cur = lg.alt.replace(' Hub', ''); hx.insertAdjacentHTML('afterend', PK.hubs(cur)); hx.nextElementSibling.classList.add('low');
  const lift = () => { hx.style.transform = `translateY(-${Math.max(0, Math.min(scrollY, 34))}px)`; }; addEventListener('scroll', lift, { passive: true });
  let peek = null, src = []; const home = document.title;
  function draw() {
    const G = [...side.querySelectorAll('.sd-grp')]; if (!G.length) return; src = [];
    const ref = e => src.push(e) - 1, on = G.findIndex(g => g.classList.contains('on')), show = peek ?? on;
    const kids = i => i < 0 ? [] : [...G[i].querySelectorAll('.sd-game,.sd-sub')], k = kids(show);
    document.body.classList.toggle('hx2', kids(on).length > 0);
    const nm = cur, g = G[on], lab = g ? g.querySelector('.sd-main span').textContent : '', sb = g?.querySelector('.sd-sub.on')?.textContent, vs = [...(g?.querySelectorAll('.sd-game b') || [])].map(b => b.textContent).join(' vs ');
    document.title = on > 0 ? (vs ? `${vs} ${sb || 'Head to Head'}` : `${nm} ${/Lab/.test(lab) ? sb || 'Stats' : lab}`) + ` - ${nm} Hub` : home;
    hx.innerHTML = `${PK.hubs(cur)}<div class="hx-a"><div class="hx-in"><button class="hx-l" data-i="${ref(G[0].querySelector('.sd-main'))}"><img src="${lg.getAttribute('src')}" alt="${lg.alt}"></button><nav aria-label="Sections">${G.map((g, i) => `<button data-g="${i}" data-i="${ref(g.querySelector('.sd-main'))}" class="${i === on ? 'on' : ''}${i === show ? ' pk' : ''}">${g.querySelector('.sd-main span').textContent}</button>`).join('')}</nav></div></div>
      <div class="hx-b"${k.length ? '' : ' hidden'}><div class="hx-in">${k.map(e => e.classList.contains('sd-game') ? `<div class="hx-g" data-i="${ref(e)}">${e.innerHTML}</div>` : `<button data-i="${ref(e)}" class="${e.classList.contains('on') ? 'on' : ''}">${e.textContent}</button>`).join('')}</div></div>`;
  }
  hx.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const t = src[+b.dataset.i]; peek = null; t && t.click(); draw(); });
  hx.addEventListener('pointerover', e => { const b = e.target.closest('[data-g]'); if (b && e.pointerType === 'mouse' && peek !== +b.dataset.g) { peek = +b.dataset.g; draw(); } });
  hx.addEventListener('pointerleave', () => { if (peek !== null) { peek = null; draw(); } });
  new MutationObserver(draw).observe(side, { childList: true, subtree: true }); draw();
});

/* a list of advanced numbers in two columns: name, value, rank. defs = [name, format, better when high 1 / low -1 / neither 0], vals = [value, rank, out of] */
PK.num = (v, f) => v == null ? '–' : f === '%' ? v.toFixed(1) + '%' : (f[0] === '+' && v > 0 ? '+' : '') + v.toFixed(+f.replace('+', ''));
PK.adv = (defs, vals) => { const L = defs.map((d, i) => [d, vals[i]]).filter(x => x[1] && x[1][0] != null), h = Math.ceil(L.length / 2);
  const tb = l => `<table class="ld tm-st pk-adv"><thead><tr><th class="t"></th><th>Season</th><th>Rank</th></tr></thead><tbody>${l.map(([[n, f, hi], [v, r, of]]) => `<tr><td class="t">${n}</td><td class="v">${PK.num(v, f)}</td><td>${r ? (hi ? PK.rank(r, of) : `<span class="pk-rk">${PK.ord(r)}</span>`) : ''}</td></tr>`).join('')}</tbody></table>`;
  return L.length ? `<div class="tm-2 in">${tb(L.slice(0, h))}${tb(L.slice(h))}</div>` : '<p class="hint">No numbers yet.</p>'; };
