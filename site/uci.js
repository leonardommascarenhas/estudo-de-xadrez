// Protocolo UCI, igual no navegador e no servidor. Quem herda define this.pronto, manda(c) e fechar().
import {parseInfo,terminal,vez} from './core.js';
export class Uci{
  constructor(){this.fila=Promise.resolve();this.ouvir=null;this.mpv=0}
  recebe(t){for(const l of t.split(/[\r\n]+/))if(l)this.ouvir?.(l)}
  iniciar(opcoes){return new Promise((res,rej)=>{this.morreu=rej;
    this.ouvir=l=>{if(l.startsWith('id name '))this.nome=l.slice(8);
      if(l==='uciok'){for(const [k,v] of Object.entries(opcoes))this.manda(`setoption name ${k} value ${v}`);this.manda('isready')}
      else if(l==='readyok'){this.morreu=null;this.ouvir=null;res()}};
    this.manda('uci')})}
  parar(){if(this.buscando)this.manda('stop')}
  // pos: {inicio, ucis:[...], fen}. Uma busca por vez; devolve as linhas em ordem.
  buscar(pos,o){const p=this.fila.then(()=>this._buscar(pos,o));this.fila=p.catch(()=>{});return p}
  async _buscar(pos,{prof,mpv=1,so,info,cancelado}){
    await this.pronto;
    const t=terminal(pos.fen);if(t)return {linhas:[t],prof:0};
    if(cancelado?.())return null;
    if(mpv!==this.mpv){this.manda('setoption name MultiPV value '+mpv);this.mpv=mpv}
    return new Promise((res,rej)=>{
      const lado=vez(pos.fen),L=[];let d=0;this.morreu=rej;this.buscando=true;
      this.ouvir=l=>{
        const i=parseInfo(l,lado);
        if(i){L[i.mpv-1]=i;d=Math.max(d,i.depth);info?.(L.filter(Boolean),i.depth)}
        else if(l.startsWith('bestmove')){this.buscando=false;this.morreu=null;this.ouvir=null;res({linhas:L.filter(Boolean).map(({mpv,...x})=>x),prof:d})}
      };
      this.manda(`position fen ${pos.inicio}${pos.ucis.length?' moves '+pos.ucis.join(' '):''}`);
      this.manda((prof?'go depth '+prof:'go infinite')+(so?' searchmoves '+so:''));
      if(cancelado?.())this.manda('stop');
    });
  }
}
