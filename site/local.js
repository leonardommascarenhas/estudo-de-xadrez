// Ligação com o servidor do app no PC. Na página da web este arquivo não faz nada.
export const LOCAL=!!globalThis.LOCAL;
export const E={usuarios:[],fila:[],atual:null,sync:{},rede:[]}; // último estado recebido do servidor
export async function api(rota,dados){
  let r;try{r=await fetch('/api/'+rota,dados?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dados)}:{})}
  catch{throw Error('O app no PC não respondeu. Confira se a janela dele está aberta.')}
  const j=await r.json();if(!r.ok)throw Error(j.erro||'erro '+r.status);return j;
}
export function ouvir(f){ // f(tipo, dados)
  const s=new EventSource('/api/eventos');
  for(const t of ['estado','progresso','analisada','partidas','falha'])s.addEventListener(t,e=>{const d=JSON.parse(e.data);if(t==='estado')Object.assign(E,d);if(t==='progresso')E.atual=d;f(t,d)});
  s.onerror=()=>f('caiu');
}
export class MotorRemoto{ // mesma interface do motor do navegador
  parar(){this.c?.abort()}
  fechar(){this.parar()}
  async buscar(pos,{prof,mpv,info,cancelado}){
    if(cancelado())return null;
    const c=this.c=new AbortController();this.buscando=true;
    try{
      const r=await fetch('/api/vivo',{method:'POST',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({...pos,prof,mpv})});
      if(!r.ok)throw Error((await r.json()).erro);
      const l=r.body.pipeThrough(new TextDecoderStream()).getReader();let t='',fim=null;
      for(;;){const {done,value}=await l.read();if(done)break;t+=value;const p=t.split('\n');t=p.pop();
        for(const x of p){const o=JSON.parse(x);if(o.erro)throw Error(o.erro);if(o.fim)fim=o;else info(o.linhas,o.prof)}}
      return fim;
    }catch(e){if(e.name==='AbortError')return null;throw e}
    finally{if(this.c===c)this.buscando=false}
  }
}
