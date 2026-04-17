/* ═══════════════════════════════════════════════════
   Netlify Function — nfce-proxy.js
   Proxy para Focus NF-e (resolve CORS)
═══════════════════════════════════════════════════ */

const https = require('https');

exports.handler = async (event) => {
  // Trata OPTIONS (preflight CORS)
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin':  '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
      },
      body: ''
    };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  try {
    const parsed = JSON.parse(event.body);
    const { token, url, method, body } = parsed;

    if (!token || !url) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'token e url são obrigatórios' })
      };
    }

    const reqMethod = method || 'POST';
    const reqHeaders = {
      'Content-Type':  'application/json',
      'Authorization': 'Basic ' + Buffer.from(token + ':').toString('base64')
    };

    // Só envia body se não for GET/DELETE
    const reqBody = (reqMethod !== 'GET' && body)
      ? JSON.stringify(body)
      : undefined;

    const response = await _fetch(url, {
      method:  reqMethod,
      headers: reqHeaders,
      body:    reqBody
    });

    return {
    console.log('Focus NFe response:', response.status, JSON.stringify(response.data));
return {
  statusCode: response.status,
      headers: {
        'Content-Type':                'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify(response.data)
    };

  } catch (err) {
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: err.message })
    };
  }
};

// Helper fetch nativo Node.js
function _fetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj    = new URL(url);
    const reqOpts   = {
      hostname: urlObj.hostname,
      path:     urlObj.pathname + urlObj.search,
      method:   options.method || 'GET',
      headers:  options.headers || {}
    };

    if (options.body) {
      reqOpts.headers['Content-Length'] = Buffer.byteLength(options.body);
    }

    const req = https.request(reqOpts, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (!data || data.trim() === '') {
          resolve({ status: res.statusCode, data: { status: 'processando' } });
          return;
        }
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data: { raw: data } });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}
