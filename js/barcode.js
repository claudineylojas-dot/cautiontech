/* ═══════════════════════════════════════════════════
   CelStock — js/barcode.js
   Suporte a leitura de código de barras (pistola/teclado)
═══════════════════════════════════════════════════ */

const BARCODE_SPEED_THRESHOLD = 100;
let _lastKeyTime = 0;

// ════════════════════════════════════════
//  CADASTRO — campo de código de barras
// ════════════════════════════════════════
function onBarcodeInput(el) {
  const now = Date.now();
  const diff = now - _lastKeyTime;
  _lastKeyTime = now;
  if (diff < BARCODE_SPEED_THRESHOLD) {
    el.style.borderColor = 'var(--ac)';
    el.style.background  = '#FFFBEB';
  }
}

function onBarcodeKey(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    buscarPorCodigo();
  }
}

async function buscarPorCodigo() {
  const codigo = g('cat-barcode').trim();
  const statusEl = document.getElementById('barcode-status');
  if (!statusEl) return;
  if (!codigo) { statusEl.textContent = ''; return; }
  statusEl.className = '';
  statusEl.textContent = 'Buscando...';

  try {
    // Busca no catálogo em memória primeiro
    const prod = (S.catalogo||[]).find(p => p.codigoBarras === codigo);
    if (prod) {
      s('cat-editid', prod.id); s('cat-nome', prod.nome); s('cat-marca', prod.marca);
      s('cat-modelo', prod.modelo||''); s('cat-custo', prod.custo);
      s('cat-margem', prod.margem); s('cat-barcode', prod.codigoBarras||'');
      s('cat-obs', prod.observacoes||'');
      calcPrecoVenda();
      statusEl.className   = 'barcode-status-ok';
      statusEl.textContent = `✓ Produto encontrado: ${prod.nome} ${prod.marca}`;
    } else {
      cancelarEdicaoCatalogo();
      s('cat-barcode', codigo);
      statusEl.className   = 'barcode-status-new';
      statusEl.textContent = '🆕 Código não encontrado — preencha os dados para cadastrar';
    }
  } catch (err) {
    statusEl.className   = 'barcode-status-err';
    statusEl.textContent = '✗ Erro: ' + err.message;
  }
}

// ════════════════════════════════════════
//  VENDAS — leitura rápida por código
// ════════════════════════════════════════
let _barcodeVendaBuffer = '';
let _barcodeVendaTimer  = null;

function onBarcodeVendaInput(el) {
  clearTimeout(_barcodeVendaTimer);
  _barcodeVendaTimer = setTimeout(() => {
    const codigo = el.value.trim();
    if (codigo.length >= 4) selecionarProdutoPorCodigo(codigo);
  }, 300);
}

function onBarcodeVendaKey(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    clearTimeout(_barcodeVendaTimer);
    const codigo = event.target.value.trim();
    if (codigo) selecionarProdutoPorCodigo(codigo);
  }
}

/**
 * Busca produto pelo código no estoque da loja selecionada
 * Usa S.produtosLoja (já carregado em memória)
 */
async function selecionarProdutoPorCodigo(codigo) {
  const statusEl = document.getElementById('v-barcode-status');
  if (!statusEl) return;
  statusEl.className   = '';
  statusEl.textContent = 'Buscando...';

  try {
    // Busca em S.produtosLoja (estoque da loja selecionada)
    let produto = (S.produtosLoja||[]).find(p => p.codigoBarras === codigo);

    // Se não achou, tenta pelo catálogo
    if (!produto) {
      const catProd = (S.catalogo||[]).find(p => p.codigoBarras === codigo);
      if (catProd) {
        produto = (S.produtosLoja||[]).find(p => p.catalogoId === catProd.id);
      }
    }

    if (produto) {
      if (produto.quantidade === 0) {
        statusEl.className   = 'barcode-status-err';
        statusEl.textContent = `✗ ${produto.nome} ${produto.marca} — ESGOTADO`;
        return;
      }
      document.getElementById('v-prod').value = produto.id;
      onProdSel();
      document.getElementById('v-barcode').value = '';
      statusEl.className   = 'barcode-status-ok';
      statusEl.textContent = `✓ ${produto.nome} ${produto.marca} — R$ ${fn(produto.precoVenda||produto.valor||0)}`;
      setTimeout(() => document.getElementById('v-qtd').focus(), 100);
    } else {
      statusEl.className   = 'barcode-status-err';
      statusEl.textContent = `✗ Código "${codigo}" não encontrado nesta loja`;
      document.getElementById('v-barcode').value = '';
    }
  } catch (err) {
    statusEl.className   = 'barcode-status-err';
    statusEl.textContent = '✗ Erro: ' + err.message;
  }
}