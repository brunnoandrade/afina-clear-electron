# Afina Clear

Central de análise e desempenho do Mac, escrita em TypeScript sobre Electron.

O código fica em `.ts`; o `tsc` gera os `.js` ao lado (ignorados pelo git). Todos os comandos abaixo compilam antes de rodar.

## Comandos

| Comando | O que faz |
|---|---|
| `npm start` | Compila e abre o app |
| `npm run typecheck` | Só confere os tipos, sem gerar arquivos |
| `npm test` | Testa a leitura dos comandos e a trava de segurança |
| `npm run test:e2e` | Clica nas telas com dados falsos, sem tocar no sistema |
| `npm run build` | Gera `dist/Afina Clear-darwin-arm64/Afina Clear.app` |

## Carregamento e permissões

- Cada aba guarda o que já carregou. Trocar de aba não interrompe a análise: ela termina sozinha e a aba mostra um ponto roxo ("atualizada em segundo plano").
- Toda análise mostra uma barra com a etapa e a porcentagem, na tela e no menu lateral.
- Se o macOS bloquear uma pasta, a etapa pausa e a tela explica como liberar. Ao voltar dos Ajustes do Sistema, ela continua de onde parou. Esperas pela senha de administrador também aparecem na barra.
- **Atualizar tudo** refaz todas as abas, duas por vez. Marque "Incluir análises pesadas" para rodar também Limpeza, Duplicados, Disco, Projetos, Atualizações e os testes de Internet.
- O tema (Sistema, Claro ou Escuro) fica no rodapé do menu e é lembrado entre as aberturas.

## Abas e risco

| Aba | O que faz | Risco |
|---|---|---|
| Visão geral | Nota de saúde e processos pesados | Encerrar perde o que não foi salvo |
| Desempenho | Memória por app, portas, serviços, antes e depois | Parar um serviço afeta quem depende dele |
| Inicialização | Liga e desliga o que sobe sozinho | Reversível; itens de banco podem ser necessários |
| Energia | Saúde da bateria, modo de baixo consumo, apps que mais gastam energia | Modo de baixo consumo reduz o desempenho |
| Docker | Contêineres e memória; parar um, todos ou o Docker Desktop | Parar perde o que só está na memória; volumes ficam |
| Internet | Teste de velocidade, latência, DNS, tráfego por app e diagnóstico | Trocar o DNS muda quem vê os sites que você acessa; reversível |
| Gráficos | Processador, memória, swap e disco por até 7 dias | Só leitura |
| Limpeza | Caches, registros e cache de navegadores para o Lixo; Docker, Homebrew, pnpm e simuladores | As ferramentas apagam direto |
| Duplicados | Arquivos idênticos de 5 MB ou mais | Só Downloads vai para o Lixo, e sempre sobra uma cópia |
| Projetos | node_modules e builds para o Lixo | Recriados ao reinstalar |
| Disco | Maiores pastas e arquivos | Só Downloads pode ir para o Lixo |
| Aplicativos | Desinstala com as sobras | Sobras podem conter seus dados |
| Atualizações | macOS, Homebrew e pacotes globais do npm | Atualizar pacotes pode mudar o que seu código usa |
| Manutenção | DNS, Spotlight, Mail, snapshots, Lixo | Itens marcados "Cuidado" pedem confirmação |
| Ajustes | Opções ocultas do macOS | Desmarcar devolve o valor anterior |
| Jogos | Fecha apps e abre o jogo | Salve antes |
| Alertas e relatório | Avisos de memória, swap e disco; relatório em texto | Com alertas ligados o app fica na barra de menus ao fechar a janela |

## Regras de segurança

Nada usa `rm`. Arquivos só vão para o Lixo se apareceram na última análise. Atalhos, chaves, cookies, Mensagens e Fotos são recusados. Processos do sistema não podem ser encerrados.

## Permissões

O macOS pode pedir acesso a pastas, controle de outros apps (Automação) e, para o índice do Mail, Acesso Total ao Disco.
