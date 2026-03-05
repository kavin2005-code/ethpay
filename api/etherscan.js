/**
 * api/etherscan.js
 *
 * Server-side Etherscan API helper.
 * Mirrors the original PHP EtherscanHelper but in Node.js.
 *
 * Two-step verification:
 *   1. gettxreceiptstatus — confirm the transaction succeeded
 *   2. eth_getTransactionByHash — confirm the recipient matches
 */

const https = require('https');

/**
 * Fetch a URL and return parsed JSON.
 */
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(new Error('Invalid JSON response from Etherscan.')); }
      });
    }).on('error', reject);
  });
}

/**
 * verify(txHash, merchantAddress, apiUrl, apiKey)
 *
 * Returns:
 *   { verified: true, blockNumber }
 *   { verified: false, reason: '...' }
 */
async function verify(txHash, merchantAddress, apiUrl, apiKey) {
  // Step 1: Receipt status
  const statusUrl = `${apiUrl}?module=transaction&action=gettxreceiptstatus&txhash=${txHash}&apikey=${apiKey}`;
  const statusData = await fetchJson(statusUrl);

  if (
    !statusData ||
    statusData.status !== '1' ||
    statusData.message !== 'OK' ||
    statusData.result?.status !== '1'
  ) {
    return { verified: false, reason: 'Transaction receipt status is not successful on Etherscan.' };
  }

  // Step 2: Transaction details — confirm recipient
  const detailUrl = `${apiUrl}?module=proxy&action=eth_getTransactionByHash&txhash=${txHash}&apikey=${apiKey}`;
  const detailData = await fetchJson(detailUrl);

  if (detailData?.error) {
    return { verified: false, reason: `Etherscan error: ${detailData.error.message}` };
  }

  const toAddress = detailData?.result?.to;
  if (!toAddress) {
    return { verified: false, reason: 'Could not retrieve transaction recipient from Etherscan.' };
  }

  if (toAddress.toLowerCase() !== merchantAddress.toLowerCase()) {
    return {
      verified: false,
      reason: `Recipient mismatch. Expected ${merchantAddress}, got ${toAddress}.`
    };
  }

  return {
    verified:    true,
    blockNumber: parseInt(detailData.result?.blockNumber, 16) || null
  };
}

module.exports = { verify };
