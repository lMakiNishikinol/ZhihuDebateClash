import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { OAuthSessionStore } from '../dist/services/oauthSessionStore.js'

test('OAuth session survives a new store instance without writing the token in plaintext', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'zhihu-oauth-session-'))
  const filePath = path.join(directory, 'sessions.json')
  const session = {
    accessToken: 'sensitive-oauth-token',
    expiresAt: Date.now() + 60_000,
    user: { uid: '123', fullname: '测试用户' },
  }

  try {
    await new OAuthSessionStore(filePath, 'app-key').set('session-id', session)
    const onDisk = await readFile(filePath, 'utf8')
    assert.equal(onDisk.includes(session.accessToken), false)

    const restored = await new OAuthSessionStore(filePath, 'app-key').get('session-id')
    assert.deepEqual(restored, session)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('expired OAuth sessions are removed instead of restored', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'zhihu-oauth-expired-'))
  const filePath = path.join(directory, 'sessions.json')

  try {
    const store = new OAuthSessionStore(filePath, 'app-key')
    await store.set('expired-session', { accessToken: 'expired', expiresAt: Date.now() - 1, user: {} })
    assert.equal(await store.get('expired-session'), undefined)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
