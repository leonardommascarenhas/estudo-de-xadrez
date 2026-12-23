import {Chess} from './chess.js';
import * as C from './core.js';
import {CFG,CLASSES} from './config.js';
import {Motor,carregar} from './engine.js';
import {Tabuleiro} from './tabuleiro.js';
import {partidas,repertorio as rep,pref} from './dados.js';
import {LOCAL,E,api,ouvir,MotorRemoto} from './local.js';

const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const FIG={K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞'},fig=s=>esc(s).replace(/[KQRBN]/g,c=>`<span class="f">${FIG[c]}\uFE0E</span>`);
const ABAS=['revisao','aberturas','treino','partidas'];
const PERFIS=LOCAL?CFG.perfisPc:CFG.perfis;
const S={aba:'revisao',inicio:C.START,linha:[],ply:0,jogo:null,ramo:null,lado:'w',motor:false,mpv:pref.ler('mpv',3),fundo:false,perfil:pref.ler('perfil','profundo'),jogador:pref.ler('jogador',''),limite:60};
let livro=new Map(),aberturas=[],jogos=[],T=null,vivoL=null,pedido=0,lote=null;

const fenEm=(p=S.ply)=>p?S.linha[p-1].after:S.inicio;
const uci=m=>m.from+m.to+(m.promotion||'');
const posicao=(ini,ms,p)=>({inicio:ini,ucis:ms.slice(0,p).map(uci),fen:p?ms[p-1].after:ini});
function sanPv(fen,pv,max=8){const c=new Chess(fen),o=[];for(const u of (pv||[]).slice(0,max)){try{o.push(c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}))}catch{break}}return o}
const numero=(fen,sempre)=>{const f=fen.split(' ');return f[1]==='w'?f[5]+'.':sempre?f[5]+'…':''};
const textoPv=ms=>ms.map((m,i)=>`${numero(m.before,i===0)?`<small>${numero(m.before,i===0)}</small>`:''}${fig(m.san)}`).join(' ');
function aviso(t){const a=$('aviso');a.textContent=t;a.hidden=false;clearTimeout(aviso.t);aviso.t=setTimeout(()=>a.hidden=true,4500)}

// ---------- tabuleiro e navegação
const tab=new Tabuleiro($('tab'),m=>S.aba==='treino'&&T?lanceTreino(m):lance(m));
function lance(m){
  const c=new Chess(fenEm()),r=c.move(m),prox=S.linha[S.ply];
  if(prox?.san!==r.san){if(S.jogo&&S.ramo===null)S.ramo=S.ply;S.linha=[...S.linha.slice(0,S.ply),r]}
  S.ply++;tudo();
}
function ir(p){p=Math.max(0,Math.min(S.linha.length,p));if(p===S.ply)return;S.ply=p;tudo()}
function voltarPartida(){S.linha=S.jogo.lances;S.ply=S.ramo;S.ramo=null;tudo()}
function abrirLinha(sans,ini=C.START){S.jogo=null;S.ramo=null;S.inicio=ini;S.linha=C.jogar(ini,sans);S.ply=S.linha.length;tudo()}
function abrirJogo(j,ply=0){
  j.lances||=C.jogar(j.ini,j.sans);S.jogo=j;S.ramo=null;S.inicio=j.ini;S.linha=j.lances;S.ply=ply;S.lado=j.pretas===S.jogador?'b':'w';T=null;irAba('revisao');carregarAnalise(j);
}
async function carregarAnalise(j,denovo){ // no PC, a análise fica no banco
  if(!LOCAL||j.exemplo||!(denovo||j.temAn&&!j.an))return;
  try{const an=await api('analise?id='+encodeURIComponent(j.id));if(an){j.an=an;j.temAn=true;j.cl=null;if(S.jogo===j){pintaRevisao();pintaTab();pintaMotor()}}}catch(e){aviso(e.message)}
}
function classes(j){if(!j?.an)return [];return j.cl||=C.classificar(j.lances||=C.jogar(j.ini,j.sans),j.an.pos,livro)}
const naPartida=()=>S.jogo&&(S.ramo===null||S.ply<=S.ramo);

function pintaTab(){
  if(S.aba==='treino'&&T){pintaTreino();return}
  const ult=S.linha[S.ply-1],cl=naPartida()&&S.ply?classes(S.jogo)[S.ply-1]:null,k=cl&&CLASSES[cl.k],setas=[];
  const ruim=cl&&['imprecisao','erro','chance','blunder'].includes(cl.k);
  if(ruim&&cl.melhor)setas.push({de:cl.melhor.slice(0,2),para:cl.melhor.slice(2,4),cor:'#5fae57d9'});
  else if(S.aba!=='treino'&&S.aba!=='partidas'){const l=linhasAtuais()?.linhas?.[0];if(l?.pv?.[0])setas.push({de:l.pv[0].slice(0,2),para:l.pv[0].slice(2,4),cor:'#ff7a59cc'})}
  tab.set({fen:fenEm(),lado:S.lado,ultimo:ult,setas,selo:k&&{casa:ult.to,s:k.s,c:k.c},anima:S.ply===pintaTab.p+1});pintaTab.p=S.ply;
  $('tab').setAttribute('aria-label',`Tabuleiro, ${C.vez(fenEm())==='w'?'brancas':'pretas'} jogam${ult?`, último lance ${ult.san}`:''}`);
}
// ---------- engine ao vivo
let vivoR=null; // {fen,linhas,prof}
function linhasAtuais(){
  const f=fenEm();if(S.motor&&vivoR?.fen===f&&vivoR.linhas.length)return vivoR;
  if(naPartida()&&S.jogo.an?.pos[S.ply])return S.jogo.an.pos[S.ply];
  return null;
}
async function vivo(){
  const id=++pedido;vivoL?.parar();
  if(!S.motor||S.aba==='treino'||S.aba==='partidas')return;
  const pos=posicao(S.inicio,S.linha,S.ply);
  if(vivoR?.fen!==pos.fen)vivoR={fen:pos.fen,linhas:[],prof:0};
  try{
    if(!vivoL){vivoL=LOCAL?new MotorRemoto():new Motor(64);$('prof').textContent='carregando motor…'}
    let q=0;const mostra=(l,p)=>{if(id!==pedido)return;vivoR={fen:pos.fen,linhas:[...l],prof:p};if(!q)q=requestAnimationFrame(()=>{q=0;if(id===pedido){pintaMotor();pintaTab()}})};
    const r=await vivoL.buscar(pos,{prof:S.fundo?0:LOCAL?26:22,mpv:S.mpv,info:mostra,cancelado:()=>id!==pedido});
    if(r&&id===pedido){vivoR={fen:pos.fen,...r,fim:true};pintaMotor();pintaTab()}
  }catch(e){if(id===pedido){vivoL?.fechar();vivoL=null;S.motor=false;aviso(LOCAL?e.message:'Não consegui iniciar o Stockfish neste navegador.');console.error(e);pintaMotor()}}
}
function pintaMotor(){
  const r=linhasAtuais(),a=r?.linhas?.[0],v=a?C.ep(a):.5,tr=S.aba==='treino';
  $('barra').style.visibility=a&&!tr?'visible':'hidden';$('barra').classList.toggle('inv',S.lado==='b');
  $('barraB').style.height=v*100+'%';$('barraT').textContent=a?C.textoAval(a).replace('+','').replace('−',''):'';$('barraT').className=v>=.5?'b':'p';
  $('barra').setAttribute('aria-label',a?'Avaliação '+C.textoAval(a):'Sem avaliação');
  $('ligar').setAttribute('aria-pressed',S.motor);$('ligar').textContent=S.motor?'Stockfish ligado':'Ligar Stockfish';
  $('fundo').hidden=!S.motor;$('fundo').setAttribute('aria-pressed',S.fundo);$('fundo').textContent=S.fundo?'Parar':'Ir mais fundo';
  $('prof').textContent=r?.prof?'profundidade '+r.prof:S.motor?'calculando…':'';
  $('linhas').innerHTML=r?r.linhas.map((l,i)=>`<li>${l.pv?`<button data-pv="${i}"><b class="${C.ep(l)>=.5?'b':'p'}">${C.textoAval(l)}</b><span>${textoPv(sanPv(fenEm(),l.pv))}</span></button>`:`<p>${l.mate===0?'Xeque-mate.':'Empate.'}</p>`}</li>`).join(''):'';
}
// ---------- revisão
function pintaRevisao(){
  const j=S.jogo;$('semJogo').hidden=!!j;$('comJogo').hidden=!j;
  $('variante').hidden=S.ramo===null;
  const topo=S.lado==='w'?'b':'w',pl=c=>{if(!j)return `<b>${c==='w'?'Brancas':'Pretas'}</b>`;const n=c==='w'?j.brancas:j.pretas,e=c==='w'?j.eloB:j.eloP;
    let rel='';if(j.relogios&&naPartida())for(let i=S.ply-1;i>=0;i--)if(j.lances[i].color===c){rel=j.relogios[i];break}
    return `<b>${esc(n)}</b>${e?` <span>${esc(e)}</span>`:''}${rel?`<time>${esc(rel.replace(/^0:/,''))}</time>`:''}`};
  $('pTopo').innerHTML=pl(topo);$('pBase').innerHTML=pl(S.lado);
  pintaLances();if(!j)return;
  const cl=classes(j),an=j.an,rod=LOCAL?E.atual?.id===j.id||E.fila.includes(j.id):lote?.jogo===j,ok=an&&(LOCAL||!rod);
  $('jInfo').innerHTML=`${esc([j.res,j.data,j.ritmo].filter(Boolean).join(' · '))}${j.ab?`<br>${esc(j.eco)} ${esc(C.nomePt(j.ab))}`:''}${j.exemplo?'<br>Partida de exemplo, já analisada.':''}${j.url?` · <a href="${esc(j.url)}" target="_blank" rel="noopener">abrir original</a>`:''}`;
  $('analisar').hidden=!!(LOCAL&&j.exemplo);$('analisar').textContent=rod?'Cancelar':an?'Analisar de novo':'Analisar partida';$('perfil').disabled=!!lote;
  $('prog').hidden=!rod;if(LOCAL&&rod)pintaProgresso(E.atual?.id===j.id?E.atual:{frac:0,texto:`Na fila, ${E.fila.indexOf(j.id)+1}ª posição`});$('resumo').hidden=!ok;
  if(ok){
    const p=C.precisao(an.pos.map(x=>x.linhas[0]),C.vez(j.ini)),n={};
    cl.forEach((c,i)=>{if(c){const q=n[c.k]||={w:0,b:0};q[j.lances[i].color]++}});
    $('resumo').innerHTML=`<div class="prec"><p><span>${esc(j.brancas)}</span><strong>${p.w?.toFixed(1)??'–'}</strong>${j.acB?`<small>chess.com ${esc(j.acB)}</small>`:''}</p><em>Precisão</em><p><span>${esc(j.pretas)}</span><strong>${p.b?.toFixed(1)??'–'}</strong>${j.acP?`<small>chess.com ${esc(j.acP)}</small>`:''}</p></div>
      <div class="cont">${Object.entries(CLASSES).filter(([k])=>n[k]).map(([k,c])=>`<button data-k="${k}:w" ${n[k].w?'':'disabled'}>${n[k].w}</button><span><i style="background:${c.c}">${c.s}</i>${c.n}</span><button data-k="${k}:b" ${n[k].b?'':'disabled'}>${n[k].b}</button>`).join('')}</div>`;
  }
  pintaGrafico();pintaComentario(cl);
}
function pintaComentario(cl){
  const el=$('coment'),i=S.ply-1,c=naPartida()&&i>=0?cl[i]:null;
  if(!c){el.innerHTML=S.ramo!==null&&S.ply>S.ramo?'<p>Você está em uma variante. Ligue o Stockfish para avaliar.</p>':S.jogo.an&&!S.ply?'<p>Avance com as setas do teclado ou toque em um lance.</p>':'';return}
  const m=S.jogo.lances[i],k=CLASSES[c.k],mel=!c.igual&&c.melhor&&!['livro','forcado'].includes(c.k)?S.jogo.an.pos[i].linhas[0]:null;
  const pt=Math.round(c.perda*100);
  el.innerHTML=`<p><i style="background:${k.c}">${k.s}</i><b>${numero(m.before,true)} ${fig(m.san)}</b> ${k.n.toLowerCase()}${pt>=1&&!c.igual&&c.k!=='livro'?`, perdeu ${pt} ${pt===1?'ponto':'pontos'} de chance de vitória`:''}.</p>${mel?`<p>Melhor era <b>${fig(sanPv(m.before,mel.pv,1)[0]?.san||'')}</b> (${C.textoAval(mel)}): ${textoPv(sanPv(m.before,mel.pv,6))}</p>`:''}`;
}
function pintaLances(){
  const cl=S.jogo?classes(S.jogo):[];let h='';
  S.linha.forEach((m,i)=>{
    if(m.color==='w'||i===0)h+=`${i?'</li>':''}<li><span>${m.before.split(' ')[5]}</span>${m.color==='b'?'<em>…</em>':''}`;
    const c=S.jogo&&(S.ramo===null||i<S.ramo)?cl[i]:null,k=c&&CLASSES[c.k];
    h+=`<button data-i="${i+1}"${i+1===S.ply?' aria-current="true"':''}${S.ramo!==null&&i>=S.ramo?' class="var"':''}>${fig(m.san)}${k&&!['melhor','excelente','bom','livro','forcado'].includes(c.k)?`<i style="background:${k.c}" title="${k.n}">${k.s}</i>`:''}</button>`;
  });
  for(const id of ['lances','lancesA']){const l=$(id);l.innerHTML=h?h+'</li>':'<p>Mova as peças no tabuleiro para começar.</p>';
    const a=l.querySelector('[aria-current]');if(a){const t=a.offsetTop-l.offsetTop;if(t<l.scrollTop||t>l.scrollTop+l.clientHeight-44)l.scrollTop=t-l.clientHeight/2}else l.scrollTop=0}
}
function pintaGrafico(){
  const g=$('graf'),j=S.jogo,a=j?.an;g.hidden=!a;if(!a)return;
  const W=g.clientWidth||340,H=90,n=j.sans.length,x=i=>i/n*W,cl=classes(j);
  const pts=a.pos.map((p,i)=>p?[x(i),H-C.ep(p.linhas[0])*H]:null).filter(Boolean);
  g.setAttribute('viewBox',`0 0 ${W} ${H}`);
  g.innerHTML=(pts.length?`<path d="M${pts[0][0]},${H}L${pts.map(p=>p.map(v=>v.toFixed(1)).join()).join('L')}L${pts.at(-1)[0]},${H}Z" fill="#efe6ea"/>`:'')+`<line x1="0" x2="${W}" y1="${H/2}" y2="${H/2}" stroke="#ff7a59" stroke-opacity=".6"/>`+
    cl.map((c,i)=>c&&['brilhante','otimo','erro','chance','blunder'].includes(c.k)?`<circle cx="${x(i+1)}" cy="${H-C.ep(a.pos[i+1].linhas[0])*H}" r="4" fill="${CLASSES[c.k].c}" stroke="#2a2130"/>`:'').join('')+
    (S.ramo===null?`<line x1="${x(S.ply)}" x2="${x(S.ply)}" y1="0" y2="${H}" stroke="#ff7a59" stroke-width="2"/>`:'');
}
function pintaProgresso({frac,texto}){$('progB').style.width=frac*100+'%';$('progT').textContent=texto}
async function analisar(){
  const j=S.jogo;
  if(LOCAL){const rod=E.atual?.id===j.id||E.fila.includes(j.id);api(rod?'cancelar':'analisar',rod?{id:j.id}:{ids:[j.id],perfil:S.perfil}).catch(e=>aviso(e.message));return}
  if(lote){lote.fim=true;lote.ms.forEach(m=>m.fechar());return}
  const ms=[],eu=lote={jogo:j,fim:false,ms},antigo=j.an,pos=Array(j.sans.length+1).fill(null);j.an={perfil:S.perfil,pos};j.cl=null;pintaRevisao();
  const nucleos=Math.max(1,Math.min(6,(navigator.hardwareConcurrency||2)-1));
  try{
    pintaProgresso({frac:0,texto:'Baixando o motor (1,8 MB)…'});await carregar(b=>pintaProgresso({frac:b/1845971*.02,texto:'Baixando o motor…'}));
    for(let i=0;i<nucleos;i++)ms.push(new Motor(32));
    let q=0;const pinta=()=>{if(!q)q=setTimeout(()=>{q=0;if(lote===eu){j.cl=null;pintaGrafico()}},300)};
    const rodar=async(ids,f,av)=>{let k=0,ok=0;await Promise.all(ms.map(async m=>{while(k<ids.length&&!eu.fim){await f(m,ids[k++]);av(++ok/ids.length);pinta()}}));if(eu.fim)throw Error('cancelado')};
    await C.analisarPartida({lances:j.lances,ini:j.ini,perfil:PERFIS[S.perfil],livro,rodar,pos,fase:(n,f,c)=>pintaProgresso(n===1?{frac:.02+f*.58,texto:`Varrendo a partida, ${Math.round(f*100)}%`}:{frac:.6+f*.4,texto:`Aprofundando ${c} lances críticos, ${Math.round(f*100)}%`})});
    j.cl=null;if(!j.exemplo)await partidas.salvar([guardar(j)]);
  }catch(e){j.an=antigo;j.cl=null;if(!eu.fim){console.error(e);aviso('A análise parou: '+e.message)}}
  ms.forEach(m=>m.fechar());lote=null;tudo();
}
const guardar=({lances,cl,...j})=>j;

// ---------- aberturas
const eJogador=n=>S.jogador&&n===S.jogador;
function minhas(chave,cor){ // lances das partidas do jogador nesta posição
  const r=new Map();for(const j of jogos){if(!eJogador(cor==='w'?j.brancas:j.pretas))continue;
    const i=j.chaves.indexOf(chave);if(i<0)continue;const q=r.get(j.sans[i])||{n:0,p:0};q.n++;q.p+=pontos(j,cor);r.set(j.sans[i],q)}
  return r;
}
const pontos=(j,cor)=>j.res==='1/2-1/2'?.5:(j.res==='1-0')===(cor==='w')?1:0;
function pintaAberturas(){
  const fen=fenEm(),k=C.chave(fen),q=livro.get(k),nome=C.nomeAbertura(S.linha.slice(0,S.ply),livro);
  $('abNome').textContent=nome?C.nomePt(nome.n):S.ply?'Sem nome no livro':'Posição inicial';
  $('abEco').textContent=nome?`${nome.e}${q?'':' · fora do livro a partir daqui'}`:'';
  const meus=minhas(k,S.lado),ms=new Map((q?.m||[]).map(([s,n])=>[s,n]));for(const s of meus.keys())if(!ms.has(s))ms.set(s,0);
  const cont=[...ms].sort((a,b)=>(meus.get(b[0])?.n||0)-(meus.get(a[0])?.n||0)||b[1]-a[1]);
  const tem=S.jogador&&jogos.length;
  $('abQuem').textContent=tem?`Resultados de ${S.jogador} de ${S.lado==='w'?'brancas':'pretas'}. Gire o tabuleiro para trocar a cor.`:'Importe partidas para ver aqui seus resultados em cada lance.';
  $('cont').innerHTML=cont.length?cont.map(([s,n])=>{let d='';try{const c=new Chess(fen);const m=c.move(s);d=livro.get(C.chave(m.after))?.n||''}catch{}
    const g=meus.get(s);return `<li><button data-san="${esc(s)}"><b>${fig(s)}</b><span>${d?esc(nome&&C.familia(d)===C.familia(nome.n)&&d.includes(': ')?d.slice(d.indexOf(': ')+2):C.nomePt(d)):n?`${n} ${n===1?'linha':'linhas'} no livro`:'Fora do livro'}</span>${g?`<em title="${g.n} partidas"><u style="width:${g.p/g.n*100}%"></u></em><small>${Math.round(g.p/g.n*100)}% em ${g.n}</small>`:''}</button></li>`}).join(''):'<li><p>O livro termina aqui. Ligue o Stockfish para continuar explorando.</p></li>';
  $('addRep').disabled=S.inicio!==C.START||S.ply<2;$('addRep').textContent=`Treinar esta linha de ${S.lado==='w'?'brancas':'pretas'}`;
}
const POP=['Italian Game: Giuoco Piano','Ruy Lopez: Closed','Scotch Game: Classical Variation','Sicilian Defense: Najdorf Variation','Sicilian Defense: Dragon Variation','French Defense: Winawer Variation','Caro-Kann Defense: Advance Variation','Scandinavian Defense: Mieses-Kotroc Variation',"Queen's Gambit Declined: Exchange Variation",'London System',"King's Indian Defense: Orthodox Variation",'Nimzo-Indian Defense: Classical Variation'];
function pintaBusca(){
  const t=C.semAcento($('busca').value.trim()),el=$('achados');
  let r;if(!t){const v=new Set();r=POP.flatMap(p=>{const a=aberturas.find(a=>a[1]===p)||aberturas.find(a=>a[1].startsWith(p));return a&&!v.has(a)?(v.add(a),[a]):[]})}
  else{const ps=t.split(/\s+/);r=aberturas.filter(a=>ps.every(p=>a[3].includes(p))).sort((a,b)=>a[2].length-b[2].length).slice(0,40)}
  $('buscaT').textContent=t?(r.length?`${r.length===40?'Primeiras 40':r.length} encontradas`:'Nenhuma abertura com esse nome'):'Para começar';
  el.innerHTML=r.map(a=>`<li><button data-ab="${esc(a[2])}"><b>${esc(C.nomePt(a[1]))}</b><small>${a[0]} · ${fig(numerada(a[2]))}</small></button></li>`).join('');
}
const numerada=s=>s.split(' ').map((x,i)=>i%2?x:`${i/2+1}.${x}`).join(' ');

// ---------- treino
const linhaDe=l=>l.sans.split(' '),vencidas=()=>[...rep.linhas.values()].filter(l=>(l.proxima||0)<=Date.now()).sort((a,b)=>(a.proxima||0)-(b.proxima||0));
function addRep(){
  const sans=S.linha.slice(0,S.ply).map(m=>m.san).join(' '),id=(S.lado+C.hash(sans));
  if(rep.linhas.has(id)){aviso('Essa linha já está no seu repertório.');return}
  const a=C.nomeAbertura(S.linha.slice(0,S.ply),livro);
  rep.salvar({id,cor:S.lado,sans,nome:a?a.n:'Linha própria',caixa:0,proxima:0,vezes:0,erros:0});aviso('Linha adicionada ao treino.');
}
function treinar(l,fila=[]){T={l,ms:C.jogar(C.START,linhaDe(l)),i:0,erros:0,aqui:0,fila,msg:''};adversario();tudo()}
function adversario(){
  const t=T;if(t.i>=t.ms.length){fimTreino();return}
  if(t.ms[t.i].color===t.l.cor)return;
  t.espera=true;setTimeout(()=>{if(T!==t)return;t.espera=false;t.i++;if(t.i>=t.ms.length)fimTreino();tudo()},t.i?450:700);
}
function fimTreino(){T.fim=true;const n=C.revisar(rep.linhas.get(T.l.id)||T.l,T.erros,Date.now());T.prox=Math.max(0,Math.round((n.proxima-Date.now())/864e5));rep.salvar(n)}
function lanceTreino(m){
  const t=T,certo=t.ms[t.i],fen=t.i?t.ms[t.i-1].after:C.START,r=new Chess(fen).move(m);
  if(r.san===certo.san){t.i++;t.aqui=0;t.msg='';adversario();tudo();return}
  t.aqui++;t.erros++;
  const pre=t.ms.slice(0,t.i).map(x=>x.san).join(' '),outra=[...rep.linhas.values()].some(l=>l.cor===t.l.cor&&(l.sans+' ').startsWith((pre?pre+' ':'')+r.san+' '));
  t.msg=`${fig(r.san)} ${outra?'está em outra linha sua, mas não nesta':'não é o lance desta linha'}.${t.aqui>1?` O lance é ${fig(certo.san)}.`:' Tente de novo.'}`;
  if(outra)t.erros--;tudo();return false;
}
function pintaTreino(){
  const t=T,ult=t.ms[t.i-1],c=t.ms[t.i];
  tab.set({fen:ult?ult.after:C.START,lado:t.l.cor,ultimo:ult,trava:t.fim||t.espera,anima:true,setas:t.aqui>1&&c?[{de:c.from,para:c.to,cor:'#ff7a59cc'}]:[]});
}
function pintaPainelTreino(){
  const v=vencidas(),todas=[...rep.linhas.values()].sort((a,b)=>a.nome.localeCompare(b.nome));
  $('sessao').hidden=!T;$('treinar').hidden=!!T||!v.length;$('treinar').textContent=v.length===1?'Treinar 1 linha':`Treinar ${v.length} linhas`;
  if(T){const n=T.ms.filter(m=>m.color===T.l.cor).length,f=T.ms.slice(0,T.i).filter(m=>m.color===T.l.cor).length;
    $('sessao').innerHTML=`<h3>${esc(C.nomePt(T.l.nome))}</h3><p>${T.fim?(T.erros?`Linha completa, com ${T.erros} ${T.erros===1?'erro':'erros'}. Ela volta ainda hoje.`:`Linha completa sem erros. Próxima revisão em ${T.prox} ${T.prox===1?'dia':'dias'}.`):T.msg||(T.espera?'O adversário joga…':`Sua vez, de ${T.l.cor==='w'?'brancas':'pretas'}. Qual é o lance?`)}</p><div class="trilho"><u style="width:${f/n*100}%"></u></div>
    <div class="acoes">${T.fim?`${T.fila.length?'<button class="cheio" data-t="prox">Próxima linha</button>':''}<button data-t="rep">Repetir</button>`:'<button data-t="dica">Mostrar lance</button>'}<button data-t="sair">Sair do treino</button></div>`}
  $('repVazio').hidden=!!todas.length;
  $('repOnde').textContent=todas.length?(rep.onde==='conta'?'Repertório salvo na sua conta.':rep.onde==='pc'?`Repertório ${S.jogador?'de '+S.jogador+' ':''}salvo neste PC.`:rep.onde==='falhou'?'Não consegui salvar a última mudança no PC.':'Repertório salvo só neste navegador.'):'';
  $('repLista').innerHTML=todas.map(l=>{const d=Math.ceil(((l.proxima||0)-Date.now())/864e5);
    return `<li><button data-l="${esc(l.id)}"><b>${esc(C.nomePt(l.nome))}</b><small>${l.cor==='w'?'Brancas':'Pretas'} · ${fig(numerada(l.sans))}</small><small>${d<=0?(l.vezes?'Revisar agora':'Nova'):`Volta em ${d} ${d===1?'dia':'dias'}`}</small></button><button class="x" data-x="${esc(l.id)}" aria-label="Remover linha">×</button></li>`}).join('');
}
// ---------- partidas
async function importar(txt){
  if(LOCAL){
    try{$('impT').textContent='Importando…';const r=await api('importar',{texto:txt});
      if(!r.total)aviso('Não encontrei partidas nesse texto.');else if(r.ruins===r.total)aviso('Não consegui ler esse PGN. Confira se copiou a partida inteira.');
      else{await recarregar();$('pgn').value='';const j=r.unica&&jogos.find(j=>j.id===r.unica);if(j)abrirJogo(j);else{aviso(`${r.novas} partidas novas importadas.`);tudo()}}
    }catch(e){aviso(e.message)}$('impT').textContent='';return}
  const itens=C.itensDe(txt);
  if(!itens.length){aviso('Não encontrei partidas nesse texto.');return}
  const novos=[],ids=new Map(jogos.map(j=>[j.id,j]));let ruim=0;
  for(let i=0;i<itens.length;i++){
    try{const j=C.montar(itens[i][0],livro,itens[i][1]);if(!ids.has(j.id)){ids.set(j.id,j);novos.push(j)}else if(itens.length===1)novos.push(ids.get(j.id))}catch(e){ruim++}
    if(i%8===7){$('impT').textContent=`Lendo ${i+1} de ${itens.length}…`;await new Promise(r=>setTimeout(r))}
  }
  $('impT').textContent='';
  if(!novos.length){aviso(ruim===itens.length?'Não consegui ler esse PGN. Confira se copiou a partida inteira.':'Essas partidas já estavam importadas.');return}
  const so=itens.length===1;await partidas.salvar(novos.map(guardar));jogos=[...new Map([...jogos,...novos].map(j=>[j.id,j])).values()].sort((a,b)=>b.ord.localeCompare(a.ord));
  if(!S.jogador){const u=C.semAcento($('usuario').value.trim()),n=nomes();S.jogador=n.find(x=>C.semAcento(x)===u)||(jogos.length>1?n[0]:'')||'';pref.gravar('jogador',S.jogador)}
  $('pgn').value='';
  if(so)abrirJogo(novos[0]);else{aviso(`${novos.length} partidas importadas${ruim?`, ${ruim} ignoradas (variantes ou sem lances)`:''}.`);tudo()}
}
async function recarregar(){ // lista do banco do PC, mantendo a partida aberta
  const l=await api('partidas'),velhos=new Map(jogos.map(j=>[j.id,j]));
  jogos=l.map(j=>{const v=velhos.get(j.id);return v?Object.assign(v,j):j});escolheJogador();
}
function escolheJogador(){if(S.jogador||!E.usuarios.length)return;const u=E.usuarios[0].toLowerCase();S.jogador=nomes().find(n=>n.toLowerCase()===u)||'';if(S.jogador){pref.gravar('jogador',S.jogador);rep.trocar(S.jogador)}}
function pintaPc(){
  if(!LOCAL)return;const s=E.sync;$('sincronizar').disabled=s.rodando||!E.usuarios.length;$('sincronizar').textContent=s.rodando?'Sincronizando…':'Sincronizar agora';
  $('syncT').textContent=s.rodando?s.texto:s.erro?'Não deu certo: '+s.erro:s.em?`${s.texto}. Última vez às ${new Date(s.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:'';
  if(document.activeElement!==$('usuarios'))$('usuarios').value=E.usuarios.join(', ');
  $('nucleos').innerHTML=Array.from({length:E.maxNucleos||1},(_,i)=>`<option${i+1===E.nucleos?' selected':''}>${i+1}`).join('');
  $('motorT').textContent=E.erroMotor?'Problema no motor: '+E.erroMotor:E.motor||'';$('redeT').textContent=E.rede?.length?`Outro aparelho no mesmo Wi-Fi abre em ${E.rede.join(' ou ')}`:'';
  const n=E.fila.length;$('filaT').textContent=n?`${n} ${n===1?'partida':'partidas'} na fila de análise`:'';$('pararFila').hidden=!n;
}
function nomes(){const n={};for(const j of jogos)for(const x of [j.brancas,j.pretas])n[x]=(n[x]||0)+1;return Object.keys(n).sort((a,b)=>n[b]-n[a])}
function filtradas(){const cor=$('fCor').value,rit=$('fRitmo').value;return jogos.filter(j=>(!S.jogador||(cor!=='b'&&eJogador(j.brancas))||(cor!=='w'&&eJogador(j.pretas)))&&(!rit||j.ritmo===rit))}
function pintaPartidas(){
  pintaPc();const ns=nomes().slice(0,30);for(const u of [...E.usuarios].reverse()){const i=ns.findIndex(n=>n.toLowerCase()===u.toLowerCase());if(i>0)ns.unshift(...ns.splice(i,1))}if(S.jogador&&!ns.includes(S.jogador))ns.unshift(S.jogador);
  $('jogador').innerHTML='<option value="">Todos os jogadores</option>'+ns.map(n=>`<option${n===S.jogador?' selected':''}>${esc(n)}</option>`).join('');
  $('temJogos').hidden=!jogos.length;
  const l=filtradas();
  $('fCor').disabled=!S.jogador;
  $('jogos').innerHTML=l.slice(0,S.limite).map(j=>{const c=eJogador(j.pretas)?'b':'w',p=S.jogador&&j.res?pontos(j,c):null;
    return `<li><button data-j="${esc(j.id)}"><i class="${p===1?'v':p===0?'d':'e'}">${p===null?'':p===1?'V':p?'E':'D'}</i><b>${esc(j.brancas)} x ${esc(j.pretas)}</b><small>${esc([j.res,j.data,j.ritmo,j.an||j.temAn?'analisada':''].filter(Boolean).join(' · '))}</small><small>${esc(j.ab?C.nomePt(j.ab):'')}</small></button><button class="x" data-dj="${esc(j.id)}" aria-label="Remover partida">×</button></li>`}).join('')||'<li><p>Nenhuma partida com esse filtro.</p></li>';
  $('mais').hidden=l.length<=S.limite;$('jogosT').textContent=`${l.length} ${l.length===1?'partida':'partidas'}`;
  const f={};if(S.jogador)for(const j of l){const c=eJogador(j.brancas)?'w':'b';if(!j.ab||!j.res)continue;const k=c+C.familia(j.ab),q=f[k]||={c,n:C.nomePt(C.familia(j.ab)),t:0,p:0,s:j};q.t++;q.p+=pontos(j,c)}
  const fs=Object.values(f).sort((a,b)=>b.t-a.t).slice(0,12);$('desemp').hidden=!fs.length;
  $('fam').innerHTML=fs.map(q=>`<li><span><b>${esc(q.n)}</b> <small>${q.c==='w'?'brancas':'pretas'}, ${q.t} ${q.t===1?'partida':'partidas'}</small></span><em><u style="width:${q.p/q.t*100}%"></u></em><strong>${Math.round(q.p/q.t*100)}%</strong></li>`).join('');
}
function pintaLinks(){
  if(LOCAL)return;  const u=$('usuario').value.trim().toLowerCase().replace(/[^\w-]/g,'');$('meses').hidden=!u;if(!u)return;
  const d=new Date();$('mesesL').innerHTML=[0,1,2,3,4,5].map(i=>{const x=new Date(d.getFullYear(),d.getMonth()-i,1),m=String(x.getMonth()+1).padStart(2,'0');
    return `<a href="https://api.chess.com/pub/player/${u}/games/${x.getFullYear()}/${m}/pgn" target="_blank" rel="noopener">${m}/${x.getFullYear()}</a>`}).join('');
}
// ---------- geral
function irAba(a){S.aba=a;if(a!=='treino')T=null;if(location.hash!=='#'+a)try{history.replaceState(null,'','#'+a)}catch{}tudo()}
function tudo(){
  for(const a of ABAS){$('p-'+a).hidden=a!==S.aba;$('a-'+a).setAttribute('aria-current',a===S.aba?'page':'false')}
  $('motor').hidden=S.aba==='treino'||S.aba==='partidas';$('nav').hidden=S.aba==='treino'&&!!T;
  if(S.aba==='aberturas')pintaAberturas();if(S.aba==='treino')pintaPainelTreino();if(S.aba==='partidas')pintaPartidas();
  pintaRevisao();if(S.aba==='treino'&&T){$('pTopo').innerHTML='<b>Adversário</b>';$('pBase').innerHTML='<b>Você</b>'}
  pintaTab();pintaMotor();if(S.motor&&!(vivoR?.fen===fenEm()&&(vivoR.fim||vivoL?.buscando)))vivo();
  const n=vencidas().length;$('devidas').textContent=n||'';$('devidas').hidden=!n;
}
const clique=(id,sel,f)=>$(id).addEventListener('click',e=>{const b=e.target.closest(sel);if(b)f(b)});
document.querySelector('nav').addEventListener('click',e=>{const a=e.target.closest('a');if(a){e.preventDefault();irAba(a.hash.slice(1))}});
addEventListener('hashchange',()=>{const a=location.hash.slice(1);if(ABAS.includes(a)&&a!==S.aba)irAba(a)});
$('ini').onclick=()=>ir(0);$('ant').onclick=()=>ir(S.ply-1);$('seg').onclick=()=>ir(S.ply+1);$('fim').onclick=()=>ir(S.linha.length);
$('girar').onclick=()=>{S.lado=S.lado==='w'?'b':'w';tudo()};$('voltar').onclick=voltarPartida;
$('zerar').onclick=()=>abrirLinha([]);
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey||T)return;
  const k={ArrowLeft:()=>ir(S.ply-1),ArrowRight:()=>ir(S.ply+1),Home:()=>ir(0),End:()=>ir(S.linha.length),f:()=>$('girar').click()}[e.key];if(k){e.preventDefault();k()}});
$('ligar').onclick=()=>{S.motor=!S.motor;S.fundo=false;if(!S.motor){pedido++;vivoL?.parar();vivoR=null}tudo()};
$('fundo').onclick=()=>{S.fundo=!S.fundo;if(S.fundo)vivo();else{pedido++;vivoL?.parar()}pintaMotor()};
$('mpv').value=S.mpv;$('mpv').onchange=e=>{S.mpv=+e.target.value;pref.gravar('mpv',S.mpv);vivo()};
clique('linhas','[data-pv]',b=>{const u=linhasAtuais().linhas[+b.dataset.pv].pv[0];lance({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})});
for(const id of ['lances','lancesA'])clique(id,'[data-i]',b=>ir(+b.dataset.i));
clique('resumo','[data-k]',b=>{const [k,c]=b.dataset.k.split(':'),ix=classes(S.jogo).flatMap((x,i)=>x?.k===k&&S.jogo.lances[i].color===c?[i+1]:[]);if(S.ramo!==null)voltarPartida();ir(ix.find(i=>i>S.ply)||ix[0])});
$('graf').addEventListener('click',e=>{const r=$('graf').getBoundingClientRect();if(S.ramo!==null)voltarPartida();ir(Math.round((e.clientX-r.left)/r.width*S.jogo.sans.length))});
$('perfil').innerHTML=Object.entries(PERFIS).map(([k,p])=>`<option value="${k}">${p.nome}</option>`).join('');$('perfil').value=S.perfil;
$('perfil').onchange=e=>{S.perfil=e.target.value;pref.gravar('perfil',S.perfil)};$('analisar').onclick=analisar;
$('irImportar').onclick=$('irImportar2').onclick=()=>irAba('partidas');
clique('cont','[data-san]',b=>lance(b.dataset.san));$('addRep').onclick=addRep;$('busca').oninput=pintaBusca;
clique('achados','[data-ab]',b=>abrirLinha(b.dataset.ab.split(' ')));
$('treinar').onclick=()=>{const [a,...r]=vencidas();if(a)treinar(a,r.map(l=>l.id))};$('irAb').onclick=()=>irAba('aberturas');
clique('sessao','[data-t]',b=>{const t=b.dataset.t;if(t==='sair'){T=null;tudo()}if(t==='rep')treinar(rep.linhas.get(T.l.id)||T.l,T.fila);
  if(t==='dica'&&!T.espera){T.aqui=2;T.erros++;T.msg=`O lance é ${fig(T.ms[T.i].san)}.`;tudo()}
  if(t==='prox'){const f=T.fila.filter(i=>rep.linhas.has(i)),l=rep.linhas.get(f[0]);if(l)treinar(l,f.slice(1));else{T=null;tudo()}}});
$('repLista').addEventListener('click',e=>{const x=e.target.closest('[data-x]'),l=e.target.closest('[data-l]');if(x){if(T?.l.id===x.dataset.x)T=null;rep.apagar(x.dataset.x)}else if(l)treinar(rep.linhas.get(l.dataset.l))});
$('importar').onclick=()=>importar($('pgn').value);
const arquivos=async fs=>{const t=[];for(const f of fs)t.push(await f.text());for(const x of t)await importar(x)};
$('arq').onchange=async e=>{await arquivos(e.target.files);e.target.value=''};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer?.files.length)arquivos(e.dataTransfer.files)});
if(!LOCAL)$('usuario').value=pref.ler('usuario','');$('usuario').oninput=()=>{pref.gravar('usuario',$('usuario').value.trim());pintaLinks()};
$('jogador').onchange=e=>{S.jogador=e.target.value;pref.gravar('jogador',S.jogador);S.limite=60;if(LOCAL)rep.trocar(S.jogador);tudo()};$('fCor').onchange=$('fRitmo').onchange=()=>{S.limite=60;pintaPartidas()};
$('mais').onclick=()=>{S.limite+=60;pintaPartidas()};
$('jogos').addEventListener('click',async e=>{const d=e.target.closest('[data-dj]'),b=e.target.closest('[data-j]');
  if(d){jogos=jogos.filter(j=>j.id!==d.dataset.dj);await(LOCAL?api('apagar',{id:d.dataset.dj}):partidas.apagar(d.dataset.dj));pintaPartidas()}else if(b)abrirJogo(jogos.find(j=>j.id===b.dataset.j))});
const pede=(r,d)=>api(r,d).catch(e=>aviso(e.message));
$('salvarU').onclick=()=>{const u=$('usuarios').value.split(/[,;\s]+/).filter(Boolean);$('usuarios').blur();pede('config',{usuarios:u})};
$('usuarios').onkeydown=e=>{if(e.key==='Enter')$('salvarU').click()};
$('sincronizar').onclick=()=>pede('sincronizar',{});$('nucleos').onchange=e=>pede('config',{nucleos:+e.target.value});$('pararFila').onclick=()=>pede('cancelar',{});
$('analisar10').onclick=()=>{const l=filtradas().filter(j=>!j.temAn&&!E.fila.includes(j.id)).slice(0,10);if(l.length)pede('analisar',{ids:l.map(j=>j.id),perfil:S.perfil});else aviso('Todas as partidas deste filtro já foram analisadas.')};
async function evento(t,d){
  if(t==='caiu'){aviso('O app no PC não está respondendo. Confira se a janela dele está aberta.');return}
  if(t==='falha')aviso(d.texto);
  if(t==='partidas'){await recarregar();if(S.aba==='partidas')pintaPartidas();if(S.aba==='aberturas')pintaAberturas()}
  if(t==='analisada'){const j=jogos.find(j=>j.id===d.id);if(j){j.temAn=true;j.an=null;j.cl=null;if(S.jogo===j)await carregarAnalise(j,true)}if(S.aba==='partidas')pintaPartidas()}
  if(t==='estado'&&S.aba==='partidas')pintaPc();
  if(S.aba==='revisao'&&(t==='estado'||t==='progresso')&&S.jogo)pintaRevisao();
}
const ro=new ResizeObserver(()=>pintaGrafico());ro.observe($('graf').parentElement);

async function iniciar(d){
  const js=f=>fetch(f).then(r=>{if(!r.ok)throw Error(f+' '+r.status);return r.json()});
  const [lv,ab,ex,js2]=await Promise.all([js('livro.json'),js('aberturas.json'),js('exemplo.json').catch(()=>[]),LOCAL?api('estado').then(e=>{Object.assign(E,e);return api('partidas')}):partidas.todas()]);
  livro=C.lerLivro(lv);aberturas=ab.map(a=>[...a,C.semAcento(`${a[0]} ${a[1]} ${C.nomePt(a[1])} ${a[2]}`)]);
  jogos=js2.sort((a,b)=>b.ord.localeCompare(a.ord));for(const x of document.querySelectorAll(LOCAL?'.web':'.pc'))x.remove();if(LOCAL)escolheJogador();pintaBusca();pintaLinks();
  rep.aoMudar=()=>{if(S.aba==='treino')pintaPainelTreino();const n=vencidas().length;$('devidas').textContent=n||'';$('devidas').hidden=!n};
  const h=location.hash.slice(1),aba=ABAS.includes(d?.aba)?d.aba:ABAS.includes(h)?h:LOCAL&&!E.usuarios.length?'partidas':'revisao',j=jogos.find(j=>j.id===d?.jogo)||jogos.find(j=>j.an||j.temAn)||ex[0]&&{...ex[0],exemplo:true};
  if(j)abrirJogo(j,j.exemplo&&!d?Math.min(ex[0].abre||0,j.sans.length):Math.min(d?.ply||0,j.sans.length));
  if(d?.linha)abrirLinha(d.linha);
  if(d?.pgn)$('pgn').value=d.pgn;
  irAba(aba);$('carga').hidden=true;$('app').hidden=false;tudo();if(LOCAL){rep.trocar(S.jogador);ouvir(evento)}else rep.ligar();
}
const hot=globalThis.claude?.hot;
hot?.snapshot?.(()=>({aba:S.aba,jogo:S.jogo?.id,ply:S.ply,linha:S.jogo?null:S.linha.map(m=>m.san),pgn:$('pgn').value}));
const comeca=d=>iniciar(d&&d.aba?d:null).catch(e=>{console.error(e);$('carga').textContent='Não consegui carregar o livro de aberturas. Recarregue a página.'});
if(hot?.ready)hot.ready(comeca);else comeca(hot?.data);
