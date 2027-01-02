/* ============================================================================
   LUNA SPACE LANDING — PHASE 2.8: INTERACTIONS, MOTION SYSTEMS & OBSERVERS
   Classic script (no ES modules). Reads from window.LUNA_DATA.
   - Single shared rAF loop for pointer physics (card 3D spring tilt, tap wiggle,
     magnetic primary buttons, and 6% ambient cursor glow).
   - Scroll-drawn 01->02->03 gold path + travelling orb + lit step badges.
   - Sparse canvas gold meteor shower behind Features (paused offscreen).
   - Community Hub with 4 animated slot pips, FLIP filter reflow, 7s live sample
     team cycling (paused offscreen/reduced-motion), and bg-bands parallax.
   ============================================================================ */
;(function () {
  'use strict'

  var data = window.LUNA_DATA || {}
  var HAS_REDUCE_FLAG = document.documentElement.classList.contains('lp-reduce')
  var HAS_MOBILE_FLAG = document.documentElement.classList.contains('lp-mobile')
  var reducedMotion = Boolean(
    HAS_REDUCE_FLAG ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  )
  var portraitQuery = window.matchMedia
    ? window.matchMedia('(max-width: 820px), (max-aspect-ratio: 1/1)')
    : null
  var shortTouchLandscapeQuery = window.matchMedia
    ? window.matchMedia('(max-height: 500px) and (pointer: coarse)')
    : null
  function isMobilePortrait() {
    return Boolean(HAS_MOBILE_FLAG || (portraitQuery && portraitQuery.matches))
  }
  function shouldUseMobilePoster() {
    return Boolean(
      isMobilePortrait() || (shortTouchLandscapeQuery && shortTouchLandscapeQuery.matches),
    )
  }
  function isFinePointer() {
    if (HAS_MOBILE_FLAG) return false
    return Boolean(
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      window.innerWidth >= 821,
    )
  }

  /* Apply KEEP_BLUE config flag */
  if (data.KEEP_BLUE === true) {
    document.documentElement.classList.add('lp-keep-blue')
  }

  /* Dynamic copyright year inside Final CTA */
  var yearEl = document.getElementById('lp-year')
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear())
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v))
  }

  function lerp(a, b, t) {
    return a + (b - a) * t
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  /* Wire primary CTAs to SIGNUP_URL (APP_URL alias) and Sign in links to LOGIN_URL */
  function wireCtas(scope) {
    var signupUrl = data.SIGNUP_URL || data.APP_URL || '#'
    var loginUrl = data.LOGIN_URL || signupUrl
    var root = scope || document
    var ctas = root.querySelectorAll('[data-lp-cta]')
    for (var i = 0; i < ctas.length; i++) {
      ctas[i].setAttribute('href', signupUrl)
      ctas[i].setAttribute('target', '_top')
    }
    var logins = root.querySelectorAll('[data-lp-login]')
    for (var j = 0; j < logins.length; j++) {
      logins[j].setAttribute('href', loginUrl)
      logins[j].setAttribute('target', '_top')
    }
  }

  /* Feature icons with pathLength="100" for smooth stroke-draw on card hover */
  var FEATURE_ICONS = {
    compass:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" pathLength="100"/><polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" pathLength="100"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 1 1 21 11.5Z" pathLength="100"/></svg>',
    campus:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 5l9 5-9 5-9-5Z" pathLength="100"/><path d="M6 12v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5" pathLength="100"/></svg>',
    slots:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" pathLength="100"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0" pathLength="100"/><circle cx="17.5" cy="9.5" r="2.2" pathLength="100"/><path d="M17.5 14.5v4M15.5 16.5h4" pathLength="100"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18S18 15 18 8Z" pathLength="100"/><path d="M10.3 20a2 2 0 0 0 3.4 0" pathLength="100"/></svg>',
    checklist:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2.5" pathLength="100"/><path d="m8.5 9.5 1.7 1.7 3.3-3.4M8.5 15h7" pathLength="100"/></svg>',
  }

  /* ==========================================================================
     SECTION 1: HOW IT WORKS + SCROLL-DRAWN 01 -> 02 -> 03 GOLD PATH
     ========================================================================== */
  function renderHowItWorks() {
    var grid = document.getElementById('lp-steps-grid')
    if (!grid || !data.howItWorks) return

    var html = ''
    for (var i = 0; i < data.howItWorks.length; i++) {
      var item = data.howItWorks[i]
      html +=
        '<div class="lp-card-slot lp-stagger lp-reveal-item" style="transition-delay:' +
        i * 80 +
        'ms">' +
        '<article class="lp-step-card lp-tilt-card" data-lp-tilt data-step-idx="' +
        i +
        '">' +
        '<div class="lp-step-badge-row">' +
        '<span class="lp-step-num">' +
        esc(item.step) +
        '</span>' +
        '</div>' +
        '<h3 class="lp-step-title">' +
        esc(item.title) +
        '</h3>' +
        '<p class="lp-step-body">' +
        esc(item.body) +
        '</p>' +
        '</article>' +
        '</div>'
    }
    grid.innerHTML = html
  }

  var stepsPathUpdater = function () {}
  var stepsPathMeasurer = function () {}

  function initStepsPath() {
    var stage = document.getElementById('lp-steps-stage')
    var svg = document.getElementById('lp-steps-svg')
    var trackPath = document.getElementById('lp-steps-track')
    var progPath = document.getElementById('lp-steps-progress')
    var nodesGroup = document.getElementById('lp-steps-nodes')
    var traveler = document.getElementById('lp-steps-traveler')
    if (!stage || !svg || !trackPath || !progPath || !nodesGroup || !traveler) return

    var cards = Array.prototype.slice.call(stage.querySelectorAll('.lp-step-card'))
    var nums = Array.prototype.slice.call(stage.querySelectorAll('.lp-step-num'))
    if (cards.length < 3 || nums.length < 3) return

    var pts = [
      { x: 0, y: 15 },
      { x: 100, y: 15 },
      { x: 200, y: 15 },
    ]
    var seg1 = 100
    var seg2 = 100
    var totalLen = 200
    var tickCircles = []
    var tickStems = []

    function buildTicks() {
      var ns = 'http://www.w3.org/2000/svg'
      nodesGroup.innerHTML = ''
      tickCircles = []
      tickStems = []
      for (var i = 0; i < 3; i++) {
        var stem = document.createElementNS(ns, 'line')
        stem.setAttribute('class', 'lp-step-rail-stem')
        nodesGroup.appendChild(stem)
        tickStems.push(stem)

        var c = document.createElementNS(ns, 'circle')
        c.setAttribute('class', 'lp-step-rail-tick')
        c.setAttribute('r', '4')
        nodesGroup.appendChild(c)
        tickCircles.push(c)
      }
    }
    buildTicks()

    function measure() {
      var svgRect = svg.getBoundingClientRect()
      if (!svgRect.width && !svgRect.height) return
      var stacked = window.innerWidth < 900

      for (var i = 0; i < 3; i++) {
        var r = nums[i].getBoundingClientRect()
        if (stacked) {
          pts[i] = {
            x: 11,
            y: Math.max(12, r.top + r.height * 0.5 - svgRect.top),
          }
          if (tickStems[i]) {
            tickStems[i].setAttribute('x1', '15')
            tickStems[i].setAttribute('y1', pts[i].y.toFixed(1))
            tickStems[i].setAttribute('x2', '26')
            tickStems[i].setAttribute('y2', pts[i].y.toFixed(1))
          }
        } else {
          pts[i] = {
            x: Math.max(10, r.left + r.width * 0.5 - svgRect.left),
            y: 15,
          }
          if (tickStems[i]) {
            tickStems[i].setAttribute('x1', pts[i].x.toFixed(1))
            tickStems[i].setAttribute('y1', '19')
            tickStems[i].setAttribute('x2', pts[i].x.toFixed(1))
            tickStems[i].setAttribute('y2', '28')
          }
        }
        if (tickCircles[i]) {
          tickCircles[i].setAttribute('cx', pts[i].x.toFixed(1))
          tickCircles[i].setAttribute('cy', pts[i].y.toFixed(1))
        }
      }

      var d =
        'M ' +
        pts[0].x.toFixed(1) +
        ' ' +
        pts[0].y.toFixed(1) +
        ' L ' +
        pts[1].x.toFixed(1) +
        ' ' +
        pts[1].y.toFixed(1) +
        ' L ' +
        pts[2].x.toFixed(1) +
        ' ' +
        pts[2].y.toFixed(1)

      trackPath.setAttribute('d', d)
      progPath.setAttribute('d', d)

      seg1 = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      seg2 = Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y)
      totalLen = Math.max(1, seg1 + seg2)
      progPath.style.strokeDasharray = totalLen.toFixed(1)
    }

    var lastP = -1
    function update(stageRect) {
      var vh = window.innerHeight || 900
      var rect = stageRect || stage.getBoundingClientRect()
      var p
      if (reducedMotion) {
        p = 1
      } else {
        var startY = vh * 0.78
        var span = Math.max(vh * 0.42, rect.height * 0.72)
        p = clamp((startY - rect.top) / span, 0, 1)
      }
      if (Math.abs(p - lastP) < 0.0005) return
      lastP = p

      var drawn = totalLen * p
      progPath.style.strokeDashoffset = (totalLen - drawn).toFixed(1)

      var tx, ty
      if (drawn <= seg1 || seg2 <= 0.01) {
        var t1 = seg1 > 0.01 ? clamp(drawn / seg1, 0, 1) : 0
        tx = lerp(pts[0].x, pts[1].x, t1)
        ty = lerp(pts[0].y, pts[1].y, t1)
      } else {
        var t2 = clamp((drawn - seg1) / seg2, 0, 1)
        tx = lerp(pts[1].x, pts[2].x, t2)
        ty = lerp(pts[1].y, pts[2].y, t2)
      }
      traveler.setAttribute('transform', 'translate(' + tx.toFixed(1) + ',' + ty.toFixed(1) + ')')
      traveler.style.opacity = p <= 0.005 ? '0' : '1'

      var thresholds = [0.02, seg1 / totalLen - 0.02, 0.95]
      for (var i = 0; i < 3; i++) {
        var lit = p >= thresholds[i]
        cards[i].classList.toggle('is-lit', lit)
        if (tickCircles[i]) tickCircles[i].classList.toggle('is-lit', lit)
        if (tickStems[i]) tickStems[i].classList.toggle('is-lit', lit)
      }
    }

    stepsPathMeasurer = function () {
      measure()
      lastP = -1
      update()
    }
    stepsPathUpdater = update

    measure()
    update()
  }

  /* ==========================================================================
     SECTION 2: FEATURES + SPARSE GOLD CANVAS METEOR SHOWER
     ========================================================================== */
  function renderFeatures() {
    var grid = document.getElementById('lp-features-grid')
    if (!grid || !data.features) return

    var html = ''
    for (var i = 0; i < data.features.length; i++) {
      var f = data.features[i]
      var isLive = String(f.status).toLowerCase() === 'live'
      var badgeHtml = isLive
        ? '<span class="lp-badge lp-badge-live"><span class="lp-live-dot" aria-hidden="true"></span>' +
          esc(f.status) +
          '</span>'
        : '<span class="lp-badge lp-badge-soon">' + esc(f.status) + '</span>'
      var iconSvg = FEATURE_ICONS[f.icon] || FEATURE_ICONS.compass

      html +=
        '<div class="lp-card-slot lp-stagger lp-reveal-item" style="transition-delay:' +
        i * 80 +
        'ms">' +
        '<article class="lp-feat-card lp-tilt-card" data-lp-tilt>' +
        '<div class="lp-feat-head">' +
        '<span class="lp-feat-icon">' +
        iconSvg +
        '</span>' +
        badgeHtml +
        '</div>' +
        '<h3 class="lp-feat-title">' +
        esc(f.title) +
        '</h3>' +
        '<p class="lp-feat-desc">' +
        esc(f.description) +
        '</p>' +
        '</article>' +
        '</div>'
    }
    grid.innerHTML = html
  }

  function initMeteorShower() {
    if (reducedMotion) return
    var section = document.getElementById('features')
    var canvas = document.getElementById('lp-meteors')
    if (!section || !canvas) return
    var ctx = canvas.getContext('2d')
    if (!ctx) return

    var W = 1
    var H = 1
    var dpr = 1
    var active = false
    var rafId = null
    var lastT = null
    var nextSpawn = 300
    var meteors = []
    var dust = [
      { rx: 0.16, ry: 0.18, r: 1.0, p: 0.4 },
      { rx: 0.42, ry: 0.14, r: 1.15, p: 1.7 },
      { rx: 0.68, ry: 0.22, r: 0.9, p: 2.9 },
      { rx: 0.86, ry: 0.16, r: 1.25, p: 4.1 },
      { rx: 0.78, ry: 0.44, r: 0.95, p: 5.2 },
      { rx: 0.28, ry: 0.36, r: 0.85, p: 3.5 },
    ]

    function resize() {
      var rect = section.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 1.6)
      W = Math.max(1, Math.floor(rect.width))
      H = Math.max(1, Math.floor(rect.height))
      canvas.width = Math.floor(W * dpr)
      canvas.height = Math.floor(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function spawnMeteor() {
      var maxMeteors = isMobilePortrait() ? 2 : 4
      if (meteors.length >= maxMeteors) return
      var deg = 146 + (Math.random() - 0.5) * 8 /* diagonal down-left */
      var rad = deg * (Math.PI / 180)
      var speed = 155 + Math.random() * 85
      var len = 120 + Math.random() * 80
      var lifeMax = 1.7 + Math.random() * 1.1
      var ux = Math.cos(rad)
      var uy = Math.sin(rad)
      meteors.push({
        x: W * (0.28 + Math.random() * 0.78),
        y: H * (-0.04 + Math.random() * 0.45),
        vx: ux * speed,
        vy: uy * speed,
        ux: ux,
        uy: uy,
        len: len,
        life: 0,
        lifeMax: lifeMax,
        peakAlpha: 0.22 + Math.random() * 0.16,
      })
    }

    /* Pre-seed two subtle staggered streaks so section already has warm depth on entry */
    resize()
    spawnMeteor()
    if (meteors[0]) meteors[0].life = 0.65
    spawnMeteor()
    if (meteors[1]) meteors[1].life = 0.18

    function tick(now) {
      rafId = null
      if (!active || document.hidden) {
        lastT = null
        return
      }
      var dt = lastT === null ? 16.7 : Math.min(50, now - lastT)
      lastT = now

      nextSpawn -= dt
      if (nextSpawn <= 0) {
        spawnMeteor()
        nextSpawn = 820 + Math.random() * 1300
      }

      ctx.clearRect(0, 0, W, H)

      /* Whisper-subtle golden starlight dust */
      var tSec = now * 0.001
      for (var s = 0; s < dust.length; s++) {
        var st = dust[s]
        var tw = 0.08 + 0.07 * Math.sin(tSec * 1.2 + st.p)
        ctx.beginPath()
        ctx.fillStyle = 'rgba(247, 230, 196, ' + tw.toFixed(3) + ')'
        ctx.arc(st.rx * W, st.ry * H, st.r, 0, Math.PI * 2)
        ctx.fill()
      }

      for (var i = meteors.length - 1; i >= 0; i--) {
        var m = meteors[i]
        var dtSec = dt / 1000
        m.life += dtSec
        if (m.life >= m.lifeMax) {
          meteors.splice(i, 1)
          continue
        }
        m.x += m.vx * dtSec
        m.y += m.vy * dtSec

        var ratio = m.life / m.lifeMax
        var alpha = Math.sin(Math.PI * ratio) * m.peakAlpha
        if (alpha <= 0.005) continue

        var tailX = m.x - m.ux * m.len
        var tailY = m.y - m.uy * m.len

        /* Soft warm golden halo stroke */
        var glowGrad = ctx.createLinearGradient(m.x, m.y, tailX, tailY)
        glowGrad.addColorStop(0, 'rgba(231, 189, 100, ' + (alpha * 0.34).toFixed(3) + ')')
        glowGrad.addColorStop(0.5, 'rgba(231, 189, 100, ' + (alpha * 0.1).toFixed(3) + ')')
        glowGrad.addColorStop(1, 'rgba(231, 189, 100, 0)')
        ctx.beginPath()
        ctx.strokeStyle = glowGrad
        ctx.lineWidth = 4.6
        ctx.lineCap = 'round'
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()

        /* Crisp cream-gold core streak */
        var grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY)
        grad.addColorStop(0, 'rgba(247, 230, 196, ' + Math.min(0.9, alpha * 1.45).toFixed(3) + ')')
        grad.addColorStop(0.32, 'rgba(231, 189, 100, ' + (alpha * 0.85).toFixed(3) + ')')
        grad.addColorStop(1, 'rgba(231, 189, 100, 0)')

        ctx.beginPath()
        ctx.strokeStyle = grad
        ctx.lineWidth = 1.5
        ctx.lineCap = 'round'
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()

        /* Warm head spark */
        ctx.beginPath()
        ctx.fillStyle = 'rgba(247, 230, 196, ' + Math.min(0.75, alpha * 1.8).toFixed(3) + ')'
        ctx.arc(m.x, m.y, 1.55, 0, Math.PI * 2)
        ctx.fill()
      }

      rafId = requestAnimationFrame(tick)
    }

    function ensure() {
      if (active && !document.hidden && rafId === null) {
        lastT = null
        rafId = requestAnimationFrame(tick)
      }
    }

    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(
        function (entries) {
          active = entries[0] ? entries[0].isIntersecting : false
          if (active) {
            ensure()
          } else if (rafId !== null) {
            cancelAnimationFrame(rafId)
            rafId = null
          }
        },
        { rootMargin: '20px 0px 20px 0px', threshold: 0.01 },
      )
      obs.observe(section)
    }

    window.addEventListener('resize', resize, { passive: true })
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId)
          rafId = null
        }
      } else {
        ensure()
      }
    })
  }

  /* ==========================================================================
     SECTION 3: COMMUNITY HUB — 4 SLOT PIPS, FLIP REFLOW & 7s LIVE CYCLING
     ========================================================================== */
  function renderCommunityHub() {
    var root = document.getElementById('lp-community-hub')
    var section = document.getElementById('community')
    var hub = data.sampleCommunity
    if (!root || !hub || !hub.teams) return

    /* Clone sample entries so live cycling timestamps mutate local state cleanly */
    var pool = []
    for (var i = 0; i < hub.teams.length; i++) {
      var src = hub.teams[i]
      pool.push({
        id: src.id || 'team-' + i,
        name: src.name,
        hackathon: src.hackathon,
        lookingFor: src.lookingFor,
        spots: src.spots,
        members: src.members ? src.members.slice() : ['A', 'K'],
        totalSlots: src.totalSlots || 4,
        tags: src.tags ? src.tags.slice() : [],
        lead: src.lead,
        updated: src.updated,
      })
    }

    /* Ordered indices: first 4 are the initial visible sample teams */
    var order = []
    for (var p = 0; p < pool.length; p++) order.push(p)

    var activeFilter = 'All'
    var filters = ['All', 'Design', 'ML / AI', 'Web3']

    function matchesFilter(team, filter) {
      if (filter === 'All') return true
      var hay = (team.lookingFor + ' ' + team.tags.join(' ') + ' ' + team.hackathon).toLowerCase()
      if (filter === 'Design') {
        return (
          hay.indexOf('design') !== -1 || hay.indexOf('figma') !== -1 || hay.indexOf('ui/ux') !== -1
        )
      }
      if (filter === 'ML / AI') {
        return (
          hay.indexOf('ml') !== -1 ||
          hay.indexOf('python') !== -1 ||
          hay.indexOf('pytorch') !== -1 ||
          hay.indexOf('agents') !== -1
        )
      }
      if (filter === 'Web3') {
        return (
          hay.indexOf('web3') !== -1 ||
          hay.indexOf('solidity') !== -1 ||
          hay.indexOf('viem') !== -1 ||
          hay.indexOf('zk') !== -1
        )
      }
      return true
    }

    /* Build static hub chrome once so filter buttons & chat feed never flash */
    var filterHtml = ''
    for (var f = 0; f < filters.length; f++) {
      var fname = filters[f]
      var isAct = fname === activeFilter
      filterHtml +=
        '<button type="button" class="lp-filter-btn' +
        (isAct ? ' lp-active' : '') +
        '" data-lp-filter="' +
        esc(fname) +
        '" aria-pressed="' +
        (isAct ? 'true' : 'false') +
        '">' +
        esc(fname) +
        '</button>'
    }

    var msgsHtml = ''
    for (var m = 0; m < hub.sampleMessages.length; m++) {
      var msg = hub.sampleMessages[m]
      msgsHtml +=
        '<div class="lp-msg">' +
        '<div class="lp-msg-av" aria-hidden="true">' +
        esc(msg.author.charAt(0)) +
        '</div>' +
        '<div>' +
        '<div class="lp-msg-meta">' +
        '<span class="lp-msg-author">' +
        esc(msg.author) +
        '</span>' +
        '<span class="lp-msg-role">' +
        esc(msg.role) +
        '</span>' +
        '<span class="lp-msg-time">' +
        esc(msg.time) +
        '</span>' +
        '</div>' +
        '<p class="lp-msg-text">' +
        esc(msg.text) +
        '</p>' +
        '</div>' +
        '</div>'
    }

    root.innerHTML =
      '<div class="lp-hub-bar">' +
      '<div class="lp-hub-campus">' +
      '<span class="lp-hub-pill"><span class="lp-hub-dot" aria-hidden="true"></span>' +
      esc(hub.college) +
      '</span>' +
      '<span class="lp-hub-sub">Campus Hub &middot; Open teammate calls</span>' +
      '</div>' +
      '<div class="lp-hub-filters" role="group" aria-label="Filter open teams">' +
      filterHtml +
      '</div>' +
      '</div>' +
      '<div class="lp-hub-body">' +
      '<div class="lp-teams-col" id="lp-teams-col">' +
      '<div class="lp-col-label">' +
      '<span>OPEN TEAM SLOTS</span>' +
      '<span id="lp-teams-count">4 SHOWING</span>' +
      '</div>' +
      '<div class="lp-teams-list" id="lp-teams-list"></div>' +
      '</div>' +
      '<aside class="lp-room-col" aria-label="Sample hackathon room">' +
      '<div class="lp-room-header">' +
      '<span class="lp-room-name">' +
      esc(hub.roomName) +
      '</span>' +
      '<span class="lp-room-cap">' +
      esc(hub.roomCap) +
      '</span>' +
      '</div>' +
      '<div class="lp-room-feed">' +
      msgsHtml +
      '</div>' +
      '<div class="lp-room-note">' +
      '<span>Small rooms capped at 50 builders</span>' +
      '<a class="lp-team-join" href="' +
      esc(data.APP_URL || '#') +
      '" data-lp-cta>Open room <span class="lp-join-arrow" aria-hidden="true">&rarr;</span></a>' +
      '</div>' +
      '</aside>' +
      '</div>'

    var listEl = document.getElementById('lp-teams-list')
    var countEl = document.getElementById('lp-teams-count')
    var teamsColEl = document.getElementById('lp-teams-col')
    var filterBtns = root.querySelectorAll('[data-lp-filter]')

    function buildSlotPipsHtml(tm) {
      var total = tm.totalSlots || 4
      var members = tm.members || []
      var filled = members.length
      var pips =
        '<div class="lp-slot-pips" role="img" aria-label="' +
        filled +
        ' of ' +
        total +
        ' slots filled" title="' +
        filled +
        ' of ' +
        total +
        ' slots filled">'
      for (var s = 0; s < total; s++) {
        var delay = s * 55 + 'ms'
        if (s < filled) {
          pips +=
            '<span class="lp-pip lp-pip-filled" style="animation-delay:' +
            delay +
            '" aria-hidden="true">' +
            esc(members[s]) +
            '</span>'
        } else {
          pips +=
            '<span class="lp-pip lp-pip-empty" style="animation-delay:' +
            delay +
            '" aria-hidden="true">+</span>'
        }
      }
      pips += '</div>'
      return pips
    }

    function createTeamSlotEl(tm, isFresh) {
      var slot = document.createElement('div')
      slot.className = 'lp-team-slot'
      slot.setAttribute('data-team-id', tm.id)

      var tagsHtml = ''
      for (var k = 0; k < tm.tags.length; k++) {
        tagsHtml +=
          '<span class="lp-tag">' +
          esc(tm.tags[k]) +
          (k < tm.tags.length - 1 ? ' &middot;' : '') +
          '</span>'
      }

      var ageCls = tm.updated === 'just now' ? 'lp-team-age lp-just-now' : 'lp-team-age'
      slot.innerHTML =
        '<article class="lp-team-card lp-tilt-card' +
        (isFresh ? ' lp-is-fresh' : '') +
        '" data-lp-tilt tabindex="0">' +
        '<div class="lp-team-top">' +
        '<div>' +
        '<div class="lp-team-name">' +
        esc(tm.name) +
        '</div>' +
        '<div class="lp-team-hack">' +
        esc(tm.hackathon) +
        '</div>' +
        '</div>' +
        buildSlotPipsHtml(tm) +
        '</div>' +
        '<p class="lp-team-need">' +
        esc(tm.lookingFor) +
        '</p>' +
        '<div class="lp-team-tags">' +
        tagsHtml +
        '</div>' +
        '<div class="lp-team-foot">' +
        '<span>Lead: ' +
        esc(tm.lead) +
        ' &middot; <span class="' +
        ageCls +
        '">' +
        esc(tm.updated) +
        '</span></span>' +
        '<a class="lp-team-join" href="' +
        esc(data.APP_URL || '#') +
        '" data-lp-cta>Join <span class="lp-join-arrow" aria-hidden="true">&rarr;</span></a>' +
        '</div>' +
        '</article>'

      return slot
    }

    function getVisibleTeams() {
      var out = []
      for (var i = 0; i < order.length; i++) {
        var tm = pool[order[i]]
        if (matchesFilter(tm, activeFilter)) {
          out.push(tm)
          if (out.length === 4) break
        }
      }
      return out
    }

    function updateList(animateFlip, freshId) {
      if (!listEl) return
      var nextTeams = getVisibleTeams()
      if (countEl) countEl.textContent = nextTeams.length + ' SHOWING'

      var existingMap = {}
      var firstRects = {}
      var listRect = listEl.getBoundingClientRect()
      var children = Array.prototype.slice.call(
        listEl.querySelectorAll('.lp-team-slot:not(.lp-exiting)'),
      )

      for (var c = 0; c < children.length; c++) {
        var el = children[c]
        var id = el.getAttribute('data-team-id')
        existingMap[id] = el
        if (animateFlip && !reducedMotion) {
          firstRects[id] = el.getBoundingClientRect()
        }
      }

      var nextIds = {}
      for (var n = 0; n < nextTeams.length; n++) {
        nextIds[nextTeams[n].id] = true
      }

      /* Smoothly fade & shrink exiting cards in-place without blocking FLIP layout */
      for (var oldId in existingMap) {
        if (!nextIds[oldId]) {
          var exitEl = existingMap[oldId]
          if (animateFlip && !reducedMotion && firstRects[oldId]) {
            var r = firstRects[oldId]
            exitEl.classList.add('lp-exiting')
            exitEl.style.position = 'absolute'
            exitEl.style.left = r.left - listRect.left + 'px'
            exitEl.style.top = r.top - listRect.top + 'px'
            exitEl.style.width = r.width + 'px'
            exitEl.style.height = r.height + 'px'
            exitEl.style.pointerEvents = 'none'
            exitEl.style.zIndex = '0'
            exitEl.style.transition = 'opacity 0.22s ease, transform 0.22s ease'
            exitEl.style.opacity = '0'
            exitEl.style.transform = 'scale(0.94)'
            ;(function (node) {
              setTimeout(function () {
                if (node.parentNode) node.parentNode.removeChild(node)
              }, 235)
            })(exitEl)
          } else if (exitEl.parentNode) {
            exitEl.parentNode.removeChild(exitEl)
          }
        }
      }

      /* Mount & reorder surviving + incoming cards */
      var activeEls = []
      for (var k = 0; k < nextTeams.length; k++) {
        var tm = nextTeams[k]
        var slotEl = existingMap[tm.id]
        var isFresh = tm.id === freshId
        if (slotEl) {
          var ageSpan = slotEl.querySelector('.lp-team-age')
          if (ageSpan) {
            ageSpan.textContent = tm.updated
            ageSpan.className =
              tm.updated === 'just now' ? 'lp-team-age lp-just-now' : 'lp-team-age'
          }
          var cardArt = slotEl.querySelector('.lp-team-card')
          if (cardArt) cardArt.classList.toggle('lp-is-fresh', isFresh)
        } else {
          slotEl = createTeamSlotEl(tm, isFresh)
        }
        listEl.appendChild(slotEl)
        activeEls.push({ id: tm.id, el: slotEl, existed: Boolean(existingMap[tm.id]) })
      }

      if (animateFlip && !reducedMotion) {
        for (var a = 0; a < activeEls.length; a++) {
          var item = activeEls[a]
          var node = item.el
          node.style.transition = 'none'
          if (item.existed && firstRects[item.id]) {
            var last = node.getBoundingClientRect()
            var dx = firstRects[item.id].left - last.left
            var dy = firstRects[item.id].top - last.top
            node.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)'
            node.style.opacity = '1'
          } else {
            node.style.opacity = '0'
            node.style.transform = 'translate3d(0, -14px, 0) scale(0.97)'
          }
        }

        /* Force reflow then play FLIP */
        void listEl.offsetHeight

        for (var b = 0; b < activeEls.length; b++) {
          var playNode = activeEls[b].el
          playNode.style.transition =
            'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.34s ease'
          playNode.style.transform = 'translate3d(0, 0, 0) scale(1)'
          playNode.style.opacity = '1'
        }
      }
    }

    updateList(false, null)

    /* Wire filter chips */
    for (var b = 0; b < filterBtns.length; b++) {
      filterBtns[b].addEventListener('click', function () {
        var next = this.getAttribute('data-lp-filter') || 'All'
        if (next === activeFilter) return
        activeFilter = next
        for (var j = 0; j < filterBtns.length; j++) {
          var act = filterBtns[j].getAttribute('data-lp-filter') === activeFilter
          filterBtns[j].classList.toggle('lp-active', act)
          filterBtns[j].setAttribute('aria-pressed', act ? 'true' : 'false')
        }
        updateList(true, null)
      })
    }

    /* Keyboard operability (Enter / Space) on team cards */
    if (listEl) {
      listEl.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return
        var card = e.target && e.target.closest ? e.target.closest('.lp-team-card') : null
        if (!card || e.target !== card) return
        e.preventDefault()
        var joinLink = card.querySelector('.lp-team-join')
        if (joinLink) joinLink.click()
      })
    }

    /* Every ~7s cycle a sample team from data.js into the top ("just now") while onscreen */
    if (!reducedMotion && section) {
      var commVisible = false
      var pointerOverList = false
      var focusInList = false

      if (teamsColEl) {
        teamsColEl.addEventListener('pointerenter', function (e) {
          if (e.pointerType !== 'touch') pointerOverList = true
        })
        teamsColEl.addEventListener('pointerleave', function (e) {
          if (e.pointerType !== 'touch') pointerOverList = false
        })
        teamsColEl.addEventListener('focusin', function () {
          focusInList = true
        })
        teamsColEl.addEventListener('focusout', function (e) {
          if (!e.relatedTarget || !teamsColEl.contains(e.relatedTarget)) {
            focusInList = false
          }
        })
      }

      if ('IntersectionObserver' in window) {
        var cObs = new IntersectionObserver(
          function (entries) {
            commVisible = entries[0] ? entries[0].isIntersecting : false
          },
          { rootMargin: '40px 0px 40px 0px', threshold: 0.12 },
        )
        cObs.observe(section)
      }

      setInterval(function () {
        if (!commVisible || document.hidden || pointerOverList || focusInList) return
        /* Only cycle smoothly when showing All (or when an off-list matching sample exists) */
        var currentVisible = getVisibleTeams()
        var visibleMap = {}
        for (var v = 0; v < currentVisible.length; v++) visibleMap[currentVisible[v].id] = true

        var candidatePos = -1
        for (var idx = order.length - 1; idx >= 0; idx--) {
          var cand = pool[order[idx]]
          if (!visibleMap[cand.id] && matchesFilter(cand, activeFilter)) {
            candidatePos = idx
            break
          }
        }
        if (candidatePos === -1) return

        /* Age any previous "just now" entry */
        for (var z = 0; z < pool.length; z++) {
          if (pool[z].updated === 'just now') pool[z].updated = '1m ago'
        }

        var chosenPoolIdx = order.splice(candidatePos, 1)[0]
        pool[chosenPoolIdx].updated = 'just now'
        order.unshift(chosenPoolIdx)

        updateList(true, pool[chosenPoolIdx].id)
      }, 7000)
    }
  }

  /* ==========================================================================
     UNIFIED SCROLL DISPATCHER — NAV BLUR, SCROLL-SPY, 01-02-03 PATH & PARALLAX
     ========================================================================== */
  function initScrollSystems() {
    var header = document.getElementById('lp-header')
    var navLinks = document.querySelectorAll('.lp-nav-link')
    var storyEl = document.getElementById('story')
    var commEl = document.getElementById('community')
    var bandsParallax = document.getElementById('lp-bands-parallax')
    var ctaEl = document.getElementById('cta')
    var tracked = [
      document.getElementById('how-it-works'),
      document.getElementById('features'),
      commEl,
    ]

    function setActiveNav(id) {
      for (var k = 0; k < navLinks.length; k++) {
        var match = Boolean(id) && navLinks[k].getAttribute('href') === '#' + id
        navLinks[k].classList.toggle('lp-active', match)
      }
    }

    var stepsStageEl = document.getElementById('lp-steps-stage')
    var scrollRaf = null
    function syncOnScroll() {
      scrollRaf = null
      /* 1) Batch all layout reads up front to prevent forced synchronous layout */
      var vh = window.innerHeight || 900
      var sy = window.scrollY
      var refY = vh * 0.36
      var storyBottom = storyEl ? storyEl.getBoundingClientRect().bottom : 0
      var stageRect = stepsStageEl ? stepsStageEl.getBoundingClientRect() : null
      var cRect = !reducedMotion && commEl && bandsParallax ? commEl.getBoundingClientRect() : null
      var ctaTop = ctaEl ? ctaEl.getBoundingClientRect().top : Infinity
      var trackedRects = []
      for (var t = 0; t < tracked.length; t++) {
        trackedRects.push(tracked[t] ? tracked[t].getBoundingClientRect() : null)
      }

      /* 2) Batch all DOM writes */
      if (header) {
        var pastHero = sy > vh * 0.55
        var inPartB = storyEl ? storyBottom <= 86 : sy > 120
        header.classList.toggle('lp-header-scrolled', pastHero || inPartB)
        header.classList.toggle('lp-header-partb', inPartB)
      }

      /* Scroll-driven 01 -> 02 -> 03 path */
      stepsPathUpdater(stageRect)

      /* Gentle bg-bands parallax (clamped max +-20px) */
      if (cRect && bandsParallax && cRect.bottom > -80 && cRect.top < vh + 80) {
        var centerDelta = (cRect.top + cRect.height * 0.5 - vh * 0.5) / (vh * 0.85)
        var py = clamp(centerDelta * -20, -20, 20)
        bandsParallax.style.setProperty('--bands-py', py.toFixed(1) + 'px')
      }

      /* Deterministic scroll-spy */
      if (storyEl && storyBottom > refY) {
        setActiveNav(null)
        return
      }
      if (ctaTop <= refY) {
        setActiveNav(null)
        return
      }

      var activeId = null
      for (var i = 0; i < tracked.length; i++) {
        var rect = trackedRects[i]
        if (!rect) continue
        if (rect.top <= refY && rect.bottom > refY) {
          activeId = tracked[i].id
          break
        }
      }
      setActiveNav(activeId)
    }

    function scheduleScroll() {
      if (scrollRaf === null) {
        scrollRaf = requestAnimationFrame(syncOnScroll)
      }
    }

    window.addEventListener('scroll', scheduleScroll, { passive: true })
    window.addEventListener(
      'resize',
      function () {
        stepsPathMeasurer()
        scheduleScroll()
      },
      { passive: true },
    )

    syncOnScroll()

    /* Anchor links scroll cleanly with fixed header offset */
    var anchors = document.querySelectorAll('a[href^="#"]')
    for (var i = 0; i < anchors.length; i++) {
      anchors[i].addEventListener('click', function (e) {
        var href = this.getAttribute('href')
        if (!href || href === '#') return
        var target = document.querySelector(href)
        if (!target) return
        e.preventDefault()
        var headerOffset = href === '#story' ? 0 : header ? header.offsetHeight : 72
        var top = target.getBoundingClientRect().top + window.scrollY - headerOffset
        window.scrollTo({
          top: Math.max(0, top),
          behavior: reducedMotion ? 'auto' : 'smooth',
        })
      })
    }
  }

  /* ==========================================================================
     SCROLL REVEALS (LINE MASKS, DRAWING HAIRLINES & STAGGERED CARDS)
     ========================================================================== */
  function initReveals() {
    var els = document.querySelectorAll(
      '.lp-reveal, .lp-reveal-head, .lp-sec-rule, .lp-reveal-item',
    )
    if (reducedMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < els.length; i++) els[i].classList.add('lp-in')
      return
    }

    var obs = new IntersectionObserver(
      function (entries) {
        for (var j = 0; j < entries.length; j++) {
          if (entries[j].isIntersecting) {
            entries[j].target.classList.add('lp-in')
            obs.unobserve(entries[j].target)
          }
        }
      },
      { rootMargin: '0px 0px -7% 0px', threshold: 0.06 },
    )

    for (var k = 0; k < els.length; k++) obs.observe(els[k])
  }

  /* ==========================================================================
     SINGLE SHARED POINTER / SPRING PHYSICS rAF LOOP
     Drives:
       1) 3D card spring tilt (perspective 900px, max 8deg, stiffness 170, damping 14)
       2) Tap/press squash-and-wiggle (0.97 squash -> spring overshoot + +-1.5deg jitter)
       3) Magnetic primary buttons (~80px radius, max 10px pull)
       4) Subtle ~6% desktop cursor-follow gold glow over Part B dark sections
     Sleeps at 0 CPU whenever velocities settle.
     ========================================================================== */
  function initInteractiveMotion() {
    if (reducedMotion) return

    var STIFF = 170
    var DAMP = 14
    var MAX_DEG = 8

    var cardStates = typeof WeakMap === 'function' ? new WeakMap() : new Map()
    var activeCards = new Set()

    var magButtons = Array.prototype.slice.call(document.querySelectorAll('.lp-magnetic'))
    var magStates = []
    for (var m = 0; m < magButtons.length; m++) {
      magStates.push({
        el: magButtons[m],
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        tx: 0,
        ty: 0,
      })
    }

    var glowEl = document.getElementById('lp-cursor-glow')
    var storyEl = document.getElementById('story')
    var glowState = {
      x: -9999,
      y: -9999,
      tx: -9999,
      ty: -9999,
      visible: false,
      initialized: false,
    }

    var motionRaf = null
    var lastNow = null

    function wakeLoop() {
      if (motionRaf === null && !document.hidden) {
        lastNow = null
        motionRaf = requestAnimationFrame(stepMotion)
      }
    }

    function getCardState(card) {
      var st = cardStates.get(card)
      if (!st) {
        st = {
          rx: 0,
          ry: 0,
          vrx: 0,
          vry: 0,
          trx: 0,
          try_: 0,
          sc: 1,
          vsc: 0,
          tsc: 1,
          ly: 0,
          vly: 0,
          tly: 0,
          hovered: false,
          pressed: false,
          pressAt: 0,
          pressX: 0,
          pressY: 0,
          pressMoved: false,
          releaseTimer: null,
          wiggleStart: -1,
          wiggleDir: 1,
        }
        cardStates.set(card, st)
      }
      return st
    }

    function cancelCardPress(card, st) {
      if (st.releaseTimer) {
        clearTimeout(st.releaseTimer)
        st.releaseTimer = null
      }
      st.pressed = false
      st.pressMoved = false
      st.hovered = false
      st.trx = 0
      st.try_ = 0
      st.tsc = 1
      st.tly = 0
      card.style.setProperty('--spot-o', '0')
      activeCards.add(card)
      wakeLoop()
    }

    function releaseCardPress(card, st) {
      if (!st.pressed) return
      if (st.pressMoved) {
        cancelCardPress(card, st)
        return
      }
      st.pressed = false
      st.tsc = st.hovered ? 1.02 : 1
      st.tly = st.hovered ? -3 : 0
      /* Spring overshoot impulse + 450ms +-1.5deg rotational jitter */
      st.vsc = 1.42
      st.wiggleStart = performance.now()
      if (!st.hovered) {
        st.trx = 0
        st.try_ = 0
        setTimeout(function () {
          if (!st.hovered && !st.pressed) card.style.setProperty('--spot-o', '0')
        }, 260)
      }
      activeCards.add(card)
      wakeLoop()
    }

    /* Delegated pointer handlers so dynamically cycled Community cards work automatically */
    document.addEventListener('pointerover', function (e) {
      if (!isFinePointer() || e.pointerType === 'touch') return
      var card = e.target && e.target.closest ? e.target.closest('[data-lp-tilt]') : null
      if (!card) return
      var related = e.relatedTarget
      if (related && card.contains(related)) return

      var st = getCardState(card)
      st.hovered = true
      if (!st.pressed) {
        st.tsc = 1.02
        st.tly = -3
      }
      card.style.setProperty('--spot-o', '1')
      activeCards.add(card)
      wakeLoop()
    })

    document.addEventListener(
      'pointermove',
      function (e) {
        var cx = e.clientX
        var cy = e.clientY
        var canHover = isFinePointer() && e.pointerType !== 'touch'

        /* 1) Ambient 6% desktop cursor glow over Part B sections + Magnetic CTAs */
        if (canHover) {
          if (glowEl) {
            var storyBottom = storyEl ? storyEl.getBoundingClientRect().bottom : 0
            var inPartB = cy > Math.max(76, storyBottom)
            glowState.tx = cx
            glowState.ty = cy
            if (!glowState.initialized) {
              glowState.x = cx
              glowState.y = cy
              glowState.initialized = true
            }
            if (inPartB !== glowState.visible) {
              glowState.visible = inPartB
              glowEl.style.opacity = inPartB ? '1' : '0'
            }
            if (inPartB) wakeLoop()
          }

          for (var i = 0; i < magStates.length; i++) {
            var ms = magStates[i]
            var br = ms.el.getBoundingClientRect()
            if (!br.width || !br.height) continue
            if (br.bottom < -80 || br.top > window.innerHeight + 80) {
              if (ms.tx !== 0 || ms.ty !== 0) {
                ms.tx = 0
                ms.ty = 0
                wakeLoop()
              }
              continue
            }
            var bx = br.left + br.width * 0.5
            var by = br.top + br.height * 0.5
            var dx = cx - bx
            var dy = cy - by
            /* Distance from pill edge + 80px magnetic field */
            var nearX = Math.max(0, Math.abs(dx) - br.width * 0.5)
            var nearY = Math.max(0, Math.abs(dy) - br.height * 0.5)
            var edgeDist = Math.hypot(nearX, nearY)
            if (edgeDist < 80) {
              var strength = (1 - edgeDist / 80) * 0.24
              var px = dx * strength
              var py = dy * strength
              var len = Math.hypot(px, py)
              if (len > 10) {
                px = (px / len) * 10
                py = (py / len) * 10
              }
              ms.tx = px
              ms.ty = py
              wakeLoop()
            } else if (ms.tx !== 0 || ms.ty !== 0) {
              ms.tx = 0
              ms.ty = 0
              wakeLoop()
            }
          }
        }

        /* 2) Card 3D tilt target + spotlight --mx / --my */
        if (!canHover) return
        var card = e.target && e.target.closest ? e.target.closest('[data-lp-tilt]') : null
        if (!card) return

        var rect = card.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        var mx = cx - rect.left
        var my = cy - rect.top
        var nx = clamp((mx / rect.width) * 2 - 1, -1, 1)
        var ny = clamp((my / rect.height) * 2 - 1, -1, 1)

        card.style.setProperty('--mx', mx.toFixed(1) + 'px')
        card.style.setProperty('--my', my.toFixed(1) + 'px')
        card.style.setProperty('--spot-o', '1')

        var st = getCardState(card)
        st.hovered = true
        st.trx = -ny * MAX_DEG
        st.try_ = nx * MAX_DEG
        if (!st.pressed) {
          st.tsc = 1.02
          st.tly = -3
        }
        activeCards.add(card)
        wakeLoop()
      },
      { passive: true },
    )

    document.addEventListener('pointerout', function (e) {
      var card = e.target && e.target.closest ? e.target.closest('[data-lp-tilt]') : null
      if (!card) return
      var related = e.relatedTarget
      if (related && card.contains(related)) return

      var st = getCardState(card)
      st.hovered = false
      st.trx = 0
      st.try_ = 0
      if (st.pressed) {
        releaseCardPress(card, st)
      } else {
        st.tsc = 1
        st.tly = 0
      }
      card.style.setProperty('--spot-o', '0')
      activeCards.add(card)
      wakeLoop()
    })

    document.addEventListener(
      'pointerdown',
      function (e) {
        var card = e.target && e.target.closest ? e.target.closest('[data-lp-tilt]') : null
        if (!card) return

        var rect = card.getBoundingClientRect()
        if (rect.width && rect.height) {
          card.style.setProperty('--mx', (e.clientX - rect.left).toFixed(1) + 'px')
          card.style.setProperty('--my', (e.clientY - rect.top).toFixed(1) + 'px')
          card.style.setProperty('--spot-o', '1')
        }

        var st = getCardState(card)
        if (st.releaseTimer) {
          clearTimeout(st.releaseTimer)
          st.releaseTimer = null
        }
        st.pressed = true
        st.pressAt = performance.now()
        st.pressX = e.clientX
        st.pressY = e.clientY
        st.pressMoved = false
        st.wiggleDir = Math.random() < 0.5 ? -1 : 1
        st.tsc = 0.968
        st.tly = 1
        /* Instant responsive squash start */
        st.vsc = -0.75
        activeCards.add(card)
        wakeLoop()
      },
      { passive: true },
    )

    document.addEventListener(
      'pointermove',
      function (e) {
        if (e.pointerType !== 'touch' || activeCards.size === 0) return
        activeCards.forEach(function (card) {
          var st = cardStates.get(card)
          if (!st || !st.pressed || st.pressMoved) return
          if (Math.hypot(e.clientX - st.pressX, e.clientY - st.pressY) > 12) {
            st.pressMoved = true
            cancelCardPress(card, st)
          }
        })
      },
      { passive: true },
    )

    function handleGlobalRelease() {
      var now = performance.now()
      activeCards.forEach(function (card) {
        var st = cardStates.get(card)
        if (!st || !st.pressed) return
        if (st.pressMoved) {
          cancelCardPress(card, st)
          return
        }
        var held = now - st.pressAt
        if (held < 70) {
          /* Let fast phone taps complete the brief squash before springing back */
          if (!st.releaseTimer) {
            st.releaseTimer = setTimeout(function () {
              st.releaseTimer = null
              releaseCardPress(card, st)
            }, 70 - held)
          }
        } else {
          releaseCardPress(card, st)
        }
      })
    }

    function handleGlobalCancel() {
      activeCards.forEach(function (card) {
        var st = cardStates.get(card)
        if (!st || !st.pressed) return
        cancelCardPress(card, st)
      })
    }

    window.addEventListener('pointerup', handleGlobalRelease, { passive: true })
    window.addEventListener('pointercancel', handleGlobalCancel, { passive: true })
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (motionRaf !== null) {
          cancelAnimationFrame(motionRaf)
          motionRaf = null
        }
        if (glowEl && glowState.visible) {
          glowState.visible = false
          glowEl.style.opacity = '0'
        }
      }
    })
    document.addEventListener('mouseleave', function () {
      if (glowEl && glowState.visible) {
        glowState.visible = false
        glowEl.style.opacity = '0'
      }
      for (var i = 0; i < magStates.length; i++) {
        magStates[i].tx = 0
        magStates[i].ty = 0
      }
      wakeLoop()
    })

    function stepMotion(now) {
      motionRaf = null
      if (document.hidden) return
      var dt = lastNow === null ? 0.016 : Math.min(0.034, (now - lastNow) / 1000)
      lastNow = now

      var keepAlive = false

      /* A) Step active cards (spring 3D tilt + press squash + 450ms wiggle) */
      var toDelete = []
      activeCards.forEach(function (card) {
        if (!card.isConnected) {
          toDelete.push(card)
          return
        }
        var st = cardStates.get(card)
        if (!st) {
          toDelete.push(card)
          return
        }

        st.vrx += ((st.trx - st.rx) * STIFF - st.vrx * DAMP) * dt
        st.vry += ((st.try_ - st.ry) * STIFF - st.vry * DAMP) * dt
        st.rx += st.vrx * dt
        st.ry += st.vry * dt

        st.vsc += ((st.tsc - st.sc) * 230 - st.vsc * 15) * dt
        st.sc += st.vsc * dt

        st.vly += ((st.tly - st.ly) * 190 - st.vly * 16) * dt
        st.ly += st.vly * dt

        var rz = 0
        var wiggling = false
        if (st.wiggleStart > 0) {
          var wt = (now - st.wiggleStart) / 1000
          if (wt < 0.46) {
            wiggling = true
            rz = 1.55 * st.wiggleDir * Math.exp(-wt * 7.8) * Math.cos(wt * 28)
          } else {
            st.wiggleStart = -1
          }
        }

        var moving =
          st.pressed ||
          wiggling ||
          Math.abs(st.trx - st.rx) > 0.02 ||
          Math.abs(st.try_ - st.ry) > 0.02 ||
          Math.abs(st.vrx) > 0.02 ||
          Math.abs(st.vry) > 0.02 ||
          Math.abs(st.tsc - st.sc) > 0.0008 ||
          Math.abs(st.vsc) > 0.002 ||
          Math.abs(st.tly - st.ly) > 0.03

        if (!moving && !st.hovered) {
          st.rx = 0
          st.ry = 0
          st.sc = 1
          st.ly = 0
          card.style.transform = ''
          toDelete.push(card)
        } else {
          if (moving) keepAlive = true
          card.style.transform =
            'perspective(900px) translate3d(0,' +
            st.ly.toFixed(2) +
            'px,0) rotateX(' +
            st.rx.toFixed(2) +
            'deg) rotateY(' +
            st.ry.toFixed(2) +
            'deg) rotateZ(' +
            rz.toFixed(2) +
            'deg) scale(' +
            st.sc.toFixed(4) +
            ')'
        }
      })

      for (var d = 0; d < toDelete.length; d++) {
        activeCards.delete(toDelete[d])
      }

      /* B) Step magnetic primary buttons */
      for (var i = 0; i < magStates.length; i++) {
        var ms = magStates[i]
        ms.vx += ((ms.tx - ms.x) * 180 - ms.vx * 16) * dt
        ms.vy += ((ms.ty - ms.y) * 180 - ms.vy * 16) * dt
        ms.x += ms.vx * dt
        ms.y += ms.vy * dt

        var magMoving =
          Math.abs(ms.tx - ms.x) > 0.04 ||
          Math.abs(ms.ty - ms.y) > 0.04 ||
          Math.abs(ms.vx) > 0.04 ||
          Math.abs(ms.vy) > 0.04

        if (magMoving) {
          keepAlive = true
          ms.el.style.setProperty('--mag-x', ms.x.toFixed(2) + 'px')
          ms.el.style.setProperty('--mag-y', ms.y.toFixed(2) + 'px')
        } else if (ms.tx === 0 && ms.ty === 0 && (ms.x !== 0 || ms.y !== 0)) {
          ms.x = 0
          ms.y = 0
          ms.el.style.setProperty('--mag-x', '0px')
          ms.el.style.setProperty('--mag-y', '0px')
        }
      }

      /* C) Step ambient 6% cursor glow */
      if (glowEl && glowState.visible) {
        var k = 1 - Math.exp(-dt * 12)
        glowState.x += (glowState.tx - glowState.x) * k
        glowState.y += (glowState.ty - glowState.y) * k
        glowEl.style.transform =
          'translate3d(' +
          (glowState.x - 290).toFixed(1) +
          'px,' +
          (glowState.y - 290).toFixed(1) +
          'px,0)'
        if (Math.hypot(glowState.tx - glowState.x, glowState.ty - glowState.y) > 0.4) {
          keepAlive = true
        }
      }

      if (keepAlive) {
        motionRaf = requestAnimationFrame(stepMotion)
      }
    }
  }

  /* ==========================================================================
     VIDEO PLAYBACK MANAGER — LAZY HYDRATION, PLAY ONLY WHILE INTERSECTING,
     PAUSE OFFSCREEN & GRACEFUL POSTER FALLBACK IF AUTOPLAY IS BLOCKED
     ========================================================================== */
  function initVideos() {
    var videos = document.querySelectorAll('.lp-bg-video')
    if (!videos.length) return

    var intersectingSet = new Set()

    function canUseVideo(video) {
      if (reducedMotion) return false
      if (shouldUseMobilePoster() && video.hasAttribute('data-lp-mobile-poster')) {
        return false
      }
      return true
    }

    function hydrateVideo(video) {
      if (video.dataset.lpHydrated === '1' || !canUseVideo(video)) return
      var posterVal = video.getAttribute('data-poster')
      if (posterVal && !video.getAttribute('poster')) {
        video.setAttribute('poster', posterVal)
      }
      var sources = video.querySelectorAll('source[data-src]')
      if (!sources.length) {
        video.dataset.lpHydrated = '1'
        return
      }
      for (var i = 0; i < sources.length; i++) {
        var srcVal = sources[i].getAttribute('data-src')
        if (srcVal) sources[i].setAttribute('src', srcVal)
      }
      video.dataset.lpHydrated = '1'
      video.muted = true
      video.load()
    }

    function markAutoplayBlocked(video) {
      var layer = video.closest ? video.closest('.lp-media-layer') : null
      if (layer) layer.classList.add('lp-video-blocked')
    }

    function shouldPlay(video) {
      if (!canUseVideo(video)) return false
      if (document.hidden) return false
      return intersectingSet.has(video)
    }

    function syncVideo(video) {
      if (shouldPlay(video)) {
        hydrateVideo(video)
        video.muted = true
        var p = video.play()
        if (p && typeof p.catch === 'function') {
          p.catch(function (err) {
            if (err && err.name !== 'AbortError') {
              if (video.paused) markAutoplayBlocked(video)
            }
          })
        }
      } else if (!video.paused) {
        video.pause()
      }
    }

    function syncAll() {
      for (var i = 0; i < videos.length; i++) syncVideo(videos[i])
    }

    if ('IntersectionObserver' in window) {
      var preloadObs = new IntersectionObserver(
        function (entries) {
          for (var j = 0; j < entries.length; j++) {
            if (entries[j].isIntersecting) {
              hydrateVideo(entries[j].target)
              if (entries[j].target.dataset.lpHydrated === '1') {
                preloadObs.unobserve(entries[j].target)
              }
            }
          }
        },
        { rootMargin: '420px 0px 420px 0px', threshold: 0 },
      )

      var vObs = new IntersectionObserver(
        function (entries) {
          for (var j = 0; j < entries.length; j++) {
            var v = entries[j].target
            if (entries[j].isIntersecting) {
              intersectingSet.add(v)
            } else {
              intersectingSet.delete(v)
            }
            syncVideo(v)
          }
        },
        { rootMargin: '0px', threshold: 0.01 },
      )

      for (var k = 0; k < videos.length; k++) {
        videos[k].pause()
        preloadObs.observe(videos[k])
        vObs.observe(videos[k])
      }
    }

    document.addEventListener('visibilitychange', syncAll)
    if (portraitQuery && portraitQuery.addEventListener) {
      portraitQuery.addEventListener('change', syncAll)
    }
    if (shortTouchLandscapeQuery && shortTouchLandscapeQuery.addEventListener) {
      shortTouchLandscapeQuery.addEventListener('change', syncAll)
    }
  }

  /* Boot everything in deterministic order */
  renderHowItWorks()
  renderFeatures()
  renderCommunityHub()
  wireCtas()
  initStepsPath()
  initScrollSystems()
  initReveals()
  initMeteorShower()
  initInteractiveMotion()
  initVideos()
})()
