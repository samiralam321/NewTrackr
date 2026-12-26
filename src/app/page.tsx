import Link from "next/link"
import { Playfair_Display } from "next/font/google"
import { preload } from "react-dom"
import { InstallButton } from "@/components/pwa/InstallPWA"
import { getCommunityStats, formatStat } from "@/lib/stats/community-stats"
import { LandingSections } from "@/components/landing/landing-sections"
import { PaperPlane } from "@/components/landing/paper-plane"
import { FilmButton } from "@/components/landing/film"
import { Users, UsersRound, Zap, TrendingUp, ArrowRight, Play } from "lucide-react"

// Only this page uses it, so no other page has to load it
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], display: "swap", style: ["normal", "italic"] })

// Real community numbers, refreshed at most once an hour
export const revalidate = 3600

export default async function LandingPage() {
  preload("/hero-bg.webp", { as: "image", type: "image/webp", fetchPriority: "high" })
  const stats = await getCommunityStats()
  const showCounts = stats.students >= 50
  const studentsLabel = showCounts ? `Join ${formatStat(stats.students)} students` : 'Built for student developers'
  const collegesLabel = stats.colleges >= 10 ? `${formatStat(stats.colleges)} colleges connected` : 'Open to every college'

  const statTiles = showCounts
    ? [
        { value: formatStat(stats.students), label: 'Students' },
        { value: formatStat(stats.posts), label: 'Progress Logs Shared' },
        { value: formatStat(stats.colleges), label: 'Colleges' },
        { value: formatStat(stats.activeStreaks), label: 'Active Streaks Today' },
      ]
    : [
        { value: 'Free', label: 'For every student' },
        { value: '1 min', label: 'To log your progress' },
        { value: 'Daily', label: 'Coding arena' },
        { value: '0', label: 'Algorithmic noise' },
      ]

  return (
    <div className={`${playfair.variable} flex flex-col min-h-screen bg-white text-gray-900 overflow-x-clip selection:bg-violet-100 selection:text-violet-900`}>
      <main className="flex-1">
        {/* ================= HERO CONTAINER (Navbar + Hero Integrated on 4K Landscape Asset) ================= */}
        <div 
          className="relative w-full min-h-screen min-h-[100dvh] flex flex-col justify-between overflow-hidden bg-[#DFECFC]"
        >
          {/* Synchronously decoded high-priority hero background image - Eliminates reload flash/blink */}
          <img 
            src="/hero-bg.webp" 
            alt="Trackr landscape background" 
            role="presentation" 
            fetchPriority="high"
            loading="eager"
            decoding="sync"
            className="absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none z-0"
          />
          <PaperPlane />
          {/* Top Floating Pill Navigation Bar - Ribbon Style */}
          <div className="relative z-50 w-full flex justify-center px-4 pt-4 sm:pt-6">
            <header className="inline-flex items-center gap-4 sm:gap-7 lg:gap-8 px-3.5 sm:px-5 py-1.5 sm:py-2 bg-white rounded-full shadow-[0_4px_24px_rgba(0,0,0,0.08)] border border-gray-100/90">
              {/* Left: Trackr Logo & Brand */}
              <Link href="/" className="flex items-center gap-1.5 group shrink-0">
                <img 
                  src="/logo-160.webp" 
                  alt="Trackr Logo" 
                  width={32}
                  height={32}
                  className="w-7 h-7 sm:w-8 sm:h-8 object-contain scale-[1.1] origin-center transition-transform group-hover:scale-[1.15]" 
                />
                <span className="text-base sm:text-lg font-bold text-gray-900 tracking-tight">Trackr</span>
              </Link>
              
              {/* Navigation Links */}
              <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-xs sm:text-sm font-medium text-gray-600">
                <a href="#features" className="hover:text-[#6B46C1] transition-colors">Features</a>
                <FilmButton className="hover:text-[#6B46C1] transition-colors">How it Works</FilmButton>
                <a href="#why-trackr" className="hover:text-[#6B46C1] transition-colors">Why Trackr?</a>
                <a href="#community" className="hover:text-[#6B46C1] transition-colors">Community</a>
              </nav>

              {/* Right Action Buttons */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <InstallButton 
                  className="flex items-center gap-1 px-3 sm:px-3.5 h-7 sm:h-8 rounded-full border border-violet-200/90 bg-white hover:bg-violet-50/60 active:scale-95 text-[#6B46C1] text-xs font-semibold transition-all shadow-2xs cursor-pointer" 
                  iconClassName="w-3.5 h-3.5 text-[#6B46C1]"
                />
                <Link
                  href="/auth"
                  prefetch={true}
                  className="bg-[#6B46C1] hover:bg-[#5835A8] text-white rounded-full px-3.5 sm:px-4 h-7 sm:h-8 text-xs font-semibold shadow-xs transition-all hover:shadow-sm hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center"
                >
                  Get Started
                </Link>
              </div>
            </header>
          </div>

          {/* Hero Content Area - Centered in Viewport inside Lavender Dome - Shifted -35px Upward as a Group */}
          <section className="relative z-10 flex-1 flex flex-col items-center justify-center pt-8 sm:pt-12 md:pt-14 pb-20 sm:pb-28 md:pb-36 max-w-4xl mx-auto px-6 sm:px-8 text-center w-full -translate-y-8 sm:-translate-y-[35px]">
            
            {/* Centered Pill Badge */}
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-xs border border-violet-100 shadow-[0_4px_16px_rgba(107,70,193,0.08)] mb-6 sm:mb-8 animate-hero-badge">
              <span className="text-xs sm:text-sm font-semibold text-[#2D2459]">{studentsLabel}</span>
              <UsersRound className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B46C1] shrink-0" />
            </div>

            {/* Editorial Serif Heading matching Playfair Display reference exactly */}
            <h1 className="font-editorial text-4xl sm:text-5xl md:text-6xl lg:text-[68px] text-[#1E1738] font-normal tracking-[-0.015em] leading-[1.15] max-w-3xl mx-auto animate-hero-heading">
              <span className="block font-normal">A Space for Students to</span>
              <span className="block italic text-[#6B46C1] font-normal mt-1 sm:mt-2">Share, Learn and Grow</span>
            </h1>

            {/* Hero Description */}
            <p className="mt-5 sm:mt-6 text-base sm:text-lg md:text-xl text-[#524B6B] max-w-[620px] mx-auto leading-relaxed font-normal animate-hero-subtitle">
              Trackr helps you share daily progress, build consistency, and stay accountable with a community of learners.
            </p>

            {/* Call-to-Action Buttons */}
            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 w-full sm:w-auto animate-hero-cta">
              <Link
                href="/auth"
                prefetch={true}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#6B46C1] hover:bg-[#5835A8] text-white rounded-full px-8 py-3.5 text-sm sm:text-base font-semibold shadow-lg shadow-violet-500/25 transition-all hover:scale-105 active:scale-95 cursor-pointer"
              >
                <span>Start Your Journey</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </Link>
              <FilmButton
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full px-8 py-3.5 text-sm sm:text-base font-semibold border border-[#E2D9F3] bg-white hover:bg-violet-50 text-[#6B46C1] shadow-sm hover:shadow-md transition-all hover:scale-105 active:scale-95 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>See How It Works</span>
              </FilmButton>
            </div>

            {/* Social Proof & Value Props Bar Below Buttons */}
            <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6 gap-y-2 text-xs sm:text-sm font-medium text-[#4A3E72] animate-hero-subtitle">
              <div className="inline-flex items-center gap-1.5 sm:gap-2">
                <Users className="w-4 h-4 text-[#6B46C1] shrink-0" />
                <span>{showCounts ? `${formatStat(stats.students)} students` : 'Free forever'}</span>
              </div>
              <span className="hidden sm:inline-block h-3.5 w-px bg-violet-300/70" aria-hidden="true" />
              <div className="inline-flex items-center gap-1.5 sm:gap-2">
                <Zap className="w-4 h-4 text-[#6B46C1] fill-[#6B46C1] shrink-0" />
                <span>Build consistency</span>
              </div>
              <span className="hidden sm:inline-block h-3.5 w-px bg-violet-300/70" aria-hidden="true" />
              <div className="inline-flex items-center gap-1.5 sm:gap-2">
                <TrendingUp className="w-4 h-4 text-[#6B46C1] shrink-0" />
                <span>Grow together</span>
              </div>
            </div>
          </section>
        </div>

        <LandingSections collegesLabel={collegesLabel} statTiles={statTiles} />
      </main>

      {/* ================= MODERN FOOTER ================= */}
      <footer className="bg-white border-t border-gray-100 py-12 px-6 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <img src="/logo-160.webp" alt="Trackr" className="w-8 h-8 object-contain" />
            <span className="font-bold text-gray-900 tracking-tight text-lg">Trackr</span>
            <span className="text-xs text-gray-400 ml-2">© {new Date().getFullYear()} Trackr. Built for ambitious students.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm font-medium text-gray-500">
            <a href="#features" className="hover:text-violet-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-violet-600 transition-colors">How it Works</a>
            <a href="#why-trackr" className="hover:text-violet-600 transition-colors">Why Trackr?</a>
            <a href="#community" className="hover:text-violet-600 transition-colors">Community</a>
            <Link href="/privacy" className="hover:text-violet-600 transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-violet-600 transition-colors">Terms</Link>
            <Link href="/auth" className="hover:text-violet-600 transition-colors">Log In</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
