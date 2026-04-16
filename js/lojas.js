/* ═══════════════════════════════════════════════════
   CelStock — js/lojas.js
   Gestão de lojas e funcionários
═══════════════════════════════════════════════════ */

// ════════════════════════════════════════
//  LOJAS
// ════════════════════════════════════════

async function renderLojas() {
  document.getElementById('lojas-titulo').textContent = 'Lojas';
  document.getElementById('lojas-phr').innerHTML = `
    <button class="btn btn-p bsm" onclick="abrirModalNovaLoja()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
      Nova loja
    </button>`;
  S.lojaAtual = null;
  load(true);
  try {
    const snap = await db.collection('lojas').orderBy('criadoEm', 'asc').get();

    if (snap.empty) {
      document.getElementById('lojas-con').innerHTML = `
        <div class="empty" style="padding:80px 20px">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
            <polyline points="9 22 9 12 15 12 15 22"/>
          </svg>
          <p>Nenhuma loja cadastrada.<br>Clique em <strong>"Nova loja"</strong> para começar.</p>
        </div>`;
      return;
    }

    // Busca funcionários de todas as lojas
    const lojas = [];
    let totalFunc = 0;
    for (const doc of snap.docs) {
      const lj    = { id: doc.id, ...doc.data() };
      const fSnap = await db.collection('lojas').doc(doc.id).collection('funcionarios').get();
      lj._nf     = fSnap.size;
      lj._ativos = fSnap.docs.filter(d => d.data().status !== 'Inativo').length;
      totalFunc += lj._nf;
      lojas.push(lj);
    }

    let html = `
      <div class="mgrid" style="margin-bottom:20px">
        <div class="mc"><div class="mlbl">Total de lojas</div><div class="mval">${lojas.length}</div></div>
        <div class="mc"><div class="mlbl">Funcionários</div><div class="mval">${totalFunc}</div><div class="msub">em todas as lojas</div></div>
      </div>
      <div class="lojas-grid">`;

    lojas.forEach(lj => {
      const nome = lj.nome || 'Sem nome';
      html += `
        <div class="loja-card" onclick="abrirLoja('${lj.id}','${e(nome)}')">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <div class="loja-num">${e(nome.substring(0, 2).toUpperCase())}</div>
            <button
              onclick="event.stopPropagation();confirmarExcluirLoja('${lj.id}','${e(nome)}')"
              style="background:none;border:none;cursor:pointer;color:var(--tt);padding:4px;border-radius:6px"
              title="Excluir loja">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:15px;height:15px">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
              </svg>
            </button>
          </div>
          <div class="loja-nome">${e(nome)}</div>
          <div class="loja-info">${lj._nf} funcionário(s) · ${lj._ativos} ativo(s)</div>
          ${lj.endereco ? `<div class="loja-info" style="font-size:11px">${e(lj.endereco)}</div>` : ''}
          ${lj.lat
            ? `<div class="loja-info" style="font-size:10px;color:#10B981">📍 Geo: ${lj.raio || 200}m</div>`
            : `<div class="loja-info" style="font-size:10px;color:var(--tt)">📍 Sem geo</div>`}
          ${lj.gerenteEmail ? `
          <div style="margin-top:6px;padding:8px 10px;background:var(--cbg);border-radius:var(--rsm);border:1px solid var(--br)">
            <div style="font-size:10px;font-weight:600;color:var(--tt);text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px">Acesso gerente</div>
            <div style="font-size:12px;color:var(--ac);font-family:'DM Mono',monospace;word-break:break-all">${e(lj.gerenteEmail)}</div>
            <div style="font-size:11px;color:var(--ts);margin-top:2px">Senha: <strong>1234</strong></div>
          </div>` : ''}
        </div>`;
    });

    html += '</div>';
    document.getElementById('lojas-con').innerHTML = html;
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Abre painel de uma loja ──────────────────────
async function abrirLoja(lid, nome) {
  S.lojaAtual = lid;
  document.getElementById('lojas-titulo').textContent = nome;
  document.getElementById('lojas-phr').innerHTML = `
    <button class="btn btn-s bsm" onclick="verPontoLoja('${lid}')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      Ver Ponto
    </button>
    <button class="btn btn-s bsm" onclick="abrirModalLoja('${lid}')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      Editar loja
    </button>
    <button class="btn btn-d bsm" onclick="confirmarExcluirLoja('${lid}','${nome.replace(/'/g, "\\'")}')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
      Excluir loja
    </button>
    <button class="btn btn-p bsm" onclick="novoFunc('${lid}')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      Novo funcionário
    </button>`;
  load(true);
  try {
    const [fSnap, ljDoc] = await Promise.all([
      db.collection('lojas').doc(lid).collection('funcionarios').orderBy('criadoEm', 'desc').get(),
      db.collection('lojas').doc(lid).get()
    ]);
    const funcs = fSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const lj    = ljDoc.data() || {};
    renderDetalLoja(lid, nome, lj, funcs);
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

function renderDetalLoja(lid, nome, lj, funcs) {
  const busca = (g('fbusca-' + lid) || '').toLowerCase();
  const fil   = busca
    ? funcs.filter(f =>
        f.nome?.toLowerCase().includes(busca) ||
        f.cargo?.toLowerCase().includes(busca) ||
        f.cpf?.includes(busca))
    : funcs;

  let html = `
    <button class="loja-back" onclick="renderLojas()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
      Voltar para todas as lojas
    </button>
    <div class="loja-hbar">
      <div>
        <div class="ln">${e(nome)}</div>
        ${lj.endereco ? `<div class="ls">${e(lj.endereco)}</div>` : ''}
        ${lj.telefone ? `<div class="ls">${e(lj.telefone)}</div>` : ''}
      </div>
      <div style="text-align:right">
        <div style="font-size:24px;font-weight:600;color:var(--ac);font-family:'DM Mono',monospace">${funcs.length}</div>
        <div style="font-size:12px;color:var(--st)">${funcs.filter(f => f.status !== 'Inativo').length} ativo(s)</div>
      </div>
    </div>
    <div class="card">
      <div class="tsearch">
        <div class="swrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="fbusca-${lid}" placeholder="Buscar funcionário..."
            oninput="abrirLoja('${lid}','${e(nome)}')"/>
        </div>
      </div>`;

  if (!fil.length) {
    html += `
      <div class="empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
        </svg>
        <p>Nenhum funcionário. Clique em "Novo funcionário".</p>
      </div>`;
  } else {
    const rows = fil.map(f => `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            <div class="av">${iniciais(f.nome)}</div>
            <div>
              <div style="font-size:13px;font-weight:500;color:var(--tp)">${e(f.nome)}</div>
              <div style="font-size:12px;color:var(--tt)">${e(f.cpf || '')}</div>
            </div>
          </div>
        </td>
        <td>${e(f.cargo || '—')}</td>
        <td>${e(f.telefone || '—')}</td>
        <td>${e(f.email || '—')}</td>
        <td>${f.admissao ? fmtDate(f.admissao) : '—'}</td>
        <td class="tmono">${f.salario ? 'R$ ' + fn(f.salario) : '—'}</td>
        <td><span class="${f.status === 'Ativo' || !f.status ? 's-ativo' : 's-inativo'}">${e(f.status || 'Ativo')}</span></td>
        <td>
          <div class="tact">
            <button class="bico" onclick="editarFunc('${lid}','${f.id}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn btn-s bsm" onclick="abrirRH('${lid}','${e(nome)}','${f.id}')" title="RH">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
              RH
            </button>
            <button class="btn btn-d bsm" onclick="excluirFunc('${lid}','${f.id}','${e(f.nome)}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
            </button>
          </div>
        </td>
      </tr>`).join('');

    html += `
      <div class="twrap">
        <table>
          <thead><tr>
            <th>Funcionário</th><th>Cargo</th><th>Telefone</th>
            <th>E-mail</th><th>Admissão</th><th>Salário</th><th>Status</th><th>Ações</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  html += `<div class="tfooter">${fil.length} funcionário(s)</div></div>`;
  document.getElementById('lojas-con').innerHTML = html;
}

// ── Modal: nova loja ─────────────────────────────
function abrirModalNovaLoja() {
  s('ml-id', ''); s('ml-nome', ''); s('ml-end', '');
  s('ml-tel', ''); s('ml-lat', ''); s('ml-lng', ''); s('ml-raio', '200');
  document.getElementById('ml-titulo').textContent = 'Nova loja';
  document.getElementById('m-loja').classList.add('open');
}

// ── Modal: editar loja ───────────────────────────
async function abrirModalLoja(lid) {
  const doc = await db.collection('lojas').doc(lid).get();
  const lj  = doc.data() || {};
  s('ml-id', lid); s('ml-nome', lj.nome || ''); s('ml-end', lj.endereco || '');
  s('ml-tel', lj.telefone || ''); s('ml-lat', lj.lat || '');
  s('ml-lng', lj.lng || ''); s('ml-raio', lj.raio || '200');
  document.getElementById('ml-titulo').textContent = `Editar: ${lj.nome || 'Loja'}`;
  document.getElementById('m-loja').classList.add('open');
}

// ── Salvar / criar loja ──────────────────────────
async function salvarLoja() {
  const lid  = g('ml-id');
  const nome = g('ml-nome').trim();
  if (!nome) { toast('Informe o nome da loja.', 'danger'); return; }

  const data = {
    nome,
    endereco: g('ml-end').trim(),
    telefone: g('ml-tel').trim(),
    lat:      g('ml-lat').trim() || null,
    lng:      g('ml-lng').trim() || null,
    raio:     parseInt(g('ml-raio')) || 200,
    criadoEm: firebase.firestore.FieldValue.serverTimestamp()
  };

  load(true);
  try {
    if (lid) {
      await db.collection('lojas').doc(lid).set(data, { merge: true });
      closeMod2('m-loja');
      toast('Loja atualizada!', 'success');
      abrirLoja(lid, nome);
    } else {
      const ref   = await db.collection('lojas').add(data);
      const creds = await criarContaGerente(ref.id, nome);
      closeMod2('m-loja');
      toast(`Loja "${nome}" criada!`, 'success');
      setTimeout(() => {
        alert(
          `✅ Loja "${nome}" criada!\n\n` +
          `─────────────────────────\n` +
          `📧 ACESSO DO GERENTE\n` +
          `─────────────────────────\n` +
          `E-mail: ${creds.email}\n` +
          `Senha:  ${creds.senha}\n` +
          `─────────────────────────\n` +
          `Anote e repasse ao gerente.\n` +
          `As credenciais também aparecem no card da loja.`
        );
      }, 400);
      abrirLoja(ref.id, nome);
    }
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Captura localização atual para a loja ────────
function usarMinhaLoc() {
  if (!navigator.geolocation) { toast('Geo não disponível', 'danger'); return; }
  navigator.geolocation.getCurrentPosition(
    pos => {
      s('ml-lat', pos.coords.latitude.toFixed(7));
      s('ml-lng', pos.coords.longitude.toFixed(7));
      toast('Localização capturada!', 'success');
    },
    () => toast('Não foi possível obter localização', 'danger'),
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

// ── Confirmar exclusão de loja ───────────────────
async function confirmarExcluirLoja(lid, nome) {
  const fSnap = await db.collection('lojas').doc(lid).collection('funcionarios').get();
  const nf    = fSnap.size;
  let ok      = false;

  if (nf > 0) {
    const resp = prompt(
      `Excluir a loja "${nome}"?\n\n` +
      `⚠️ Esta loja tem ${nf} funcionário(s). Todos serão removidos.\n\n` +
      `Digite CONFIRMAR para prosseguir.`
    );
    ok = resp === 'CONFIRMAR';
  } else {
    ok = confirm(`Excluir a loja "${nome}"? Esta ação não pode ser desfeita.`);
  }

  if (!ok) return;
  await _excluirLoja(lid, nome, fSnap);
}

async function _excluirLoja(lid, nome, fSnap) {
  load(true);
  try {
    const batch = db.batch();
    if (fSnap) fSnap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(db.collection('lojas').doc(lid));
    await batch.commit();
    toast(`Loja "${nome}" excluída.`, 'success');
    renderLojas();
  } catch (err) {
    toast('Erro ao excluir: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ════════════════════════════════════════
//  FUNCIONÁRIOS
// ════════════════════════════════════════

function novoFunc(lid) {
  s('f-id', ''); s('f-loja', lid); s('f-nome', ''); s('f-cpf', '');
  s('f-tel', ''); s('f-email', ''); s('f-admissao', '');
  s('f-salario', ''); s('f-obs', '');
  document.getElementById('f-cargo').value  = '';
  document.getElementById('f-status').value = 'Ativo';
  document.getElementById('mf-titulo').textContent = 'Novo funcionário';
  document.getElementById('m-func').classList.add('open');
}

async function editarFunc(lid, fid) {
  load(true);
  try {
    const doc = await db.collection('lojas').doc(lid).collection('funcionarios').doc(fid).get();
    const f   = doc.data();
    s('f-id', fid); s('f-loja', lid); s('f-nome', f.nome || '');
    s('f-cpf', f.cpf || ''); s('f-tel', f.telefone || '');
    s('f-email', f.email || ''); s('f-admissao', f.admissao || '');
    s('f-salario', f.salario || ''); s('f-obs', f.observacoes || '');
    document.getElementById('f-cargo').value  = f.cargo || '';
    document.getElementById('f-status').value = f.status || 'Ativo';
    document.getElementById('mf-titulo').textContent = 'Editar: ' + f.nome;
    document.getElementById('m-func').classList.add('open');
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

async function salvarFunc() {
  const nome  = g('f-nome').trim();
  const cargo = g('f-cargo');
  const lid   = g('f-loja');
  const fid   = g('f-id');

  if (!nome || !cargo) { toast('Nome e Cargo obrigatórios.', 'danger'); return; }

  const data = {
    nome, cpf: g('f-cpf').trim(), cargo,
    telefone: g('f-tel').trim(), email: g('f-email').trim(),
    admissao: g('f-admissao'),
    salario:  parseFloat(g('f-salario')) || 0,
    status:   document.getElementById('f-status').value,
    observacoes: g('f-obs').trim(),
    criadoEm: firebase.firestore.FieldValue.serverTimestamp()
  };

  load(true);
  try {
    const ref = db.collection('lojas').doc(lid).collection('funcionarios');
    if (fid) await ref.doc(fid).update({ ...data, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
    else     await ref.add(data);

    closeMod2('m-func');
    toast(fid ? 'Funcionário atualizado!' : 'Funcionário cadastrado!', 'success');

    // Recarrega o painel da loja
    const [ljDoc, fSnap] = await Promise.all([
      db.collection('lojas').doc(lid).get(),
      db.collection('lojas').doc(lid).collection('funcionarios').orderBy('criadoEm', 'desc').get()
    ]);
    renderDetalLoja(
      lid,
      document.getElementById('lojas-titulo').textContent,
      ljDoc.data() || {},
      fSnap.docs.map(d => ({ id: d.id, ...d.data() }))
    );
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

async function excluirFunc(lid, fid, nome) {
  if (!confirm(`Excluir "${nome}"?`)) return;
  load(true);
  try {
    await db.collection('lojas').doc(lid).collection('funcionarios').doc(fid).delete();
    toast(`"${nome}" excluído.`, 'success');
    abrirLoja(lid, document.getElementById('lojas-titulo').textContent);
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}