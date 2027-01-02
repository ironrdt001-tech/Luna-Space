/* ============================================================================
   LUNA SPACE LANDING — 2-BEAT STICKY SCROLL STORY (~3vh)
   Beat 1 (Hero over gold fibre fan) -> Beat 2 ("One Space. Every Hackathon."
   over node/brush) -> fibres fade completely to #0e0904 at tau=11.6 (s=7.6)
   and the sticky stage unpins seamlessly into How It Works.
   ============================================================================ */
;(function (global) {
  'use strict'

  var F = global.LUNA_FIBRES
  if (!F) return

  var clamp = F.clamp
  var lerp = F.lerp
  var seg = F.seg
  var eo = F.eo
  var track = F.track

  var HAS_REDUCE_FLAG = document.documentElement.classList.contains('lp-reduce')
  var HAS_NOWEBGL_FLAG = document.documentElement.classList.contains('lp-nowebgl')
  var HAS_MOBILE_FLAG = document.documentElement.classList.contains('lp-mobile')
  var RM = Boolean(
    HAS_REDUCE_FLAG ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  )
  function isCoarseOrMobile() {
    if (HAS_MOBILE_FLAG) return true
    return Boolean(
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 820,
    )
  }
  function isWeakMobileHardware() {
    if (!isCoarseOrMobile()) return false
    var mem = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : 0
    var cores =
      typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0
    return (mem > 0 && mem <= 2) || (cores > 0 && cores <= 2)
  }
  var $ = function (s) {
    return document.querySelector(s)
  }

  /* Scroll -> reel time map ending at tau=11.6 (story s=7.6, ~3vh total track) */
  var MAP_S = [0, 2.5, 3.0, 7.6]
  var MAP_T = [3.2, 5.7, 7.0, 11.6]
  var END = MAP_S[MAP_S.length - 1] /* 7.6 */

  function storyToTau(s) {
    for (var i = 0; i < MAP_S.length - 1; i++) {
      if (s <= MAP_S[i + 1]) {
        return lerp(MAP_T[i], MAP_T[i + 1], (s - MAP_S[i]) / (MAP_S[i + 1] - MAP_S[i]))
      }
    }
    return MAP_T[MAP_T.length - 1]
  }

  /* Glyph scramble ONLY for Hero H1 & Beat 2 H2 (screen readers read aria-label) */
  var GL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  function scrambler(el, lineDelays) {
    if (!el) {
      return {
        reset: function () {},
        play: function () {},
        done: function () {},
        tick: function () {},
      }
    }
    var lines = (el.dataset.lines || '').split('|')
    var spans = Array.prototype.slice.call(el.querySelectorAll('.lp-ln'))
    var start = null

    return {
      reset: function () {
        start = null
        for (var i = 0; i < spans.length; i++) spans[i].textContent = ''
        el.style.opacity = '0'
      },
      play: function (now) {
        start = now
        el.style.opacity = '1'
      },
      done: function () {
        start = -1e9
        el.style.opacity = '1'
        for (var i = 0; i < spans.length; i++) spans[i].textContent = lines[i] || ''
      },
      tick: function (now) {
        if (start === null) return
        var t = (now - start) / 1000
        for (var i = 0; i < spans.length; i++) {
          var sp = spans[i]
          var txt = lines[i] || ''
          var lt = t - (lineDelays[i] || 0)
          var dur = 0.028 * Math.max(1, txt.length)
          if (lt < 0) {
            if (sp.textContent) sp.textContent = ''
            continue
          }
          var resolved = Math.floor(clamp(lt / dur) * txt.length * 1.0001)
          if (resolved >= txt.length) {
            if (sp.textContent !== txt) sp.textContent = txt
            continue
          }
          var seed = Math.floor(t * 30)
          var tail = ''
          for (var k = resolved; k < txt.length; k++) {
            var c = txt[k]
            tail += c === ' ' ? ' ' : GL[(k * 7 + seed * 13 + i * 3) % GL.length]
          }
          sp.innerHTML =
            txt.slice(0, resolved).replace(/&/g, '&amp;').replace(/</g, '&lt;') +
            '<span class="lp-sc">' +
            tail +
            '</span>'
        }
      },
    }
  }

  function bootStory() {
    var storyEl = $('#story')
    var stageEl = $('#lp-stage')
    var canvas = $('#lp-gl')
    var fallbackEl = $('#lp-gl-fallback')
    if (!storyEl || !stageEl || !canvas) return

    var hero = $('#lp-hero')
    var secB = $('#lp-secB')
    var heroEyebrow = $('#lp-hero .lp-eyebrow')
    var heroP = $('#lp-hero .lp-p')
    var pri = $('#lp-hero .lp-btn-pri')
    var sec = $('#lp-hero .lp-btn-sec')
    var scrollHint = $('#lp-scroll-hint')
    var bEyebrow = $('#lp-secB .lp-eyebrow')
    var bP = $('#lp-secB .lp-p')

    var heroH = scrambler($('#lp-hero .lp-h'), [0, 0.27])
    var bH = scrambler($('#lp-secB .lp-h'), [0, 0.27])

    var permanentlyDisabled = Boolean(RM || HAS_NOWEBGL_FLAG || isWeakMobileHardware())
    var contextLost = false
    var engine = permanentlyDisabled ? null : F.create(canvas)
    if (engine && engine.isSoftwareRenderer && engine.isSoftwareRenderer()) {
      engine.dispose()
      engine = null
      permanentlyDisabled = true
    }

    function showPosterFallback() {
      document.documentElement.classList.add('lp-no-gl')
      if (fallbackEl) fallbackEl.hidden = false
    }

    function hidePosterFallback() {
      document.documentElement.classList.remove('lp-no-gl')
      if (fallbackEl) fallbackEl.hidden = true
    }

    if (!engine) {
      showPosterFallback()
    }

    var K = 1
    var maxScroll = 1
    var lastWinW = window.innerWidth
    var lockedVh = window.innerHeight
    var lastCanvasH = window.innerHeight

    function sizeStory(forceTrack) {
      var curW = window.innerWidth
      var curH = window.innerHeight
      var widthChanged = Math.abs(curW - lastWinW) >= 2
      /* On touch phones, address-bar collapse/expand changes innerHeight only.
         Keep the scroll track height stable across height-only resizes to prevent
         mid-scroll jumps and FBO churn; recalculate fully on width/orientation change
         or any desktop resize. */
      var recalcTrack = Boolean(forceTrack || !isCoarseOrMobile() || widthChanged)
      if (recalcTrack) {
        lastWinW = curW
        lockedVh = curH
        if (RM) {
          storyEl.style.height = 'auto'
          K = 1
          maxScroll = 1
        } else {
          /* 7.6 * 0.265 * vh = ~2.01vh travel + 1vh stage = ~3.01vh total intro height */
          K = lockedVh * 0.265
          maxScroll = END * K
          storyEl.style.height = maxScroll + lockedVh + 'px'
        }
      }
      if (engine && !contextLost) {
        var stageH = stageEl.clientHeight || curH
        if (recalcTrack || Math.abs(stageH - lastCanvasH) > 2) {
          lastCanvasH = stageH
          engine.resize(curW, stageH)
        }
      }
    }
    sizeStory(true)

    if (RM) {
      heroH.done()
      bH.done()
      if (heroEyebrow) heroEyebrow.style.opacity = '1'
      if (pri) {
        pri.style.opacity = '1'
        pri.style.clipPath = 'none'
      }
      if (heroP) heroP.style.opacity = '1'
      if (sec) sec.style.opacity = '1'
      if (bEyebrow) bEyebrow.style.opacity = '1'
      if (bP) bP.style.opacity = '1'
      return
    }

    heroH.reset()
    bH.reset()

    var heroUp = track([
      [3.2, 0],
      [3.9, 1],
    ])
    var bUp = track([
      [9.3, 0],
      [11.35, 1],
    ])

    var bOn = false
    var bTextStart = 1e12
    var t0 = null
    var heroPlayed = false

    function domState(tau, now) {
      var vh = window.innerHeight
      var hOp = 1 - seg(tau, 3.6, 3.95)
      hero.style.transform = 'translate3d(0,' + -heroUp(tau) * vh * 0.65 + 'px,0)'
      hero.style.opacity = String(hOp)
      hero.style.pointerEvents = hOp > 0.15 ? 'auto' : 'none'

      /* Hero-only "scroll to explore" hint appears crisply and fades as soon as scrolling begins */
      if (scrollHint) {
        var introFade = t0 === null ? 0 : clamp(((now - t0) / 1000 - 0.72) / 0.36)
        var hintOp = introFade * (1 - seg(tau, 3.22, 3.55))
        scrollHint.style.opacity = String(hintOp)
      }

      /* Beat 2 enters cleanly with the node brush and holds smoothly up to the handoff at tau=11.45 */
      if (tau >= 4.75 && !bOn) {
        bOn = true
        bH.play(now)
        bTextStart = now + 220
      }
      if (tau < 4.65 && bOn) {
        bOn = false
        bH.reset()
      }
      var bFadeOut = 1 - seg(tau, 10.1, 11.42)
      secB.style.transform = 'translate3d(0,' + -bUp(tau) * vh * 0.42 + 'px,0)'
      secB.style.opacity = bOn ? String(bFadeOut) : '0'
      if (bEyebrow)
        bEyebrow.style.opacity = bOn ? String(clamp((now - (bTextStart - 220)) / 300)) : '0'
      if (bP) bP.style.opacity = bOn ? String(clamp((now - bTextStart) / 360)) : '0'
    }

    function runIntro(now) {
      var t = (now - t0) / 1000
      if (heroEyebrow) heroEyebrow.style.opacity = String(clamp((t - 0.12) / 0.28))
      if (t >= 0.15 && !heroPlayed) {
        heroPlayed = true
        heroH.play(now)
      }
      var pg = eo(clamp((t - 0.83) / 0.3))
      if (pri) {
        pri.style.opacity = pg > 0 ? '1' : '0'
        pri.style.clipPath = 'inset(0 ' + (1 - pg) * 100 + '% 0 0 round 999px)'
      }
      if (heroP) heroP.style.opacity = String(clamp((t - 0.97) / 0.33))
      if (sec) sec.style.opacity = String(clamp((t - 1.17) / 0.16))
      return t
    }

    function readTargetS() {
      var rect = storyEl.getBoundingClientRect()
      var scrolled = clamp(-rect.top, 0, maxScroll)
      return scrolled / K
    }

    var sSm = readTargetS()
    var last = null
    var rafId = null
    var storyVisible = true
    var warmupFrames = 0
    var perfFrames = 0
    var perfStart = null
    var perfWorkMs = 0
    var perfChecked = false

    function tick(now) {
      rafId = null
      if (!storyVisible || document.hidden) {
        last = null
        perfStart = null
        perfFrames = 0
        perfWorkMs = 0
        return
      }
      if (t0 === null) t0 = now
      var dt = last === null ? 16.7 : Math.min(64, now - last)
      last = now

      var workStart = engine && !contextLost && !perfChecked ? performance.now() : 0

      var target = readTargetS()
      sSm = target + (sSm - target) * Math.exp(-dt / 150)
      if (Math.abs(target - sSm) < 0.0004) sSm = target

      var it = runIntro(now)
      var tau = storyToTau(sSm)

      heroH.tick(now)
      bH.tick(now)
      domState(tau, now)

      if (engine && !contextLost) engine.render(tau, it, now / 1000, sSm, false)

      if (engine && !contextLost && !perfChecked) {
        var frameWork = performance.now() - workStart
        warmupFrames++
        if (warmupFrames > 6) {
          if (perfStart === null) perfStart = now
          perfFrames++
          perfWorkMs += frameWork
          if (now - perfStart >= 1000) {
            perfChecked = true
            var fps = (perfFrames * 1000) / (now - perfStart)
            var avgWork = perfWorkMs / Math.max(1, perfFrames)
            var mobileLike = isCoarseOrMobile()
            /* Desktop: fall back only below 30fps.
               Mobile / coarse pointer: protect mid-range Androids below 38fps
               or when throttled main-thread frame work exceeds 1.8ms/frame. */
            var tooSlow = mobileLike ? fps < 38 || avgWork > 1.8 : fps < 30
            if (tooSlow) {
              if (engine.dispose) engine.dispose()
              engine = null
              permanentlyDisabled = true
              showPosterFallback()
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick)
    }

    function ensureLoop() {
      if (rafId === null && storyVisible && !document.hidden) {
        last = null
        rafId = requestAnimationFrame(tick)
      }
    }

    /* Handle WebGL context loss & restore (phone lock, background tab, memory reclaim) */
    canvas.addEventListener(
      'webglcontextlost',
      function (e) {
        e.preventDefault()
        contextLost = true
        showPosterFallback()
      },
      false,
    )

    canvas.addEventListener(
      'webglcontextrestored',
      function () {
        contextLost = false
        if (permanentlyDisabled) return
        var rebuilt = F.create(canvas)
        if (rebuilt && !(rebuilt.isSoftwareRenderer && rebuilt.isSoftwareRenderer())) {
          engine = rebuilt
          var stageH = stageEl.clientHeight || window.innerHeight
          lastCanvasH = stageH
          engine.resize(window.innerWidth, stageH)
          hidePosterFallback()
          warmupFrames = 0
          perfFrames = 0
          perfStart = null
          perfWorkMs = 0
          perfChecked = false
          ensureLoop()
        } else {
          if (rebuilt && rebuilt.dispose) rebuilt.dispose()
          engine = null
          permanentlyDisabled = true
          showPosterFallback()
        }
      },
      false,
    )

    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(
        function (entries) {
          storyVisible = entries[0] ? entries[0].isIntersecting : true
          if (storyVisible) {
            ensureLoop()
          } else if (rafId !== null) {
            cancelAnimationFrame(rafId)
            rafId = null
          }
        },
        { rootMargin: '120px 0px 120px 0px', threshold: 0 },
      )
      obs.observe(storyEl)
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId)
          rafId = null
        }
      } else {
        ensureLoop()
      }
    })

    window.addEventListener('resize', function () {
      sizeStory(false)
    })
    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        sizeStory(true)
      }, 120)
    })

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(ensureLoop)
    }
    setTimeout(ensureLoop, 900)

    global.__LUNA_STORY = {
      tau: storyToTau,
      getK: function () {
        return K
      },
      getEnd: function () {
        return END
      },
      getTargetS: readTargetS,
    }
  }

  bootStory()
})(window)
