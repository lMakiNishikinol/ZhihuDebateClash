import { describe, expect, it } from 'vitest'
import { applyTheme, isThemeMode, readStoredTheme, resolveTheme, writeStoredTheme } from './theme'
import { THEME_STORAGE_KEY } from '@/constants/app'

/** 用内存对象代替 localStorage，便于验证读写与异常分支。 */
function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial))

  return {
    get length() {
      return map.size
    },
    clear: () => {
      map.clear()
    },
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

const blockedStorage: Storage = {
  length: 0,
  clear: () => {
    throw new Error('storage blocked')
  },
  getItem: () => {
    throw new Error('storage blocked')
  },
  key: () => null,
  removeItem: () => {
    throw new Error('storage blocked')
  },
  setItem: () => {
    throw new Error('storage blocked')
  },
}

describe('主题偏好', () => {
  it('isThemeMode 只接受三种约定取值', () => {
    expect(isThemeMode('light')).toBe(true)
    expect(isThemeMode('dark')).toBe(true)
    expect(isThemeMode('system')).toBe(true)
    expect(isThemeMode('DARK')).toBe(false)
    expect(isThemeMode('')).toBe(false)
    expect(isThemeMode(null)).toBe(false)
    expect(isThemeMode(1)).toBe(false)
  })

  it('resolveTheme 展开 system 偏好', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('读取已存偏好，非法值与缺失值回退 system', () => {
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'dark' }))).toBe('dark')
    expect(readStoredTheme(createMemoryStorage({ [THEME_STORAGE_KEY]: 'blue' }))).toBe('system')
    expect(readStoredTheme(createMemoryStorage())).toBe('system')
  })

  it('存储不可用时读取与写入都不抛异常', () => {
    expect(readStoredTheme(blockedStorage)).toBe('system')
    expect(() => {
      writeStoredTheme('dark', blockedStorage)
    }).not.toThrow()
    expect(readStoredTheme(null)).toBe('system')
  })

  it('写入后能读回同一个偏好', () => {
    const storage = createMemoryStorage()

    writeStoredTheme('light', storage)

    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(readStoredTheme(storage)).toBe('light')
  })

  it('applyTheme 切换 dark 类与 data-theme 标记', () => {
    const root = document.createElement('div')

    applyTheme('dark', root)
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.dataset.theme).toBe('dark')

    applyTheme('light', root)
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.dataset.theme).toBe('light')
  })
})
