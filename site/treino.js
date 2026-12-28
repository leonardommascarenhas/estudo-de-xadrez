// Sessão de treino de aberturas, sem nada de tela. Quem chama desenha e controla o tempo das respostas.
import {START,jogar,revisar} from './core.js';
export const lancesDe=l=>l.sans.split(' ');
export const aprendida=(rep,l)=>(rep.get(l.id)?.vezes||0)>0;
export const devida=(rep,l,agora)=>aprendida(rep,l)&&(rep.get(l.id).proxima||0)<=agora;
export const MINIMO={aprender:0,praticar:1,sequencia:3,relogio:3};
export const RELOGIO={inicio:60e3,bonus:5e3};
const mexe=(l,sorte)=>{const r=[...l];for(let i=r.length-1;i>0;i--){const j=Math.floor(sorte()*(i+1));[r[i],r[j]]=[r[j],r[i]]}return r};

export function itensDoModo(curso,modo,rep,agora,sorte=Math.random){
  const sei=curso.linhas.filter(l=>aprendida(rep,l)),it=l=>({curso,linha:l});
  if(modo==='aprender')return curso.linhas.filter(l=>!aprendida(rep,l)).map(it);
  if(modo==='praticar'){const v=sei.filter(l=>devida(rep,l,agora));return (v.length?v:sei).sort((a,b)=>rep.get(a.id).proxima-rep.get(b.id).proxima).map(it)}
  return mexe(sei,sorte).map(it);
}
// Índice do primeiro lance seu que ainda não apareceu em nenhuma linha aprendida do curso.
export function pontoNovo(curso,linha,cor,rep){
  const s=lancesDe(linha),sei=curso.linhas.filter(l=>l.id!==linha.id&&aprendida(rep,l)).map(l=>lancesDe(l));
  const visto=n=>sei.some(o=>o.length>=n&&s.slice(0,n).every((x,i)=>x===o[i]));
  let i=cor==='w'?0:1;while(i<s.length&&visto(i+1))i+=2;
  return i<s.length?i:cor==='w'?0:1;
}

export class Treino{
  constructor({modo,itens,rep,salvar=()=>{},recorde=0,agora=()=>Date.now(),sorte=Math.random}){
    Object.assign(this,{modo,itens,rep,salvar,recorde,agora,sorte,n:0,feitas:0,acabou:false,novoRecorde:false,limite:null});this.abrir();
  }
  get item(){return this.itens[this.n]}
  get cor(){return this.item.linha.cor||this.item.curso.cor}
  abrir(){
    const {curso,linha}=this.item;this.ms=jogar(START,lancesDe(linha));
    this.inicio=this.modo==='aprender'?Math.max(0,pontoNovo(curso,linha,this.cor,this.rep)-1):0;
    this.passe=this.modo==='aprender'?1:2;this._zera();
  }
  _zera(){this.i=this.inicio;this.erros=0;this.aqui=0;this.fim=false;this.errado=null;this.marcas={}}
  get fen(){return this.i?this.ms[this.i-1].after:START}
  get ultimo(){return this.ms[this.i-1]}
  get certo(){return this.ms[this.i]}
  get minhaVez(){return !this.fim&&!this.acabou&&this.certo?.color===this.cor}
  get dele(){return !this.fim&&!this.acabou&&!!this.certo&&this.certo.color!==this.cor}
  get guiado(){return this.modo==='aprender'&&this.passe===1}
  get cronometrado(){return this.modo==='relogio'}
  get resta(){return this.limite===null?RELOGIO.inicio:Math.max(0,this.limite-this.agora())}
  responder(){if(this.dele){this.i++;this._confere()}}
  // m: lance já validado, com san. Devolve 'certo', 'outro' (está no curso, mas não nesta linha) ou 'errado'.
  jogar(m,chaveAntes){
    if(!this.minhaVez)return null;
    if(this.cronometrado&&this.limite===null)this.limite=this.agora()+RELOGIO.inicio;
    if(this.venceu())return null;
    if(m.san===this.certo.san){this.marcas[this.i]||=1;this.i++;this.aqui=0;this.errado=null;this._confere();return 'certo'}
    this.aqui++;
    if(this.item.curso.pos?.[chaveAntes]?.includes(m.san)){this.errado={m,outro:true};return 'outro'}
    this.erros++;this.marcas[this.i]=2;this.errado={m};
    if(this.modo==='sequencia')this._acaba();
    return 'errado';
  }
  dica(){if(!this.minhaVez||this.modo==='sequencia')return;if(!this.guiado){this.erros++;this.marcas[this.i]=2}this.aqui=2;this.errado=null}
  venceu(){if(this.cronometrado&&this.limite!==null&&!this.acabou&&this.resta===0)this._acaba();return this.acabou}
  _acaba(){this.acabou=true;if(this.feitas>this.recorde){this.recorde=this.feitas;this.novoRecorde=true}}
  _confere(){
    if(this.i<this.ms.length)return;
    if(this.guiado){this.passe=2;this._zera();this.virou=true;return}
    this.fim=true;this.virou=false;
    if(this.modo==='sequencia'||this.cronometrado){this.feitas++;if(this.cronometrado&&!this.erros)this.limite+=RELOGIO.bonus;return}
    this.feitas++;this._grava();
  }
  _grava(){
    const {linha,curso}=this.item,agora=this.agora(),v=this.rep.get(linha.id)||{id:linha.id,cor:this.cor,sans:linha.sans,nome:linha.nome,...(curso.id==='meu'?{}:{curso:curso.id}),caixa:0,proxima:0,vezes:0,erros:0};
    // praticar antes da hora não adianta a próxima revisão
    const cedo=this.modo==='praticar'&&!this.erros&&(v.proxima||0)>agora;
    this.doc=cedo?{...v,vezes:v.vezes+1}:revisar(v,this.erros,agora);this.salvar(this.doc);
  }
  get temProxima(){return this.n+1<this.itens.length||this.modo==='sequencia'||this.cronometrado}
  proxima(){
    if(this.n+1>=this.itens.length){if(this.modo==='sequencia'||this.cronometrado){this.itens=mexe(this.itens,this.sorte);this.n=0}else return false}else this.n++;
    this.virou=false;this.abrir();return true;
  }
  repetir(){this.passe=this.modo==='aprender'?1:2;this.virou=false;this._zera()}
}

// O que as suas partidas dizem sobre um curso: quantas passaram por ele, o resultado e onde você saiu.
export function partidasNoCurso(curso,jogos,souEu,pontos){
  const r={n:0,p:0,saidas:new Map()};
  for(const j of jogos){
    if(!souEu(curso.cor==='w'?j.brancas:j.pretas))continue;
    let certos=0,saiu=null;
    for(let i=curso.cor==='w'?0:1;i<Math.min(j.chaves.length,j.sans.length);i+=2){
      const ok=curso.pos[j.chaves[i]];if(!ok)continue;
      if(ok.includes(j.sans[i]))certos++;else{saiu={k:j.chaves[i],i,san:j.sans[i],certo:ok[0],j};break}
    }
    if(certos<3&&!j.chaves.includes(curso.capa.k))continue;
    r.n++;if(j.res)r.p+=pontos(j,curso.cor);
    if(saiu){const c=saiu.k+saiu.san,q=r.saidas.get(c)||{...saiu,n:0,p:0};q.n++;if(j.res)q.p+=pontos(j,curso.cor);r.saidas.set(c,q)}
  }
  r.saidas=[...r.saidas.values()].sort((a,b)=>b.n-a.n);return r;
}
