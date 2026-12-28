// Telas do estudo de aberturas: catálogo, treino, linhas do curso e o que as suas partidas dizem dele.
import {chave,nomePt,START,semAcento} from './core.js';
import {Chess} from './chess.js';
import {Treino,itensDoModo,partidasNoCurso,aprendida,devida,lancesDe,MINIMO} from './treino.js';
import {miniatura} from './tabuleiro.js';
import {som} from './som.js';

const MODOS={aprender:{n:'Aprender',d:'linhas novas, lance a lance'},praticar:{n:'Praticar',d:'de memória, na hora de revisar'},
  sequencia:{n:'Sequência',d:'até o primeiro erro'},relogio:{n:'Contra o relógio',d:'60 segundos'}};
const ic=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
const pl=(n,s,p=s+'s')=>`${n} ${n===1?s:p}`;
const PECA={p:'peão',n:'cavalo',b:'bispo',r:'torre',q:'dama',k:'rei'};
const SEU={p:'o peão',n:'o cavalo',b:'o bispo',r:'a torre',q:'a dama',k:'o rei'};
export function falar(m){
  if(m.san.startsWith('O-O-O'))return 'faça o roque grande';if(m.san.startsWith('O-O'))return 'faça o roque pequeno';
  const x=m.captured?`tome ${SEU[m.captured].replace(/^o /,'o ')} de ${m.flags.includes('e')?m.to[0]+m.from[1]:m.to} com ${SEU[m.piece]}`:`jogue ${SEU[m.piece]} para ${m.to}`;
  return x+(m.promotion?` e promova a ${PECA[m.promotion]}`:'');
}

export function criarEstudo({$,tab,rep,pref,fig,esc,aviso,irTela,tudo,analisarPosicao,partidas}){
  let cursos=[],curso=null,t=null,parte='treino',ver=null,verModos=false,relogioId=0,filtro='',volta=0,festaId=0;
  const agora=()=>Date.now(),hojeN=()=>Math.floor((agora()-new Date().getTimezoneOffset()*6e4)/864e5);
  const maiusc=s=>s[0].toUpperCase()+s.slice(1);

  // o repertório próprio funciona como mais um curso, com as linhas que a pessoa salvou em Explorar
  const meu=()=>({id:'meu',nome:'Meu repertório',nivel:'Suas linhas',frase:'As linhas que você montou em Explorar.',notas:{},pos:{},av:{},
    linhas:[...rep.linhas.values()].filter(l=>!l.curso).sort((a,b)=>a.nome.localeCompare(b.nome)).map(l=>({...l,cap:l.cor==='w'?'De brancas':'De pretas',nome:nomePt(l.nome)}))});
  const acha=id=>id==='meu'?meu():cursos.find(c=>c.id===id);
  const placar=c=>{const sei=c.linhas.filter(l=>aprendida(rep.linhas,l));return {sei:sei.length,total:c.linhas.length,rev:sei.filter(l=>devida(rep.linhas,l,agora())).length}};
  const todos=()=>[...cursos,meu()];
  const devidas=()=>todos().flatMap(c=>c.linhas.filter(l=>devida(rep.linhas,l,agora())).map(linha=>({curso:c,linha})));
  const recKey=(id,modo)=>`rec:${rep.dono||''}:${id}:${modo}`;
  const dias=()=>{const d=pref.ler('dias:'+(rep.dono||''),{u:0,n:0});return d.u>=hojeN()-1?d.n:0};
  function marcaDia(){const k='dias:'+(rep.dono||''),d=pref.ler(k,{u:0,n:0}),h=hojeN();if(d.u===h)return;pref.gravar(k,{u:h,n:d.u===h-1?d.n+1:1})}

  // ---------- catálogo
  function pintaCatalogo(){
    const q=semAcento($('buscaC').value.trim()),dev=devidas(),d=dias();
    for(const b of document.querySelectorAll('[data-cor]'))b.setAttribute('aria-pressed',b.dataset.cor===filtro);
    const ult=acha(pref.ler('curso:'+(rep.dono||''),'')),pu=ult&&placar(ult);
    $('hoje').innerHTML=ult&&(pu.sei||dev.length)?`<div class="hoje"><div class="hjC">${ult.capa?miniatura(ult.capa,ult.cor):''}<div><h2>${esc(ult.nome)}</h2><p>${pu.sei===pu.total?`As ${pu.total} linhas aprendidas.`:`${pu.sei} de ${pu.total} linhas aprendidas.`}</p><button class="cheio" data-curso="${ult.id}">Continuar</button></div></div>
      <div class="hjN"><strong>${dev.length}</strong><p>${dev.length===1?'linha para revisar hoje':'linhas para revisar hoje'}</p>${dev.length?'<button class="verde" data-revisar>Revisar agora</button>':'<small>Tudo em dia.</small>'}</div>
      <div class="hjN"><strong>${d}</strong><p>${d===1?'dia seguido de estudo':'dias seguidos de estudo'}</p><small>${d?'Uma linha por dia mantém a conta.':'Treine uma linha hoje para começar.'}</small></div></div>`
      :`<div class="abre"><h2>Aprenda aberturas jogando</h2><p>Escolha um curso. O tabuleiro responde pelo adversário e explica cada lance seu.</p></div>`;
    const serve=c=>(!filtro||(c.cor?c.cor===filtro:c.linhas.some(l=>l.cor===filtro)))&&(!q||semAcento(`${c.nome} ${c.frase} ${c.linhas.map(l=>l.nome+' '+l.cap).join(' ')}`).includes(q));
    const cartao=c=>{const p=placar(c);return `<button class="curso" data-curso="${c.id}">${miniatura(c.capa||{fen:'8/8/8/8/8/8/8/8'},c.cor||'w')}<span class="cT"><strong>${esc(c.nome)}</strong><small>${esc(c.nivel)}${p.rev?` · <em>${pl(p.rev,'revisão','revisões')}</em>`:''}</small><span class="cF">${esc(c.frase)}</span>
      <span class="cP"><span class="trilho"><u style="width:${p.total?p.sei/p.total*100:0}%"></u></span><small>${p.sei}/${p.total}</small></span><b>${!p.sei?'Começar a aprender':p.sei<p.total?'Continuar':p.rev?'Revisar':'Praticar'}${ic('seg')}</b></span></button>`};
    const m=meu(),bloco=(n,l)=>l.length?`<h3>${n}</h3><div class="grade">${l.map(cartao).join('')}</div>`:'';
    const br=cursos.filter(c=>c.cor==='w'&&serve(c)),pr=cursos.filter(c=>c.cor==='b'&&serve(c)),mm=m.linhas.length&&serve(m)?[{...m,capa:capaDe(m.linhas[0]),cor:m.linhas[0].cor}]:[];
    $('catalogo').innerHTML=bloco('Com as brancas',br)+bloco('Com as pretas',pr)+bloco('Suas linhas',mm)
      +(!br.length&&!pr.length&&!mm.length?`<p>Nenhum curso com “${esc($('buscaC').value.trim())}”.</p>`:'')
      +`<p class="rodape">Quer uma linha que não está aqui? <a href="#explorar">Monte em Explorar</a> e salve no seu repertório.</p>`;
  }
  const capas=new Map();
  function capaDe(l){if(!capas.has(l.sans)){const c=new Chess();let m;for(const s of lancesDe(l).slice(0,10))m=c.move(s);capas.set(l.sans,{fen:m.after.split(' ')[0],de:m.from,para:m.to})}return capas.get(l.sans)}

  // ---------- sessão
  function abrirCurso(id){
    const c=acha(id);if(!c||!c.linhas.length)return false;curso=c;parte='treino';pref.gravar('curso:'+(rep.dono||''),id);
    const p=placar(c);comecar(p.sei<p.total&&!(p.rev&&p.sei)?'aprender':p.rev?'praticar':p.sei<p.total?'aprender':'praticar');verModos=true;irTela('curso');return true;
  }
  function comecar(modo,itens){
    parar();if(!itens)itens=itensDoModo(curso,modo,rep.linhas,agora());
    if(!itens.length){t=null;verModos=true;tudo();return}
    if(!curso)curso=itens[0].curso;
    t=new Treino({modo,itens,rep:rep.linhas,recorde:pref.ler(recKey(curso.id,modo),0),salvar:d=>{rep.salvar(d);marcaDia()}});
    verModos=false;ver=null;parte='treino';seguir(500);tudo();
  }
  function revisarTudo(){const d=devidas();if(!d.length)return;curso=d[0].curso;irTela('curso');comecar('praticar',d)}
  function parar(){clearTimeout(volta);clearInterval(relogioId);relogioId=0;volta=0}
  const rapido=()=>t.modo==='relogio';
  function seguir(ms){ // o adversário responde
    clearTimeout(volta);const eu=t;if(!eu?.dele)return;
    volta=setTimeout(()=>{if(t!==eu)return;eu.responder();som.lance(eu.ultimo);depois();tudo()},ms??(rapido()?160:420));
  }
  function depois(){ // o que acontece quando uma volta ou linha termina
    if(!t.fim){if(t.virou&&t.i===t.inicio)seguir(900);return}
    marcaDia();if(!t.erros)festa(t.modo==='relogio'||t.modo==='sequencia'?8:26);som.fim(!t.erros);
    if(t.modo==='sequencia'||t.modo==='relogio'){const eu=t;clearTimeout(volta);volta=setTimeout(()=>{if(t!==eu||eu.acabou)return;eu.proxima();seguir(rapido()?160:350);tudo()},rapido()?350:700)}
  }
  function acabou(){parar();if(t.novoRecorde)pref.gravar(recKey(curso.id,t.modo),t.recorde);if(t.novoRecorde)festa(40)}
  function relogio(){if(!t||t.modo!=='relogio'||t.acabou){clearInterval(relogioId);relogioId=0;return}
    if(t.venceu()){acabou();tudo();return}const e=$('seg60');if(e){e.textContent=(t.resta/1000).toFixed(1).replace('.',',');e.parentElement.classList.toggle('pouco',t.resta<1e4)}}
  function lance(m){
    if(!t||ver!==null||!t.minhaVez)return false;
    const f=t.fen,r=new Chess(f).move(m),res=t.jogar(r,chave(f));
    if(t.modo==='relogio'&&!relogioId&&!t.acabou)relogioId=setInterval(relogio,100);
    if(res==='certo'){som.lance(r);depois();if(!t.fim&&!(t.virou&&t.i===t.inicio))seguir()}
    else if(res){som.erro();if(t.acabou)acabou();else{clearTimeout(volta);const eu=t,e=eu.errado;volta=setTimeout(()=>{if(t===eu&&eu.errado===e){e.voltou=true;tudo()}},rapido()?380:1000)}}
    else if(t.acabou)acabou();
    verModos=false;tudo();
  }
  function dica(){if(!t?.minhaVez)return;ver=null;t.dica();tudo()}
  function mexer(d){if(!t)return;const max=t.i,n=Math.max(0,Math.min(max,(ver??max)+d));ver=n===max?null:n;if(t.errado)t.errado.voltou=true;tudo()}
  function proxima(){if(t&&!t.proxima()){comecarMelhor();return}ver=null;verModos=false;if(t.item.curso!==curso)curso=t.item.curso;seguir(500);tudo()}
  function comecarMelhor(){const p=placar(curso);comecar(p.sei<p.total?'aprender':'praticar');verModos=true;tudo()}
  function festa(n){const f=$('festa');f.innerHTML=Array.from({length:n},(_,i)=>{const a=Math.random()*6.283,r=22+Math.random()*30;return `<i style="--x:${(Math.cos(a)*r).toFixed(0)}cqw;--y:${(Math.sin(a)*r).toFixed(0)}cqw;--r:${Math.round(Math.random()*540)}deg;--c:var(--f${i%4})"></i>`}).join('');clearTimeout(festaId);festaId=setTimeout(()=>f.innerHTML='',1300)}

  // ---------- desenho
  function pintaTab(){
    if(!t){tab.set({fen:START,lado:curso?.cor||'w',trava:true});return}
    const i=ver??t.i,ult=t.ms[i-1],err=ver===null&&t.errado&&!t.errado.voltou?t.errado:null,c=t.certo;
    if(err){tab.set({fen:err.m.after,lado:t.cor,ultimo:err.m,trava:true,anima:true,selo:err.outro?{casa:err.m.to,s:'≈',c:'var(--sub)'}:{casa:err.m.to,s:'×',c:'var(--ruim)'}});return}
    const mostra=ver===null&&t.minhaVez&&(t.guiado||t.aqui>1),bom=ver===null&&ult?.color===t.cor&&!t.guiado&&i>t.inicio;
    tab.set({fen:ult?ult.after:START,lado:t.cor,ultimo:ult,anima:ver===null,trava:ver!==null||!t.minhaVez,setas:mostra?[{de:c.from,para:c.to,cor:'var(--seta)'}]:[],selo:bom?{casa:ult.to,s:'✓',c:'var(--verde)'}:null});
    $('tab').setAttribute('aria-label',`Tabuleiro, ${t.cor==='w'?'você joga de brancas':'você joga de pretas'}${ult?`, último lance ${ult.san}`:''}`);
  }
  function pintaBarra(){ // avaliação já calculada nos cursos; a posição inicial é igual
    const i=t?ver??t.i:0,cp=i?curso.av?.[chave(t.ms[i-1].after)]:20;return cp===undefined?null:Math.abs(cp)>=3000?{mate:cp>0?1:-1}:{cp};
  }
  function fala(){
    if(!t){const p=placar(curso);return {p:null,h:p.sei?`<p><b>Você já aprendeu as ${p.total} linhas.</b> Escolha como quer treinar.</p>`:'<p>Escolha um modo para começar.</p>'}}
    const notas=t.item.curso.notas,nota=m=>m&&notas[chave(m.after)],rec=t.modo==='sequencia'||t.modo==='relogio';
    if(t.acabou)return {p:null,h:`<p><b>${t.modo==='relogio'?'Tempo.':'A sequência parou aqui.'}</b>${t.errado?` O lance era <b>${fig(t.certo.san)}</b>${nota(t.certo)?`: ${esc(nota(t.certo))}`:'.'}`:''}</p>`};
    if(ver!==null){const m=t.ms[ver-1];return {p:m,h:`<p>${m?`<b>${fig(m.san)}</b> ${esc(nota(m)||'')}`:'Posição inicial.'}</p><button data-f="agora">Voltar ao lance atual</button>`}}
    if(t.errado){const e=t.errado;return {p:e.m,h:e.outro?`<p><b>${fig(e.m.san)}</b> também está no curso, mas em outra linha. Procure o outro lance.</p>`
      :`<p><b>${fig(e.m.san)}</b> não é o lance desta linha.${t.aqui>1||t.guiado?` ${maiusc(falar(t.certo))}.`:' Tente de novo.'}</p>${rec?'':'<button data-f="porque">Ver no Stockfish</button>'}`}}
    if(t.fim){const n=nota(t.ultimo);return {p:t.ultimo,h:n?`<p>${esc(n)}</p>`:'<p>Fim da linha. A posição é boa para jogar.</p>'}}
    if(t.guiado){
      if(t.minhaVez){const dele=nota(t.ultimo),n=nota(t.certo),salto=t.inicio>1&&t.i<=t.inicio+1;return {p:t.certo,h:`${salto?'<p class="fraco">O começo você já sabe. Esta linha muda aqui.</p>':''}${dele?`<p>${esc(dele)}</p>`:''}<p><b>${maiusc(falar(t.certo))}.</b>${n?' '+esc(n):''}</p>`}}
      const n=nota(t.ultimo);return {p:t.ultimo,h:n?`<p>${esc(n)}</p>`:'<p>O adversário responde…</p>'}
    }
    if(t.aqui>1&&t.minhaVez)return {p:t.certo,h:`<p><b>${maiusc(falar(t.certo))}.</b> ${esc(nota(t.certo)||'')}</p>`};
    if(t.virou&&t.i<=t.inicio+1)return {p:t.ultimo||t.certo,h:'<p><b>Agora de memória.</b> A mesma linha, sem setas.</p>'};
    const seu=t.ultimo?.color===t.cor?t.ultimo:t.ms[t.i-2],n=t.i>t.inicio+1&&!rapido()?nota(seu):null;
    return {p:t.minhaVez?null:t.ultimo,h:`${n?`<p class="fraco"><b>${fig(seu.san)}</b> ${esc(n)}</p>`:''}<p>${t.minhaVez?`Sua vez, de ${t.cor==='w'?'brancas':'pretas'}. Qual é o lance?`:'O adversário responde…'}</p>`};
  }
  function fimDaLinha(){
    if(!t)return '';
    if(t.acabou)return `<div class="fimC"><strong>${t.feitas}</strong><p>${t.feitas===1?'linha completa':'linhas completas'}${t.novoRecorde?'. <b>Novo recorde!</b>':t.recorde?`. Seu recorde é ${t.recorde}.`:'.'}</p><div class="acoes"><button class="cheio" data-f="denovo">Jogar de novo</button><button data-f="modos">Outro modo</button></div></div>`;
    if(!t.fim||t.modo==='sequencia'||t.modo==='relogio')return '';
    const d=Math.max(0,Math.round((t.doc.proxima-agora())/864e5)),p=placar(curso),ap=t.modo==='aprender';
    return `<div class="fimC"><h3>${ap?'Linha aprendida':t.erros?'Linha completa':'Sem erros'}</h3><p>${t.erros?`${pl(t.erros,'erro')}. Ela volta ainda hoje.`:`Revisão em ${pl(d,'dia')}.`}${ap&&p.sei===p.total?` Você completou o curso ${esc(curso.nome)}.`:''}</p>
      <div class="acoes">${t.temProxima?`<button class="cheio" data-f="proxima">Próxima linha${ic('seg')}</button>`:'<button class="cheio" data-f="acabar">Continuar</button>'}<button data-f="repetir">Repetir</button><button data-f="analise">Analisar</button></div></div>`;
  }
  function modos(){
    const p=placar(curso);
    return Object.entries(MODOS).map(([k,m])=>{const falta=MINIMO[k]-p.sei,rec=pref.ler(recKey(curso.id,k),0),nada=k==='aprender'&&p.sei===p.total;
      const lado=falta>0?`<small>${falta===1?'falta 1 linha':`faltam ${falta} linhas`}</small>`:k==='aprender'?`<strong>${p.sei}/${p.total}</strong>`:k==='praticar'?(p.rev?`<strong>${p.rev}</strong><small>para hoje</small>`:'<small>em dia</small>'):rec?`<strong>${rec}</strong><small>recorde</small>`:'';
      return `<button class="modo m-${k}" data-modo="${k}" ${falta>0||nada?'disabled':''} aria-pressed="${t?.modo===k}">${ic(k)}<span><b>${m.n}</b><small>${m.d}</small></span><span class="mL">${lado}</span></button>`}).join('');
  }
  function pinta(){
    if(!curso)return;if(curso.id==='meu')curso=meu();
    const it=t?.item,parado=!t||verModos||(t.i<=t.inicio+1&&t.passe===(t.modo==='aprender'?1:2)&&!t.virou&&!t.feitas&&!t.erros&&!t.errado);
    $('cuTopo').innerHTML=`<a href="#estudar" class="q" aria-label="Todos os cursos">${ic('ant')}</a><div><h2>${esc(curso.nome)}</h2><p>${it?`${esc(it.linha.nome)}`:`${pl(curso.linhas.length,'linha')}`}</p></div>${t?`<span class="tag m-${t.modo}">${ic(t.modo)}${MODOS[t.modo].n}</span>`:''}`;
    for(const b of document.querySelectorAll('[data-parte]'))b.setAttribute('aria-pressed',b.dataset.parte===parte);
    document.querySelector('[data-parte=partidas]').hidden=curso.id==='meu';
    $('cuTreino').hidden=parte!=='treino';$('cuLinhas').hidden=parte!=='linhas';$('cuPartidas').hidden=parte!=='partidas';
    $('cuSom').innerHTML=ic(som.ligado?'som':'mudo');$('cuSom').setAttribute('aria-pressed',som.ligado);
    $('cuModo').setAttribute('aria-expanded',!!parado);$('cuDica').disabled=!t?.minhaVez||t.modo==='sequencia'||t.guiado;
    const i=t?ver??t.i:0;$('cuAnt').disabled=i<=0;$('cuSeg').disabled=!t||ver===null;
    // progresso da linha: uma marca para cada lance seu
    $('passos').hidden=!t;if(t){const meus=t.ms.map((m,x)=>x).filter(x=>t.ms[x].color===t.cor);$('passos').innerHTML=meus.map(x=>`<i class="${x<t.inicio?'ja':t.marcas[x]===2?'errou':t.marcas[x]===1||x<t.i?'foi':''}${x===t.i?' aqui':''}"></i>`).join('');$('passos').setAttribute('aria-label',`${meus.filter(x=>x<t.i).length} de ${meus.length} lances`)}
    if(parte==='treino'){
      const pl2=$('placar');pl2.hidden=!t||!(t.modo==='sequencia'||t.modo==='relogio');
      if(!pl2.hidden)pl2.innerHTML=`<p><strong>${t.feitas}</strong><small>${t.feitas===1?'linha':'linhas'}</small></p>${t.modo==='relogio'?`<p><strong id="seg60">${(t.resta/1000).toFixed(1).replace('.',',')}</strong><small>segundos</small></p>`:''}<p><strong>${t.recorde}</strong><small>recorde</small></p>`;
      const f=fala(),pc=f.p?f.p.color+f.p.piece.toUpperCase():t?t.cor+'K':(curso.cor||'w')+'K';
      const h=`<span class="fP ${pc}"></span><div class="fB">${f.h}</div>`;if($('fala').innerHTML!==h)$('fala').innerHTML=h;
      $('fimT').innerHTML=fimDaLinha();$('modos').innerHTML=parado?modos():'';
    }
    if(parte==='linhas')pintaLinhas();if(parte==='partidas')pintaPartidas();
  }
  function pintaLinhas(){
    const todas=curso.linhas.map(lancesDe);let k=0;while(curso.id!=='meu'&&todas.every(s=>s.length>k+1&&s[k]===todas[0][k]))k++; // começo igual em todas não precisa aparecer
    let cap='';$('cuLinhas').innerHTML='<ol class="linhasC">'+curso.linhas.map(l=>{const d=rep.linhas.get(l.id),s=aprendida(rep.linhas,l),v=s&&devida(rep.linhas,l,agora()),q=s?Math.ceil((d.proxima-agora())/864e5):0;
      const h=l.cap!==cap?`<li class="grupo">${esc(cap=l.cap)}</li>`:'';
      return `${h}<li><button data-linha="${esc(l.id)}"><i class="${v?'rev':s?'sei':''}">${s?ic('certo'):''}</i><span><b>${esc(l.nome)}</b><small>${fig(numerada(l.sans,k))}</small></span><small>${v?'revisar':s?`em ${pl(q,'dia')}`:'nova'}</small></button>${curso.id==='meu'?`<button class="q" data-tira="${esc(l.id)}" aria-label="Remover linha">${ic('x')}</button>`:''}</li>`}).join('')+'</ol>';
  }
  const numerada=(s,de=0)=>s.split(' ').map((x,i)=>i%2?i===de?`${(i+1)/2}…${x}`:x:`${i/2+1}.${x}`).slice(de).join(' ');
  let saidas=[];
  function pintaPartidas(){
    const {jogos,souEu,pontos,jogador}=partidas(),el=$('cuPartidas');
    if(!jogos.length||!jogador){el.innerHTML=`<h3>${jogos.length?'Escolha o jogador':'Nenhuma partida importada'}</h3><p>Com as suas partidas, esta parte mostra o seu resultado nesta abertura e em que lance você sai do curso.</p><a class="bt" href="#partidas">Ir para Partidas</a>`;return}
    const r=partidasNoCurso(curso,jogos,souEu,pontos);saidas=r.saidas;
    if(!r.n){el.innerHTML=`<h3>Nenhuma partida nesta abertura</h3><p>${esc(jogador)} ainda não chegou às posições deste curso de ${curso.cor==='w'?'brancas':'pretas'}.</p>`;return}
    el.innerHTML=`<div class="fimC"><strong>${Math.round(r.p/r.n*100)}%</strong><p>de aproveitamento em ${pl(r.n,'partida')} de ${esc(jogador)}</p></div><h3>Onde você sai do curso</h3>`+
      (saidas.length?`<ol class="linhasC">${saidas.slice(0,12).map((s,i)=>`<li><button data-saida="${i}"><i class="vezes">${s.n}×</i><span><b>${Math.floor(s.i/2)+1}${s.i%2?'…':'.'} ${fig(s.san)}</b><small>o curso joga ${fig(s.certo)}</small></span><small>${Math.round(s.p/s.n*100)}%</small></button></li>`).join('')}</ol><p class="fraco">Toque em um lance para ver a posição no Stockfish.</p>`:'<p>Você seguiu o curso até o fim em todas.</p>');
  }
  function treinarLinha(id){ // toque na lista: aprende se for nova, pratica se já souber
    const l=curso.linhas.find(l=>l.id===id);if(!l)return;const it={curso,linha:l};
    if(aprendida(rep.linhas,l))comecar('praticar',[it]);else comecar('aprender',[it,...itensDoModo(curso,'aprender',rep.linhas,agora()).filter(x=>x.linha.id!==id)]);
  }

  // ---------- eventos
  const em=(el,sel,f)=>el.addEventListener('click',e=>{const b=e.target.closest(sel);if(b)f(b)});
  em($('t-estudar'),'[data-curso]',b=>abrirCurso(b.dataset.curso));em($('t-estudar'),'[data-revisar]',revisarTudo);
  em($('t-estudar'),'[data-cor]',b=>{filtro=b.dataset.cor;pintaCatalogo()});$('buscaC').oninput=pintaCatalogo;$('devidas').onclick=revisarTudo;
  em($('p-curso'),'[data-parte]',b=>{parte=b.dataset.parte;tudo()});
  em($('modos'),'[data-modo]',b=>comecar(b.dataset.modo));
  em($('cuTreino'),'[data-f]',b=>{const f=b.dataset.f;
    if(f==='agora'){ver=null;tudo()}if(f==='proxima')proxima();if(f==='acabar')comecarMelhor();
    if(f==='repetir'){t.repetir();ver=null;seguir(500);tudo()}if(f==='denovo')comecar(t.modo);if(f==='modos'){t=null;verModos=true;tudo()}
    if(f==='porque')analisarPosicao([...t.ms.slice(0,t.i),t.errado.m].map(m=>m.san),t.cor);if(f==='analise')analisarPosicao(t.ms.map(m=>m.san),t.cor)});
  em($('cuLinhas'),'[data-linha]',b=>treinarLinha(b.dataset.linha));
  em($('cuLinhas'),'[data-tira]',b=>{const id=b.dataset.tira;if(t?.item.linha.id===id){parar();t=null}rep.apagar(id);curso=meu();if(!curso.linhas.length){curso=null;irTela('estudar')}else tudo()});
  em($('cuPartidas'),'[data-saida]',b=>{const s=saidas[+b.dataset.saida];analisarPosicao(s.j.sans.slice(0,s.i+1),curso.cor)});
  $('cuSom').onclick=()=>{som.trocar();tudo()};$('cuModo').onclick=()=>{verModos=!verModos;parte='treino';tudo()};$('cuDica').onclick=dica;
  $('cuAnt').onclick=()=>mexer(-1);$('cuSeg').onclick=()=>mexer(1);
  function tecla(e){const k={ArrowLeft:()=>mexer(-1),ArrowRight:()=>mexer(1),d:dica}[e.key];if(k){e.preventDefault();k()}
    if((e.key==='Enter'||e.key===' ')&&t?.fim&&!/BUTTON|A/.test(e.target.tagName)){e.preventDefault();proxima()}}

  return {set cursos(c){cursos=c},get curso(){return curso?.id},pintaCatalogo,pinta,pintaTab,pintaBarra,lance,tecla,abrirCurso,parar(){if(t&&t.modo==='relogio'&&!t.acabou&&t.limite!==null)t=null;parar()},
    voltar(){if(t&&!t.fim&&!t.acabou)seguir(500)},devidas,noCurso:k=>cursos.filter(c=>k in c.av)};
}
