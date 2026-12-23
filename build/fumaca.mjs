// Teste do app já aberto (npm start ou Iniciar.bat): motor, importação, análise e busca ao vivo.
const B='http://localhost:3000',espera=ms=>new Promise(r=>setTimeout(r,ms));
const pede=async(r,d)=>{const x=await fetch(B+'/api/'+r,d?{method:'POST',headers:{'Content-Type':'application/json',Origin:B},body:JSON.stringify(d)}:{});if(!x.ok)throw Error(r+' '+x.status+' '+await x.text());return x};
const ate=async(oque,f,s)=>{let ult;for(const fim=Date.now()+s*1000;Date.now()<fim;await espera(500))try{const v=await f();if(v){console.log('ok',oque);return v}}catch(e){ult=e}throw Error('não aconteceu: '+oque+(ult?' ('+ult.message+')':''))};
const est=await ate('app aberto e motor pronto',async()=>{const e=await(await pede('estado')).json();if(e.erroMotor)throw Error(e.erroMotor);return e.motor&&e},180);
console.log(est.motor,'|',est.nucleos,'núcleos');
const {unica:id}=await(await pede('importar',{texto:'1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1'})).json();
if(!id)throw Error('não importou');
await pede('analisar',{ids:[id],perfil:'rapido'});
const a=await ate('análise completa',async()=>(await pede('analise?id='+id)).json(),120);
if(a.pos.length!==15||a.pos.at(-1).linhas[0].mate!==0)throw Error('análise errada');
const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',t=await(await pede('vivo',{inicio:fen,fen,ucis:[],prof:14,mpv:3})).text(),f=JSON.parse(t.trim().split('\n').at(-1));
if(!f.fim||f.linhas.length!==3)throw Error('ao vivo: '+t.slice(-300));console.log('ok ao vivo');
if(!(await(await fetch(B)).text()).includes('LOCAL=true'))throw Error('tela');console.log('ok tela');
