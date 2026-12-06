import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

interface StoredSession {
  expiresAt: number
  iv: string
  authTag: string
  ciphertext: string
}

interface SessionFile {
  version: 1
  sessions: Record<string, StoredSession>
}

const EMPTY_FILE: SessionFile = { version: 1, sessions: {} }

export class OAuthSessionStore<T extends { expiresAt: number }> {
  private readonly encryptionKey: Buffer
  private operation = Promise.resolve()

  constructor(
    private readonly filePath: string,
    encryptionSecret: string,
  ) {
    this.encryptionKey = createHash('sha256').update(encryptionSecret).digest()
  }

  async get(sessionId: string): Promise<T | undefined> {
    return this.serialized(async () => {
      const file = await this.readStore()
      const changed = removeExpired(file)
      const stored = file.sessions[sessionId]
      if (changed) {
        await this.writeStore(file)
      }
      if (!stored) {
        return undefined
      }

      try {
        return this.decrypt(stored)
      } catch {
        delete file.sessions[sessionId]
        await this.writeStore(file)
        return undefined
      }
    })
  }

  async set(sessionId: string, session: T) {
    await this.serialized(async () => {
      const file = await this.readStore()
      removeExpired(file)
      file.sessions[sessionId] = this.encrypt(session)
      await this.writeStore(file)
    })
  }

  async delete(sessionId: string) {
    await this.serialized(async () => {
      const file = await this.readStore()
      removeExpired(file)
      if (file.sessions[sessionId]) {
        delete file.sessions[sessionId]
        await this.writeStore(file)
      }
    })
  }

  private async serialized<R>(operation: () => Promise<R>): Promise<R> {
    const next = this.operation.then(operation, operation)
    this.operation = next.then(() => undefined, () => undefined)
    return next
  }

  private encrypt(session: T): StoredSession {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv)
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()])
    return {
      expiresAt: session.expiresAt,
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    }
  }

  private decrypt(stored: StoredSession): T {
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, Buffer.from(stored.iv, 'base64'))
    decipher.setAuthTag(Buffer.from(stored.authTag, 'base64'))
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(stored.ciphertext, 'base64')),
      decipher.final(),
    ])
    return JSON.parse(plaintext.toString('utf8')) as T
  }

  private async readStore(): Promise<SessionFile> {
    try {
      const parsed = JSON.parse(await readFile(this.filePath, 'utf8')) as Partial<SessionFile>
      if (parsed.version !== 1 || !parsed.sessions || typeof parsed.sessions !== 'object') {
        return structuredClone(EMPTY_FILE)
      }
      return { version: 1, sessions: parsed.sessions }
    } catch {
      return structuredClone(EMPTY_FILE)
    }
  }

  private async writeStore(file: SessionFile) {
    await mkdir(path.dirname(this.filePath), { recursive: true })
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`
    await writeFile(temporaryPath, JSON.stringify(file), { encoding: 'utf8', mode: 0o600 })
    await rename(temporaryPath, this.filePath)
  }
}

function removeExpired(file: SessionFile) {
  let changed = false
  for (const [sessionId, session] of Object.entries(file.sessions)) {
    if (!Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) {
      delete file.sessions[sessionId]
      changed = true
    }
  }
  return changed
}
