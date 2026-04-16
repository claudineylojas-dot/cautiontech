/* ═══════════════════════════════════════════════════
   CelStock — js/produtos.js
   Cadastro e controle de estoque
═══════════════════════════════════════════════════ */

// ── Salvar produto (novo ou edição) ──────────────
async function salvarProduto() {
  const produto = g('c-produto').trim();
  const marca   = g('c-marca').trim();
  const valor   = parseFloat(g('c-valor'));
  const qtd     = parseInt(g('c-qtd'));
  const editId  = g('c-editid');

  if (!produto || !marca || isNaN(valor) || valor < 0 || isNaN(qtd) || qtd < 0) {
    toast('Preencha os campos obrigatórios.', 'danger');
    return;
  }

  const data = {
    produto, marca,
    modelo:        g('c-modelo').trim(),
    codigoBarras:  g('c-barcode').trim(),   // ← código de barras
    valor,
    quantidade:    qtd,
    minimo:        parseInt(g('c-min')) || 5,
    observacoes:   g('c-obs').trim(),
    criadoEm:      firebase.firestore.FieldValue.serverTimestamp()
  };

  load(true);
  try {
    if (editId) {
      await db.collection('produtos').doc(editId).update({
        ...data,
        atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
      toast(`"${produto}" atualizado!`, 'success');
    } else {
      await db.collection('produtos').add(data);
      toast(`"${produto}" cadastrado!`, 'success');
    }
    cancelarEdicao();
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Abre formulário em modo edição ───────────────
function editarProduto(id) {
  const p = S.produtos.find(x => x.id === id);
  if (!p) return;

  s('c-editid', id);
  s('c-barcode', p.codigoBarras || ''); // ← código de barras
  s('c-produto', p.produto);
  s('c-marca', p.marca);
  s('c-modelo', p.modelo || '');
  s('c-valor', p.valor);
  s('c-qtd', p.quantidade);
  s('c-min', p.minimo || 5);
  s('c-obs', p.observacoes || '');

  document.getElementById('cad-titulo').textContent  = 'Editar produto';
  document.getElementById('btn-cad-txt').textContent = 'Salvar alterações';

  goTo('cadastro', document.querySelectorAll('.ni')[1]);
}

// ── Cancela edição e limpa formulário ────────────
function cancelarEdicao() {
  ['c-produto', 'c-marca', 'c-modelo', 'c-obs'].forEach(id => s(id, ''));
  s('c-barcode', ''); // ← limpa código de barras
  s('c-valor', '');
  s('c-qtd', '');
  s('c-min', '5');
  s('c-editid', '');
  // Limpa status
  const st = document.getElementById('barcode-status');
  if (st) st.textContent = '';
  document.getElementById('cad-titulo').textContent  = 'Novo produto';
  document.getElementById('btn-cad-txt').textContent = 'Cadastrar produto';
}

// ── Excluir produto ──────────────────────────────
async function excluirProduto(id, nome) {
  if (!confirm(`Excluir "${nome}"?`)) return;
  load(true);
  try {
    await db.collection('produtos').doc(id).delete();
    toast(`"${nome}" excluído.`, 'success');
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Renderiza tabela de estoque ──────────────────
function renderEstoque() {
  const busca = (g('busca') || '').toLowerCase();
  const fil = S.produtos.filter(p =>
    p.produto?.toLowerCase().includes(busca) ||
    p.marca?.toLowerCase().includes(busca)   ||
    p.modelo?.toLowerCase().includes(busca)
  );

  // Alertas de estoque baixo / esgotado
  const baixos = S.produtos.filter(p => p.quantidade > 0 && p.quantidade <= (p.minimo || 5));
  const esg    = S.produtos.filter(p => p.quantidade === 0);
  const ae = document.getElementById('est-alert');

  if (esg.length || baixos.length) {
    const msgs = [];
    if (esg.length)    msgs.push(`<strong>${esg.length} esgotado(s)</strong>`);
    if (baixos.length) msgs.push(`<strong>${baixos.length} com estoque baixo</strong>`);
    ae.innerHTML = `
      <div class="alert aw">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <span>${msgs.join(' e ')}</span>
      </div>`;
  } else {
    ae.innerHTML = '';
  }

  if (!fil.length) {
    document.getElementById('est-wrap').innerHTML = `
      <div class="empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 7l-8-4-8 4m16 0v10l-8 4m0-14L4 17m8-10v14"/></svg>
        <p>Nenhum produto encontrado.</p>
      </div>`;
    document.getElementById('est-footer').textContent = '';
    document.getElementById('est-count').textContent  = '';
    return;
  }

  const rows = fil.map(p => {
    const badge = p.quantidade === 0
      ? '<span class="badge bout">Esgotado</span>'
      : p.quantidade <= (p.minimo || 5)
        ? '<span class="badge blow">Baixo</span>'
        : '<span class="badge bok">Normal</span>';
    const qs = p.quantidade <= (p.minimo || 5) ? 'color:var(--ac);font-weight:600;' : '';
    return `<tr>
      <td><strong>${e(p.produto)}</strong></td>
      <td>${e(p.marca)}</td>
      <td style="color:var(--ts)">${e(p.modelo || '—')}</td>
      <td class="tmono" style="font-size:12px;color:var(--ts)">${e(p.codigoBarras || '—')}</td>
      <td class="tmono">R$ ${fn(p.valor)}</td>
      <td class="tmono" style="${qs}">${p.quantidade}</td>
      <td style="color:var(--tt)">${p.minimo || 5}</td>
      <td>${badge}</td>
      <td>
        <div class="tact">
          <button class="bico" onclick="editarProduto('${p.id}')" title="Editar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn btn-d bsm" onclick="excluirProduto('${p.id}','${e(p.produto)}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>`;
  }).join('');

  document.getElementById('est-wrap').innerHTML = `
    <table>
      <thead><tr>
        <th>Produto</th><th>Marca</th><th>Modelo</th>
        <th>Cód. Barras</th><th>Valor</th><th>Qtd.</th><th>Mín.</th><th>Status</th><th>Ações</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  document.getElementById('est-footer').textContent =
    `${fil.length} produto(s) · ${fil.reduce((a, p) => a + p.quantidade, 0)} unidades`;
  document.getElementById('est-count').textContent =
    `· ${S.produtos.length} produtos`;
}