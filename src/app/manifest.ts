import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Trackr - Share Progress & Stay Accountable',
    short_name: 'Trackr',
    description: 'A focused space for students to share daily learning progress, build consistency, and become 1% better every day.',
    // Open straight into the app (signed-out users are sent to sign in)
    start_url: '/dashboard',
    id: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone'],
    orientation: 'portrait-primary',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    categories: ['education', 'social', 'productivity'],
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
