import {spawn} from 'node:child_process';
import {Uci} from '../site/uci.js';
export class MotorNativo extends Uci{
  constructor(caminho,{threads=1,hash=64}={}){
    super();
    const p=this.p=spawn(caminho,[],{stdio:['pipe','pipe','ignore'],windowsHide:true});
    let resto='';p.stdout.setEncoding('utf8');
    p.stdout.on('data',d=>{const t=resto+d,i=t.lastIndexOf('\n');resto=t.slice(i+1);if(i>=0)this.recebe(t.slice(0,i))});
    const caiu=m=>{this.morto=true;this.buscando=false;this.morreu?.(Error(m));this.morreu=null};
    p.on('error',e=>caiu('não consegui abrir o Stockfish: '+e.message));p.on('exit',c=>caiu('o Stockfish fechou ('+c+')'));p.stdin.on('error',()=>{});
    this.pronto=this.iniciar({Threads:threads,Hash:hash});this.pronto.catch(()=>{});
  }
  manda(c){if(!this.morto)this.p.stdin.write(c+'\n')}
  fechar(){this.p.kill()}
}
