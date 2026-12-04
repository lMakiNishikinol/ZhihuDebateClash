type MemoryValue = {
  value: string
  expiresAt?: number
}

class MemoryStore {
  private readonly values = new Map<string, MemoryValue>()

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.values.get(key)
    if (!entry) {
      return undefined
    }
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.values.delete(key)
      return undefined
    }
    return JSON.parse(entry.value) as T
  }

  async set<T>(key: string, value: T, ttlMs?: number) {
    this.values.set(key, {
      value: JSON.stringify(value),
      expiresAt: ttlMs ? Date.now() + ttlMs : undefined,
    })
  }

  async delete(key: string) {
    this.values.delete(key)
  }
}

export const sharedStore = new MemoryStore()
