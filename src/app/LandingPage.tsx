/**
 * Serves the standalone Luna Space hero/landing page full-bleed inside the app
 * root so CSS, WebGL2 fibres, and scroll-driven animations run identically with
 * zero conflict against the workspace shell.
 */
export function LandingPage() {
  return (
    <iframe
      src="/landing/index.html"
      title="Luna Space — Find Your Hackathon Team"
      className="fixed inset-0 h-dvh w-screen border-0 bg-[#0e0904]"
      allow="autoplay; fullscreen"
    />
  )
}
