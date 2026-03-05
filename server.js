/**
 * MerchantPay — Backend API Server
 * Node.js / Express
 *
 * Storage: MongoDB Atlas (when MONGODB_URI is set) or JSON flat-file fallback.
 *          Both are handled transparently by db.js.
 *
 * Endpoints:
 *   GET  /api/health                — Liveness + DB backend info
 *   POST /api/transactions          — Record a new pending transaction
 *   GET  /api/transactions          — List all transactions
 *   GET  /api/transactions/:txHash  — Get single transaction
 *   POST /api/transactions/confirm  — Verify & confirm via Etherscan
 *   DELETE /api/transactions        — Clear all (dev only)
 */

require('dotenv').config();

const express   = require('express');
const cors      = require('cors');
const helmet    = require('helmet');
const path      = require('path');
const db        = require('./db');
const etherscan = require('./api/etherscan');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── MIDDLEWARE ────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── ROUTES ────────────────────────────────────────────────

/**
 * GET /api/health
 * Returns server status + which storage backend is active.
 */
app.get('/api/health', (_req, res) => {
  res.json({
    status:    'ok',
    backend:   db.backend(),
    timestamp: new Date().toISOString()
  });
});

/**
 * POST /api/transactions
 * Body: { txHash, ref, inrAmount, ethAmount, rateAtTime, merchant, chainId }
 * Records a new transaction as "pending".
 */
app.post('/api/transactions', async (req, res) => {
  const { txHash, ref, inrAmount, ethAmount, rateAtTime, merchant, chainId } = req.body;

  if (!txHash || !inrAmount || !merchant) {
    return res.status(400).json({ error: true, message: 'txHash, inrAmount, and merchant are required.' });
  }

  try {
    const existing = await db.findByHash(txHash);
    if (existing) {
      return res.status(409).json({ error: true, message: 'Transaction already recorded.', tx: existing });
    }

    const tx = await db.insert({
      txHash,
      ref:        ref || `ORD-${Date.now()}`,
      inrAmount:  parseFloat(inrAmount),
      ethAmount:  ethAmount || '',
      rateAtTime: rateAtTime || null,
      merchant,
      chainId:    parseInt(chainId) || 1,
      status:     'pending',
      timestamp:  new Date().toISOString()
    });

    res.status(201).json({ error: false, message: 'Transaction recorded.', tx });
  } catch (e) {
    console.error('POST /api/transactions error:', e.message);
    res.status(500).json({ error: true, message: 'Server error while saving transaction.' });
  }
});

/**
 * GET /api/transactions
 * Returns all transactions sorted newest first.
 */
app.get('/api/transactions', async (_req, res) => {
  try {
    const transactions = await db.all();
    res.json({ error: false, transactions });
  } catch (e) {
    console.error('GET /api/transactions error:', e.message);
    res.status(500).json({ error: true, message: 'Server error while fetching transactions.' });
  }
});

/**
 * GET /api/transactions/:txHash
 * Returns a single transaction by its on-chain hash.
 */
app.get('/api/transactions/:txHash', async (req, res) => {
  try {
    const tx = await db.findByHash(req.params.txHash);
    if (!tx) return res.status(404).json({ error: true, message: 'Transaction not found.' });
    res.json({ error: false, tx });
  } catch (e) {
    console.error('GET /api/transactions/:hash error:', e.message);
    res.status(500).json({ error: true, message: 'Server error.' });
  }
});

/**
 * POST /api/transactions/confirm
 * Body: { txHash, merchant }
 * Verifies the transaction on Etherscan, then marks it confirmed.
 */
app.post('/api/transactions/confirm', async (req, res) => {
  const { txHash, merchant } = req.body;

  if (!txHash || !merchant) {
    return res.status(400).json({ error: true, message: 'txHash and merchant are required.' });
  }

  try {
    const tx = await db.findByHash(txHash);
    if (!tx) {
      return res.status(404).json({ error: true, message: 'Transaction not found. Record it first.' });
    }
    if (tx.status === 'confirmed') {
      return res.json({ error: false, message: 'Transaction already confirmed.', tx });
    }

    const apiKey = process.env.ETHERSCAN_API_KEY;
    const apiUrl = process.env.ETHERSCAN_API_URL || 'https://api.etherscan.io/api';

    if (!apiKey) {
      return res.status(503).json({ error: true, message: 'Etherscan API key not configured on server.' });
    }

    const result = await etherscan.verify(txHash, merchant, apiUrl, apiKey);
    if (result.verified) {
      const updated = await db.update(txHash, {
        status:      'confirmed',
        confirmedAt: new Date().toISOString(),
        blockNumber: result.blockNumber
      });
      return res.json({ error: false, message: 'Transaction confirmed successfully.', tx: updated });
    } else {
      return res.json({ error: true, message: result.reason || 'Verification failed.', tx });
    }
  } catch (e) {
    console.error('POST /api/transactions/confirm error:', e.message);
    res.status(502).json({ error: true, message: 'Etherscan API error: ' + e.message });
  }
});

/**
 * DELETE /api/transactions
 * Clears all records — blocked in production.
 */
app.delete('/api/transactions', async (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: true, message: 'Not allowed in production.' });
  }
  try {
    await db.clear();
    res.json({ error: false, message: 'All transactions cleared.' });
  } catch (e) {
    res.status(500).json({ error: true, message: 'Error clearing transactions.' });
  }
});

// ── SERVE SPA ─────────────────────────────────────────────
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── START ─────────────────────────────────────────────────
app.listen(PORT, () => {
  const backend = db.backend();
  console.log(`\n  ┌──────────────────────────────────────────┐`);
  console.log(`  │   MerchantPay Server running on :${PORT}       │`);
  console.log(`  │   http://localhost:${PORT}                 │`);
  console.log(`  │   Storage: ${backend === 'mongodb' ? 'MongoDB Atlas          ' : 'JSON flat-file (fallback)'} │`);
  console.log(`  └──────────────────────────────────────────┘\n`);
});

module.exports = app;
