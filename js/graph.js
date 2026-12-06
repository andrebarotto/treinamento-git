/* Desenho animado do grafo de commits (SVG + linhas em HTML). */
(function () {
  'use strict';
  const ROW = 34, COL = 20, PAD = 16, R = 6;
  // cores vêm do tema ativo (css/themes.css: --b0..--b7, --b-main...)
  const PALETTE = ['var(--b0)', 'var(--b1)', 'var(--b2)', 'var(--b3)', 'var(--b4)', 'var(--b5)', 'var(--b6)', 'var(--b7)'];
  const SVGNS = 'http://www.w3.org/2000/svg';

  function colorFor(name) {
    if (!name) return 'var(--b-none)';
    name = name.replace(/^(origin|upstream)\//, '');
    if (name === 'main' || name === 'master') return 'var(--b-main)';
    let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function GraphView(el, opts) {
    this.el = el; this.opts = opts || {};
    el.classList.add('graph');
    el.innerHTML = '<div class="gcanvas"><svg class="gsvg"><g class="edges"></g><g class="dots"></g></svg><div class="grows"></div></div><div class="gempty"></div>';
    this.canvas = el.querySelector('.gcanvas'); this.svg = el.querySelector('svg');
    this.edgesG = el.querySelector('.edges'); this.dotsG = el.querySelector('.dots');
    this.rowsEl = el.querySelector('.grows'); this.emptyEl = el.querySelector('.gempty');
    this.dots = {}; this.rows = {}; this.first = true;
  }

  /* model: {commits: map id->commit, tips:[{name,id}], refs:{id:[{label,kind}]}, headId, empty} */
  GraphView.prototype.update = function (m) {
    const commits = m.commits;
    // conjunto alcançável
    const set = new Set(); const st = m.tips.map(t => t.id).filter(Boolean);
    while (st.length) { const c = st.pop(); if (set.has(c) || !commits[c]) continue; set.add(c); commits[c].parents.forEach(p => st.push(p)); }
    const live = new Set(); const st2 = m.tips.filter(t => !t.ghost).map(t => t.id).filter(Boolean);
    while (st2.length) { const c = st2.pop(); if (live.has(c) || !commits[c]) continue; live.add(c); commits[c].parents.forEach(p => st2.push(p)); }
    const flash = m.flash || new Set();
    const list = [...set].map(id => commits[id]).sort((a, b) => b.seq - a.seq);
    const rowOf = {}; list.forEach((c, i) => { rowOf[c.id] = i; });

    // cadeias (primeiro pai) por ref
    const chainOf = {}; const chains = [];
    const claim = (id, name) => {
      let c = id, members = [];
      while (c && set.has(c) && chainOf[c] === undefined) { chainOf[c] = chains.length; members.push(c); c = commits[c].parents[0]; }
      if (members.length) chains.push({ name, members, forkParent: c && set.has(c) ? c : null });
    };
    m.tips.forEach(t => claim(t.id, t.name));
    list.forEach(c => { if (chainOf[c.id] === undefined) claim(c.id, ''); });

    // colunas: reaproveita colunas quando as faixas não se sobrepõem
    const colUse = []; // col -> [[a,b]]
    chains.forEach((ch, i) => {
      const rows = ch.members.map(x => rowOf[x]);
      let top = Math.min(...rows) - (i === 0 ? 0 : 1);
      // se algum commit tem esta cadeia como 2º pai, a curva entra na coluna logo abaixo dele
      const bottom = ch.forkParent ? rowOf[ch.forkParent] : Math.max(...rows);
      top = Math.max(0, top);
      let col = 0;
      for (; ; col++) {
        const u = colUse[col] || [];
        if (!u.some(([a, b]) => !(bottom < a || top > b))) break;
      }
      (colUse[col] = colUse[col] || []).push([top, bottom]); ch.col = col;
    });
    const ncols = Math.max(1, colUse.length);
    const xOf = (id) => PAD + chains[chainOf[id]].col * COL;
    const yOf = (id) => ROW / 2 + rowOf[id] * ROW;
    const colorOf = (id) => colorFor(chains[chainOf[id]].name);

    const W = PAD + ncols * COL;
    this.canvas.style.height = Math.max(list.length * ROW, 10) + 'px';
    this.svg.setAttribute('width', W); this.svg.setAttribute('height', Math.max(list.length * ROW, 10));
    this.rowsEl.style.left = (W + 4) + 'px';
    this.emptyEl.style.display = list.length ? 'none' : 'flex';
    this.emptyEl.innerHTML = m.empty || '';

    // arestas
    let paths = '';
    list.forEach(c => {
      c.parents.forEach((p, k) => {
        if (!set.has(p)) return;
        const x1 = xOf(c.id), y1 = yOf(c.id), x2 = xOf(p), y2 = yOf(p);
        let d;
        if (x1 === x2) d = `M${x1},${y1} L${x2},${y2}`;
        else if (k === 0 && x1 > x2) { // branch saindo do pai
          const yb = y2 - ROW; d = `M${x1},${y1} L${x1},${yb} C${x1},${y2 - ROW / 3} ${x2},${y2 - ROW / 2} ${x2},${y2}`;
        } else { // merge (2º pai) ou cadeia à esquerda
          const ya = y1 + ROW; d = `M${x1},${y1} C${x1},${y1 + ROW / 2} ${x2},${y1 + ROW / 3} ${x2},${ya} L${x2},${y2}`;
        }
        const col = k === 0 && x1 > x2 ? colorOf(c.id) : colorOf(p);
        paths += `<path d="${d}" style="stroke:${col}" class="edge${k > 0 ? ' merge' : ''}${live.has(c.id) ? '' : ' ghost'}"/>`;
      });
    });
    this.edgesG.innerHTML = paths;
    this.edgesG.classList.remove('fadein'); void this.edgesG.getBoundingClientRect(); this.edgesG.classList.add('fadein');

    // pontos e linhas (com chave, para animar)
    const alive = new Set(); let firstFlash = null;
    list.forEach(c => {
      alive.add(c.id);
      let dot = this.dots[c.id];
      const isNew = !dot;
      if (isNew) {
        dot = document.createElementNS(SVGNS, 'g'); dot.innerHTML = '<circle class="ring" r="10"></circle><circle class="dot" r="' + R + '"></circle>';
        this.dotsG.appendChild(dot); this.dots[c.id] = dot;
        if (!this.first) dot.classList.add('enter');
      }
      dot.style.transform = `translate(${xOf(c.id)}px, ${yOf(c.id)}px)`;
      dot.querySelector('.dot').style.fill = c.parents.length > 1 ? 'var(--node-hole)' : colorOf(c.id);
      dot.querySelector('.dot').style.stroke = colorOf(c.id);
      dot.classList.toggle('merge', c.parents.length > 1);
      dot.classList.toggle('head', c.id === m.headId);
      dot.classList.toggle('ghost', !live.has(c.id));

      let row = this.rows[c.id];
      if (!row) { row = document.createElement('div'); row.className = 'grow' + (this.first ? '' : ' enter'); this.rowsEl.appendChild(row); this.rows[c.id] = row; }
      row.style.transform = `translateY(${rowOf[c.id] * ROW}px)`;
      const refs = (m.refs[c.id] || []).map(r => {
        const col = r.kind === 'tag' ? 'var(--b-tag)' : colorFor(r.label.replace(/^HEAD -> /, ''));
        return `<span class="pill ${r.kind}" style="--c:${r.kind === 'ghost' ? 'var(--b-none)' : col}">${r.kind === 'tag' ? '🏷 ' : r.kind === 'remote' ? '☁ ' : r.kind === 'ghost' ? '👻 ' : ''}${esc(r.label)}</span>`;
      }).join('');
      const html = `<span class="sha">${c.id}</span>${refs}<span class="msg">${esc(c.msg.split('\n')[0])}</span>`;
      if (row._html !== html) { row.innerHTML = html; row._html = html; }
      row.title = c.msg + '\n— ' + c.author + ' · ' + c.id + (c.parents.length > 1 ? '\n(commit de merge: 2 pais)' : '');
      row.classList.toggle('is-head', c.id === m.headId);
      row.classList.toggle('ghost', !live.has(c.id));
      if (!live.has(c.id)) row.title += '\n(órfão: nenhum branch aponta para ele — só o reflog lembra)';
      if (flash.has(c.id)) {
        [row, dot].forEach(el => { el.classList.remove('flash'); void el.getBoundingClientRect(); el.classList.add('flash'); });
        if (firstFlash === null || rowOf[c.id] < firstFlash) firstFlash = rowOf[c.id];
      }
    });
    const host = this.el.closest('.graph-host');
    if (host && firstFlash !== null) {
      const y = firstFlash * ROW;
      if (y < host.scrollTop || y + ROW > host.scrollTop + host.clientHeight) host.scrollTo({ top: Math.max(0, y - ROW), behavior: 'smooth' });
    }
    Object.keys(this.dots).forEach(id => { if (!alive.has(id)) { this.dots[id].remove(); delete this.dots[id]; this.rows[id].remove(); delete this.rows[id]; } });
    this.first = false;
  };

  GraphView.colorFor = colorFor;
  window.GraphView = GraphView;
})();
