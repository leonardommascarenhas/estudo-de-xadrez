// Sons curtos gerados na hora, sem arquivos.
import {pref} from './dados.js';
let ctx;
function toque(freq,dur,{tipo='sine',vol=.08,em=0,ate=freq}={}){
  try{ctx||=new AudioContext();if(ctx.state==='suspended')ctx.resume();const t=ctx.currentTime+em,o=ctx.createOscillator(),g=ctx.createGain();
    o.type=tipo;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(ate,t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+dur)}catch{}
}
export const som={
  ligado:pref.ler('som',true),
  trocar(){this.ligado=!this.ligado;pref.gravar('som',this.ligado)},
  lance(m){if(this.ligado)toque(m?.captured?260:340,.07,{tipo:'triangle',vol:.16,ate:m?.captured?110:170})},
  erro(){if(this.ligado)toque(170,.18,{tipo:'triangle',vol:.12,ate:95})},
  fim(limpo){if(!this.ligado)return;for(const [i,f] of (limpo?[523,659,784]:[440,523]).entries())toque(f,.22,{vol:.07,em:i*.08})}
};
