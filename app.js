
// Config (config.js carrega window.CONFIG)
const CONFIG = window.CONFIG || { API_BASE: '' };

// Storage helpers
const DB = {
  load() {
    const raw = localStorage.getItem('leilou_v1');
    if (!raw) return { users: [], credits: {}, auctions: null, wins: {} };
    try { return JSON.parse(raw); } catch { return { users: [], credits: {}, auctions: null, wins: {} }; }
  },
  save(data) { localStorage.setItem('leilou_v1', JSON.stringify(data)); },
};

// Seed auctions once
(function seed(){
  const db = DB.load();
  if (!db.auctions) {
    const now = Date.now();
    db.auctions = [
      { id:'a1', title:'iPhone 14 128GB', price: 19900, endsAt: now + 1000*60*5, highest: null, weight:0.4, dims:[18,9,6] },
      { id:'a2', title:'PlayStation 5', price: 29900, endsAt: now + 1000*60*7, highest: null, weight:3.9, dims:[45,35,20] },
      { id:'a3', title:'Cafeteira Espresso', price: 9900, endsAt: now + 1000*60*3, highest: null, weight:2.5, dims:[30,25,25] },
    ];
    DB.save(db);
  }
})();

// Auth + Credits
const LEILOU = {
  user() { const u = sessionStorage.getItem('leilou_user'); return u? JSON.parse(u) : null; },
  login(email, pass) {
    const db = DB.load();
    let user = db.users.find(u=>u.email===email);
    if (!user) { user = { id: 'u'+(db.users.length+1), email, pass }; db.users.push(user); }
    DB.save(db); sessionStorage.setItem('leilou_user', JSON.stringify(user));
    toast('Bem-vindo, '+email); return user;
  },
  logout(){ sessionStorage.removeItem('leilou_user'); toast('Até logo!'); },
  credits(){ const db = DB.load(); const u=LEILOU.user(); return (u && db.credits[u.id])||0; },
  setCredits(v){ const db = DB.load(); const u=LEILOU.user(); if(!u) return; db.credits[u.id]=v; DB.save(db); },
  addCredits(v){ const cur = LEILOU.credits(); LEILOU.setCredits(cur+v); const c=document.getElementById('credits'); if(c) c.innerText=LEILOU.credits(); toast('Créditos adicionados: '+v); },
  buy(v){ if(!LEILOU.user()) return modalLogin(); LEILOU.addCredits(v); },
  formatBRL(cents){ return (cents/100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'}); },
};

// Toast
let toastT=null;
function toast(msg){
  clearTimeout(toastT);
  let t=document.querySelector('.toast');
  if(!t){ t=document.createElement('div'); t.className='toast'; document.body.appendChild(t); }
  t.textContent=msg; t.style.display='block'; toastT=setTimeout(()=>t.style.display='none',3000);
}

// Cards
function cardAuction(a){
  return [
  '<div class="card">',
  '<div class="badge">Termina em <span class="timer" data-ends="'+a.endsAt+'"></span></div>',
  '<h3>'+a.title+'</h3>',
  '<p class="muted">Lance atual: <span class="price">'+LEILOU.formatBRL(a.price)+'</span></p>',
  (LEILOU.user()? '<button class="btn" onclick="bid(\''+a.id+'\')">Dar lance (−1 crédito)</button>' : '<button class="btn" onclick="modalLogin()">Entrar para dar lance</button>'),
  '</div>'
  ].join('');
}

// Timers
function enableTimers(){
  const update=()=>{
    document.querySelectorAll('.timer').forEach(s=>{
      const t=parseInt(s.dataset.ends); const d=t-Date.now();
      s.textContent = d<=0? 'encerrado' : fmtDur(d);
    });
  };
  update(); setInterval(update,1000);
}
function fmtDur(ms){ const s=Math.max(0,Math.floor(ms/1000)); const m=Math.floor(s/60); const r=s%60; return String(m).padStart(2,'0')+':'+String(r).padStart(2,'0'); }

// Pages
function renderFeatured(){
  const db=DB.load(); const el=document.getElementById('featured'); if(!el) return;
  el.innerHTML=db.auctions.slice(0,3).map(cardAuction).join(''); enableTimers();
}
function renderAuctions(){
  const db=DB.load(); const el=document.getElementById('list'); if(!el) return;
  el.innerHTML=db.auctions.map(cardAuction).join(''); enableTimers();
}

// Bid logic
function bid(id){
  const u=LEILOU.user(); if(!u) return modalLogin();
  const credits=LEILOU.credits(); if(credits<=0){ toast('Sem créditos. Compre lances.'); location.href='buy-credits.html'; return; }
  const db=DB.load(); const a=db.auctions.find(x=>x.id===id); if(!a) return;
  if(Date.now()>a.endsAt) return toast('Leilão encerrado.');
  LEILOU.setCredits(credits-1); a.price += 1; a.highest=u.id; DB.save(db);
  renderAuctions(); renderFeatured();
}

// Account
function renderAccount(){
  const el=document.getElementById('auth'); if(!el) return;
  const u=LEILOU.user();
  if(!u){
    el.innerHTML=[
      '<div class="grid cols-3">',
      '<div class="card"><h3>Entrar / Cadastrar</h3>',
      '<label class="label">Email</label><input id="em" class="input"/>',
      '<label class="label">Senha</label><input id="pw" type="password" class="input"/>',
      '<button class="btn" onclick="LEILOU.login(document.getElementById(\'em\').value, document.getElementById(\'pw\').value); location.reload();">Entrar</button>',
      '</div>',
      '<div class="card"><h3>Créditos</h3><p class="muted">Faça login para ver.</p></div>',
      '<div class="card"><h3>Ações</h3><p class="muted">Após login você verá seus itens.</p></div>',
      '</div>'
    ].join('');
  } else {
    el.innerHTML = '<p><strong>Logado como:</strong> '+u.email+' — <a href="#" onclick="LEILOU.logout(); location.reload();">sair</a></p>' +
                   '<p>Créditos: <strong>'+LEILOU.credits()+'</strong> — <a href="buy-credits.html">comprar</a></p>';
  }
  renderWon();
}

async function renderWon(){
  const body=document.getElementById('won'); if(!body) return;
  const db=DB.load(); const u=LEILOU.user(); body.innerHTML='';
  const cepOrigem='01001-000'; const cepDestino='89000-000';
  for(const a of db.auctions){
    if(Date.now()>a.endsAt && a.highest && u && a.highest===u.id){
      let pac='—', sedex='—', total='—';
      try{
        const res=await fetch(CONFIG.API_BASE + '/api/shipping/correios/quote', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({
            cepOrigem, cepDestino, pesoKg:a.weight,
            comprimentoCm:a.dims[0], larguraCm:a.dims[1], alturaCm:a.dims[2]
          })
        });
        const data=await res.json();
        if(data.PAC) pac = (data.PAC.preco).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
        if(data.SEDEX) sedex = (data.SEDEX.preco).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
        const menor = Math.min(data.PAC?.preco??Infinity, data.SEDEX?.preco??Infinity);
        total = (a.price/100 + (isFinite(menor)?menor:0)).toLocaleString('pt-BR',{style:'currency', currency:'BRL'});
      }catch(e){ pac='erro'; sedex='erro'; total='erro'; }
      body.innerHTML += '<tr><td>'+a.title+'</td><td>'+LEILOU.formatBRL(a.price)+'</td><td>'+pac+'</td><td>'+sedex+'</td><td>'+total+'</td></tr>';
    }
  }
}

// Buy page credits
function showCredits(){ const el=document.getElementById('credits'); if(el) el.innerText = LEILOU.credits(); }

// Modal login
function modalLogin(){ alert('Faça login/cadastro na página Minha conta.'); location.href='account.html'; }

// Boot
document.addEventListener('DOMContentLoaded', ()=>{
  if(document.getElementById('featured')) renderFeatured();
  if(document.getElementById('list')) renderAuctions();
  if(document.getElementById('auth')) renderAccount();
  if(document.getElementById('credits')) showCredits();
});
