import {Chess} from '../site/chess.js'; import fs from 'fs';
const D=process.argv[2],P=process.argv[3];const key=f=>f.split(' ').slice(0,4).join(' ');
const pos=new Map(),lines=[];
const at=k=>{if(!pos.has(k))pos.set(k,{e:'',n:'',m:new Map()});return pos.get(k)};
for(const f of 'abcde'){for(const l of fs.readFileSync(`${D}/${f}.tsv`,'utf8').trim().split('\n').slice(1)){
 const [e,n,p]=l.split('\t');const c=new Chess(),s=[];let k=key(c.fen());
 for(const t of p.split(/\s+/).filter(t=>!/^\d+\./.test(t))){const m=c.move(t);{const M=at(k).m;M.set(m.san,(M.get(m.san)||0)+1)};s.push(m.san);k=key(m.after);at(k)}
 const q=at(k);if(!q.n){q.e=e;q.n=n}lines.push([e,n,s.join(' ')])}}
const w=(f,a)=>fs.writeFileSync(new URL('../site/'+f,import.meta.url),'[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n');
w('livro.json',[...pos].map(([k,v])=>[k,v.e,v.n,[...v.m].sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' ')]));w('aberturas.json',lines);
const o={};for(const f of fs.readdirSync(P).filter(f=>/^[wb][KQRBNP]\.svg$/.test(f)))o[f.slice(0,2)]='data:image/svg+xml;base64,'+fs.readFileSync(`${P}/${f}`).toString('base64');
fs.writeFileSync(new URL('../site/pecas.js',import.meta.url),'// Peças cburnett, de Colin M.L. Burnett (GPLv2+)\nexport const PECAS='+JSON.stringify(o,null,1)+';\n');
console.log(pos.size,lines.length);
