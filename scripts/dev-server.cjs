const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 5173;
const distFile = path.resolve(__dirname, '../dist/index.html');

const server = http.createServer((req, res) => {
  fs.readFile(distFile, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error carregant Mestral: ' + err.message);
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    });
    res.end(data);
  });
});

server.listen(PORT, 'localhost', () => {
  console.log(`Mestral Dev Server is running at http://localhost:${PORT}`);
});
