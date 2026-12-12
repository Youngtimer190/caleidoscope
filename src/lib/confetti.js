// Lightweight canvas confetti — no dependencies.
// fire() throws a burst of particles that fall with gravity and fade out.
// Respects prefers-reduced-motion, stacks bursts safely, cleans up itself.

const COLORS = ['#34d399', '#10b981', '#fbbf24', '#f472b6', '#60a5fa', '#a78bfa', '#fb7185']
const MAX_PARTICLES = 160
// Safety cap only — the loop normally ends when particles fade out on their own.
const HARD_CAP_MS = 5000

let canvas = null
let ctx = null
let particles = []
let rafId = null
let burstStart = 0
let reduceMotion = false

function ensureCanvas() {
  const existing = document.getElementById('app-confetti')
  if (existing) {
    canvas = existing
  } else {
    canvas = document.createElement('canvas')
    canvas.id = 'app-confetti'
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      pointerEvents: 'none',
      zIndex: '9999',
    })
    document.body.appendChild(canvas)
  }
  ctx = canvas.getContext('2d')
}

function resizeCanvas() {
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = window.innerWidth * dpr
  canvas.height = window.innerHeight * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function spawnBurst(x, y) {
  const count = Math.min(90, MAX_PARTICLES - particles.length)
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = reduceMotion ? 1 + Math.random() * 2 : 4 + Math.random() * 8
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (reduceMotion ? 1 : 4), // slight upward bias
      size: 5 + Math.random() * 5,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      rotation: Math.random() * Math.PI * 2,
      spin: reduceMotion ? 0 : (Math.random() - 0.5) * 0.3,
      shape: Math.random() < 0.5 ? 'rect' : 'circle',
      life: 1,
    })
  }
}

function tick(now) {
  const dt = 1 / 60
  particles = particles.filter((p) => p.life > 0 && p.y < window.innerHeight + 40)
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

  for (const p of particles) {
    p.vy += reduceMotion ? 0.05 : 0.22 // gravity
    p.vx *= 0.99
    p.x += p.vx
    p.y += p.vy
    p.rotation += p.spin
    p.life -= 0.006

    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5))
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rotation)
    ctx.fillStyle = p.color
    if (p.shape === 'rect') {
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
    } else {
      ctx.beginPath()
      ctx.arc(0, 0, p.size / 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  if (particles.length > 0 && now - burstStart < HARD_CAP_MS) {
    rafId = requestAnimationFrame(tick)
  } else {
    rafId = null
    if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
  }
}

/**
 * Fire a confetti burst.
 * @param {number} [x] origin x in px (default: center of viewport)
 * @param {number} [y] origin y in px (default: upper third of viewport)
 */
export function fireConfetti(x, y) {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  ensureCanvas()
  resizeCanvas()

  const originX = x ?? window.innerWidth / 2
  const originY = y ?? window.innerHeight / 3

  spawnBurst(originX, originY)
  burstStart = performance.now()
  if (rafId === null) rafId = requestAnimationFrame(tick)
}