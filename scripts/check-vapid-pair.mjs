#!/usr/bin/env node
/**
 * Sprawdza, czy para VAPID (publiczny + prywatny) jest zgodna.
 *
 * Użycie:
 *   node scripts/check-vapid-pair.mjs
 *   node scripts/check-vapid-pair.mjs <publicKey> <privateKey>
 *
 * Kolejność źródeł: argumenty CLI → zmienne środowiskowe → lokalny .env.
 * Skrypt NIGDY nie wypisuje klucza prywatnego.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

function loadDotEnv() {
  const file = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(file)) return {}
  const out = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m) continue
    out[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
  return out
}

const env = loadDotEnv()
const [, , argPub, argPriv] = process.argv

const pub =
  argPub || process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || env.VITE_VAPID_PUBLIC_KEY || ''
const priv = argPriv || process.env.VAPID_PRIVATE_KEY || env.VAPID_PRIVATE_KEY || ''

function b64urlToBuffer(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(b64 + '='.repeat((4 - (b64.length % 4)) % 4), 'base64')
}

function bufferToB64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

if (!pub || !priv) {
  console.error('Brak kluczy. Ustaw VITE_VAPID_PUBLIC_KEY i VAPID_PRIVATE_KEY w .env albo podaj argumenty.')
  process.exit(2)
}

let derived = ''
let error = ''
try {
  const privBuf = b64urlToBuffer(priv)
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.setPrivateKey(privBuf)
  derived = bufferToB64url(ecdh.getPublicKey())
} catch (e) {
  error = String(e?.message || e)
}

const match = !!derived && derived === pub

console.log(
  JSON.stringify(
    {
      publicKey: pub,
      derivedPublicKey: derived,
      privateKeyBytes: priv ? b64urlToBuffer(priv).length : 0,
      match,
      error,
      verdict: match
        ? 'OK — para zgodna, push nie powinien zwracać 403 z powodu VAPID.'
        : 'BŁĄD — publiczny nie pasuje do prywatnego. Wygeneruj nową parę i zaktualizuj klienta + sekrety.',
    },
    null,
    2,
  ),
)

process.exit(match ? 0 : 1)
