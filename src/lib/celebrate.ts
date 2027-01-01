import { useCallback, useEffect, useState } from 'react'

// ---------------------------------------------------------------------------
// Completion Sounds Preference (persisted per user, default ON)
// ---------------------------------------------------------------------------

const SOUND_EVENT = 'luna:completion-sounds-changed'

function soundKey(userId?: string): string {
  return `luna.prefs.completionSounds.v1.${userId ?? 'default'}`
}

export function readCompletionSounds(userId?: string): boolean {
  try {
    const raw = localStorage.getItem(soundKey(userId))
    return raw === null ? true : raw !== 'false'
  } catch {
    return true
  }
}

export function saveCompletionSounds(enabled: boolean, userId?: string): void {
  try {
    localStorage.setItem(soundKey(userId), enabled ? 'true' : 'false')
  } catch {
    // Ignore storage errors in private browsing.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: { userId, enabled } }))
  }
}

/** Shared hook keeping Settings and My tasks header mute button in sync. */
export function useCompletionSounds(userId?: string) {
  const [enabled, setEnabled] = useState<boolean>(() => readCompletionSounds(userId))

  useEffect(() => {
    const sync = () => setEnabled(readCompletionSounds(userId))
    sync()
    window.addEventListener(SOUND_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SOUND_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [userId])

  const setSounds = useCallback(
    (next: boolean) => {
      setEnabled(next)
      saveCompletionSounds(next, userId)
    },
    [userId],
  )

  const toggle = useCallback(() => {
    setSounds(!enabled)
  }, [enabled, setSounds])

  return { enabled, setSounds, toggle }
}

// ---------------------------------------------------------------------------
// Web Audio API Synthesizer (original chime + streak pitch raise + flourish)
// ---------------------------------------------------------------------------

const STREAK_WINDOW_MS = 4000
const MAX_STREAK_SEMITONES = 5
const MAX_CONCURRENT_SOUNDS = 3
const MASTER_GAIN = 0.16

let audioCtx: AudioContext | null = null
let activeSounds = 0
let lastCompletedMs = 0
let streakStep = 0

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) {
    try {
      audioCtx = new Ctor()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined)
  }
  return audioCtx
}

function playCompletionSound(allClear: boolean): void {
  const ctx = getAudioContext()
  if (!ctx || activeSounds >= MAX_CONCURRENT_SOUNDS) return

  const nowMs = Date.now()
  if (nowMs - lastCompletedMs <= STREAK_WINDOW_MS) {
    streakStep = Math.min(streakStep + 1, MAX_STREAK_SEMITONES)
  } else {
    streakStep = 0
  }
  lastCompletedMs = nowMs

  const pitchRatio = Math.pow(2, streakStep / 12)
  const t0 = ctx.currentTime
  activeSounds++

  const master = ctx.createGain()
  master.gain.setValueAtTime(MASTER_GAIN, t0)
  master.connect(ctx.destination)

  const scheduleTone = (
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    endFreq?: number,
  ) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    const start = t0 + startOffset
    osc.frequency.setValueAtTime(freq, start)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration)
    }
    g.gain.setValueAtTime(0.0001, start)
    g.gain.linearRampToValueAtTime(peakGain, start + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(start)
    osc.stop(start + duration + 0.02)
    osc.onended = () => {
      osc.disconnect()
      g.disconnect()
    }
  }

  // Faint tactile "pop" at the start
  scheduleTone(320 * pitchRatio, 0, 0.045, 0.25, 'sine', 120 * pitchRatio)

  if (allClear) {
    // Richer three-note flourish (E5 -> G#5 -> B5 + E6 sparkle)
    scheduleTone(659.25, 0.02, 0.28, 0.55, 'triangle')
    scheduleTone(830.61, 0.11, 0.3, 0.55, 'triangle')
    scheduleTone(987.77, 0.2, 0.38, 0.65, 'sine')
    scheduleTone(1318.51, 0.24, 0.34, 0.28, 'sine')
    window.setTimeout(() => {
      master.disconnect()
      activeSounds = Math.max(0, activeSounds - 1)
    }, 660)
  } else {
    // Bright two-note rising chime (E5 -> B5) + subtle high sparkle (E6)
    scheduleTone(659.25 * pitchRatio, 0.02, 0.24, 0.55, 'sine')
    scheduleTone(987.77 * pitchRatio, 0.105, 0.27, 0.62, 'sine')
    scheduleTone(1318.51 * pitchRatio, 0.14, 0.19, 0.22, 'sine')
    window.setTimeout(() => {
      master.disconnect()
      activeSounds = Math.max(0, activeSounds - 1)
    }, 450)
  }
}

// ---------------------------------------------------------------------------
// Lightweight On-Demand Canvas Confetti (gold / amber / cream, capped at 120)
// ---------------------------------------------------------------------------

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  aspect: number
  color: string
  angle: number
  spin: number
  age: number
  life: number
}

const CONFETTI_COLORS = ['#f5a524', '#fbbf24', '#fcd34d', '#fef3c7', '#fffbeb', '#d97706'] as const
const MAX_PARTICLES = 120

let canvasEl: HTMLCanvasElement | null = null
let rafId: number | null = null
let lastFrameMs = 0
let particles: Particle[] = []

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function ensureCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (!canvasEl) {
    canvasEl = document.createElement('canvas')
    canvasEl.setAttribute('aria-hidden', 'true')
    canvasEl.dataset.testid = 'celebration-confetti'
    Object.assign(canvasEl.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      pointerEvents: 'none',
      zIndex: '9999',
    })
    document.body.appendChild(canvasEl)
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  if (canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
    canvasEl.width = Math.round(w * dpr)
    canvasEl.height = Math.round(h * dpr)
  }
  return canvasEl
}

function teardownCanvas() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  if (canvasEl) {
    canvasEl.remove()
    canvasEl = null
  }
}

function tickConfetti(now: number) {
  const dt = Math.min((now - lastFrameMs) / 1000, 0.05)
  lastFrameMs = now

  const canvas = canvasEl
  if (!canvas) {
    particles = []
    rafId = null
    return
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    teardownCanvas()
    return
  }

  const dpr = canvas.width / Math.max(1, window.innerWidth)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

  const alive: Particle[] = []
  for (const p of particles) {
    p.age += dt
    if (p.age >= p.life) continue
    p.vy += 680 * dt // gravity
    p.vx *= 1 - 1.8 * dt // air drag
    p.vy *= 1 - 0.6 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.angle += p.spin * dt

    const progress = p.age / p.life
    const alpha = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35)

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(p.x, p.y)
    ctx.rotate(p.angle)
    ctx.fillStyle = p.color
    ctx.fillRect(-p.size / 2, (-p.size * p.aspect) / 2, p.size, p.size * p.aspect)
    ctx.restore()

    alive.push(p)
  }

  particles = alive
  if (particles.length > 0) {
    rafId = requestAnimationFrame(tickConfetti)
  } else {
    teardownCanvas()
  }
}

function spawnConfetti(originX: number, originY: number, count: number): void {
  if (prefersReducedMotion()) return
  const canvas = ensureCanvas()
  if (!canvas) return

  const available = Math.max(0, MAX_PARTICLES - particles.length)
  const toSpawn = Math.min(count, available)

  for (let i = 0; i < toSpawn; i++) {
    const spread = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45
    const speed = 130 + Math.random() * 230
    particles.push({
      x: originX,
      y: originY,
      vx: Math.cos(spread) * speed,
      vy: Math.sin(spread) * speed - 65,
      size: 4.5 + Math.random() * 3.5,
      aspect: 0.45 + Math.random() * 0.5,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]!,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 14,
      age: 0,
      life: 0.58 + Math.random() * 0.22,
    })
  }

  if (rafId === null && particles.length > 0) {
    lastFrameMs = performance.now()
    rafId = requestAnimationFrame(tickConfetti)
  }
}

// ---------------------------------------------------------------------------
// Public celebrate() API
// ---------------------------------------------------------------------------

export interface CelebrateOptions {
  /** Checkbox element to fire confetti from; falls back to viewport center. */
  originEl?: HTMLElement | null
  /** Bigger burst + richer 3-note flourish when the last open task is completed. */
  allClear?: boolean
  /** Whether completion sounds are enabled for this user. */
  soundEnabled?: boolean
}

export function celebrate({
  originEl,
  allClear = false,
  soundEnabled = true,
}: CelebrateOptions = {}): void {
  if (typeof window === 'undefined') return

  let x = window.innerWidth * 0.5
  let y = window.innerHeight * 0.35
  if (originEl) {
    const rect = originEl.getBoundingClientRect()
    x = rect.left + rect.width / 2
    y = rect.top + rect.height / 2
  }

  spawnConfetti(x, y, allClear ? 34 : 22)

  if (soundEnabled) {
    playCompletionSound(allClear)
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(12)
    } catch {
      // Haptics unsupported or blocked.
    }
  }
}
