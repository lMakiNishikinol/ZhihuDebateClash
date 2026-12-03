import { create, type StateCreator } from 'zustand'
import { devtools } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { env } from '@/config/env'

/**
 * 统一的 Store 工厂：默认启用 Immer，开发环境启用 Zustand DevTools。
 *
 * 环境判断统一走 `@/config/env`，业务与基础设施代码不直接读 `import.meta.env`。
 */
export function createAppStore<State>() {
  return (
    name: string,
    initializer: StateCreator<State, [['zustand/devtools', never], ['zustand/immer', never]]>,
  ) => create<State>()(devtools(immer(initializer), { name, enabled: env.isDev }))
}
