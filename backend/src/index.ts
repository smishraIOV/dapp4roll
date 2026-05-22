import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { Context } from 'hono'
import type { Address, Hash } from 'viem'
import { getChainId } from 'viem/actions'
import { jsonStringify } from './lib/serialize.js'
import { appConfig } from './config.js'
import { publicClientL1, publicClientL2 } from './clients.js'
import {
  buildFinalizeTxRequest,
  buildProveTxRequest,
  buildResolveClaimTxRequest,
  buildResolveTxRequest,
  getWithdrawalStatusFor,
} from './withdrawals.js'
import { buildWithdrawalTiming, readPortalTimingConfig } from './withdrawalTiming.js'

const app = new Hono()

app.use('/*', cors({ origin: '*' }))

function jsonBody(c: Context, body: unknown, status: 200 | 400 | 503 = 200) {
  return c.body(jsonStringify(body), status, { 'Content-Type': 'application/json' })
}

function parseHash(s: string): Hash {
  if (!/^0x[a-fA-F0-9]{64}$/.test(s)) throw new Error('Invalid tx hash')
  return s as Hash
}

function parseAddr(s: string | undefined): Address {
  if (!s || !/^0x[a-fA-F0-9]{40}$/.test(s)) {
    throw new Error('proofSubmitter query param required (0x address)')
  }
  return s as Address
}

app.get('/health', async (c) => {
  try {
    const [l1, l2] = await Promise.all([
      getChainId(publicClientL1),
      getChainId(publicClientL2),
    ])
    return jsonBody(c, { ok: true, l1ChainId: l1, l2ChainId: l2, config: appConfig.l1ChainId })
  } catch (e) {
    return jsonBody(c, { ok: false, error: e instanceof Error ? e.message : String(e) }, 503)
  }
})

app.get('/withdrawals/timing-config', async (c) => {
  try {
    const portalCfg = await readPortalTimingConfig()
    const timing = await buildWithdrawalTiming({
      status: 'waiting-to-prove',
      provenAt: null,
      disputeGameAddress: null,
      gameResolve: null,
    })
    return jsonBody(c, { portal: timing.portal, cast: timing.cast, l1Timestamp: portalCfg.l1Timestamp })
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

app.get('/withdrawals/:l2TxHash/status', async (c) => {
  try {
    const l2TxHash = parseHash(c.req.param('l2TxHash'))
    const proofSubmitter = parseAddr(c.req.query('proofSubmitter'))
    const status = await getWithdrawalStatusFor(l2TxHash, proofSubmitter)
    return jsonBody(c, status)
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

app.get('/withdrawals/:l2TxHash/tx/prove', async (c) => {
  try {
    const l2TxHash = parseHash(c.req.param('l2TxHash'))
    const proofSubmitter = parseAddr(c.req.query('proofSubmitter'))
    const tx = await buildProveTxRequest(l2TxHash, proofSubmitter)
    return jsonBody(c, tx)
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

app.get('/withdrawals/:l2TxHash/tx/resolve-claim', async (c) => {
  try {
    const l2TxHash = parseHash(c.req.param('l2TxHash'))
    const proofSubmitter = parseAddr(c.req.query('proofSubmitter'))
    const tx = await buildResolveClaimTxRequest(l2TxHash, proofSubmitter)
    return jsonBody(c, tx)
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

app.get('/withdrawals/:l2TxHash/tx/resolve', async (c) => {
  try {
    const l2TxHash = parseHash(c.req.param('l2TxHash'))
    const proofSubmitter = parseAddr(c.req.query('proofSubmitter'))
    const tx = await buildResolveTxRequest(l2TxHash, proofSubmitter)
    return jsonBody(c, tx)
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

app.get('/withdrawals/:l2TxHash/tx/finalize', async (c) => {
  try {
    const l2TxHash = parseHash(c.req.param('l2TxHash'))
    const proofSubmitter = parseAddr(c.req.query('proofSubmitter'))
    const tx = await buildFinalizeTxRequest(l2TxHash, proofSubmitter)
    return jsonBody(c, tx)
  } catch (e) {
    return jsonBody(c, { error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

const port = appConfig.port
console.log(`withdraw-api listening on http://127.0.0.1:${port}`)
serve({ fetch: app.fetch, port })
