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
