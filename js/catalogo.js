/* ═══════════════════════════════════════════════════
   CelStock — js/catalogo.js
   Catálogo de produtos — exclusivo do dono
   Custo, margem e preço de venda calculado
═══════════════════════════════════════════════════ */

// ── Calcula preço de venda automaticamente ───────
function calcPrecoVenda() {
  const custo  = parseFloat(g('cat-custo'))  || 0;
  const margem = parseFloat(g('cat-margem')) || 0;
  const preco  = custo * (1 + margem / 100);
  document.getElementById('cat-preco-preview').textContent =
    preco > 0 ? `R$ ${fn(preco)}` : '—';
  s('cat-preco', preco.toFixed(2));
}

// ── Salva produto no catálogo ────────────────────
async function salvarCatalogo() {
  if (!isDono()) { toast('Apenas o dono pode cadastrar produtos.', 'danger'); return; }

  const nome   = g('cat-nome').trim();
  const marca  = g('cat-marca').trim();
  const custo  = parseFloat(g('cat-custo'));
  const margem = parseFloat(g('cat-margem'));
  const editId = g('cat-editid');

  if (!nome || !marca || isNaN(custo) || custo < 0) {
    toast('Preencha os campos obrigatórios.', 'danger'); return;
  }

  const precoVenda = custo * (1 + margem / 100);

  const data = {
    nome, marca,
    modelo:      g('cat-modelo').trim(),
    custo,
    margem,
    precoVenda:  parseFloat(precoVenda.toFixed(2)),
    codigoBarras: g('cat-barcode').trim(),
    observacoes:  g('cat-obs').trim(),
    criadoEm:    firebase.firestore.FieldValue.serverTimestamp()
  };

  load(true);
  try {
    if (editId) {
      await db.collection('catalogo').doc(editId).update({
        ...data, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
      toast(`"${nome}" atualizado!`, 'success');
    } else {
      await db.collection('catalogo').add(data);
      toast(`"${nome}" adicionado ao catálogo!`, 'success');
    }
    cancelarEdicaoCatalogo();
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

// ── Editar produto do catálogo ───────────────────
function editarCatalogo(id) {
  const p = S.catalogo?.find(x => x.id === id);
  if (!p) return;
  s('cat-editid', id); s('cat-nome', p.nome); s('cat-marca', p.marca);
  s('cat-modelo', p.modelo||''); s('cat-custo', p.custo);
  s('cat-margem', p.margem); s('cat-barcode', p.codigoBarras||'');
  s('cat-obs', p.observacoes||'');
  calcPrecoVenda();
  document.getElementById('cat-titulo').textContent  = 'Editar produto';
  document.getElementById('cat-btn-txt').textContent = 'Salvar alterações';
  goTo('catalogo');
}

// ── Cancela edição ───────────────────────────────
function cancelarEdicaoCatalogo() {
  ['cat-nome','cat-marca','cat-modelo','cat-custo','cat-margem','cat-obs','cat-barcode','cat-editid'].forEach(id=>s(id,''));
  const prev = document.getElementById('cat-preco-preview');
  const tit  = document.getElementById('cat-titulo');
  const btn  = document.getElementById('cat-btn-txt');
  if (prev) prev.textContent = '—';
  if (tit)  tit.textContent  = 'Novo produto';
  if (btn)  btn.textContent  = 'Cadastrar produto';
}

// ── Excluir produto do catálogo ──────────────────
async function excluirCatalogo(id, nome) {
  if (!confirm(`Excluir "${nome}" do catálogo?`)) return;
  load(true);
  try {
    await db.collection('catalogo').doc(id).delete();
    toast(`"${nome}" excluído.`, 'success');
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}

// ── Renderiza catálogo ───────────────────────────
function renderCatalogo() {
  if (!isDono()) {
    document.getElementById('cat-wrap').innerHTML =
      '<div class="empty"><p>Acesso restrito ao dono.</p></div>';
    return;
  }

  const busca = (g('cat-busca')||'').toLowerCase();
  const lista = (S.catalogo||[]).filter(p =>
    p.nome?.toLowerCase().includes(busca) ||
    p.marca?.toLowerCase().includes(busca) ||
    p.codigoBarras?.includes(busca)
  );

  if (!lista.length) {
    document.getElementById('cat-wrap').innerHTML =
      '<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 7l-8-4-8 4m16 0v10l-8 4m0-14L4 17m8-10v14"/></svg><p>Nenhum produto no catálogo.</p></div>';
    document.getElementById('cat-footer').textContent = '';
    return;
  }

  const rows = lista.map(p => `
    <tr>
      <td><strong>${e(p.nome)}</strong></td>
      <td>${e(p.marca)}</td>
      <td style="color:var(--ts)">${e(p.modelo||'—')}</td>
      <td class="tmono" style="color:#EF4444">R$ ${fn(p.custo)}</td>
      <td class="tmono">${p.margem||0}%</td>
      <td class="tmono" style="color:#10B981;font-weight:600">R$ ${fn(p.precoVenda)}</td>
      <td class="tmono" style="color:var(--ac)">R$ ${fn((p.precoVenda||0)-(p.custo||0))}</td>
      <td style="color:var(--ts);font-size:12px">${e(p.codigoBarras||'—')}</td>
      <td>
        <div class="tact">
          <button class="bico" onclick="editarCatalogo('${p.id}')" title="Editar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-p bsm" onclick="abrirDistribuicao('${p.id}','${e(p.nome)}')" title="Distribuir para lojas">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>
            Distribuir
          </button>
          <button class="btn btn-d bsm" onclick="excluirCatalogo('${p.id}','${e(p.nome)}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/></svg>
          </button>
        </div>
      </td>
    </tr>`).join('');

  document.getElementById('cat-wrap').innerHTML = `
    <table>
      <thead><tr>
        <th>Produto</th><th>Marca</th><th>Modelo</th>
        <th>Custo</th><th>Margem</th><th>Preço Venda</th>
        <th>Lucro/un.</th><th>Cód. Barras</th><th>Ações</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  document.getElementById('cat-footer').textContent =
    `${lista.length} produto(s) no catálogo`;
}

// ── Distribuir produto para loja ─────────────────
async function abrirDistribuicao(prodId, prodNome) {
  const snap = await db.collection('lojas').orderBy('criadoEm','asc').get();
  if (snap.empty) { toast('Nenhuma loja cadastrada.','danger'); return; }

  s('dist-prod-id', prodId);
  document.getElementById('dist-prod-nome').textContent = prodNome;

  const sel = document.getElementById('dist-loja');
  sel.innerHTML = '<option value="">Selecione a loja...</option>';
  snap.forEach(doc => {
    const o = document.createElement('option');
    o.value = doc.id; o.textContent = doc.data().nome || doc.id;
    sel.appendChild(o);
  });

  document.getElementById('m-distribuir').classList.add('open');
}

async function confirmarDistribuicao() {
  const prodId  = g('dist-prod-id');
  const lojaId  = g('dist-loja');
  const qtd     = parseInt(g('dist-qtd'));

  if (!lojaId) { toast('Selecione a loja.','danger'); return; }
  if (!qtd || qtd <= 0) { toast('Informe a quantidade.','danger'); return; }

  const prod = S.catalogo?.find(p => p.id === prodId);
  if (!prod) return;

  load(true);
  try {
    // Verifica se produto já existe nesta loja
    const existing = await db.collection('lojas').doc(lojaId)
      .collection('produtos').where('catalogoId','==',prodId).limit(1).get();

    if (!existing.empty) {
      // Adiciona ao estoque existente
      const docRef = existing.docs[0].ref;
      const qtdAtual = existing.docs[0].data().quantidade || 0;
      await docRef.update({ quantidade: qtdAtual + qtd,
        atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
      toast(`+${qtd} unidades adicionadas ao estoque!`, 'success');
    } else {
      // Cria produto na loja
      await db.collection('lojas').doc(lojaId).collection('produtos').add({
        catalogoId:   prodId,
        nome:         prod.nome,
        marca:        prod.marca,
        modelo:       prod.modelo  || '',
        codigoBarras: prod.codigoBarras || '',
        precoVenda:   prod.precoVenda,
        custo:        prod.custo,
        margem:       prod.margem,
        quantidade:   qtd,
        minimo:       parseInt(g('dist-min')) || 5,
        criadoEm:     firebase.firestore.FieldValue.serverTimestamp()
      });
      toast(`Produto distribuído para a loja!`, 'success');
    }
    closeMod2('m-distribuir');
  } catch (err) { toast('Erro: ' + err.message, 'danger'); }
  finally { load(false); }
}