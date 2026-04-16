/* ═══════════════════════════════════════════════════
   CelStock — js/estoque-loja.js
   Estoque e vendas por loja
═══════════════════════════════════════════════════ */

let _estoqueUnsub   = null;
let _lojaEstoqueId  = null; // loja selecionada no estoque

// ════════════════════════════════════════
//  ESTOQUE POR LOJA
// ════════════════════════════════════════

async function initEstoquePage() {
  // Gerente vai direto para a sua loja
  if (isGerente()) {
    _lojaEstoqueId = AUTH.lojaId;
    carregarEstoqueLoja(AUTH.lojaId);
    document.getElementById('est-loja-sel').style.display = 'none';
    return;
  }

  // Dono escolhe a loja
  const sel = document.getElementById('est-loja-sel');
  sel.innerHTML = '<option value="">Todas as lojas</option>';
  const snap = await db.collection('lojas').orderBy('criadoEm','asc').get();
  snap.forEach(doc => {
    const o = document.createElement('option');
    o.value = doc.id; o.textContent = doc.data().nome || doc.id;
    sel.appendChild(o);
  });

  // Se já tinha uma loja selecionada, mantém
  if (_lojaEstoqueId) {
    sel.value = _lojaEstoqueId;
    carregarEstoqueLoja(_lojaEstoqueId);
  } else {
    renderEstoqueGeral();
  }
}

function onLojaEstoqueChange() {
  const lojaId = g('est-loja-sel');
  _lojaEstoqueId = lojaId || null;
  if (lojaId) carregarEstoqueLoja(lojaId);
  else renderEstoqueGeral();
}

// ── Estoque de uma loja específica ───────────────
function carregarEstoqueLoja(lojaId) {
  if (_estoqueUnsub) { _estoqueUnsub(); _estoqueUnsub = null; }

  _estoqueUnsub = db.collection('lojas').doc(lojaId)
    .collection('produtos').orderBy('criadoEm','desc')
    .onSnapshot(snap => {
      S.produtosLoja = snap.docs.map(d=>({id:d.id,...d.data()}));
      renderEstoqueLoja(lojaId);
      updBadge();
    }, err => toast('Erro: '+err.message,'danger'));
}

function renderEstoqueLoja(lojaId) {
  const busca = (g('busca')||'').toLowerCase();
  const fil   = (S.produtosLoja||[]).filter(p =>
    p.nome?.toLowerCase().includes(busca) ||
    p.marca?.toLowerCase().includes(busca) ||
    p.codigoBarras?.includes(busca)
  );

  const baixos = (S.produtosLoja||[]).filter(p=>p.quantidade>0&&p.quantidade<=(p.minimo||5));
  const esg    = (S.produtosLoja||[]).filter(p=>p.quantidade===0);
  const ae     = document.getElementById('est-alert');

  if (esg.length||baixos.length) {
    ae.innerHTML=`<div class="alert aw"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg><span>${esg.length?`${esg.length} esgotado(s)`:''} ${baixos.length?`${baixos.length} com estoque baixo`:''}</span></div>`;
  } else ae.innerHTML='';

  if (!fil.length) {
    document.getElementById('est-wrap').innerHTML=`<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 7l-8-4-8 4m16 0v10l-8 4m0-14L4 17m8-10v14"/></svg><p>Nenhum produto nesta loja.</p></div>`;
    document.getElementById('est-footer').textContent='';
    return;
  }

  const rows = fil.map(p => {
    const badge = p.quantidade===0?'<span class="badge bout">Esgotado</span>':p.quantidade<=(p.minimo||5)?'<span class="badge blow">Baixo</span>':'<span class="badge bok">Normal</span>';
    const qs    = p.quantidade<=(p.minimo||5)?'color:var(--ac);font-weight:600;':'';
    const lucroUn = isDono() ? `<td class="tmono" style="color:#10B981">R$ ${fn((p.precoVenda||0)-(p.custo||0))}</td>` : '';
    const custoCol = isDono() ? `<td class="tmono" style="color:#EF4444">R$ ${fn(p.custo||0)}</td>` : '';
    return `<tr>
      <td><strong>${e(p.nome)}</strong></td>
      <td>${e(p.marca)}</td>
      <td style="color:var(--ts)">${e(p.modelo||'—')}</td>
      ${custoCol}
      <td class="tmono" style="font-weight:600">R$ ${fn(p.precoVenda||p.valor||0)}</td>
      ${lucroUn}
      <td class="tmono" style="${qs}">${p.quantidade}</td>
      <td style="color:var(--tt)">${p.minimo||5}</td>
      <td>${badge}</td>
      <td>
        <div class="tact">
          <button class="bico" onclick="editarEstoqueLoja('${lojaId}','${p.id}')" title="Ajustar estoque">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          ${isDono() ? `
          <button class="btn btn-s bsm" onclick="abrirTransferencia('${lojaId}','${p.id}','${e(p.nome)}')" title="Transferir">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:13px;height:13px"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>
          </button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');

  const custoTh   = isDono() ? '<th>Custo</th>' : '';
  const lucroTh   = isDono() ? '<th>Lucro/un.</th>' : '';

  document.getElementById('est-wrap').innerHTML=`
    <table>
      <thead><tr>
        <th>Produto</th><th>Marca</th><th>Modelo</th>
        ${custoTh}<th>Preço Venda</th>${lucroTh}
        <th>Qtd.</th><th>Mín.</th><th>Status</th><th>Ações</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  document.getElementById('est-footer').textContent=
    `${fil.length} produto(s) · ${fil.reduce((a,p)=>a+p.quantidade,0)} unidades`;
  document.getElementById('est-count').textContent=`· ${(S.produtosLoja||[]).length} no estoque`;
}

// ── Estoque geral — visão do dono ────────────────
async function renderEstoqueGeral() {
  if (_estoqueUnsub) { _estoqueUnsub(); _estoqueUnsub = null; }
  document.getElementById('est-alert').innerHTML='';
  document.getElementById('est-wrap').innerHTML='<div style="padding:20px;color:var(--tt)">Carregando...</div>';

  const lojasSnap = await db.collection('lojas').orderBy('criadoEm','asc').get();
  if (lojasSnap.empty) {
    document.getElementById('est-wrap').innerHTML='<div class="empty"><p>Nenhuma loja cadastrada.</p></div>';
    return;
  }

  let html = '';
  for (const lojaDoc of lojasSnap.docs) {
    const lj = lojaDoc.data();
    const pSnap = await db.collection('lojas').doc(lojaDoc.id).collection('produtos').get();
    const prods = pSnap.docs.map(d=>({id:d.id,...d.data()}));
    const esg   = prods.filter(p=>p.quantidade===0).length;
    const baixo = prods.filter(p=>p.quantidade>0&&p.quantidade<=(p.minimo||5)).length;
    const totalItens = prods.reduce((a,p)=>a+p.quantidade,0);
    const valorTotal = prods.reduce((a,p)=>a+(p.precoVenda||0)*p.quantidade,0);
    const custoTotal = prods.reduce((a,p)=>a+(p.custo||0)*p.quantidade,0);
    const lucroEstoque = valorTotal - custoTotal;

    html += `
      <div class="card" style="margin-bottom:16px">
        <div class="chdr" style="cursor:pointer" onclick="selecionarLojaEstoque('${lojaDoc.id}')">
          <span class="ctit">🏪 ${e(lj.nome||'Loja')}</span>
          <button class="btn btn-s bsm">Ver estoque →</button>
        </div>
        <div class="cbody">
          <div class="rh-mgrid">
            <div class="rh-mc"><div class="rh-ml">Produtos</div><div class="rh-mv">${prods.length}</div></div>
            <div class="rh-mc"><div class="rh-ml">Total itens</div><div class="rh-mv">${totalItens}</div></div>
            <div class="rh-mc"><div class="rh-ml">Valor estoque</div><div class="rh-mv" style="font-size:16px">R$ ${fn(valorTotal)}</div></div>
            <div class="rh-mc"><div class="rh-ml">Lucro potencial</div><div class="rh-mv ok" style="font-size:16px">R$ ${fn(lucroEstoque)}</div></div>
            <div class="rh-mc"><div class="rh-ml">Esgotados</div><div class="rh-mv ${esg>0?'er':''}">${esg}</div></div>
            <div class="rh-mc"><div class="rh-ml">Estoque baixo</div><div class="rh-mv ${baixo>0?'wa':''}">${baixo}</div></div>
          </div>
        </div>
      </div>`;
  }
  document.getElementById('est-wrap').innerHTML = html;
  document.getElementById('est-footer').textContent = `${lojasSnap.size} loja(s)`;
  document.getElementById('est-count').textContent = '';
}

function selecionarLojaEstoque(lojaId) {
  document.getElementById('est-loja-sel').value = lojaId;
  _lojaEstoqueId = lojaId;
  carregarEstoqueLoja(lojaId);
}

// ── Editar quantidade no estoque ─────────────────
async function editarEstoqueLoja(lojaId, prodId) {
  const prod = (S.produtosLoja||[]).find(p=>p.id===prodId);
  if (!prod) return;
  const novaQtd = prompt(`Ajustar estoque de "${prod.nome}"\nQuantidade atual: ${prod.quantidade}\nNova quantidade:`, prod.quantidade);
  if (novaQtd===null||novaQtd==='') return;
  const qtd = parseInt(novaQtd);
  if (isNaN(qtd)||qtd<0) { toast('Quantidade inválida.','danger'); return; }
  load(true);
  try {
    await db.collection('lojas').doc(lojaId).collection('produtos').doc(prodId)
      .update({ quantidade:qtd, atualizadoEm:firebase.firestore.FieldValue.serverTimestamp() });
    toast('Estoque atualizado!','success');
  } catch(err){ toast('Erro: '+err.message,'danger'); }
  finally { load(false); }
}

// ── Transferência entre lojas ────────────────────
async function abrirTransferencia(lojaOrigemId, prodId, prodNome) {
  const snap = await db.collection('lojas').orderBy('criadoEm','asc').get();
  const sel  = document.getElementById('transf-destino');
  sel.innerHTML = '<option value="">Selecione destino...</option>';
  snap.forEach(doc => {
    if (doc.id === lojaOrigemId) return; // pula a origem
    const o = document.createElement('option');
    o.value = doc.id; o.textContent = doc.data().nome||doc.id;
    sel.appendChild(o);
  });
  s('transf-origem', lojaOrigemId);
  s('transf-prod', prodId);
  document.getElementById('transf-nome').textContent = prodNome;
  document.getElementById('m-transferencia').classList.add('open');
}

async function confirmarTransferencia() {
  const origemId = g('transf-origem');
  const destId   = g('transf-destino');
  const prodId   = g('transf-prod');
  const qtd      = parseInt(g('transf-qtd'));

  if (!destId)        { toast('Selecione a loja destino.','danger'); return; }
  if (!qtd||qtd<=0)   { toast('Informe a quantidade.','danger'); return; }

  load(true);
  try {
    await db.runTransaction(async tx => {
      const origemRef = db.collection('lojas').doc(origemId).collection('produtos').doc(prodId);
      const origemDoc = await tx.get(origemRef);
      const qtdAtual  = origemDoc.data().quantidade;
      if (qtd > qtdAtual) throw new Error(`Estoque insuficiente. Disponível: ${qtdAtual}`);

      // Baixa na origem
      tx.update(origemRef, { quantidade: qtdAtual - qtd, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });

      // Verifica se produto já existe no destino
      const destSnap = await db.collection('lojas').doc(destId)
        .collection('produtos').where('catalogoId','==',origemDoc.data().catalogoId).limit(1).get();

      if (!destSnap.empty) {
        const destRef  = destSnap.docs[0].ref;
        const qtdDest  = destSnap.docs[0].data().quantidade||0;
        tx.update(destRef, { quantidade: qtdDest + qtd, atualizadoEm: firebase.firestore.FieldValue.serverTimestamp() });
      } else {
        const novoProd = { ...origemDoc.data(), quantidade: qtd, criadoEm: firebase.firestore.FieldValue.serverTimestamp() };
        tx.set(db.collection('lojas').doc(destId).collection('produtos').doc(), novoProd);
      }
    });
    closeMod2('m-transferencia');
    toast('Transferência realizada!','success');
  } catch(err){ toast('Erro: '+err.message,'danger'); }
  finally { load(false); }
}
