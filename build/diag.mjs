import {spawn} from 'node:child_process';
const e='motor/stockfish.exe';
const roda=(nome,op,cmds,args=[])=>new Promise(r=>{const t=Date.now(),p=spawn(e,args,op),L=[];const l=x=>L.push(((Date.now()-t)/1000).toFixed(1)+' '+x);let n=0;
 p.stdout.on('data',d=>{const s=String(d);n+=s.length;l('out '+JSON.stringify(s.slice(0,60))+'…'+JSON.stringify(s.slice(-40)));if(s.includes('uciok')&&cmds[1])p.stdin.write(cmds[1]);if(s.includes('readyok')&&cmds[2])p.stdin.write(cmds[2])});p.stderr?.on('data',d=>l('err '+String(d).slice(0,300)));
 p.on('error',x=>l('error '+x.message));p.on('exit',(c,s)=>{l('exit '+c+' '+s);fim()});let ok;const fim=()=>{if(!ok){ok=1;console.log('##',nome,'\n  '+L.join('\n  '));r()}};
 if(cmds[0])p.stdin.write(cmds[0]);setTimeout(()=>{p.kill();fim()},18000)});
const C=['uci\n','isready\n','go depth 8\n'];
await Promise.all([roda('app: stderr ignore, windowsHide',{stdio:['pipe','pipe','ignore'],windowsHide:true},C),
roda('stderr pipe',{stdio:['pipe','pipe','pipe']},C),
roda('sem windowsHide, stderr inherit',{stdio:['pipe','pipe','inherit']},C),
roda('hash 16 threads 1',{stdio:['pipe','pipe','pipe']},['uci\n','setoption name Threads value 1\nsetoption name Hash value 16\nisready\n','go depth 8\n']),
roda('hash 64',{stdio:['pipe','pipe','pipe']},['uci\n','setoption name Threads value 1\nsetoption name Hash value 64\nisready\n','go depth 8\n'])]);
