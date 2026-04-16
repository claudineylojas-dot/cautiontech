/* ═══════════════════════════════════════════════════
   CelStock — js/ponto-app.js
   Lógica completa do app de ponto eletrônico
═══════════════════════════════════════════════════ */

// ── Estado do app ────────────────────────────────
let ST = {
  coords:     null,
  func:       null,
  lojaId:     null,
  lojaNome:   null,
  lojaConfig: null,
  tipo:       null,
  fotoB64:    null,
  stream:     null,
  mapObj:     null,
  markerUser: null,
  markerLoja: null,
  circle:     null,
  histToday:  []
};

// Restaura sessão salva no dispositivo
(function restoreSession() {
  try {
    const sf = localStorage.getItem('ponto_func_fb');
    const sl = localStorage.getItem('ponto_loja_fb');
    if (sf) ST.func = JSON.parse(sf);
    if (sl) {
      const l = JSON.parse(sl);
      // Usa o ID do Firestore salvo no objeto, não um ID antigo
      ST.lojaId     = l.id   || null;
      ST.lojaNome   = l.nome || null;
      ST.lojaConfig = l;
    }
  } catch (e) {
    // Se der erro, limpa a sessão corrompida
    localStorage.removeItem('ponto_func_fb');
    localStorage.removeItem('ponto_loja_fb');
  }
})();

// ════════════════════════════════════════
//  ACESSO ADMIN SECRETO
//  5 toques rápidos no relógio abre config
// ════════════════════════════════════════
let _tapCount = 0, _tapTimer = null;

function adminTap() {
  _tapCount++;
  clearTimeout(_tapTimer);
  if (_tapCount >= 5) {
    _tapCount = 0;
    abrirCfg();
    return;
  }
  _tapTimer = setTimeout(() => { _tapCount = 0; }, 2000);
}

// ════════════════════════════════════════
//  RELÓGIO
// ════════════════════════════════════════
function tick() {
  const n = new Date();
  document.getElementById('clock-time').textContent =
    n.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('clock-date').textContent =
    n.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
}
setInterval(tick, 1000); tick();

// ════════════════════════════════════════
//  MAPA (Leaflet + OpenStreetMap)
// ════════════════════════════════════════
const _userIcon = L.divIcon({
  className: '',
  html: `<div style="width:20px;height:20px;border-radius:50%;background:#1B9AAA;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3)"></div>`,
  iconSize: [20, 20], iconAnchor: [10, 10]
});
const _lojaIcon = L.divIcon({
  className: '',
  html: `<div style="width:28px;height:34px"><svg viewBox="0 0 24 30" fill="#EF4444" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C7.6 0 4 3.6 4 8c0 6.5 8 16 8 16s8-9.5 8-16c0-4.4-3.6-8-8-8z"/><circle cx="12" cy="8" r="3" fill="white"/></svg></div>`,
  iconSize: [28, 34], iconAnchor: [14, 34]
});

function initMap() {
  if (ST.mapObj) return;
  ST.mapObj = L.map('map', {
    zoomControl: false, attributionControl: true,
    dragging: false, touchZoom: false, doubleClickZoom: false,
    scrollWheelZoom: false, boxZoom: false, keyboard: false
  }).setView([-23.55, -46.63], 16);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(ST.mapObj);
}

function drawLojaOnMap(lj) {
  if (!lj?.lat || !lj?.lng) return;
  const lat = parseFloat(lj.lat), lng = parseFloat(lj.lng), r = parseInt(lj.raio) || 200;
  if (ST.markerLoja) ST.mapObj.removeLayer(ST.markerLoja);
  if (ST.circle)     ST.mapObj.removeLayer(ST.circle);
  ST.markerLoja = L.marker([lat, lng], { icon: _lojaIcon }).addTo(ST.mapObj);
  ST.circle = L.circle([lat, lng], {
    radius: r, color: '#1B9AAA', fillColor: '#1B9AAA', fillOpacity: .1, weight: 2, dashArray: '6 4'
  }).addTo(ST.mapObj);
}

// ════════════════════════════════════════
//  GEOLOCALIZAÇÃO
// ════════════════════════════════════════
function startGeo() {
  if (!navigator.geolocation) { setGpill('err', 'Geo não disponível'); return; }
  navigator.geolocation.watchPosition(
    pos => {
      ST.coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
      if (ST.markerUser) ST.mapObj.removeLayer(ST.markerUser);
      ST.markerUser = L.marker([ST.coords.lat, ST.coords.lng], { icon: _userIcon }).addTo(ST.mapObj);
      ST.mapObj.setView([ST.coords.lat, ST.coords.lng], 17);
      reverseGeo(ST.coords);
      checkFence();
    },
    () => { setGpill('err', 'Ative a localização'); document.getElementById('addr-txt').textContent = 'Localização não disponível'; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
  );
}

function checkFence() {
  const lj = ST.lojaConfig;
  if (!lj?.lat || !lj?.lng || !ST.coords) { setGpill('ok', 'Localizado'); return; }
  const d = calcDist(ST.coords.lat, ST.coords.lng, parseFloat(lj.lat), parseFloat(lj.lng));
  const r = parseInt(lj.raio) || 200;
  d <= r
    ? setGpill('ok', `✓ Na loja · ${Math.round(d)}m`)
    : setGpill('err', `Fora do raio · ${Math.round(d)}m`);
}

function setGpill(type, txt) {
  document.getElementById('gdot').className = 'gdot ' + (type === 'ok' ? 'ok' : type === 'err' ? 'err' : 'loading');
  document.getElementById('gtxt').textContent = txt;
}

async function reverseGeo(c) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${c.lat}&lon=${c.lng}&format=json`).then(x => x.json());
    const a = r.address;
    const parts = [a.road, a.suburb || a.neighbourhood, a.city || a.town || a.village].filter(Boolean);
    document.getElementById('addr-txt').textContent = parts.join(', ') || `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
  } catch (e) {
    document.getElementById('addr-txt').textContent = `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
  }
}

function calcDist(la1, lo1, la2, lo2) {
  const R = 6371000, p1 = la1 * Math.PI / 180, p2 = la2 * Math.PI / 180;
  const dp = (la2 - la1) * Math.PI / 180, dl = (lo2 - lo1) * Math.PI / 180;
  return R * 2 * Math.atan2(
    Math.sqrt(Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2),
    Math.sqrt(1 - (Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2))
  );
}

// ════════════════════════════════════════
//  BOTÃO SWIPE
// ════════════════════════════════════════
function initSwipe() {
  const track = document.getElementById('track');
  const thumb = document.getElementById('thumb');
  const lbl   = document.getElementById('tlbl');
  let drag = false, startX = 0, curX = 0;
  const maxX = () => track.offsetWidth - thumb.offsetWidth - 8;

  const start = x => { drag = true; startX = x - curX; thumb.style.transition = 'none'; };
  const move  = x => {
    if (!drag) return;
    let nx = Math.max(0, Math.min(x - startX, maxX()));
    curX = nx; thumb.style.left = (4 + nx) + 'px';
    lbl.style.opacity = 1 - (nx / maxX()) * 1.4;
    if (nx >= maxX() - 4) finish();
  };
  const end    = () => { if (drag && curX < maxX() - 4) reset(); drag = false; };
  const finish = () => {
    drag = false;
    thumb.classList.add('done');
    thumb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
    lbl.style.opacity = 0;
    setTimeout(() => { onSwipe(); reset(); }, 300);
  };
  const reset = () => {
    thumb.style.transition = 'left .3s';
    thumb.style.left = '4px'; curX = 0;
    lbl.style.opacity = 1;
    thumb.classList.remove('done');
    thumb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>';
  };

  thumb.addEventListener('touchstart', e => { start(e.touches[0].clientX); e.preventDefault(); }, { passive: false });
  thumb.addEventListener('touchmove',  e => { move(e.touches[0].clientX);  e.preventDefault(); }, { passive: false });
  thumb.addEventListener('touchend',   end);
  thumb.addEventListener('mousedown',  e => start(e.clientX));
  document.addEventListener('mousemove', e => { if (drag) move(e.clientX); });
  document.addEventListener('mouseup',   end);
}

function onSwipe() {
  if (!ST.func) { showOvl('o-login'); return; }
  const lj = ST.lojaConfig;
  if (lj?.lat && lj?.lng && ST.coords) {
    const d = calcDist(ST.coords.lat, ST.coords.lng, parseFloat(lj.lat), parseFloat(lj.lng));
    if (d > (parseInt(lj.raio) || 200)) { showToast('Você está fora do raio da loja'); return; }
  }
  document.querySelectorAll('.tcard').forEach(c => c.classList.remove('sel'));
  ST.tipo = null;
  showOvl('o-type');
}

// ════════════════════════════════════════
//  LOGIN — busca CPF em todas as lojas
// ════════════════════════════════════════
async function login() {
  const cpf = document.getElementById('cpf-inp').value.replace(/\D/g, '');
  if (cpf.length !== 11) { document.getElementById('login-err').textContent = 'CPF inválido'; return; }
  document.getElementById('login-err').textContent = '';

  showLoad('Verificando...');
  try {
    const cpfPad    = cpf.padStart(11, '0');
    const lojasSnap = await db.collection('lojas').get();
    let funcEncontrado = null, lojaId = null;

    for (const lojaDoc of lojasSnap.docs) {
      const lid  = lojaDoc.id;
      const snap = await db.collection('lojas').doc(lid).collection('funcionarios').get();
      for (const doc of snap.docs) {
        const f  = doc.data();
        if (f.status === 'Inativo') continue;
        const fc = String(f.cpf || '').replace(/\D/g, '').padStart(11, '0');
        if (fc === cpfPad) { funcEncontrado = { id: doc.id, ...f }; lojaId = lid; break; }
      }
      if (funcEncontrado) break;
    }

    if (!funcEncontrado) throw new Error('CPF não encontrado em nenhuma loja.');

    // Carrega config da loja
    const lojaDoc  = await db.collection('lojas').doc(lojaId).get();
    const lojaData = { id: lojaId, ...lojaDoc.data() || {} };

    ST.func       = funcEncontrado;
    ST.lojaId     = lojaId;
    ST.lojaNome   = lojaData.nome || 'Loja';
    ST.lojaConfig = lojaData;

    // Persiste sessão
    localStorage.setItem('ponto_func_fb', JSON.stringify(funcEncontrado));
    localStorage.setItem('ponto_loja_fb', JSON.stringify(lojaData));

    // Atualiza UI
    _atualizarUIFuncionario();
    drawLojaOnMap(lojaData);
    checkFence();
    hideOvl('o-login');
    carregarHist();
    showOvl('o-type');
  } catch (err) {
    document.getElementById('login-err').textContent = err.message;
  } finally {
    hideLoad();
  }
}

function _atualizarUIFuncionario() {
  if (!ST.func) return;
  document.getElementById('func-av').textContent   = iniciais(ST.func.nome);
  document.getElementById('func-nome').textContent = ST.func.nome;
  document.getElementById('func-loja').textContent = ST.lojaNome || '';
  document.getElementById('func-bar').style.display = 'flex';
  document.getElementById('avatar').textContent     = iniciais(ST.func.nome);
}

function sair() {
  if (ST.func && confirm(`Sair da conta de ${ST.func.nome}?`)) {
    ST.func = null; ST.lojaId = null; ST.lojaConfig = null;
    localStorage.removeItem('ponto_func_fb');
    localStorage.removeItem('ponto_loja_fb');
    document.getElementById('func-bar').style.display = 'none';
    document.getElementById('avatar').textContent = '?';
    showOvl('o-login');
  } else if (!ST.func) {
    showOvl('o-login');
  }
}

// ════════════════════════════════════════
//  TIPO DE PONTO
// ════════════════════════════════════════
function selTipo(tipo, el) {
  document.querySelectorAll('.tcard').forEach(c => c.classList.remove('sel'));
  el.classList.add('sel');
  ST.tipo = tipo;
  document.getElementById('cam-tipo').textContent = tipo;
  setTimeout(() => { hideOvl('o-type'); abrirCam(); }, 300);
}

// ════════════════════════════════════════
//  CÂMERA E SELFIE
// ════════════════════════════════════════
async function abrirCam() {
  showOvl('o-cam');
  document.getElementById('cam-preview').style.display = 'none';
  document.getElementById('cam-video').style.display   = 'block';
  document.getElementById('cam-bar').style.display     = 'flex';
  try {
    // Tenta câmera frontal primeiro
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }
    });
    ST.stream = stream;
    document.getElementById('cam-video').srcObject = stream;
  } catch (err) {
    // Se negou permissão, tenta qualquer câmera
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      ST.stream = stream;
      document.getElementById('cam-video').srcObject = stream;
    } catch (err2) {
      hideOvl('o-cam');
      // Câmera indisponível — registra ponto sem foto
      if (err2.name === 'NotAllowedError' || err2.name === 'PermissionDeniedError') {
        const continuar = confirm(
          '📷 Permissão de câmera negada.\n\n' +
          'Para liberar:\n' +
          '1. Toque no cadeado na barra do navegador\n' +
          '2. Ative a permissão de câmera\n' +
          '3. Recarregue a página\n\n' +
          'Deseja registrar o ponto SEM foto?'
        );
        if (continuar) {
          ST.fotoB64 = null;
          await registrar();
        }
      } else {
        const continuar = confirm(
          '📷 Câmera não encontrada.\n\n' +
          'Deseja registrar o ponto SEM foto?'
        );
        if (continuar) {
          ST.fotoB64 = null;
          await registrar();
        }
      }
    }
  }
}

function snap() {
  const v = document.getElementById('cam-video');
  const c = document.getElementById('cam-canvas');
  c.width = 480; c.height = 640;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0); ctx.scale(-1, 1);
  ctx.drawImage(v, 0, 0, c.width, c.height);
  ST.fotoB64 = c.toDataURL('image/jpeg', .75);
  document.getElementById('cam-snap').src            = ST.fotoB64;
  document.getElementById('cam-video').style.display = 'none';
  document.getElementById('cam-bar').style.display   = 'none';
  document.getElementById('cam-preview').style.display = 'block';
  _stopStream();
}

function retakeCam() {
  ST.fotoB64 = null;
  document.getElementById('cam-preview').style.display = 'none';
  document.getElementById('cam-video').style.display   = 'block';
  document.getElementById('cam-bar').style.display     = 'flex';
  abrirCam();
}

async function confirmCam() { hideOvl('o-cam'); await registrar(); }
function cancelCam() { _stopStream(); hideOvl('o-cam'); }
function _stopStream() { if (ST.stream) { ST.stream.getTracks().forEach(t => t.stop()); ST.stream = null; } }

// ════════════════════════════════════════
//  REGISTRAR PONTO
// ════════════════════════════════════════
async function registrar() {
  const now = new Date();
  let fotoUrl = '';

  showLoad('Enviando foto...');
  try {
    if (ST.fotoB64) {
      fotoUrl = await uploadCloudinary(ST.fotoB64, {
        lojaId: ST.lojaId,
        funcId: ST.func.id,
        tipo:   ST.tipo
      });
    }

    document.getElementById('lovl-msg').textContent = 'Registrando ponto...';

    const reg = {
      funcId:    ST.func.id    || '',
      funcNome:  ST.func.nome  || '',
      funcCpf:   ST.func.cpf   || '',
      funcCargo: ST.func.cargo || '',
      lojaId:    ST.lojaId     || '',
      lojaNome:  ST.lojaNome   || ST.lojaConfig?.nome || '',
      tipo:      ST.tipo       || '',
      data:      now.toISOString().split('T')[0],
      hora:      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      lat:       ST.coords?.lat  ?? null,
      lng:       ST.coords?.lng  ?? null,
      precisao:  ST.coords?.acc  ?? null,
      fotoUrl:   fotoUrl || '',
      criadoEm:  firebase.firestore.FieldValue.serverTimestamp()
    };

    await db.collection('pontos').add(reg);

    // Histórico local
    ST.histToday.unshift({ tipo: ST.tipo, hora: reg.hora });
    renderHist();

    // Tela de sucesso
    document.getElementById('s-nome').textContent = ST.func.nome;
    document.getElementById('s-tipo').textContent = ST.tipo + ' registrado';
    document.getElementById('s-hora').textContent = reg.hora.substring(0, 5);
    document.getElementById('s-loc').textContent  = ST.coords
      ? `📍 ${ST.coords.lat.toFixed(5)}, ${ST.coords.lng.toFixed(5)}`
      : '';
    showOvl('o-success');

  } catch (err) {
    showToast('Erro: ' + err.message);
  } finally {
    hideLoad();
  }
}

function fecharSucesso() { hideOvl('o-success'); }

// ════════════════════════════════════════
//  HISTÓRICO DO DIA
// ════════════════════════════════════════
async function carregarHist() {
  if (!ST.func || !ST.lojaId) return;
  const hoje = new Date().toISOString().split('T')[0];
  try {
    const snap = await db.collection('pontos')
      .where('funcId', '==', ST.func.id)
      .where('data', '==', hoje)
      .orderBy('criadoEm', 'desc')
      .get();
    ST.histToday = snap.docs.map(d => ({ tipo: d.data().tipo, hora: d.data().hora }));
    renderHist();
  } catch (e) {}
}

function renderHist() {
  const el = document.getElementById('hist-body');
  if (!ST.histToday.length) {
    el.innerHTML = '<div style="padding:12px 0;font-size:13px;color:#94A3B8">Nenhum registro hoje.</div>';
    return;
  }
  const cls = { 'Entrada': 'he-ent', 'Saída': 'he-sai', 'Início Intervalo': 'he-int', 'Fim Intervalo': 'he-int' };
  el.innerHTML = ST.histToday.map(h => `
    <div class="he ${cls[h.tipo] || 'he-ent'}">
      <div class="hedot"></div>
      <div class="hetime">${h.hora.substring(0, 5)}</div>
      <div class="hetype">${h.tipo}</div>
    </div>`).join('');
}

function toggleHist() {
  document.getElementById('hist-body').classList.toggle('open');
  document.getElementById('hist-arrow').classList.toggle('open');
}

// ════════════════════════════════════════
//  CONFIG OVERLAY
// ════════════════════════════════════════
function abrirCfg() { hideOvl('o-login'); showOvl('o-cfg'); }
function fecharCfg() { hideOvl('o-cfg'); if (!ST.func) showOvl('o-login'); }

async function testarFirebase() {
  const el = document.getElementById('cfg-st');
  el.className = 'cfg-st ld'; el.textContent = 'Testando Firebase...';
  try {
    await db.collection('_test').doc('ping').set({ ts: Date.now() });
    await db.collection('_test').doc('ping').delete();
    el.className = 'cfg-st ok'; el.textContent = '✓ Firebase OK!';
    showToast('Firebase OK!');
  } catch (err) {
    el.className = 'cfg-st err'; el.textContent = '✗ ' + err.message;
  }
}

// ════════════════════════════════════════
//  HELPERS LOCAIS
// ════════════════════════════════════════
function showOvl(id) { document.getElementById(id).classList.add('show'); }
function hideOvl(id) { document.getElementById(id).classList.remove('show'); }
function showLoad(m) { document.getElementById('lovl-msg').textContent = m || 'Aguarde...'; document.getElementById('lovl').classList.add('show'); }
function hideLoad()  { document.getElementById('lovl').classList.remove('show'); }
function showToast(m) { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3200); }
function maskCPF(el) { let v = el.value.replace(/\D/g, ''); if (v.length > 3) v = v.slice(0, 3) + '.' + v.slice(3); if (v.length > 7) v = v.slice(0, 7) + '.' + v.slice(7); if (v.length > 11) v = v.slice(0, 11) + '-' + v.slice(11); el.value = v.slice(0, 14); }
function iniciais(n) { if (!n) return '?'; const p = n.trim().split(' '); return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : n.substring(0, 2).toUpperCase(); }

// ════════════════════════════════════════
//  INIT
// ════════════════════════════════════════
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

initMap();
initSwipe();
startGeo();

// Restaura funcionário logado
if (ST.func) {
  _atualizarUIFuncionario();
  if (ST.lojaConfig) drawLojaOnMap(ST.lojaConfig);
  carregarHist();
} else {
  setTimeout(() => showOvl('o-login'), 600);
}