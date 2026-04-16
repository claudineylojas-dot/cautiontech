/* ═══════════════════════════════════════════════════
   CelStock — js/auth.js
   Autenticação, sessão e controle de acesso
═══════════════════════════════════════════════════ */

// ── Estado do usuário logado ─────────────────────
const AUTH = {
  uid:     null,
  nome:    null,
  email:   null,
  role:    null,   // 'dono' | 'gerente'
  lojaId:  null,   // null = dono (vê tudo)
  lojaNome: null
};

// ── Inicializa Firebase Auth ─────────────────────
firebase.auth().onAuthStateChanged(async user => {
  if (user) {
    await _carregarPerfil(user);
    _mostrarApp();
  } else {
    _mostrarLogin();
  }
});

// ── Carrega perfil do Firestore ──────────────────
async function _carregarPerfil(user) {
  AUTH.uid   = user.uid;
  AUTH.email = user.email;

  const doc = await db.collection('usuarios').doc(user.uid).get();
  if (doc.exists) {
    const d = doc.data();
    AUTH.nome    = d.nome    || user.email;
    AUTH.role    = d.role    || 'gerente';
    AUTH.lojaId  = d.lojaId  || null;
    AUTH.lojaNome = d.lojaNome || null;
  } else {
    // Primeiro acesso — verifica se é o dono
    AUTH.nome = user.email;
    AUTH.role = 'gerente';
  }
}

// ── Login ────────────────────────────────────────
async function fazerLogin() {
  const email = document.getElementById('li-email').value.trim();
  const senha = document.getElementById('li-senha').value;
  const err   = document.getElementById('login-err');
  err.textContent = '';

  if (!email || !senha) { err.textContent = 'Preencha e-mail e senha.'; return; }

  document.getElementById('li-btn').textContent = 'Entrando...';
  document.getElementById('li-btn').disabled    = true;

  try {
    await firebase.auth().signInWithEmailAndPassword(email, senha);
    // onAuthStateChanged cuida do resto
  } catch (e) {
    err.textContent = _traduzirErroAuth(e.code);
    document.getElementById('li-btn').textContent = 'Entrar';
    document.getElementById('li-btn').disabled    = false;
  }
}

// ── Logout ───────────────────────────────────────
async function fazerLogout() {
  if (!confirm('Sair do sistema?')) return;
  await firebase.auth().signOut();
}

// ── Mostra tela de login ─────────────────────────
function _mostrarLogin() {
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('main').style.display         = 'none';
  document.getElementById('sb').style.display           = 'none';
  const bn = document.getElementById('bottom-nav');
  if (bn) bn.style.display = 'none';
}

// ── Mostra app após login ────────────────────────
function _mostrarApp() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('main').style.display         = '';
  document.getElementById('sb').style.display           = '';
  const bn = document.getElementById('bottom-nav');
  if (bn) bn.style.display = '';

  // Atualiza pill do usuário
  _atualizarUserPill();

  // Aplica restrições de acesso por role
  _aplicarControleAcesso();

  // Inicia listeners
  startListeners();
}

// ── Atualiza pill de usuário no header ───────────
function _atualizarUserPill() {
  const pills = document.querySelectorAll('.user-pill-nome');
  pills.forEach(el => el.textContent = AUTH.nome);

  const avs = document.querySelectorAll('.user-pill-av');
  avs.forEach(el => el.textContent = _iniciais(AUTH.nome));

  const roles = document.querySelectorAll('.user-role');
  roles.forEach(el => {
    el.textContent = AUTH.role === 'dono' ? '👑 Dono' : '🏪 Gerente';
    el.style.display = '';
  });

  // Mostra nome da loja se for gerente
  if (AUTH.role === 'gerente' && AUTH.lojaNome) {
    document.querySelectorAll('.user-loja').forEach(el => {
      el.textContent = AUTH.lojaNome;
      el.style.display = '';
    });
  }
}

// ── Controle de acesso por role ──────────────────
function _aplicarControleAcesso() {
  const isDono    = AUTH.role === 'dono';
  const isGerente = AUTH.role === 'gerente';

  // Itens só para o dono
  document.querySelectorAll('[data-role="dono"]').forEach(el => {
    el.style.display = isDono ? '' : 'none';
  });

  // Itens só para gerente
  document.querySelectorAll('[data-role="gerente"]').forEach(el => {
    el.style.display = isGerente ? '' : 'none';
  });

  // Gerente não vê RH nem catálogo
  if (isGerente) {
    const rhNav = document.getElementById('nav-rh');
    const bnRh  = document.getElementById('bn-rh');
    if (rhNav) rhNav.style.display = 'none';
    if (bnRh)  bnRh.style.display  = 'none';

    // Redireciona gerente para o dashboard da loja
    goTo('dashboard');
  }
}

// ── Cria conta do gerente com e-mail sequencial ──
async function criarContaGerente(lojaId, lojaNome) {
  // Conta quantas lojas já existem para gerar o número sequencial
  const snap = await db.collection('lojas').get();
  const num  = snap.size; // número da loja recém criada

  const emailGerente = `cautiongerencial@loja${num}.com.br`;
  const senhaGerente = 'caution123';

  try {
    const cred = await firebase.auth().createUserWithEmailAndPassword(emailGerente, senhaGerente);

    await db.collection('usuarios').doc(cred.user.uid).set({
      nome:      `Gerente — ${lojaNome}`,
      email:     emailGerente,
      role:      'gerente',
      lojaId,
      lojaNome,
      lojaNum:   num,
      criadoEm:  firebase.firestore.FieldValue.serverTimestamp()
    });

    await db.collection('lojas').doc(lojaId).update({
      gerenteEmail: emailGerente,
      gerenteUid:   cred.user.uid,
      lojaNum:      num
    });

    return { email: emailGerente, senha: senhaGerente, num };
  } catch (err) {
    if (err.code === 'auth/email-already-in-use') {
      return { email: emailGerente, senha: senhaGerente, num };
    }
    throw err;
  }
}

// ── Cria conta do dono (primeiro acesso) ─────────
async function criarContaDono(email, senha, nome) {
  const cred = await firebase.auth().createUserWithEmailAndPassword(email, senha);
  await db.collection('usuarios').doc(cred.user.uid).set({
    nome, email, role: 'dono',
    lojaId: null,
    criadoEm: firebase.firestore.FieldValue.serverTimestamp()
  });
  return cred.user;
}

// ── Helpers ──────────────────────────────────────
function isDono()    { return AUTH.role === 'dono'; }
function isGerente() { return AUTH.role === 'gerente'; }
function getLojaId() { return AUTH.lojaId; } // null = dono (sem restrição)

function _traduzirErroAuth(code) {
  const erros = {
    'auth/user-not-found':    'E-mail não cadastrado.',
    'auth/wrong-password':    'Senha incorreta.',
    'auth/invalid-email':     'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde e tente novamente.',
    'auth/invalid-credential':'E-mail ou senha incorretos.'
  };
  return erros[code] || 'Erro ao entrar. Tente novamente.';
}

function _iniciais(n) {
  if (!n) return '?';
  const p = n.trim().split(' ');
  return p.length >= 2 ? (p[0][0]+p[p.length-1][0]).toUpperCase() : n.substring(0,2).toUpperCase();
}