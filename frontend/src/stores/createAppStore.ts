import { create, type StateCreator } from 'zustand'
import { devtools } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'

export function createAppStore<State>() {
  return (
    name: string,
    initializer: StateCreator<State, [['zustand/devtools', never], ['zustand/immer', never]]>,
  ) => create<State>()(devtools(immer(initializer), { name, enabled: import.meta.env.DEV }))
}
