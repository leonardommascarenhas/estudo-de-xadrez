// Lê cursos/*.txt, confere cada lance e grava site/cursos.json. Com o caminho do Stockfish, confere também a qualidade dos seus lances.
import fs from 'fs';import {Chess} from '../site/chess.js';import {chave,hash,ep,jogar,START} from '../site/core.js';
const cursos=[];let c,cap;
for(const f of ['brancas','pretas'])for(const [n,l0] of fs.readFileSync(new URL(`../cursos/${f}.txt`,import.meta.url),'utf8').split('\n').entries()){
  const l=l0.trim();if(!l)continue;
  if(l[0]==='@'){const [id,cor,nome,nivel,frase]=l.slice(1).split('|');cursos.push(c={id,cor,nome,nivel,frase,notas:{},linhas:[]});continue}
  if(l[0]==='#'){cap=l.slice(1);continue}
  const i=l.indexOf('|'),nome=l.slice(0,i),b=new Chess(),s=[];
  for(const [t] of l.slice(i+1).matchAll(/\{[^}]*\}|\S+/g)){
    if(t[0]==='{'){const k=chave(b.fen());if(!c.notas[k])c.notas[k]=t.slice(1,-1).trim();else if(c.notas[k]!==t.slice(1,-1).trim())console.log(`nota repetida ${f}:${n+1} ${t}`);continue}
    try{s.push(b.move(t).san)}catch{console.log(`ILEGAL ${f}:${n+1} ${nome}: ${s.join(' ')} >> ${t}`);process.exitCode=1;break}}
  // a linha termina em um lance seu
  while(s.length&&(s.length%2===1)!==(c.cor==='w'))s.pop();
  c.linhas.push({id:hash(c.cor+s.join(' ')),cap,nome,sans:s.join(' ')});
}
for(const c of cursos){const v=new Set();for(const l of c.linhas){if(v.has(l.sans))console.log('repetida',c.id,l.nome);v.add(l.sans)}
  const m=new Map();for(const l of c.linhas){const ms=jogar(START,l.sans.split(' '));for(const x of ms)if(x.color===c.cor){const k=chave(x.before);if(m.has(k)&&m.get(k)!==x.san)console.log(`CONFLITO ${c.id} ${l.nome}: ${m.get(k)} x ${x.san}`);m.set(k,x.san)}}}
const saida=new URL('../site/cursos.json',import.meta.url),antes=new Map((fs.existsSync(saida)?JSON.parse(fs.readFileSync(saida)):[]).map(c=>[c.id,c]));
for(const c of cursos){
  // pos: em cada posição sua, os lances que o curso aceita. av: avaliação de cada posição, do ponto de vista das brancas.
  const todas=c.linhas.map(l=>jogar(START,l.sans.split(' ')));c.pos={};c.av={};const velho=antes.get(c.id)?.av||{};
  for(const ms of todas)for(const m of ms){const k=chave(m.after);if(k in velho)c.av[k]=velho[k];
    if(m.color===c.cor){const q=c.pos[chave(m.before)]||=[];if(!q.includes(m.san))q.push(m.san)}}
  // capa: segue o lance da maioria das linhas até o caminho se dividir
  let g=todas,n=0;for(;;){const f=new Map();for(const ms of g)if(ms[n])f.set(ms[n].san,(f.get(ms[n].san)||0)+1);
    const [s,q]=[...f].sort((a,b)=>b[1]-a[1])[0]||[];if(!s||q<todas.length*.5)break;g=g.filter(ms=>ms[n]?.san===s);n++}
  const m=g[0][n-1];c.capa={fen:m.after.split(' ')[0],de:m.from,para:m.to,k:chave(m.after)};
}
const gravar=()=>fs.writeFileSync(saida,'[\n'+cursos.map(c=>JSON.stringify(c)).join(',\n')+'\n]\n');gravar();
console.log(cursos.length,'cursos',cursos.reduce((n,c)=>n+c.linhas.length,0),'linhas');
if(process.argv[2]){
  const {MotorNativo}=await import('../servidor/motor.mjs');const ms=[1,2,3,4].map(()=>new MotorNativo(process.argv[2]));const ts=new Map();
  for(const c of cursos)for(const l of c.linhas){const js=jogar(START,l.sans.split(' '));js.forEach((m,i)=>{if(i>3)ts.set(chave(m.before)+m.san,{c,l,m,i,js})})}
  const q=[...ts.values()],av=new Map(),out=[];const u=m=>m.from+m.to+(m.promotion||'');
  await Promise.all(ms.map(async e=>{for(let t;t=q.shift();){const pos={inicio:START,ucis:t.js.slice(0,t.i).map(u),fen:t.m.before};
    const a=await e.buscar(pos,{prof:14,mpv:1});if(a.linhas[0].pv[0]===u(t.m))continue;const b=await e.buscar(pos,{prof:14,mpv:1,so:u(t.m)});
    const s=t.m.color==='w'?1:-1,p=s*(ep(a.linhas[0])-ep(b.linhas[0])),meu=t.m.color===t.c.cor;const best=new Chess(t.m.before).move({from:a.linhas[0].pv[0].slice(0,2),to:a.linhas[0].pv[0].slice(2,4),promotion:a.linhas[0].pv[0][4]}).san;
    if(p>(meu?.045:.15))out.push(`${meu?'MEU':'dele'} ${p.toFixed(3)} ${t.c.id} / ${t.l.nome}: ${Math.floor(t.i/2)+1}${t.i%2?'...':'.'}${t.m.san} (melhor ${best}) ${a.linhas[0].cp??'M'+a.linhas[0].mate} -> ${b.linhas[0].cp??'M'+b.linhas[0].mate}`)}}));
  // avaliações para a barra do treino
  const fens=new Map();for(const c of cursos)for(const l of c.linhas){const js=jogar(START,l.sans.split(' '));js.forEach((m,i)=>fens.set(chave(m.after),{inicio:START,ucis:js.slice(0,i+1).map(u),fen:m.after}))}
  const fila=[...fens],vals=new Map();
  await Promise.all(ms.map(async e=>{for(let t;t=fila.shift();){const a=(await e.buscar(t[1],{prof:14,mpv:1})).linhas[0];vals.set(t[0],a.cp??(a.mate>0||a.venc==='w'?3000:-3000))}}));
  for(const c of cursos)for(const l of c.linhas)for(const m of jogar(START,l.sans.split(' ')))c.av[chave(m.after)]=vals.get(chave(m.after));
  gravar();
  console.log(out.sort().join('\n'));ms.forEach(m=>m.fechar());
}
