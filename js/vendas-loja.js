/* ═══════════════════════════════════════════════════
   CelStock — js/vendas-loja.js
   Vendas por loja com cálculo de lucro
═══════════════════════════════════════════════════ */

let _vendasUnsub  = null;
let _lojaVendasId = null;

// ── Inicializa página de vendas ──────────────────
async function initVendasPage() {
  // Gerente vai direto para a sua loja
  if (isGerente()) {
    _lojaVendasId = AUTH.lojaId;
    await _carregarProdutosLoja(AUTH.lojaId);
    document.getElementById('v-loja-sel').style.display = 'none';
    iniciarListenerVendas(AUTH.lojaId);
    return;
  }

  // Dono escolhe a loja
  const sel = document.getElementById('v-loja-sel');
  sel.innerHTML = '<option value="">Selecione a loja...</option>';
  const snap = await db.collection('lojas').orderBy('criadoEm','asc').get();
  snap.forEach(doc => {
    const o = document.createElement('option');
    o.value = doc.id; o.textContent = doc.data().nome||doc.id;
    sel.appendChild(o);
  });

  if (_lojaVendasId) { sel.value = _lojaVendasId; onLojaVendasChange(); }
}

async function onLojaVendasChange() {
  const lojaId = g('v-loja-sel');
  _lojaVendasId = lojaId || null;
  if (!lojaId) { S.produtosLoja=[]; renderVendasForm(); return; }
  await _carregarProdutosLoja(lojaId);
  iniciarListenerVendas(lojaId);
}

async function _carregarProdutosLoja(lojaId) {
  const snap = await db.collection('lojas').doc(lojaId).collection('produtos').get();
  S.produtosLoja = snap.docs.map(d=>({id:d.id,...d.data()}));
  renderVendasForm();
}

function iniciarListenerVendas(lojaId) {
  if (_vendasUnsub) { _vendasUnsub(); _vendasUnsub=null; }
  _vendasUnsub = db.collection('lojas').doc(lojaId)
    .collection('vendas').orderBy('criadoEm','desc').limit(50)
    .onSnapshot(snap=>{
      S.vendasLoja = snap.docs.map(d=>({id:d.id,...d.data()}));
      renderHistoricoVendasLoja();
    });
}

// ── Renderiza formulário de venda ────────────────
function renderVendasForm() {
  const sel = document.getElementById('v-prod');
  const cur = sel.value;
  sel.innerHTML = '<option value="">Selecione...</option>';
  (S.produtosLoja||[]).filter(p=>p.quantidade>0).forEach(p=>{
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = `${p.nome} — ${p.marca} ${p.modelo||''} (${p.quantidade} un.)`;
    sel.appendChild(o);
  });
  if (cur) sel.value = cur;
}

// ── Produto selecionado na venda ─────────────────
function onProdSel() {
  const pid = document.getElementById('v-prod').value;
  const p   = (S.produtosLoja||[]).find(x=>x.id===pid);
  if (!p) {
    document.getElementById('v-info').style.display='none';
    document.getElementById('v-twrap').style.display='none';
    document.getElementById('v-resumo').innerHTML='<div style="color:var(--tt);font-size:13px">Selecione um produto.</div>';
    return;
  }
  document.getElementById('v-vunit').textContent=`R$ ${fn(p.precoVenda||p.valor||0)}`;
  document.getElementById('v-disp').textContent=`${p.quantidade} unidades`;
  document.getElementById('v-info').style.display='block';
  document.getElementById('v-qtd').max=p.quantidade;
  calcTotal();

  // Resumo do produto
  const vp  = (S.vendasLoja||[]).filter(v=>v.produtoId===pid);
  const tvd = vp.reduce((a,v)=>a+v.quantidade,0);
  const trc = vp.reduce((a,v)=>a+v.valorTotal,0);
  const tlc = vp.reduce((a,v)=>a+(v.lucro||0),0);
  const lucroUn = isDono() ? `
    <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px">
      <div style="font-size:11px;color:var(--tt);margin-bottom:5px;text-transform:uppercase;letter-spacing:.05em">Lucro total</div>
      <div style="font-size:18px;font-weight:600;font-family:'DM Mono',monospace;color:#10B981">R$ ${fn(tlc)}</div>
    </div>` : '';

  document.getElementById('v-resumo').innerHTML=`
    <div style="font-size:15px;font-weight:600;color:var(--tp);margin-bottom:4px">${e(p.nome)}</div>
    <div style="font-size:12px;color:var(--ts);margin-bottom:16px">${e(p.marca)}${p.modelo?' · '+e(p.modelo):''}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px">
        <div style="font-size:11px;color:var(--tt);margin-bottom:5px;text-transform:uppercase;letter-spacing:.05em">Total vendido</div>
        <div style="font-size:22px;font-weight:600;font-family:'DM Mono',monospace">${tvd} un.</div>
      </div>
      <div style="background:var(--cbg);border-radius:var(--rmd);padding:14px">
        <div style="font-size:11px;color:var(--tt);margin-bottom:5px;text-transform:uppercase;letter-spacing:.05em">Receita</div>
        <div style="font-size:18px;font-weight:600;font-family:'DM Mono',monospace;color:var(--ac)">R$ ${fn(trc)}</div>
      </div>
      ${lucroUn}
    </div>`;
}

function calcTotal() {
  const pid = document.getElementById('v-prod').value;
  const p   = (S.produtosLoja||[]).find(x=>x.id===pid);
  const qty = parseInt(document.getElementById('v-qtd').value)||0;
  if (!p||qty<=0){ document.getElementById('v-twrap').style.display='none'; return; }
  document.getElementById('v-tot').textContent=`R$ ${fn((p.precoVenda||p.valor||0)*qty)}`;
  document.getElementById('v-twrap').style.display='block';
}

// ── Confirmar venda ──────────────────────────────
async function vender() {
  if (!_lojaVendasId) { toast('Selecione a loja.','danger'); return; }
  const pid = document.getElementById('v-prod').value;
  const qty = parseInt(document.getElementById('v-qtd').value);
  const p   = (S.produtosLoja||[]).find(x=>x.id===pid);
  if (!p)             { toast('Selecione um produto.','danger'); return; }
  if (!qty||qty<=0)   { toast('Informe a quantidade.','danger'); return; }
  if (qty>p.quantidade){ toast(`Estoque insuficiente. Disponível: ${p.quantidade}un.`,'danger'); return; }

  load(true);
  try {
    const precoVenda = p.precoVenda || p.valor || 0;
    const custo      = p.custo || 0;
    const lucroUn    = precoVenda - custo;

    await db.runTransaction(async tx => {
      const pRef = db.collection('lojas').doc(_lojaVendasId).collection('produtos').doc(pid);
      const pDoc = await tx.get(pRef);
      const qtdAtual = pDoc.data().quantidade;
      if (qty>qtdAtual) throw new Error('Estoque insuficiente.');
      tx.update(pRef,{quantidade:qtdAtual-qty,atualizadoEm:firebase.firestore.FieldValue.serverTimestamp()});
      tx.set(db.collection('lojas').doc(_lojaVendasId).collection('vendas').doc(),{
        produtoId:    pid,
        catalogoId:   p.catalogoId||'',
        nomeProduto:  `${p.nome} ${p.marca}${p.modelo?' '+p.modelo:''}`,
        quantidade:   qty,
        valorUnitario: precoVenda,
        valorTotal:   precoVenda*qty,
        custo:        custo*qty,
        lucro:        lucroUn*qty,
        margemReal:   custo>0 ? ((lucroUn/custo)*100).toFixed(1) : 0,
        lojaId:       _lojaVendasId,
        criadoEm:     firebase.firestore.FieldValue.serverTimestamp()
      });
    });

    const novaQtd = p.quantidade-qty;
    let tipo='success', msg=`✓ ${qty}× ${p.nome} — R$ ${fn(precoVenda*qty)}`;
    if (novaQtd===0)              { msg+=' · ⚠ ESGOTADO!'; tipo='danger'; }
    else if(novaQtd<=(p.minimo||5)){ msg+=` · ⚠ Baixo: ${novaQtd}un.`; tipo='warning'; }
    toast(msg,tipo);

    s('v-prod',''); s('v-qtd','1');
    document.getElementById('v-info').style.display='none';
    document.getElementById('v-twrap').style.display='none';
    document.getElementById('v-resumo').innerHTML='<div style="color:var(--tt);font-size:13px">Selecione um produto.</div>';
    // Recarrega produtos da loja
    await _carregarProdutosLoja(_lojaVendasId);
  } catch(err){ toast('Erro: '+err.message,'danger'); }
  finally{ load(false); }
}

// ── Histórico de vendas ──────────────────────────
function renderHistoricoVendasLoja() {
  const hist = document.getElementById('v-hist');
  const vendas = S.vendasLoja||[];
  if (!vendas.length){
    hist.innerHTML='<div style="padding:20px 0;color:var(--tt);font-size:13px;text-align:center">Nenhuma venda ainda.</div>';
    return;
  }
  const lucroCol = isDono() ? (v=>`<div style="font-size:11px;color:#10B981">Lucro: R$ ${fn(v.lucro||0)}</div>`) : ()=>'';
  hist.innerHTML=vendas.slice(0,20).map(v=>{
    const nfceBtn = v.nfce_status === 'autorizado'
      ? `<a href="${v.nfce_url_danfe}" target="_blank" style="font-size:11px;color:var(--ac)">📄 Ver NFC-e</a>`
      : `<button onclick="abrirModalNFCe('${v.id}')" style="font-size:11px;color:var(--sti);background:none;border:none;cursor:pointer;padding:0">🧾 Emitir NFC-e</button>`;
    return `
    <div class="hi">
      <div>
        <div class="hprod">${e(v.nomeProduto||'')}</div>
        <div class="hdet">${v.quantidade} un. × R$ ${fn(v.valorUnitario)}</div>
        ${lucroCol(v)}
        <div style="margin-top:4px">${nfceBtn}</div>
      </div>
      <div>
        <div class="hval">R$ ${fn(v.valorTotal)}</div>
        <div class="hdate">${fmtTs(v.criadoEm)}</div>
      </div>
    </div>`;
  }).join('');
}