/* ═══════════════════════════════════════════════════
   CelStock — js/vendas.js
   Registro e histórico de vendas
═══════════════════════════════════════════════════ */

// ── Renderiza página de vendas ───────────────────
function renderVendas() {
  _popularSelectProdutos();
  _renderHistoricoVendas();
}

function _popularSelectProdutos() {
  const sel = document.getElementById('v-prod');
  const cur = sel.value;
  sel.innerHTML = '<option value="">Selecione...</option>';

  S.produtos
    .filter(p => p.quantidade > 0)
    .forEach(p => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = `${p.produto} — ${p.marca} ${p.modelo || ''} (${p.quantidade} un.)`;
      sel.appendChild(o);
    });

  if (cur) sel.value = cur;
}

function _renderHistoricoVendas() {
  const hist   = document.getElementById('v-hist');
  const sorted = S.vendas.slice(0, 20);

  if (!sorted.length) {
    hist.innerHTML = '<div style="padding:20px 0;color:var(--tt);font-size:13px;text-align:center">Nenhuma venda ainda.</div>';
    return;
  }

  hist.innerHTML = sorted.map(v => `
    <div class="hi">
      <div>
        <div class="hprod">${e(v.nomeProduto || '')}</div>
        <div class="hdet">${v.quantidade} un. × R$ ${fn(v.valorUnitario)}</div>
      </div>
      <div>
        <div class="hval">R$ ${fn(v.valorTotal)}</div>
        <div class="hdate">${fmtTs(v.criadoEm)}</div>
      </div>
    </div>`).join('');
}

// ── Ao selecionar produto no select ─────────────
function onProdSel() {
  const pid = document.getElementById('v-prod').value;
  const p   = S.produtos.find(x => x.id === pid);

  if (!p) {
    document.getElementById('v-info').style.display   = 'none';
    document.getElementById('v-twrap').style.display  = 'none';
    document.getElementById('v-resumo').innerHTML =
      '<div style="color:var(--tt);font-size:13px">Selecione um produto.</div>';
    return;
  }

  document.getElementById('v-vunit').textContent = `R$ ${fn(p.valor)}`;
  document.getElementById('v-disp').textContent  = `${p.quantidade} unidades`;
  document.getElementById('v-info').style.display = 'block';
  document.getElementById('v-qtd').max = p.quantidade;
  calcTotal();

  // Resumo histórico do produto
  const vp  = S.vendas.filter(v => v.produtoId === pid);
  const tvd = vp.reduce((a, v) => a + v.quantidade, 0);
  const trc = vp.reduce((a, v) => a + v.valorTotal, 0);

  document.getElementById('v-resumo').innerHTML = `
    <div style="font-size:15px;font-weight:600;color:var(--tp);margin-bottom:4px">${e(p.produto)}</div>
    <div style="font-size:12px;color:var(--ts);margin-bottom:16px">
      ${e(p.marca)}${p.modelo ? ' · ' + e(p.modelo) : ''}
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px">
        <div style="font-size:11px;color:var(--tt);margin-bottom:5px;text-transform:uppercase;letter-spacing:.05em">Total vendido</div>
        <div style="font-size:22px;font-weight:600;font-family:'DM Mono',monospace">${tvd} un.</div>
      </div>
      <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px">
        <div style="font-size:11px;color:var(--tt);margin-bottom:5px;text-transform:uppercase;letter-spacing:.05em">Receita</div>
        <div style="font-size:18px;font-weight:600;font-family:'DM Mono',monospace;color:var(--ac)">R$ ${fn(trc)}</div>
      </div>
    </div>`;
}

// ── Calcula total da venda ───────────────────────
function calcTotal() {
  const pid = document.getElementById('v-prod').value;
  const p   = S.produtos.find(x => x.id === pid);
  const qty = parseInt(document.getElementById('v-qtd').value) || 0;

  if (!p || qty <= 0) {
    document.getElementById('v-twrap').style.display = 'none';
    return;
  }

  document.getElementById('v-tot').textContent     = `R$ ${fn(p.valor * qty)}`;
  document.getElementById('v-twrap').style.display = 'block';
}

// ── Confirmar venda ──────────────────────────────
async function vender() {
  const pid = document.getElementById('v-prod').value;
  const qty = parseInt(document.getElementById('v-qtd').value);
  const p   = S.produtos.find(x => x.id === pid);

  if (!p)            { toast('Selecione um produto.', 'danger'); return; }
  if (!qty || qty<=0){ toast('Informe a quantidade.', 'danger'); return; }
  if (qty > p.quantidade) {
    toast(`Estoque insuficiente. Disponível: ${p.quantidade} un.`, 'danger');
    return;
  }

  load(true);
  try {
    // Transação atômica: baixa estoque + registra venda
    await db.runTransaction(async tx => {
      const pRef = db.collection('produtos').doc(pid);
      const pDoc = await tx.get(pRef);
      const qtdAtual = pDoc.data().quantidade;
      if (qty > qtdAtual) throw new Error('Estoque insuficiente.');

      tx.update(pRef, {
        quantidade:    qtdAtual - qty,
        atualizadoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
      tx.set(db.collection('vendas').doc(), {
        produtoId:    pid,
        nomeProduto:  `${p.produto} ${p.marca}${p.modelo ? ' ' + p.modelo : ''}`,
        quantidade:   qty,
        valorUnitario: p.valor,
        valorTotal:   p.valor * qty,
        criadoEm:     firebase.firestore.FieldValue.serverTimestamp()
      });
    });

    // Feedback visual
    const novaQtd = p.quantidade - qty;
    let tipo = 'success';
    let msg  = `✓ ${qty}× ${p.produto} — R$ ${fn(p.valor * qty)}`;
    if (novaQtd === 0)                { msg += ' · ⚠ ESGOTADO!'; tipo = 'danger'; }
    else if (novaQtd <= (p.minimo||5)){ msg += ` · ⚠ Baixo: ${novaQtd} un.`; tipo = 'warning'; }
    toast(msg, tipo);

    // Reset formulário
    s('v-prod', '');
    s('v-qtd', '1');
    document.getElementById('v-info').style.display   = 'none';
    document.getElementById('v-twrap').style.display  = 'none';
    document.getElementById('v-resumo').innerHTML =
      '<div style="color:var(--tt);font-size:13px">Selecione um produto.</div>';

  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}
