# Luna Space — Landing Page (`luna-landing/`)

Standalone, dependency-free marketing landing page for **Luna Space**. Built with plain HTML, CSS, and classic IIFE scripts (no ES modules, no bundler, no backend) so it works both when opened directly via `file://` and when served over HTTP.

## How to Run

1. **Double-click (zero setup):** open `index.html` directly in any modern browser. All scripts, fonts, posters, and videos load via relative paths with no CORS or module restrictions.
2. **Local HTTP server (recommended for Lighthouse / URL debug flags):**
   ```bash
   npx serve luna-landing
   ```
   Then open the printed `http://localhost:...` URL.

## Configuration Flags (`js/data.js`)

Edit the top of `window.LUNA_DATA` in `js/data.js`:

| Flag         | Default                                | Purpose                                                                                                                                                                                       |
| ------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SIGNUP_URL` | `'http://localhost:5173/auth/sign-up'` | Destination URL wired to every primary CTA (`[data-lp-cta]`: hero button, nav pill, final CTA, and community join/room links).                                                                |
| `LOGIN_URL`  | `'http://localhost:5173/auth/sign-in'` | Destination URL wired to the `"Sign in"` link in the top navigation (`[data-lp-login]`) for returning users.                                                                                  |
| `APP_URL`    | Alias of `SIGNUP_URL`                  | Kept for backwards compatibility with any code reading `LUNA_DATA.APP_URL`.                                                                                                                   |
| `KEEP_BLUE`  | `false`                                | Video color-grading toggle. `false` applies the warm gold duotone matching the `#0e0904` / `#e7bd64` palette; `true` adds `html.lp-keep-blue` to keep the original cool blue/teal video look. |

> **Production launch reminder:** Before deploying, update both `SIGNUP_URL` and `LOGIN_URL` at the top of `js/data.js` from `http://localhost:5173/...` to your production domain (for example `https://app.lunaspace.dev/auth/sign-up` and `https://app.lunaspace.dev/auth/sign-in`, or relative paths `/auth/sign-up` and `/auth/sign-in` if served on the same origin).

> **Note on sample data:** Campus teams and chat snippets in `LUNA_DATA.sampleCommunity` (`js/data.js`) are illustrative sample data and clearly labelled in both code and UI.

## URL Debug Flags

Append any flag (combinable with `&`) to `index.html` to test fallback paths without changing OS settings or hardware:

| Flag       | Behaviour                                                                                                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?reduce`  | Mirrors `prefers-reduced-motion: reduce` (`html.lp-reduce`). Disables scramble, WebGL2 fibres, 3D tilt, tap wiggle, meteors, parallax, magnetic CTAs, cursor glow, and live team cycling; renders static layout with paused posters and simple fades only. |
| `?nowebgl` | Simulates missing WebGL2 / `EXT_color_buffer_float` or a `< 28 fps` device (`html.lp-nowebgl lp-no-gl`). Skips the fibres canvas and displays the graded `assets/posters/bg-hud.jpg` poster behind the same sticky hero layout.                            |
| `?mobile`  | Mirrors mobile-portrait behaviour (`html.lp-mobile`). Swaps background videos for crisp posters, disables desktop hover glow/tilt, caps the meteor shower to 2 streaks, and keeps tap wiggle active.                                                       |

## File Map

```text
luna-landing/
├── index.html                  # Semantic markup, SEO/OG/Twitter meta, <noscript>, URL flag bootstrap
├── README.md                   # This guide
├── css/
│   └── style.css               # All landing styles (prefixed with lp-), responsive rules, fallbacks
├── js/
│   ├── data.js                 # Config (SIGNUP_URL, LOGIN_URL, APP_URL alias, KEEP_BLUE), copy, and sample hub data
│   ├── fibres.js               # WebGL2 procedural gold fibres engine (DPR <= 1.6, FBO dispose)
│   ├── story.js                # 2-beat sticky scroll story, glyph scrambler, low-FPS & offscreen guards
│   └── main.js                 # Section renderers, scroll-drawn SVG path, meteor canvas, single-rAF
│                               # pointer physics, FLIP Community Hub, and offscreen video manager
└── assets/
    ├── logo.svg                # Crescent mark (used in header and favicon)
    ├── fonts/
    │   ├── geist-400.woff2
    │   ├── geist-500.woff2
    │   └── geist-600.woff2
    ├── posters/
    │   ├── bg-hud.jpg          # How It Works & WebGL2 fallback poster
    │   ├── bg-bands.jpg        # Community section poster
    │   └── bg-earth.jpg        # Final CTA poster & OG/Twitter preview image
    └── video/
        ├── bg-hud.{webm,mp4}   # How It Works ambient loop
        ├── bg-bands.{webm,mp4} # Community ambient loop
        └── bg-earth.{webm,mp4} # Final CTA drifting Earth loop
```

## Merging Into the Main Luna Space App

All landing classes use the **`lp-`** prefix to avoid collisions with the main app's Tailwind CSS and component styles. Two integration paths work cleanly:

### Option A — Separate Static Entry Route (Recommended, zero CSS bleed)

1. Copy `luna-landing/assets/` into `public/landing/assets/` (or keep as a standalone Vite multi-page entry at `landing.html`).
2. Copy `css/style.css` and `js/{data,fibres,story,main}.js` alongside the entry HTML and update asset paths if moved under `/landing/`.
3. Update `SIGNUP_URL` and `LOGIN_URL` at the top of `js/data.js` to your production domain or same-origin auth routes (`'/auth/sign-up'` and `'/auth/sign-in'`).

### Option B — Mounted Inside the React / Vite SPA

1. **Copy files:**
   - Copy `assets/` into `public/landing/` and update `url("../assets/...")` in `css/style.css` and `assets/...` paths in markup to `/landing/...`.
   - Copy `css/style.css` into `src/features/landing/landing.css`.
   - Copy `js/{data,fibres,story,main}.js` into `src/features/landing/` (or port `main.js`/`story.js` setup into a `useEffect` with cleanup of `window`/`document` listeners and `IntersectionObserver`s on unmount).
2. **Scope global selectors before importing into the SPA:**
   - All component classes already use the `lp-` prefix, **except** the top-level resets in `css/style.css` (`*, html, a, button, ::-webkit-scrollbar`). Wrap or remove those global rules (or scope them under `.lp-body`) so they do not override the main app's Tailwind preflight or scrollbar styles.
3. **Rename / avoid ID collisions:**
   - Prefix or verify uniqueness of generic element IDs if the main app uses them: `#story`, `#how-it-works`, `#features`, `#community`, `#cta`, `#main-content`. (All other IDs are already `lp-*` prefixed.)
   - Rename `window.LUNA_DATA` / `window.LUNA_FIBRES` only if the main app defines those globals (it currently does not).
4. **Update auth URLs:** set `SIGNUP_URL` and `LOGIN_URL` at the top of `js/data.js` to your production domain or in-app auth routes (`'/auth/sign-up'` and `'/auth/sign-in'`).
