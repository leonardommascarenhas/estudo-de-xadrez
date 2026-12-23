# Estudo de xadrez

Análise de partidas do chess.com com Stockfish, livro de aberturas e treino de linhas. Roda no PC, só para uso pessoal.

## Instalar no Windows

Precisa do [Git para Windows](https://git-scm.com/download/win).

```
git clone https://github.com/leonardommascarenhas/estudo-de-xadrez.git
```

Abra `Iniciar.bat` dentro da pasta. Na primeira vez ele baixa o Node.js e o Stockfish (174 MB) para `motor/`.

Já usava a versão do zip? Feche o app e copie a pasta `dados` dela para dentro da pasta nova.

## Atualizar

É automático: cada vez que o `Iniciar.bat` abre, ele busca a versão nova da branch `main`. Sem internet, abre a que já está no PC.

`dados/` (partidas, análises e treino) e `motor/` ficam fora do Git e a atualização não mexe neles.

## Pastas

- `site/`: telas e regras (classificação, precisão, livro). Os limiares ficam em `site/config.js`.
- `servidor/`: importação, banco SQLite, fila de análise e Stockfish.
- `build/`: gerador do livro e testes (`npm test`).

## Licenças

Stockfish e stockfish.js (GPLv3), peças de Colin M.L. Burnett (GPLv2+), chess.js (BSD-2), lichess-org/chess-openings (CC0).
