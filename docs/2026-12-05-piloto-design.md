# "Git na Prática" — design

Piloto aprovado em 2026-12-05; atualizado em 2026-12-06 com tudo o que foi acrescentado depois.

## Intenção
Site didático de Git em português para iniciantes, em que se aprende **vendo** o que cada comando faz.
Foi idealizado pelo usuário durante um curso de Claude e construído em conjunto, como piloto, para ser usado por outras pessoas.

## Objetivos
- Ensinar do básico ao uso comum em equipe, com explicação, comandos copiáveis e prática imediata.
- Mostrar o efeito de cada comando: grafo animado, áreas de arquivos, narrador.
- Treinar com terminal simulado, cenários prontos e exercícios verificados automaticamente.
- Fazer a ponte para o mundo real: instalação, autenticação, primeiro repositório no GitHub/GitLab.

## Não-objetivos e anti-objetivos
- **Sem backend, banco de dados, login ou build.** Um site que exigisse servidor ou conta seria um fracasso para o propósito (abrir com dois cliques, inclusive offline e em sala de aula).
- **Sem conexão real com GitHub/GitLab.** Decidido em 2026-12-06: tudo é simulado, por segurança (o aluno pode errar à vontade e não expõe senhas ou tokens) e por simplicidade. A ponte para o mundo real é o módulo 7, com comandos para copiar.
- Não é um emulador completo do Git: cobre o uso comum, com limites explícitos (abaixo).

## Abordagem
HTML/CSS/JS puro, sem bibliotecas, com o grafo desenhado em SVG próprio e scripts clássicos (funcionam via `file://`).

Alternativas descartadas:
- **Framework com build (React/Vite):** complexidade desnecessária para o tamanho do projeto e mais difícil de o aluno ou o usuário mexer.
- **Biblioteca de grafo ou CDN:** dependência externa que quebraria o uso offline.

## Visual e layout
- Uma cor estável por branch (`main` verde), fonte monoespaçada no terminal.
- Seletor de temas no topo (2026-12-06): Violeta (original), Clean (branco/cinza estilo Google, terminal preto com amarelo e laboratório em destaque), Menta (verde claro), Grafite (bem escuro, âmbar), Areia (clarinho, creme e coral). Cores em `css/themes.css`; o grafo usa as variáveis `--b0..--b7`.
- **Topo:** marca, barra de progresso, seletor **GitHub | GitLab**.
- **Barra lateral:** módulos com contagem de exercícios.
- **Lição:** texto, blocos de comando (Copiar e ▶), abas de dicas GitHub/GitLab, exercícios e navegação.
- **Laboratório:** barra de cenários, Desfazer e Zerar; faixa de áreas (Trabalho → Stage → Último commit → 🗄️ Stash); grafo local (com 👻 órfãos) e ☁ Nuvem (grafo remoto, cartões de PR/MR, botão 👥 Colega); 🗣️ narrador; terminal.
- Abaixo de cerca de 980 px de largura, o layout vira uma coluna e o laboratório vai para o fim da página.

## Módulos (7 módulos, 29 exercícios)
| # | id | Conteúdo | Cenários | Exercícios |
|---|---|---|---|---|
| 1 | `conceitos` | três áreas, repositório, commit, branch, HEAD, remoto | — | 2 |
| 2 | `basico` | config, init, clone, status, add, commit, log, diff, restore | — | 3 |
| 3 | `branches` | branch, switch/checkout, HEAD destacado, apagar branch, **stash** | 🗄️ stash | 4 |
| 4 | `merge` | fast-forward, commit de merge, conflitos, rebase, merge × rebase | ⚡ conflito, 🧬 rebase | 4 |
| 5 | `remoto` | remote, push -u, fetch, pull, PR/MR, push rejeitado, tags | ☁ clone | 6 |
| 6 | `desfazer` | amend, reset (soft/mixed/hard), revert, reflog, restore --source, clean | 🩹 erros | 5 |
| 7 | `mundo-real` | instalar o Git (Windows/macOS/Linux), configurar, conta + 2FA, autenticar (CLI/HTTPS/SSH), primeiro repositório real, ferramentas, referências | — | 5 (marcados pelo aluno) |

## Simulador (`js/git.js`)
- **Comandos:** init, clone, status (-s), add, rm, commit (-m, -a, --amend, --no-edit), log (--oneline, --all, -n), diff (--staged), show, restore (--staged, --source), branch (-d/-D/-m/-a/-v), switch (-c, --detach), checkout (-b, commit, -- arquivo), merge (--no-ff, --abort; com conflitos), rebase, reset (--soft/--mixed/--hard), revert, reflog, clean (-n/-f), stash (push -u -m, list, show, pop, apply, drop, clear), tag (-a -m, -d), remote (add, -v, remove), push (-u, --tags, tag, --force), fetch, pull (--rebase).
- **Shell:** ls, cat, touch, rm, echo > / >>, pwd, clear, help; `&&` encadeia comandos; ↑/↓ percorre o histórico; Tab completa.
- **Referências:** HEAD, HEAD~n, ^, branch, origin/x, tag, ID abreviado, HEAD@{n}.
- **Nuvem:** remoto único, com objetos compartilhados; `colleaguePush` simula outra pessoa; PR/MR com CI simulado, merge `--no-ff` na nuvem e opção de apagar o branch.
- **Limites:** sem rebase interativo; rebase e revert com conflito são cancelados; sem revert de commit de merge; sem cherry-pick; um remoto só; arquivos são um mapa plano de texto.

## Recursos didáticos
- **Narrador:** compara o estado antes e depois de cada comando ou ação da interface e explica em português (commits criados, ponteiros que andaram ou voltaram, HEAD, nuvem, origin/*, tags, conflito, stash, arquivos, órfãos e resgates). Os commits afetados piscam no grafo.
- **👻 Órfãos:** mostra, desbotados, os commits só alcançáveis pelo reflog, com a etiqueta `HEAD@{n}`.
- **Desfazer (↶):** volta um passo no laboratório (snapshots em memória).
- **Cenários:** sequências de comandos que montam um estado pronto para o exercício.
- **Progresso:** módulo atual, exercícios concluídos, plataforma, laboratório e histórico ficam no `localStorage`.

## Histórico de decisões
- **2026-12-05:** escopo do piloto (5 módulos, terminal, grafo, GitHub/GitLab) e PR/MR simulado na nuvem aprovados.
- **2026-12-06:**
  - `git stash` com a caixa 🗄️ no laboratório;
  - confirmado: sem login nem conexão real com GitHub/GitLab;
  - módulo "Do simulador ao mundo real", com referências de instalação verificadas;
  - módulo "Desfazendo erros", narrador e órfãos 👻;
  - 5 temas de cor selecionáveis (pedido do usuário: um bem clean e mais três alternativas, uma verde, uma escura e uma clara).

## Ideias para depois (sugeridas, ainda não aprovadas)
- Publicar o site no GitHub Pages ou GitLab Pages (e versionar a pasta com Git).
- Desafios/missões ("deixe o grafo igual a este com o mínimo de comandos").
- Quiz curto no fim de cada módulo.
- Fluxos de equipe: GitHub Flow, Git Flow, trunk-based.
- Colinha imprimível.
- Melhorias para celular.
- Comandos extras: cherry-pick, `.gitignore`.
