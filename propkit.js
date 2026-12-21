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
