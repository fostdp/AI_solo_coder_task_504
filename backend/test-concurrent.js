const http = require('http');

function makeRequest(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: path,
      method: path === '/api/users/register' ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        console.log(`[${res.statusCode}] ${path}`);
        resolve({ status: res.statusCode, data });
      });
    });

    req.on('error', (e) => {
      console.log(`[ERROR] ${path}:`, e.message);
      reject(e);
    });

    if (path === '/api/users/register') {
      req.write('{}');
    }
    req.end();
  });
}

async function testConcurrent() {
  console.log('Testing concurrent requests...');
  
  try {
    const results = await Promise.all([
      makeRequest('/api/health'),
      makeRequest('/api/users/register'),
      makeRequest('/api/wishes?status=open'),
      makeRequest('/api/wishes/stats')
    ]);
    
    console.log('\nAll requests completed!');
    console.log('Results:', results.map(r => `status: ${r.status}`));
  } catch (error) {
    console.error('\nTest failed:', error.message);
  }
}

testConcurrent();
