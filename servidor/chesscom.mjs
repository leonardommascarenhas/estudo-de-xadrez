// API pública do chess.com: em série, com ETag, e cada mês fechado é baixado uma vez só.
import {deJson,montar} from '../site/core.js';
const API=process.env.CHESSCOM_API||'https://api.chess.com/pub/player/',espera=ms=>new Promise(r=>setTimeout(r,ms));
async function pede(url,etag,ua){
  for(let i=0;;i++){
    let r;try{r=await fetch(url,{headers:{'User-Agent':ua,...(etag?{'If-None-Match':etag}:{})},signal:AbortSignal.timeout(60000)})}
    catch(e){if(i>=3)throw Error('sem conexão com o chess.com');await espera(2000*2**i);continue}
    if((r.status===429||r.status>=500)&&i<5){await espera(Math.max(+r.headers.get('retry-after')*1000||0,2000*2**i));continue}
    return r;
  }
}
export async function sincronizar({usuario,banco,livro,contato,aviso}){
  const u=usuario.toLowerCase(),ua='estudo-de-xadrez/1.0 (uso pessoal'+(contato?'; '+contato:'')+')';
  let r=await pede(API+encodeURIComponent(u)+'/games/archives',null,ua);
  if(r.status===404)throw Error(`o usuário “${usuario}” não existe no chess.com`);
  if(!r.ok)throw Error('o chess.com respondeu '+r.status);
  const meses=((await r.json()).archives||[]).filter(x=>/^https?:\/\/[^/]+\/pub\/player\/[^/]+\/games\/\d{4}\/\d{2}$/.test(x)).reverse();
  let novas=0,ruins=0;
  for(const [i,url] of meses.entries()){
    const [a,m]=url.split('/').slice(-2).map(Number),salvo=banco.arquivo(url);
    if(salvo?.completo)continue;
    aviso({usuario,mes:`${String(m).padStart(2,'0')}/${a}`,feito:i,total:meses.length,novas});
    const inicio=Date.now(); r=await pede(API+encodeURIComponent(u)+`/games/${a}/${String(m).padStart(2,'0')}`,salvo?.etag,ua);
    const completo=inicio>Date.UTC(a,m,2)?1:0; // só depois do dia 2 do mês seguinte (UTC)
    if(r.status===304){banco.guardaArquivo(url,salvo.etag,completo);continue}
    if(!r.ok)throw Error(`o chess.com respondeu ${r.status} em ${m}/${a}`);
    const lote=[];
    for(const [pgn,ex] of deJson(await r.json())){
      if(banco.tem(ex.id)){if(ex.acB)banco.precisaoChesscom(ex.id,ex.acB,ex.acP);continue}
      try{lote.push(montar(pgn,livro,ex))}catch{ruins++}
      await new Promise(setImmediate);
    }
    banco.salvar(lote);novas+=lote.length;banco.guardaArquivo(url,r.headers.get('etag')||'',completo);
  }
  return {novas,ruins};
}
