import { useEffect, useRef } from 'react'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import styles from './ParticleBackground.module.css'

interface Particle {
  x: number
  y: number
  dx: number
  dy: number
}

const LINK_DISTANCE = 100
const MAX_PARTICLES = 220

export default function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const particles: Particle[] = []
    const ink = getComputedStyle(canvas).color
    let count = 0
    let frame = 0

    const addParticle = () => {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        dx: 0.5 - Math.random(),
        dy: 0.5 - Math.random(),
      })
    }

    const paint = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = ink
      ctx.strokeStyle = ink
      ctx.lineWidth = 1

      for (const [i, particle] of particles.entries()) {
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.arc(particle.x, particle.y, 2, 0, Math.PI * 2)
        ctx.fill()

        for (let j = i + 1; j < particles.length; j++) {
          const other = particles[j]!
          const dx = particle.x - other.x
          const dy = particle.y - other.y
          const distanceSquared = dx * dx + dy * dy
          if (distanceSquared >= LINK_DISTANCE ** 2) continue

          ctx.globalAlpha = 1 - Math.sqrt(distanceSquared) / (2 * LINK_DISTANCE)
          ctx.beginPath()
          ctx.moveTo(particle.x, particle.y)
          ctx.lineTo(other.x, other.y)
          ctx.stroke()
        }
      }

      ctx.globalAlpha = 1
    }

    const resize = () => {
      canvas.width = canvas.clientWidth
      canvas.height = canvas.clientHeight
      count = Math.min(MAX_PARTICLES, Math.floor((canvas.width * canvas.height) / 10_000))
      particles.length = Math.min(particles.length, count)

      if (reducedMotion) {
        particles.length = 0
        while (particles.length < count) addParticle()
        paint()
      }
    }

    const animate = () => {
      if (particles.length < count) addParticle()

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i]!
        particle.x += particle.dx
        particle.y += particle.dy
        if (
          particle.x < 0 ||
          particle.x > canvas.width ||
          particle.y < 0 ||
          particle.y > canvas.height
        ) {
          particles.splice(i, 1)
        }
      }

      paint()
      frame = requestAnimationFrame(animate)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    if (!reducedMotion) frame = requestAnimationFrame(animate)

    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [reducedMotion])

  return <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
}
