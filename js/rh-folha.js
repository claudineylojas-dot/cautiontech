/* ═══════════════════════════════════════════════════
   CelStock — js/rh-folha.js
   Folha de pagamento e descontos
═══════════════════════════════════════════════════ */

async function renderRHFolha() {
  const pane = document.getElementById('rh-folha');
  const f    = RH.func;

  // Carrega descontos salvos do mês
  const mesKey  = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}`;
  const docRef  = db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('folha').doc(mesKey);
  const docSnap = await docRef.get().catch(() => null);
  const folha   = docSnap?.data() || {};

  const salarioBruto = parseFloat(f.salario || 0);
  const vt           = parseFloat(folha.vt      || 0);
  const vr           = parseFloat(folha.vr      || 0);
  const adiantamento = parseFloat(folha.adiant  || 0);
  const outrosDesc   = parseFloat(folha.outros  || 0);
  const outrasAdd    = parseFloat(folha.adicional|| 0);

  // Calcula faltas do mês (vem do espelho de ponto)
  const jornadaDiaria = parseFloat(f.jornadaHoras || 8);
  const jornadaDias   = parseInt(f.jornadaDias   || 5);
  const valorDia      = _calcValorDia(salarioBruto, jornadaDias);

  const inicio = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-01`;
  const fim    = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-31`;

  let faltas = 0;
  try {
    const snap = await db.collection('pontos').where('funcId','==',RH.funcId).get();
    const pontosDoMes = snap.docs.map(d => d.data()).filter(p => p.data >= inicio && p.data <= fim);
    const diasMap = {};
    pontosDoMes.forEach(p => { diasMap[p.data] = true; });
    const diasDoMes = _getDiasDoMes(RH.anoAtual, RH.mesAtual);
    diasDoMes.forEach(dia => {
      const diaSem = new Date(dia + 'T12:00:00').getDay();
      const isUtil = jornadaDias === 5 ? (diaSem !== 0 && diaSem !== 6) : diaSem !== 0;
      const hoje   = dia <= new Date().toISOString().split('T')[0];
      if (isUtil && hoje && !diasMap[dia]) faltas++;
    });
  } catch(e) {}

  const descFaltas = faltas * valorDia;
  const totalDesc  = vt + vr + adiantamento + outrosDesc + descFaltas;
  const totalAdd   = outrasAdd;
  const liquido    = salarioBruto - totalDesc + totalAdd;

  pane.innerHTML = `
    <div class="card">
      <div class="chdr">
        <span class="ctit">Folha — ${MESES[RH.mesAtual]} ${RH.anoAtual}</span>
        <button class="btn btn-p bsm" onclick="fecharFolha('${mesKey}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          Fechar folha
        </button>
      </div>
      <div class="cbody">

        <!-- PROVENTOS -->
        <div class="folha-section">
          <div class="folha-title">Proventos</div>
          <div class="folha-row">
            <span class="fl">Salário bruto</span>
            <span class="fv plus">R$ ${fn(salarioBruto)}</span>
          </div>
          <div class="folha-row">
            <span class="fl">Adicional / Bônus</span>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="ipfx" style="width:140px">
                <span>R$</span>
                <input type="number" id="fl-adicional" value="${outrasAdd}" min="0" step="0.01"
                  style="padding-left:30px" onchange="salvarFolhaItem('${mesKey}','adicional',this.value)"/>
              </div>
              <span class="fv plus">R$ ${fn(outrasAdd)}</span>
            </div>
          </div>
        </div>

        <!-- DESCONTOS -->
        <div class="folha-section">
          <div class="folha-title">Descontos</div>
          <div class="folha-row">
            <span class="fl">Vale Transporte (VT)</span>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="ipfx" style="width:140px">
                <span>R$</span>
                <input type="number" id="fl-vt" value="${vt}" min="0" step="0.01"
                  style="padding-left:30px" onchange="salvarFolhaItem('${mesKey}','vt',this.value)"/>
              </div>
              <span class="fv minus">- R$ ${fn(vt)}</span>
            </div>
          </div>
          <div class="folha-row">
            <span class="fl">Vale Refeição (VR)</span>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="ipfx" style="width:140px">
                <span>R$</span>
                <input type="number" id="fl-vr" value="${vr}" min="0" step="0.01"
                  style="padding-left:30px" onchange="salvarFolhaItem('${mesKey}','vr',this.value)"/>
              </div>
              <span class="fv minus">- R$ ${fn(vr)}</span>
            </div>
          </div>
          <div class="folha-row">
            <span class="fl">Adiantamento</span>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="ipfx" style="width:140px">
                <span>R$</span>
                <input type="number" id="fl-adiant" value="${adiantamento}" min="0" step="0.01"
                  style="padding-left:30px" onchange="salvarFolhaItem('${mesKey}','adiant',this.value)"/>
              </div>
              <span class="fv minus">- R$ ${fn(adiantamento)}</span>
            </div>
          </div>
          <div class="folha-row">
            <span class="fl">Faltas (${faltas} dia${faltas!==1?'s':''})</span>
            <span class="fv minus">- R$ ${fn(descFaltas)}</span>
          </div>
          <div class="folha-row">
            <span class="fl">Outros descontos</span>
            <div style="display:flex;align-items:center;gap:8px">
              <div class="ipfx" style="width:140px">
                <span>R$</span>
                <input type="number" id="fl-outros" value="${outrosDesc}" min="0" step="0.01"
                  style="padding-left:30px" onchange="salvarFolhaItem('${mesKey}','outros',this.value)"/>
              </div>
              <span class="fv minus">- R$ ${fn(outrosDesc)}</span>
            </div>
          </div>
        </div>

        <!-- TOTAL -->
        <div class="folha-total">
          <span class="fl">💰 Salário líquido</span>
          <span class="fv">R$ ${fn(liquido)}</span>
        </div>

        ${folha.fechado ? `
        <div class="alert as" style="margin-top:14px">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
          <span>Folha fechada em ${fmtDate(folha.fechadoEm?.split('T')[0]||'')} · Líquido: R$ ${fn(folha.liquidoFinal||0)}</span>
        </div>` : ''}
      </div>
    </div>`;
}

// ── Salva item da folha em tempo real ────────────
async function salvarFolhaItem(mesKey, campo, valor) {
  const update = {};
  update[campo] = parseFloat(valor) || 0;
  await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('folha').doc(mesKey)
    .set(update, { merge: true });
  // Re-renderiza para atualizar totais
  setTimeout(() => renderRHFolha(), 300);
}

// ── Fecha a folha do mês ─────────────────────────
async function fecharFolha(mesKey) {
  if (!confirm(`Fechar a folha de ${MESES[RH.mesAtual]} ${RH.anoAtual}? Isso registra o valor final.`)) return;
  load(true);
  try {
    // Pega o líquido atual da tela
    const liquidoEl = document.querySelector('.folha-total .fv');
    const liquidoTxt = liquidoEl?.textContent?.replace('R$ ','').replace(',','.').replace(/\./g,'') || '0';
    await db.collection('lojas').doc(RH.lojaId)
      .collection('funcionarios').doc(RH.funcId)
      .collection('folha').doc(mesKey)
      .set({ fechado: true, fechadoEm: new Date().toISOString(), liquidoFinal: parseFloat(liquidoTxt)||0 }, { merge: true });
    toast('Folha fechada com sucesso!', 'success');
    renderRHFolha();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}
