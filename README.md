# Estudo de xadrez

Cursos de abertura treinados no tabuleiro, explorador de aberturas e análise de partidas do chess.com com Stockfish. Roda no PC, só para uso pessoal.

## Instalar no Windows

Precisa do [Git para Windows](https://git-scm.com/download/win).

```
git clone https://github.com/leonardommascarenhas/estudo-de-xadrez.git
```

Abra `Iniciar.bat` dentro da pasta. Na primeira vez ele baixa o Node.js e o Stockfish (174 MB) para `motor/`.

Já usava a versão do zip? Feche o app e copie as pastas `dados` e `motor` dela para dentro da pasta nova.

## Atualizar

É automático: cada vez que o `Iniciar.bat` abre, ele busca a versão nova da branch `main`. Sem internet, abre a que já está no PC.

`dados/` (partidas, análises e treino) e `motor/` ficam fora do Git e a atualização não mexe neles.

## Pastas

- `site/`: telas e regras (cursos, treino, classificação, precisão, livro). Os limiares ficam em `site/config.js`.
- `servidor/`: importação, banco SQLite, fila de análise e Stockfish.
- `cursos/`: os cursos de abertura em texto. Depois de editar, rode `node build/cursos.mjs motor/stockfish`: ele confere os lances e grava `site/cursos.json`.
- `build/`: geradores e testes (`npm test`).

## Licenças

Stockfish e stockfish.js (GPLv3), peças de Colin M.L. Burnett (GPLv2+), chess.js (BSD-2), lichess-org/chess-openings (CC0), fonte Onest (OFL).
