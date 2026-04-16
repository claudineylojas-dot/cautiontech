/* ═══════════════════════════════════════════════════
   CelStock — js/rh.js
   Módulo de Recursos Humanos — navegação e estado
═══════════════════════════════════════════════════ */

// ── Estado RH ────────────────────────────────────
const RH = {
  lojaId:   null,
  lojaNome: null,
  funcId:   null,
  func:     null,
  mesAtual: new Date().getMonth(),    // 0-11
  anoAtual: new Date().getFullYear(),
};

// Nomes dos meses em pt-BR
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

// ── Navegação para o módulo RH ───────────────────
async function abrirRH(lojaId, lojaNome, funcId) {
  RH.lojaId   = lojaId;
  RH.lojaNome = lojaNome;
  RH.funcId   = funcId;
  RH.mesAtual = new Date().getMonth();
  RH.anoAtual = new Date().getFullYear();

  // Carrega dados do funcionário
  const doc = await db.collection('lojas').doc(lojaId)
    .collection('funcionarios').doc(funcId).get();
  RH.func = { id: doc.id, ...doc.data() };

  goTo('rh', document.querySelectorAll('.ni')[6]);
  renderRH();
}

// ── Renderiza página RH ──────────────────────────
async function renderRH() {
  // Se não tem funcionário selecionado, mostra seletor
  if (!RH.func) {
    await renderRHSeletor();
    return;
  }

  const f = RH.func;
  document.getElementById('rh-titulo').textContent = 'RH — ' + f.nome;

  document.getElementById('rh-func-info').innerHTML = `
    <div class="rh-func-card">
      <div class="rh-func-av">${iniciais(f.nome)}</div>
      <div>
        <div class="rh-func-nome">${e(f.nome)}</div>
        <div class="rh-func-sub">${e(f.cargo||'')} · ${e(RH.lojaNome||'')} · Admissão: ${fmtDate(f.admissao||'')}</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <div class="mes-nav">
        <button onclick="rhMesAnterior()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width:14px;height:14px"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <span id="rh-mes-label">${MESES[RH.mesAtual]} ${RH.anoAtual}</span>
        <button onclick="rhMesProximo()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width:14px;height:14px"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
      <button class="btn btn-s bsm" onclick="renderRHSeletor()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
        Trocar funcionário
      </button>
    </div>`;

  // Mostra tabs e panes
  document.querySelector('.rh-tabs').style.display = 'flex';
  document.querySelectorAll('.rh-pane').forEach(p => p.style.display = 'none');
  document.getElementById('rh-ponto').style.display = 'block';

  rhTab('ponto');
}

// ── Seletor de funcionário ───────────────────────
async function renderRHSeletor() {
  RH.func   = null;
  RH.funcId = null;

  document.getElementById('rh-titulo').textContent = 'Recursos Humanos';
  document.querySelector('.rh-tabs').style.display = 'none';
  document.querySelectorAll('.rh-pane').forEach(p => p.style.display = 'none');
  document.getElementById('rh-func-info').innerHTML = '';

  const con = document.getElementById('rh-ponto');
  con.style.display = 'block';
  con.innerHTML = '<div style="padding:20px;color:var(--tt)">Carregando lojas...</div>';

  try {
    const lojasSnap = await db.collection('lojas').orderBy('criadoEm','asc').get();
    if (lojasSnap.empty) {
      con.innerHTML = `<div class="alert ai"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg><span>Nenhuma loja cadastrada.</span></div>`;
      return;
    }

    let html = `
      <div class="alert ai" style="margin-bottom:20px">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
        <span>Selecione um funcionário para ver o módulo de RH.</span>
      </div>`;

    for (const lojaDoc of lojasSnap.docs) {
      const lj = lojaDoc.data();
      const fSnap = await db.collection('lojas').doc(lojaDoc.id)
        .collection('funcionarios').get();

      // Filtra e ordena no JavaScript — sem índice composto
      const funcs = fSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(f => f.status !== 'Inativo')
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

      if (!funcs.length) continue;

      html += `
        <div class="card" style="margin-bottom:16px">
          <div class="chdr"><span class="ctit">🏪 ${e(lj.nome||'Loja')}</span></div>
          <div class="cbody" style="padding:0 24px">
            ${funcs.map(f => {
              return `
                <div class="folga-item" style="cursor:pointer" onclick="selecionarFuncRH('${lojaDoc.id}','${e(lj.nome||'')}','${f.id}')">
                  <div class="rh-func-av" style="width:36px;height:36px;font-size:13px">${iniciais(f.nome)}</div>
                  <div style="flex:1">
                    <div style="font-size:13px;font-weight:500;color:var(--tp)">${e(f.nome)}</div>
                    <div style="font-size:12px;color:var(--ts)">${e(f.cargo||'')} · ${f.salario ? 'R$ '+fn(f.salario) : 'Sem salário cadastrado'}</div>
                  </div>
                  <button class="btn btn-p bsm">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width:13px;height:13px"><polyline points="9 18 15 12 9 6"/></svg>
                    Abrir RH
                  </button>
                </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    con.innerHTML = html;
  } catch (err) {
    con.innerHTML = `<div class="alert ad"><span>Erro: ${err.message}</span></div>`;
  }
}

// ── Seleciona funcionário no seletor ─────────────
async function selecionarFuncRH(lojaId, lojaNome, funcId) {
  load(true);
  try {
    const doc = await db.collection('lojas').doc(lojaId)
      .collection('funcionarios').doc(funcId).get();
    RH.lojaId   = lojaId;
    RH.lojaNome = lojaNome;
    RH.funcId   = funcId;
    RH.func     = { id: doc.id, ...doc.data() };
    RH.mesAtual = new Date().getMonth();
    RH.anoAtual = new Date().getFullYear();
    renderRH();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

// ── Navegação de mês ─────────────────────────────
function rhMesAnterior() {
  if (RH.mesAtual === 0) { RH.mesAtual = 11; RH.anoAtual--; }
  else RH.mesAtual--;
  document.getElementById('rh-mes-label').textContent = `${MESES[RH.mesAtual]} ${RH.anoAtual}`;
  const tabAtiva = document.querySelector('.rh-tab.active')?.dataset?.tab;
  if (tabAtiva) rhTab(tabAtiva);
}
function rhMesProximo() {
  if (RH.mesAtual === 11) { RH.mesAtual = 0; RH.anoAtual++; }
  else RH.mesAtual++;
  document.getElementById('rh-mes-label').textContent = `${MESES[RH.mesAtual]} ${RH.anoAtual}`;
  const tabAtiva = document.querySelector('.rh-tab.active')?.dataset?.tab;
  if (tabAtiva) rhTab(tabAtiva);
}

// ── Troca de tab ─────────────────────────────────
function rhTab(nome) {
  document.querySelectorAll('.rh-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.rh-pane').forEach(p => p.style.display = 'none');
  const btn = document.querySelector(`.rh-tab[data-tab="${nome}"]`);
  const pane = document.getElementById(`rh-${nome}`);
  if (btn)  btn.classList.add('active');
  if (pane) pane.style.display = 'block';

  if (nome === 'ponto')  renderRHPonto();
  if (nome === 'folha')  renderRHFolha();
  if (nome === 'ferias') renderRHFerias();
  if (nome === 'folgas') renderRHFolgas();
}