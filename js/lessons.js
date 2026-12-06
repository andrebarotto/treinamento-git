/* Conteúdo das lições. Os blocos de comando têm botão copiar e, quando
   fazem sentido no simulador, botão ▶ para executar no terminal. */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // bloco de comando: C('git init', 'comentário', {run:false})
  function C(cmd, note, opt) {
    opt = opt || {};
    const run = opt.run !== false;
    return `<div class="cmd" data-cmd="${esc(cmd)}"><code><span class="ps">$</span> ${esc(cmd)}</code>` +
      (note ? `<span class="note">${note}</span>` : '') +
      `<div class="cmd-actions">${run ? '<button class="btn-run" title="Executar no terminal do laboratório">▶</button>' : ''}<button class="btn-copy" title="Copiar">Copiar</button></div></div>`;
  }
  const box = (kind, title, html) => `<div class="callout ${kind}"><strong>${title}</strong><div>${html}</div></div>`;

  // helpers de verificação
  const localCommits = (g) => { const s = new Set(); [g.headId(), ...Object.values(g.S.branches)].filter(Boolean).forEach(x => g.ancestors(x).forEach(y => s.add(y))); return [...s].map(id => g.S.commits[id]); };

  const MODULES = [
    {
      id: 'conceitos', icon: '💡', title: 'Conceitos', subtitle: 'O que é Git e como ele pensa',
      html: `
<p class="lead">Git é um <b>sistema de controle de versões</b>: ele guarda fotos (snapshots) do seu projeto ao longo do tempo, para você poder voltar, comparar e trabalhar em paralelo com outras pessoas sem bagunçar nada.</p>
<h3>As três áreas</h3>
<div class="areas-diagram">
  <div class="ad wd"><b>📁 Diretório de trabalho</b><span>onde você edita os arquivos</span></div>
  <div class="ad-arrow">git add →</div>
  <div class="ad st"><b>📋 Stage (índice)</b><span>o que vai entrar no próximo commit</span></div>
  <div class="ad-arrow">git commit →</div>
  <div class="ad rp"><b>🗃️ Repositório</b><span>histórico de commits (.git)</span></div>
</div>
<p>No laboratório ao lado, a faixa <b>Arquivos</b> mostra essas três áreas ao vivo.</p>
<h3>Vocabulário essencial</h3>
<dl class="glossary">
  <dt>Repositório</dt><dd>A pasta do projeto + a pasta oculta <code>.git</code>, onde mora todo o histórico.</dd>
  <dt>Commit</dt><dd>Uma foto do projeto com mensagem, autor e um ID (hash) como <code>a1b2c3d</code>. Cada commit aponta para o commit "pai".</dd>
  <dt>Branch</dt><dd>Só um <b>ponteiro com nome</b> para um commit. Ao commitar, o branch atual anda para frente.</dd>
  <dt>HEAD</dt><dd>"Onde você está agora": normalmente aponta para um branch (ex.: <code>HEAD → main</code>).</dd>
  <dt>Remoto</dt><dd>Uma cópia do repositório em outro lugar (GitHub, GitLab…), normalmente chamada <code>origin</code>. No laboratório ela é a ☁ nuvem.</dd>
</dl>
<h3>Experimente</h3>
<p>Crie um repositório e um arquivo, e veja como o Git o enxerga:</p>
${C('git init', 'cria o repositório (a pasta .git)')}
${C('echo "# Meu projeto" > README.md', 'cria um arquivo')}
${C('git status', 'o arquivo aparece como "não rastreado"')}
${box('tip', 'Dica', 'Use <kbd>↑</kbd> no terminal para repetir comandos e <kbd>Tab</kbd> para completar nomes. Errou? O botão <b>↶ Desfazer</b> volta um passo.')}
`,
      tips: {
        github: `<p><b>GitHub</b> é a plataforma mais popular para hospedar repositórios Git. O Git funciona sem ele — o GitHub adiciona colaboração: pull requests, issues, Actions (CI), páginas etc.</p><ul><li>Crie uma conta em <code>github.com</code> e um repositório pelo botão <b>New</b>.</li><li>Instale a CLI oficial <code>gh</code> para fazer quase tudo pelo terminal.</li></ul>${C('gh auth login', 'autentica a CLI do GitHub', { run: false })}`,
        gitlab: `<p><b>GitLab</b> é uma plataforma completa de DevOps: repositórios, merge requests, CI/CD integrado e pode ser instalado na sua própria empresa (self-hosted).</p><ul><li>Crie uma conta em <code>gitlab.com</code> e um projeto em <b>New project</b>.</li><li>A CLI oficial se chama <code>glab</code>.</li></ul>${C('glab auth login', 'autentica a CLI do GitLab', { run: false })}`
      },
      exercises: [
        { id: 'c1', text: 'Crie um repositório com <code>git init</code>.', check: g => g.S.initialized },
        { id: 'c2', text: 'Crie um arquivo e veja-o como <b>não rastreado</b> (<code>git status</code>).', check: g => g.S.initialized && g.untracked().length > 0 || localCommits(g).length > 0 }
      ]
    },
    {
      id: 'basico', icon: '🚀', title: 'Primeiros passos', subtitle: 'init, clone, add, commit, log',
      html: `
<p class="lead">O ciclo do dia a dia é sempre o mesmo: <b>editar → add → commit</b>. Vamos praticar.</p>
<h3>1. Configure seu nome (uma vez por computador)</h3>
${C('git config --global user.name "Seu Nome"', '', { run: false })}
${C('git config --global user.email "voce@exemplo.com"', 'aparece em cada commit', { run: false })}
<h3>2. Comece um projeto</h3>
<p>Do zero, ou copiando um que já existe na nuvem:</p>
${C('git init', 'novo repositório na pasta atual')}
${C('git clone https://github.com/curso/projeto.git', 'baixa um repositório existente (com todo o histórico)')}
<h3>3. Faça seu primeiro commit</h3>
${C('echo "# Meu projeto" > README.md', 'cria/edita um arquivo')}
${C('git status', 'o que mudou?')}
${C('git add README.md', 'coloca no stage (use "git add ." para tudo)')}
${C('git commit -m "Primeiro commit"', 'grava a foto com uma mensagem')}
${C('git log --oneline', 'histórico resumido')}
${box('info', 'Boas mensagens de commit', 'Escreva no imperativo e diga <i>o que</i> e <i>por quê</i>: "Adiciona validação de e-mail no cadastro" é melhor que "ajustes".')}
<h3>4. Ver e desfazer mudanças</h3>
${C('git diff', 'o que mudou e ainda não está no stage')}
${C('git diff --staged', 'o que vai entrar no próximo commit')}
${C('git restore README.md', 'descarta a edição no arquivo (cuidado!)')}
${C('git restore --staged README.md', 'tira do stage, mantendo a edição')}
${C('git commit -am "Atualiza README"', 'atalho: add de arquivos já rastreados + commit')}
${box('tip', 'Atalhos do simulador', '<code>echo "texto" > arq</code> sobrescreve, <code>echo "texto" >> arq</code> acrescenta uma linha, <code>cat arq</code> mostra, <code>ls</code> lista, <code>rm arq</code> apaga.')}
`,
      tips: {
        github: `<p>Para enviar um projeto local para o GitHub:</p><ol><li>Crie o repositório vazio no site (sem README, para não divergir).</li><li>Conecte e envie:</li></ol>${C('git remote add origin https://github.com/voce/projeto.git')}${C('git push -u origin main')}<p>Ou tudo pela CLI:</p>${C('gh repo create projeto --public --source=. --push', '', { run: false })}<p>Adicione um <code>.gitignore</code> (o GitHub tem modelos prontos por linguagem) para não versionar <code>node_modules</code>, <code>.env</code> etc.</p>`,
        gitlab: `<p>Para enviar um projeto local para o GitLab:</p><ol><li>Crie o projeto em <b>New project → Create blank project</b> desmarcando "Initialize with README".</li><li>Conecte e envie:</li></ol>${C('git remote add origin https://gitlab.com/voce/projeto.git')}${C('git push -u origin main')}<p>Curiosidade: no GitLab você pode criar o projeto <b>só com o push</b> para um caminho novo do seu namespace (push to create).</p>${C('glab repo create projeto --public', '', { run: false })}`
      },
      exercises: [
        { id: 'b1', text: 'Faça seu <b>primeiro commit</b>.', check: g => localCommits(g).length >= 1 },
        { id: 'b2', text: 'Tenha pelo menos <b>3 commits</b> no histórico.', check: g => localCommits(g).length >= 3 },
        { id: 'b3', text: 'Deixe a <b>árvore de trabalho limpa</b> (nada pendente no <code>git status</code>) com pelo menos 1 commit.', check: g => localCommits(g).length >= 1 && !g.isDirty() && !g.untracked().length }
      ]
    },
    {
      id: 'branches', icon: '🌿', title: 'Branches', subtitle: 'branch, switch, checkout, HEAD',
      html: `
<p class="lead">Um branch é uma <b>linha de trabalho independente</b>. Você cria um branch para cada funcionalidade ou correção e só junta na <code>main</code> quando estiver pronto.</p>
${box('info', 'Lembre', 'Branch é só um ponteiro (um nome) para um commit — criar um branch é instantâneo e barato. Observe no grafo: a etiqueta se move a cada commit.')}
<h3>Criar e trocar de branch</h3>
${C('git branch', 'lista os branches (* = atual)')}
${C('git branch feature/login', 'cria um branch (mas continua no atual)')}
${C('git switch feature/login', 'muda para ele (forma moderna)')}
${C('git switch -c feature/menu', 'cria E muda de uma vez')}
${C('git checkout -b feature/menu2', 'equivalente antigo de "switch -c"')}
<h3>Trabalhe no branch</h3>
${C('echo "tela de login" > login.html')}
${C('git add .')}
${C('git commit -m "Cria tela de login"')}
${C('git switch main', 'volte: login.html "some" — ele está só no outro branch!')}
${C('ls')}
<h3>HEAD destacado (detached HEAD)</h3>
<p>Você pode visitar qualquer commit antigo pelo ID. Nesse modo, o HEAD aponta para um commit e não para um branch — ótimo para olhar, ruim para trabalhar.</p>
${C('git switch --detach HEAD~1', 'volta um commit no tempo', { run: true })}
${C('git switch main', 'volta para o branch')}
<h3>Apagar branches</h3>
${C('git branch -d feature/menu', 'apaga se já foi mesclado (-D força)')}
<h3>Stash: a gaveta temporária</h3>
<p>Você está no meio de uma tarefa e precisa trocar de branch às pressas (um bug urgente na <code>main</code>, por exemplo). Se você editou arquivos e não commitou, o Git pode <b>recusar a troca</b>. O <code>git stash</code> guarda essas alterações numa <b>gaveta</b>, deixa a pasta limpa e depois devolve tudo.</p>
<p>Use o botão <b>🗄️ Cenário: stash</b> (no topo do laboratório) e acompanhe a caixa <b>🗄️ Stash</b> na faixa de arquivos:</p>
${C('git switch main', 'recusado: há alterações pendentes!')}
${C('git stash -u', 'guarda tudo na gaveta (-u inclui arquivos novos)')}
${C('git stash list', 'o que tem na gaveta: stash@{0}, stash@{1}…')}
${C('git switch main', 'agora a troca funciona')}
${C('echo "corrigido" > hotfix.txt', 'resolve o problema urgente…')}
${C('git add .')}
${C('git commit -m "Corrige bug urgente"')}
${C('git switch feature/login', 'volta para a tarefa')}
${C('git stash pop', 'devolve as alterações e tira da gaveta')}
<table class="compare"><tr><th>Comando</th><th>O que faz</th></tr>
<tr><td><code>git stash</code></td><td>guarda as alterações em arquivos rastreados</td></tr>
<tr><td><code>git stash -u</code></td><td>guarda também os arquivos novos (não rastreados)</td></tr>
<tr><td><code>git stash -m "descrição"</code></td><td>guarda com um nome, para achar depois</td></tr>
<tr><td><code>git stash pop</code></td><td>aplica o último e tira da gaveta</td></tr>
<tr><td><code>git stash apply</code></td><td>aplica, mas mantém na gaveta</td></tr>
<tr><td><code>git stash drop</code> / <code>clear</code></td><td>apaga o último / apaga todos</td></tr></table>
${box('warn', 'Cuidados com o stash', 'A gaveta é uma <b>pilha</b> (o último a entrar é o primeiro a sair) e existe <b>só na sua máquina</b>: o push não envia stashes. Arquivos novos só entram com <code>-u</code>. Para pausas longas, prefira um commit num branch — é mais seguro.')}
`,
      scenarios: [
        { label: '🗄️ Cenário: stash', desc: 'trabalho pela metade em feature/login e um bug urgente na main', cmds: ['git init', 'echo "# Loja" > README.md', 'git add .', 'git commit -m "Commit inicial"', 'git switch -c feature/login', 'echo "<form>login</form>" > login.html', 'git add .', 'git commit -m "Começa tela de login"', 'echo "<form>login + senha</form>" > login.html', 'echo "ideias soltas" > notas.txt'] }
      ],
      tips: {
        github: `<p><b>Convenções de nomes</b> comuns: <code>feature/…</code>, <code>fix/…</code>, <code>docs/…</code>. No GitHub você pode:</p><ul><li>Criar um branch direto de uma <b>issue</b> (botão "Create a branch" na lateral) — ele já fica ligado à issue.</li><li>Definir o branch padrão em <b>Settings → General → Default branch</b>.</li><li>Ver todos os branches em <b>Code → Branches</b>, com status de PRs.</li></ul>`,
        gitlab: `<p>No GitLab:</p><ul><li>Numa <b>issue</b>, o botão <b>Create merge request</b> cria o branch e o MR de uma vez (nome tipo <code>12-corrige-login</code>).</li><li>Branch padrão em <b>Settings → Repository → Branch defaults</b>.</li><li>Em <b>Code → Branches</b> há filtros por "Stale" e "Active" para limpar branches velhos.</li></ul>`
      },
      exercises: [
        { id: 'r1', text: 'Crie o branch <code>feature/login</code> com <b>um commit</b> que não está na <code>main</code>.', check: g => { const f = g.S.branches['feature/login'], m = g.S.branches.main; return !!f && f !== m && !g.isAncestor(f, m); } },
        { id: 'r2', text: 'Volte para a <code>main</code> (o arquivo do branch deve sumir da pasta).', check: g => g.S.head.branch === 'main' && !!g.S.branches['feature/login'] && g.S.branches['feature/login'] !== g.S.branches.main },
        { id: 'r3', text: 'Tenha <b>3 ou mais branches</b> ao mesmo tempo.', check: g => Object.keys(g.S.branches).length >= 3 },
        { id: 'r4', text: 'Guarde alterações com <code>git stash</code> e recupere-as com <code>git stash pop</code> (use o 🗄️ cenário).', check: g => g.S.stats.stashes > 0 && g.S.stats.stashPops > 0 }
      ]
    },
    {
      id: 'merge', icon: '🔀', title: 'Merge, conflitos e rebase', subtitle: 'juntando linhas de trabalho',
      scenarios: [
        { label: '⚡ Cenário: conflito', desc: 'main e feature editaram a mesma linha do README.md', cmds: ['git init', 'echo "# Loja" > README.md', 'git add .', 'git commit -m "Commit inicial"', 'git switch -c feature/titulo', 'echo "# Loja do Bairro" > README.md', 'git commit -am "Muda título (feature)"', 'git switch main', 'echo "# Loja Online" > README.md', 'git commit -am "Muda título (main)"'] },
        { label: '🧬 Cenário: rebase', desc: 'feature ficou desatualizada em relação à main', cmds: ['git init', 'echo "# App" > README.md', 'git add .', 'git commit -m "Commit inicial"', 'git switch -c feature/busca', 'echo "busca" > busca.js', 'git add .', 'git commit -m "Adiciona busca"', 'echo "filtros" >> busca.js', 'git commit -am "Adiciona filtros na busca"', 'git switch main', 'echo "rodapé" > footer.html', 'git add .', 'git commit -m "Adiciona rodapé"', 'git switch feature/busca'] }
      ],
      html: `
<p class="lead"><b>Merge</b> junta o trabalho de um branch em outro. Há dois jeitos de acontecer — fique de olho no grafo!</p>
<h3>1. Fast-forward (avanço rápido)</h3>
<p>Se a <code>main</code> não andou desde que você criou o branch, o Git só <b>move o ponteiro</b> para frente. Nenhum commit novo.</p>
${C('git switch -c feature/a')}
${C('echo "A" > a.txt')}
${C('git add . ', '')}
${C('git commit -m "Adiciona A"')}
${C('git switch main')}
${C('git merge feature/a', 'fast-forward')}
<h3>2. Commit de merge (3 vias)</h3>
<p>Se os dois lados têm commits novos, o Git cria um <b>commit de merge</b> com <b>dois pais</b> (bolinha vazada no grafo).</p>
${C('git switch -c feature/b')}
${C('echo "B" > b.txt')}
${C('git add .')}
${C('git commit -m "Adiciona B"')}
${C('git switch main')}
${C('echo "C" > c.txt')}
${C('git add .')}
${C('git commit -m "Adiciona C"')}
${C('git merge feature/b', 'cria o commit de merge')}
<h3>3. Conflitos</h3>
<p>Conflito acontece quando os dois lados mudaram <b>a mesma parte do mesmo arquivo</b>. O Git não adivinha: ele marca o arquivo e pede sua decisão. Use o botão <b>⚡ Cenário: conflito</b> acima do terminal e então:</p>
${C('git merge feature/titulo', 'CONFLITO!')}
${C('git status', 'mostra "ambos modificados"')}
${C('cat README.md', 'veja os marcadores')}
<pre class="code">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD
# Loja Online          ← sua versão (main)
=======
# Loja do Bairro       ← versão do outro branch
&gt;&gt;&gt;&gt;&gt;&gt;&gt; feature/titulo</pre>
<p>Escolha o conteúdo final (apague os marcadores), depois add + commit:</p>
${C('echo "# Loja Online do Bairro" > README.md', 'versão resolvida')}
${C('git add README.md', 'marca como resolvido')}
${C('git commit -m "Resolve conflito do título"')}
${C('git merge --abort', 'desistir no meio e voltar ao estado anterior')}
<h3>4. Rebase: histórico em linha reta</h3>
<p><code>git rebase main</code> <b>reaplica</b> os seus commits em cima da ponta da <code>main</code>, como se você tivesse começado o branch agora. O resultado é um histórico linear — mas os commits ganham <b>IDs novos</b>. Use o <b>🧬 Cenário: rebase</b> e veja o branch "pular" para cima:</p>
${C('git rebase main', 'estando no branch feature/busca')}
${C('git switch main')}
${C('git merge feature/busca', 'agora é fast-forward!')}
${box('warn', 'Regra de ouro do rebase', 'Não faça rebase de commits que <b>já foram enviados e outras pessoas usam</b>. Rebase reescreve a história; use em branches seus, locais.')}
<table class="compare"><tr><th></th><th>merge</th><th>rebase</th></tr>
<tr><td>Histórico</td><td>preserva tudo, com "bolhas"</td><td>linear, mais limpo</td></tr>
<tr><td>Reescreve commits?</td><td>não</td><td>sim (IDs novos)</td></tr>
<tr><td>Seguro em branch compartilhado?</td><td>sim</td><td>evite</td></tr></table>
`,
      tips: {
        github: `<p>Ao mesclar um <b>pull request</b>, o GitHub oferece 3 botões:</p><ul><li><b>Create a merge commit</b> – merge normal (2 pais).</li><li><b>Squash and merge</b> – junta todos os commits do PR em um só.</li><li><b>Rebase and merge</b> – reaplica os commits em linha reta.</li></ul><p>Conflitos simples podem ser resolvidos no navegador (botão <b>Resolve conflicts</b>); os complexos, localmente.</p>`,
        gitlab: `<p>No GitLab o método de merge é configurado por projeto em <b>Settings → Merge requests</b>:</p><ul><li><b>Merge commit</b>, <b>Merge commit with semi-linear history</b> ou <b>Fast-forward merge</b>.</li><li>Checkbox <b>Squash commits</b> no próprio MR.</li></ul><p>Conflitos podem ser resolvidos na interface (<b>Resolve conflicts</b>), inclusive com editor inline. O botão <b>Rebase</b> no MR atualiza o branch com a main sem sair do navegador.</p>`
      },
      exercises: [
        { id: 'm1', text: 'Faça um merge <b>fast-forward</b>.', check: g => g.S.stats.ff > 0 },
        { id: 'm2', text: 'Crie um <b>commit de merge</b> (2 pais) no histórico local.', check: g => localCommits(g).some(c => c.parents.length > 1) },
        { id: 'm3', text: 'Resolva um <b>conflito de merge</b> (use o ⚡ cenário).', check: g => g.S.stats.conflictsResolved > 0 },
        { id: 'm4', text: 'Faça um <b>rebase</b> com sucesso (use o 🧬 cenário).', check: g => g.S.stats.rebases > 0 }
      ]
    },
    {
      id: 'remoto', icon: '☁️', title: 'Remoto, PR/MR e tags', subtitle: 'push, pull, fetch, pull request',
      scenarios: [
        { label: '☁ Cenário: projeto na nuvem', desc: 'repositório clonado com histórico', cmds: ['git clone https://github.com/curso/projeto.git'] }
      ],
      html: `
<p class="lead">O remoto (<code>origin</code>) é a cópia do projeto na nuvem — no laboratório, o painel <b>☁ Nuvem</b>. Os comandos de rede são só quatro: <code>clone</code>, <code>push</code>, <code>fetch</code> e <code>pull</code>.</p>
<h3>1. Conectar e enviar (push)</h3>
<p>Partindo de um repositório local com commits:</p>
${C('git remote add origin https://github.com/voce/projeto.git', 'conecta a nuvem')}
${C('git push -u origin main', 'envia a main e passa a rastreá-la (-u)')}
${C('git push', 'depois do -u, basta isso')}
<p>No grafo local aparece a etiqueta <span class="pill remote" style="--c:var(--b-main)">☁ origin/main</span>: é a <b>última posição conhecida</b> da main na nuvem.</p>
<h3>2. Receber (fetch e pull)</h3>
${C('git fetch', 'baixa novidades e atualiza origin/*, sem mexer no seu branch')}
${C('git pull', '= fetch + merge do origin/<branch>')}
${C('git pull --rebase', '= fetch + rebase (histórico linear)')}
${box('tip', 'Simule um colega', 'No painel da nuvem, clique em <b>👥 Colega faz push</b>. Depois tente <code>git push</code>: será <b>rejeitado</b>! Rode <code>git pull</code> e então <code>git push</code> de novo.')}
<h3>3. Pull Request / Merge Request</h3>
<p>Em equipe, ninguém faz push direto na <code>main</code>. O fluxo é:</p>
<ol class="flow">
  <li>Crie um branch e faça commits.</li>
  <li>Envie o branch para a nuvem.</li>
  <li>Abra um <b>Pull Request</b> (GitHub) ou <b>Merge Request</b> (GitLab): um pedido para juntar seu branch na main, com revisão de código e testes automáticos (CI).</li>
  <li>Após aprovação, o merge acontece <b>na nuvem</b>.</li>
  <li>Atualize sua main local com <code>git pull</code>.</li>
</ol>
${C('git switch -c feature/contato')}
${C('echo "contato" > contato.html')}
${C('git add .')}
${C('git commit -m "Adiciona página de contato"')}
${C('git push -u origin feature/contato', 'depois clique em "Abrir PR/MR" na nuvem ☁')}
${C('git switch main', 'após o merge do PR/MR na nuvem…')}
${C('git pull', '…traga o resultado para sua máquina')}
${C('git branch -d feature/contato', 'limpe o branch local')}
<h3>4. Tags e versões</h3>
<p>Tags marcam versões (releases) num commit específico. Use <a href="https://semver.org/lang/pt-BR/" target="_blank" rel="noopener">versionamento semântico</a>: <code>vMAIOR.MENOR.CORREÇÃO</code>.</p>
${C('git tag v1.0.0', 'marca o commit atual')}
${C('git tag -a v1.1.0 -m "Versão 1.1"', 'tag anotada (com mensagem)')}
${C('git tag', 'lista as tags')}
${C('git push origin v1.0.0', 'tags NÃO sobem com o push comum')}
${C('git push --tags', 'envia todas as tags')}
`,
      tips: {
        github: `<h4>Pull Request (PR)</h4><ul><li>Depois do push, o GitHub mostra o botão <b>Compare &amp; pull request</b>.</li><li>Peça revisão em <b>Reviewers</b>; revisores podem <i>Approve</i> ou <i>Request changes</i>.</li><li>Escreva <code>Closes #12</code> na descrição para fechar a issue 12 no merge.</li><li>Use <b>Draft pull request</b> para trabalho em andamento.</li></ul>${C('gh pr create --fill', 'abre o PR pela CLI', { run: false })}${C('gh pr checkout 42', 'baixa o PR de alguém para testar', { run: false })}${C('gh pr merge --squash --delete-branch', '', { run: false })}<h4>CI com GitHub Actions</h4><p>Arquivos em <code>.github/workflows/*.yml</code> rodam testes a cada push/PR; o resultado aparece como <b>checks</b> no PR.</p><pre class="code">on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci &amp;&amp; npm test</pre><h4>Proteção de branch</h4><p><b>Settings → Branches/Rules → Add rule</b> para a <code>main</code>: exigir PR, aprovações mínimas, checks passando e bloquear <i>force push</i>. Arquivo <code>CODEOWNERS</code> define revisores automáticos.</p><h4>Releases</h4><p>Em <b>Releases → Draft a new release</b>, escolha uma tag e o GitHub gera notas automáticas.</p>`,
        gitlab: `<h4>Merge Request (MR)</h4><ul><li>É o mesmo conceito do PR, com outro nome. Depois do push, o terminal mostra o link para criar o MR.</li><li>Defina <b>Assignee</b> e <b>Reviewers</b>; a aprovação é pelo botão <b>Approve</b>.</li><li>Escreva <code>Closes #12</code> para fechar a issue no merge.</li><li>Marque como <b>Draft</b> (prefixo <code>Draft:</code> no título) enquanto não estiver pronto.</li><li>Dica: dá para criar o MR no próprio push:</li></ul>${C('git push -o merge_request.create -o merge_request.target=main', 'push options do GitLab', { run: false })}${C('glab mr create --fill', 'abre o MR pela CLI', { run: false })}${C('glab mr merge --squash', '', { run: false })}<h4>CI/CD com GitLab CI</h4><p>Um único arquivo <code>.gitlab-ci.yml</code> na raiz define o <b>pipeline</b>; o resultado aparece no MR.</p><pre class="code">stages: [test]
test:
  stage: test
  image: node:20
  script:
    - npm ci
    - npm test</pre><h4>Branches protegidos</h4><p><b>Settings → Repository → Protected branches</b>: escolha quem pode fazer push/merge na <code>main</code>. Em <b>Settings → Merge requests</b>: "Pipelines must succeed" e regras de aprovação (<b>Approval rules</b>). Arquivo <code>CODEOWNERS</code> também é suportado.</p><h4>Releases</h4><p>Em <b>Deploy → Releases</b>, crie uma release a partir de uma tag.</p>`
      },
      exercises: [
        { id: 'p1', text: 'Envie a <code>main</code> para a nuvem (<code>git push -u origin main</code>).', check: g => !!(g.S.remote && g.S.remote.branches.main) && g.S.stats.pushes > 0 },
        { id: 'p2', text: 'Envie um branch de funcionalidade e <b>abra um PR/MR</b> no painel da nuvem.', check: g => g.S.stats.prOpened > 0 },
        { id: 'p3', text: 'Faça o <b>merge do PR/MR</b> na nuvem.', check: g => g.S.stats.prMerged > 0 },
        { id: 'p4', text: 'Traga o merge para a <code>main</code> local com <code>git pull</code>.', check: g => g.S.stats.prMerged > 0 && g.S.prs.some(p => p.mergeCommit && g.S.branches.main && g.isAncestor(p.mergeCommit, g.S.branches.main)) },
        { id: 'p5', text: 'Crie a tag <code>v1.0.0</code> e envie-a para a nuvem.', check: g => !!(g.S.remote && g.S.remote.tags['v1.0.0']) },
        { id: 'p6', text: 'Tenha um push <b>rejeitado</b> por causa de um colega e resolva com <code>git pull</code> + <code>git push</code>.', check: g => g.S.stats.pulls > 0 && g.S.remote && g.S.remote.branches.main && g.S.commits[g.S.remote.branches.main] && localCommits(g).some(c => c.author !== 'Você' && /CONTRIBUTORS/.test(c.msg)) && g.S.branches.main === g.S.remote.branches.main && g.S.commits[g.S.branches.main].parents.length > 1 }
      ]
    }
    ,
    {
      id: 'desfazer', icon: '🩹', title: 'Desfazendo erros', subtitle: 'amend, reset, revert, reflog, restore',
      scenarios: [
        { label: '🩹 Cenário: erros para consertar', desc: 'um commit com senha já enviado à nuvem e um commit local com mensagem errada', cmds: ['git init', 'echo "# Site" > README.md', 'git add .', 'git commit -m "Commit inicial"', 'echo "<h1>Home</h1>" > index.html', 'git add .', 'git commit -m "Adiciona home"', 'echo "senha=123456" > config.txt', 'git add .', 'git commit -m "Adiciona configuração"', 'git remote add origin https://github.com/voce/site.git', 'git push -u origin main', 'echo "<p>Sobre nós</p>" > sobre.html', 'git add .', 'git commit -m "Adciona pagina sobre"'] }
      ],
      html: `
<p class="lead">Todo mundo erra no Git — a boa notícia é que <b>quase tudo tem volta</b>. O segredo é saber qual ferramenta usar em cada situação. Use o <b>🩹 Cenário</b> acima do terminal e acompanhe o <b>🗣️ narrador</b> e o grafo.</p>

<h3>Qual comando eu uso?</h3>
<table class="compare">
<tr><th>Situação</th><th>Comando</th></tr>
<tr><td>Editei um arquivo e quero jogar a edição fora</td><td><code>git restore arquivo</code></td></tr>
<tr><td>Coloquei no stage sem querer</td><td><code>git restore --staged arquivo</code></td></tr>
<tr><td>Errei a mensagem do último commit / esqueci um arquivo</td><td><code>git commit --amend</code></td></tr>
<tr><td>Quero desfazer o último commit, mas manter as alterações</td><td><code>git reset --soft HEAD~1</code></td></tr>
<tr><td>Quero jogar fora o último commit de vez</td><td><code>git reset --hard HEAD~1</code></td></tr>
<tr><td>O commit errado <b>já foi enviado</b> (push)</td><td><code>git revert &lt;id&gt;</code></td></tr>
<tr><td>Quero a versão antiga de um arquivo</td><td><code>git restore --source=&lt;id&gt; arquivo</code></td></tr>
<tr><td>"Perdi" um commit (reset, rebase, amend…)</td><td><code>git reflog</code> + <code>git reset --hard HEAD@{n}</code></td></tr>
<tr><td>Quero apagar arquivos novos não rastreados</td><td><code>git clean -n</code> (ver) / <code>-f</code> (apagar)</td></tr>
</table>
${box('warn', 'A regra de ouro', 'Commit <b>só na sua máquina</b>: pode reescrever (amend, reset). Commit <b>já enviado</b> para a nuvem: <b>não reescreva</b> — use <code>git revert</code>, que cria um commit novo desfazendo o antigo. Reescrever o que outras pessoas já baixaram causa confusão para toda a equipe.')}

<h3>1. Corrigir o último commit: --amend</h3>
<p>No cenário, o último commit tem um erro de digitação ("Adciona"). Ele ainda não foi enviado, então podemos corrigi-lo:</p>
${C('git commit --amend -m "Adiciona página sobre"', 'troca a mensagem do último commit')}
<p>Esqueceu um arquivo? Adicione e use <code>--no-edit</code> para manter a mensagem:</p>
${C('echo "Contato: oi@site.com" >> sobre.html')}
${C('git add sobre.html')}
${C('git commit --amend --no-edit', 'inclui no último commit, mesma mensagem')}
${box('info', 'Repare no grafo', 'O amend não "edita" o commit: ele cria um <b>novo</b> (ID novo) e o antigo fica órfão. Clique em <b>👻 órfãos</b> no grafo para ver os fantasmas.')}

<h3>2. Voltar no tempo: reset</h3>
<p><code>git reset</code> move o ponteiro do branch para trás. O que acontece com seus arquivos depende do modo:</p>
<table class="compare">
<tr><th>Modo</th><th>Branch</th><th>Stage</th><th>Pasta de trabalho</th></tr>
<tr><td><code>--soft</code></td><td>volta</td><td>mantém (tudo fica pronto para commit)</td><td>mantém</td></tr>
<tr><td><code>--mixed</code> (padrão)</td><td>volta</td><td>esvazia</td><td>mantém</td></tr>
<tr><td><code>--hard</code> ⚠️</td><td>volta</td><td>esvazia</td><td><b>descarta tudo</b></td></tr>
</table>
${C('git reset --soft HEAD~1', 'desfaz o commit, mantém as mudanças no stage')}
${C('git status', 'veja: tudo pronto para um novo commit')}
${C('git commit -m "Adiciona página sobre com contato"')}
${C('git reset --hard HEAD~1', '⚠️ joga fora o último commit e as mudanças')}
<p><code>HEAD~1</code> é "o pai do commit atual"; <code>HEAD~2</code>, o avô, e assim por diante. Você também pode usar o ID: <code>git reset --hard a1b2c3d</code>.</p>

<h3>3. Desfazer algo que já está na nuvem: revert</h3>
<p>No cenário, o commit "Adiciona configuração" colocou uma senha no repositório — e <b>já foi enviado</b>. Em vez de apagar a história, criamos um commit que faz o contrário:</p>
${C('git log --oneline', 'ache o ID do commit "Adiciona configuração"')}
${C('git revert HEAD~1', 'ou use o ID: git revert a1b2c3d')}
${C('git push', 'envia a correção normalmente — sem forçar nada')}
${box('warn', 'Senha vazada é senha vazada', 'O revert tira o arquivo das próximas versões, mas a senha <b>continua no histórico</b>. Se um segredo foi enviado para a nuvem, <b>troque a senha/token imediatamente</b>. Ferramentas como <i>git filter-repo</i> limpam o histórico, mas trocar o segredo é obrigatório.')}

<h3>4. A rede de segurança: reflog</h3>
<p>O Git anota cada movimento do HEAD no <b>reflog</b> (só na sua máquina). Por isso um commit "perdido" num <code>reset --hard</code>, <code>amend</code> ou <code>rebase</code> quase sempre pode ser recuperado:</p>
${C('echo "trabalho importante" > importante.txt')}
${C('git add .')}
${C('git commit -m "Trabalho importante"')}
${C('git reset --hard HEAD~1', 'oops! "perdemos" esse commit — ative 👻 órfãos para vê-lo')}
${C('git reflog', 'a lista de onde o HEAD já esteve')}
${C('git reset --hard HEAD@{1}', 'volta para onde estávamos antes do reset')}
<p>Outra forma de resgatar, sem mexer no branch atual, é criar um branch no commit perdido:</p>
${C('git branch resgate a1b2c3d', 'troque pelo ID que aparece no reflog', { run: false })}

<h3>5. Recuperar a versão antiga de um arquivo</h3>
${C('echo "texto ruim" > README.md')}
${C('git commit -am "Estraga o README"')}
${C('git restore --source=HEAD~1 README.md', 'pega o README de um commit antes')}
${C('git commit -am "Restaura README"')}

<h3>6. Limpar arquivos não rastreados</h3>
${C('touch lixo.tmp')}
${C('git clean -n', 'mostra o que SERIA apagado (sempre rode antes!)')}
${C('git clean -f', 'apaga de verdade — sem volta pelo Git')}
`,
      tips: {
        github: `<h4>Desfazendo pela interface</h4><ul><li>Num PR já mesclado, o botão <b>Revert</b> cria automaticamente um novo PR que desfaz o merge.</li><li>Errou no último commit de um branch seu, ainda sem revisão? Use <code>git commit --amend</code> e depois <code>git push --force-with-lease</code> (só em branch <b>seu</b>, nunca na main).</li><li>A proteção de branch (<b>Rulesets → Block force pushes</b>) impede que alguém reescreva a <code>main</code> por engano.</li></ul>
<h4>Segredo vazado</h4><p>O GitHub tem <b>Secret scanning</b> e <b>Push protection</b>: ele detecta tokens conhecidos e pode <b>bloquear o push</b> antes que o segredo chegue ao repositório. Ative em <b>Settings → Code security</b>. Se vazou, revogue o token e veja a documentação <a href="https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository" target="_blank" rel="noopener">Removing sensitive data</a>.</p>
${C('gh pr revert 42', 'ou: botão Revert no PR mesclado', { run: false })}`,
        gitlab: `<h4>Desfazendo pela interface</h4><ul><li>Num MR mesclado ou num commit, o botão <b>Revert</b> cria o commit de reversão (e pode abrir um novo MR).</li><li>Também há o botão <b>Cherry-pick</b> para copiar um commit para outro branch.</li><li>Em <b>Protected branches</b>, deixe <b>Allowed to force push</b> desligado para a <code>main</code>.</li></ul>
<h4>Segredo vazado</h4><p>O GitLab tem <b>Secret Detection</b> no pipeline e <b>Secret push protection</b>, que bloqueia pushes com segredos conhecidos. Se vazou, revogue o token e siga <a href="https://docs.gitlab.com/user/project/repository/repository_size/" target="_blank" rel="noopener">como remover arquivos do histórico</a>.</p>
<p>Use <code>git push --force-with-lease</code> só em branches seus, depois de um amend ou rebase.</p>`
      },
      exercises: [
        { id: 'u1', text: 'Corrija a mensagem de um commit com <code>git commit --amend</code>.', check: g => g.S.stats.amends > 0 },
        { id: 'u2', text: 'Desfaça um commit mantendo as alterações com <code>git reset --soft</code>.', check: g => g.S.stats.reset_soft > 0 },
        { id: 'u3', text: 'Desfaça um commit já enviado com <code>git revert</code>.', check: g => g.S.stats.reverts > 0 },
        { id: 'u4', text: '<b>Resgate</b> um commit órfão usando o <code>git reflog</code>.', check: g => g.S.stats.rescues > 0 },
        { id: 'u5', text: 'Recupere a versão antiga de um arquivo com <code>git restore --source</code>.', check: g => g.S.stats.restoreSource > 0 }
      ]
    }
    ,
    {
      id: 'mundo-real', icon: '🌍', title: 'Do simulador ao mundo real', subtitle: 'instalar, autenticar, primeiro repositório',
      html: `
<p class="lead">Até aqui tudo foi simulado. Agora vamos levar o que você aprendeu para o <b>seu computador</b> e para uma conta de verdade no GitHub ou GitLab. Os comandos desta página são para o <b>terminal real</b> (no Windows: <i>Git Bash</i> ou <i>PowerShell</i>) — use o botão <b>Copiar</b>.</p>
${box('info', 'Os exercícios deste módulo', 'Como acontecem fora do site, você mesmo marca cada passo como feito, clicando nele.')}

<h3>1. Instale o Git</h3>
<div class="os-grid">
  <div class="os-card"><h4>🪟 Windows</h4>
    <p>Baixe o instalador oficial <b>Git for Windows</b> em <a href="https://git-scm.com/downloads/win" target="_blank" rel="noopener">git-scm.com/downloads/win</a> e avance com as opções padrão. Ele já traz o <b>Git Bash</b> e o <b>Git Credential Manager</b> (que guarda seu login com segurança).</p>
    <p>Ou, pelo PowerShell, com o gerenciador de pacotes do Windows:</p>
    ${C('winget install --id Git.Git -e --source winget', '', { run: false })}
  </div>
  <div class="os-card"><h4>🍎 macOS</h4>
    <p>O jeito mais simples é instalar as ferramentas de linha de comando da Apple:</p>
    ${C('xcode-select --install', '', { run: false })}
    <p>Ou com o <a href="https://brew.sh/pt-br/" target="_blank" rel="noopener">Homebrew</a>, para ter a versão mais recente:</p>
    ${C('brew install git', '', { run: false })}
  </div>
  <div class="os-card"><h4>🐧 Linux</h4>
    <p>Use o gerenciador de pacotes da sua distribuição:</p>
    ${C('sudo apt update && sudo apt install git', 'Ubuntu / Debian', { run: false })}
    ${C('sudo dnf install git', 'Fedora', { run: false })}
    ${C('sudo pacman -S git', 'Arch', { run: false })}
  </div>
</div>
<p>Confira se deu certo (feche e abra o terminal antes):</p>
${C('git --version', 'deve mostrar algo como "git version 2.x"')}

<h3>2. Configure o Git (uma vez por computador)</h3>
${C('git config --global user.name "Seu Nome"', 'aparece em todos os seus commits', { run: false })}
${C('git config --global user.email "voce@exemplo.com"', 'use o mesmo e-mail da sua conta', { run: false })}
${C('git config --global init.defaultBranch main', 'novos repositórios começam em "main"', { run: false })}
${C('git config --global core.editor "code --wait"', 'opcional: usa o VS Code como editor', { run: false })}
${C('git config --list', 'mostra tudo o que está configurado', { run: false })}
${box('tip', 'Windows e quebras de linha', 'O instalador já configura <code>core.autocrlf=true</code>, que converte as quebras de linha entre Windows e Linux/macOS automaticamente. Normalmente você não precisa mexer nisso.')}

<h3>3. Crie sua conta</h3>
<p>Crie uma conta gratuita em <a href="https://github.com/signup" target="_blank" rel="noopener">github.com</a> ou <a href="https://gitlab.com/users/sign_up" target="_blank" rel="noopener">gitlab.com</a>. <b>Ative a autenticação em dois fatores (2FA)</b> logo no início: as duas plataformas incentivam (e o GitHub exige de quem contribui com código).</p>

<h3>4. Autentique o Git na plataforma</h3>
<p>Desde 2021 <b>não se usa mais a senha da conta</b> para <code>push</code>/<code>pull</code>. Há três caminhos — escolha um:</p>
<table class="compare"><tr><th>Caminho</th><th>Como funciona</th><th>Indicado para</th></tr>
<tr><td><b>CLI oficial</b> (<code>gh</code> / <code>glab</code>)</td><td>abre o navegador, você confirma e pronto</td><td>quem está começando ✅</td></tr>
<tr><td><b>HTTPS + gerenciador de credenciais</b></td><td>no primeiro push abre uma janela de login; o Windows guarda o acesso</td><td>Windows com Git for Windows</td></tr>
<tr><td><b>Chave SSH</b></td><td>um par de chaves no seu computador; a pública vai para a sua conta</td><td>uso diário, vários computadores</td></tr></table>
<p><b>Criando uma chave SSH</b> (funciona igual no GitHub e no GitLab):</p>
${C('ssh-keygen -t ed25519 -C "voce@exemplo.com"', 'aperte Enter para aceitar o local padrão', { run: false })}
${C('cat ~/.ssh/id_ed25519.pub', 'mostra a chave PÚBLICA — é ela que você copia', { run: false })}
${box('warn', 'Nunca compartilhe a chave privada', 'Copie apenas o arquivo <code>.pub</code>. O arquivo sem extensão (<code>id_ed25519</code>) é a chave privada e nunca sai do seu computador. O mesmo vale para tokens: trate como senha.')}
<p>Cole a chave pública na sua conta (veja a aba GitHub/GitLab abaixo) e teste a conexão — os comandos de teste estão nas dicas de cada plataforma.</p>

<h3>5. Seu primeiro repositório de verdade</h3>
<p><b>Caminho A — começar pela nuvem:</b> crie o repositório no site (marque "Add a README") e clone:</p>
${C('git clone https://github.com/SEU-USUARIO/meu-projeto.git', 'troque pelo endereço do seu repositório', { run: false })}
${C('cd meu-projeto', '', { run: false })}
<p><b>Caminho B — enviar uma pasta que você já tem:</b> crie o repositório <b>vazio</b> no site (sem README) e:</p>
${C('git init', '', { run: false })}
${C('git add .', '', { run: false })}
${C('git commit -m "Primeiro commit"', '', { run: false })}
${C('git remote add origin https://github.com/SEU-USUARIO/meu-projeto.git', '', { run: false })}
${C('git push -u origin main', '', { run: false })}
<p>Depois disso, o dia a dia é exatamente o que você praticou: <code>add</code> → <code>commit</code> → <code>push</code>, branches e PR/MR.</p>
${box('tip', '.gitignore', 'Crie um arquivo <code>.gitignore</code> com o que <b>não</b> deve ir para o repositório: <code>node_modules/</code>, <code>.env</code>, arquivos de build, senhas. Modelos prontos por linguagem: <a href="https://github.com/github/gitignore" target="_blank" rel="noopener">github.com/github/gitignore</a>.')}

<h3>6. Ferramentas visuais (opcional)</h3>
<ul>
  <li><b>VS Code</b> — tem Git integrado (aba <i>Source Control</i>), com diff visual e resolução de conflitos.</li>
  <li><a href="https://desktop.github.com/" target="_blank" rel="noopener"><b>GitHub Desktop</b></a> — aplicativo gráfico simples, ótimo para começar.</li>
</ul>

<h3>📚 Referências</h3>
<ul class="refs">
  <li><a href="https://git-scm.com/downloads" target="_blank" rel="noopener">git-scm.com/downloads</a> — download oficial do Git (Windows, macOS, Linux)</li>
  <li><a href="https://git-scm.com/book/pt-br/v2/Primeiros-Passos-Instalando-o-Git" target="_blank" rel="noopener">Pro Git — Instalando o Git</a> — capítulo de instalação do livro oficial, em português</li>
  <li><a href="https://git-scm.com/book/pt-br/v2" target="_blank" rel="noopener">Pro Git (livro completo, grátis, em português)</a></li>
  <li><a href="https://docs.github.com/pt/get-started/git-basics/set-up-git" target="_blank" rel="noopener">GitHub Docs — Configurar o Git</a></li>
  <li><a href="https://docs.gitlab.com/topics/git/how_to_install_git/" target="_blank" rel="noopener">GitLab Docs — Instalar o Git</a></li>
  <li><a href="https://github.com/git-ecosystem/git-credential-manager" target="_blank" rel="noopener">Git Credential Manager</a> — guarda seu login com segurança</li>
  <li><a href="https://cli.github.com/" target="_blank" rel="noopener">GitHub CLI (gh)</a> · <a href="https://gitlab.com/gitlab-org/cli" target="_blank" rel="noopener">GitLab CLI (glab)</a></li>
</ul>
`,
      tips: {
        github: `<h4>Autenticar com a CLI (mais fácil)</h4><p>Instale a <a href="https://cli.github.com/" target="_blank" rel="noopener">GitHub CLI</a> e rode:</p>${C('winget install --id GitHub.cli', 'Windows (macOS: brew install gh)', { run: false })}${C('gh auth login', 'escolha GitHub.com → HTTPS → Login with a web browser', { run: false })}${C('gh auth status', 'confere se está logado', { run: false })}<p>A CLI também configura o Git para usar esse login no <code>push</code>.</p>
<h4>Chave SSH</h4><p>Em <b>Settings → SSH and GPG keys → New SSH key</b>, cole o conteúdo do <code>.pub</code>. Teste:</p>${C('ssh -T git@github.com', 'resposta esperada: "Hi SEU-USUARIO! You\'ve successfully authenticated…"', { run: false })}<p>Com SSH, o endereço do remoto muda para <code>git@github.com:SEU-USUARIO/projeto.git</code>.</p>
<h4>Token de acesso (HTTPS)</h4><p>Em <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b>, gere um token com acesso só aos repositórios necessários e use-o no lugar da senha quando o Git pedir. <a href="https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens" target="_blank" rel="noopener">Documentação</a>.</p>
<h4>Criar o repositório</h4><p>Botão <b>+ → New repository</b> no canto superior direito, ou pela CLI:</p>${C('gh repo create meu-projeto --public --clone', '', { run: false })}<p>Docs: <a href="https://docs.github.com/pt/authentication/connecting-to-github-with-ssh" target="_blank" rel="noopener">conectar com SSH</a>.</p>`,
        gitlab: `<h4>Autenticar com a CLI (mais fácil)</h4><p>Instale a <a href="https://gitlab.com/gitlab-org/cli" target="_blank" rel="noopener">GitLab CLI</a> e rode:</p>${C('winget install --id GLab.GLab', 'Windows (macOS: brew install glab)', { run: false })}${C('glab auth login', 'escolha gitlab.com (ou o endereço da sua empresa) e entre pelo navegador', { run: false })}${C('glab auth status', 'confere se está logado', { run: false })}
<h4>Chave SSH</h4><p>Em <b>Avatar → Preferences → SSH Keys → Add new key</b>, cole o conteúdo do <code>.pub</code>. Teste:</p>${C('ssh -T git@gitlab.com', 'resposta esperada: "Welcome to GitLab, @SEU-USUARIO!"', { run: false })}<p>Com SSH, o endereço fica <code>git@gitlab.com:SEU-USUARIO/projeto.git</code>.</p>
<h4>Token de acesso (HTTPS)</h4><p>Em <b>Avatar → Preferences → Access tokens → Add new token</b>, marque os escopos <code>read_repository</code> e <code>write_repository</code>, defina uma data de expiração e use o token no lugar da senha. <a href="https://docs.gitlab.com/user/profile/personal_access_tokens/" target="_blank" rel="noopener">Documentação</a>.</p>
<h4>GitLab da empresa (self-hosted)</h4><p>Muitas empresas têm o próprio GitLab (ex.: <code>gitlab.suaempresa.com.br</code>). Tudo funciona igual — só troque <code>gitlab.com</code> pelo endereço da empresa nos comandos e no <code>glab auth login</code>.</p>
<h4>Criar o projeto</h4><p><b>New project → Create blank project</b>, ou pela CLI:</p>${C('glab repo create meu-projeto --public', '', { run: false })}<p>Docs: <a href="https://docs.gitlab.com/user/ssh/" target="_blank" rel="noopener">usar chaves SSH com o GitLab</a>.</p>`
      },
      exercises: [
        { id: 'w1', manual: true, text: 'Instalei o Git e o <code>git --version</code> funcionou no meu terminal.' },
        { id: 'w2', manual: true, text: 'Configurei <code>user.name</code> e <code>user.email</code>.' },
        { id: 'w3', manual: true, text: 'Criei minha conta no GitHub ou GitLab e ativei a autenticação em dois fatores.' },
        { id: 'w4', manual: true, text: 'Autentiquei o Git (CLI, gerenciador de credenciais ou chave SSH).' },
        { id: 'w5', manual: true, text: 'Fiz meu primeiro <code>git push</code> para um repositório de verdade. 🎉' }
      ]
    }
  ];

  window.LESSONS = MODULES;
})();
