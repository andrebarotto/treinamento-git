/* Motor de Git simulado — tudo em memória, sem backend.
   Estado serializável (JSON) para permitir desfazer e salvar no localStorage. */
(function () {
  'use strict';

  function emptyState() {
    return {
      initialized: false,
      dir: 'projeto',
      seq: 0,
      commits: {},          // id -> {id,msg,parents,tree,seq,author}
      branches: {},         // nome -> id
      head: { branch: 'main' }, // ou {detached: id}
      index: {},            // área de preparação (snapshot completo)
      work: {},             // diretório de trabalho
      tags: {},
      upstream: {},         // branch local -> branch remoto
      remote: null,         // {name,url,branches:{},tags:{}}
      tracking: {},         // origin/<x> -> id
      merge: null,          // {theirs, theirsName, conflicts:[], unresolved:[]}
      prs: [],
      prSeq: 0,
      stash: [],            // pilha: [0] é o mais recente
      reflog: [],           // movimentos do HEAD: [0] é o mais recente
      stats: { commits: 0, ff: 0, merges: 0, conflictsResolved: 0, rebases: 0, pushes: 0, pulls: 0, prMerged: 0, prOpened: 0, stashes: 0, stashPops: 0,
        amends: 0, reverts: 0, rescues: 0, reset_soft: 0, reset_mixed: 0, reset_hard: 0, restoreSource: 0 },
      provider: 'github'
    };
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const keys = (o) => Object.keys(o).sort();

  function Git() { this.S = emptyState(); }
  const G = Git.prototype;

  G.reset = function () { const p = this.S.provider; this.S = emptyState(); this.S.provider = p; };
  G.load = function (s) { const e = emptyState(); this.S = Object.assign(e, s); this.S.stats = Object.assign(emptyState().stats, s.stats || {}); if (!this.S.stash) this.S.stash = []; if (!this.S.reflog) this.S.reflog = []; };
  G.snapshot = function () { return clone(this.S); };

  /* ---------- utilidades ---------- */
  G.newId = function () {
    let id;
    do { id = Array.from({ length: 7 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); }
    while (this.S.commits[id]);
    return id;
  };
  G.makeCommit = function (msg, parents, tree, author) {
    const id = this.newId();
    this.S.commits[id] = { id, msg, parents: parents.filter(Boolean), tree: clone(tree), seq: ++this.S.seq, author: author || 'Você' };
    return id;
  };
  G.headId = function () {
    const h = this.S.head;
    return h.branch ? (this.S.branches[h.branch] || null) : h.detached;
  };
  G.treeOf = function (id) { return id ? this.S.commits[id].tree : {}; };
  G.headTree = function () { return this.treeOf(this.headId()); };
  G.ancestors = function (id) {
    const seen = new Set(); const st = id ? [id] : [];
    while (st.length) { const c = st.pop(); if (seen.has(c)) continue; seen.add(c); (this.S.commits[c].parents || []).forEach(p => st.push(p)); }
    return seen;
  };
  G.isAncestor = function (a, b) { return !!a && !!b && this.ancestors(b).has(a); };
  G.mergeBase = function (a, b) {
    const A = this.ancestors(a); let best = null;
    this.ancestors(b).forEach(c => { if (A.has(c) && (!best || this.S.commits[c].seq > this.S.commits[best].seq)) best = c; });
    return best;
  };
  G.remoteName = function () { return this.S.remote ? this.S.remote.name : 'origin'; };

  G.resolve = function (ref) {
    if (!ref) return null;
    const S = this.S;
    const m = ref.match(/^(.*?)((?:[~^]\d*)*)$/);
    let base = m[1], suffix = m[2];
    let id = null;
    const rl = base.match(/^(?:HEAD)?@\{(\d+)\}$/);
    if (rl) { const e = S.reflog[+rl[1]]; id = e ? e.id : null; }
    else if (base === 'HEAD' || base === '@') id = this.headId();
    else if (S.branches[base] !== undefined) id = S.branches[base];
    else if (S.tags[base]) id = S.tags[base];
    else if (S.remote && base.startsWith(S.remote.name + '/') && S.tracking[base.slice(S.remote.name.length + 1)]) id = S.tracking[base.slice(S.remote.name.length + 1)];
    else if (/^[0-9a-f]{4,7}$/.test(base)) { const f = Object.keys(S.commits).filter(c => c.startsWith(base)); if (f.length === 1) id = f[0]; }
    if (!id) return null;
    const re = /([~^])(\d*)/g; let t;
    while ((t = re.exec(suffix))) {
      const n = t[2] === '' ? 1 : parseInt(t[2], 10);
      if (t[1] === '~') { for (let i = 0; i < n; i++) { id = this.S.commits[id].parents[0]; if (!id) return null; } }
      else { id = this.S.commits[id].parents[n - 1]; if (!id) return null; }
    }
    return id;
  };

  G.untracked = function () { return keys(this.S.work).filter(f => !(f in this.S.index)); };
  G.changes = function () {
    const H = this.headTree(), I = this.S.index, W = this.S.work;
    const staged = [], unstaged = [];
    new Set([...Object.keys(H), ...Object.keys(I)]).forEach(f => {
      if (H[f] !== I[f]) staged.push({ f, k: !(f in H) ? 'novo arquivo' : !(f in I) ? 'removido' : 'modificado' });
    });
    Object.keys(I).forEach(f => { if (W[f] !== I[f]) unstaged.push({ f, k: !(f in W) ? 'removido' : 'modificado' }); });
    staged.sort((a, b) => a.f.localeCompare(b.f)); unstaged.sort((a, b) => a.f.localeCompare(b.f));
    return { staged, unstaged, untracked: this.untracked() };
  };
  G.isDirty = function () { const c = this.changes(); return c.staged.length > 0 || c.unstaged.length > 0; };

  // troca o conteúdo de trabalho para uma árvore, mantendo os não rastreados
  G.checkoutTree = function (tree) {
    const keep = {}; this.untracked().forEach(f => { keep[f] = this.S.work[f]; });
    this.S.index = clone(tree);
    this.S.work = Object.assign(clone(tree), keep);
  };

  G.decorations = function (id) {
    const S = this.S, d = [];
    const hb = S.head.branch;
    if (S.head.detached === id) d.push('HEAD');
    if (hb && S.branches[hb] === id) d.push('HEAD -> ' + hb);
    keys(S.branches).forEach(b => { if (S.branches[b] === id && b !== hb) d.push(b); });
    keys(S.tracking).forEach(b => { if (S.tracking[b] === id) d.push(this.remoteName() + '/' + b); });
    keys(S.tags).forEach(t => { if (S.tags[t] === id) d.push('tag: ' + t); });
    return d;
  };

  function merge3(base, ours, theirs, oursName, theirsName) {
    const out = {}, conflicts = [];
    new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]).forEach(f => {
      const b = base[f], o = ours[f], t = theirs[f];
      if (o === t) { if (o !== undefined) out[f] = o; }
      else if (o === b) { if (t !== undefined) out[f] = t; }
      else if (t === b) { if (o !== undefined) out[f] = o; }
      else {
        conflicts.push(f);
        out[f] = '<<<<<<< ' + oursName + '\n' + (o === undefined ? '(arquivo removido)' : o) + '\n=======\n' + (t === undefined ? '(arquivo removido)' : t) + '\n>>>>>>> ' + theirsName;
      }
    });
    return { tree: out, conflicts: conflicts.sort() };
  }
  Git.merge3 = merge3;

  /* ---------- tokenização ---------- */
  function tokenize(line) {
    const out = []; let cur = '', q = null, has = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === q) q = null; else cur += ch; continue; }
      if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
      if (/\s/.test(ch)) { if (has || cur) { out.push(cur); cur = ''; has = false; } continue; }
      if (ch === '>') {
        if (has || cur) { out.push(cur); cur = ''; has = false; }
        if (line[i + 1] === '>') { out.push('>>'); i++; } else out.push('>');
        continue;
      }
      cur += ch;
    }
    if (q) return { error: 'aspas não fechadas' };
    if (has || cur) out.push(cur);
    return { tokens: out };
  }
  Git.tokenize = tokenize;

  /* ---------- execução ---------- */
  // Retorna {lines:[[classe, texto]], ok}
  G.run = function (line) {
    const L = []; const o = (t, c) => L.push([c || '', t]);
    const err = (t) => { o(t, 'err'); return { lines: L, ok: false }; };
    const tk = tokenize(line.trim());
    if (tk.error) return err('bash: ' + tk.error);
    const a = tk.tokens; if (!a.length) return { lines: L, ok: true };
    const cmd = a[0];
    try {
      if (cmd === 'git') {
        const before = { id: this.headId(), br: this.S.head.branch, reach: this.reachAll(), seq: this.S.seq };
        const ok = this.git(a.slice(1), o, err);
        if (this.S.initialized) this.afterGit(a[1], a.slice(2), before);
        return ok && ok.lines ? ok : { lines: L, ok: ok !== false };
      }
      return this.shell(cmd, a.slice(1), o, err) || { lines: L, ok: true };
    } catch (e) { console.error(e); return err('erro interno do simulador: ' + e.message); }
  };

  G.shell = function (cmd, a, o, err) {
    const S = this.S;
    switch (cmd) {
      case 'ls': { const f = keys(S.work); o(f.length ? f.join('  ') : '(pasta vazia)', f.length ? '' : 'dim'); return; }
      case 'pwd': o('/home/voce/' + S.dir); return;
      case 'touch': if (!a.length) return err('touch: falta o nome do arquivo');
        a.forEach(f => { if (!(f in S.work)) S.work[f] = ''; }); return;
      case 'rm': if (!a.length) return err('rm: falta o nome do arquivo');
        for (const f of a) { if (!(f in S.work)) return err("rm: não foi possível remover '" + f + "': arquivo não existe"); delete S.work[f]; } return;
      case 'cat': if (!a.length) return err('cat: falta o nome do arquivo');
        for (const f of a) { if (!(f in S.work)) return err('cat: ' + f + ': arquivo não existe'); (S.work[f] || '').split('\n').forEach(l => o(l, /^(<<<<<<<|=======|>>>>>>>)/.test(l) ? 'warn' : '')); } return;
      case 'echo': {
        const r = a.findIndex(x => x === '>' || x === '>>');
        const text = (r < 0 ? a : a.slice(0, r)).join(' ');
        if (r < 0) { o(text); return; }
        const f = a[r + 1]; if (!f) return err('bash: erro de sintaxe perto de "newline"');
        if (a[r] === '>>' && S.work[f]) S.work[f] = S.work[f] + '\n' + text; else S.work[f] = text;
        return;
      }
      case 'cd': return err('cd: no simulador ficamos sempre na pasta do projeto 🙂');
      default: return err(cmd + ': comando não encontrado. Digite "help" para ver os comandos disponíveis.');
    }
  };

  G.needRepo = function () { return this.S.initialized; };

  G.git = function (a, o, err) {
    const S = this.S; const sub = a[0]; const args = a.slice(1);
    const fatalNoRepo = () => err('fatal: não é um repositório git (nem nenhum dos diretórios pais): .git\ndica: use "git init" ou "git clone <url>"');
    if (!sub || sub === '--help' || sub === 'help') { o('uso: git <comando> [<args>] — digite "help" para a lista do simulador', 'dim'); return; }
    if (sub === '--version' || sub === 'version') { o('git version 2.47.0 (simulador do curso)'); return; }
    if (sub === 'init') return this.cInit(args, o, err);
    if (sub === 'clone') return this.cClone(args, o, err);
    if (sub === 'config') { o('(simulador) configuração registrada: ' + args.join(' '), 'dim'); return; }
    if (!S.initialized) return fatalNoRepo();
    const map = {
      status: 'cStatus', add: 'cAdd', commit: 'cCommit', log: 'cLog', branch: 'cBranch', switch: 'cSwitch', checkout: 'cCheckout',
      merge: 'cMerge', rebase: 'cRebase', reset: 'cReset', restore: 'cRestore', tag: 'cTag', remote: 'cRemote', push: 'cPush',
      fetch: 'cFetch', pull: 'cPull', diff: 'cDiff', rm: 'cRm', show: 'cShow', stash: 'cStash',
      revert: 'cRevert', reflog: 'cReflog', clean: 'cClean'
    };
    if (!map[sub]) return err("git: '" + sub + "' não é um comando git (ou não existe no simulador). Veja 'help'.");
    return this[map[sub]](args, o, err);
  };

  // tudo que é alcançável por alguma referência (local, rastreamento ou nuvem)
  G.reachAll = function () {
    const S = this.S; const set = new Set();
    const starts = [this.headId(), ...Object.values(S.branches), ...Object.values(S.tags), ...Object.values(S.tracking)];
    if (S.remote) starts.push(...Object.values(S.remote.branches), ...Object.values(S.remote.tags));
    starts.filter(Boolean).forEach(s => this.ancestors(s).forEach(x => set.add(x)));
    return set;
  };

  // reflog do HEAD + detecção de commits resgatados
  G.afterGit = function (sub, args, before) {
    const S = this.S; const id = this.headId(); const br = S.head.branch;
    if (id && (id !== before.id || br !== before.br)) {
      const c = S.commits[id]; const first = c.msg.split('\n')[0];
      const arg = args.find(x => !x.startsWith('-')) || '';
      let msg;
      switch (sub) {
        case 'commit': msg = 'commit' + (args.includes('--amend') ? ' (amend)' : c.parents.length > 1 ? ' (merge)' : !c.parents.length ? ' (initial)' : '') + ': ' + first; break;
        case 'switch': case 'checkout': msg = 'checkout: moving from ' + (before.br || before.id) + ' to ' + (br || id); break;
        case 'merge': msg = 'merge ' + arg + ': ' + (c.parents.length > 1 && id !== before.id && c.parents.includes(before.id) ? "Merge made by the 'ort' strategy." : 'Fast-forward'); break;
        case 'pull': msg = 'pull: ' + (c.parents.length > 1 ? "Merge made by the 'ort' strategy." : 'Fast-forward'); break;
        case 'reset': msg = 'reset: moving to ' + (arg || 'HEAD'); break;
        case 'rebase': msg = 'rebase (finish): returning to refs/heads/' + (br || 'HEAD'); break;
        case 'revert': msg = 'revert: ' + first; break;
        case 'clone': msg = 'clone: from ' + arg; break;
        default: msg = sub + ': ' + first;
      }
      S.reflog.unshift({ id, msg });
      if (S.reflog.length > 60) S.reflog.pop();
    }
    const after = this.reachAll();
    let rescued = 0;
    after.forEach(x => { if (!before.reach.has(x) && S.commits[x].seq <= before.seq) rescued++; });
    if (rescued && sub !== 'clone') S.stats.rescues += rescued;
  };

  G.cReflog = function (args, o) {
    const S = this.S;
    if (!S.reflog.length) { o('(o reflog ainda está vazio)', 'dim'); return; }
    S.reflog.forEach((r, i) => o(r.id + ' HEAD@{' + i + '}: ' + r.msg, i === 0 ? 'commit' : ''));
    o('dica: para voltar a um ponto: git reset --hard HEAD@{N}  ou  git branch resgate <id>', 'dim');
  };

  G.cRevert = function (args, o, err) {
    const S = this.S;
    if (args.includes('--abort') || args.includes('--continue')) return err('(simulador) não há revert em andamento.');
    const ref = args.find(x => !x.startsWith('-')); if (!ref) return err('uso: git revert <commit>');
    const id = this.resolve(ref); if (!id) return err("fatal: revisão inválida '" + ref + "'");
    if (S.merge) return err('erro: há um merge em andamento.');
    if (this.isDirty()) return err('erro: suas alterações locais seriam sobrescritas pelo revert.\nFaça commit ou stash antes.');
    const hid = this.headId();
    if (!this.isAncestor(id, hid) && id !== hid) return err('erro: o commit ' + id + ' não faz parte do histórico do branch atual.');
    const c = S.commits[id];
    if (c.parents.length > 1) return err('(simulador) reverter commits de merge (git revert -m 1) não é suportado no piloto.');
    const P = this.treeOf(c.parents[0]), C = c.tree, T = clone(this.headTree());
    for (const f of new Set([...Object.keys(P), ...Object.keys(C)])) {
      if (P[f] === C[f]) continue;
      if (T[f] !== C[f]) return err('CONFLITO: ' + f + ' mudou depois do commit ' + id + '.\n(simulador) neste piloto o revert é cancelado quando há conflito — nada foi alterado.');
      if (P[f] === undefined) delete T[f]; else T[f] = P[f];
    }
    const first = c.msg.split('\n')[0];
    const nid = this.makeCommit('Revert "' + first + '"\n\nIsto reverte o commit ' + id + '.', [hid], T);
    if (S.head.branch) S.branches[S.head.branch] = nid; else S.head.detached = nid;
    this.checkoutTree(T);
    o('[' + (S.head.branch || 'HEAD destacado') + ' ' + nid + '] Revert "' + first + '"', 'ok');
    o('Um commit NOVO desfaz as mudanças de ' + id + ' — o histórico não foi reescrito, então é seguro mesmo depois do push.', 'dim');
    S.stats.reverts++; S.stats.commits++;
  };

  G.cClean = function (args, o, err) {
    const S = this.S; const dry = args.includes('-n') || args.includes('--dry-run') || args.some(x => /^-[a-z]*n/.test(x));
    const force = args.includes('-f') || args.includes('--force') || args.some(x => /^-[a-z]*f/.test(x));
    if (!dry && !force) return err('fatal: clean.requireForce é true por padrão; use "git clean -n" para ver o que seria apagado ou "git clean -f" para apagar.');
    const u = this.untracked();
    if (!u.length) { o('(nenhum arquivo não rastreado)', 'dim'); return; }
    u.forEach(f => { if (dry) o('Removeria ' + f, 'warn'); else { delete S.work[f]; o('Removendo ' + f, 'err'); } });
    if (!dry) o('atenção: arquivos não rastreados apagados pelo clean NÃO podem ser recuperados pelo Git.', 'warn');
  };

  G.cInit = function (args, o) {
    const S = this.S;
    if (S.initialized) { o('Repositório Git existente reinicializado em /home/voce/' + S.dir + '/.git/'); return; }
    S.initialized = true; S.head = { branch: 'main' };
    o('Repositório Git vazio inicializado em /home/voce/' + S.dir + '/.git/', 'ok');
    o('dica: o branch inicial se chama "main"', 'dim');
  };

  G.seedRemote = function (url) {
    const S = this.S;
    const name = (url.split('/').pop() || 'projeto').replace(/\.git$/, '') || 'projeto';
    const t1 = { 'README.md': '# ' + name + '\nProjeto de exemplo do curso.' };
    const c1 = this.makeCommit('Commit inicial', [], t1, 'Ana');
    const t2 = Object.assign({}, t1, { 'index.html': '<h1>Olá, Git!</h1>' });
    const c2 = this.makeCommit('Adiciona página inicial', [c1], t2, 'Ana');
    const t3 = Object.assign({}, t2, { 'style.css': 'h1 { color: purple; }' });
    const c3 = this.makeCommit('Adiciona estilos', [c2], t3, 'Bruno');
    S.remote = { name: 'origin', url, branches: { main: c3 }, tags: {} };
    return { name, tip: c3 };
  };

  G.cClone = function (args, o, err) {
    const url = args.find(x => !x.startsWith('-'));
    if (!url) return err('fatal: você precisa especificar um repositório para clonar.\nuso: git clone <url>');
    const prov = this.S.provider; this.S = emptyState(); this.S.provider = prov;
    const { name, tip } = this.seedRemote(url);
    const S = this.S;
    S.dir = name; S.initialized = true; S.branches.main = tip; S.head = { branch: 'main' };
    S.tracking.main = tip; S.upstream.main = 'main';
    this.checkoutTree(this.treeOf(tip));
    o("Clonando em '" + name + "'...");
    o('remote: Enumerando objetos: 9, pronto.', 'dim');
    o('Recebendo objetos: 100% (9/9), pronto.', 'dim');
    o('✓ Repositório clonado. O remoto se chama "origin" e o branch main já rastreia origin/main.', 'ok');
  };

  G.cStatus = function (args, o) {
    const S = this.S; const short = args.includes('-s') || args.includes('--short');
    const c = this.changes();
    if (short) {
      c.staged.forEach(x => o((x.k === 'novo arquivo' ? 'A ' : x.k === 'removido' ? 'D ' : 'M ') + ' ' + x.f, 'ok'));
      c.unstaged.forEach(x => o((x.k === 'removido' ? ' D' : ' M') + ' ' + x.f, 'err'));
      c.untracked.forEach(f => o('?? ' + f, 'err'));
      return;
    }
    if (S.head.branch) o('No ramo ' + S.head.branch); else o('HEAD destacado em ' + S.head.detached, 'warn');
    const hid = this.headId();
    const up = S.head.branch && S.upstream[S.head.branch];
    if (up && S.tracking[up] && hid) {
      const tr = S.tracking[up], rn = this.remoteName() + '/' + up;
      const A = this.ancestors(hid), B = this.ancestors(tr);
      const ahead = [...A].filter(x => !B.has(x)).length, behind = [...B].filter(x => !A.has(x)).length;
      if (!ahead && !behind) o("Seu ramo está atualizado com '" + rn + "'.");
      else if (ahead && !behind) o("Seu ramo está à frente de '" + rn + "' por " + ahead + ' commit(s).  (use "git push" para publicar)', 'warn');
      else if (!ahead && behind) o("Seu ramo está atrás de '" + rn + "' por " + behind + ' commit(s).  (use "git pull" para atualizar)', 'warn');
      else o("Seu ramo e '" + rn + "' divergiram (" + ahead + ' e ' + behind + ' commits diferentes).', 'warn');
    }
    if (!hid) o('\nAinda não há commits', 'dim');
    if (S.merge) {
      if (S.merge.unresolved.length) {
        o('\nVocê tem caminhos não mesclados (conflito de merge).', 'warn');
        o('  (corrija os conflitos e rode "git add <arquivo>", depois "git commit")', 'dim');
        o('  (use "git merge --abort" para cancelar o merge)', 'dim');
        S.merge.unresolved.forEach(f => o('\tambos modificados:   ' + f, 'err'));
      } else o('\nTodos os conflitos foram resolvidos, mas o merge ainda não terminou.  (use "git commit" para concluir)', 'warn');
    }
    if (c.staged.length) { o('\nMudanças a serem commitadas (staged):'); o('  (use "git restore --staged <arquivo>" para tirar do stage)', 'dim'); c.staged.forEach(x => o('\t' + (x.k + ':').padEnd(14) + ' ' + x.f, 'ok')); }
    const unst = c.unstaged.filter(x => !(S.merge && S.merge.unresolved.includes(x.f)));
    if (unst.length) { o('\nMudanças não preparadas para commit:'); o('  (use "git add <arquivo>" para preparar)', 'dim'); unst.forEach(x => o('\t' + (x.k + ':').padEnd(14) + ' ' + x.f, 'err')); }
    if (c.untracked.length) { o('\nArquivos não rastreados:'); o('  (use "git add <arquivo>" para incluir no que será commitado)', 'dim'); c.untracked.forEach(f => o('\t' + f, 'err')); }
    if (!c.staged.length && !unst.length && !c.untracked.length && !(S.merge && S.merge.unresolved.length)) {
      if (!hid && !Object.keys(S.work).length) o('nada para commitar (crie arquivos e use "git add" para rastreá-los)', 'dim');
      else o('\nnada para commitar, árvore de trabalho limpa', 'ok');
    } else if (!c.staged.length) o('\nnada adicionado ao commit (use "git add")', 'dim');
  };

  G.cAdd = function (args, o, err) {
    const S = this.S; const files = args.filter(x => !x.startsWith('-') || x === '-A');
    if (!args.length) return err('Nada especificado, nada adicionado.\ndica: talvez você quisesse dizer "git add ."?');
    const all = args.some(x => x === '.' || x === '-A' || x === '--all' || x === '*');
    const list = all ? [...new Set([...Object.keys(S.work), ...Object.keys(S.index)])] : files;
    for (const f of list) {
      if (f in S.work) S.index[f] = S.work[f];
      else if (f in S.index) delete S.index[f];
      else return err("fatal: o caminho '" + f + "' não corresponde a nenhum arquivo");
      if (S.merge && S.merge.unresolved.includes(f)) {
        S.merge.unresolved = S.merge.unresolved.filter(x => x !== f);
        if ((S.work[f] || '').includes('<<<<<<<')) o('aviso: ' + f + ' ainda contém marcadores de conflito (<<<<<<<). Edite o arquivo antes do commit!', 'warn');
        else o('✓ conflito em ' + f + ' marcado como resolvido', 'ok');
      }
    }
  };

  G.cRm = function (args, o, err) {
    const S = this.S; const cached = args.includes('--cached');
    const files = args.filter(x => !x.startsWith('-'));
    if (!files.length) return err('uso: git rm [--cached] <arquivo>');
    for (const f of files) {
      if (!(f in S.index)) return err("fatal: o caminho '" + f + "' não corresponde a nenhum arquivo rastreado");
      delete S.index[f]; if (!cached) delete S.work[f];
      o("rm '" + f + "'");
    }
  };

  G.cCommit = function (args, o, err) {
    const S = this.S; let msg = null, all = false, amend = false;
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x === '-m' || x === '--message') { msg = (msg ? msg + '\n\n' : '') + (args[++i] || ''); }
      else if (x === '-a' || x === '--all') all = true;
      else if (x === '-am' || x === '-ma') { all = true; msg = args[++i] || ''; }
      else if (x === '--amend') amend = true;
      else if (x === '--no-edit') { /* mantém a mensagem */ }
      else if (x.startsWith('-')) return err('opção desconhecida: ' + x);
    }
    if (all) Object.keys(S.index).forEach(f => { if (f in S.work) S.index[f] = S.work[f]; else delete S.index[f]; });
    if (amend) {
      if (S.merge) return err('erro: há um merge em andamento; não dá para usar --amend agora.');
      const old = this.headId(); if (!old) return err('fatal: você ainda não tem commits para corrigir (--amend).');
      const oc = S.commits[old];
      const nmsg = msg === null ? oc.msg : msg;
      if (!nmsg.trim()) return err('Abortando o commit devido à mensagem vazia.');
      const pushed = Object.values(S.tracking).some(t => t === old || this.isAncestor(old, t));
      const nid = this.makeCommit(nmsg, oc.parents, S.index);
      if (S.head.branch) S.branches[S.head.branch] = nid; else S.head.detached = nid;
      o('[' + (S.head.branch || 'HEAD destacado') + ' ' + nid + '] ' + nmsg.split('\n')[0], 'ok');
      o('(amend) o commit ' + old + ' foi SUBSTITUÍDO por ' + nid + ' — mesmo pai, ID novo.', 'dim');
      if (pushed) o('atenção: ' + old + ' já estava na nuvem! Agora seu branch divergiu de ' + this.remoteName() + '. Em commits já enviados, prefira git revert.', 'warn');
      S.stats.amends++;
      return;
    }
    if (S.merge) {
      if (S.merge.unresolved.length) return err('erro: não é possível fazer commit porque há arquivos não mesclados.\ndica: corrija-os e use "git add <arquivo>" para marcá-los como resolvidos.\n\t' + S.merge.unresolved.join('\n\t'));
      const bad = Object.keys(S.index).filter(f => (S.index[f] || '').includes('<<<<<<<'));
      if (bad.length) return err('erro: os arquivos ainda têm marcadores de conflito (<<<<<<< ======= >>>>>>>):\n\t' + bad.join('\n\t') + '\ndica: escolha o conteúdo final, ex.: echo "texto final" > ' + bad[0]);
      if (msg === null) msg = "Merge branch '" + S.merge.theirsName + "'" + (S.head.branch ? ' into ' + S.head.branch : '');
    }
    if (msg === null) return err('erro: falta a mensagem do commit.\ndica: no git real abriria um editor; aqui use: git commit -m "sua mensagem"');
    if (!msg.trim()) return err('Abortando o commit devido à mensagem vazia.');
    const H = this.headTree();
    const same = JSON.stringify(sortObj(H)) === JSON.stringify(sortObj(S.index));
    if (same && !S.merge) {
      const c = this.changes();
      if (c.unstaged.length || c.untracked.length) return err('nada adicionado ao commit, mas há alterações/arquivos não rastreados.\ndica: use "git add <arquivo>" (ou "git commit -am" para arquivos já rastreados)');
      return err('nada para commitar, árvore de trabalho limpa');
    }
    const parent = this.headId();
    const parents = S.merge ? [parent, S.merge.theirs] : [parent];
    const id = this.makeCommit(msg, parents, S.index);
    if (S.head.branch) S.branches[S.head.branch] = id; else S.head.detached = id;
    const where = S.head.branch ? S.head.branch : 'HEAD destacado';
    const nfiles = new Set([...Object.keys(H), ...Object.keys(S.index)]); let n = 0; nfiles.forEach(f => { if (H[f] !== S.index[f]) n++; });
    o('[' + where + (parent ? '' : ' (root-commit)') + ' ' + id + '] ' + msg.split('\n')[0], 'ok');
    o(' ' + n + ' arquivo(s) alterado(s)', 'dim');
    S.stats.commits++;
    if (S.merge) { S.stats.merges++; if (S.merge.conflicts.length) { S.stats.conflictsResolved++; o('🎉 Merge concluído com conflito resolvido!', 'ok'); } S.merge = null; }
  };
  function sortObj(o) { const r = {}; Object.keys(o).sort().forEach(k => { r[k] = o[k]; }); return r; }

  G.cLog = function (args, o) {
    const S = this.S; const one = args.includes('--oneline'); const all = args.includes('--all');
    let n = Infinity; const ni = args.findIndex(x => /^-n$|^-\d+$/.test(x));
    if (ni >= 0) n = args[ni] === '-n' ? parseInt(args[ni + 1], 10) : parseInt(args[ni].slice(1), 10);
    const starts = all ? [this.headId(), ...Object.values(S.branches), ...Object.values(S.tracking), ...Object.values(S.tags)] : [this.headId()];
    const set = new Set(); starts.filter(Boolean).forEach(s => this.ancestors(s).forEach(x => set.add(x)));
    if (!set.size) { o("fatal: seu branch atual '" + (S.head.branch || 'HEAD') + "' ainda não tem nenhum commit", 'err'); return false; }
    const list = [...set].map(id => S.commits[id]).sort((a, b) => b.seq - a.seq).slice(0, n);
    list.forEach(c => {
      const d = this.decorations(c.id); const dec = d.length ? ' (' + d.join(', ') + ')' : '';
      if (one) { L2(o, c.id, dec, c.msg.split('\n')[0]); }
      else {
        o('commit ' + c.id + dec, 'commit');
        if (c.parents.length > 1) o('Merge: ' + c.parents.join(' '), 'dim');
        o('Autor: ' + c.author + ' <' + c.author.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + '@exemplo.com>', 'dim');
        o('');
        c.msg.split('\n').forEach(l => o('    ' + l));
        o('');
      }
    });
  };
  function L2(o, id, dec, msg) { o(id + dec + ' ' + msg, 'commit'); }

  G.validName = function (n) { return /^[A-Za-z0-9._\/-]+$/.test(n) && !n.startsWith('-') && !n.endsWith('/') && !n.includes('..'); };

  G.cBranch = function (args, o, err) {
    const S = this.S;
    const flags = args.filter(x => x.startsWith('-')); const pos = args.filter(x => !x.startsWith('-'));
    if (flags.some(f => f === '-d' || f === '-D' || f === '--delete')) {
      const force = flags.includes('-D');
      for (const b of pos) {
        if (!(b in S.branches)) return err("erro: branch '" + b + "' não encontrado.");
        if (S.head.branch === b) return err("erro: não é possível apagar o branch '" + b + "' em que você está.\ndica: mude antes com git switch main");
        if (!force && !this.isAncestor(S.branches[b], this.headId())) return err("erro: o branch '" + b + "' não está totalmente mesclado.\ndica: se tem certeza, use 'git branch -D " + b + "'");
        o('Branch ' + b + ' apagado (era ' + S.branches[b] + ').', 'ok');
        delete S.branches[b]; delete S.upstream[b];
      }
      return;
    }
    if (flags.some(f => f === '-m' || f === '-M')) {
      let from, to; if (pos.length === 1) { from = S.head.branch; to = pos[0]; } else { from = pos[0]; to = pos[1]; }
      if (!from || !(from in S.branches) && S.head.branch !== from) return err('erro: branch para renomear não encontrado');
      if (!this.validName(to)) return err("fatal: '" + to + "' não é um nome de branch válido.");
      if (from in S.branches) { S.branches[to] = S.branches[from]; delete S.branches[from]; }
      if (S.upstream[from]) { S.upstream[to] = S.upstream[from]; delete S.upstream[from]; }
      if (S.head.branch === from) S.head = { branch: to };
      o('Branch renomeado: ' + from + ' → ' + to, 'ok'); return;
    }
    if (!pos.length) {
      const names = keys(S.branches);
      if (S.head.detached) o('* (HEAD destacado em ' + S.head.detached + ')', 'ok');
      if (S.head.branch && !(S.head.branch in S.branches)) o('* ' + S.head.branch + '  (ainda sem commits)', 'ok');
      names.forEach(b => o((b === S.head.branch ? '* ' : '  ') + b + (flags.includes('-v') || flags.includes('-vv') ? '  ' + S.branches[b] + ' ' + S.commits[S.branches[b]].msg.split('\n')[0] : ''), b === S.head.branch ? 'ok' : ''));
      if (flags.includes('-a') || flags.includes('-r')) keys(S.tracking).forEach(b => o('  remotes/' + this.remoteName() + '/' + b, 'err'));
      return;
    }
    const name = pos[0]; const start = pos[1] ? this.resolve(pos[1]) : this.headId();
    if (!this.validName(name)) return err("fatal: '" + name + "' não é um nome de branch válido.");
    if (name in S.branches) return err("fatal: já existe um branch chamado '" + name + "'.");
    if (!start) return err(pos[1] ? "fatal: '" + pos[1] + "' não é um commit válido." : "fatal: não é possível criar o branch: ainda não há commits.\ndica: faça o primeiro commit antes de criar branches.");
    S.branches[name] = start;
    o("Branch '" + name + "' criado em " + start + '. (você continua em ' + (S.head.branch || 'HEAD') + ')', 'ok');
    o('dica: para ir até ele use: git switch ' + name, 'dim');
  };

  G.goTo = function (target, o, err) {
    // target: {branch} | {detached:id}
    const S = this.S;
    if (S.merge) return err('erro: há um merge em andamento. Termine (git commit) ou cancele (git merge --abort) antes.');
    const tid = target.branch ? S.branches[target.branch] : target.detached;
    if (this.isDirty() && tid !== this.headId()) {
      const c = this.changes(); const fs = [...new Set([...c.staged, ...c.unstaged].map(x => x.f))];
      return err('erro: suas alterações locais nos arquivos abaixo seriam sobrescritas:\n\t' + fs.join('\n\t') + '\nFaça commit das alterações ou guarde-as na gaveta com "git stash" antes de trocar de branch.');
    }
    if (tid !== this.headId()) this.checkoutTree(this.treeOf(tid));
    S.head = target.branch ? { branch: target.branch } : { detached: tid };
    return true;
  };

  G.switchBranch = function (name, create, start, o, err, detachOk) {
    const S = this.S;
    if (create) {
      if (!this.validName(name)) return err("fatal: '" + name + "' não é um nome de branch válido.");
      if (name in S.branches) return err("fatal: já existe um branch chamado '" + name + "'.");
      const sid = start ? this.resolve(start) : this.headId();
      if (start && !sid) return err("fatal: '" + start + "' não é um commit válido.");
      if (!sid) { S.head = { branch: name }; o("Mudou para um novo branch '" + name + "'", 'ok'); return; }
      if (this.isDirty() && sid !== this.headId()) return this.goTo({ detached: sid }, o, err);
      S.branches[name] = sid;
      const r = this.goTo({ branch: name }, o, err); if (r !== true) { delete S.branches[name]; return r; }
      if (start && S.remote && start.startsWith(S.remote.name + '/')) { S.upstream[name] = start.slice(S.remote.name.length + 1); }
      o("Mudou para um novo branch '" + name + "'", 'ok'); return;
    }
    if (name in S.branches) {
      if (S.head.branch === name) { o("Já está em '" + name + "'", 'dim'); return; }
      const r = this.goTo({ branch: name }, o, err); if (r !== true) return r;
      o("Mudou para o branch '" + name + "'", 'ok'); return;
    }
    if (S.tracking[name]) {
      S.branches[name] = S.tracking[name];
      const r = this.goTo({ branch: name }, o, err); if (r !== true) { delete S.branches[name]; return r; }
      S.upstream[name] = name;
      o("branch '" + name + "' configurado para rastrear '" + this.remoteName() + '/' + name + "'.", 'dim');
      o("Mudou para um novo branch '" + name + "'", 'ok'); return;
    }
    if (detachOk) {
      const id = this.resolve(name);
      if (id) {
        const r = this.goTo({ detached: id }, o, err); if (r !== true) return r;
        o("Nota: mudando para '" + name + "'.\nVocê está em 'HEAD destacado' (detached HEAD): pode olhar e experimentar, mas commits aqui não pertencem a nenhum branch.\ndica: crie um branch com git switch -c <nome> se quiser manter o trabalho.", 'warn');
        return;
      }
    }
    if (!S.head.branch || true) {
      if (S.head.branch && !(S.head.branch in S.branches) && !Object.keys(S.branches).length)
        return err("fatal: referência inválida: " + name + "\ndica: o repositório ainda não tem commits; faça o primeiro commit antes.");
    }
    return err("fatal: referência inválida: " + name + (detachOk ? '' : "\ndica: para criar o branch use: git switch -c " + name));
  };

  G.cSwitch = function (args, o, err) {
    const c = args.findIndex(x => x === '-c' || x === '--create' || x === '-C');
    if (c >= 0) { const n = args[c + 1]; if (!n) return err('erro: a opção -c precisa de um nome de branch'); return this.switchBranch(n, true, args.filter((x, i) => i !== c && i !== c + 1 && !x.startsWith('-'))[0], o, err); }
    if (args.includes('-')) return err('(simulador) "git switch -" ainda não é suportado; use o nome do branch.');
    const d = args.includes('--detach') || args.includes('-d');
    const n = args.find(x => !x.startsWith('-')); if (!n) return err('fatal: falta o nome do branch\nuso: git switch <branch>  |  git switch -c <novo-branch>');
    return this.switchBranch(n, false, null, o, err, d);
  };

  G.cCheckout = function (args, o, err) {
    const S = this.S;
    const dd = args.indexOf('--');
    if (dd >= 0) return this.cRestore(args.slice(dd + 1), o, err);
    const b = args.findIndex(x => x === '-b' || x === '-B');
    if (b >= 0) { const n = args[b + 1]; if (!n) return err('erro: a opção -b precisa de um nome de branch'); return this.switchBranch(n, true, args.filter((x, i) => i !== b && i !== b + 1 && !x.startsWith('-'))[0], o, err); }
    const n = args.find(x => !x.startsWith('-')); if (!n) return err('uso: git checkout <branch>  |  git checkout -b <novo-branch>');
    if (!(n in S.branches) && !S.tracking[n] && !this.resolve(n) && (n in S.work)) return this.cRestore([n], o, err);
    return this.switchBranch(n, false, null, o, err, true);
  };

  G.cRestore = function (args, o, err) {
    const S = this.S; const staged = args.includes('--staged') || args.includes('-S');
    let src = null; const files = [];
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x.startsWith('--source=')) src = x.slice(9);
      else if (x === '--source' || x === '-s') src = args[++i];
      else if (!x.startsWith('-')) files.push(x);
    }
    if (!files.length) return err('fatal: você precisa especificar o(s) arquivo(s) a restaurar');
    if (src !== null) {
      const sid = this.resolve(src); if (!sid) return err("fatal: revisão inválida '" + src + "'");
      const T = this.treeOf(sid);
      for (const f of files) {
        if (!(f in T)) return err("erro: o arquivo '" + f + "' não existe no commit " + sid);
        S.work[f] = T[f]; if (staged) S.index[f] = T[f];
      }
      S.stats.restoreSource++;
      o('✓ ' + files.join(', ') + ' restaurado(s) na versão do commit ' + sid + ' (' + S.commits[sid].msg.split('\n')[0] + ')', 'ok');
      o('dica: o arquivo voltou para a pasta; faça git add + git commit para guardar essa versão.', 'dim');
      return;
    }
    const H = this.headTree();
    const list = files.includes('.') ? [...new Set([...Object.keys(S.index), ...Object.keys(S.work), ...Object.keys(H)])] : files;
    for (const f of list) {
      if (staged) { if (f in H) S.index[f] = H[f]; else delete S.index[f]; }
      else {
        if (!(f in S.index)) { if (files.includes('.')) continue; return err("erro: o caminho '" + f + "' não é rastreado pelo git"); }
        S.work[f] = S.index[f];
      }
    }
    o(staged ? '✓ removido(s) do stage: ' + files.join(', ') : '✓ alterações descartadas em: ' + files.join(', '), 'ok');
  };

  G.doMerge = function (tid, theirsName, o, err, noff) {
    const S = this.S; const hid = this.headId();
    if (!hid) {
      if (!S.head.branch) return err('fatal: nada para mesclar');
      S.branches[S.head.branch] = tid; this.checkoutTree(this.treeOf(tid));
      o('Atualizando (branch vazio) → ' + tid, 'ok'); return;
    }
    if (tid === hid || this.isAncestor(tid, hid)) { o('Já está atualizado.', 'ok'); return; }
    if (this.isAncestor(hid, tid) && !noff) {
      if (S.head.branch) S.branches[S.head.branch] = tid; else S.head.detached = tid;
      const before = this.treeOf(hid);
      this.checkoutTree(this.treeOf(tid));
      o('Atualizando ' + hid + '..' + tid);
      o('Fast-forward  (avanço rápido: o ponteiro só andou para frente, sem commit de merge)', 'ok');
      const after = this.treeOf(tid); Object.keys(Object.assign({}, before, after)).forEach(f => { if (before[f] !== after[f]) o(' ' + f + ' | alterado', 'dim'); });
      S.stats.ff++; return;
    }
    const base = this.mergeBase(hid, tid);
    const r = merge3(this.treeOf(base), this.treeOf(hid), this.treeOf(tid), 'HEAD', theirsName);
    if (!r.conflicts.length) {
      const isRemote = S.remote && theirsName.startsWith(S.remote.name + '/');
      const msg = "Merge " + (isRemote ? 'remote-tracking branch ' : 'branch ') + "'" + theirsName + "'" + (S.head.branch && S.head.branch !== 'main' ? ' into ' + S.head.branch : '');
      const id = this.makeCommit(msg, [hid, tid], r.tree);
      if (S.head.branch) S.branches[S.head.branch] = id; else S.head.detached = id;
      this.checkoutTree(r.tree);
      o("Merge feito pela estratégia 'ort'.", 'ok');
      o('Commit de merge criado: ' + id + ' (tem 2 pais)', 'dim');
      S.stats.merges++; return;
    }
    // conflito
    const keep = {}; this.untracked().forEach(f => { keep[f] = S.work[f]; });
    const idx = clone(r.tree); r.conflicts.forEach(f => { const ours = this.treeOf(hid)[f]; if (ours === undefined) delete idx[f]; else idx[f] = ours; });
    S.index = idx; S.work = Object.assign(clone(r.tree), keep);
    S.merge = { theirs: tid, theirsName, conflicts: r.conflicts, unresolved: r.conflicts.slice() };
    r.conflicts.forEach(f => o('CONFLITO (conteúdo): conflito de merge em ' + f, 'err'));
    o('O merge automático falhou; corrija os conflitos e depois faça commit do resultado.', 'err');
    o('dica: veja o arquivo com "cat ' + r.conflicts[0] + '", escreva a versão final (ex.: echo "texto" > ' + r.conflicts[0] + '), depois git add e git commit.', 'dim');
  };

  G.cMerge = function (args, o, err) {
    const S = this.S;
    if (args.includes('--abort')) {
      if (!S.merge) return err('fatal: não há merge em andamento para abortar.');
      S.merge = null; this.checkoutTree(this.headTree()); o('Merge cancelado; tudo voltou ao estado anterior.', 'ok'); return;
    }
    if (args.includes('--continue')) return this.cCommit([], o, err);
    if (S.merge) return err('erro: você ainda não concluiu o merge anterior (há conflitos).\ndica: resolva e faça commit, ou use git merge --abort.');
    const n = args.find(x => !x.startsWith('-'));
    if (!n) return err('uso: git merge <branch>');
    const tid = this.resolve(n); if (!tid) return err('merge: ' + n + ' - não é algo que possamos mesclar');
    if (this.isDirty()) return err('erro: suas alterações locais seriam sobrescritas pelo merge.\nFaça commit das alterações antes de mesclar.');
    return this.doMerge(tid, n, o, err, args.includes('--no-ff'));
  };

  G.cRebase = function (args, o, err) {
    const S = this.S;
    if (args.includes('--abort') || args.includes('--continue')) return err('(simulador) neste piloto o rebase é feito em um passo só; não há rebase em andamento.');
    if (args.includes('-i') || args.includes('--interactive')) return err('(simulador) rebase interativo não é suportado no piloto.');
    const n = args.find(x => !x.startsWith('-')); if (!n) return err('uso: git rebase <branch>');
    const up = this.resolve(n); if (!up) return err("fatal: upstream inválido '" + n + "'");
    if (S.merge) return err('erro: há um merge em andamento.');
    if (this.isDirty()) return err('erro: não é possível fazer rebase: você tem alterações não commitadas.\nFaça commit ou descarte-as antes.');
    const hid = this.headId(); if (!hid) return err('fatal: nenhum commit para rebasear');
    if (this.isAncestor(hid, up) || hid === up) {
      if (hid === up) { o('O branch atual ' + (S.head.branch || 'HEAD') + ' está atualizado.', 'ok'); return; }
      if (S.head.branch) S.branches[S.head.branch] = up; else S.head.detached = up;
      this.checkoutTree(this.treeOf(up)); o('Avançou ' + (S.head.branch || 'HEAD') + ' até ' + n + ' (fast-forward).', 'ok'); return;
    }
    if (this.isAncestor(up, hid)) { o('O branch atual ' + (S.head.branch || 'HEAD') + ' já está atualizado em relação a ' + n + '.', 'ok'); return; }
    const base = this.mergeBase(hid, up);
    const chain = []; let c = hid;
    while (c && c !== base) { const cm = S.commits[c]; if (cm.parents.length > 1) return err('(simulador) rebase de histórico com commits de merge não é suportado no piloto.'); chain.push(cm); c = cm.parents[0]; }
    chain.reverse();
    let cur = up; let tree = clone(this.treeOf(up)); const made = [];
    for (const cm of chain) {
      const pt = this.treeOf(cm.parents[0]);
      for (const f of new Set([...Object.keys(pt), ...Object.keys(cm.tree)])) {
        if (pt[f] === cm.tree[f]) continue;
        if (tree[f] !== pt[f] && tree[f] !== cm.tree[f]) {
          return err('CONFLITO ao aplicar "' + cm.msg + '" em ' + f + '.\n(simulador) neste piloto o rebase é cancelado quando há conflito — nada foi alterado.\ndica: use git merge ' + n + ' para praticar resolução de conflitos.');
        }
        if (cm.tree[f] === undefined) delete tree[f]; else tree[f] = cm.tree[f];
      }
      cur = this.makeCommit(cm.msg, [cur], tree, cm.author); made.push([cm.id, cur]);
    }
    if (S.head.branch) S.branches[S.head.branch] = cur; else S.head.detached = cur;
    this.checkoutTree(tree);
    made.forEach(([a, b]) => o('  ' + a + ' → ' + b + '  (commit reaplicado: novo ID!)', 'dim'));
    o('Rebase concluído com sucesso: ' + (S.head.branch || 'HEAD') + ' agora começa a partir de ' + n + '.', 'ok');
    S.stats.rebases++;
  };

  G.cReset = function (args, o, err) {
    const S = this.S; const mode = args.includes('--hard') ? 'hard' : args.includes('--soft') ? 'soft' : 'mixed';
    const pos = args.filter(x => !x.startsWith('-'));
    if (pos.length && !this.resolve(pos[0]) && (pos[0] in S.index || pos[0] in S.work)) return this.cRestore(['--staged', ...pos], o, err);
    const tid = pos.length ? this.resolve(pos[0]) : this.headId();
    if (!tid) return err("fatal: argumento ambíguo '" + (pos[0] || 'HEAD') + "': revisão desconhecida");
    if (S.head.branch) S.branches[S.head.branch] = tid; else S.head.detached = tid;
    S.merge = null;
    S.stats['reset_' + mode]++;
    if (mode === 'mixed') S.index = clone(this.treeOf(tid));
    if (mode === 'hard') { this.checkoutTree(this.treeOf(tid)); o('HEAD agora está em ' + tid + ' ' + S.commits[tid].msg.split('\n')[0], 'ok'); o('atenção: --hard descarta alterações não commitadas!', 'warn'); }
    else o('HEAD agora está em ' + tid + ' (modo --' + mode + ': seus arquivos foram mantidos' + (mode === 'mixed' ? ', fora do stage' : ', no stage') + ')', 'ok');
  };

  G.cTag = function (args, o, err) {
    const S = this.S;
    if (args.includes('-d')) { const n = args.find(x => !x.startsWith('-')); if (!S.tags[n]) return err("erro: tag '" + n + "' não encontrada."); delete S.tags[n]; o("Tag '" + n + "' apagada", 'ok'); return; }
    const pos = []; for (let i = 0; i < args.length; i++) { if (args[i] === '-m') { i++; continue; } if (!args[i].startsWith('-')) pos.push(args[i]); }
    if (!pos.length) { const t = keys(S.tags); if (!t.length) o('(nenhuma tag ainda)', 'dim'); t.forEach(x => o(x)); return; }
    const n = pos[0]; if (!this.validName(n)) return err("fatal: '" + n + "' não é um nome de tag válido.");
    if (S.tags[n]) return err("fatal: a tag '" + n + "' já existe");
    const id = pos[1] ? this.resolve(pos[1]) : this.headId(); if (!id) return err('fatal: não há commit para marcar');
    S.tags[n] = id; o("✓ tag '" + n + "' criada em " + id + '. Lembre: tags não sobem no push comum → git push origin ' + n, 'ok');
  };

  G.cRemote = function (args, o, err) {
    const S = this.S;
    if (!args.length) { if (S.remote) o(S.remote.name); return; }
    if (args[0] === '-v') { if (S.remote) { o(S.remote.name + '\t' + S.remote.url + ' (fetch)'); o(S.remote.name + '\t' + S.remote.url + ' (push)'); } else o('(nenhum remoto configurado)', 'dim'); return; }
    if (args[0] === 'add') {
      const [name, url] = [args[1], args[2]]; if (!name || !url) return err('uso: git remote add <nome> <url>');
      if (S.remote) return err('erro: o remoto ' + S.remote.name + ' já existe. (o simulador suporta apenas um remoto)');
      S.remote = { name, url, branches: {}, tags: {} };
      o('✓ remoto "' + name + '" → ' + url + ' adicionado. A nuvem ☁ está conectada (e vazia).', 'ok'); return;
    }
    if (args[0] === 'remove' || args[0] === 'rm') { if (!S.remote) return err('erro: nenhum remoto'); S.remote = null; S.tracking = {}; S.upstream = {}; o('remoto removido', 'ok'); return; }
    return err('(simulador) suportado: git remote, git remote -v, git remote add <nome> <url>, git remote remove <nome>');
  };

  G.prUrl = function (branch) {
    const S = this.S; const base = S.remote.url.replace(/\.git$/, '');
    return S.provider === 'gitlab' ? base + '/-/merge_requests/new?merge_request[source_branch]=' + branch : base + '/pull/new/' + branch;
  };

  G.cPush = function (args, o, err) {
    const S = this.S;
    if (!S.remote) return err("fatal: nenhum destino de push configurado.\ndica: conecte um remoto: git remote add origin https://github.com/voce/projeto.git");
    const setUp = args.includes('-u') || args.includes('--set-upstream');
    const force = args.includes('-f') || args.includes('--force') || args.includes('--force-with-lease');
    const tagsAll = args.includes('--tags');
    const pos = args.filter(x => !x.startsWith('-'));
    if (pos[0] && pos[0] !== S.remote.name) return err("fatal: '" + pos[0] + "' não parece ser um repositório git remoto (o remoto se chama '" + S.remote.name + "')");
    const url = S.remote.url;
    if (tagsAll) {
      const t = keys(S.tags).filter(x => S.remote.tags[x] !== S.tags[x]);
      if (!t.length) { o('Tudo atualizado (nenhuma tag nova)', 'dim'); return; }
      o('Para ' + url); t.forEach(x => { this.pushObjects(S.tags[x]); S.remote.tags[x] = S.tags[x]; o(' * [nova tag]        ' + x + ' -> ' + x, 'ok'); }); return;
    }
    let br = pos[1];
    if (br && S.tags[br] && !(br in S.branches)) { this.pushObjects(S.tags[br]); S.remote.tags[br] = S.tags[br]; o('Para ' + url); o(' * [nova tag]        ' + br + ' -> ' + br, 'ok'); return; }
    let remoteBr = br;
    if (br && br.includes(':')) { [br, remoteBr] = br.split(':'); }
    if (!br) {
      br = S.head.branch; if (!br) return err('fatal: você não está em nenhum branch (HEAD destacado).');
      if (!S.upstream[br] && !setUp) return err("fatal: o branch atual " + br + " não tem branch upstream.\nPara enviar o branch e defini-lo como upstream, use\n\n    git push --set-upstream " + S.remote.name + ' ' + br + "\n\n(ou a forma curta: git push -u " + S.remote.name + ' ' + br + ')');
      remoteBr = S.upstream[br] || br;
    }
    const lid = S.branches[br];
    if (!lid) return err("erro: src refspec " + br + " não corresponde a nenhum branch local" + (S.head.branch === br ? ' (faça o primeiro commit antes do push)' : ''));
    const rid = S.remote.branches[remoteBr];
    o('Para ' + url);
    if (rid === lid) { o('Tudo atualizado', 'dim'); if (setUp) S.upstream[br] = remoteBr; return; }
    if (rid && !this.isAncestor(rid, lid) && !force) {
      o(' ! [rejeitado]        ' + br + ' -> ' + remoteBr + ' (fetch first)', 'err');
      o("erro: falha ao enviar algumas referências para '" + url + "'", 'err');
      o('dica: o remoto tem commits que você não tem localmente (alguém fez push antes).', 'warn');
      o('dica: rode "git pull" para integrar as mudanças e depois tente o push de novo.', 'warn');
      return false;
    }
    this.pushObjects(lid);
    S.remote.branches[remoteBr] = lid; S.tracking[remoteBr] = lid;
    if (setUp) S.upstream[br] = remoteBr;
    S.stats.pushes++;
    if (!rid) {
      o(' * [novo branch]      ' + br + ' -> ' + remoteBr, 'ok');
      if (remoteBr !== 'main') {
        o('remote:', 'dim');
        o('remote: Para criar um ' + (S.provider === 'gitlab' ? 'merge request' : 'pull request') + " para '" + remoteBr + "', visite:", 'dim');
        o('remote:   ' + this.prUrl(remoteBr), 'dim');
        o('remote:   (no simulador: use o botão "Abrir ' + (S.provider === 'gitlab' ? 'MR' : 'PR') + '" no painel da nuvem ☁)', 'dim');
      }
    } else o('   ' + rid + '..' + lid + (force ? ' (forçado)' : '') + '  ' + br + ' -> ' + remoteBr, 'ok');
    if (setUp) o("branch '" + br + "' configurado para rastrear '" + S.remote.name + '/' + remoteBr + "'.", 'dim');
  };
  G.pushObjects = function () { /* objetos ficam no armazenamento compartilhado */ };

  G.cFetch = function (args, o) {
    const S = this.S;
    if (!S.remote) { o("fatal: 'origin' não parece ser um repositório git\ndica: git remote add origin <url>", 'err'); return false; }
    let any = false;
    keys(S.remote.branches).forEach(b => {
      const n = S.remote.branches[b], old = S.tracking[b];
      if (old !== n) { if (!any) o('Do ' + S.remote.url); any = true; o(old ? '   ' + old + '..' + n + '  ' + b + ' -> ' + S.remote.name + '/' + b : ' * [novo branch]      ' + b + ' -> ' + S.remote.name + '/' + b, 'ok'); }
    });
    keys(S.tracking).forEach(b => { if (!(b in S.remote.branches)) { delete S.tracking[b]; o(' - [apagado]  ' + S.remote.name + '/' + b + ' (não existe mais no remoto)', 'dim'); any = true; } });
    keys(S.remote.branches).forEach(b => { S.tracking[b] = S.remote.branches[b]; });
    keys(S.remote.tags).forEach(t => { if (!S.tags[t]) { S.tags[t] = S.remote.tags[t]; o(' * [nova tag]  ' + t, 'ok'); any = true; } });
    if (!any) o('(nada novo no remoto)', 'dim');
    return true;
  };

  G.cPull = function (args, o, err) {
    const S = this.S;
    if (!S.remote) return err('fatal: nenhum remoto configurado.\ndica: git remote add origin <url>');
    const br = S.head.branch; if (!br) return err('fatal: você não está em um branch.');
    const pos = args.filter(x => !x.startsWith('-'));
    const rb = pos[1] || S.upstream[br] || (S.remote.branches[br] ? br : null);
    if (!rb) return err("Não há informação de rastreamento para o branch atual.\ndica: git pull " + S.remote.name + " <branch>   ou   git branch --set-upstream-to=" + S.remote.name + '/' + br);
    if (this.isDirty()) return err('erro: suas alterações locais seriam sobrescritas pelo pull.\nFaça commit antes de puxar.');
    if (S.merge) return err('erro: há um merge em andamento.');
    this.cFetch([], o);
    const tid = S.tracking[rb]; if (!tid) return err("fatal: não foi encontrada a referência remota '" + rb + "'");
    S.stats.pulls++;
    if (args.includes('--rebase')) return this.cRebase([S.remote.name + '/' + rb], o, err);
    return this.doMerge(tid, S.remote.name + '/' + rb, o, err);
  };

  G.cDiff = function (args, o) {
    const S = this.S; const staged = args.includes('--staged') || args.includes('--cached');
    const A = staged ? this.headTree() : S.index, B = staged ? S.index : S.work;
    let any = false;
    keys(Object.assign({}, A, staged ? B : {})).forEach(f => {
      if (!staged && !(f in A)) return;
      if (A[f] === B[f]) return; any = true;
      o('diff --git a/' + f + ' b/' + f, 'commit');
      (A[f] === undefined ? [] : A[f].split('\n')).forEach(l => o('-' + l, 'err'));
      (B[f] === undefined ? [] : B[f].split('\n')).forEach(l => o('+' + l, 'ok'));
    });
    if (!any) o(staged ? '(nada no stage)' : '(sem diferenças não preparadas — use git diff --staged para ver o que está no stage)', 'dim');
  };

  G.cShow = function (args, o, err) {
    const id = this.resolve(args.find(x => !x.startsWith('-')) || 'HEAD'); if (!id) return err('fatal: revisão inválida');
    const c = this.S.commits[id]; const p = this.treeOf(c.parents[0]);
    o('commit ' + id, 'commit'); o('Autor: ' + c.author, 'dim'); o(''); o('    ' + c.msg); o('');
    keys(Object.assign({}, p, c.tree)).forEach(f => { if (p[f] !== c.tree[f]) o((p[f] === undefined ? 'A ' : c.tree[f] === undefined ? 'D ' : 'M ') + f, 'ok'); });
  };

  /* ---------- stash (gaveta temporária) ---------- */
  G.cStash = function (args, o, err) {
    const S = this.S;
    const sub = args[0] && !args[0].startsWith('-') ? args[0] : 'push';
    const rest = sub === args[0] ? args.slice(1) : args;
    const known = ['push', 'save', 'list', 'show', 'drop', 'clear', 'pop', 'apply'];
    if (!known.includes(sub)) return err("erro: subcomando desconhecido: '" + sub + "'\nuso: git stash [push [-u] [-m msg] | list | show | pop | apply | drop | clear]");
    const label = (i) => 'stash@{' + i + '}';
    const pick = () => {
      const r = rest.find(x => !x.startsWith('-'));
      if (!S.stash.length) { err('Nenhuma entrada de stash encontrada (a gaveta está vazia).'); return null; }
      if (!r) return 0;
      const m = r.match(/^(?:stash@\{(\d+)\}|(\d+))$/);
      const i = m ? +(m[1] || m[2]) : -1;
      if (!S.stash[i]) { err("erro: '" + r + "' não é uma referência de stash válida"); return null; }
      return i;
    };

    if (sub === 'push' || sub === 'save') {
      if (S.merge) return err('erro: há um merge em andamento; termine ou aborte o merge antes de usar o stash.');
      const hid = this.headId();
      if (!hid) return err('Você ainda não tem um commit inicial — o stash precisa de pelo menos um commit.');
      const withU = rest.includes('-u') || rest.includes('--include-untracked');
      let msg = null;
      const mi = rest.findIndex(x => x === '-m' || x === '--message');
      if (mi >= 0) msg = rest[mi + 1] || null;
      else if (sub === 'save') msg = rest.filter(x => !x.startsWith('-')).join(' ') || null;
      const c = this.changes();
      const unt = withU ? c.untracked : [];
      if (!c.staged.length && !c.unstaged.length && !unt.length) {
        o('Nenhuma alteração local para guardar' + (c.untracked.length ? '.\ndica: arquivos novos (não rastreados) só entram com "git stash -u"' : ''), 'warn');
        return;
      }
      const H = this.headTree();
      const files = {}; // arquivo -> conteúdo (null = removido)
      new Set([...Object.keys(H), ...Object.keys(S.index)]).forEach(f => {
        const w = f in S.work ? S.work[f] : null, hv = f in H ? H[f] : null;
        if (w !== hv) files[f] = w;
      });
      const added = Object.keys(S.index).filter(f => !(f in H));
      const untracked = {}; unt.forEach(f => { untracked[f] = S.work[f]; });
      const br = S.head.branch || '(sem branch)';
      const desc = msg ? 'On ' + br + ': ' + msg : 'WIP on ' + br + ': ' + hid + ' ' + S.commits[hid].msg.split('\n')[0];
      S.stash.unshift({ desc, base: hid, branch: br, files, added, untracked });
      const keep = {}; this.untracked().forEach(f => { if (!(f in untracked)) keep[f] = S.work[f]; });
      S.index = clone(H); S.work = Object.assign(clone(H), keep);
      S.stats.stashes++;
      o('Diretório de trabalho e stage salvos: ' + desc, 'ok');
      o('🗄️ ' + (Object.keys(files).length + unt.length) + ' arquivo(s) foram para a gaveta (stash@{0}). A árvore de trabalho está limpa.', 'dim');
      if (c.untracked.length && !withU) o('dica: arquivos não rastreados ficaram na pasta (' + c.untracked.join(', ') + '). Use "git stash -u" para guardá-los também.', 'dim');
      return;
    }

    if (sub === 'list') {
      if (!S.stash.length) { o('(a gaveta está vazia)', 'dim'); return; }
      S.stash.forEach((s, i) => o(label(i) + ': ' + s.desc, i === 0 ? 'commit' : ''));
      return;
    }
    if (sub === 'clear') { S.stash = []; o('🗄️ Gaveta esvaziada (todos os stashes foram apagados).', 'ok'); return; }

    const i = pick(); if (i === null) return false;
    const s = S.stash[i];
    if (sub === 'show') {
      const B = this.treeOf(s.base);
      Object.keys(s.files).sort().forEach(f => o(' ' + f + ' | ' + (s.files[f] === null ? 'removido' : (f in B ? 'modificado' : 'novo')), 'ok'));
      Object.keys(s.untracked).sort().forEach(f => o(' ' + f + ' | não rastreado', 'ok'));
      return;
    }
    if (sub === 'drop') { S.stash.splice(i, 1); o('Descartado ' + label(i) + ' (' + s.desc + ')', 'ok'); return; }

    // pop / apply
    if (S.merge) return err('erro: há um merge em andamento; termine ou aborte o merge antes.');
    const W = S.work, H = this.headTree(), B = this.treeOf(s.base);
    for (const f of Object.keys(s.untracked)) if (f in W && W[f] !== s.untracked[f]) return err('erro: ' + f + ' já existe na pasta; o stash não foi aplicado.');
    const plan = {}, conflicts = [];
    Object.keys(s.files).forEach(f => {
      const sv = s.files[f], bv = f in B ? B[f] : null, cv = f in W ? W[f] : null;
      if (cv === sv) return;
      if (cv === bv) plan[f] = sv;
      else {
        conflicts.push(f);
        plan[f] = '<<<<<<< Atualizado (upstream)\n' + (cv === null ? '(arquivo removido)' : cv) + '\n=======\n' + (sv === null ? '(arquivo removido)' : sv) + '\n>>>>>>> Stash';
      }
    });
    const clash = Object.keys(plan).filter(f => (f in W ? W[f] : null) !== (f in H ? H[f] : null));
    if (clash.length) return err('erro: suas alterações locais nos arquivos abaixo seriam sobrescritas:\n\t' + clash.join('\n\t') + '\nFaça commit (ou stash) delas antes. O stash não foi aplicado.');
    Object.keys(plan).forEach(f => { if (plan[f] === null) delete W[f]; else W[f] = plan[f]; });
    s.added.forEach(f => { if (f in W && !conflicts.includes(f)) S.index[f] = W[f]; });
    Object.keys(s.untracked).forEach(f => { W[f] = s.untracked[f]; });
    S.stats.stashPops++;
    if (conflicts.length) {
      conflicts.forEach(f => o('CONFLITO (conteúdo): conflito ao aplicar o stash em ' + f, 'err'));
      o('O stash foi mantido na gaveta caso você precise dele de novo.', 'warn');
      o('dica: edite o arquivo (cat ' + conflicts[0] + '), escolha a versão final e depois rode "git stash drop".', 'dim');
      return;
    }
    const n = Object.keys(plan).length + Object.keys(s.untracked).length;
    o('✓ ' + n + ' arquivo(s) voltaram da gaveta para a pasta de trabalho' + (s.branch !== S.head.branch ? ' (guardados em ' + s.branch + ', aplicados em ' + (S.head.branch || 'HEAD') + ')' : '') + '.', 'ok');
    if (sub === 'pop') { S.stash.splice(i, 1); o('Descartado refs/' + label(i) + ' (' + s.desc + ')', 'dim'); }
    else o('(apply mantém o stash na gaveta; use "git stash drop" para apagá-lo)', 'dim');
  };

  /* ---------- nuvem: colega, PR/MR ---------- */
  G.colleaguePush = function () {
    const S = this.S; if (!S.remote || !S.remote.branches.main) return { ok: false, msg: 'A nuvem ainda não tem o branch main. Faça "git push -u origin main" primeiro.' };
    const tip = S.remote.branches.main; const t = clone(this.treeOf(tip));
    const names = ['Ana', 'Bruno', 'Carla', 'Diego']; const who = names[S.seq % names.length];
    t['CONTRIBUTORS.md'] = (t['CONTRIBUTORS.md'] ? t['CONTRIBUTORS.md'] + '\n' : '# Contribuidores') + '\n- ' + who;
    const id = this.makeCommit(who + ': atualiza CONTRIBUTORS.md', [tip], t, who);
    S.remote.branches.main = id;
    return { ok: true, msg: who + ' fez push de um commit em main (' + id + '). Seu repositório local ainda não sabe disso — tente git fetch / git pull.' };
  };

  G.openPR = function (from, to) {
    const S = this.S; to = to || 'main';
    if (!S.remote.branches[from] || !S.remote.branches[to]) return { ok: false, msg: 'Branch não encontrado na nuvem.' };
    if (S.prs.some(p => p.from === from && p.status === 'open')) return { ok: false, msg: 'Já existe um pedido aberto para este branch.' };
    const tip = S.remote.branches[from];
    const pr = { id: ++S.prSeq, from, to, status: 'open', title: S.commits[tip].msg.split('\n')[0], kind: S.provider };
    S.prs.push(pr); S.stats.prOpened++;
    return { ok: true, pr };
  };
  G.prInfo = function (pr) {
    const S = this.S; const f = S.remote.branches[pr.from], t = S.remote.branches[pr.to];
    if (!f || !t) return { commits: 0, conflicts: [] };
    const T = this.ancestors(t); const commits = [...this.ancestors(f)].filter(x => !T.has(x)).length;
    const base = this.mergeBase(f, t);
    const r = merge3(this.treeOf(base), this.treeOf(t), this.treeOf(f), pr.to, pr.from);
    return { commits, conflicts: r.conflicts, tree: r.tree, upToDate: commits === 0 };
  };
  G.mergePR = function (id, deleteBranch) {
    const S = this.S; const pr = S.prs.find(p => p.id === id); if (!pr || pr.status !== 'open') return { ok: false, msg: 'Pedido não está aberto.' };
    const info = this.prInfo(pr);
    if (info.conflicts.length) return { ok: false, msg: 'Há conflitos com ' + pr.to + ': resolva localmente (git pull origin ' + pr.to + ' no seu branch, resolva, commit e push).' };
    if (info.upToDate) { pr.status = 'merged'; return { ok: true, msg: 'Nada a mesclar: o branch já está contido em ' + pr.to + '.' }; }
    const t = S.remote.branches[pr.to], f = S.remote.branches[pr.from];
    const msg = pr.kind === 'gitlab' ? "Merge branch '" + pr.from + "' into '" + pr.to + "'\n\nVeja o merge request !" + pr.id : 'Merge pull request #' + pr.id + ' from voce/' + pr.from;
    const mid = this.makeCommit(msg, [t, f], info.tree, 'Você (via ' + (pr.kind === 'gitlab' ? 'GitLab' : 'GitHub') + ')');
    S.remote.branches[pr.to] = mid; pr.status = 'merged'; pr.mergeCommit = mid;
    if (deleteBranch) delete S.remote.branches[pr.from];
    S.stats.prMerged++;
    return { ok: true, msg: (pr.kind === 'gitlab' ? 'MR !' : 'PR #') + pr.id + ' mesclado em ' + pr.to + ' na nuvem. Atualize seu repositório local: git switch ' + pr.to + ' && git pull' };
  };
  G.closePR = function (id) { const pr = this.S.prs.find(p => p.id === id); if (pr) pr.status = 'closed'; };

  window.Git = Git;
})();
