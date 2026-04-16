/* ═══════════════════════════════════════════════════
   CelStock — js/dashboard.js
   Dashboard consolidado (dono) e por loja (gerente)
═══════════════════════════════════════════════════ */

let cTop=null, cDias=null;

async function renderDash() {
  if (typeof isGerente === 'function' && isGerente()) {
    await renderDashGerente();
  } else {
    await renderDashDono();
  }
}

// ════════════════════════════════════════
//  DASHBOARD DO DONO — consolidado
// ════════════════════════════════════════
async function renderDashDono() {
  const snap = await db.collection('lojas').get();
  if (snap.empty) { _renderDashVazio(); return; }

  let totalVendas=0, totalReceita=0, totalLucro=0, totalProdutos=0;
  const porLoja = [];

  for (const lojaDoc of snap.docs) {
    const lj     = { id: lojaDoc.id, ...lojaDoc.data() };
    const vSnap  = await db.collection('lojas').doc(lojaDoc.id).collection('vendas').get();
    const pSnap  = await db.collection('lojas').doc(lojaDoc.id).collection('produtos').get();
    const vendas = vSnap.docs.map(d=>d.data());
    const prods  = pSnap.docs.map(d=>d.data());
    const receita = vendas.reduce((a,v)=>a+v.valorTotal,0);
    const lucro   = vendas.reduce((a,v)=>a+(v.lucro||0),0);
    totalVendas   += vendas.length;
    totalReceita  += receita;
    totalLucro    += lucro;
    totalProdutos += prods.length;
    porLoja.push({ nome: lj.nome||'Loja', receita, lucro, qtdVendas: vendas.length, prods: prods.length });
  }

  const margem = totalReceita > 0 ? ((totalLucro/totalReceita)*100).toFixed(1) : 0;

  document.getElementById('m-vendas').textContent  = totalVendas;
  document.getElementById('m-itens').textContent   = 'em todas as lojas';
  document.getElementById('m-receita').textContent = 'R$ '+fn(totalReceita);
  document.getElementById('m-prods').textContent   = totalProdutos;
  document.getElementById('m-esg').textContent     = snap.size+' loja(s)';
  document.getElementById('m-ticket').textContent  = 'R$ '+fn(totalLucro);

  // Alerta estoque crítico
  const da = document.getElementById('dash-alert');
  da.innerHTML = `
    <div class="alert ai" style="margin-bottom:16px">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>
      <span>Margem média: <strong>${margem}%</strong> · Lucro total: <strong>R$ ${fn(totalLucro)}</strong></span>
    </div>`;

  // Gráfico por loja
  if (cTop)  { cTop.destroy();  cTop=null;  }
  if (cDias) { cDias.destroy(); cDias=null; }

  const gc='rgba(100,116,139,.12)',tc='#94A3B8',am='#F59E0B',amb='rgba(245,158,11,.12)';

  if (porLoja.length) {
    cTop = new Chart(document.getElementById('ct'),{
      type:'bar',
      data:{
        labels: porLoja.map(l=>l.nome.length>16?l.nome.substring(0,16)+'…':l.nome),
        datasets:[
          {label:'Receita',data:porLoja.map(l=>+l.receita.toFixed(2)),backgroundColor:am,borderRadius:4},
          {label:'Lucro', data:porLoja.map(l=>+l.lucro.toFixed(2)),  backgroundColor:'#10B981',borderRadius:4}
        ]
      },
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:tc,font:{size:11}}}},scales:{x:{grid:{color:gc},ticks:{color:tc,font:{size:10}}},y:{grid:{color:gc},ticks:{color:tc,font:{size:10},callback:v=>'R$'+v.toFixed(0)},beginAtZero:true}}}
    });
  }

  // Gráfico receita 7 dias — busca todas as lojas
  const dm={};
  for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);dm[d.toISOString().split('T')[0]]=0;}
  for (const lojaDoc of snap.docs) {
    const vSnap=await db.collection('lojas').doc(lojaDoc.id).collection('vendas').get();
    vSnap.docs.forEach(d=>{const v=d.data();if(v.criadoEm){const dk=v.criadoEm.toDate?.()?.toISOString()?.split('T')[0];if(dk&&dm[dk]!==undefined)dm[dk]+=v.valorTotal;}});
  }
  cDias=new Chart(document.getElementById('cd'),{type:'line',data:{labels:Object.keys(dm).map(d=>{const[,m,dd]=d.split('-');return`${dd}/${m}`;}),datasets:[{data:Object.values(dm).map(v=>+v.toFixed(2)),borderColor:am,backgroundColor:amb,fill:true,tension:.4,pointRadius:5,pointBackgroundColor:am,pointBorderColor:'#fff',pointBorderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{color:gc},ticks:{color:tc,font:{size:11}}},y:{grid:{color:gc},ticks:{color:tc,font:{size:11},callback:v=>'R$'+v.toFixed(0)},beginAtZero:true}}}});

  // Tabela por loja
  document.getElementById('dash-hist').innerHTML = porLoja.length ? `
    <div class="twrap"><table>
      <thead><tr><th>Loja</th><th>Vendas</th><th>Receita</th><th>Lucro</th><th>Margem</th></tr></thead>
      <tbody>${porLoja.sort((a,b)=>b.receita-a.receita).map(l=>`
        <tr>
          <td><strong>${e(l.nome)}</strong></td>
          <td class="tmono">${l.qtdVendas}</td>
          <td class="tmono">R$ ${fn(l.receita)}</td>
          <td class="tmono" style="color:#10B981">R$ ${fn(l.lucro)}</td>
          <td class="tmono" style="color:var(--ac)">${l.receita>0?((l.lucro/l.receita)*100).toFixed(1):0}%</td>
        </tr>`).join('')}
      </tbody>
    </table></div>` : '<div style="color:var(--tt);font-size:13px;text-align:center;padding:20px">Nenhuma venda ainda.</div>';
}

// ════════════════════════════════════════
//  DASHBOARD DO GERENTE — sua loja
// ════════════════════════════════════════
async function renderDashGerente() {
  const lojaId = AUTH.lojaId;
  if (!lojaId) return;

  const vSnap = await db.collection('lojas').doc(lojaId).collection('vendas').orderBy('criadoEm','desc').limit(50).get();
  const pSnap = await db.collection('lojas').doc(lojaId).collection('produtos').get();
  const vendas = vSnap.docs.map(d=>d.data());
  const prods  = pSnap.docs.map(d=>d.data());

  const receita  = vendas.reduce((a,v)=>a+v.valorTotal,0);
  const esg      = prods.filter(p=>p.quantidade===0).length;
  const baixos   = prods.filter(p=>p.quantidade>0&&p.quantidade<=(p.minimo||5)).length;

  document.getElementById('m-vendas').textContent  = vendas.length;
  document.getElementById('m-itens').textContent   = 'vendas na sua loja';
  document.getElementById('m-receita').textContent = 'R$ '+fn(receita);
  document.getElementById('m-prods').textContent   = prods.length;
  document.getElementById('m-esg').textContent     = esg+' esgotado(s)';
  document.getElementById('m-ticket').textContent  = vendas.length?'R$ '+fn(receita/vendas.length):'R$ 0,00';

  const da=document.getElementById('dash-alert');
  if(esg||baixos) da.innerHTML=`<div class="alert aw"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg><span>${esg?esg+' esgotado(s) ':''} ${baixos?baixos+' com estoque baixo':''}</span></div>`;
  else da.innerHTML='';

  if(cTop){cTop.destroy();cTop=null;} if(cDias){cDias.destroy();cDias=null;}
  const gc='rgba(100,116,139,.12)',tc='#94A3B8',am='#F59E0B',amb='rgba(245,158,11,.12)';
  const byP={};vendas.forEach(v=>{byP[v.nomeProduto]=(byP[v.nomeProduto]||0)+v.valorTotal;});
  const top=Object.entries(byP).sort((a,b)=>b[1]-a[1]).slice(0,5);
  if(top.length) cTop=new Chart(document.getElementById('ct'),{type:'bar',data:{labels:top.map(([n])=>n.length>20?n.substring(0,20)+'…':n),datasets:[{data:top.map(([,v])=>+v.toFixed(2)),backgroundColor:am,borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{color:gc},ticks:{color:tc,font:{size:10},maxRotation:30}},y:{grid:{color:gc},ticks:{color:tc,font:{size:10},callback:v=>'R$'+v.toFixed(0)},beginAtZero:true}}}});

  const dm={};for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);dm[d.toISOString().split('T')[0]]=0;}
  vendas.forEach(v=>{if(v.criadoEm){const d=v.criadoEm.toDate?.()?.toISOString()?.split('T')[0];if(d&&dm[d]!==undefined)dm[d]+=v.valorTotal;}});
  cDias=new Chart(document.getElementById('cd'),{type:'line',data:{labels:Object.keys(dm).map(d=>{const[,m,dd]=d.split('-');return`${dd}/${m}`;}),datasets:[{data:Object.values(dm).map(v=>+v.toFixed(2)),borderColor:am,backgroundColor:amb,fill:true,tension:.4,pointRadius:5,pointBackgroundColor:am,pointBorderColor:'#fff',pointBorderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{color:gc},ticks:{color:tc,font:{size:11}}},y:{grid:{color:gc},ticks:{color:tc,font:{size:11},callback:v=>'R$'+v.toFixed(0)},beginAtZero:true}}}});

  document.getElementById('dash-hist').innerHTML=vendas.slice(0,10).length?vendas.slice(0,10).map(v=>`<div class="hi"><div><div class="hprod">${e(v.nomeProduto||'')}</div><div class="hdet">${v.quantidade} un. × R$ ${fn(v.valorUnitario)}</div></div><div><div class="hval">R$ ${fn(v.valorTotal)}</div><div class="hdate">${fmtTs(v.criadoEm)}</div></div></div>`).join(''):'<div style="color:var(--tt);font-size:13px;text-align:center;padding:20px">Nenhuma venda ainda.</div>';
}

function _renderDashVazio() {
  document.getElementById('m-vendas').textContent='0';document.getElementById('m-receita').textContent='R$ 0,00';document.getElementById('m-prods').textContent='0';document.getElementById('m-ticket').textContent='R$ 0,00';
  document.getElementById('dash-hist').innerHTML='<div style="color:var(--tt);font-size:13px;text-align:center;padding:20px">Nenhuma loja cadastrada ainda.</div>';
}
