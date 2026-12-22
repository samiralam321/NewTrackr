import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { LaunchSplash, LAUNCH_SPLASH_SCRIPT } from "@/components/pwa/launch-splash";
import { APPEARANCE_SCRIPT } from "@/lib/appearance";
import { InstallPWA } from "@/components/pwa/InstallPWA";
import { Analytics } from "@vercel/analytics/next";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep pinch-zoom available (accessibility); maximumScale only stops iOS input auto-zoom
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "Trackr - Share Progress & Stay Accountable",
    template: "%s | Trackr",
  },
  description:
    "A focused space for students to share daily learning progress, build consistency, and become 1% better every day.",
  applicationName: "Trackr",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Trackr",
  },
  formatDetection: {
    telephone: false,
  },
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://trackr-connect.vercel.app"),
  keywords: ["students", "coding", "streak", "DSA", "learning in public", "hackathons", "accountability"],
  openGraph: {
    type: "website",
    siteName: "Trackr",
    title: "Trackr - Share Progress & Stay Accountable",
    description:
      "A focused space for students to share daily learning progress, build consistency, and become 1% better every day.",
    images: [{ url: "/icon-512x512.png", width: 512, height: 512, alt: "Trackr" }],
  },
  twitter: {
    card: "summary",
    title: "Trackr - Share Progress & Stay Accountable",
    description: "Share daily learning progress, build streaks and grow with other students.",
    images: ["/icon-512x512.png"],
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icon-192x192.png",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${playfair.variable} font-sans h-full antialiased scroll-smooth`}
      suppressHydrationWarning
    >
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_SPLASH_SCRIPT }} />
        <link rel="preload" as="image" href="/hero-bg.webp" type="image/webp" fetchPriority="high" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var saved = localStorage.getItem('trackr-theme');
                  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var p = location.pathname;
                  var lightOnly = p === '/' || p.indexOf('/auth') === 0 || p === '/privacy' || p === '/terms';
                  if (!lightOnly && (saved === 'dark' || (!saved && prefersDark))) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch (e) {}
                try {
                  // A phone in Chrome's "Desktop site" mode: touch screen, narrow device, but a ~980px layout
                  // Chrome ignores the viewport tag there, so zoom the page back to the phone's real width;
                  // globals.css then treats it as a phone (breakpoints, viewport units).
                  var root = document.documentElement;
                  var fit = function () {
                    var narrow = Math.min(screen.width, screen.height);
                    var wide = Math.max(screen.width, screen.height);
                    var deviceWidth = window.innerHeight > window.innerWidth ? narrow : wide;
                    if (matchMedia('(pointer: coarse)').matches && narrow < 600 && window.innerWidth > deviceWidth * 1.4) {
                      var z = window.innerWidth / deviceWidth;
                      root.classList.add('phone-desktop-mode');
                      root.style.setProperty('--pdm-zoom', String(z));
                      root.style.zoom = String(z);
                    } else if (root.classList.contains('phone-desktop-mode')) {
                      root.classList.remove('phone-desktop-mode');
                      root.style.removeProperty('--pdm-zoom');
                      root.style.zoom = '';
                    }
                  };
                  fit();
                  window.addEventListener('resize', fit);
                } catch (e) {}
              })();
            `,
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.__deferredPrompt = null;
              window.addEventListener('beforeinstallprompt', function(e) {
                e.preventDefault();
                window.__deferredPrompt = e;
                if (window.__onBeforeInstallPrompt) {
                  window.__onBeforeInstallPrompt(e);
                }
              });
            `,
          }}
        />
      </head>
      <body className={`${inter.variable} ${playfair.variable} antialiased min-h-full flex flex-col`}>
        <LaunchSplash />
        <ThemeProvider>
          {children}
          <ServiceWorkerRegister />
          <InstallPWA />
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
