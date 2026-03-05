# MerchantPay — Decentralised Ethereum Payment Gateway

A standalone peer-to-peer Ethereum payment web application built with **MetaMask**, **ethers.js**, **Node.js**, **Express**, and **MongoDB Atlas**.

Users enter an amount in **Indian Rupees (₹ INR)** — MerchantPay fetches the live ETH/INR rate, converts it automatically, and sends the ETH directly via MetaMask. No third-party gateway. No commission beyond network gas.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [MongoDB Atlas Setup](#mongodb-atlas-setup)
  - [Installation](#installation)
  - [Configuration](#configuration)
  - [Running](#running)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Deployment](#deployment)
- [Testing](#testing)

---

## Features

- **Pay in ₹ INR** — enter rupees, app converts to ETH at the live rate
- **Live exchange rate** — fetched from CoinGecko every 60 seconds (Binance fallback)
- **MetaMask wallet** — connect, sign, and broadcast in one click
- **Merchant QR code** — EIP-681 URI QR generated live as you type the address
- **Transaction tracking** — real-time confirmation polling via ethers.js
- **Etherscan verification** — server-side double-check to prevent spoofing
- **MongoDB Atlas storage** — persistent cloud database; falls back to JSON flat-file locally
- **REST API** — full CRUD endpoints for transaction management
- **Test suite** — Jest + Supertest integration tests

---

## Tech Stack

| Layer      | Technology                       |
|------------|----------------------------------|
| Frontend   | HTML5, CSS3, Vanilla JS          |
| Web3       | ethers.js v5, QRCode.js          |
| Backend    | Node.js 18+, Express 4           |
| Database   | MongoDB Atlas (Mongoose 8)       |
| Fallback   | JSON flat-file (no DB needed locally) |
| Blockchain | Ethereum (EVM-compatible)        |
| Verification | Etherscan REST API             |
| Testing    | Jest, Supertest                  |

---

## Architecture

```
Browser (Frontend)
│
├── index.html  (ethers.js + QRCode.js)
│   ├── MetaMask wallet connection
│   ├── Live INR → ETH conversion  (CoinGecko API)
│   ├── QR code generation          (EIP-681 URI)
│   ├── Transaction signing & broadcast
│   └── Real-time confirmation polling
│
└── fetch() → REST API
        │
        ▼
Node.js / Express (server.js)
├── POST /api/transactions
├── POST /api/transactions/confirm  ← Etherscan verify
├── GET  /api/transactions
└── GET  /api/transactions/:hash
        │
        ▼
db.js  (auto-selects backend)
   ├── MONGODB_URI set  →  MongoDB Atlas  (cloud, persistent)
   └── MONGODB_URI unset → JSON flat-file  (local dev)
```

---

## Getting Started

### Prerequisites

- **Node.js** v18+ — [nodejs.org](https://nodejs.org)
- **MetaMask** browser extension — [metamask.io](https://metamask.io)
- **MongoDB Atlas** free account — [mongodb.com/atlas](https://mongodb.com/atlas)
- **Etherscan API key** (free) — [etherscan.io/apis](https://etherscan.io/apis)

---

### MongoDB Atlas Setup

Follow these steps to get your free cloud database:

**1. Create a free cluster**
- Go to [mongodb.com/atlas](https://mongodb.com/atlas) → Sign up / Log in
- Click **"Build a Database"** → Choose **M0 Free** tier
- Select a cloud provider and region (pick one close to you)
- Click **"Create"**

**2. Create a database user**
- In the left sidebar → **Database Access** → **Add New Database User**
- Choose **Password** authentication
- Enter a username (e.g. `merchantpay`) and a strong password
- Set role to **"Read and Write to any database"**
- Click **"Add User"**

**3. Whitelist your IP address**
- In the left sidebar → **Network Access** → **Add IP Address**
- For development: click **"Add Current IP Address"**
- For production (Render/Railway): click **"Allow Access from Anywhere"** (`0.0.0.0/0`)
- Click **"Confirm"**

**4. Get your connection string**
- Go to **Database** → Click **"Connect"** on your cluster
- Choose **"Connect your application"**
- Select **Driver: Node.js**, **Version: 5.5 or later**
- Copy the connection string — it looks like:
  ```
  mongodb+srv://merchantpay:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
  ```
- Replace `<password>` with your database user password
- Add your database name before the `?`:
  ```
  mongodb+srv://merchantpay:<password>@cluster0.xxxxx.mongodb.net/merchantpay?retryWrites=true&w=majority
  ```

**5. Paste it into your `.env` file** as `MONGODB_URI`

---

### Installation

```bash
# 1. Navigate to the project folder
cd merchantpay

# 2. Install all dependencies (including mongoose)
npm install

# 3. Set up environment
cp .env.example .env
# Edit .env and fill in MONGODB_URI, ETHERSCAN_API_KEY
```

### Configuration

Edit `.env`:

```env
PORT=3000
NODE_ENV=development

# MongoDB Atlas connection string
MONGODB_URI=mongodb+srv://merchantpay:yourpassword@cluster0.xxxxx.mongodb.net/merchantpay?retryWrites=true&w=majority

# Etherscan
ETHERSCAN_API_KEY=your_key_here
ETHERSCAN_API_URL=https://api-sepolia.etherscan.io/api
```

### Running

```bash
# Development (auto-restart on file changes)
npm run dev

# Production
npm start
```

On startup you'll see which storage backend is active:
```
  ┌──────────────────────────────────────────┐
  │   MerchantPay Server running on :3000     │
  │   http://localhost:3000                   │
  │   Storage: MongoDB Atlas                  │
  └──────────────────────────────────────────┘

  ✓ MongoDB Atlas connected
```

If `MONGODB_URI` is not set, it falls back to JSON flat-file automatically (no error).

---

## API Reference

### `GET /api/health`
```json
{ "status": "ok", "backend": "mongodb", "timestamp": "..." }
```

### `POST /api/transactions`
```json
{
  "txHash":    "0xabc...",
  "ref":       "ORD-2025-001",
  "inrAmount": 500,
  "ethAmount": "0.00019",
  "rateAtTime": 263000,
  "merchant":  "0x742d...",
  "chainId":   11155111
}
```

### `GET /api/transactions`
Returns all transactions sorted newest-first.

### `GET /api/transactions/:txHash`
Returns a single transaction by hash.

### `POST /api/transactions/confirm`
```json
{ "txHash": "0xabc...", "merchant": "0x742d..." }
```
Verifies with Etherscan and marks the transaction confirmed.

### `DELETE /api/transactions`
Clears all records (blocked in `NODE_ENV=production`).

---

## Project Structure

```
merchantpay/
├── public/
│   └── index.html          # Full frontend SPA
├── api/
│   └── etherscan.js        # Server-side Etherscan verification
├── tests/
│   └── api.test.js         # Jest integration tests
├── data/                   # Auto-created flat-file store (dev only)
├── db.js                   # DB abstraction — MongoDB or flat-file
├── server.js               # Express server & API routes
├── package.json
├── .env.example
└── README.md
```

---

## Deployment

### Render.com (Recommended — Free Tier)

1. Push project to GitHub
2. Go to [render.com](https://render.com) → New Web Service → Connect repo
3. Set **Build Command**: `npm install`  |  **Start Command**: `node server.js`
4. Add environment variables:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = your Atlas connection string
   - `ETHERSCAN_API_KEY` = your key
   - `ETHERSCAN_API_URL` = `https://api-sepolia.etherscan.io/api`
5. Deploy — you get a live HTTPS URL instantly

### Railway.app

1. New Project → Deploy from GitHub → select repo
2. Add variables in the **Variables** tab (same as above)
3. Settings → Domains → Generate public URL

---

## Testing

```bash
npm test
```

Tests run against the flat-file backend automatically (no MongoDB needed).
Covers: health check, create/duplicate/missing-field transactions, fetch all/single, clear.

---

## License

MIT
