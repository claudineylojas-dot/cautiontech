/* ═══════════════════════════════════════════════════
   CelStock — js/rh-folgas.js
   Controle de folgas e ausências
═══════════════════════════════════════════════════ */

async function renderRHFolgas() {
  const pane = document.getElementById('rh-folgas');
  pane.innerHTML = '<div style="padding:20px;color:var(--tt)">Carregando...</div>';

  const inicio = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-01`;
  const fim    = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-31`;

  const snap = await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('folgas')
    .orderBy('data', 'asc')
    .get().catch(() => ({ docs: [] }));

  const todas  = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const doMes  = todas.filter(f => f.data >= inicio && f.data <= fim);

  const prog   = doMes.filter(f => f.tipo === 'Programada').length;
  const extra  = doMes.filter(f => f.tipo === 'Extra').length;
  const falta  = doMes.filter(f => f.tipo === 'Falta Justificada').length;

  pane.innerHTML = `
    <div class="rh-mgrid" style="margin-bottom:20px">
      <div class="rh-mc"><div class="rh-ml">Folgas no mês</div><div class="rh-mv">${doMes.length}</div></div>
      <div class="rh-mc"><div class="rh-ml">Programadas</div><div class="rh-mv">${prog}</div></div>
      <div class="rh-mc"><div class="rh-ml">Extras</div><div class="rh-mv ${extra>0?'wa':''}">${extra}</div></div>
      <div class="rh-mc"><div class="rh-ml">Faltas justificadas</div><div class="rh-mv ${falta>0?'er':''}">${falta}</div></div>
    </div>

    <!-- Formulário nova folga -->
    <div class="card" style="margin-bottom:16px">
      <div class="chdr"><span class="ctit">Registrar folga / ausência</span></div>
      <div class="cbody">
        <div class="fgrid">
          <div class="fg">
            <label class="req">Data</label>
            <input type="date" id="folga-data"/>
          </div>
          <div class="fg">
            <label class="req">Tipo</label>
            <select id="folga-tipo">
              <option value="Programada">Folga Programada (escala)</option>
              <option value="Extra">Folga Extra (abono)</option>
              <option value="Falta Justificada">Falta Justificada</option>
              <option value="Atestado">Atestado médico</option>
              <option value="Licença">Licença</option>
            </select>
          </div>
          <div class="fg sp">
            <label>Observação</label>
            <input type="text" id="folga-obs" placeholder="Ex: Escala semanal, consulta médica..."/>
          </div>
        </div>
        <div class="factions">
          <button class="btn btn-p" onclick="salvarFolga()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Registrar
          </button>
        </div>
      </div>
    </div>

    <!-- Lista do mês -->
    <div class="card">
      <div class="chdr"><span class="ctit">Folgas — ${MESES[RH.mesAtual]} ${RH.anoAtual}</span></div>
      <div class="cbody" style="padding:0 24px">
        ${doMes.length === 0
          ? '<div style="padding:20px 0;text-align:center;color:var(--tt);font-size:13px">Nenhuma folga registrada este mês.</div>'
          : doMes.map(f => `
            <div class="folga-item">
              <div style="flex:1">
                <div style="font-size:13px;font-weight:500;color:var(--tp)">${fmtDate(f.data)}</div>
                ${f.obs ? `<div style="font-size:12px;color:var(--ts)">${e(f.obs)}</div>` : ''}
              </div>
              <span class="folga-tipo ${_folgaClass(f.tipo)}">${e(f.tipo)}</span>
              <button class="btn btn-d bsm" onclick="excluirFolga('${f.id}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/></svg>
              </button>
            </div>`).join('')}
      </div>
    </div>`;
}

function _folgaClass(tipo) {
  if (tipo === 'Programada')       return 'ft-prog';
  if (tipo === 'Extra')            return 'ft-extra';
  return 'ft-falta';
}

async function salvarFolga() {
  const data = document.getElementById('folga-data').value;
  const tipo = document.getElementById('folga-tipo').value;
  const obs  = document.getElementById('folga-obs').value.trim();
  if (!data) { toast('Informe a data.', 'danger'); return; }
  load(true);
  try {
    await db.collection('lojas').doc(RH.lojaId)
      .collection('funcionarios').doc(RH.funcId)
      .collection('folgas').add({
        data, tipo, obs,
        criadoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
    toast('Folga registrada!', 'success');
    renderRHFolgas();
    // Atualiza espelho de ponto se estiver aberto
    if (document.getElementById('rh-ponto').style.display !== 'none') renderRHPonto();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

async function excluirFolga(id) {
  if (!confirm('Remover esta folga?')) return;
  load(true);
  try {
    await db.collection('lojas').doc(RH.lojaId)
      .collection('funcionarios').doc(RH.funcId)
      .collection('folgas').doc(id).delete();
    toast('Removido.', 'success');
    renderRHFolgas();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

// ── Modal de folga rápida (chamado do espelho) ───
function abrirModalFolga(data) {
  document.getElementById('folga-data').value = data;
  rhTab('folgas');
}
