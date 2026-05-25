const express = require('express');
const cors = require('cors');

const app = express();
const PORT = 5000;

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
  console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('UNHANDLED REJECTION:', reason);
  console.error(reason?.stack);
});

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  console.log('  Headers:', JSON.stringify(req.headers));
  next();
});

app.get('/api/health', (req, res) => {
  console.log('  Processing /api/health');
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
  console.log('  Response sent');
});

app.get('/', (req, res) => {
  res.send('Hello World');
});

const server = app.listen(PORT, () => {
  console.log(`Simple server running on port ${PORT}`);
});

server.on('error', (err) => {
  console.error('Server error:', err);
});

server.on('close', () => {
  console.log('Server closed');
});
