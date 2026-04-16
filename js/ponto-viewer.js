/* ═══════════════════════════════════════════════════
   CelStock — js/ponto-viewer.js
   Visualizador de ponto no sistema gerencial
═══════════════════════════════════════════════════ */

let pontoUnsub = null; // listener ativo

// ── Inicializa página de ponto ───────────────────
async function initPontoPage() {
  const hoje = new Date().toISOString().split('T')[0];
  s('ponto-data', hoje);

  // Popula select de lojas
  const sel = document.getElementById('ponto-loja');
  sel.innerHTML = '<option value="">Todas as lojas</option>';
  try {
    const snap = await db.collection('lojas').orderBy('criadoEm', 'asc').get();
    snap.forEach(doc => {
      const o = document.createElement('option');
      o.value       = doc.id;
      o.textContent = doc.data().nome || doc.id;
      sel.appendChild(o);
    });
  } catch (err) {
    console.error('Erro ao carregar lojas:', err);
  }

  // Reseta funcionários
  document.getElementById('ponto-func').innerHTML = '<option value="">Todos os funcionários</option>';

  carregarPontos();
}

// ── Ao mudar filtro de loja — recarrega funcionários ─
async function onLojaFilterChange() {
  const lojaFil = g('ponto-loja');
  const sel     = document.getElementById('ponto-func');
  sel.innerHTML = '<option value="">Todos os funcionários</option>';

  if (lojaFil) {
    try {
      const snap = await db.collection('lojas').doc(lojaFil)
        .collection('funcionarios')
        .orderBy('nome', 'asc').get();
      snap.forEach(doc => {
        const o = document.createElement('option');
        o.value       = doc.data().nome; // filtra por nome
        o.textContent = doc.data().nome + (doc.data().cargo ? ` — ${doc.data().cargo}` : '');
        sel.appendChild(o);
      });
    } catch (err) {
      console.error('Erro ao carregar funcionários:', err);
    }
  }

  carregarPontos();
}

// ── Navega direto para ponto de uma loja ─────────
function verPontoLoja(lid) {
  goTo('ponto', document.querySelectorAll('.ni')[5]);
  const hoje = new Date().toISOString().split('T')[0];
  s('ponto-data', hoje);
  document.getElementById('ponto-loja').value = lid;
  carregarPontos();
}

// ── Listener em tempo real dos registros de ponto ─
function carregarPontos() {
  if (pontoUnsub) { pontoUnsub(); pontoUnsub = null; }

  const data    = g('ponto-data');
  const lojaFil = g('ponto-loja');

  const query = db.collection('pontos').where('data', '==', data);

  pontoUnsub = query.onSnapshot(
    snap => {
      let pontos = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      // DEBUG — mostra no console os lojaIds salvos vs o filtro
      console.log('=== DEBUG PONTO ===');
      console.log('Filtro loja selecionada:', lojaFil || '(todas)');
      pontos.forEach(p => console.log('  registro:', p.funcNome, '| lojaId:', p.lojaId, '| match:', p.lojaId === lojaFil));

      if (lojaFil) {
        const sel = document.getElementById('ponto-loja');
        const lojaNomeSel = sel.options[sel.selectedIndex]?.text || '';
        pontos = pontos.filter(p =>
          p.lojaId === lojaFil || p.lojaNome === lojaNomeSel
        );
      }

      // Filtro por funcionário
      const funcFil = g('ponto-func');
      if (funcFil) {
        pontos = pontos.filter(p => p.funcNome === funcFil);
      }

      pontos.sort((a, b) => (b.hora || '').localeCompare(a.hora || ''));
      renderPontos(pontos);
    },
    err => toast('Erro: ' + err.message, 'danger')
  );
}

// ── Renderiza tabela de pontos ───────────────────
function renderPontos(pontos) {
  // Métricas do dia
  const ent  = pontos.filter(p => p.tipo === 'Entrada').length;
  const sai  = pontos.filter(p => p.tipo === 'Saída').length;
  const intv = pontos.filter(p => p.tipo?.includes('Intervalo')).length;

  document.getElementById('pm-ent').textContent = ent;
  document.getElementById('pm-sai').textContent = sai;
  document.getElementById('pm-int').textContent = intv;
  document.getElementById('pm-tot').textContent = pontos.length;

  if (!pontos.length) {
    document.getElementById('ponto-wrap').innerHTML = `
      <div class="empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
        </svg>
        <p>Nenhum registro nesta data.</p>
      </div>`;
    document.getElementById('ponto-footer').textContent = '';
    return;
  }

  const corTipo = {
    'Entrada':          'ponto-tipo-entrada',
    'Saída':            'ponto-tipo-saida',
    'Início Intervalo': 'ponto-tipo-intervalo',
    'Fim Intervalo':    'ponto-tipo-intervalo'
  };

  const rows = pontos.map(p => {
    const mapLink = p.lat && p.lng
      ? `<a href="https://maps.google.com/?q=${p.lat},${p.lng}" target="_blank" style="color:var(--ac);font-size:12px;text-decoration:none">📍 Mapa</a>`
      : '—';
    const fotoEl = p.fotoUrl
      ? `<img src="${p.fotoUrl.replace(/\/upload\/[^/]+\//, '/upload/w_120,f_auto,q_auto/')}"
              class="ponto-foto"
              onclick="verFoto('${p.fotoUrl.replace(/\/upload\/[^/]+\//, '/upload/')}','${e(p.funcNome)}','${e(p.tipo)}','${e(p.hora)}')"
              title="Ver foto"
              onerror="this.outerHTML='<span style=font-size:11px;color:var(--tt)>Sem foto</span>'"
         />`
      : '—';
    return `<tr>
      <td>
        <strong>${e(p.funcNome || '')}</strong>
        <div style="font-size:11px;color:var(--tt)">${e(p.funcCargo || '')} · ${e(p.lojaNome || '')}</div>
      </td>
      <td><span class="${corTipo[p.tipo] || ''}">${e(p.tipo || '')}</span></td>
      <td class="tmono">${e(p.hora || '')}</td>
      <td>${fotoEl}</td>
      <td>${mapLink}</td>
    </tr>`;
  }).join('');

  document.getElementById('ponto-wrap').innerHTML = `
    <table>
      <thead><tr>
        <th>Funcionário</th><th>Tipo</th><th>Hora</th><th>Foto</th><th>Local</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  document.getElementById('ponto-footer').textContent =
    `${pontos.length} registro(s) · ${g('ponto-data')}`;
}

// ── Abre modal com foto ampliada ─────────────────
function verFoto(url, nome, tipo, hora) {
  document.getElementById('foto-full').src  = url;
  document.getElementById('foto-info').textContent = `${nome} · ${tipo} · ${hora}`;
  document.getElementById('m-foto').classList.add('open');
}