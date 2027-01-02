import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import './auth.css'

/** Gold crescent logo matching luna-landing/assets/logo.svg. */
function AuthCrescentLogo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="auth-luna-gold"
          x1="4"
          y1="3"
          x2="27"
          y2="29"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#f7e6c4" />
          <stop offset="52%" stopColor="#e7bd64" />
          <stop offset="100%" stopColor="#a56e36" />
        </linearGradient>
      </defs>
      <path
        d="M23.6 20.8A11.2 11.2 0 0 1 11.2 8.4a11.2 11.2 0 0 1 2.2-6.7A13 13 0 1 0 30.3 18.6a11.2 11.2 0 0 1-6.7 2.2Z"
        fill="url(#auth-luna-gold)"
      />
    </svg>
  )
}

/** Split-screen auth layout on the dark-gold landing palette. */
export function AuthLayout() {
  return <AuthFrame />
}

export function AuthFrame({ children }: { children?: React.ReactNode }) {
  const { pathname } = useLocation()
  const isSignUp = pathname.includes('sign-up')
  const brandRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 1024px)').matches
      : false,
  )
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mqDesk = window.matchMedia('(min-width: 1024px)')
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onDesk = () => setIsDesktop(mqDesk.matches)
    const onReduce = () => setReducedMotion(mqReduce.matches)
    mqDesk.addEventListener('change', onDesk)
    mqReduce.addEventListener('change', onReduce)
    return () => {
      mqDesk.removeEventListener('change', onDesk)
      mqReduce.removeEventListener('change', onReduce)
    }
  }, [])

  /* Play bg-hud video ONLY on desktop (>=1024px), while visible, tab active, and motion allowed */
  useEffect(() => {
    const video = videoRef.current
    if (!video || !isDesktop || reducedMotion) return

    let visible = true
    const syncPlayback = () => {
      if (visible && !document.hidden) {
        const p = video.play()
        if (p && typeof p.catch === 'function') p.catch(() => {})
      } else if (!video.paused) {
        video.pause()
      }
    }

    const observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(
            (entries) => {
              visible = entries[0]?.isIntersecting ?? false
              syncPlayback()
            },
            { threshold: 0.05 },
          )
        : null

    if (observer) observer.observe(video)
    document.addEventListener('visibilitychange', syncPlayback)
    syncPlayback()

    return () => {
      if (observer) observer.disconnect()
      document.removeEventListener('visibilitychange', syncPlayback)
      if (!video.paused) video.pause()
    }
  }, [isDesktop, reducedMotion])

  /* Light mouse parallax (max 12px) on desktop brand panel */
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDesktop || reducedMotion || e.pointerType === 'touch') return
    const el = brandRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
    const px = Math.max(-12, Math.min(12, nx * 12))
    const py = Math.max(-12, Math.min(12, ny * 12))
    el.style.setProperty('--auth-px', `${px.toFixed(1)}px`)
    el.style.setProperty('--auth-py', `${py.toFixed(1)}px`)
  }

  const handlePointerLeave = () => {
    const el = brandRef.current
    if (!el) return
    el.style.setProperty('--auth-px', '0px')
    el.style.setProperty('--auth-py', '0px')
  }

  const headline = isSignUp ? 'Pick your college and find your team.' : 'Find your hackathon team.'
  const supporting = isSignUp
    ? 'Join your campus space, claim an open role, and build with people who show up.'
    : 'Track live hackathons, spot open teammate slots at your college, and chat in focused rooms.'

  return (
    <div className="auth-theme flex min-h-dvh w-full flex-col lg:grid lg:grid-cols-[55fr_45fr]">
      {/* LEFT BRAND PANEL (short banner <1024px; compact logo + 1 line <640px) */}
      <aside
        ref={brandRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label="Luna Space overview"
        className="auth-brand-panel flex shrink-0 flex-col justify-between px-5 py-6 sm:min-h-[200px] sm:px-8 sm:py-7 lg:min-h-dvh lg:px-12 lg:py-10 xl:px-14"
      >
        {/* Background: video on desktop (>=1024px, motion allowed), poster-only on mobile/tablet/reduced-motion */}
        {isDesktop && !reducedMotion ? (
          <video
            ref={videoRef}
            className="auth-brand-media"
            muted
            loop
            playsInline
            preload="metadata"
            poster="/auth/bg-hud.jpg"
            aria-hidden="true"
          >
            <source src="/auth/bg-hud.webm" type="video/webm" />
            <source src="/auth/bg-hud.mp4" type="video/mp4" />
          </video>
        ) : (
          <img
            src="/auth/bg-hud.jpg"
            alt=""
            width={1920}
            height={1080}
            aria-hidden="true"
            className="auth-brand-media"
          />
        )}
        <div className="auth-brand-scrim" aria-hidden="true" />

        {/* Top-left wordmark */}
        <div className="relative z-10 flex items-center gap-2.5">
          <AuthCrescentLogo className="size-6 sm:size-7" />
          <span className="text-[15px] font-medium tracking-[0.08em] uppercase text-text">
            LUNA SPACE
          </span>
        </div>

        {/* Center copy + desktop floating sample preview cards */}
        <div className="relative z-10 mt-4 sm:mt-6 lg:my-auto lg:py-10">
          <p className="max-w-[18ch] text-[22px] leading-[1.15] font-medium tracking-[-0.025em] text-text sm:max-w-[22ch] sm:text-[28px] lg:text-[42px] lg:leading-[1.1] xl:text-[46px]">
            {headline}
          </p>
          <p className="mt-2.5 hidden max-w-[44ch] text-[15px] leading-[1.55] text-text-secondary sm:block lg:mt-4 lg:text-[16px]">
            {supporting}
          </p>

          {/* 3 small floating sample cards (desktop >= 1024px only) */}
          <div className="mt-10 hidden lg:block" aria-label="Sample preview">
            <div className="grid max-w-[500px] grid-cols-12 gap-3.5">
              {/* Card 1: Team looking for a designer + 4 slot pips (2 filled) */}
              <div className="auth-parallax-1 col-span-12">
                <div className="auth-float-card auth-drift-1 flex items-center justify-between gap-4 px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-text">
                      Team looking for a designer
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">Campus Build Weekend</p>
                  </div>
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    aria-label="2 of 4 slots filled"
                  >
                    <span className="auth-pip-filled grid size-6 place-items-center rounded-full text-[10px] font-semibold">
                      A
                    </span>
                    <span className="auth-pip-filled grid size-6 place-items-center rounded-full text-[10px] font-semibold">
                      K
                    </span>
                    <span
                      className="auth-pip-empty grid size-6 place-items-center rounded-full text-[11px]"
                      aria-hidden="true"
                    >
                      +
                    </span>
                    <span
                      className="auth-pip-empty grid size-6 place-items-center rounded-full text-[11px]"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: 42 hackathons live */}
              <div className="auth-parallax-2 col-span-6">
                <div className="auth-float-card auth-drift-2 px-4 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
                    <p className="text-[14px] font-medium text-text">42 hackathons live</p>
                  </div>
                  <p className="mt-1 text-[12px] text-muted">Deadlines &amp; tracks synced</p>
                </div>
              </div>

              {/* Card 3: Hackathon room 38 / 50 */}
              <div className="auth-parallax-3 col-span-6">
                <div className="auth-float-card auth-drift-3 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-medium text-text">Hackathon room</p>
                    <span className="rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      38 / 50
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-muted">#autumn-build-room</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden lg:block" aria-hidden="true" />
      </aside>

      {/* RIGHT FORM PANEL (#120d08, centered max-w-[380px], no outer card box) */}
      <main
        id="main"
        className="auth-form-panel flex flex-1 flex-col items-center justify-center px-5 py-8 sm:px-8 sm:py-12 lg:px-10"
      >
        <div className="w-full max-w-[380px]">{children ?? <Outlet />}</div>
      </main>
    </div>
  )
}
