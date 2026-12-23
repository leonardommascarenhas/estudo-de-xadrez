// Todos os limiares da classificação ficam aqui.
export const CFG={
  k:0.00368208, tetoCp:1000,
  brilhante:{perda:.02,epMin:.5,jaGanho:.97,sacrificio:2},
  otimo:{vantagem:.10,epMin:.40},
  chance:{erroDele:.10,perda:.10,folga:.05},
  faixas:[['excelente',.02],['bom',.05],['imprecisao',.10],['erro',.20]],
  critico:.05,
  valor:{p:1,n:3,b:3,r:5,q:9,k:100},
  perfis:{rapido:{nome:'Rápido',p1:12,p2:16},profundo:{nome:'Profundo',p1:16,p2:20},maximo:{nome:'Máximo',p1:18,p2:22}},
  perfisPc:{rapido:{nome:'Rápido',p1:14,p2:18},profundo:{nome:'Profundo',p1:18,p2:22},maximo:{nome:'Máximo',p1:20,p2:26}}
};
export const CLASSES={
  brilhante:{n:'Brilhante',s:'!!',c:'#1fb5ad'},otimo:{n:'Ótimo',s:'!',c:'#5b8def'},melhor:{n:'Melhor',s:'★',c:'#6fae4e'},
  excelente:{n:'Excelente',s:'✓',c:'#8dbb5f'},bom:{n:'Bom',s:'✓',c:'#a3a98c'},livro:{n:'Livro',s:'≡',c:'#b08a5e'},
  forcado:{n:'Forçado',s:'→',c:'#8f8794'},imprecisao:{n:'Imprecisão',s:'?!',c:'#e6b93c'},erro:{n:'Erro',s:'?',c:'#ee8b3a'},
  chance:{n:'Chance perdida',s:'×',c:'#ec6f7c'},blunder:{n:'Blunder',s:'??',c:'#d9363e'}
};
