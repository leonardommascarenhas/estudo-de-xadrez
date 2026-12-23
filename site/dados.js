import {LOCAL,api} from './local.js';
// Partidas ficam no navegador (IndexedDB). O repertório vai para a conta quando a página permite.
const mem=new Map();let idb;
const abrir=()=>idb||=new Promise(r=>{try{const q=indexedDB.open('estudo-xadrez',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('partidas',{keyPath:'id'});q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const op=async(modo,f)=>{const d=await abrir();if(!d)return null;return new Promise(r=>{try{const t=d.transaction('partidas',modo),q=f(t.objectStore('partidas'));t.oncomplete=()=>r(q?.result??true);t.onerror=t.onabort=()=>r(null)}catch{r(null)}})};
export const partidas={
  async todas(){return await op('readonly',s=>s.getAll())||[...mem.values()]},
  async salvar(l){for(const p of l)mem.set(p.id,p);return op('readwrite',s=>{for(const p of l)s.put(p)})},
  async apagar(id){mem.delete(id);return op('readwrite',s=>s.delete(id))}
};
export const pref={ler(k,p){try{return JSON.parse(localStorage.getItem('ex:'+k))??p}catch{return p}},gravar(k,v){try{localStorage.setItem('ex:'+k,JSON.stringify(v));return true}catch{return false}}};

export const repertorio={
  linhas:new Map(LOCAL?[]:pref.ler('rep',[]).map(l=>[l.id,l])),col:null,onde:'navegador',aoMudar(){},filas:{},
  _local(){if(!LOCAL)pref.gravar('rep',[...this.linhas.values()])},
  async trocar(dono){ // no PC, cada jogador tem o seu repertório
    this.dono=dono;this.onde='pc';try{const l=await api('repertorio?dono='+encodeURIComponent(dono));if(this.dono===dono){this.linhas=new Map(l.map(x=>[x.id,x]));this.aoMudar()}}catch(e){console.warn(e)}
  },
  async ligar(){
    try{
      const c=globalThis.claude;if(!c?.use)return;
      const [db,user]=await Promise.all([c.use('db'),c.use('user')]);const id=db&&user&&await user.id();if(!id)return;
      const col=db.collection('data/users/'+id);
      col.onSnapshot(s=>{
        if(s.metadata?.fromCache)return;
        const pend=[...this.linhas.values()].filter(l=>l.pend);
        this.linhas=new Map(s.docs.map(d=>[d.id,{...d.data(),id:d.id}]));
        for(const l of pend)this.linhas.set(l.id,l);
        const antes=this.col;this.col=col;this.onde='conta';this._local();this.aoMudar();
        if(!antes)for(const l of pend)this._enviar(l.id);
      },()=>{this.col=null;this.onde='navegador';this.aoMudar()});
    }catch(e){console.warn('repertório local',e)}
  },
  _enviar(id){
    if(LOCAL){const dono=this.dono,l=this.linhas.get(id);return this.filas[id]=(this.filas[id]||Promise.resolve()).then(()=>{const {pend,...d}=l||{};return api('repertorio',l?{dono,linha:d}:{dono,apagar:id})}).catch(e=>{this.onde='falhou';this.aoMudar();console.warn(e)})}
    // uma gravação por vez em cada linha
    return this.filas[id]=(this.filas[id]||Promise.resolve()).then(async()=>{
      if(!this.col)return;const l=this.linhas.get(id);
      try{if(!l){await this.col.doc(id).delete();return}
        const {pend,...d}=l;await this.col.doc(id).set(d);const x=this.linhas.get(id);if(x===l){this.linhas.set(id,d);this._local()}
      }catch(e){console.warn('não sincronizou',e);this.onde='navegador';this.aoMudar()}
    });
  },
  salvar(l){this.linhas.set(l.id,{...l,pend:true});this._local();this._enviar(l.id);this.aoMudar()},
  apagar(id){this.linhas.delete(id);this._local();this._enviar(id);this.aoMudar()}
};
