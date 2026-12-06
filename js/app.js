/* Cola tudo: lições, terminal, grafos, nuvem, exercícios e progresso. */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'gitcurso.v1';

  const git = new Git();
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  const ui = { module: saved.module || LESSONS[0].id, done: saved.done || {}, provider: saved.provider || 'github', ghosts: !!saved.ghosts, theme: saved.theme || 'violeta' };
  if (saved.lab) git.load(saved.lab);
  git.S.provider = ui.provider;
  const undoStack = [];
  const history = saved.history || []; let hIdx = history.length;

  const gLocal = new GraphView($('#graphLocal'));
  const gRemote = new GraphView($('#graphRemote'));

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ module: ui.module, done: ui.done, provider: ui.provider, ghosts: ui.ghosts, theme: ui.theme, lab: git.S, history: history.slice(-100) })); } catch (e) { /* cheio ou bloqueado */ }
  }

  /* ---------------- toasts ---------------- */
  let toastT;
  function toast(html, kind) {
    const t = $('#toast'); t.className = 'toast show ' + (kind || ''); t.innerHTML = html;
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 3200);
  }

  /* ---------------- copiar ---------------- */
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext !== false) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* nada */ } ta.remove();
  }

  /* ---------------- barra lateral e lição ---------------- */
  const allEx = () => LESSONS.flatMap(m => m.exercises.map(e => e.id));
  function renderSidebar() {
    $('#sidebar').innerHTML = LESSONS.map((m, i) => {
      const n = m.exercises.length, d = m.exercises.filter(e => ui.done[e.id]).length;
      return `<button class="nav-item ${m.id === ui.module ? 'active' : ''} ${d === n ? 'complete' : ''}" data-mod="${m.id}">
        <span class="nav-num">${d === n ? '✓' : i + 1}</span>
        <span class="nav-txt"><b>${m.icon} ${m.title}</b><small>${m.subtitle}</small></span>
        <span class="nav-count">${d}/${n}</span></button>`;
    }).join('') + `<div class="side-foot">Tudo roda no seu navegador.<br>Nada é enviado para a internet.<br><a href="#" id="cheatLink">📄 Colinha de comandos</a></div>`;
    const total = allEx().length, done = allEx().filter(id => ui.done[id]).length;
    $('#progressBar').style.width = (100 * done / total) + '%';
    $('#progressText').textContent = done + '/' + total;
  }

  function renderLesson() {
    const m = LESSONS.find(x => x.id === ui.module) || LESSONS[0];
    const idx = LESSONS.indexOf(m);
    const pv = ui.provider;
    $('#lesson').innerHTML = `
      <div class="lesson-head"><span class="kicker">Módulo ${idx + 1} de ${LESSONS.length}</span><h1>${m.icon} ${m.title}</h1><p>${m.subtitle}</p></div>
      <article class="content">${m.html}</article>
      <section class="tips">
        <div class="tips-tabs">
          <button class="tab ${pv === 'github' ? 'on' : ''}" data-provider="github"><span class="dot gh"></span>Dicas GitHub</button>
          <button class="tab ${pv === 'gitlab' ? 'on' : ''}" data-provider="gitlab"><span class="dot gl"></span>Dicas GitLab</button>
        </div>
        <div class="tips-body ${pv}">${m.tips[pv]}</div>
      </section>
      <section class="exercises">
        <h2>🎯 Exercícios <small>verificados automaticamente pelo laboratório</small></h2>
        ${m.scenarios ? '<p class="dim">Atalhos: ' + m.scenarios.map((s, i) => `<button class="tbtn small scen" data-scen="${i}" title="${esc(s.desc)}">${s.label}</button>`).join(' ') + '</p>' : ''}
        <ul>${m.exercises.map(e => `<li class="ex ${e.manual ? 'manual' : ''} ${ui.done[e.id] ? 'done' : ''}" data-ex="${e.id}" ${e.manual ? 'role="checkbox" tabindex="0" aria-checked="' + !!ui.done[e.id] + '" title="Clique para marcar/desmarcar"' : ''}><span class="check">${ui.done[e.id] ? '✓' : ''}</span><span>${e.text}</span></li>`).join('')}</ul>
      </section>
      <div class="lesson-nav">
        ${idx > 0 ? `<button class="tbtn" data-mod="${LESSONS[idx - 1].id}">← ${LESSONS[idx - 1].title}</button>` : '<span></span>'}
        ${idx < LESSONS.length - 1 ? `<button class="tbtn primary" data-mod="${LESSONS[idx + 1].id}">${LESSONS[idx + 1].title} →</button>` : '<span class="dim">🎉 Fim do piloto!</span>'}
      </div>`;
    $('#scenarios').innerHTML = (m.scenarios || []).map((s, i) => `<button class="tbtn small scen" data-scen="${i}" title="${esc(s.desc)}">${s.label}</button>`).join('');
  }

  function cheatSheet() {
    const cmds = [];
    document.querySelectorAll('.cmd').forEach(c => cmds.push(c.dataset.cmd));
    const m = LESSONS.find(x => x.id === ui.module);
    copy(cmds.join('\n')).then(() => toast('📋 ' + cmds.length + ' comandos do módulo "' + m.title + '" copiados!', 'ok'));
  }

  /* ---------------- áreas (trabalho / stage / repositório) ---------------- */
  function renderAreas() {
    const S = git.S, H = git.headTree();
    const files = [...new Set([...Object.keys(S.work), ...Object.keys(S.index), ...Object.keys(H)])].sort();
    const chip = (f, st) => `<span class="fchip ${st}" title="${esc(f)}">${esc(f)}</span>`;
    const conflict = S.merge ? S.merge.unresolved : [];
    const wd = [], st = [], rp = [];
    files.forEach(f => {
      const inW = f in S.work, inI = f in S.index, inH = f in H;
      if (conflict.includes(f)) wd.push(chip(f, 'conflict'));
      else if (inW && !inI) wd.push(chip(f, 'untracked'));
      else if (inI && S.work[f] !== S.index[f]) wd.push(chip(f + (inW ? '' : ' ✕'), 'modified'));
      else if (inW) wd.push(chip(f, 'clean'));
      if (S.index[f] !== H[f]) st.push(chip(f + (inI ? '' : ' ✕'), inH ? 'staged' : 'new'));
      if (inH) rp.push(chip(f, 'committed'));
    });
    const empty = '<span class="dim">—</span>';
    $('#areas').innerHTML = `
      <div class="area"><h4>📁 Trabalho</h4><div>${wd.join('') || empty}</div></div>
      <div class="area-arrow">add →</div>
      <div class="area"><h4>📋 Stage</h4><div>${st.join('') || empty}</div></div>
      <div class="area-arrow">commit →</div>
      <div class="area"><h4>🗃️ Último commit</h4><div>${rp.join('') || empty}</div></div>
      <div class="area stash ${S.stash.length ? 'has' : ''}" title="git stash: gaveta temporária (só existe na sua máquina)"><h4>🗄️ Stash <span class="count">${S.stash.length}</span></h4><div>${S.stash.length ? S.stash.slice(0, 3).map((s, i) => `<span class="fchip stashed" title="${esc('stash@{' + i + '}: ' + s.desc + '\n' + [...Object.keys(s.files), ...Object.keys(s.untracked)].join(', '))}">{${i}} ${esc([...Object.keys(s.files), ...Object.keys(s.untracked)].join(', '))}</span>`).join('') + (S.stash.length > 3 ? `<span class="dim">+${S.stash.length - 3}</span>` : '') : '<span class="dim">vazia</span>'}</div></div>`;
  }

  /* ---------------- grafos ---------------- */
  function renderGraphs(flash) {
    const S = git.S; const rn = git.remoteName();
    // local
    const tips = []; const refs = {};
    const addRef = (id, label, kind) => { if (!id) return; (refs[id] = refs[id] || []).push({ label, kind }); };
    const bnames = Object.keys(S.branches).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : S.commits[S.branches[a]].seq - S.commits[S.branches[b]].seq));
    bnames.forEach(b => { tips.push({ name: b, id: S.branches[b] }); addRef(S.branches[b], S.head.branch === b ? 'HEAD → ' + b : b, S.head.branch === b ? 'branch head' : 'branch'); });
    if (S.head.detached) { tips.push({ name: 'HEAD', id: S.head.detached }); addRef(S.head.detached, 'HEAD (destacado)', 'head'); }
    Object.keys(S.tracking).sort().forEach(b => { tips.push({ name: rn + '/' + b, id: S.tracking[b] }); addRef(S.tracking[b], rn + '/' + b, 'remote'); });
    Object.keys(S.tags).sort().forEach(t => { tips.push({ name: 'tag', id: S.tags[t] }); addRef(S.tags[t], t, 'tag'); });
    // commits órfãos (só alcançáveis pelo reflog)
    const reach = new Set(); tips.forEach(t => git.ancestors(t.id).forEach(x => reach.add(x)));
    let orphans = 0;
    (S.reflog || []).forEach((r, i) => {
      if (reach.has(r.id) || !S.commits[r.id]) return;
      if (refs[r.id] && refs[r.id].some(x => x.kind === 'ghost')) return;
      orphans++;
      if (ui.ghosts) { tips.push({ name: '', id: r.id, ghost: true }); addRef(r.id, 'HEAD@{' + i + '}', 'ghost'); }
    });
    const gb = $('#btnGhosts'); gb.classList.toggle('on', !!ui.ghosts); gb.querySelector('.n').textContent = orphans;
    gb.classList.toggle('has', orphans > 0);
    gLocal.update({
      commits: S.commits, tips, refs, headId: git.headId(), flash,
      empty: !S.initialized ? '<div>Nenhum repositório aqui.<br>Comece com <code>git init</code> ou <code>git clone &lt;url&gt;</code></div>' : `<div>Repositório criado — branch <b>${esc(S.head.branch || '')}</b> ainda sem commits.<br>Crie um arquivo, <code>git add</code> e <code>git commit</code>.</div>`
    });
    $('#localDir').textContent = S.initialized ? '~/' + S.dir + (S.head.branch ? ' · ' + S.head.branch : '') : '';

    // remoto
    const cp = $('#cloudPanel');
    cp.classList.toggle('off', !S.remote);
    const rtips = [], rrefs = {};
    if (S.remote) {
      const rb = Object.keys(S.remote.branches).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : a.localeCompare(b)));
      rb.forEach(b => { rtips.push({ name: b, id: S.remote.branches[b] }); (rrefs[S.remote.branches[b]] = rrefs[S.remote.branches[b]] || []).push({ label: b, kind: 'branch' }); });
      Object.keys(S.remote.tags).sort().forEach(t => { rtips.push({ name: 'tag', id: S.remote.tags[t] }); (rrefs[S.remote.tags[t]] = rrefs[S.remote.tags[t]] || []).push({ label: t, kind: 'tag' }); });
    }
    gRemote.update({
      commits: S.commits, tips: rtips, refs: rrefs, headId: null,
      empty: S.remote ? '<div>A nuvem está vazia.<br>Envie com <code>git push -u ' + esc(rn) + ' main</code></div>' : '<div>Sem remoto conectado.<br><code>git remote add origin https://github.com/voce/projeto.git</code><br>ou <code>git clone &lt;url&gt;</code></div>'
    });
    $('#remoteUrl').textContent = S.remote ? S.remote.url.replace(/^https?:\/\//, '') : '';
    renderPRs();
  }

  /* ---------------- PR / MR ---------------- */
  function renderPRs() {
    const S = git.S; const el = $('#prs');
    if (!S.remote) { el.innerHTML = ''; return; }
    const gl = ui.provider === 'gitlab'; const word = gl ? 'Merge Request' : 'Pull Request', short = gl ? 'MR' : 'PR', sym = gl ? '!' : '#';
    const open = S.prs.filter(p => p.status === 'open');
    const candidates = Object.keys(S.remote.branches).filter(b => b !== 'main' && S.remote.branches.main && !open.some(p => p.from === b) && git.prInfo({ from: b, to: 'main' }).commits > 0);
    let html = '';
    candidates.forEach(b => { html += `<div class="pr-suggest"><span>🌿 <b>${esc(b)}</b> teve push recente</span><button class="tbtn small primary" data-openpr="${esc(b)}">Abrir ${short}</button></div>`; });
    S.prs.slice().reverse().slice(0, 4).forEach(p => {
      const info = p.status === 'open' ? git.prInfo(p) : null;
      const ci = p.status === 'open' ? (p.ciDone ? '<span class="ci ok">✓ CI passou</span>' : '<span class="ci run">● CI rodando…</span>') : '';
      const conflict = info && info.conflicts.length ? `<div class="pr-warn">⚠ Conflito em ${esc(info.conflicts.join(', '))} — resolva localmente</div>` : '';
      const badge = p.status === 'open' ? '<span class="badge open">Aberto</span>' : p.status === 'merged' ? `<span class="badge merged">${gl ? 'Merged' : 'Merged'}</span>` : '<span class="badge closed">Fechado</span>';
      html += `<div class="pr-card ${p.status} ${p.kind}">
        <div class="pr-top">${badge}<span class="pr-title">${esc(p.title)}</span><span class="pr-num">${p.kind === 'gitlab' ? '!' : '#'}${p.id}</span></div>
        <div class="pr-meta"><code>${esc(p.from)}</code> → <code>${esc(p.to)}</code>${info ? ' · ' + info.commits + ' commit(s)' : ''} ${ci}</div>
        ${conflict}
        ${p.status === 'open' ? `<div class="pr-actions"><label><input type="checkbox" class="pr-del" checked> apagar branch após merge</label>
          <button class="tbtn small primary" data-mergepr="${p.id}" ${!p.ciDone || (info && info.conflicts.length) ? 'disabled' : ''}>Merge</button>
          <button class="tbtn small" data-closepr="${p.id}">Fechar</button></div>` : ''}
      </div>`;
    });
    el.innerHTML = html;
    el.title = word;
    void sym;
  }

  /* ---------------- terminal ---------------- */
  const out = $('#termOut');
  function promptText() {
    const S = git.S; let br = '';
    if (S.initialized) br = S.head.branch ? ' (' + S.head.branch + (S.merge ? '|MERGING' : '') + ')' : ' (' + S.head.detached + ')';
    return `<span class="pu">você@curso</span>:<span class="pp">~/${esc(S.dir)}</span><span class="pb">${esc(br)}</span>$`;
  }
  function print(lines) {
    const frag = document.createDocumentFragment();
    lines.forEach(([c, t]) => String(t).split('\n').forEach(l => { const d = document.createElement('div'); d.className = 'tl ' + c; d.textContent = l || ' '; frag.appendChild(d); }));
    out.appendChild(frag); out.scrollTop = out.scrollHeight;
  }
  function echoCmd(cmd) { const d = document.createElement('div'); d.className = 'tl cmdline'; d.innerHTML = promptText() + ' ' + esc(cmd); out.appendChild(d); }

  function exec(line, opts) {
    opts = opts || {};
    const parts = line.split('&&').map(s => s.trim()).filter(Boolean);
    if (!parts.length) { echoCmd(''); return; }
    if (!opts.silent) undoStack.push(git.snapshot()); if (undoStack.length > 60) undoStack.shift();
    const story = [], flash = new Set();
    for (const p of parts) {
      if (!opts.silent) echoCmd(p);
      if (p === 'clear') { out.innerHTML = ''; continue; }
      if (p === 'help') { help(); continue; }
      const before = git.snapshot();
      const r = git.run(p);
      if (!opts.silent) print(r.lines);
      const n = narrate(before, git.S, p, r.ok);
      story.push({ cmd: p, items: n.items }); n.flash.forEach(x => flash.add(x));
      if (!r.ok) break;
    }
    if (!opts.silent) { history.push(line); hIdx = history.length; }
    if (story.length) showNarration(story);
    afterChange(flash);
  }

  // executa uma ação da interface (nuvem, PR) com narração
  function withNarration(label, fn) {
    const before = git.snapshot();
    const res = fn();
    const n = narrate(before, git.S, label, true);
    showNarration([{ cmd: label, items: n.items, ui: true }]);
    afterChange(n.flash);
    return res;
  }

  /* ---------------- narrador ---------------- */
  function narrate(B, A, line, ok) {
    const items = [], flash = new Set();
    const C = A.commits;
    const sh = (id) => `<code class="sha-n">${id}</code>`;
    const msgOf = (id) => C[id] ? '“' + esc(C[id].msg.split('\n')[0]) + '”' : '';
    const anc = (id) => { const s = new Set(); const st = id ? [id] : []; while (st.length) { const c = st.pop(); if (s.has(c) || !C[c]) continue; s.add(c); C[c].parents.forEach(p => st.push(p)); } return s; };
    const isAnc = (a, b) => !!a && !!b && anc(b).has(a);
    const headOf = (S) => S.head.branch ? (S.branches[S.head.branch] || null) : S.head.detached;
    const localReach = (S) => { const s = new Set(); [headOf(S), ...Object.values(S.branches), ...Object.values(S.tags), ...Object.values(S.tracking)].filter(Boolean).forEach(x => anc(x).forEach(y => s.add(y))); return s; };
    const toks = (Git.tokenize(line).tokens || []);
    const isGit = toks[0] === 'git'; const sub = isGit ? toks[1] : toks[0];
    const say = (icon, html) => items.push({ icon, html });

    if (!ok) { say('❌', 'O comando falhou, então <b>nada foi alterado</b>. Leia a mensagem em vermelho no terminal — ela costuma dizer o que fazer.'); return { items, flash }; }

    const cloned = isGit && sub === 'clone';
    if (cloned) say('📥', `Clonou o repositório: baixou <b>todo o histórico</b>, criou o branch <b>main</b> e o remoto <b>origin</b> apontando para a nuvem.`);
    else if (!B.initialized && A.initialized) say('📁', 'Criou o repositório: agora existe uma pasta oculta <code>.git</code> que vai guardar todo o histórico. Ainda não há commits.');

    // commits novos
    const newC = Object.keys(C).filter(id => !B.commits[id]).map(id => C[id]).sort((a, b) => a.seq - b.seq);
    const localNew = newC.filter(c => !cloned);
    if (sub === 'rebase' && localNew.length) {
      say('🧬', `Reaplicou ${localNew.length} commit(s) em cima de <b>${esc(toks[2] || '')}</b>. Cada um ganhou um <b>ID novo</b> (${localNew.map(c => sh(c.id)).join(', ')}); os originais viraram órfãos.`);
      localNew.forEach(c => flash.add(c.id));
    } else if (!cloned) {
      localNew.forEach(c => {
        flash.add(c.id);
        const p = c.parents;
        const onlyRemote = A.remote && Object.values(A.remote.branches).some(t => anc(t).has(c.id)) && !Object.values(A.branches).some(t => anc(t).has(c.id));
        if (onlyRemote) say('☁️', p.length > 1 ? `<b>Na nuvem</b>, criou o commit de merge ${sh(c.id)} ${msgOf(c.id)} com dois pais (${sh(p[0])} e ${sh(p[1])}). Seu computador ainda não tem esse commit — use <code>git pull</code>.` : `Um commit novo ${sh(c.id)} ${msgOf(c.id)} foi criado <b>na nuvem</b>. Seu computador ainda não sabe dele.`);
        else if (p.length > 1) say('🔀', `Criou o <b>commit de merge</b> ${sh(c.id)} com <b>dois pais</b> (${sh(p[0])} e ${sh(p[1])}): ele junta as duas linhas de trabalho.`);
        else if (sub === 'commit' && toks.includes('--amend')) { const old = headOf(B); say('✏️', `Criou ${sh(c.id)} para <b>substituir</b> ${sh(old)} (mesmo pai, ID novo). O antigo não foi apagado: só ficou sem branch apontando para ele.`); }
        else if (/^Revert "/.test(c.msg)) say('↩️', `Criou ${sh(c.id)}, um commit <b>novo</b> que faz o contrário de ${sh((c.msg.match(/commit ([0-9a-f]{7})/) || [])[1] || '?')}. Nada foi apagado do histórico — por isso é seguro depois do push.`);
        else if (!p.length) say('📸', `Criou o <b>primeiro commit</b> ${sh(c.id)} ${msgOf(c.id)} — uma foto de tudo que estava no stage.`);
        else say('📸', `Criou o commit ${sh(c.id)} ${msgOf(c.id)}, filho de ${sh(p[0])}.`);
      });
    }

    // branches
    if (!cloned) {
      new Set([...Object.keys(B.branches), ...Object.keys(A.branches)]).forEach(b => {
        const x = B.branches[b], y = A.branches[b];
        if (x === y) return;
        if (!x && y) { say('🌿', `Criou o branch <b>${esc(b)}</b> apontando para ${sh(y)}. Um branch é só um ponteiro com nome.`); flash.add(y); return; }
        if (x && !y) { say('🗑️', `Apagou o branch <b>${esc(b)}</b>. Era só um ponteiro: os commits continuam existindo.`); return; }
        flash.add(y);
        const viaNew = newC.some(c => c.id === y);
        if (isAnc(x, y)) say('➡️', `O ponteiro <b>${esc(b)}</b> andou para frente: ${sh(x)} → ${sh(y)}${!viaNew && (sub === 'merge' || sub === 'pull' || sub === 'rebase') ? ' (<b>fast-forward</b>: nenhum commit novo, o ponteiro só avançou)' : ''}.`);
        else if (isAnc(y, x)) say('⬅️', `O ponteiro <b>${esc(b)}</b> <b>voltou</b> no tempo: ${sh(x)} → ${sh(y)}.`);
        else say('🔁', `O ponteiro <b>${esc(b)}</b> foi movido de ${sh(x)} para ${sh(y)} — a história desse branch foi <b>reescrita</b>.`);
      });
    }

    // HEAD
    if (!cloned && B.initialized && (B.head.branch !== A.head.branch || (B.head.detached || null) !== (A.head.detached || null))) {
      if (A.head.branch) say('👉', `<b>HEAD</b> agora aponta para o branch <b>${esc(A.head.branch)}</b>${A.branches[A.head.branch] ? ' — os arquivos da pasta foram trocados pelos do commit ' + sh(A.branches[A.head.branch]) : ''}.`);
      else say('⚠️', `<b>HEAD destacado</b>: você está no commit ${sh(A.head.detached)} diretamente, sem branch. Bom para olhar; para trabalhar, crie um branch.`);
    }

    // conexão com a nuvem
    if (!cloned) {
      if (!B.remote && A.remote) say('🔗', `Conectou o remoto <b>${esc(A.remote.name)}</b> → <code>${esc(A.remote.url)}</code>. A nuvem ainda está vazia.`);
      if (B.remote && A.remote) {
        new Set([...Object.keys(B.remote.branches), ...Object.keys(A.remote.branches)]).forEach(b => {
          const x = B.remote.branches[b], y = A.remote.branches[b];
          if (x === y) return;
          if (!x) say('☁️', `Na nuvem, surgiu o branch <b>${esc(b)}</b> (${sh(y)}).`);
          else if (!y) say('☁️', `Na nuvem, o branch <b>${esc(b)}</b> foi apagado.`);
          else say('☁️', `Na nuvem, <b>${esc(b)}</b> andou: ${sh(x)} → ${sh(y)}.`);
        });
        Object.keys(A.remote.tags).forEach(t => { if (!B.remote.tags[t]) say('🏷️', `A tag <b>${esc(t)}</b> foi enviada para a nuvem.`); });
      }
      new Set([...Object.keys(B.tracking), ...Object.keys(A.tracking)]).forEach(b => {
        const x = B.tracking[b], y = A.tracking[b];
        if (x === y) return;
        if (y) { flash.add(y); say('📡', `<b>${esc(A.remote ? A.remote.name : 'origin')}/${esc(b)}</b> foi atualizado para ${sh(y)}: é a sua anotação de <i>onde a nuvem estava</i> da última vez que você conversou com ela.`); }
        else say('📡', `<b>origin/${esc(b)}</b> sumiu, porque o branch não existe mais na nuvem.`);
      });
    }

    // tags
    if (!cloned) {
      Object.keys(A.tags).forEach(t => { if (B.tags[t] !== A.tags[t]) { say('🏷️', `Criou a tag <b>${esc(t)}</b> em ${sh(A.tags[t])}: um marcador fixo, que nunca anda.`); flash.add(A.tags[t]); } });
      Object.keys(B.tags).forEach(t => { if (!A.tags[t]) say('🏷️', `Apagou a tag <b>${esc(t)}</b>.`); });
    }

    // merge / conflito
    if (!B.merge && A.merge) say('⚡', `<b>Conflito!</b> O merge parou no meio. O Git escreveu marcadores <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> em <b>${A.merge.unresolved.map(esc).join(', ')}</b> e espera você decidir o conteúdo final.`);
    if (B.merge && A.merge) B.merge.unresolved.filter(f => !A.merge.unresolved.includes(f)).forEach(f => say('✅', `<b>${esc(f)}</b> foi marcado como resolvido. Quando todos estiverem resolvidos, faça <code>git commit</code>.`));
    if (B.merge && !A.merge && !localNew.some(c => c.parents.length > 1)) say('↩️', 'O merge foi cancelado e tudo voltou ao estado anterior.');

    // stash
    if (A.stash.length > B.stash.length) say('🗄️', 'Guardou as alterações na <b>gaveta</b> (stash). A pasta voltou a ficar igual ao último commit.');
    else if (A.stash.length < B.stash.length) say('🗄️', (sub === 'stash' && (toks[2] === 'drop' || toks[2] === 'clear')) ? 'Apagou item(ns) da gaveta sem aplicar.' : 'Tirou as alterações da gaveta e elas <b>voltaram para a pasta</b>.');

    // arquivos (só quando não houve troca de commit que explique a mudança)
    const sameHead = headOf(B) === headOf(A) && B.head.branch === A.head.branch && !cloned;
    if (sameHead && A.stash.length === B.stash.length && !(!B.merge && A.merge)) {
      const fs = new Set([...Object.keys(B.work), ...Object.keys(A.work)]);
      const created = [], changed = [], removed = [];
      fs.forEach(f => { if (B.work[f] === A.work[f]) return; if (!(f in B.work)) created.push(f); else if (!(f in A.work)) removed.push(f); else changed.push(f); });
      const list = (a) => a.map(f => '<b>' + esc(f) + '</b>').join(', ');
      if (sub === 'restore' && (created.length || changed.length || removed.length)) say('🧹', `Restaurou ${list([...created, ...changed, ...removed])} na pasta de trabalho.`);
      else {
        if (created.length) say('📝', `Criou ${list(created)} na pasta de trabalho. O Git ainda não guardou nada: o arquivo está <b>não rastreado</b>.`);
        if (changed.length) say('📝', `Alterou ${list(changed)} na pasta de trabalho. Para guardar, use <code>git add</code> e depois <code>git commit</code>.`);
        if (removed.length) say('📝', `Apagou ${list(removed)} da pasta de trabalho.`);
      }
      const inS = [], outS = [];
      new Set([...Object.keys(B.index), ...Object.keys(A.index)]).forEach(f => {
        if (B.index[f] === A.index[f]) return;
        const H = headOf(A) ? C[headOf(A)].tree : {};
        if (A.index[f] === H[f]) outS.push(f); else inS.push(f);
      });
      if (inS.length && !localNew.length) say('📋', `Colocou ${list(inS)} no <b>stage</b>: é o que vai entrar no próximo commit.`);
      if (outS.length && !localNew.length) say('📋', `Tirou ${list(outS)} do stage (as alterações continuam na pasta${sub === 'reset' ? ' — modo --mixed' : ''}).`);
    }

    // órfãos e resgates
    if (B.initialized && A.initialized && !cloned) {
      const rb = localReach(B), ra = localReach(A);
      const lost = [...rb].filter(x => !ra.has(x));
      const back = [...ra].filter(x => !rb.has(x) && B.commits[x] && !(B.remote && Object.values(B.remote.branches).some(t => anc(t).has(x))));
      if (lost.length) say('👻', `${lost.length} commit(s) ficaram <b>órfãos</b> (${lost.slice(0, 3).map(sh).join(', ')}${lost.length > 3 ? '…' : ''}): nenhum branch aponta para eles, então sumiram do grafo — mas ainda existem! Ative <b>👻 órfãos</b> no grafo ou use <code>git reflog</code>.`);
      if (back.length) { say('🛟', `<b>Resgatou</b> ${back.length} commit(s) que estavam órfãos (${back.slice(0, 3).map(sh).join(', ')}). Eles voltaram para o grafo!`); back.forEach(x => flash.add(x)); }
    }

    if (!items.length) {
      const readOnly = ['status', 'log', 'diff', 'show', 'reflog', 'branch', 'tag', 'remote', 'ls', 'cat', 'pwd', 'echo', 'stash', 'fetch', 'clean', '--version', 'help'];
      if (readOnly.includes(sub)) say('🔎', 'Só consulta: este comando <b>mostra</b> informações e não mudou nada no repositório.');
      else say('😐', 'Nada mudou no repositório.');
    }
    return { items, flash };
  }

  function showNarration(story) {
    const el = $('#narrator');
    const html = story.map(s => `<div class="nar-cmd">${s.ui ? '🖱️' : '$'} ${esc(s.cmd)}</div><ul>${s.items.map(i => `<li><span class="nar-i">${i.icon}</span><span>${i.html}</span></li>`).join('')}</ul>`).join('');
    el.querySelector('.nar-body').innerHTML = html;
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  }

  function help() {
    print([['commit', 'Comandos disponíveis no simulador'],
      ['dim', 'Arquivos: ls · cat <arq> · touch <arq> · rm <arq> · echo "texto" > arq · echo "texto" >> arq · clear'],
      ['', 'git init · git clone <url> · git status [-s] · git add <arq>|. · git commit -m "msg" [-a]'],
      ['', 'git log [--oneline] [--all] · git diff [--staged] · git show [ref] · git restore [--staged] <arq>'],
      ['', 'git branch [nome] [-d|-D|-m] · git switch [-c] <branch> · git checkout [-b] <branch|commit>'],
      ['', 'git merge <branch> [--abort|--no-ff] · git rebase <branch> · git reset [--soft|--hard] <ref>'],
      ['', 'git remote add origin <url> · git push [-u] [origin <branch>] [--tags] · git fetch · git pull [--rebase]'],
      ['', 'git commit --amend [-m "msg"|--no-edit] · git revert <commit> · git reflog · git restore --source=<ref> <arq> · git clean -n|-f'],
      ['', 'git stash [-u] [-m "msg"] · git stash list · git stash show · git stash pop|apply|drop [stash@{n}] · git stash clear'],
      ['', 'git tag [nome] [-a -m "msg"] [-d] · refs: HEAD, HEAD~1, main, origin/main, a1b2c3d'],
      ['dim', 'Dica: ↑/↓ histórico, Tab completa, "&&" encadeia comandos.']]);
  }

  function afterChange(flash) {
    $('#prompt').innerHTML = promptText();
    renderAreas(); renderGraphs(flash); checkExercises(); save();
  }

  // tab completion
  const GIT_SUBS = ['init', 'clone', 'status', 'add', 'commit', 'log', 'diff', 'show', 'restore', 'branch', 'switch', 'checkout', 'merge', 'rebase', 'reset', 'remote', 'push', 'fetch', 'pull', 'tag', 'rm', 'stash', 'revert', 'reflog', 'clean'];
  const STASH_SUBS = ['push', 'list', 'show', 'pop', 'apply', 'drop', 'clear'];
  function complete(v) {
    const parts = v.split(' '); const last = parts[parts.length - 1];
    let pool;
    if (parts.length === 1) pool = ['git', 'ls', 'cat', 'touch', 'rm', 'echo', 'clear', 'help'];
    else if (parts[0] === 'git' && parts.length === 2) pool = GIT_SUBS;
    else if (parts[0] === 'git' && parts[1] === 'stash' && parts.length === 3) pool = STASH_SUBS;
    else pool = [...Object.keys(git.S.branches), ...Object.keys(git.S.work), ...Object.keys(git.S.tags), ...Object.keys(git.S.tracking).map(b => git.remoteName() + '/' + b), 'origin', 'main'];
    const m = [...new Set(pool)].filter(x => x.startsWith(last));
    if (m.length === 1) { parts[parts.length - 1] = m[0]; return parts.join(' ') + ' '; }
    if (m.length > 1) {
      print([['dim', m.join('   ')]]);
      let pre = m[0]; m.forEach(x => { while (!x.startsWith(pre)) pre = pre.slice(0, -1); });
      parts[parts.length - 1] = pre; return parts.join(' ');
    }
    return v;
  }

  const input = $('#termIn');
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const v = input.value; input.value = ''; exec(v); }
    else if (e.key === 'ArrowUp') { if (hIdx > 0) { hIdx--; input.value = history[hIdx]; } e.preventDefault(); }
    else if (e.key === 'ArrowDown') { if (hIdx < history.length - 1) { hIdx++; input.value = history[hIdx]; } else { hIdx = history.length; input.value = ''; } e.preventDefault(); }
    else if (e.key === 'Tab') { e.preventDefault(); input.value = complete(input.value); }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; }
  });
  $('#terminal').addEventListener('click', () => { if (!window.getSelection().toString()) input.focus(); });

  /* ---------------- exercícios ---------------- */
  function checkExercises() {
    let newly = [];
    LESSONS.forEach(m => m.exercises.forEach(e => {
      if (ui.done[e.id] || !e.check) return;
      let ok = false; try { ok = !!e.check(git); } catch (err) { ok = false; }
      if (ok) { ui.done[e.id] = true; newly.push({ m, e }); }
    }));
    if (newly.length) {
      const cur = newly.filter(x => x.m.id === ui.module);
      const n = (cur[0] || newly[0]);
      toast('🎯 Exercício concluído: ' + n.e.text, 'ok');
      renderSidebar();
      document.querySelectorAll('.ex').forEach(li => { if (ui.done[li.dataset.ex] && !li.classList.contains('done')) { li.classList.add('done', 'just'); li.querySelector('.check').textContent = '✓'; } });
      const m = LESSONS.find(x => x.id === ui.module);
      if (cur.length && m.exercises.every(e => ui.done[e.id])) setTimeout(() => toast('🏆 Módulo "' + m.title + '" completo!', 'ok'), 1400);
    }
  }

  /* ---------------- cenários ---------------- */
  function runScenario(i) {
    const m = LESSONS.find(x => x.id === ui.module); const s = m.scenarios[i];
    if (git.S.initialized && !confirm('Isso substitui o repositório atual do laboratório por um cenário pronto. Continuar?\n(o botão Desfazer pode voltar)')) return;
    undoStack.push(git.snapshot());
    git.reset(); git.S.provider = ui.provider;
    s.cmds.forEach(c => git.run(c));
    out.innerHTML = '';
    print([['ok', '✓ Cenário pronto: ' + s.desc], ['dim', 'Comandos usados para montá-lo:'], ...s.cmds.map(c => ['dim', '  $ ' + c])]);
    showNarration([{ cmd: s.label, ui: true, items: [{ icon: '🎬', html: 'Cenário montado: <b>' + esc(s.desc) + '</b>. Os comandos usados estão no terminal; agora é com você!' }] }]);
    afterChange(); input.focus();
  }

  /* ---------------- eventos gerais ---------------- */
  function toggleManual(li) {
    const id = li.dataset.ex;
    ui.done[id] = !ui.done[id];
    if (!ui.done[id]) delete ui.done[id];
    li.classList.toggle('done', !!ui.done[id]); li.classList.toggle('just', !!ui.done[id]);
    li.setAttribute('aria-checked', String(!!ui.done[id]));
    li.querySelector('.check').textContent = ui.done[id] ? '✓' : '';
    renderSidebar(); save();
    const m = LESSONS.find(x => x.id === ui.module);
    if (ui.done[id] && m.exercises.every(x => ui.done[x.id])) toast('🏆 Módulo "' + m.title + '" completo! Agora você usa Git de verdade. 🚀', 'ok');
  }
  document.addEventListener('keydown', (e) => {
    const li = e.target.closest && e.target.closest('li.ex.manual');
    if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleManual(li); }
  });

  document.addEventListener('click', (e) => {
    const li = e.target.closest('li.ex.manual');
    if (li && !e.target.closest('a')) { toggleManual(li); return; }
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.id === 'cheatLink') { e.preventDefault(); cheatSheet(); return; }
    if (t.dataset.mod) { ui.module = t.dataset.mod; renderSidebar(); renderLesson(); save(); $('#lesson').scrollTop = 0; return; }
    if (t.dataset.provider) { setProvider(t.dataset.provider); return; }
    if (t.dataset.scen !== undefined) { runScenario(+t.dataset.scen); return; }
    if (t.classList.contains('btn-copy')) {
      const cmd = t.closest('.cmd').dataset.cmd;
      copy(cmd).then(() => { t.textContent = 'Copiado!'; t.classList.add('copied'); setTimeout(() => { t.textContent = 'Copiar'; t.classList.remove('copied'); }, 1300); });
      return;
    }
    if (t.classList.contains('btn-run')) {
      const cmd = t.closest('.cmd').dataset.cmd; exec(cmd); input.focus();
      t.closest('.cmd').classList.add('ran'); return;
    }
    if (t.dataset.openpr) {
      undoStack.push(git.snapshot());
      const r = git.openPR(t.dataset.openpr, 'main');
      if (!r.ok) { toast(r.msg, 'err'); return; }
      const gl = ui.provider === 'gitlab';
      toast((gl ? 'Merge Request !' : 'Pull Request #') + r.pr.id + ' aberto. O CI está rodando os testes…', 'ok');
      showNarration([{ cmd: 'Abrir ' + (gl ? 'Merge Request' : 'Pull Request'), ui: true, items: [{ icon: '📬', html: `Abriu um <b>${gl ? 'Merge Request !' : 'Pull Request #'}${r.pr.id}</b> pedindo para juntar <b>${esc(r.pr.from)}</b> na <b>main</b>. Nada mudou no Git ainda: é um pedido de revisão. O CI roda os testes automaticamente.` }] }]);
      afterChange();
      setTimeout(() => { r.pr.ciDone = true; renderPRs(); save(); }, 1600);
      return;
    }
    if (t.dataset.mergepr) {
      const del = t.closest('.pr-card').querySelector('.pr-del').checked;
      undoStack.push(git.snapshot());
      const r = withNarration('Merge do ' + (ui.provider === 'gitlab' ? 'MR' : 'PR') + ' na nuvem', () => git.mergePR(+t.dataset.mergepr, del));
      toast(r.msg, r.ok ? 'ok' : 'err');
      if (r.ok) print([['ok', '☁ ' + r.msg]]);
      return;
    }
    if (t.dataset.closepr) { undoStack.push(git.snapshot()); git.closePR(+t.dataset.closepr); afterChange(); return; }
    if (t.id === 'btnGhosts') { ui.ghosts = !ui.ghosts; save(); renderGraphs(); return; }
  });

  $('#btnUndo').addEventListener('click', () => {
    if (!undoStack.length) { toast('Nada para desfazer.', ''); return; }
    git.load(undoStack.pop()); git.S.provider = ui.provider;
    print([['warn', '↶ Último comando desfeito (o Git real não tem esse botão! 😉)']]);
    showNarration([{ cmd: '↶ Desfazer', ui: true, items: [{ icon: '⏪', html: 'O laboratório voltou ao estado de antes do último comando. No Git de verdade não existe esse botão — é para isso que servem <code>restore</code>, <code>reset</code>, <code>revert</code> e <code>reflog</code> (módulo <b>Desfazendo erros</b>).' }] }]);
    afterChange();
  });
  $('#btnReset').addEventListener('click', () => {
    if (!confirm('Apagar o repositório do laboratório e começar do zero? (o progresso dos exercícios é mantido)')) return;
    undoStack.push(git.snapshot()); git.reset(); git.S.provider = ui.provider; out.innerHTML = ''; welcome(); afterChange();
  });
  $('#btnColleague').addEventListener('click', () => {
    undoStack.push(git.snapshot());
    const r = withNarration('👥 Colega faz push', () => git.colleaguePush()); toast(r.msg, r.ok ? 'ok' : 'err');
    if (r.ok) print([['warn', '👥 ' + r.msg]]);
  });

  function setProvider(p) {
    ui.provider = p; git.S.provider = p;
    document.body.dataset.provider = p;
    document.querySelectorAll('.prov-btn').forEach(b => b.classList.toggle('on', b.dataset.provider === p));
    renderLesson(); renderPRs(); save();
  }

  /* ---------------- temas de cor (css/themes.css) ---------------- */
  const THEMES = [
    { id: 'violeta', name: 'Violeta', desc: 'escuro original', sw: ['#0f162b', '#8b5cf6'] },
    { id: 'clean', name: 'Clean', desc: 'branco e cinza, terminal preto e amarelo', sw: ['#ffffff', '#202124'] },
    { id: 'menta', name: 'Menta', desc: 'verde claro', sw: ['#e3f3e9', '#14a06b'] },
    { id: 'grafite', name: 'Grafite', desc: 'bem escuro, âmbar', sw: ['#050506', '#f59e0b'] },
    { id: 'areia', name: 'Areia', desc: 'clarinho e quente', sw: ['#fbf7f1', '#e07a5f'] },
  ];
  $('#themes').insertAdjacentHTML('beforeend', THEMES.map(t =>
    `<button class="theme-btn" data-theme="${t.id}" title="${t.name} — ${t.desc}" aria-label="Tema ${t.name}" style="--sw: linear-gradient(135deg, ${t.sw[0]} 50%, ${t.sw[1]} 50%)"></button>`).join(''));
  $('#themes').addEventListener('click', (e) => {
    const b = e.target.closest('.theme-btn'); if (!b) return;
    const root = document.documentElement;
    root.classList.add('theme-anim'); setTheme(b.dataset.theme);
    setTimeout(() => root.classList.remove('theme-anim'), 450);
    toast('🎨 Tema: ' + THEMES.find(t => t.id === b.dataset.theme).name, 'ok');
  });
  function setTheme(id) {
    if (!THEMES.some(t => t.id === id)) id = 'violeta';
    ui.theme = id; document.documentElement.dataset.theme = id;
    document.querySelectorAll('.theme-btn').forEach(b => { const on = b.dataset.theme === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    save();
  }

  function welcome() {
    print([['commit', '👋 Bem-vindo ao laboratório! Este é um terminal Git simulado.'],
      ['dim', 'Digite comandos (ex.: git init) ou clique ▶ nos blocos da lição. "help" lista tudo.']]);
  }

  /* ---------------- início ---------------- */
  setTheme(ui.theme);
  setProvider(ui.provider);
  renderSidebar();
  welcome();
  if (git.S.initialized) print([['dim', '(o laboratório da sua última visita foi restaurado)']]);
  afterChange();
  // PRs que estavam com CI rodando
  git.S.prs.forEach(p => { if (p.status === 'open') p.ciDone = true; });
  renderPRs();
})();
