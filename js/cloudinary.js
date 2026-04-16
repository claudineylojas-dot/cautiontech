/* ═══════════════════════════════════════════════════
   CelStock — js/cloudinary.js
   Upload de selfies para o Cloudinary
═══════════════════════════════════════════════════ */

/**
 * Faz upload de uma imagem base64 para o Cloudinary
 * @param {string} base64   - imagem em base64 (data:image/jpeg;base64,...)
 * @param {object} meta     - { lojaId, funcId, tipo }
 * @returns {string}        - URL pública da imagem
 */
async function uploadCloudinary(base64, meta = {}) {
  const filename = [
    'ponto',
    meta.lojaId  || 'sem_loja',
    meta.funcId  || 'sem_func',
    new Date().toISOString().replace(/[:.]/g, '-'),
    (meta.tipo   || 'registro').replace(/\s/g, '_')
  ].join('_');

  const formData = new FormData();
  formData.append('file',           base64);
  formData.append('upload_preset',  CLOUDINARY_PRESET);
  formData.append('public_id',      filename);
  formData.append('folder',         CLOUDINARY_FOLDER);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
    { method: 'POST', body: formData }
  );

  if (!res.ok) throw new Error('Erro no upload da foto (HTTP ' + res.status + ')');

  const data = await res.json();
  if (data.error) throw new Error(data.error.message);

  // URL otimizada: compressão automática + formato automático
  return data.secure_url.replace('/upload/', '/upload/w_800,f_auto,q_auto/');
}