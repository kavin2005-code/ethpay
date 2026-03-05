/**
 * tests/api.test.js
 *
 * Integration tests for the MerchantPay REST API.
 * Uses JSON flat-file backend (no MONGODB_URI needed for tests).
 * Run with: npm test
 */

const request = require('supertest');
const app     = require('../server');
const db      = require('../db');

// Clear DB before each test
beforeEach(async () => { await db.clear(); });
afterAll(async  () => { await db.clear(); });

const SAMPLE_TX = {
  txHash:    '0xabc123def456abc123def456abc123def456abc123def456abc123def456abc1',
  ref:       'TEST-001',
  inrAmount: 500,
  ethAmount: '0.00019',
  rateAtTime: 263000,
  merchant:  '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
  chainId:   11155111
};

// ── Health ──────────────────────────────────────────────────────────────
describe('GET /api/health', () => {
  it('returns status ok with backend info', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(['mongodb', 'flatfile']).toContain(res.body.backend);
  });
});

// ── POST /api/transactions ───────────────────────────────────────────────
describe('POST /api/transactions', () => {
  it('creates a new pending transaction', async () => {
    const res = await request(app).post('/api/transactions').send(SAMPLE_TX);
    expect(res.status).toBe(201);
    expect(res.body.error).toBe(false);
    expect(res.body.tx.status).toBe('pending');
    expect(res.body.tx.txHash).toBe(SAMPLE_TX.txHash);
    expect(res.body.tx.inrAmount).toBe(500);
  });

  it('rejects duplicate txHash with 409', async () => {
    await request(app).post('/api/transactions').send(SAMPLE_TX);
    const res = await request(app).post('/api/transactions').send(SAMPLE_TX);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
  });

  it('rejects missing required fields with 400', async () => {
    const res = await request(app).post('/api/transactions').send({ ref: 'NO-HASH' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('rejects when inrAmount is missing', async () => {
    const { inrAmount, ...noAmount } = SAMPLE_TX;
    const res = await request(app).post('/api/transactions').send(noAmount);
    expect(res.status).toBe(400);
  });
});

// ── GET /api/transactions ────────────────────────────────────────────────
describe('GET /api/transactions', () => {
  it('returns empty array when no transactions exist', async () => {
    const res = await request(app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body.transactions).toEqual([]);
  });

  it('returns all transactions after insert', async () => {
    await request(app).post('/api/transactions').send(SAMPLE_TX);
    const res = await request(app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body.transactions.length).toBe(1);
    expect(res.body.transactions[0].inrAmount).toBe(500);
  });
});

// ── GET /api/transactions/:txHash ────────────────────────────────────────
describe('GET /api/transactions/:txHash', () => {
  it('retrieves a transaction by its hash', async () => {
    await request(app).post('/api/transactions').send(SAMPLE_TX);
    const res = await request(app).get(`/api/transactions/${SAMPLE_TX.txHash}`);
    expect(res.status).toBe(200);
    expect(res.body.tx.ref).toBe('TEST-001');
    expect(res.body.tx.inrAmount).toBe(500);
  });

  it('returns 404 for an unknown hash', async () => {
    const res = await request(app).get('/api/transactions/0xnonexistent');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe(true);
  });
});

// ── DELETE /api/transactions ─────────────────────────────────────────────
describe('DELETE /api/transactions', () => {
  it('clears all transactions in development', async () => {
    await request(app).post('/api/transactions').send(SAMPLE_TX);
    await request(app).delete('/api/transactions');
    const res = await request(app).get('/api/transactions');
    expect(res.body.transactions).toEqual([]);
  });
});
