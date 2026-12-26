import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Trackr - Share Progress & Stay Accountable',
    short_name: 'Trackr',
    description: 'A focused space for students to share daily learning progress, build consistency, and become 1% better every day.',
    // New visitors see the landing page; signed-in people are sent on to their feed by the proxy
    start_url: '/?source=pwa',
    id: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone'],
    // Tapping the icon brings the running app to the front (ServiceWorkerRegister.tsx opens other links in it)
    launch_handler: { client_mode: 'focus-existing' },
    orientation: 'portrait-primary',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    categories: ['education', 'social', 'productivity'],
    // Lets the site ask the phone whether the app is (still) installed
    related_applications: [{ platform: 'webapp', url: 'https://trackr-connect.vercel.app/manifest.webmanifest' }],
    icons: [
      {
        src: '/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  }
}
