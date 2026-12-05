import { useEffect, useRef } from 'react'

export interface PointerParallax {
  /** 挂到要响应指针的容器上 */
  ref: React.RefObject<HTMLDivElement | null>
}

/**
 * 指针视差。
 *
 * 只写 CSS 变量（`--px` / `--py`，取值 -1~1），由样式决定各层位移多少，
 * 组件不参与计算——这样舞台的 3D 层次全在 CSS 里，React 侧只有一次
 * requestAnimationFrame 节流的写入。
 *
 * 细节：
 * - 监听 pointermove，用 rAF 合并到一帧，避免每个事件都触发样式重算；
 * - `prefers-reduced-motion` 时不注册监听；
 * - 指针离开后复位到 0，避免舞台歪着。
 */
export function usePointerParallax(): PointerParallax {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    let nextX = 0
    let nextY = 0

    const apply = () => {
      frame = 0
      node.style.setProperty('--px', nextX.toFixed(3))
      node.style.setProperty('--py', nextY.toFixed(3))
    }

    const onMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect()
      nextX = ((event.clientX - rect.left) / rect.width - 0.5) * 2
      nextY = ((event.clientY - rect.top) / rect.height - 0.5) * 2
      if (frame === 0) frame = requestAnimationFrame(apply)
    }

    const onLeave = () => {
      nextX = 0
      nextY = 0
      if (frame === 0) frame = requestAnimationFrame(apply)
    }

    node.addEventListener('pointermove', onMove)
    node.addEventListener('pointerleave', onLeave)

    return () => {
      node.removeEventListener('pointermove', onMove)
      node.removeEventListener('pointerleave', onLeave)
      if (frame !== 0) cancelAnimationFrame(frame)
    }
  }, [])

  return { ref }
}
