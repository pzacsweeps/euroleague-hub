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
        <div class="pk-ch-f">${dec ? `<b>${hits}/${dec}</b> hit in the last ${r.length}` : ''}<span>avg <b>${fmt(+avg.toFixed(1))}</b></span></div></div>`;
    },
    onN(fn) { subs.push(fn); },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('.pk-n button'); if (!b) return;
    N = +b.dataset.v; try { localStorage.setItem('pk.n', N); } catch (err) {}
    subs.forEach(f => { try { f(); } catch (err) { console.error(err); } });
  });
  window.PK = PK;
})();
