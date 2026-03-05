/**
 * db.js — Database abstraction layer
 *
 * AUTO-SELECTS the storage backend based on environment:
 *
 *   MONGODB_URI set  →  MongoDB Atlas via Mongoose  (production)
 *   MONGODB_URI unset →  JSON flat-file              (local dev / fallback)
 *
 * All exported functions are async so the same interface works for both.
 * server.js never needs to know which backend is active.
 */

require('dotenv').config();

const MONGO_URI = process.env.MONGODB_URI;

// ─────────────────────────────────────────────────────────
//  MONGODB BACKEND
// ─────────────────────────────────────────────────────────
let mongoose, Transaction;

if (MONGO_URI) {
  mongoose = require('mongoose');

  // ── Schema ───────────────────────────────────────────────
  const txSchema = new mongoose.Schema({
    txHash:     { type: String, required: true, unique: true, index: true },
    ref:        { type: String, default: '' },
    inrAmount:  { type: Number, required: true },
    ethAmount:  { type: String, default: '' },
    rateAtTime: { type: Number, default: null },
    merchant:   { type: String, required: true },
    chainId:    { type: Number, default: 1 },
    status:     { type: String, enum: ['pending', 'confirmed', 'failed'], default: 'pending' },
    confirmedAt:{ type: String, default: null },
    blockNumber:{ type: Number, default: null },
    timestamp:  { type: String, default: () => new Date().toISOString() }
  }, { versionKey: false });

  Transaction = mongoose.models.Transaction || mongoose.model('Transaction', txSchema);

  // ── Connect ──────────────────────────────────────────────
  mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS:          30000,
  })
  .then(() => console.log('  ✓ MongoDB Atlas connected'))
  .catch(err => {
    console.error('  ✗ MongoDB connection failed:', err.message);
    console.error('    Check your MONGODB_URI in .env');
    process.exit(1);
  });

  mongoose.connection.on('disconnected', () => console.warn('  ⚠ MongoDB disconnected — retrying...'));
  mongoose.connection.on('reconnected',  () => console.log('  ✓ MongoDB reconnected'));
}

// ─────────────────────────────────────────────────────────
//  FLAT-FILE BACKEND (fallback)
// ─────────────────────────────────────────────────────────
const fs   = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'transactions.json');

function fileRead() {
  try {
    if (!fs.existsSync(DATA_DIR))  fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch { return []; }
}

function fileWrite(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─────────────────────────────────────────────────────────
//  UNIFIED ASYNC API
// ─────────────────────────────────────────────────────────
const db = {

  /** Return all transactions, newest first */
  async all() {
    if (MONGO_URI) {
      return Transaction.find().sort({ timestamp: -1 }).lean();
    }
    return fileRead().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  },

  /** Find one transaction by its on-chain hash */
  async findByHash(txHash) {
    if (MONGO_URI) {
      return Transaction.findOne({ txHash }).lean();
    }
    return fileRead().find(t => t.txHash === txHash) || null;
  },

  /** Insert a new transaction document */
  async insert(txData) {
    if (MONGO_URI) {
      const doc = await Transaction.create(txData);
      return doc.toObject();
    }
    const list = fileRead();
    list.push(txData);
    fileWrite(list);
    return txData;
  },

  /** Partially update a transaction by hash */
  async update(txHash, updates) {
    if (MONGO_URI) {
      const doc = await Transaction.findOneAndUpdate(
        { txHash },
        { $set: updates },
        { new: true, lean: true }
      );
      return doc;
    }
    const list = fileRead();
    const idx  = list.findIndex(t => t.txHash === txHash);
    if (idx === -1) return null;
    Object.assign(list[idx], updates);
    fileWrite(list);
    return list[idx];
  },

  /** Delete all transactions (dev/demo only) */
  async clear() {
    if (MONGO_URI) {
      await Transaction.deleteMany({});
      return;
    }
    fileWrite([]);
  },

  /** Returns 'mongodb' or 'flatfile' — useful for health checks */
  backend() {
    return MONGO_URI ? 'mongodb' : 'flatfile';
  }
};

module.exports = db;
