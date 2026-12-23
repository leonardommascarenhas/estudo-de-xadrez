import test from 'node:test';import A from 'node:assert/strict';import fs from 'fs';
import * as C from '../site/core.js';
const livro=C.lerLivro(JSON.parse(fs.readFileSync(new URL('../site/livro.json',import.meta.url))));
const J=s=>C.jogar(C.START,s.split(' '));
test('EP',()=>{A.equal(C.ep({cp:0}),.5);A.ok(Math.abs(C.ep({cp:130})+C.ep({cp:-130})-1)<1e-12);A.equal(C.ep({mate:-3}),0);A.equal(C.epDe({mate:-3},'b'),1);A.equal(C.ep({mate:0,venc:'w'}),1)});
test('UCI',()=>{const l='info depth 12 seldepth 18 multipv 2 score cp 35 nodes 9 pv e7e5 g1f3';
 A.equal(C.parseInfo(l,'w').cp,35);A.equal(C.parseInfo(l,'b').cp,-35);A.equal(C.parseInfo(l,'b').mpv,2);
 A.equal(C.parseInfo('info depth 9 score mate -2 pv a2a3','b').mate,2);A.equal(C.parseInfo('info depth 9 score cp 3 lowerbound pv a2a3','w'),null)});
test('terminal',()=>{A.equal(C.terminal(J('f3 e5 g4 Qh4#').at(-1).after).venc,'b');A.deepEqual(C.terminal('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'),{cp:0,fim:true})});
test('SEE',()=>{
 A.equal(C.maiorGanho('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1'),3,'pendurada');
 A.equal(C.maiorGanho('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1'),0,'defendida');
 A.equal(C.maiorGanho('4k3/8/2p5/3n4/8/1B6/8/4K3 w - - 0 1'),0,'troca igual');
 A.equal(C.maiorGanho('3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1'),3,'raio-x');
 A.equal(C.maiorGanho('3rk3/8/8/3n4/8/8/8/3RK3 w - - 0 1'),0);
 A.equal(C.maiorGanho('4r1k1/8/8/8/5b2/8/4N3/4K3 w - - 0 1'),0,'atacante cravado');
});
test('livro',()=>{const m=J('e4 e5 Nf3 Nc6 Bb5');A.match(C.nomeAbertura(m,livro).n,/^Ruy Lopez/);
 const a=J('d4 Nf6 c4 e6 Nc3 Bb4').at(-1).after,b=J('c4 e6 Nc3 Nf6 d4 Bb4').at(-1).after;A.equal(C.chave(a),C.chave(b));A.ok(livro.has(C.chave(b)));
 A.ok(!livro.has(C.chave(J('e4 e5 Nf3 Nc6 Bb5 h5 a3').at(-1).after)))});
const P=(a,b)=>({linhas:[a,...(b?[b]:[])]});
test('perda com pretas e classes',()=>{const m=J('a3 h6 h4 a6'),l=new Map();
 const r=C.classificar(m,[P({cp:0,pv:['a2a3']}),P({cp:0,pv:['e7e5']}),P({cp:30,pv:['h2h4']}),P({cp:0,pv:['e7e5']}),P({cp:300,pv:['e2e4']})],l);
 A.equal(r[0].k,'melhor');A.ok(r[1].perda>.02&&r[1].perda<.05);A.equal(r[1].k,'bom');A.equal(r[3].k,'blunder')});
test('brilhante x troca de damas',()=>{
 const f='rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 11';void f;
 const m=C.jogar('r1b1kb1r/pppp1ppp/2n5/4p3/2B1n3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1',['Bxf7+']);
 A.ok(C.sacrificio(m[0]));
 A.ok(!C.sacrificio(C.jogar('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1',['Qxd8+'])[0]))});
test('precisão',()=>{const z=C.precisao(Array(20).fill({cp:20}));A.equal(z.w,100);const q=C.precisao([{cp:0},{cp:0},{cp:500},{cp:500},{cp:500}]);A.ok(q.b<q.w)});
test('PGN múltiplo',()=>{const g='[Event "a"]\n[White "X"]\n\n1. e4 {[%clk 0:09:59]} e5 {[%clk 0:09:58]} 1-0';
 const s=C.separarPgn(g+'\n\n'+g+'\n\n\n'+g);A.equal(s.length,3);const p=C.lerPartida(s[1]);A.deepEqual(p.sans,['e4','e5']);A.deepEqual(p.relogios,['0:09:59','0:09:58']);
 A.equal(C.separarPgn('1. e4 e5').length,1);
 A.equal(C.lerPartida('1. e4 a6 2. e5 d5 3. exd6 a5 4. dxc7 a4 5. cxb8=Q Rxb8 6. Nf3 h6 7. Be2 h5 8. O-O *').sans.at(-1),'O-O')});
test('repetição',()=>{const l=C.revisar({caixa:2},0,0);A.equal(l.proxima,7*864e5);A.equal(C.revisar(l,1,5).caixa,0)});
test('linhas do motor no Windows, com \\r\\n cortado em qualquer ponto',async()=>{
 const {Uci}=await import('../site/uci.js');const m=new Uci(),L=[];m.manda=()=>{};m.ouvir=l=>L.push(l);
 m.recebe('id name X\r\nuciok\r');m.recebe('\nreadyok');A.deepEqual(L,['id name X','uciok','readyok'])});
