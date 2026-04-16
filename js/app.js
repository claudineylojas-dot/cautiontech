/* ═══════════════════════════════════════════════════
   CelStock — js/app.js
   Estado global, navegação e listeners em tempo real
═══════════════════════════════════════════════════ */

// ── Estado global ────────────────────────────────
const S = {
  produtos:     [],  // mantido para compatibilidade
  vendas:       [],  // mantido para compatibilidade
  produtosLoja: [],  // estoque da loja selecionada
  vendasLoja:   [],  // vendas da loja selecionada
  catalogo:     [],  // catálogo master (só dono)
  lojaAtual:    null
};

let unsubs = [];

// ── Navegação ────────────────────────────────────
function goTo(name, btn, bnId) {
  document.querySelectorAll('.pg').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.ni').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.bn-item').forEach(b => b.classList.remove('active'));

  const pg = document.getElementById('pg-' + name);
  if (pg) pg.classList.add('active');
  if (btn) btn.classList.add('active');

  const map = { dashboard:'bn-dashboard', catalogo:null, estoque:'bn-estoque', vendas:'bn-vendas', lojas:'bn-lojas', ponto:'bn-ponto', rh:'bn-rh' };
  const bnTarget = bnId || map[name];
  if (bnTarget) document.getElementById(bnTarget)?.classList.add('active');

  if (name === 'dashboard') renderDash();
  if (name === 'catalogo')  renderCatalogo();
  if (name === 'estoque')   initEstoquePage();
  if (name === 'vendas')    initVendasPage();
  if (name === 'lojas')     renderLojas();
  if (name === 'ponto')     initPontoPage();
  if (name === 'rh')        renderRH();
}

// ── Listeners em tempo real ──────────────────────
function startListeners() {
  // Catálogo (só dono vê custo/margem)
  const u1 = db.collection('catalogo').orderBy('criadoEm','desc')
    .onSnapshot(snap => {
      S.catalogo = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const ap = document.querySelector('.pg.active')?.id?.replace('pg-','');
      if (ap === 'catalogo') renderCatalogo();
      if (ap === 'dashboard') renderDash();
    }, err => console.error('Erro catálogo:', err));

  unsubs.push(u1);
}

// ── Badge de estoque ─────────────────────────────
function updBadge() {
  const prods = S.produtosLoja||[];
  const n = prods.filter(p => p.quantidade <= (p.minimo||5)).length;
  const b  = document.getElementById('nbadge');
  const bb = document.getElementById('bn-badge');
  if (b)  { b.style.display  = n ? 'inline' : 'none'; if(n) b.textContent  = n; }
  if (bb) { bb.style.display = n ? 'block'  : 'none'; if(n) bb.textContent = n; }
}