import http from 'node:http';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawn} from 'node:child_process';
import {abrirBanco} from './banco.mjs';import {MotorNativo} from './motor.mjs';import {sincronizar} from './chesscom.mjs';
import {lerLivro,jogar,montar,itensDe,analisarPartida} from '../site/core.js';import {CFG} from '../site/config.js';

const RAIZ=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),SITE=path.join(RAIZ,'site'),DADOS=process.env.DADOS||path.join(RAIZ,'dados');
fs.mkdirSync(DADOS,{recursive:true});
const arqCfg=path.join(DADOS,'config.json'),nucleos=os.availableParallelism();
const cfg={usuarios:[],contato:'',nucleos:Math.max(1,nucleos-1),porta:3000};
try{Object.assign(cfg,JSON.parse(fs.readFileSync(arqCfg,'utf8')))}catch{}
const gravaCfg=()=>fs.writeFileSync(arqCfg,JSON.stringify(cfg,null,2));
const STOCKFISH=process.env.STOCKFISH_PATH||path.join(RAIZ,'motor',process.platform==='win32'?'stockfish.exe':'stockfish');
const banco=abrirBanco(path.join(DADOS,'xadrez.db')),livro=lerLivro(JSON.parse(fs.readFileSync(path.join(SITE,'livro.json'),'utf8')));

// ---------- eventos para as telas abertas
const telas=new Set();let nomeMotor='',erroMotor='',sync={rodando:false,erro:'',texto:'',em:0},atual=null;
const estado=()=>({usuarios:cfg.usuarios,contato:cfg.contato,nucleos:cfg.nucleos,maxNucleos:nucleos,motor:nomeMotor,erroMotor,sync,atual,fila:banco.fila(),rede:enderecos()});
const enderecos=()=>Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal&&privado(i.address)).map(i=>`http://${i.address}:${cfg.porta}`);
const avisa=(tipo,d=estado())=>{const t=`event: ${tipo}\ndata: ${JSON.stringify(d)}\n\n`;for(const r of telas)r.write(t)};

// ---------- fila de análises: um Stockfish de uma thread por núcleo, cada um em uma posição
let vivos=0,rodandoFila=false,cancela=null;
const folga=async()=>{for(let i=0;vivos&&i<80;i++)await new Promise(r=>setTimeout(r,250))}; // a posição aberta na tela tem prioridade
async function tocarFila(){
  if(rodandoFila)return;rodandoFila=true;let ms=[];
  const abre=()=>new MotorNativo(STOCKFISH,{threads:1,hash:64});
  try{
    for(let p;(p=banco.proxima());){
      const j=banco.partida(p.id),pf=CFG.perfisPc[p.perfil]||CFG.perfisPc.profundo;if(!j){banco.desenfileirar(p.id);continue}
      while(ms.length<cfg.nucleos)ms.push(abre());while(ms.length>cfg.nucleos)ms.pop().fechar();
      let fim=false;cancela=id=>{if(id===p.id){fim=true;ms.forEach(m=>m.parar())}};
      atual={id:p.id,texto:'Começando…',frac:0};avisa('estado');let ult=0;
      const rodar=async(ids,f,av)=>{let k=0,ok=0;await Promise.all(ms.map(async(_,w)=>{
        while(k<ids.length&&!fim){const i=ids[k++];await folga();if(fim)return;
          for(let t=0;;t++)try{await f(ms[w],i);break}catch(e){if(t>=2)throw e;ms[w].fechar();ms[w]=abre()} // o motor caiu: abre outro e repete a posição
          av(++ok/ids.length)}}));if(fim)throw Error('cancelada')};
      try{
        const pos=await analisarPartida({lances:jogar(j.ini,j.sans),ini:j.ini,perfil:pf,livro,rodar,fase:(n,f,c)=>{
          atual={id:p.id,frac:n===1?f*.5:.5+f*.5,texto:n===1?`Varrendo a partida, ${Math.round(f*100)}%`:`Aprofundando ${c} lances críticos, ${Math.round(f*100)}%`};
          if(Date.now()-ult>250||f===1){ult=Date.now();avisa('progresso',atual)}}});
        nomeMotor=ms[0].nome||nomeMotor;if(banco.tem(p.id))banco.guardaAnalise(p.id,p.perfil,nomeMotor,pos);banco.desenfileirar(p.id);atual=null;avisa('analisada',{id:p.id});avisa('estado');
      }catch(e){banco.desenfileirar(p.id);atual=null;avisa('estado');if(!fim){console.error('Análise falhou:',e.message);avisa('falha',{texto:'A análise parou: '+e.message});ms.forEach(m=>m.fechar());ms=[]}}
    }
  }finally{ms.forEach(m=>m.fechar());rodandoFila=false;cancela=null}
}
// ---------- posição aberta na tela
let vivo=null,desliga;
async function aoVivo(req,res,b){
  if(!vivo||vivo.morto||vivo.th!==cfg.nucleos){vivo?.fechar();vivo=new MotorNativo(STOCKFISH,{threads:cfg.nucleos,hash:512});vivo.th=cfg.nucleos}
  clearTimeout(desliga);const m=vivo;let fechou=false,ult=0;vivos++;m.parar(); // só uma busca por vez: a mais nova vence
  const eu=aoVivo.n=(aoVivo.n||0)+1,cancelado=()=>fechou||eu!==aoVivo.n;
  res.on('close',()=>{if(!fechou){fechou=true;if(eu===aoVivo.n)m.parar()}});
  res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'});
  const poe=o=>{if(!res.writableEnded&&!res.destroyed)res.write(JSON.stringify(o)+'\n')};
  try{
    const r=await m.buscar({inicio:b.inicio,ucis:b.ucis,fen:b.fen},{prof:b.prof||0,mpv:b.mpv,cancelado,info:(l,prof)=>{if(Date.now()-ult>120){ult=Date.now();poe({linhas:l,prof})}}});
    if(r)poe({fim:true,...r});
  }catch(e){poe({erro:e.message})}
  finally{fechou=true;vivos--;res.end();if(!vivos)desliga=setTimeout(()=>{if(!vivos){vivo?.fechar();vivo=null}},120000)}
}
// ---------- sincronização
async function sinc(){
  if(sync.rodando||!cfg.usuarios.length)return;sync={rodando:true,erro:'',texto:'Conectando ao chess.com…',em:sync.em};avisa('estado');let novas=0;const erros=[];
  for(const u of cfg.usuarios)try{const r=await sincronizar({usuario:u,banco,livro,contato:cfg.contato,aviso:a=>{sync.texto=`${a.usuario}: ${a.mes} (${a.feito+1} de ${a.total} meses), ${novas+a.novas} novas`;avisa('estado')}});novas+=r.novas}catch(e){erros.push(e.message)}
  sync={rodando:false,erro:erros.join('; '),texto:novas?`${novas} ${novas===1?'partida nova':'partidas novas'}`:erros.length?'':'Nenhuma partida nova',em:Date.now()};avisa('estado');avisa('partidas',{novas});
}
// ---------- HTTP
function privado(ip){ip=ip.replace(/^::ffff:/,'');return ip==='::1'||/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)||/^f[cd]|^fe80/i.test(ip)}
const TIPOS={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',wasm:'application/wasm',woff2:'font/woff2',svg:'image/svg+xml',txt:'text/plain; charset=utf-8'};
const corpo=req=>new Promise((ok,no)=>{const p=[];let n=0;req.on('data',c=>{n+=c.length;if(n>60e6){no(Error('arquivo grande demais'));req.destroy()}else p.push(c)});req.on('end',()=>{try{ok(JSON.parse(Buffer.concat(p).toString()||'{}'))}catch{no(Error('pedido inválido'))}});req.on('error',no)});
const FEN=/^[pnbrqkPNBRQK1-8/]{15,90} [wb] [KQkqA-Ha-h-]{1,4} (-|[a-h][36]) \d{1,4} \d{1,5}$/;
const rotas={
  'GET estado':()=>estado(),
  'POST config':b=>{
    if(Array.isArray(b.usuarios))cfg.usuarios=[...new Set(b.usuarios.map(u=>String(u).trim()).filter(u=>/^[\w-]{2,40}$/.test(u)))].slice(0,6);
    if('contato' in b)cfg.contato=String(b.contato).replace(/[^\w.+@-]/g,'').slice(0,80);
    if(b.nucleos)cfg.nucleos=Math.max(1,Math.min(nucleos,Math.floor(+b.nucleos)||1));
    gravaCfg();avisa('estado');if(b.usuarios)sinc();return estado()},
  'POST sincronizar':()=>{sinc();return {}},
  'POST importar':async b=>{const it=itensDe(String(b.texto||''));let ruins=0;const l=[];for(const [p,ex] of it){try{l.push(montar(p,livro,ex))}catch{ruins++}await new Promise(setImmediate)}
    const novas=l.filter(j=>!banco.tem(j.id));banco.salvar(novas);if(novas.length)avisa('partidas',{});return {total:it.length,novas:novas.length,ruins,unica:it.length===1&&l[0]?.id||null}},
  'POST apagar':b=>{cancela?.(String(b.id));banco.apagar(String(b.id));return {}},
  'POST analisar':b=>{const pf=CFG.perfisPc[b.perfil]?b.perfil:'profundo';for(const id of (b.ids||[]).slice(0,500))if(banco.tem(String(id))&&atual?.id!==id)banco.enfileirar(String(id),pf);avisa('estado');tocarFila().catch(e=>console.error(e));return {}},
  'POST cancelar':b=>{const ids=b.id?[String(b.id)]:banco.fila();for(const id of ids){banco.desenfileirar(id);cancela?.(id)}avisa('estado');return {}},
  'POST repertorio':b=>{const d=String(b.dono||'');if(b.apagar)banco.apagaRep(d,String(b.apagar));else if(b.linha?.id&&typeof b.linha.sans==='string')banco.guardaRep(d,b.linha);return {}}
};
const srv=http.createServer(async(req,res)=>{
  const json=(o,c=200)=>{const t=typeof o==='string'?o:JSON.stringify(o);res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(t)};
  try{
    // só aparelhos da rede de casa, e só páginas deste próprio app
    const host=(req.headers.host||'').replace(/:\d+$/,'').replace(/^\[|\]$/g,'');
    if(!privado(req.socket.remoteAddress||'')||!(host==='localhost'||privado(host)))return json({erro:'acesso negado'},403);
    if(req.method==='POST'&&(req.headers.origin!=='http://'+req.headers.host||!/^application\/json/.test(req.headers['content-type']||'')))return json({erro:'acesso negado'},403);
    const u=new URL(req.url,'http://x');
    if(u.pathname.startsWith('/api/')){
      const n=u.pathname.slice(5);
      if(req.method==='GET'&&n==='eventos'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});res.write(`event: estado\ndata: ${JSON.stringify(estado())}\n\n`);telas.add(res);res.on('close',()=>telas.delete(res));return}
      if(req.method==='GET'&&n==='partidas')return json(banco.todasJson());
      if(req.method==='GET'&&n==='analise')return json(banco.analise(u.searchParams.get('id'))||null);
      if(req.method==='GET'&&n==='repertorio')return json(banco.repertorio(u.searchParams.get('dono')||''));
      const b=req.method==='POST'?await corpo(req):null;
      if(req.method==='POST'&&n==='vivo'){
        if(!FEN.test(b.inicio)||!FEN.test(b.fen)||!Array.isArray(b.ucis)||b.ucis.some(x=>!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x)))return json({erro:'posição inválida'},400);
        return aoVivo(req,res,{...b,prof:Math.max(0,Math.min(60,Math.floor(+b.prof)||0)),mpv:Math.max(1,Math.min(5,Math.floor(+b.mpv)||1))});
      }
      const r=Object.hasOwn(rotas,req.method+' '+n)?rotas[req.method+' '+n]:null;return r?json(await r(b)):json({erro:'não existe'},404);
    }
    const f=path.join(SITE,u.pathname==='/'?'index.html':path.normalize(decodeURIComponent(u.pathname)));
    if(!f.startsWith(SITE+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return json({erro:'não existe'},404);
    res.writeHead(200,{'Content-Type':TIPOS[path.extname(f).slice(1)]||'application/octet-stream','Cache-Control':'no-cache'});
    if(f.endsWith('index.html'))res.end(fs.readFileSync(f,'utf8').replace('<!--local-->','<script>globalThis.LOCAL=true</script>'));else fs.createReadStream(f).pipe(res);
  }catch(e){if(!res.headersSent)json({erro:e.message},500);else res.end()}
});
setInterval(()=>{for(const r of telas)r.write(': vivo\n\n')},25000).unref();
const abreNavegador=()=>{if(process.env.SEM_NAVEGADOR)return;const u='http://localhost:'+cfg.porta;const [c,a]=process.platform==='win32'?['cmd',['/c','start','""',u]]:process.platform==='darwin'?['open',[u]]:['xdg-open',[u]];spawn(c,a,{stdio:'ignore',detached:true,windowsVerbatimArguments:true}).on('error',()=>{}).unref()};
srv.on('error',async e=>{
  if(e.code!=='EADDRINUSE')throw e;
  const nosso=await fetch(`http://localhost:${cfg.porta}/api/estado`).then(r=>r.json()).then(j=>'maxNucleos' in j).catch(()=>false);
  if(nosso){console.log('O app já está aberto.');abreNavegador();setTimeout(()=>process.exit(0),800)}else if(cfg.porta<3010){cfg.porta++;srv.listen(cfg.porta)}else{console.error('Nenhuma porta livre entre 3000 e 3010.');process.exit(1)}
});
srv.on('listening',async()=>{
  console.log(`Estudo de xadrez em http://localhost:${cfg.porta}`);for(const e of enderecos())console.log(`No Wi-Fi de casa: ${e}`);console.log('Deixe esta janela aberta enquanto usa. Para sair, feche a janela.');
  const m=new MotorNativo(STOCKFISH);try{await m.pronto;nomeMotor=m.nome}catch(e){erroMotor=e.message;console.error(e.message)}m.fechar();
  avisa('estado');abreNavegador();if(!erroMotor)tocarFila().catch(e=>console.error(e));sinc();
});
if(process.env.PORTA)cfg.porta=+process.env.PORTA;
srv.listen(cfg.porta);
for(const s of ['SIGINT','SIGTERM','SIGHUP'])process.on(s,()=>{vivo?.fechar();try{banco.fechar()}catch{}process.exit(0)});
