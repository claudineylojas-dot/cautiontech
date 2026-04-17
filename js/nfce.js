/* ═══════════════════════════════════════════════════
   CelStock — js/nfce.js
   Emissão de NFC-e via Focus NF-e API
═══════════════════════════════════════════════════ */

// ── Configurações Focus NF-e ─────────────────────
const NFCE_CONFIG = {
  token_homologacao: '4kfkPJB7id9ZJ2VW0XzZtmM9vTx41AhL',
  token_producao:    'lAp0V9xFIxcVO1MuShfjLhg1BopuhBxv',
  ambiente:          'homologacao',
  cnpj_emitente:     '37007717000841',
  csc:               '6ac7ab5e-4590-4777-b8b9-5c20c22eb88d',
  id_csc:            '000001',
  emitente: {
    nome:                'CAUTION TECH ASSISTENCIA TECNICA LTDA',
    fantasia:            'Caution Tech',
    cnpj:                '37007717000841',
    inscricao_estadual:  '157300741115',
    inscricao_municipal: '5BU6420',
    endereco: {
      logradouro:       'Avenida Piracema',
      numero:           '669',
      complemento:      'Loja 4 Galeria Carrefour',
      bairro:           'Tambore',
      municipio:        'Barueri',
      uf:               'SP',
      cep:              '06460030',
      codigo_municipio: '3505708'
    },
    regime_tributario: 1 // Simples Nacional
  }
};

// ── Token ativo ──────────────────────────────────
function _getToken() {
  return NFCE_CONFIG.ambiente === 'producao'
    ? NFCE_CONFIG.token_producao
    : NFCE_CONFIG.token_homologacao;
}

// ── URL base da API ──────────────────────────────
function _getBaseUrl() {
  return NFCE_CONFIG.ambiente === 'producao'
    ? 'https://api.focusnfe.com.br'
    : 'https://homologacao.focusnfe.com.br';
}

// ── URL do proxy Netlify ─────────────────────────
// Em produção usa o proxy, em desenvolvimento usa direto
function _getProxyUrl() {
  const isLocal = window.location.hostname === '127.0.0.1' ||
                  window.location.hostname === 'localhost';
  if (isLocal) {
    // Local: tenta direto (pode dar CORS, use Netlify para testar)
    return null;
  }
  // Netlify: usa a function de proxy
  return '/.netlify/functions/nfce-proxy';
}

// ── Faz requisição via proxy ou direto ───────────
async function _apiRequest(url, method = 'POST', body = null) {
  const proxyUrl = _getProxyUrl();

  if (proxyUrl) {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: _getToken(), url, method, body })
    });

    const text = await res.text();
    if (!text || text.trim() === '') {
      return { status: 500, data: { error: 'Resposta vazia do proxy' } };
    }
    try {
      const parsed = JSON.parse(text);
      if (parsed.status && parsed.data !== undefined) {
        return { status: parsed.status, data: parsed.data };
      }
      return { status: res.status, data: parsed };
    } catch (e) {
      console.error('Resposta inválida:', text);
      return { status: 500, data: { error: 'Resposta inválida', raw: text } };
    }
  } else {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type':  'application/json',
        'Authorization': 'Basic ' + btoa(_getToken() + ':')
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : {} };
  }
}

// ════════════════════════════════════════
//  ABRIR MODAL DE EMISSÃO
// ════════════════════════════════════════
function abrirModalNFCe(vendaId) {
  // Busca os dados da venda
  const venda = (S.vendasLoja || []).find(v => v.id === vendaId);
  if (!venda) { toast('Venda não encontrada.', 'danger'); return; }

  s('nfce-venda-id',   vendaId);
  s('nfce-cpf',        '');
  s('nfce-nome',       '');
  s('nfce-email',      '');
  s('nfce-forma-pag',  '01'); // dinheiro padrão

  // Mostra resumo da venda
  document.getElementById('nfce-resumo').innerHTML = `
    <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:600;color:var(--tp);margin-bottom:8px">${e(venda.nomeProduto||'')}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
        <div><div style="font-size:11px;color:var(--tt)">Qtd.</div><div style="font-weight:600">${venda.quantidade}</div></div>
        <div><div style="font-size:11px;color:var(--tt)">Unit.</div><div style="font-weight:600">R$ ${fn(venda.valorUnitario)}</div></div>
        <div><div style="font-size:11px;color:var(--tt)">Total</div><div style="font-weight:600;color:var(--ac)">R$ ${fn(venda.valorTotal)}</div></div>
      </div>
    </div>`;

  // Atualiza aviso de ambiente dinamicamente
  const avisoEl = document.getElementById('nfce-aviso-ambiente');
  if (avisoEl) {
    if (NFCE_CONFIG.ambiente === 'producao') {
      avisoEl.style.background = 'var(--sg)';
      avisoEl.innerHTML = '✅ Ambiente: <strong>Produção</strong> — as notas têm validade fiscal real.';
    } else {
      avisoEl.style.background = 'var(--cbg)';
      avisoEl.innerHTML = '⚠️ Ambiente: <strong>Homologação (testes)</strong> — as notas não têm validade fiscal.';
    }
  }

  document.getElementById('m-nfce').classList.add('open');
}

// ════════════════════════════════════════
//  EMITIR NFC-e
// ════════════════════════════════════════
async function emitirNFCe() {
  const vendaId  = g('nfce-venda-id');
  const cpf      = g('nfce-cpf').replace(/\D/g, '');
  const nome     = g('nfce-nome').trim();
  const email    = g('nfce-email').trim();
  const formaPag = g('nfce-forma-pag');
  const venda    = (S.vendasLoja || []).find(v => v.id === vendaId);

  if (!venda) { toast('Venda não encontrada.', 'danger'); return; }

  load(true);
  document.getElementById('nfce-status').textContent = 'Enviando para SEFAZ...';
  document.getElementById('nfce-status').style.color = 'var(--ts)';

  try {
    // Gera referência única
    const ref = `nfce_${Date.now()}`;
    const payload = _montarPayload(venda, cpf, nome, email, formaPag, ref);

    // Envia via proxy Netlify
    const response = await _apiRequest(
      `${_getBaseUrl()}/v2/nfce?ref=${ref}`,
      'POST',
      payload
    );

    if (response.status === 201 || response.status === 200) {
      await _aguardarNFCe(ref, vendaId);
    } else {
      throw new Error(response.data?.mensagem || response.data?.erros?.[0]?.mensagem || 'Erro ao emitir NFC-e');
    }

  } catch (err) {
    document.getElementById('nfce-status').textContent = '✗ Erro: ' + err.message;
    document.getElementById('nfce-status').style.color = '#EF4444';
    toast('Erro ao emitir NFC-e: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Aguarda processamento da NFC-e ───────────────
async function _aguardarNFCe(ref, vendaId) {
  let tentativas = 0;
  const maxTentativas = 10;

  while (tentativas < maxTentativas) {
    await _sleep(2000);
    tentativas++;

    const response = await _apiRequest(
      `${_getBaseUrl()}/v2/nfce/${ref}`,
      'GET'
    );
    const data = response.data;

    document.getElementById('nfce-status').textContent =
      `Aguardando SEFAZ... (${tentativas}/${maxTentativas})`;

    if (data.status === 'autorizado') {
      // NFC-e autorizada!
      await _nfceAutorizada(data, vendaId, ref);
      return;
    } else if (data.status === 'erro_autorizacao' || data.status === 'cancelado') {
      throw new Error(data.mensagem_sefaz || 'NFC-e rejeitada pela SEFAZ');
    }
  }
  throw new Error('Tempo esgotado aguardando SEFAZ. Verifique o painel Focus NF-e.');
}

// ── NFC-e autorizada ─────────────────────────────
async function _nfceAutorizada(data, vendaId, ref) {
  // Salva dados da nota no Firestore
  if (_lojaVendasId && vendaId) {
    await db.collection('lojas').doc(_lojaVendasId)
      .collection('vendas').doc(vendaId)
      .update({
        nfce_ref:    ref,
        nfce_chave:  data.chave_nfe,
        nfce_numero: data.numero,
        nfce_status: 'autorizado',
        nfce_url_danfe: data.caminho_danfe_nfce,
        nfce_emitidoEm: firebase.firestore.FieldValue.serverTimestamp()
      });
  }

  document.getElementById('nfce-status').textContent = '✓ NFC-e autorizada!';
  document.getElementById('nfce-status').style.color = '#10B981';

  // Mostra botões de ação
  document.getElementById('nfce-acoes').innerHTML = `
    <a href="${data.caminho_danfe_nfce}" target="_blank" class="btn btn-p">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
      Imprimir DANFE
    </a>
    <button class="btn btn-s" onclick="closeMod2('m-nfce')">Fechar</button>`;

  toast('NFC-e emitida com sucesso! 🎉', 'success');
}

// ── Monta payload da NFC-e ───────────────────────
function _montarPayload(venda, cpf, nome, email, formaPag, ref) {
  const emitente = NFCE_CONFIG.emitente;

  // Produto da venda — busca no catálogo para pegar NCM
  const prod = (S.produtosLoja || []).find(p => p.id === venda.produtoId) || {};

  const item = {
    numero_item:              '1',
    codigo_produto:           venda.produtoId || '001',
    descricao:                venda.nomeProduto || 'Produto',
    codigo_ncm:               prod.ncm || '84713012', // NCM padrão de eletrônicos
    cfop:                     '5102', // venda dentro do estado
    unidade_comercial:        'UN',
    quantidade_comercial:     String(venda.quantidade),
    valor_unitario_comercial: venda.valorUnitario.toFixed(2),
    valor_bruto:              venda.valorTotal.toFixed(2),
    unidade_tributavel:       'UN',
    quantidade_tributavel:    String(venda.quantidade),
    valor_unitario_tributavel: venda.valorUnitario.toFixed(2),
    codigo_barras_comercial:  prod.codigoBarras || 'SEM GTIN',
    // Simples Nacional — CSOSN 400
    csosn:                    '400',
    valor_total_tributos:     '0.00'
  };

  const formasPagamento = {
    '01': 'dinheiro',
    '03': 'cartao_credito',
    '04': 'cartao_debito',
    '05': 'credito_loja',
    '15': 'boleto',
    '99': 'outros'
  };

  const payload = {
    natureza_operacao:   'VENDA AO CONSUMIDOR',
    forma_pagamento:      formasPagamento[formaPag] || 'dinheiro',
    valor_pago:           venda.valorTotal.toFixed(2),
    emitente: {
      cnpj:                emitente.cnpj,
      nome:                emitente.nome,
      nome_fantasia:       emitente.fantasia,
      inscricao_estadual:  emitente.inscricao_estadual,
      inscricao_municipal: emitente.inscricao_municipal,
      regime_tributario:   emitente.regime_tributario,
      logradouro:          emitente.endereco.logradouro,
      numero:              emitente.endereco.numero,
      complemento:         emitente.endereco.complemento,
      bairro:              emitente.endereco.bairro,
      municipio:           emitente.endereco.municipio,
      codigo_municipio:    emitente.endereco.codigo_municipio,
      uf:                  emitente.endereco.uf,
      cep:                 emitente.endereco.cep,
      telefone:            '1133268819'
    },
    items: [item],
    // CSC para QR Code da NFC-e
    csc_token: NFCE_CONFIG.csc,
    csc_id:    NFCE_CONFIG.id_csc
  };

  // Adiciona dados do consumidor se informado
  if (cpf && cpf.length === 11) {
    payload.consumidor_cpf  = cpf;
    payload.consumidor_nome = nome || 'Consumidor';
    if (email) payload.consumidor_email = email;
  }

  return payload;
}

// ── Cancelar NFC-e ───────────────────────────────
async function cancelarNFCe(ref, justificativa) {
  if (!justificativa || justificativa.length < 15) {
    toast('Justificativa deve ter pelo menos 15 caracteres.', 'danger');
    return;
  }
  load(true);
  try {
    const response = await fetch(
      `${_getBaseUrl()}/v2/nfce/${ref}`,
      {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Basic ' + btoa(_getToken() + ':')
        },
        body: JSON.stringify({ justificativa })
      }
    );
    const data = await response.json();
    if (data.status === 'cancelado') {
      toast('NFC-e cancelada!', 'success');
    } else {
      throw new Error(data.mensagem || 'Erro ao cancelar');
    }
  } catch (err) {
    toast('Erro: ' + err.message, 'danger');
  } finally {
    load(false);
  }
}

// ── Helper sleep ─────────────────────────────────
function _sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
