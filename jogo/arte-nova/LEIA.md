# Arte pintada (teste)

Imagens feitas na IA do Canva e recortadas, ainda fora do jogo. Falta a aprovação do dono do jogo.
`recortar.py` tira o fundo cinza. `montar-teste.py` monta uma cópia do jogo com a arte nova.
Folha no Canva: design `DAHfWzQZxc8`.

Feitos: Rei Lodo, Árvore Anciã, carvalho, pinheiro, árvore seca, casa, pedra e tronco.
Faltam: outros chefes, inimigos comuns, heróis, chão, água, lugares marcantes e versões por região.

## Animação

Ferramenta: textrig (github.com/blackoutbuild/textrig, licença MIT, versão 24de122). O código foi lido antes de instalar.
Ela fica só na máquina temporária da sessão. Para reinstalar: clonar, criar `pipeline/.venv` com numpy, pillow, scipy,
opencv-python-headless e mcp, e rodar `pnpm install --ignore-scripts` em `renderer/`, usando o Chromium já instalado.

`animacao/arvore.py` define ossos, cortes e movimentos (parado, anda, golpe). `f-*.webp` são os quadros prontos, 8 por linha, 440 px cada.

## Poses pintadas (caminho preferido)

O dono do jogo achou que a versão com ossos parece "uma imagem só que se mexe". A solução testada é pintar cada pose:
folha 4 por 2 na IA do Canva, com a imagem do chefe como referência. Ver `poses/`, 8 poses por folha, 520 px cada, pés em 690/720 da altura.
Folhas no Canva: páginas 4 (golpe) e 5 (andar) do mesmo design.

### Rei Lodo e quadros do meio

6 poses pintadas (`poses/rei-pose1..6.webp`, página 6 da folha no Canva). `morf.py` cria os quadros do meio por pontos marcados à mão
(coroa, olhos, boca, caveira, espada, punhos): 21 quadros de golpe e 18 de andar, 6 por linha, 480 px cada. Usa o Python do textrig (OpenCV).
O mesmo truque serve para a Árvore Anciã. Faltou pintar a segunda metade do golpe: a IA do Canva parou de aceitar pedidos em 01/01/2027,
provavelmente por limite mensal.

### Árvore Anciã fluida

`morfarv.py` faz o mesmo na Árvore: 24 quadros de golpe e 24 de andar (`arvore-*-fluido.webp`, 6 por linha, 480 px).
Onde os braços se cruzam, só o corpo acompanha, para a imagem não entortar. `montar-teste.py` monta a cópia do jogo com os dois chefes
e apaga as árvores do cenário que ficam na frente de um chefe.

## Mapa novo (teste, sem usar IA nova)

`mapa/recortes.py` tira samambaias, pedras, cogumelos e musgo da folha de cenário (`folha-cenario.webp`) e cria as texturas do chão.
`monta6.py` aplica tudo numa cópia do jogo: chão mais escuro com textura pintada, plantas em posições fixas, versões de neve, deserto e outono
das árvores e pedras, e feixes de luar. Os `monta*.py` rodam em cadeia e esperam os arquivos na mesma pasta de trabalho.
Ainda no desenho antigo: água, barraca, fogueira, colunas, ossos, cristais, bichinhos, postes e os outros lugares marcantes.
