/* ═══════════════════════════════════════════════════
   CelStock — js/rh-ferias.js
   Controle e previsão de férias
═══════════════════════════════════════════════════ */

async function renderRHFerias() {
  const pane = document.getElementById('rh-ferias');
  const f    = RH.func;

  if (!f.admissao) {
    pane.innerHTML = `<div class="alert ai"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><span>Cadastre a data de admissão do funcionário para calcular férias.</span></div>`;
    return;
  }

  // Carrega períodos de férias salvos
  const feriasSnap = await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('ferias')
    .orderBy('periodoInicio', 'desc')
    .get().catch(() => ({ docs: [] }));
  const periodos = feriasSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  const hoje      = new Date();
  const admissao  = new Date(f.admissao + 'T12:00:00');
  const salario   = parseFloat(f.salario || 0);

  // Calcula períodos aquisitivos (cada 12 meses)
  const cards = _calcPeriodosAquisitivos(admissao, hoje, periodos, salario);

  pane.innerHTML = `
    <div class="rh-mgrid" style="margin-bottom:20px">
      ${_resumoFeriasMetricas(cards, admissao, hoje)}
    </div>

    ${cards.map(c => _renderFeriasCard(c)).join('')}

    <!-- Nova programação -->
    <div class="card">
      <div class="chdr"><span class="ctit">Programar férias</span></div>
      <div class="cbody">
        <div class="fgrid">
          <div class="fg">
            <label>Período aquisitivo</label>
            <select id="fer-periodo">
              ${cards.filter(c=>c.status!=='gozadas').map(c=>`<option value="${c.inicio}">${c.label}</option>`).join('')}
            </select>
          </div>
          <div class="fg"><label>Início das férias</label><input type="date" id="fer-inicio"/></div>
          <div class="fg"><label>Fim das férias</label><input type="date" id="fer-fim"/></div>
          <div class="fg"><label>Dias de férias</label><input type="number" id="fer-dias" value="30" min="5" max="30"/></div>
        </div>
        <div class="factions">
          <button class="btn btn-p" onclick="salvarFerias()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Programar férias
          </button>
        </div>
      </div>
    </div>

    <!-- Histórico -->
    ${periodos.length ? `
    <div class="card">
      <div class="chdr"><span class="ctit">Histórico de férias</span></div>
      <div class="cbody" style="padding:0 24px">
        ${periodos.map(p => `
          <div class="folga-item">
            <div style="flex:1">
              <div style="font-size:13px;font-weight:500;color:var(--tp)">${fmtDate(p.inicio)} → ${fmtDate(p.fim)}</div>
              <div style="font-size:12px;color:var(--ts)">${p.dias} dias · Período: ${p.periodoLabel||''}</div>
            </div>
            <span class="ferias-status fs-fer">Programado</span>
            <button class="btn btn-d bsm" onclick="excluirFerias('${p.id}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/></svg>
            </button>
          </div>`).join('')}
      </div>
    </div>` : ''}`;
}

// ── Calcula períodos aquisitivos ─────────────────
function _calcPeriodosAquisitivos(admissao, hoje, periodos, salario) {
  const cards = [];
  let periodoInicio = new Date(admissao);

  for (let i = 0; i < 10; i++) {
    const periodoFim = new Date(periodoInicio);
    periodoFim.setFullYear(periodoFim.getFullYear() + 1);
    periodoFim.setDate(periodoFim.getDate() - 1);

    if (periodoInicio > hoje) break;

    const diasDecorridos = Math.min(
      Math.floor((hoje - periodoInicio) / (1000 * 60 * 60 * 24)),
      365
    );
    const pct = Math.min(100, Math.round((diasDecorridos / 365) * 100));

    // Verifica se tem férias programadas neste período
    const ferPeriodo = periodos.find(p => p.periodoInicio === periodoInicio.toISOString().split('T')[0]);

    // Status
    let status = 'em_curso';
    let statusTxt = 'Em andamento';
    let statusClass = 'fs-ok';
    const diasRestantes = Math.ceil((periodoFim - hoje) / (1000 * 60 * 60 * 24));

    if (ferPeriodo) {
      status = 'gozadas'; statusTxt = 'Programadas'; statusClass = 'fs-fer';
    } else if (hoje > periodoFim) {
      status = 'vencidas'; statusTxt = '⚠ Vencidas'; statusClass = 'fs-er';
    } else if (pct >= 100) {
      if (diasRestantes <= 30)       { status = 'critico';  statusTxt = `🔴 Vence em ${diasRestantes}d`; statusClass = 'fs-er'; }
      else if (diasRestantes <= 60)  { status = 'alerta';   statusTxt = `🟡 Vence em ${diasRestantes}d`; statusClass = 'fs-wa'; }
      else                           { status = 'vencido_pa'; statusTxt = 'Período cumprido'; statusClass = 'fs-ok'; }
    }

    // Valor das férias = salário + 1/3
    const valorFerias = salario + (salario / 3);

    cards.push({
      inicio:    periodoInicio.toISOString().split('T')[0],
      fim:       periodoFim.toISOString().split('T')[0],
      label:     `${periodoInicio.toLocaleDateString('pt-BR')} → ${periodoFim.toLocaleDateString('pt-BR')}`,
      pct, status, statusTxt, statusClass,
      diasRestantes: Math.max(0, diasRestantes),
      valorFerias,
      ferPeriodo
    });

    periodoInicio = new Date(periodoFim);
    periodoInicio.setDate(periodoInicio.getDate() + 1);
  }

  return cards;
}

function _resumoFeriasMetricas(cards, admissao, hoje) {
  const tempoEmpresa = Math.floor((hoje - admissao) / (1000 * 60 * 60 * 24 * 30));
  const vencidas     = cards.filter(c => c.status === 'vencidas').length;
  const proximas     = cards.find(c => c.status === 'alerta' || c.status === 'critico');
  return `
    <div class="rh-mc"><div class="rh-ml">Tempo de empresa</div><div class="rh-mv" style="font-size:18px">${tempoEmpresa} meses</div></div>
    <div class="rh-mc"><div class="rh-ml">Períodos vencidos</div><div class="rh-mv ${vencidas>0?'er':''}">${vencidas}</div></div>
    <div class="rh-mc"><div class="rh-ml">Próximo vencimento</div><div class="rh-mv ${proximas?'wa':'ok'}" style="font-size:16px">${proximas ? proximas.diasRestantes+'d' : 'OK'}</div></div>`;
}

function _renderFeriasCard(c) {
  const barClass = c.pct < 80 ? '' : c.status === 'vencidas' || c.status === 'critico' ? 'er' : c.status === 'alerta' ? 'wa' : '';
  return `
    <div class="ferias-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-size:13px;font-weight:500;color:var(--tp)">${c.label}</div>
        <span class="ferias-status ${c.statusClass}">${c.statusTxt}</span>
      </div>
      <div class="ferias-progress">
        <div class="ferias-bar ${barClass}" style="width:${c.pct}%"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ts)">
        <span>${c.pct}% do período aquisitivo</span>
        <span>Valor estimado: R$ ${fn(c.valorFerias)} (salário + 1/3)</span>
      </div>
      ${c.ferPeriodo ? `<div style="font-size:12px;color:var(--sti);margin-top:6px">📅 Férias: ${fmtDate(c.ferPeriodo.inicio)} → ${fmtDate(c.ferPeriodo.fim)} (${c.ferPeriodo.dias} dias)</div>` : ''}
    </div>`;
}

// ── Salva programação de férias ──────────────────
async function salvarFerias() {
  const periodo = document.getElementById('fer-periodo').value;
  const inicio  = document.getElementById('fer-inicio').value;
  const fim     = document.getElementById('fer-fim').value;
  const dias    = parseInt(document.getElementById('fer-dias').value) || 30;

  if (!inicio || !fim) { toast('Informe início e fim das férias.', 'danger'); return; }
  if (inicio >= fim)   { toast('A data de fim deve ser após o início.', 'danger'); return; }

  const periodoCard = document.querySelector('#fer-periodo option:checked')?.textContent || '';
  load(true);
  try {
    await db.collection('lojas').doc(RH.lojaId)
      .collection('funcionarios').doc(RH.funcId)
      .collection('ferias').add({
        periodoInicio: periodo,
        periodoLabel:  periodoCard,
        inicio, fim, dias,
        criadoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
    toast('Férias programadas!', 'success');
    renderRHFerias();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

async function excluirFerias(id) {
  if (!confirm('Remover esta programação de férias?')) return;
  load(true);
  try {
    await db.collection('lojas').doc(RH.lojaId)
      .collection('funcionarios').doc(RH.funcId)
      .collection('ferias').doc(id).delete();
    toast('Removido.', 'success');
    renderRHFerias();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}
