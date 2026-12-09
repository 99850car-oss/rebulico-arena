# Rebuliço Arena

Jogo de combate em arena 3D cartoon para PC (navegador), com personagens, mapas e identidade visual originais.
Feito com Three.js (r170), JavaScript modular e Vite. Também roda em celular e tablet, com controles de toque.

## Como jogar

- **Mais fácil:** dê dois cliques em `Rebulico Arena.html`. Ele abre no navegador (Chrome ou Edge recomendados).
  Precisa de internet ao abrir, porque o Three.js e as fontes vêm de CDN.
- **Como projeto:** dentro de `rebulico-arena`, rode:
  ```
  npm install
  npm run dev                    # http://localhost:5173
  npm test                       # testes de lógica (Node 18+)
  npm run build                  # versão final em dist/
  node tools/build-single.mjs    # gera o arquivo único dist/rebulico-single.html
  ```

## Android (APK)

O projeto já vem pronto para virar um app Android (Capacitor). O APK é gerado automaticamente pelo GitHub:

1. Crie uma conta em github.com (se não tiver) e um repositório novo, por exemplo `rebulico-arena`.
2. Envie **todo o conteúdo** desta pasta para o repositório (no PC: botão "Add file" → "Upload files" e arraste as pastas;
   a pasta oculta `.github` precisa ir junto, pois é ela que manda gerar o APK).
3. Abra a aba **Actions** do repositório: a tarefa "Android APK" começa sozinha e leva uns 5–8 minutos.
4. Quando terminar, abra **Releases** (na página inicial do repositório) e baixe `RebulicoArena-N.apk` direto no celular.
5. Toque no arquivo para instalar. O Android vai pedir para permitir "instalar apps desta fonte" — é um APK de teste, não da Play Store.

O app abre em tela cheia, sempre na horizontal, funciona offline (Three.js e fontes vão dentro do app),
o botão voltar do Android pausa a partida ou volta no menu, e o jogo pausa sozinho se você sair do app.
Para publicar na Play Store mais tarde, é preciso gerar uma versão assinada (`assembleRelease` com sua chave).

Para gerar no próprio PC (opcional): Node 18+, JDK 17 e Android Studio instalados, depois
`npm install`, `npm run android:add` e `npm run android:apk` (o APK fica em `android/app/build/outputs/apk/debug/`).

### Controles no PC
| Tecla | Ação |
|---|---|
| W A S D | mover em 360° |
| Mouse | mirar (independente do movimento) |
| Clique esquerdo | ataque básico (3 cargas de munição) |
| Botão direito | segurar = mira com trajetória, soltar = atirar |
| Espaço | especial (carrega causando dano): segurar = mirar, soltar = usar |
| E | habilidade secundária (com recarga) |
| Q | suprema (desbloqueia no nível 7 do personagem) |
| Esc | pausa e configurações |

### Controles no celular
Encoste o polegar em qualquer ponto da metade esquerda da tela: ali aparece o joystick de movimento.
O botão grande vermelho ataca — arraste para mirar (aparece a trajetória) e solte para atirar; um toque rápido atira
sozinho no inimigo visível mais próximo. O botão ESP (especial) e o Q (suprema) funcionam igual e mostram a carga
no anel em volta; arrastar de volta ao centro e soltar cancela. E usa a habilidade secundária e II pausa.
Em celulares o jogo começa na qualidade "Baixa" e sem sombras (mais fluido); dá para mudar em Configurações.

## Conteúdo

- **8 personagens** com modelo 3D riggado (17 ossos), arma presa à mão e 20 animações cada: REX, NYX, VOLT, BRUTUS, PIX, EMBER, BLOOM e FROST.
  Cada um tem ataque, especial, habilidade E e suprema próprios. Valores iniciais estão em `src/characters/CharacterDefs.js`.
- **3 skins por personagem**: padrão, temática (cores e acessório) e lendária (peças novas no modelo, arma alterada,
  cor dos efeitos e animações próprias de vitória e apresentação).
- **4 mapas temáticos**: Deserto dos Forasteiros, Laboratório Neon, Floresta Encantada (rios e pontes) e Fortaleza Congelada.
  Cada um tem paredes indestrutíveis, obstáculos destrutíveis, arbustos que escondem, rotas alternativas, cobertura e
  nascimentos simétricos (justos). Os layouts são gerados a partir de uma semente fixa, então o mesmo mapa aparece sempre.
- **7 modos**: Sobrevivência Solo (10, gás que fecha, caixas com cristais de força), Sobrevivência em Duplas,
  Dominação 3x3, Caça aos Cristais, Arena de Eliminação (melhor de 3), Batalha contra Chefão (3 fases, ataques sinalizados no chão) e Campo de Treino.
- **Bots** com estados (explorar, recursos, cobertura, atacar, recuar, fugir, regenerar, objetivo, ajudar aliado,
  emboscada, especial), navegação A*, sem visão através de paredes, mira imperfeita, desvio de projéteis e 3 dificuldades.
  Bots aparecem sempre marcados como "BOT".
- **Arbustos**: escondem dos inimigos fora do raio de revelação (2,2 m). Atacar ou levar dano revela por 1,1 s. Os bots seguem as mesmas regras.
- **Progressão**: nível do jogador, níveis 1 a 11 por personagem com custos crescentes (+5% de vida e dano por nível),
  troféus, moedas, gemas, recompensas por partida, 3 desafios diários, passe com 30 níveis, ranking local e recordes.
- **Loja** com moedas e gemas virtuais ganhas jogando. Não há pagamentos reais.
- **Áudio** Web Audio: sons sintetizados originais para cada ataque e músicas próprias de menu e de combate, com volumes separados.
- **Salvamento** versionado (v2) com validação campo a campo e migração automática da v1.

## Estrutura

```
src/
  core/        App (telas e loop), Match (partida no navegador), MatchLogic (partida sem tela), Stage, CameraRig, Input, EventBus
  characters/  CharacterDefs, Fighter, Models (7 personagens + chefão), RexModel, Skins, SkinnedBuilder,
               FighterView, DummyView, StructureViews (torre, caixa de cristal)
  animation/   ClipBuilder, RexClips, StyleClips (estilos canhão/adagas/magia/soco/rifle/arco/chefão), AnimationController
  combat/      CombatSimulation (passo fixo 60 Hz), AttackSystem, ProjectileSystem, Damage (status), Visibility (arbustos)
  abilities/   AbilitySystem (especial, secundária, suprema, torre), Zones (tempestade, nevasca, fogo, cura)
  ai/          NavGrid (A*), BotBrain (bots), BossBrain (chefão)          ← módulo ArtificialIntelligence
  modes/       Modes (todos os modos)                                       ← módulo GameModes
  maps/        MapGen (geração de mapas temáticos), MapView (cenário 3D), TrainingGround*
  physics/     Collision (varredura contínua), Movement (aceleração, avanços, saltos)
  effects/     Effects (partículas e projéteis em pool), WorldFx (zonas, avisos, coletáveis, gás), ToonKit
  interface/   Screens (menus), MenuScene (cena 3D do menu), HUD, AimIndicator, TouchControls
  progression/ Profile (níveis, recompensas, loja, desafios, passe, ranking)  ← módulos Progression e Shop
  audio/       AudioSystem
  save/        SaveSystem
  debug/       SelfTest (autoteste no navegador)
tests/         testes em Node
tools/         build-single (arquivo único), build-android (www offline), patch-android (paisagem, tela cheia, ícones), make-icons
resources/     ícones, telas de abertura e fontes do app Android
vendor/        three.module.js (licença MIT) para o app funcionar offline
.github/       workflow que gera o APK no GitHub
```

A simulação (regras, dano, movimento, bots) roda sem renderização: recebe comandos e emite eventos. Essa é a camada
que um servidor autoritativo vai executar quando houver multiplayer online, que ainda não existe.

## Menus no celular

No celular (tela de toque ou janela baixa) os menus usam um modo compacto: 4 atalhos com ícones (Loja, Heróis, Passe, Desafios), perfil e ranking ao tocar no seu nome, telas em abas (Heróis: Info/Skins; Loja: Ofertas/Heróis/Skins/Câmbio) e configurações com predefinições de gráficos (Leve, Equilibrado, Bonito) mais uma seção "Avançado". Menus, botões de toque e barras de vida se ajustam à altura real da tela (testado em 914×293, a área do jogo dentro do app no celular).

Mira automática no celular: um toque rápido em ATK (ou ESP/Q) mira sozinho no melhor alvo visível ao alcance, prevendo o movimento dele, preferindo inimigos sem parede no caminho e lutadores antes de caixas. Um anel vermelho mostra quem será atingido. Sem alvo, atira na direção em que você anda. Arrastar o botão continua dando mira manual.

Texturas: os personagens usam texturas procedurais no shader (tecido, fios de cabelo, brilho em metal, luz de contorno) e cada skin temática ou lendária tem estampa própria (escamas, xadrez, bolinhas, estrelas brilhantes, painéis neon, lava, gelo, camuflagem, degradê). Arquivo: src/characters/Surfaces.js.

Ritmo: velocidade de andar ~32% menor que a original (≈2,8 quadrados/s), tiros 25% mais lentos, recarga 30% mais lenta e ataques com 25% mais preparo (fator PACE em src/characters/CharacterDefs.js). Bots reagem com mais calma e, na Sobrevivência, passam os primeiros 16 s indo atrás das caixas; o gás começa aos 35 s.

Câmera no celular: cerca de 10% mais próxima que no PC (altura de visão 14 em vez de 15,5). No PC o layout completo continua igual.

## Elenco (versão 3)

Cinco heróis em voxel nítido (cubos com arestas retas e textura pintada à mão em cada face, sem serrilhado nem aspecto de massinha), montados a partir das fichas de personagem:

| Herói | Estilo | Ataque | Especial | E | Suprema |
|---|---|---|---|---|---|
| BRUTUS | lutador mascarado, tanque | Soco Potente | Salto Sísmico | Pele de Aço | Pegada |
| BLAZE | pistoleiro de energia | Ataque Básico (duas pistolas) | Especial (explosão de energia) | Dash | Rajada Dupla |
| VEX | ninja de capuz | Ataque Básico (shurikens) | Bomba de Fumaça | Invisibilidade | Dash Ágil |
| LUNA | atiradora da lua | Tiro Lunar | Corte Crescente | Salto para Trás | Mira da Lua |
| BOOMIX | inventor explosivo | Arremesso (dinamite) | Explosão em Área | Impulso Explosivo | Chuva de Dinamite |

Os personagens antigos (REX, NYX, VOLT, PIX, EMBER, BLOOM, FROST) saíram do jogo; as definições continuam no código só para saves e testes antigos.
Cada herói tem 10 fantasias originais (Lutador de Aura, Dinossauro, Robô, Ninja, Astronauta, Pirata, Cavaleiro, Zumbi, Super-herói, Mago), montadas sobre o mesmo corpo, cada uma com projétil, impacto, especial e derrota próprios.
Código: src/characters/VoxelBuilder.js (cubos + atlas pintado, textura reaproveitada por herói e skin), VoxelHeroes.js (pintura de cada herói), Costumes.js; efeitos: src/effects/SkinFx.js.

### Otimização (dezembro)
- Mapas com ~55% menos triângulos (paredes, caixas, arbustos, grama e cactos mais leves, mesmo visual de cima).
- Textura de cada herói e skin pintada uma vez só e reaproveitada entre partidas.
- Varredura em todos os modos (Sobrevivência, Dupla, Arena, Dominação, Cristais, Eliminação, Chefão, Treino) e todas as telas: 0 erros; 8 partidas seguidas sem crescimento de memória.
- Corrigido: travamento quando VEX ficava invisível com o modelo voxel.

## Arena Infinita (modo roguelike)

Modo solo de sobrevivência em ondas, num mapa próprio (arena quadrada com pilares, caixas e moitas):
- Ondas de bots cada vez mais fortes: mais inimigos, níveis maiores e, a partir da onda 11, mais vida e dano. As primeiras ondas são mais leves.
- A partir da onda 3 pode aparecer um ELITE (mais vida e dano). A cada 5 ondas vem o chefão TROMBAZORD.
- Entre as ondas o jogo pausa e você escolhe 1 de 3 melhorias, que se acumulam até o fim da corrida: Couraça, Fúria, Tênis Turbo, Gatilho Leve, Bolsos Fundos, Carga Rápida, Fôlego, Vampiro, Barreira, Mira Longa, Espinhos e Lanche. Depois de escolher, você recupera 40% da vida.
- Uma vida só. A pontuação é o número de ondas vencidas; o recorde fica salvo. Recompensas crescem com as ondas, e cada chefão derrotado dá 3 gemas.
- Inimigos da Arena não regeneram vida nem se curam com habilidades.
- Código: src/modes/ArenaMode.js. Testes: tests/arena.test.mjs.

## Gráficos (versão 2)

- Chão pintado em alta resolução por tema (areia com ondulações e pedrinhas, grama com folhas e flores, placas de metal com rebites e linhas de neon, neve com placas de gelo rachado) e sombras de contato suaves em volta de paredes, caixas e moitas.
- Paredes, bordas e caixas com textura procedural no shader (blocos de arenito, pedra com musgo, painéis de metal, gelo rachado, tábuas de madeira): src/maps/WorldPatterns.js.
- Detalhes em 3D no chão (pedrinhas, tufos de grama, cacos de gelo, placas de luz) e partículas no ar (poeira, vaga-lumes, faíscas, neve).
- Celular começa na qualidade Média com sombras; saves antigos sobem uma vez para esse padrão. Se o jogo ficar abaixo de 32 fps por 6 s, a qualidade desce sozinha um degrau (sombras → qualidade → resolução) e avisa.
- Placar compacto em uma linha no celular.

## Registro de testes (somente o que foi executado)

**Node (sem tela): 43 de 43 passando**
- Colisão, movimento, munição, etapas do ataque, dano único por projétil, paredes bloqueando tiros, morte, renascimento e regeneração.
- Mecânicas de cada um dos 8 personagens (corte em arco, investidas encadeadas, invisibilidade, raio em cadeia, tempestade, torre,
  onda perfurante, salto com atordoamento, endurecimento, rajada perfurante, salto para trás, queimadura, meteoro, sementes por cima
  de paredes, cura só de aliados, raízes, lentidão, parede de gelo), suprema bloqueada/desbloqueada, arbustos e cristais.
- **Partidas completas com bots em todos os modos e mapas** até haver resultado; bots nunca atacam alvos escondidos atrás de paredes.
- Progressão e salvamento: compras sem gastar além do saldo nem duplicar, níveis 1–11, recompensas, desafios e passe pagos
  uma única vez, saves corrompidos/antigos/futuros reparados.

**Navegador (Chrome sem tela com WebGL por software, executado por mim)**
- Menu, telas de personagens, loja, passe, desafios, ranking, habilidades e configurações abrindo sem erros no console.
- Partidas de treino, Sobrevivência, Dominação e Chefão renderizando; partida até o fim com tela de resultados aplicando troféus e moedas.
- Autoteste interno: 25 modelos (8 personagens × 3 skins + chefão) com esqueleto e animações; bots jogando; abrir e fechar
  partidas sem vazar geometrias ou texturas da GPU; nenhum erro no console. Resultado: 4 de 4.
- Pacote Android (`www/`) num Android emulado em paisagem, com toque e **internet bloqueada**: nenhum acesso externo,
  nenhum erro; joystick flutuante, mirar e soltar, toque com mira automática, especial arrastável e botão voltar.
- Equilíbrio entre times: 16 partidas de Caça aos Cristais e 16 de Dominação só com bots, 7 × 9 vitórias (antes do
  ajuste de simetria dos mapas o time azul vencia quase sempre).

**Não verificado:** a compilação do APK em si (aqui não há SDK do Android; o script de ajuste foi testado no modelo
oficial de projeto do Capacitor, mas o Gradle só roda no GitHub) e desempenho em placas de vídeo e celulares reais. O WebGL daqui é por software (cerca de 10 FPS), então não serve de referência.
Também não verifiquei o arquivo aberto direto do disco (`file://`) nem em navegadores além do Chrome. Os valores de equilíbrio
são iniciais e foram ajustados apenas pelo que as partidas automáticas mostraram.

## Assinatura do APK

Todas as versões são assinadas com a mesma chave de depuração (signing/debug.keystore, senha padrão "android"), e o número da versão sobe a cada compilação. Assim cada APK novo instala por cima do anterior e o progresso é mantido. Para publicar na Play Store, use uma chave de lançamento própria, guardada fora do repositório.
