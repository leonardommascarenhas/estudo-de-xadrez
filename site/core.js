// Funções puras: sem tela, sem rede, sem engine.
import {Chess} from './chess.js';
import {CFG} from './config.js';
export const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const chave=fen=>fen.split(' ').slice(0,4).join(' ');
export const vez=fen=>fen.split(' ')[1];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

// Avaliações são sempre {cp} ou {mate} do ponto de vista das brancas. mate:0 vem com venc:'w'|'b'.
export function parseInfo(linha,lado){
  if(!linha.startsWith('info ')||/\b(lowerbound|upperbound)\b/.test(linha))return null;
  const m=linha.match(/\bscore (cp|mate) (-?\d+)/),pv=linha.match(/ pv (.+)$/);
  if(!m||!pv)return null;
  const v=+m[2]*(lado==='w'?1:-1)||0;
  return {mpv:+(linha.match(/\bmultipv (\d+)/)?.[1]||1),depth:+(linha.match(/\bdepth (\d+)/)?.[1]||0),
    ...(m[1]==='cp'?{cp:v}:{mate:v}),pv:pv[1].trim().split(' ')};
}
export function terminal(fen){
  const c=new Chess(fen);
  if(c.isCheckmate())return {mate:0,venc:c.turn()==='w'?'b':'w'};
  if(c.isStalemate()||c.isInsufficientMaterial())return {cp:0,fim:true};
  return null;
}
export function ep(a){ // pontos esperados das brancas, 0 a 1
  if(a.mate!==undefined)return a.mate===0?(a.venc==='w'?1:0):a.mate>0?1:0;
  return 1/(1+Math.exp(-CFG.k*clamp(a.cp,-CFG.tetoCp,CFG.tetoCp)));
}
export const epDe=(a,cor)=>cor==='w'?ep(a):1-ep(a);
export function textoAval(a){
  if(!a)return '…';
  if(a.mate!==undefined)return a.mate===0?(a.venc==='w'?'1-0':'0-1'):(a.mate>0?'M':'-M')+Math.abs(a.mate);
  return (a.cp>0?'+':a.cp<0?'−':'')+(Math.abs(a.cp)/100).toFixed(1);
}

// SEE pelas regras reais do chess.js: respeita cravadas e raio-x.
const V=CFG.valor;
function trocaEm(c,casa){
  const caps=c.moves({verbose:true}).filter(m=>m.to===casa&&m.captured);
  if(!caps.length)return 0;
  caps.sort((a,b)=>V[a.piece]-V[b.piece]||(b.promotion?V[b.promotion]:0)-(a.promotion?V[a.promotion]:0));
  const m=caps[0],g=V[m.captured]+(m.promotion?V[m.promotion]-1:0);
  c.move(m);const r=g-trocaEm(c,casa);c.undo();
  return Math.max(0,r);
}
export function maiorGanho(fen){ // maior ganho de quem joga capturando uma peça (não peão)
  const c=new Chess(fen),alvos=new Set(c.moves({verbose:true}).filter(m=>m.captured&&m.captured!=='p').map(m=>m.to));
  let g=0;for(const a of alvos)g=Math.max(g,trocaEm(c,a));return g;
}
export function sacrificio(mv){
  const cap=(mv.captured?V[mv.captured]:0)+(mv.promotion?V[mv.promotion]-1:0);
  return maiorGanho(mv.after)-cap>=CFG.brilhante.sacrificio;
}

/* lances: Move verbose do chess.js. pos[i]: {linhas:[{cp|mate,pv}], jogado?:{cp|mate}} da posição antes do lance i;
   pos[n] é a posição final. livro: Map por chave. */
export function classificar(lances,pos,livro){
  const out=[];let noLivro=true;
  for(let i=0;i<lances.length;i++){
    const m=lances[i],p=pos[i],cor=m.color;
    if(!p?.linhas?.length||!pos[i+1]?.linhas?.length){out.push(null);noLivro=noLivro&&livro.has(chave(m.after));continue}
    const uci=m.from+m.to+(m.promotion||''),best=p.linhas[0],igual=best.pv?.[0]===uci;
    const jog=igual?best:p.linhas.find(l=>l.pv?.[0]===uci)||p.jogado||pos[i+1].linhas[0];
    const eB=epDe(best,cor),eJ=epDe(jog,cor),perda=igual?0:Math.max(0,eB-eJ);
    const alt=igual?p.linhas[1]:best,e2=alt?epDe(alt,cor):null;
    noLivro=noLivro&&livro.has(chave(m.after));
    const ant=lances[i-1],pa=out[i-1];let k;
    const unico=new Chess(m.before).moves().length===1;
    if(unico)k='forcado';
    else if(noLivro)k='livro';
    else if(perda<=CFG.brilhante.perda&&eJ>=CFG.brilhante.epMin&&(e2===null||e2<CFG.brilhante.jaGanho)&&sacrificio(m))k='brilhante';
    else if(perda===0&&e2!==null&&eJ-e2>=CFG.otimo.vantagem&&eJ>=CFG.otimo.epMin&&!(m.captured&&ant?.captured&&ant.to===m.to))k='otimo';
    else if(perda===0)k='melhor';
    else if(pa&&pa.perda>=CFG.chance.erroDele&&perda>=CFG.chance.perda&&eJ>=1-pa.epAntes-CFG.chance.folga)k='chance';
    else k=CFG.faixas.find(f=>perda<=f[1])?.[0]||'blunder';
    out.push({k,perda,epAntes:eB,melhor:best.pv?.[0],igual});
  }
  return out;
}

// Método do Lichess (lila, AccuracyPercent.scala)
const win=a=>{const cp=a.mate===undefined?a.cp:ep(a)?CFG.tetoCp:-CFG.tetoCp;return 100*ep({cp})};
export const precisaoLance=(antes,depois)=>depois>=antes?100:clamp(103.1668100711649*Math.exp(-0.04354415386753951*(antes-depois))-3.166924740191411+1,0,100);
export function precisao(avals,corInicial='w'){
  const w=avals.map(win),n=w.length;if(n<2)return {w:null,b:null};
  const t=clamp(Math.floor((n-1)/10),2,8),jan=[];
  for(let i=0;i<Math.min(t,n)-2;i++)jan.push(w.slice(0,t));
  for(let i=0;i+t<=n;i++)jan.push(w.slice(i,i+t));
  const dp=a=>{const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)};
  const r={w:[],b:[]};
  for(let i=0;i<n-1;i++){
    const cor=(i%2===0)===(corInicial==='w')?'w':'b',f=x=>cor==='w'?x:100-x;
    r[cor].push([precisaoLance(f(w[i]),f(w[i+1])),clamp(dp(jan[Math.min(i,jan.length-1)]),.5,12)]);
  }
  const fim=a=>{if(!a.length)return null;
    const pond=a.reduce((s,[x,p])=>s+x*p,0)/a.reduce((s,[,p])=>s+p,0),harm=a.length/a.reduce((s,[x])=>s+1/Math.max(x,.001),0);
    return (pond+harm)/2};
  return {w:fim(r.w),b:fim(r.b)};
}

// PGN com uma ou várias partidas
export function separarPgn(txt){
  const t=txt.replace(/^\uFEFF/,'').replace(/\r/g,'').trim();
  return t?t.split(/\n\s*\n(?=\[\w+ ")/):[];
}
export function lerPartida(pgn){
  const c=new Chess();c.loadPgn(pgn);
  const h=c.getHeaders(),hist=c.history({verbose:true});
  if(h.Variant&&!/^(standard|chess|from position)$/i.test(h.Variant))throw Error('variante');
  if(!hist.length)throw Error('sem lances');
  const clk={};for(const x of c.getComments()){const m=x.comment?.match(/\[%clk ([\d:.]+)\]/);if(m)clk[x.fen]=m[1]}
  const relogios=hist.map(m=>clk[m.after]||null);
  return {h,inicio:hist[0].before,sans:hist.map(m=>m.san),relogios:relogios.some(Boolean)?relogios:null,
    chaves:hist.slice(0,30).map(m=>chave(m.before))};
}
export function jogar(inicio,sans){const c=new Chess(inicio);return sans.map(s=>c.move(s))}
export function nomeAbertura(lances,livro){let r=null;for(const m of lances){const q=livro.get(chave(m.after));if(q?.n)r=q}return r}

// Repetição espaçada: caixas de Leitner, em dias
export const INTERVALOS=[0,1,3,7,14,30,60];
export function revisar(linha,erros,agora){
  const cx=erros?0:Math.min((linha.caixa||0)+1,INTERVALOS.length-1);
  return {...linha,caixa:cx,vezes:(linha.vezes||0)+1,erros:(linha.erros||0)+erros,proxima:agora+INTERVALOS[cx]*864e5};
}

const PT={'Sicilian Defense':'Defesa Siciliana','French Defense':'Defesa Francesa',"Queen's Gambit Declined":'Gambito da Dama Recusado',"Queen's Gambit Accepted":'Gambito da Dama Aceito','Italian Game':'Abertura Italiana','English Opening':'Abertura Inglesa',"King's Gambit Accepted":'Gambito do Rei Aceito',"King's Gambit Declined":'Gambito do Rei Recusado',"King's Gambit":'Gambito do Rei',"Queen's Gambit":'Gambito da Dama',"King's Indian Defense":'Defesa Índia do Rei','Caro-Kann Defense':'Defesa Caro-Kann','Nimzo-Indian Defense':'Defesa Nimzoíndia',"Queen's Pawn Game":'Abertura do Peão da Dama',"Queen's Indian Defense":'Defesa Índia da Dama','Semi-Slav Defense':'Defesa Semieslava','Dutch Defense':'Defesa Holandesa','Benoni Defense':'Defesa Benoni','Grünfeld Defense':'Defesa Grünfeld','Alekhine Defense':'Defesa Alekhine','Scotch Game':'Abertura Escocesa','Indian Defense':'Defesa Índia','Slav Defense':'Defesa Eslava',"Petrov's Defense":'Defesa Petrov','Four Knights Game':'Quatro Cavalos','Zukertort Opening':'Abertura Zukertort','Scandinavian Defense':'Defesa Escandinava','Philidor Defense':'Defesa Philidor','Réti Opening':'Abertura Réti','Nimzowitsch Defense':'Defesa Nimzowitsch','Vienna Game':'Abertura Vienense',"Bishop's Opening":'Abertura do Bispo','Modern Defense':'Defesa Moderna',"King's Pawn Game":'Abertura do Peão do Rei','Catalan Opening':'Abertura Catalã','Pirc Defense':'Defesa Pirc','Bird Opening':'Abertura Bird','Tarrasch Defense':'Defesa Tarrasch','Polish Opening':'Abertura Polonesa',"King's Indian Attack":'Ataque Índio do Rei','Neo-Grünfeld Defense':'Defesa Neo-Grünfeld','Bogo-Indian Defense':'Defesa Bogoíndia','Hungarian Opening':'Abertura Húngara','Center Game':'Abertura do Centro','Latvian Gambit':'Gambito Letão','Ponziani Opening':'Abertura Ponziani','Vienna Gambit':'Gambito Vienense','Old Indian Defense':'Defesa Índia Antiga','Trompowsky Attack':'Ataque Trompowsky','Benko Gambit':'Gambito Benko','Owen Defense':'Defesa Owen','London System':'Sistema Londres','English Defense':'Defesa Inglesa','Three Knights Opening':'Três Cavalos','Danish Gambit':'Gambito Dinamarquês','Colle System':'Sistema Colle','Blackmar-Diemer Gambit':'Gambito Blackmar-Diemer','Englund Gambit':'Gambito Englund',"King's Knight Opening":'Abertura do Cavalo do Rei',"King's Pawn Opening":'Abertura do Peão do Rei'};
export const familia=n=>n.split(/[:,]/)[0];
export function nomePt(n){const f=familia(n);return (PT[f]||f)+n.slice(f.length)}
export const semAcento=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function lerLivro(linhas){ // linhas de livro.json: [chave, eco, nome, "e4:2200 d4:900"]
  return new Map(linhas.map(([k,e,n,m])=>[k,{e,n,m:m?m.split(' ').map(x=>{const [s,q]=x.split(':');return [s,+q]}):[]}]));
}
export function hash(s){let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}return (a>>>0).toString(36)+(b>>>0).toString(36)}
export function ritmo(tc){if(!tc||tc==='-')return '';if(tc.includes('/'))return 'Diário';const [b,i=0]=tc.split('+').map(Number),t=b+40*i;return t<180?'Bullet':t<600?'Blitz':'Rápida'}
export function montar(pgn,livro,extra={}){
  const {h,...p}=lerPartida(pgn),ms=jogar(p.inicio,p.sans),ab=nomeAbertura(ms,livro),dt=h.UTCDate||h.Date,limpo=v=>v&&!/^\?+$/.test(v)?v:'';
  return {id:h.Link||hash([h.White,h.Black,dt,h.UTCTime||'',p.sans.join(' ')].join('|')),brancas:limpo(h.White)||'Brancas',pretas:limpo(h.Black)||'Pretas',eloB:limpo(h.WhiteElo),eloP:limpo(h.BlackElo),
    res:h.Result&&h.Result!=='*'?h.Result:'',data:dt&&!dt.includes('?')?dt.split('.').reverse().join('/'):'',ord:(dt||'')+(h.UTCTime||''),url:/^https:\/\//.test(h.Link||h.Site||'')?h.Link||h.Site:'',ritmo:ritmo(h.TimeControl),
    ini:p.inicio,sans:p.sans,relogios:p.relogios,chaves:p.chaves,eco:ab?.e||'',ab:ab?.n||'',...extra};
}
export function itensDe(txt){ // PGN com uma ou várias partidas, ou o JSON mensal do chess.com
  const s=txt.trim();
  if(s[0]==='{')try{return deJson(JSON.parse(s))}catch{return []}
  return separarPgn(s).map(p=>[p,{}]);
}
export const deJson=m=>(m.games||[]).filter(g=>g.rules==='chess'&&g.pgn).map(g=>[g.pgn,{id:g.url,url:g.url,acB:g.accuracies?.white||'',acP:g.accuracies?.black||''}]);
/* Análise em dois passes, igual no navegador e no servidor. rodar(indices, f, aviso) distribui f(motor,i) entre os motores. */
export async function analisarPartida({lances,ini,perfil,livro,rodar,fase=()=>{},pos=Array(lances.length+1).fill(null)}){
  const pf=perfil,n=lances.length,uci=m=>m.from+m.to+(m.promotion||'');
  const em=i=>({inicio:ini,ucis:lances.slice(0,i).map(uci),fen:i?lances[i-1].after:ini});
  const enxuga=r=>({prof:r.prof,linhas:r.linhas.map(l=>({...l,...(l.pv?{pv:l.pv.slice(0,10)}:{})}))});
  await rodar([...Array(n+1).keys()],async(m,i)=>{pos[i]=enxuga(await m.buscar(em(i),{prof:pf.p1,mpv:2}))},f=>fase(1,f));
  const crit=classificar(lances,pos,livro).flatMap((c,i)=>c&&!['forcado','livro'].includes(c.k)&&(c.perda>=CFG.critico||['brilhante','otimo','chance'].includes(c.k))?[i]:[]);
  await rodar(crit,async(m,i)=>{const r=enxuga(await m.buscar(em(i),{prof:pf.p2,mpv:2})),u=uci(lances[i]);
    if(!r.linhas.some(l=>l.pv?.[0]===u)){const {pv,...a}=(await m.buscar(em(i),{prof:pf.p2,mpv:1,so:u})).linhas[0];r.jogado=a}pos[i]=r},f=>fase(2,f,crit.length));
  return pos;
}
