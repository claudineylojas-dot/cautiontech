const https = require('https');

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { token, url, method, body } = JSON.parse(event.body);

    if (!token || !url) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: false, status: 400, error: 'token e url obrigatorios' }) };
    }

    const urlObj = new URL(url);
    const bodyStr = (method !== 'GET' && body) ? JSON.stringify(body) : null;

    const reqHeaders = {
      'Content-Type': 'application/json',
      'Authorization': 'Basic ' + Buffer.from(token + ':').toString('base64')
    };

    if (bodyStr) {
      reqHeaders['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const result = await new Promise((resolve, reject) => {
      const req = https.request({
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: method || 'POST',
        headers: reqHeaders
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: data ? JSON.parse(data) : {} });
          } catch (e) {
            resolve({ status: res.statusCode, data: { raw: data } });
          }
        });
      });

      req.on('error', reject);
      if (bodyStr) req.write(bodyStr);
      req.end();
    });

    // Sempre retorna 200 — status real fica dentro do body
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: result.status < 400, status: result.status, data: result.data })
    };

  } catch (err) {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: false, status: 500, error: err.message })
    };
  }
};
