# Git na Prática (piloto)

Site didático de Git em português: lições, comandos copiáveis, grafo animado e um terminal Git simulado com uma "nuvem" (remoto) e PR/MR.

## Como abrir
Dê dois cliques em `index.html`. O site não usa servidor, banco de dados nem internet.
O progresso fica salvo no `localStorage` do navegador.

## Estrutura
- `index.html` — layout (barra lateral, lição, laboratório)
- `css/style.css` — visual (layout e componentes)
- `css/themes.css` — temas de cor (Violeta, Clean, Menta, Grafite, Areia), escolhidos pelas bolinhas 🎨 no topo
- `js/git.js` — motor do Git simulado (init, add, commit/--amend, branch, switch/checkout, merge com conflitos, rebase, reset, revert, reflog, restore --source, clean, stash, tag, remote, push/fetch/pull, PR/MR)
- `js/app.js` também contém o **narrador**, que compara o estado antes/depois de cada comando e explica em português o que mudou
- `js/graph.js` — grafo de commits animado (SVG)
- `js/lessons.js` — conteúdo dos módulos, dicas GitHub/GitLab e exercícios
- `js/app.js` — terminal, painéis, exercícios e progresso
- `docs/` — design do piloto

## Adicionar um módulo
Acrescente um objeto ao array em `js/lessons.js` com `html`, `tips.github`, `tips.gitlab` e `exercises` (cada um com uma função `check(git)` que olha o estado do repositório simulado).
