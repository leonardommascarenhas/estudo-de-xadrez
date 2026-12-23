// Stockfish (WASM, uma thread por worker). O arquivo é baixado uma vez e repassado a todos os workers.
import {Uci} from './uci.js';
let carga;
export function carregar(prog=()=>{}){
  return carga||=(async()=>{
    const [js,r]=await Promise.all([fetch('stockfish-19-lite-single.js').then(r=>{if(!r.ok)throw Error('motor '+r.status);return r.text()}),fetch('stockfish-19-lite-single.wasm')]);
    if(!r.ok)throw Error('motor '+r.status);
    const partes=[];let n=0;const rd=r.body.getReader();
    for(;;){const {done,value}=await rd.read();if(done)break;partes.push(value);n+=value.length;prog(n)}
    const wasm=await new Blob(partes).arrayBuffer();
    const pre=`let ok;const espera=new Promise(r=>ok=r);
addEventListener('message',e=>{if(e.data&&e.data.wasm){e.stopImmediatePropagation();ok(e.data.wasm)}});
self.fetch=()=>espera.then(b=>new Response(b,{headers:{'Content-Type':'application/wasm'}}));\n`;
    return {wasm,url:URL.createObjectURL(new Blob([pre,js],{type:'text/javascript'}))};
  })().catch(e=>{carga=null;throw e});
}
export class Motor extends Uci{
  constructor(hash=32){
    super();
    this.pronto=carregar().then(({wasm,url})=>{
      this.w=new Worker(url);this.w.onerror=e=>this.morreu?.(Error(e.message||'o motor parou'));
      this.w.onmessage=e=>this.recebe(String(e.data));
      this.w.postMessage({wasm});
      return this.iniciar({Hash:hash});
    });
    this.pronto.catch(()=>{});
  }
  manda(c){this.w.postMessage(c)}
  fechar(){this.w?.terminate();this.morreu?.(Error('cancelado'))}
}
