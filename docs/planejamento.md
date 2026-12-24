# Planejamento do app de flashcards

**Data:** 24/12/2026

> **Aprender no seu ritmo. Revisar de forma inteligente. Evoluir sem pressão.**

## 1. Visão

### O produto

App de flashcards com repetição espaçada, inspirado no Anki, mais simples de começar e de continuar. Pensado para quem tem TDAH, sem se limitar a esse público: idiomas, faculdade, concursos ou qualquer assunto.

- **Onde roda:** no navegador, instalável no celular e no PC.
- **Conta:** sem login. Os dados ficam no aparelho de cada pessoa. Desde 24/12/2026, há sincronização opcional por código secreto, com dados criptografados.
- **Custo inicial:** zero de hospedagem.
- **Primeira meta:** usar por 14 dias, ou quase, antes de criar funções novas.

### Princípios

- Abrir direto no estudo, com poucas decisões.
- Sessões curtas e flexíveis.
- Nenhuma punição por dias sem estudar.
- Várias formas de praticar a mesma informação.
- Interface limpa e com pouco estímulo.
- O que importa é lembrar mais, não passar mais tempo no app.

O app é uma ferramenta educacional. Não promete tratar TDAH nem substitui acompanhamento profissional.

## 2. Nome

| Nome | Conceito |
| --- | --- |
| NEXO | Conexões entre ideias |
| SYNAP | Sinapses |
| NEURA | Mente e neurociência |
| CORTEX | Processamento de informações |
| NEXUM | Vínculo e estrutura |
| SYNEX | Sinapse e conexão |
| SYNTRO | Síntese e estrutura |
| KOGNA | Cognição |
| SYNTRA | Nome abstrato, lembra sinapse |

### Critérios

- Curto e fácil de falar em português e inglês.
- Não prender o produto a "flashcards" nem a "TDAH".
- Disponível em domínio, redes sociais, lojas de apps e INPI.

**Atenção:** nenhum nome teve a disponibilidade pesquisada. NEXO e CORTEX já são usados por empresas, então têm mais risco de conflito.

## 3. Experiência de uso

### Início

- Botão principal **Começar a estudar**.
- Deck sugerido e tempo de sessão visíveis, sem destaque excessivo.
- Opção secundária para continuar de onde parou.

### Sessões

2 minutos, 5 minutos (padrão), 10 minutos ou livre. Com barra de progresso, fim claro e progresso salvo ao parar.

### Modo Foco

- Um card por tela e um botão principal.
- Botões grandes e texto legível.
- Áudio em um toque.
- Animações, sons e avisos desativáveis.
- Temas claro, escuro e de baixa estimulação.

### Retorno sem culpa

- Meta semanal flexível (ex.: 4 dias), sem sequência diária obrigatória.
- Sem mensagens de fracasso, ranking ou competição.

Essas escolhas são hipóteses para testar. Pessoas com TDAH não têm todas as mesmas preferências.

## 4. Aprendizagem

### Formatos de exercício

| Formato | O que a pessoa faz |
| --- | --- |
| Reconhecimento | Escolhe entre alternativas |
| Recordação | Tenta lembrar a resposta |
| Escrita | Digita a resposta |
| Combinação | Relaciona pares |
| Escuta | Ouve palavra ou frase |
| Contexto | Entende o sentido numa frase |

A variação serve para consolidar, não para gerar novidade. O usuário escolhe os formatos que prefere. Se errar muito a mesma palavra, o app troca o exemplo ou o formato.

### Repetição espaçada

- Três respostas com prazos fixos: Difícil (10 minutos), Médio (dia seguinte) e Fácil (3 dias, depois 7, 14, 21... sempre 7 a mais). Médio e Difícil recomeçam a contagem do Fácil.
- Usar os tipos da biblioteca `ts-fsrs` e guardar o histórico de revisões.
- Separar a escolha da sessão da lógica de agendamento.
- Com muitos atrasados, mostrar um lote pequeno, priorizado por vencimento e importância.
- Não alterar o histórico para esconder atrasos, nem apresentar o restante como dívida.

## 5. Conteúdo

### Primeira versão

- Criar, editar e excluir decks e cards.
- Importar CSV e TSV.
- Cards de lacuna (cloze).
- Áudio por voz do navegador.
- Exportar e importar backup.

### Idiomas

- Colar texto ou legenda e tocar na palavra para criar o card.
- Card com palavra, tradução, frase e áudio.
- Destacar palavras conhecidas e novas.
- Ditado, prática de fala e imagens.

### IA

Sem IA dentro do app no começo. Os cards podem ser gerados em um chat e importados por CSV. Chaves de API nunca vão no código.

## 6. O que aproveitar de cada referência

| Referência | Ideia | Fase |
| --- | --- | --- |
| Anki | FSRS e cloze | 1 |
| Anki | Importar `.apkg` | 4 |
| AutoCloze | Imagens e revisão da qualidade do deck | 3 |
| Anchrs | Quiz e compartilhamento | 2 e 4 |
| Loopky | CSV/TSV, escutar e falar | 1 e 3 |
| [Quizlet](https://help.quizlet.com/hc/articles/360030841732) | Aprender, testar e combinar | 2 |
| [Flashcards Deluxe](https://apps.apple.com/gb/app/id307840670) | Vários lados por card, voz e ditado | 1 a 3 |
| [LingQ](https://www.fluentu.com/blog/reviews/lingq/) | Leitura com palavras destacadas | 3 |
| [Memrise](https://www.memrise.com/en-us) | Ouvir e repetir frases naturais | 3 |

Parte disso o Anki já faz com complementos. A diferença está em juntar tudo de forma simples.

## 7. Tecnologia

| Camada | Escolha |
| --- | --- |
| Interface | React e TypeScript |
| Build | Vite |
| Repetição espaçada | `ts-fsrs` |
| Dados | IndexedDB |
| Offline e instalação | PWA |
| Hospedagem | GitHub Pages |
| Publicação | GitHub Actions |
| Voz | Recursos do navegador |

### Dados e backup

- IDs únicos para decks e cards.
- Datas de criação e modificação.
- Formato de backup documentado e com versão.
- Avisar que limpar o navegador pode apagar tudo, sem exagerar nos lembretes.

Isso facilita criar sincronização no futuro.

### Limites do GitHub Pages

- No plano gratuito, o repositório precisa ser [público](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits).
- Site de até 1 GB e cerca de [100 GB de tráfego por mês](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
- Não oferece login, banco de dados remoto, sincronização nem IA.
- Não serve para hospedar um negócio pago. Se houver plano premium, será preciso migrar.

### Voz

Varia entre navegadores e aparelhos. Nenhuma função essencial pode depender só dela.

## 8. Roadmap

Cada fase só começa quando a anterior estiver funcionando e em uso.

### Fase 0: fundação

- [ ] Escolher o nome e verificar disponibilidade
- [ ] Definir identidade visual básica
- [ ] Criar o repositório no GitHub
- [ ] Publicar uma página inicial no GitHub Pages
- [ ] Definir a estrutura dos dados

### Fase 1: estudar de verdade

- [ ] Criar, editar e excluir decks e cards
- [ ] Criar um deck de demonstração
- [ ] Importar CSV/TSV
- [ ] Revisão com FSRS e cards de lacuna
- [ ] Sessões de 2, 5, 10 minutos e livre
- [ ] Botão de início imediato e Modo Foco
- [ ] Áudio por voz do navegador
- [ ] Exportar e importar backup, testando a restauração
- [ ] Usar por 14 dias e anotar dificuldades

### Fase 2: variar o estudo

- [x] Múltipla escolha e escrita (treino extra, sem mudar a data dos cards)
- [ ] Combinação de pares
- [ ] Variação de exercícios e teste do deck
- [ ] Meta semanal
- [ ] Lotes para revisões atrasadas
- [ ] Indicadores simples de progresso

### Fase 3: idiomas

- [x] Colar textos e legendas
- [x] Criar card tocando na palavra
- [x] Destacar e contar palavras conhecidas (14 dias no Fácil ou marcação manual)
- [x] Ditado e prática de fala (treino extra, sem mudar a data dos cards)
- [ ] Imagens nos cards

### Fase 4: abrir para outras pessoas

- [ ] Tela de primeiro uso
- [ ] Compartilhar decks por arquivo
- [ ] Importar `.apkg`
- [ ] Testar com pelo menos 3 pessoas, com e sem TDAH
- [ ] Corrigir os problemas encontrados
- [ ] Avaliar sincronização e recursos premium

## 9. Testes e indicadores

### Perguntas do teste

- A pessoa começa a estudar sem ajuda? Em quanto tempo?
- Algo distrai ou confunde?
- A sessão é curta, longa ou adequada?
- Ela para e retoma sem perder nada?
- Voltar depois de alguns dias parece administrável?
- Quais exercícios ajudam mais?

Três pessoas ajudam a achar problemas de uso, mas não comprovam eficácia.

### Indicadores

| Indicador | O que mostra |
| --- | --- |
| Tempo até começar | Facilidade de iniciar |
| Sessões concluídas | Frequência |
| Sessões interrompidas | Pontos de atrito |
| Volta após 7 dias | Se a pessoa continua |
| Cards lembrados | Aprendizado |
| Uso de áudio e exercícios | Preferências |

Como não há servidor, esses números ficam no aparelho. Nos testes, cada pessoa precisa enviar os dela ou mostrar a tela.

## 10. Monetização

Só depois de validar o produto. O estudo básico continua gratuito. Possíveis recursos pagos: sincronização, criação assistida de cards, recursos avançados de idiomas e bibliotecas de decks.

## 11. Riscos

| Risco | Como reduzir |
| --- | --- |
| Copiar tudo e não terminar | Avançar por fases |
| Perder dados | Backup fácil e restauração testada |
| Voz incompatível | Testar e oferecer alternativa |
| Revisões acumuladas | Lotes pequenos |
| Sincronização difícil depois | IDs e estrutura desde o início |
| Promessa exagerada sobre TDAH | Nenhuma alegação clínica |
| Conflito com outros apps | Usar ideias, nunca nome, visual ou conteúdo |

### Fora do escopo inicial

Login, sincronização na nuvem, chat com IA no app, puxar legendas do YouTube automaticamente, vídeos de nativos, jogos ao vivo, rankings e loja de decks.

---

**O app não precisa ter mais funções que o Anki. Precisa tornar mais fácil começar, continuar e aprender.**
