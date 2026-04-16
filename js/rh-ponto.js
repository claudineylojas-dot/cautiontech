/* ═══════════════════════════════════════════════════
   CelStock — js/rh-ponto.js
   Espelho de ponto, banco de horas e jornada
═══════════════════════════════════════════════════ */

// ── Renderiza espelho de ponto ───────────────────
async function renderRHPonto() {
  const pane = document.getElementById('rh-ponto');
  pane.innerHTML = '<div style="padding:20px;color:var(--tt)">Carregando...</div>';

  const f = RH.func;

  // Jornada configurável salva no Firestore
  const jornadaDiaria = parseFloat(f.jornadaHoras || 8);   // horas por dia
  const jornadaDias   = parseInt(f.jornadaDias   || 5);    // dias por semana (5 ou 6)

  // Busca todos os pontos do mês
  const inicio = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-01`;
  const fim    = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-31`;

  let pontos = [];
  try {
    const snap = await db.collection('pontos')
      .where('funcId', '==', RH.funcId)
      .where('data', '>=', inicio)
      .where('data', '<=', fim)
      .get();
    pontos = snap.docs.map(d => d.data());
  } catch (err) {
    // Fallback sem índice: busca tudo e filtra
    const snap = await db.collection('pontos').where('funcId', '==', RH.funcId).get();
    pontos = snap.docs.map(d => d.data()).filter(p => p.data >= inicio && p.data <= fim);
  }

  // Busca folgas do mês
  const folgasSnap = await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('folgas')
    .where('data', '>=', inicio)
    .where('data', '<=', fim)
    .get().catch(() => ({ docs: [] }));
  const folgasMap = {};
  folgasSnap.docs.forEach(d => { folgasMap[d.data().data] = d.data(); });

  // Agrupa pontos por dia
  const diasMap = {};
  pontos.forEach(p => {
    if (!diasMap[p.data]) diasMap[p.data] = [];
    diasMap[p.data].push(p);
  });

  // Gera todos os dias do mês
  const diasDoMes = _getDiasDoMes(RH.anoAtual, RH.mesAtual);

  // Calcula totais
  let totalHorasTrabalhadas = 0;
  let totalHorasExtras      = 0;
  let totalFaltas           = 0;
  let diasTrabalhados       = 0;

  // Monta HTML
  let rows = '';
  diasDoMes.forEach(dia => {
    const diaSemana = new Date(dia + 'T12:00:00').getDay(); // 0=dom, 6=sab
    const isWeekend = jornadaDias === 5
      ? (diaSemana === 0 || diaSemana === 6)
      : diaSemana === 0;
    const isFuturo  = dia > new Date().toISOString().split('T')[0];
    const folga     = folgasMap[dia];
    const registros = diasMap[dia] || [];

    // Calcula horas do dia
    const { entrada, saida, intervaloMin, totalMin, statusClass, statusTxt } =
      _calcularHorasDia(registros, jornadaDiaria);

    const horasExtrasMin = isWeekend || folga ? 0 :
      (!isFuturo && totalMin > 0 ? totalMin - (jornadaDiaria * 60) : 0);

    if (!isFuturo && !isWeekend && !folga && totalMin > 0) diasTrabalhados++;
    if (!isFuturo && !isWeekend && !folga && totalMin > 0) totalHorasTrabalhadas += totalMin;
    if (horasExtrasMin > 0) totalHorasExtras += horasExtrasMin;
    if (!isFuturo && !isWeekend && !folga && totalMin === 0) totalFaltas++;

    const diaLabel = new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const trClass  = isFuturo ? '' : (isWeekend ? 'pe-fim' : '');

    let horasCell = '—';
    let extraCell = '—';
    if (folga) {
      horasCell = `<span class="pe-fol">${e(folga.tipo||'Folga')}</span>`;
    } else if (isWeekend) {
      horasCell = `<span class="pe-fol">${diaSemana === 0 ? 'Domingo' : 'Sábado'}</span>`;
    } else if (isFuturo) {
      horasCell = '<span style="color:var(--tt)">—</span>';
    } else if (totalMin > 0) {
      horasCell = `<span class="${statusClass}">${_minToHHMM(totalMin)}</span>`;
      if (horasExtrasMin > 0)
        extraCell = `<span class="pe-ok">+${_minToHHMM(horasExtrasMin)}</span>`;
      else if (horasExtrasMin < 0)
        extraCell = `<span class="pe-er">${_minToHHMM(horasExtrasMin)}</span>`;
      else
        extraCell = '<span style="color:var(--tt)">0:00</span>';
    } else if (!isFuturo) {
      horasCell = '<span class="pe-er">Falta</span>';
    }

    rows += `<tr class="${trClass}">
      <td>${diaLabel}</td>
      <td class="mono">${entrada || '—'}</td>
      <td class="mono">${saida   || '—'}</td>
      <td class="mono">${intervaloMin > 0 ? _minToHHMM(intervaloMin) : '—'}</td>
      <td>${horasCell}</td>
      <td>${extraCell}</td>
      <td>
        ${!isFuturo && !isWeekend && !folga
          ? `<button class="btn btn-s bsm" onclick="abrirModalFolga('${dia}')">+ Folga</button>`
          : ''}
      </td>
    </tr>`;
  });

  const saldoMin  = totalHorasExtras - (totalFaltas * jornadaDiaria * 60);
  const saldoClass = saldoMin > 0 ? 'bh-pos' : saldoMin < 0 ? 'bh-neg' : 'bh-zer';

  pane.innerHTML = `
    <!-- Jornada config -->
    <div class="jornada-cfg">
      <label>Jornada diária:</label>
      <select id="rh-jornada-h" onchange="salvarJornada()">
        ${[4,5,6,7,8].map(h => `<option value="${h}" ${jornadaDiaria==h?'selected':''}>${h}h/dia</option>`).join('')}
      </select>
      <label>Dias/semana:</label>
      <select id="rh-jornada-d" onchange="salvarJornada()">
        <option value="5" ${jornadaDias==5?'selected':''}>5 dias (Seg–Sex)</option>
        <option value="6" ${jornadaDias==6?'selected':''}>6 dias (Seg–Sáb)</option>
      </select>
      <span style="font-size:12px;color:var(--ts)">
        Intervalo: <strong>60min</strong> descontados automaticamente
      </span>
    </div>

    <!-- Métricas do mês -->
    <div class="rh-mgrid">
      <div class="rh-mc"><div class="rh-ml">Dias trabalhados</div><div class="rh-mv">${diasTrabalhados}</div></div>
      <div class="rh-mc"><div class="rh-ml">Horas trabalhadas</div><div class="rh-mv">${_minToHHMM(totalHorasTrabalhadas)}</div></div>
      <div class="rh-mc"><div class="rh-ml">Faltas</div><div class="rh-mv ${totalFaltas>0?'er':''}">${totalFaltas}</div></div>
      <div class="rh-mc">
        <div class="rh-ml">Banco de horas</div>
        <div class="rh-mv ${saldoClass}">${saldoMin>=0?'+':''}${_minToHHMM(Math.abs(saldoMin))}</div>
        <div class="rh-ms">${saldoMin>=0?'a favor':'a descontar'}</div>
      </div>
      <div class="rh-mc">
        <div class="rh-ml">Valor/hora</div>
        <div class="rh-mv" style="font-size:16px">R$ ${fn(_calcValorHora(f.salario||0, jornadaDiaria, jornadaDias))}</div>
      </div>
      <div class="rh-mc">
        <div class="rh-ml">Valor/dia</div>
        <div class="rh-mv" style="font-size:16px">R$ ${fn(_calcValorDia(f.salario||0, jornadaDias))}</div>
      </div>
    </div>

    <!-- Espelho -->
    <div class="card">
      <div class="chdr">
        <span class="ctit">Espelho de ponto — ${MESES[RH.mesAtual]} ${RH.anoAtual}</span>
        <button class="btn btn-s bsm" onclick="exportarEspelhoPDF()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="12" y1="18" x2="12" y2="12"/>
            <line x1="9" y1="15" x2="15" y2="15"/>
          </svg>
          Exportar PDF
        </button>
      </div>
      <div class="twrap">
        <table class="ponto-espelho">
          <thead><tr>
            <th>Data</th><th>Entrada</th><th>Saída</th>
            <th>Intervalo</th><th>Total</th><th>Extra/Falta</th><th></th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ── Calcula horas do dia ─────────────────────────
function _calcularHorasDia(registros, jornadaDiaria) {
  const entrada  = registros.find(r => r.tipo === 'Entrada')?.hora         || null;
  const saida    = registros.find(r => r.tipo === 'Saída')?.hora           || null;
  const inicInt  = registros.find(r => r.tipo === 'Início Intervalo')?.hora || null;
  const fimInt   = registros.find(r => r.tipo === 'Fim Intervalo')?.hora   || null;

  if (!entrada || !saida) return { entrada, saida, intervaloMin: 0, totalMin: 0, statusClass: '', statusTxt: '' };

  const entMin  = _horaToMin(entrada);
  const saiMin  = _horaToMin(saida);

  // Intervalo real batido ou padrão 60min
  let intervaloMin = 60;
  if (inicInt && fimInt) {
    intervaloMin = _horaToMin(fimInt) - _horaToMin(inicInt);
    if (intervaloMin < 0) intervaloMin = 60;
  }

  const totalMin    = Math.max(0, saiMin - entMin - intervaloMin);
  const esperadoMin = jornadaDiaria * 60;
  const diffMin     = totalMin - esperadoMin;

  let statusClass = 'pe-ok';
  if (diffMin < -30)      statusClass = 'pe-er';
  else if (diffMin < 0)   statusClass = 'pe-wa';

  return { entrada, saida, intervaloMin, totalMin, statusClass, statusTxt: _minToHHMM(totalMin) };
}

// ── Helpers de tempo ─────────────────────────────
function _horaToMin(hora) {
  if (!hora) return 0;
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}
function _minToHHMM(min) {
  const absMin = Math.abs(min);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}
function _getDiasDoMes(ano, mes) {
  const dias = [];
  const total = new Date(ano, mes + 1, 0).getDate();
  for (let d = 1; d <= total; d++) {
    dias.push(`${ano}-${String(mes+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  }
  return dias;
}

// ── Cálculo de valores ───────────────────────────
function _diasUteisNoMes(ano, mes, jornadaDias) {
  const total = new Date(ano, mes + 1, 0).getDate();
  let uteis = 0;
  for (let d = 1; d <= total; d++) {
    const diaSem = new Date(ano, mes, d).getDay();
    if (jornadaDias === 6 && diaSem !== 0) uteis++;
    if (jornadaDias === 5 && diaSem !== 0 && diaSem !== 6) uteis++;
  }
  return uteis;
}
function _calcValorDia(salario, jornadaDias) {
  const uteis = _diasUteisNoMes(RH.anoAtual, RH.mesAtual, jornadaDias);
  return uteis > 0 ? salario / uteis : 0;
}
function _calcValorHora(salario, jornadaDiaria, jornadaDias) {
  const uteis = _diasUteisNoMes(RH.anoAtual, RH.mesAtual, jornadaDias);
  const horasNoMes = uteis * jornadaDiaria;
  return horasNoMes > 0 ? salario / horasNoMes : 0;
}

// ── Salva jornada no Firestore ───────────────────
async function salvarJornada() {
  const h = parseFloat(document.getElementById('rh-jornada-h').value);
  const d = parseInt(document.getElementById('rh-jornada-d').value);
  await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .update({ jornadaHoras: h, jornadaDias: d });
  RH.func.jornadaHoras = h;
  RH.func.jornadaDias  = d;
  toast('Jornada atualizada!', 'success');
  renderRHPonto();
}

// ════════════════════════════════════════
//  EXPORTAR ESPELHO EM PDF
// ════════════════════════════════════════
async function exportarEspelhoPDF() {
  // Carrega jsPDF + AutoTable dinamicamente
  if (!window.jspdf) {
    await _loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await _loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const f   = RH.func;

  const jornadaDiaria = parseFloat(f.jornadaHoras || 8);
  const jornadaDias   = parseInt(f.jornadaDias   || 5);

  // ── Busca pontos e folgas do mês ──
  const inicio = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-01`;
  const fim    = `${RH.anoAtual}-${String(RH.mesAtual+1).padStart(2,'0')}-31`;

  let pontos = [];
  try {
    const snap = await db.collection('pontos').where('funcId','==',RH.funcId).get();
    pontos = snap.docs.map(d=>d.data()).filter(p=>p.data>=inicio&&p.data<=fim);
  } catch(e){}

  const folgasSnap = await db.collection('lojas').doc(RH.lojaId)
    .collection('funcionarios').doc(RH.funcId)
    .collection('folgas').get().catch(()=>({docs:[]}));
  const folgasMap = {};
  folgasSnap.docs.forEach(d=>{ folgasMap[d.data().data]=d.data(); });

  const diasMap = {};
  pontos.forEach(p=>{ if(!diasMap[p.data]) diasMap[p.data]=[]; diasMap[p.data].push(p); });
  const diasDoMes = _getDiasDoMes(RH.anoAtual, RH.mesAtual);

  // ── Cabeçalho do documento ──
  const logoUrl = 'https://res.cloudinary.com/dc2nbyj0l/image/upload/v1775781286/caution-tech_udvcb0.png';
  try {
    const imgData = await _urlToBase64(logoUrl);
    doc.addImage(imgData, 'PNG', 10, 8, 20, 20);
  } catch(e){}

  // Título
  doc.setFont('helvetica','bold');
  doc.setFontSize(16);
  doc.setTextColor(15,23,42);
  doc.text('CautionTech — Espelho de Ponto', 35, 15);

  doc.setFont('helvetica','normal');
  doc.setFontSize(10);
  doc.setTextColor(100,116,139);
  doc.text(`Funcionário: ${f.nome}   |   Cargo: ${f.cargo||'—'}   |   Loja: ${RH.lojaNome||'—'}`, 35, 21);
  doc.text(`Período: ${MESES[RH.mesAtual]} ${RH.anoAtual}   |   Jornada: ${jornadaDiaria}h/dia, ${jornadaDias} dias/semana   |   Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, 35, 27);

  // Linha separadora
  doc.setDrawColor(226,232,240);
  doc.line(10, 31, 287, 31);

  // ── Monta dados da tabela ──
  let totalHoras = 0, totalExtras = 0, totalFaltas = 0;
  const rows = [];

  diasDoMes.forEach(dia => {
    const diaSemana = new Date(dia+'T12:00:00').getDay();
    const isWeekend = jornadaDias===5 ? (diaSemana===0||diaSemana===6) : diaSemana===0;
    const isFuturo  = dia > new Date().toISOString().split('T')[0];
    const folga     = folgasMap[dia];
    const registros = diasMap[dia]||[];

    const diaFmt = new Date(dia+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'});

    if (isWeekend) {
      rows.push([diaFmt,'—','—','—','—','—',diaSemana===0?'Domingo':'Sábado']);
      return;
    }
    if (isFuturo) { rows.push([diaFmt,'—','—','—','—','—','—']); return; }
    if (folga)    { rows.push([diaFmt,'—','—','—','—','—',folga.tipo||'Folga']); return; }

    const {entrada,saida,intervaloMin,totalMin} = _calcularHorasDia(registros, jornadaDiaria);
    const esperadoMin = jornadaDiaria * 60;
    const extraMin    = totalMin > 0 ? totalMin - esperadoMin : 0;

    if (totalMin > 0) totalHoras += totalMin;
    if (extraMin > 0) totalExtras += extraMin;
    if (totalMin === 0) totalFaltas++;

    rows.push([
      diaFmt,
      entrada||'—',
      saida||'—',
      intervaloMin>0 ? _minToHHMM(intervaloMin) : '—',
      totalMin>0 ? _minToHHMM(totalMin) : 'FALTA',
      extraMin>0 ? `+${_minToHHMM(extraMin)}` : extraMin<0 ? _minToHHMM(extraMin) : '0:00',
      '—'
    ]);
  });

  // ── Tabela ──
  doc.autoTable({
    startY: 35,
    head: [['Data','Entrada','Saída','Intervalo','Total Horas','Extra/Falta','Obs']],
    body: rows,
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5, textColor: [30,41,59] },
    headStyles: { fillColor: [15,23,42], textColor: [245,158,11], fontStyle: 'bold', fontSize: 8.5 },
    alternateRowStyles: { fillColor: [248,250,252] },
    columnStyles: {
      0: { cellWidth: 38 },
      1: { cellWidth: 22, halign: 'center' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 24, halign: 'center' },
      4: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 28, halign: 'center' },
      6: { cellWidth: 'auto' }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const val = String(data.cell.raw||'');
        if (val === 'FALTA')     { data.cell.styles.textColor = [239,68,68]; data.cell.styles.fontStyle = 'bold'; }
        if (val.startsWith('+')) { data.cell.styles.textColor = [16,185,129]; }
        if (val === 'Domingo' || val === 'Sábado') { data.cell.styles.textColor = [148,163,184]; }
      }
    }
  });

  // ── Resumo final ──
  const finalY = doc.lastAutoTable.finalY + 8;
  const valorHora = _calcValorHora(f.salario||0, jornadaDiaria, jornadaDias);

  doc.setFillColor(15,23,42);
  doc.roundedRect(10, finalY, 267, 22, 3, 3, 'F');

  doc.setFont('helvetica','bold');
  doc.setFontSize(9);
  doc.setTextColor(245,158,11);
  doc.text('RESUMO DO MÊS', 16, finalY+7);

  doc.setTextColor(248,250,252);
  doc.setFont('helvetica','normal');
  doc.setFontSize(8.5);
  const col = 55;
  doc.text(`Total trabalhado: ${_minToHHMM(totalHoras)}`, 16,       finalY+14);
  doc.text(`Horas extras:  +${_minToHHMM(totalExtras)}`, 16+col,    finalY+14);
  doc.text(`Faltas: ${totalFaltas} dia(s)`,               16+col*2,  finalY+14);
  doc.text(`Valor/hora: R$ ${(valorHora).toFixed(2).replace('.',',')}`, 16+col*3, finalY+14);
  doc.text(`Salário: R$ ${parseFloat(f.salario||0).toFixed(2).replace('.',',')}`,  16+col*4, finalY+14);

  // Assinatura
  const sigY = finalY + 34;
  doc.setDrawColor(148,163,184);
  doc.line(10,  sigY, 100, sigY);
  doc.line(187, sigY, 277, sigY);
  doc.setTextColor(100,116,139);
  doc.setFontSize(8);
  doc.text('Assinatura do Funcionário', 55, sigY+5, { align:'center' });
  doc.text('Assinatura do Responsável',  232, sigY+5, { align:'center' });

  // Rodapé
  doc.setFontSize(7);
  doc.setTextColor(148,163,184);
  doc.text(`CautionTech — Espelho de Ponto gerado em ${new Date().toLocaleString('pt-BR')}`, 148, 205, { align:'center' });

  // ── Salva ──
  const nomeArq = `espelho_${f.nome.replace(/\s+/g,'_')}_${MESES[RH.mesAtual]}_${RH.anoAtual}.pdf`;
  doc.save(nomeArq);
  toast('PDF exportado!', 'success');
}

// ── Helpers ──────────────────────────────────────
function _loadScript(url) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${url}"]`)) { res(); return; }
    const s = document.createElement('script');
    s.src = url; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

function _urlToBase64(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      res(c.toDataURL('image/png'));
    };
    img.onerror = rej;
    img.src = url;
  });
}