/* ═══════════════════════════════════════════════════
   CelStock — js/firebase-init.js
   Inicialização do Firebase + helpers compartilhados
═══════════════════════════════════════════════════ */

// ── Firebase init ────────────────────────────────
firebase.initializeApp(FIREBASE_CONFIG);
const db = firebase.firestore();

// ── Testa conexão e atualiza pill da sidebar ─────
function setFb(ok, txt) {
  const dot = document.getElementById('fb-dot');
  const txt_ = document.getElementById('fb-txt');
  if (dot) dot.className = 'fb-dot ' + (ok ? 'ok' : 'err');
  if (txt_) txt_.textContent = txt;
}

// Testa conexão com uma leitura simples (sem escrever)
db.collection('produtos').limit(1).get()
  .then(() => setFb(true, 'Firebase OK'))
  .catch(() => {
    // Tenta coleção de lojas como fallback
    db.collection('lojas').limit(1).get()
      .then(() => setFb(true, 'Firebase OK'))
      .catch(() => setFb(false, 'Erro Firebase'));
  });

// ── Helpers de UI ────────────────────────────────

/** Mostra/oculta loading overlay */
function load(show) {
  document.getElementById('loading')?.classList.toggle('show', show);
}

/** Fecha modal ao clicar no overlay */
function closeMod(id, ev) {
  if (ev.target === document.getElementById(id))
    document.getElementById(id).classList.remove('open');
}

/** Fecha modal pelo botão X */
function closeMod2(id) {
  document.getElementById(id).classList.remove('open');
}

/** Toast de notificação */
function toast(msg, type = 'success') {
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    danger:  '<svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>'
  };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = (icons[type] || '') + `<span>${msg}</span>`;
  document.getElementById('tcon').appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// ── Micro-utils ──────────────────────────────────

/** Lê value de um input pelo id */
function g(id) { return document.getElementById(id)?.value || ''; }

/** Seta value de um input pelo id */
function s(id, val) { const el = document.getElementById(id); if (el) el.value = val; }

/** Escapa HTML */
function e(x) {
  return String(x || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Formata número como moeda BR */
function fn(n) {
  return parseFloat(n || 0)
    .toFixed(2)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Formata Timestamp do Firestore */
function fmtTs(ts) {
  if (!ts?.toDate) return '—';
  const d = ts.toDate();
  return d.toLocaleDateString('pt-BR') + ' ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Formata data ISO (yyyy-mm-dd) */
function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Gera iniciais do nome */
function iniciais(n) {
  if (!n) return '?';
  const p = n.trim().split(' ');
  return p.length >= 2
    ? (p[0][0] + p[p.length - 1][0]).toUpperCase()
    : n.substring(0, 2).toUpperCase();
}

/** Máscara de CPF para inputs do sistema principal */
function maskCPFInput(el) {
  let v = el.value.replace(/\D/g, '');
  if (v.length > 3) v = v.slice(0,3) + '.' + v.slice(3);
  if (v.length > 7) v = v.slice(0,7) + '.' + v.slice(7);
  if (v.length > 11) v = v.slice(0,11) + '-' + v.slice(11);
  el.value = v.slice(0,14);
}