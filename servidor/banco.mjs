import {DatabaseSync} from 'node:sqlite';
export function abrirBanco(arq){
  const d=new DatabaseSync(arq);
  d.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS partidas(id TEXT PRIMARY KEY,ord TEXT,json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS analises(id TEXT PRIMARY KEY,perfil TEXT,motor TEXT,json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS arquivos(url TEXT PRIMARY KEY,etag TEXT,completo INTEGER);
    CREATE TABLE IF NOT EXISTS fila(n INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE,perfil TEXT);
    CREATE TABLE IF NOT EXISTS repertorio(dono TEXT,id TEXT,json TEXT NOT NULL,PRIMARY KEY(dono,id));`);
  const q=s=>d.prepare(s),S={tem:q('SELECT 1 FROM partidas WHERE id=?'),ins:q('INSERT OR REPLACE INTO partidas VALUES(?,?,?)'),um:q('SELECT json FROM partidas WHERE id=?'),
    todas:q('SELECT p.json,a.perfil FROM partidas p LEFT JOIN analises a ON a.id=p.id ORDER BY p.ord DESC'),arq:q('SELECT * FROM arquivos WHERE url=?'),gArq:q('INSERT OR REPLACE INTO arquivos VALUES(?,?,?)'),
    an:q('SELECT * FROM analises WHERE id=?'),gAn:q('INSERT OR REPLACE INTO analises VALUES(?,?,?,?)'),prox:q('SELECT * FROM fila ORDER BY n LIMIT 1'),fila:q('SELECT id FROM fila ORDER BY n'),
    poe:q('INSERT OR REPLACE INTO fila(id,perfil) VALUES(?,?)'),tira:q('DELETE FROM fila WHERE id=?'),rep:q('SELECT json FROM repertorio WHERE dono=?'),gRep:q('INSERT OR REPLACE INTO repertorio VALUES(?,?,?)'),xRep:q('DELETE FROM repertorio WHERE dono=? AND id=?')};
  return {
    tem:id=>!!S.tem.get(id),partida:id=>{const r=S.um.get(id);return r&&JSON.parse(r.json)},
    salvar(l){d.exec('BEGIN');try{for(const {an,temAn,...j} of l)S.ins.run(j.id,j.ord,JSON.stringify(j));d.exec('COMMIT')}catch(e){d.exec('ROLLBACK');throw e}},
    precisaoChesscom(id,b,p){const j=this.partida(id);if(j&&!j.acB){j.acB=b;j.acP=p;this.salvar([j])}},
    todasJson:()=>'['+S.todas.all().map(r=>r.perfil?r.json.slice(0,-1)+',"temAn":true}':r.json).join(',\n')+']',
    apagar(id){for(const t of ['partidas','analises','fila'])q(`DELETE FROM ${t} WHERE id=?`).run(id)},
    arquivo:u=>S.arq.get(u),guardaArquivo:(u,e,c)=>S.gArq.run(u,e,c),
    analise:id=>{const r=S.an.get(id);return r&&{perfil:r.perfil,motor:r.motor,pos:JSON.parse(r.json)}},guardaAnalise:(id,p,m,pos)=>S.gAn.run(id,p,m,JSON.stringify(pos)),
    proxima:()=>S.prox.get(),fila:()=>S.fila.all().map(r=>r.id),enfileirar:(id,p)=>S.poe.run(id,p),desenfileirar:id=>S.tira.run(id),
    repertorio:dono=>S.rep.all(dono).map(r=>JSON.parse(r.json)),guardaRep:(dono,l)=>S.gRep.run(dono,l.id,JSON.stringify(l)),apagaRep:(dono,id)=>S.xRep.run(dono,id),
    fechar:()=>d.close()};
}
