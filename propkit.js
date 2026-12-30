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
window.PK.hubs = cur => `<nav class="hubs" aria-label="Hubs"><div class="hubs-in"><a class="hubs-home" href="https://pzacsweeps.github.io/" aria-label="All hubs" title="All hubs"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 3.5 21 11M5.5 9.5V20.5H18.5V9.5M10 20.5V14.5H14V20.5"/></svg></a>${[["nfl-hub", "NFL", "#ef4a56", "data:image/png;base64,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"], ["nba-hub", "NBA", "#ff5f45", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABoAAAA8CAMAAABPYVrXAAABIFBMVEX+/v4QN4PIEjAdQYrFBiUhRozhfIzDAB6AlL3v6O7Q2OeHmsFyibW5xds3V5esudTjh5ZadKl9kruVpsjyyM////8AAAD31Nn8+f3NKUTXV2xOa6PvusMBKnvROFHbZ3redobrqLP////EzeDnmabts71jfK7c4u39/Pz8/P0IMH9EYp7VS2HLIDvlkJ6qqqq/zODMmZnMzMzCzN/MzP/f39//2tr83uEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACUfGimAAAAYHRSTlP+/v///v///////v////////3///66AP4J//3//////v//yv////3/XW////3//wP/BQX/BQgH/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABq3wlBAAACV0lEQVR42m2ViZakIAxFg2JZILhr7fveVd2zz/z/n00Al2h3rHNKzzXweIQI8/rP4wijOD7+1nOo50eQRWRjKkGk+3SSllDNa/hZQcZcbBQmrL2Qh3yJDB6QvQUumDaDpdzzvHAJdzhKFvguAmnQxCCPzyqAqEEBm1oJW4dSvM3bLJZZtLAonODt1CIzVdyPR5FRaAU6QhDLosSIEO9jxJLWh8P7cEA7VBOzLZXhB4IauOQ9ahbUhjDy2yw59D3t0CYbbcmlR3qEZh53SMWDiT4oKgYSPAGiRREVkYZeac23aDDTlvODXZlFCVkvmsv3Vr1FuephiXu4xRnxz4knEnG3+Bpgxx16I7OViJZm0RbljJq7sGmlQ8Ml41D8DPD6wo1DuJ3ZV/ZmQJ+ikpfOlotVmBC0XpKH6WZFTTxTxBhNuwwRTTs3SxFNsZG0dOeUdnWoiPpdKWapcbmpXt2r51gavKve5ih0VrXOm6yA5WSjhyelH9JW6BDF7QZ8jFHAsq4MRwjZtRcyRH3e6xPq2P4zQrYyWs4hOZXMx4sZnUFiDenOVxwHeMXmhpn1TTqE+7U6ocEFk8Ke65IidVJSiUCK2KALRYXOTysRS5kxbGIpQTetc1mcVloq03T2BGmpzVzXJMGnGA490sUNs64y0rrALgL/mv3KEeVSql/ZrRAiYaaZLlzNR4yd8IgpkFrm6oZI4rE0rRIbLFPPLHoWRaxWz8g3benMTYM1bdm61PwCH8tkbdvytwqubBgSdi+o6sEnwEX+HWb2EzCvf9+r8Yejuv+o5/8BVoIm0m2mkZkAAAAASUVORK5CYII="], ["euroleague-hub", "EuroLeague", "#ff8a1f", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAMAAAANIilAAAABIFBMVEX6VQAAAAD9VQD/AAD/fwD6VQD5VAD6VQD5VAD6VAD5VAD/PgD3TAD/ZgD//wB/fwC/PwCqVQDaSADMMwDUVQD3TQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABS4hw3AAAAYHRSTlP9AAgBAq5Nzi+PcAQPBQECBAMHBQYkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADjar+7AAADIUlEQVR42pVXWXbcIBCkF3ZJjp3k/ldNA0IDDGCHD79nDQXVW3WjYFyI6Y8J2loly1odDNbv/VLD/0yyLWg1LB0E+sFbMMkW84a88U6OpTVYoG4BfeALsFyLvt1stffatl88dpe/wPLRdFBzFjrONwcYIHoH03Ct+itUZKWt7aGegEYwA/bW+kqQ8fzTctcHcA/+ALS9dwLHlx97ex50AdPnMXo5UHwFH7pfLd52q/tsP8bFN1Ehwj5mxPSAGdx7VPEiWBCvJ6vFxWlDbNMndD+ajM5guuwkoQycL3Qc0JiIqxLiaToa4OXdmbgqMVYLNPLKbicfVMJesCiHAPCrQbdVowWnZs5stiAQN0VnbHu1AnIsVodVHRpxVo0Zi4HBPleTAifpRrhGdyKQAlSrzAntoJww4yXzXMUPnLCUaQgiTIp0SQccy6pzXILzo5CVh8LsVAn5Rr7u2yFWPJdKV6aEhIpbd3CXWEduZag4yp+JVuKzgduQDY5YD1D3Xpt8ypTgzm8ENDguB6DETdmWloCTX3BzvbLe1Oah7GCVnJiDGazaHCAtyEmoela5K0G+HjrJnbpwllCUg5FOcTv+M4tucJYR/B+wLl0iO/1bs7V5c1jkfOkOaX0wx9F52x85bZOvjjVbAbqz5nhNEn0nCeySRBySgZiSjJ70DLnoBErrS31OLmyyuxSGgYtTZX0Zu81r7EeDXJJZoXuFmkCbiYZYmCfpTWJwppJcTxQB23GE4/W02CDqz1LLPxOxkgLojDFJt51NNGDlYtvKZxHAe9JK4NNdkpB+Ldz8CDddTcKK6ovoH+LmlXQGaHrlRPQhfgHbZbO6GixO2s20txdp6lr0rNEtwS127Cm6tliC036DlWbZh/JIQr0eK8IPx4oZb4uNvPNmoAHej1Lj6KAjUjPE8TFabQg3Q9zVjo/0Nj424HF8xH58nAyuodKmGI/94JrQv/14vnRSfhuZ8TVgqcawgZ27SZugvhvWc1321K2fPBM+af1A2bUIbdYPlHL5+mlkyqtr8yjL3X32KHN1EtqAoQiHeOk2V95H5TnI/Lb1H0LEFVYTPZB2AAAAAElFTkSuQmCC"], ["tennis-hub", "Tennis", "#cbe63a", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghtennis\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#c9e23f\"/><stop offset=\".55\" stop-color=\"#c9e23f\"/><stop offset=\"1\" stop-color=\"#8fb21f\"/></radialGradient><clipPath id=\"chtennis\"><circle r=\"20\"/></clipPath></defs><g transform=\"translate(20 20) scale(0.9250)\"><circle r=\"20\" fill=\"url(#ghtennis)\"/><g clip-path=\"url(#chtennis)\"><g transform=\"rotate(8)\" fill=\"#fdfff2\"><path d=\"M-20.5 -7C-9 -9.5 -1.8 -14 .2 -22L3.4 -22C2 -11.2 -7.5 -4.6 -20.5 -3.4Z\"/><path d=\"M-20.5 -7C-9 -9.5 -1.8 -14 .2 -22L3.4 -22C2 -11.2 -7.5 -4.6 -20.5 -3.4Z\" transform=\"rotate(180)\"/></g></g></g></svg>"], ["soccer-hub", "Soccer", "#2fd27a", "<svg aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 40 40\"><defs><radialGradient id=\"ghsoccer\" cx=\".36\" cy=\".3\" r=\".8\"><stop offset=\"0\" stop-color=\"#f7f9fb\"/><stop offset=\".55\" stop-color=\"#f7f9fb\"/><stop offset=\"1\" stop-color=\"#aab4c0\"/></radialGradient><clipPath id=\"chsoccer\"><circle r=\"20\"/></clipPath></defs><g transform=\"translate(20 20) scale(0.9250)\"><circle r=\"20\" fill=\"url(#ghsoccer)\"/><g clip-path=\"url(#chsoccer)\"><g transform=\"rotate(14)\"><path d=\"M0.0 -6.6L6.3 -2.0L3.9 5.3L-3.9 5.3L-6.3 -2.0ZM0.0 -15.2L6.6 -16.3L8.2 -22.6L-8.2 -22.6L-6.6 -16.3ZM14.5 -4.7L17.6 1.2L24.0 0.8L18.9 -14.8L13.5 -11.3ZM8.9 12.3L4.3 17.1L6.6 23.1L19.9 13.4L14.9 9.3ZM-8.9 12.3L-14.9 9.3L-19.9 13.4L-6.6 23.1L-4.3 17.1ZM-14.5 -4.7L-13.5 -11.3L-18.9 -14.8L-24.0 0.8L-17.6 1.2Z\" fill=\"#12181f\"/><path d=\"M0.0 -6.6L0.0 -15.2M6.6 -16.3L13.5 -11.3M6.3 -2.0L14.5 -4.7M17.6 1.2L14.9 9.3M3.9 5.3L8.9 12.3M4.3 17.1L-4.3 17.1M-3.9 5.3L-8.9 12.3M-14.9 9.3L-17.6 1.2M-6.3 -2.0L-14.5 -4.7M-13.5 -11.3L-6.6 -16.3\" fill=\"none\" stroke=\"#12181f\" stroke-width=\"1.7\"/></g></g></g></svg>"]].map(([r, n, c, s]) => `<a href="../${r}/" style="--h:${c}"${n === cur ? ' class="on" aria-current="page"' : ''}><img src="${s[0] === '<' ? 'data:image/svg+xml,' + encodeURIComponent(s) : s}" alt="">${n}</a>`).join('')}</div></nav>`;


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
  hx.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const t = b.matches('.hx-l') ? document.querySelector('.lgo a') : src[+b.dataset.i]; peek = null; t && t.click(); draw(); });
  hx.addEventListener('pointerover', e => { const b = e.target.closest('[data-g]'); if (b && e.pointerType === 'mouse' && peek !== +b.dataset.g) { peek = +b.dataset.g; draw(); } });
  hx.addEventListener('pointerleave', () => { if (peek !== null) { peek = null; draw(); } });
  new MutationObserver(draw).observe(side, { childList: true, subtree: true }); draw();
});

/* a list of advanced numbers in two columns: name, value, rank. defs = [name, format, better when high 1 / low -1 / neither 0], vals = [value, rank, out of] */
PK.num = (v, f) => v == null ? '–' : f === '%' ? v.toFixed(1) + '%' : (f[0] === '+' && v > 0 ? '+' : '') + v.toFixed(+f.replace('+', ''));
PK.adv = (defs, vals) => { const L = defs.map((d, i) => [d, vals[i]]).filter(x => x[1] && x[1][0] != null), h = Math.ceil(L.length / 2);
  const tb = l => `<table class="ld tm-st pk-adv"><thead><tr><th class="t"></th><th>Season</th><th>Rank</th></tr></thead><tbody>${l.map(([[n, f, hi], [v, r, of]]) => `<tr><td class="t">${n}</td><td class="v">${PK.num(v, f)}</td><td>${r ? (hi ? PK.rank(r, of) : `<span class="pk-rk">${PK.ord(r)}</span>`) : ''}</td></tr>`).join('')}</tbody></table>`;
  return L.length ? `<div class="tm-2 in">${tb(L.slice(0, h))}${tb(L.slice(h))}</div>` : '<p class="hint">No numbers yet.</p>'; };

/* ---------- Transfers: the moves of the last weeks, week by week. data/transfers.json comes from transfers.py.
   cfg = {url, id (for the memory), one row = "text" (NBA, NFL: day, team, kind, sentence, practice squad) or "move" (day, player, position, from, to, fee, league, from-key, to-key),
   teams: [[key, name]], crest(key), tlink(key, text), plink(name, key) -> html, leagues: [[key, name]]} */
PK.transfers = (() => {
  const E = PK.esc, DATA = {}, ST = {}, day = s => new Date(s + 'T12:00'), D2 = (d, o) => d.toLocaleDateString('en-GB', o), iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mon = s => { const d = day(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }, span = w => { const a = day(w), b = day(w); b.setDate(b.getDate() + 6); return `${D2(a, a.getMonth() === b.getMonth() ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${D2(b, { day: 'numeric', month: 'short' })}`; };
  const KN = { trade: 'Trade', in: 'Signed', out: 'Released' };
  // player names inside a sentence become links: longest run of capitalised words that is a known player
  const named = (t, link) => E(t).replace(/(?:[A-Z][\w.'’&#;À-ž-]*)(?: (?:[A-Z][\w.'’&#;À-ž-]*|de|van|von|St\.))+/g, run => { const w = run.split(' '); for (let n = w.length; n > 1; n--) for (let i = 0; i + n <= w.length; i++) { const x = w.slice(i, i + n).join(' '), h = link(x.replace(/&#39;/g, "'").replace(/[.,]$/, '')) || link(x.replace(/&#39;/g, "'")); if (h) return [w.slice(0, i).join(' '), h, w.slice(i + n).join(' ')].filter(Boolean).join(' '); } return run; });
  function draw(el, c) {
    const J = DATA[c.url], s = ST[c.id] ||= { k: '', t: '', l: '', ps: 0 }, txt = c.row === 'text', all = J.m.filter(r => !txt || s.ps || !r[4]), wk = [...new Set(J.m.map(r => mon(r[0])))].sort().reverse(); if (!wk.includes(s.w)) s.w = wk[0];
    const i = wk.indexOf(s.w), side = r => !r[4] ? 'out' : !r[3] ? 'in' : 'move', L = all.filter(r => mon(r[0]) === s.w && (txt ? (!s.k || r[2] === s.k) && (!s.t || r[1] === s.t) : (!s.l || r[6] === s.l) && (!s.t || r[7] === s.t || r[8] === s.t) && (!s.k || (s.t ? (s.k === 'in' ? r[8] === s.t : r[7] === s.t) : s.k === 'in' ? r[8] : r[7])))), days = [...new Set(L.map(r => r[0]))];
    const seg = (n, items, on) => `<div class="tf-seg" data-tf="${n}">${items.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`, club = (k, n) => k ? c.tlink(k, `${c.crest(k)}<span>${E(c.name(k))}</span>`) : `<span class="tf-x">${E(n || '')}</span>`;
    const row = r => txt ? `<li><span class="tf-t">${c.tlink(r[1], `${c.crest(r[1])}<span>${E(c.name(r[1]))}</span>`)}</span><b class="tf-k ${r[2]}">${KN[r[2]]}</b><p>${named(r[3], c.plink)}</p></li>`
      : `<li class="mv"><span class="tf-p">${c.plink(r[1], r[8] || r[7]) || E(r[1])}<small>${E(r[2])}</small></span><span class="tf-f">${club(r[7], r[3])}</span><i aria-label="to">→</i><span class="tf-f">${r[4] || r[8] ? club(r[8], r[4]) : '<span class="tf-x">Left the club</span>'}</span><span class="tf-e">${E(r[5])}</span></li>`;
    el.innerHTML = `<div class="tf-h"><h2 class="h2">Transfers</h2><span>Updated ${D2(day(J.upd), { day: 'numeric', month: 'long' })}</span></div>
      <div class="tf-c"><div class="tf-w"><button type="button" data-w="1" ${i < wk.length - 1 ? '' : 'disabled'} aria-label="Week before">‹</button><b>${s.w ? span(s.w) : '–'}</b><button type="button" data-w="-1" ${i > 0 ? '' : 'disabled'} aria-label="Week after">›</button></div>
      ${seg('k', txt ? [['', 'All'], ['trade', 'Trades'], ['in', 'Signed'], ['out', 'Released']] : [['', 'All'], ['in', 'In'], ['out', 'Out']], s.k)}
      ${c.leagues ? `<select data-tfs="l" aria-label="League"><option value="">All leagues</option>${c.leagues.map(([v, l]) => `<option value="${v}"${v === s.l ? ' selected' : ''}>${E(l)}</option>`).join('')}</select>` : ''}
      <select data-tfs="t" aria-label="Team"><option value="">All teams</option>${c.teams().filter(t => !s.l || t[2] === s.l).map(([v, l]) => `<option value="${E(v)}"${v === s.t ? ' selected' : ''}>${E(l)}</option>`).join('')}</select>
      ${c.ps ? `<label><input type="checkbox" data-tfc ${s.ps ? 'checked' : ''}> Practice squad</label>` : ''}</div>
      ${days.map(d => `<section class="tf-d"><h3>${D2(day(d), { weekday: 'long', day: 'numeric', month: 'long' })}</h3><ul>${L.filter(r => r[0] === d).map(row).join('')}</ul></section>`).join('') || '<p class="tf-n">No moves.</p>'}`;
    const re = () => { const y = scrollY; draw(el, c); scrollTo(0, y); };
    el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { s.w = wk[i + +b.dataset.w]; draw(el, c); }); el.querySelectorAll('.tf-seg button').forEach(b => b.onclick = () => { s.k = b.dataset.v; re(); });
    el.querySelectorAll('[data-tfs]').forEach(x => x.onchange = () => { s[x.dataset.tfs] = x.value; if (x.dataset.tfs === 'l') s.t = ''; re(); }); const ck = el.querySelector('[data-tfc]'); if (ck) ck.onchange = () => { s.ps = ck.checked ? 1 : 0; re(); };
  }
  return (el, c) => (DATA[c.url] ? Promise.resolve() : fetch(c.url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(j => { DATA[c.url] = j; })).then(() => draw(el, c)).catch(e => { console.error(e); el.innerHTML = '<div class="empty">Could not load the transfers.</div>'; });
})();
// team games a player missed, for his game log. rs = his games, oldest first [{team, utc}]; p = {team, from: club before, left, since}; games(team) = its played games with utc
PK.missed = (p, rs, games, id) => { const st = [], have = new Set(rs.map(id)); rs.forEach(r => { const l = st[st.length - 1]; if (!l || l.t !== r.team) st.push({ t: r.team, b: r.utc }); else l.b = r.utc; }); if (!st.length) return [];
  const out = [], n = st.length - 1; st.forEach((s, i) => { const lo = i ? st[i - 1].b : n || p.from || p.left ? '' : p.since || '', hi = i < n ? s.b : p.left ? (p.leftOn > s.b ? p.leftOn : s.b) : p.from ? (p.since > s.b ? p.since : s.b) : '9999'; games(s.t).forEach(g => { if (g.utc > lo && g.utc <= hi && !have.has(id(g))) out.push({ t: s.t, g }); }); });
  if (p.from) games(p.team).forEach(g => { if (g.utc > (p.since > st[n].b ? p.since : st[n].b) && !have.has(id(g))) out.push({ t: p.team, g }); });
  const S = new Set(); return out.filter(x => !S.has(id(x.g)) && S.add(id(x.g))); };
