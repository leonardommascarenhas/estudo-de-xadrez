import {Chess} from './chess.js';
import {PECAS} from './pecas.js';
const COL='abcdefgh';
// Cada peça vira uma classe (.wK, .bP…), usada no tabuleiro, nas miniaturas e no treino.
const folha=document.createElement('style');folha.textContent=Object.entries(PECAS).map(([k,u])=>`.${k}{background-image:url(${u})}`).join('');document.head.append(folha);
export function miniatura({fen,de,para},lado='w'){ // diagrama parado, para cartões
  let h='';fen.split('/').forEach((l,y)=>{let x=0;for(const ch of l){if(+ch){x+=+ch;continue}const X=lado==='w'?x:7-x,Y=lado==='w'?y:7-y;h+=`<i class="${(ch<'a'?'w':'b')+ch.toUpperCase()}" style="left:${X*12.5}%;top:${Y*12.5}%"></i>`;x++}});
  const m=[de,para].filter(Boolean).map(c=>{let X=COL.indexOf(c[0]),Y=8-c[1];if(lado==='b'){X=7-X;Y=7-Y}return `<u style="left:${X*12.5}%;top:${Y*12.5}%"></u>`}).join('');
  return `<span class="mini-t" aria-hidden="true">${m}${h}</span>`;
}
export class Tabuleiro{
  constructor(el,aoLance){
    this.el=el;this.aoLance=aoLance;this.e={fen:'8/8/8/8/8/8/8/8 w - - 0 1',lado:'w'};this.sel=null;
    el.addEventListener('pointerdown',e=>this.baixa(e));
    el.addEventListener('pointermove',e=>this.move(e));
    el.addEventListener('pointerup',e=>this.solta(e));
    el.addEventListener('pointercancel',()=>{this.fant?.remove();this.fant=null;this.sel=null;this.desenha()});
  }
  // {fen, lado, ultimo:{from,to}, setas:[{de,para,cor}], selo:{casa,s,c,n}, trava, anima}
  set(e){const novo=e.fen!==this.e.fen;if(novo){this.sel=null;this.promo=null;this.fant?.remove();this.fant=null}this.e=e;this.desenha(novo&&e.anima)}
  xy(c){const x=COL.indexOf(c[0]),y=8-c[1];return this.e.lado==='w'?[x,y]:[7-x,7-y]}
  casa(e){const r=this.el.getBoundingClientRect();let x=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);
    if(x<0||y<0||x>7||y>7)return null;if(this.e.lado==='b'){x=7-x;y=7-y}return COL[x]+(8-y)}
  legais(c){return new Chess(this.e.fen).moves({square:c,verbose:true})}
  desenha(anima){
    const {fen,ultimo,setas=[],selo,lado}=this.e,pecas={};
    fen.split(' ')[0].split('/').forEach((l,y)=>{let x=0;for(const ch of l){if(+ch)x+=+ch;else pecas[COL[x++]+(8-y)]=(ch<'a'?'w':'b')+ch.toUpperCase()}});
    this.pecas=pecas;
    const alvos=this.sel?new Set(this.legais(this.sel).map(m=>m.to)):new Set();
    let h='';
    for(let i=0;i<64;i++){
      let x=i%8,y=i>>3;const dx=x,dy=y;if(lado==='b'){x=7-x;y=7-y}
      const c=COL[x]+(8-y),p=pecas[c];let cl=(x+y)%2?'esc':'cla';
      if(ultimo&&(c===ultimo.from||c===ultimo.to))cl+=' ult';if(c===this.sel)cl+=' sel';if(alvos.has(c))cl+=p?' cap':' alvo';
      let est='';
      if(p){
        if(anima&&ultimo?.to===c){const a=this.xy(ultimo.from),b=this.xy(c);est=`--dx:${(a[0]-b[0])*100}%;--dy:${(a[1]-b[1])*100}%`}}
      h+=`<div class="${cl}">${dx===0?`<i class="n">${8-y}</i>`:''}${dy===7?`<i class="l">${COL[x]}</i>`:''}${p?`<b class="${p}${anima&&ultimo?.to===c?' anda':''}${this.fant&&c===this.sel?' some':''}" style="${est}"></b>`:''}</div>`;
    }
    let s='';for(const a of setas){const [x1,y1]=this.xy(a.de),[x2,y2]=this.xy(a.para),d=Math.hypot(x2-x1,y2-y1),ux=(x2-x1)/d,uy=(y2-y1)/d,
      X=x1+.5,Y=y1+.5,ex=x2+.5-ux*.12,ey=y2+.5-uy*.12,bx=ex-ux*.36,by=ey-uy*.36,w=.09,q=.23;
      s+=`<polygon style="fill:${a.cor}" points="${[[X-uy*w,Y+ux*w],[bx-uy*w,by+ux*w],[bx-uy*q,by+ux*q],[ex,ey],[bx+uy*q,by-ux*q],[bx+uy*w,by-ux*w],[X+uy*w,Y-ux*w]].map(p=>p.map(n=>n.toFixed(3)).join()).join(' ')}"/>`}
    h+=`<svg viewBox="0 0 8 8" aria-hidden="true">${s}</svg>`;
    if(selo){const [x,y]=this.xy(selo.casa);h+=`<span class="selo" style="background:${selo.c};left:${Math.min((x+1)*12.5-1,97.5)}%;top:${Math.max(y*12.5+1,2.5)}%">${selo.s}</span>`}
    if(this.promo){const [x]=this.xy(this.promo.to);const cor=fen.split(' ')[1];
      h+=`<div class="promo" style="left:${x*12.5}%;${this.xy(this.promo.to)[1]===0?'top:0':'bottom:0'}">${[...'qnrb'].map(p=>`<button data-p="${p}" aria-label="Promover: ${({q:'dama',n:'cavalo',r:'torre',b:'bispo'})[p]}" class="${cor+p.toUpperCase()}"></button>`).join('')}</div>`}
    this.el.innerHTML=h;
  }
  baixa(e){
    const b=e.target.closest('[data-p]');
    if(b){const p=this.promo;this.promo=null;this.sel=null;this.aoLance({...p,promotion:b.dataset.p});return}
    if(this.promo){this.promo=null;this.sel=null;this.desenha();return}
    if(this.e.trava||e.button)return;
    const c=this.casa(e),p=this.pecas[c];
    if(this.sel&&c!==this.sel&&this.tenta(this.sel,c)){e.preventDefault();return}
    if(!p||p[0]!==this.e.fen.split(' ')[1]){if(this.sel){this.sel=null;this.desenha()}return}
    e.preventDefault();try{this.el.setPointerCapture(e.pointerId)}catch{}
    this.eraSel=this.sel===c;this.sel=c;this.ini=[e.clientX,e.clientY];this.arr=true;this.desenha();
  }
  move(e){
    if(!this.arr)return;
    if(!this.fant){if(Math.hypot(e.clientX-this.ini[0],e.clientY-this.ini[1])<5)return;
      this.fant=document.createElement('div');this.fant.className='fant '+this.pecas[this.sel];const w=this.el.clientWidth/8;
      this.fant.style.cssText=`width:${w}px;height:${w}px`;document.body.append(this.fant);this.desenha()}
    this.fant.style.left=e.clientX+'px';this.fant.style.top=e.clientY+'px';
  }
  solta(e){
    if(!this.arr)return;this.arr=false;const c=this.casa(e),de=this.sel;
    if(this.fant){this.fant.remove();this.fant=null;if(!(c&&c!==de&&this.tenta(de,c,true))){this.sel=null;this.desenha()}}
    else if(this.eraSel){this.sel=null;this.desenha()}
  }
  tenta(de,para,arrastou){
    const m=this.legais(de).filter(m=>m.to===para);if(!m.length)return false;
    if(m[0].promotion){this.promo={from:de,to:para};this.desenha();return true}
    this.sel=null;const r=this.aoLance({from:de,to:para},arrastou);if(r===false)this.desenha();return true;
  }
}
