# Plano de trabalho: Afina

Central de análise e desempenho do Mac. Prioridade: **deixar o Mac mais rápido**. Limpar é meio, não fim.

## Diagnóstico inicial (MacBook M1 Pro, 16 GB, medido em 20/12/2026)

| Sinal | Valor | Leitura |
|---|---|---|
| Memória em uso | cerca de 80% | apertada |
| Swap | 2,4 GB de 4 GB | o Mac está usando o SSD como memória |
| Disco | 83% cheio, 158 GB livres | ainda não é gargalo |
| Docker | 30 GB | candidato a limpeza e a consumo de memória |
| node_modules | 58,5 GB em 140 projetos | maior ganho de espaço |
| Xcode e simuladores | 18 GB | boa parte se recria |
| Itens que sobem sozinhos | MySQL, MongoDB, MEGA, Adobe, Warsaw, Java, OneDrive, Zoom e outros | maior suspeito de lentidão |

Conclusão: o ganho de velocidade deve vir de **memória e processos em segundo plano**, mais do que de apagar arquivos.

## Regras de segurança (valem para todas as fases)

| Nível | O que entra | Como se comporta |
|---|---|---|
| Seguro | caches de desenvolvimento, DerivedData, node_modules, builds, logs | marcável em lote, vai para o Lixo |
| Cuidado | caches de apps, simuladores, imagens do Docker, itens de inicialização, Downloads | um por um, com explicação do efeito e como desfazer |
| Só mostrar | backups de iPhone, anexos do Mail e Mensagens, volumes do Docker, Containers, arquivos grandes em Documentos | o app mostra o tamanho e abre no Finder, não apaga |
| Fora do app | senhas, Keychain, cookies e histórico, Fotos, desligar SIP, Gatekeeper ou firewall, apagamento seguro | não existe função |

Também: nada de `rm`; só apagar o que apareceu na última análise; não seguir atalhos (symlinks); bloquear o que está em uso; manter um **histórico do que foi feito**.

## O que falta em relação ao OnyX 5.0.6

| Função do OnyX | Entra? | Motivo |
|---|---|---|
| Verificar volume e S.M.A.R.T. | Sim | diagnóstico útil e não altera nada |
| Snapshots APFS (ver e apagar) | Sim, nível cuidado | pode liberar espaço; apagar perde pontos de restauração locais |
| Reconstruir índice do Mail | Sim | resolve Mail lento |
| Desligar animações e efeitos (Dock, janelas, Quick Look) | Sim | melhora a sensação de rapidez, reversível |
| Desativar App Nap | Não | costuma piorar consumo e bateria |
| Desinstalar apps com as sobras | Sim, nível cuidado | remove também itens de inicialização |
| Mais ajustes de Finder, Dock e capturas | Alguns | só os de uso real |
| Cache de ajuda, Audio Units, lixo .DS_Store | Alguns | ganho pequeno |
| Apagar cookies, histórico e cache de navegador | Só o cache | cookies e histórico são dados seus |
| Apagar Lixo | Sim, com confirmação forte | é irreversível |
| Apagar arquivos com segurança, ligar/desligar proteções do sistema | Não | risco alto, nenhum ganho de velocidade |

## Fases

Cada fase termina com o app abrindo, os testes passando e um resumo do que mudou.

### Fase 0: base
- [x] Iniciar git e separar o código de tela em um arquivo por aba.
- [ ] Camada única de segurança para apagar e encerrar, usada por todas as funções.
- [x] Histórico de ações (o que, quando, quanto liberou).
- [x] Testes com `node:test`: leitura da saída de `ps`, `vm_stat`, `du`, `lsof` e as regras de segurança (caminho fora da análise, symlink, processo do sistema, PID reaproveitado).

Pronto quando: os testes provam que um pedido indevido de apagar ou encerrar é recusado.

### Fase 1: visual cyber core
- [x] Cores do site: fundo `hsl(248 28% 6%)`, cartão `hsl(248 22% 9%)`, texto papel `hsl(40 22% 92%)`, roxo `hsl(277 100% 69%)`, tema claro em papel quente.
- [x] Cantos retos e chanfrados (`v2-chamfer`), grade de fundo, rótulos mono `// 01 - VISÃO GERAL`, títulos em caixa alta, fonte DM Sans copiada do site.
- [x] Anel de pontuação (o `ScoreRing` do site) para a saúde do Mac.
- [x] Animações discretas e respeitando "reduzir movimento".

Pronto quando: todas as abas usam o mesmo padrão nos dois temas.

### Fase 2: desempenho (o coração do app)
- [x] **Diagnóstico**: nota de 0 a 100 com regras visíveis (memória, swap, disco livre, temperatura, itens de inicialização, tempo ligado) e a lista "o que fazer agora".
- [ ] **Inicialização**: listar LaunchAgents, LaunchDaemons e itens de login, mostrar quanto cada um consome, desativar e reativar.
- [x] **Memória por app**: somar os processos auxiliares ao app principal (Firefox, VS Code, Docker) e encerrar pelo app.
- [ ] **Serviços de desenvolvimento**: portas em uso, MySQL, MongoDB e Docker, com parar e iniciar.
- [x] **Antes e depois**: registrar memória, swap e processador ao aplicar uma ação, para mostrar se adiantou.

Pronto quando: dá para descobrir o que pesa no Mac e desligar em poucos cliques, com volta.

### Fase 3: gráficos
- [x] Histórico local de processador, memória, swap e disco, coletado com o app aberto.
- [x] Gráficos em SVG: última hora e últimos 7 dias, e ocupação do disco por categoria.
- [x] Só os gráficos se movem, com botão de pausa. As listas continuam paradas.

### Fase 4: limpeza e armazenamento
- [x] **Mapa do disco**: maiores pastas e arquivos, e os esquecidos.
- [x] Projetos: incluir `.next`, `dist`, `.turbo`, `target`, ambientes Python e aviso de git não commitado.
- [x] Desenvolvimento: Docker (imagens e cache de build, sem volumes), simuladores, caches do Homebrew, pnpm e yarn.
- [x] Desinstalador de apps com as sobras.
- [x] Níveis de segurança visíveis em cada item.

### Fase 5: manutenção e ajustes que faltam
- [x] S.M.A.R.T., snapshots APFS, índice do Mail, esvaziar Lixo.
- [ ] Ajustes de animação e efeitos, com "restaurar tudo" que devolve o valor anterior (hoje volta ao padrão do macOS).

### Fase 6: entrega
- [x] Testes de tela com Playwright no Electron, usando dados falsos, sem tocar no sistema.
- [x] Ícone, `.app` instalável e ícone na barra de menus.
- [x] README com o que cada função faz e o risco dela.

## Pendências desta execução

- A trava única não cobre o índice do Mail nem o "Encerrar" dos Projetos, que têm checagens próprias.
- Itens de login não são listados; há um botão que abre os Ajustes do macOS.
- Docker não tem parar e iniciar; só o Homebrew.
- Falta o "restaurar tudo" nos Ajustes (desmarcar um a um já devolve o valor anterior).
- As fases 0 a 6 ficaram em um único commit, e não um por fase.

## Fora do plano por enquanto
Venda, licenças, site e assinatura na Apple. A aba Jogos fica como está.

## Decisões em aberto

| Pergunta | Recomendação |
|---|---|
| Monitorar em segundo plano, com o app fechado? | Não no começo; coletar só com o app aberto |
| Pedir "Acesso Total ao Disco"? | Só quando o mapa do disco precisar, explicando o motivo |
| Commit a cada fase? | Sim, local, sem enviar para lugar nenhum |
