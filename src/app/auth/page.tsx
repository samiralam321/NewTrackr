import { AuthForm } from "@/components/auth/auth-form"
import Link from "next/link"
import { ChartNoAxesColumn, Sprout, UsersRound } from "lucide-react"

export default function AuthPage() {
  return (
    <div className="flex min-h-dvh bg-gray-50/50 p-3 sm:p-6 lg:p-8 items-center justify-center">
      {/* Stable fixed-height card container on desktop to completely eliminate layout shifts */}
      <div className="mx-auto flex w-full max-w-6xl overflow-hidden rounded-[2.5rem] bg-white shadow-xl ring-1 ring-gray-100 lg:h-[724px]">
        
        {/* Left Side - Brand & Features Overview (Fixed dimensions, never shifts) */}
        <div className="relative hidden w-[45%] h-full flex-col bg-[#FCFBFF] p-12 pb-0 lg:flex overflow-hidden shrink-0">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-1 mb-8 relative z-20 group w-fit">
            <img 
              src="/logo.webp" 
              alt="Trackr Logo" 
              width={48}
              height={48}
              loading="eager"
              decoding="async"
              className="w-12 h-12 object-contain drop-shadow-sm scale-[1.3] origin-center transition-transform group-hover:scale-[1.35]" 
            />
            <span className="text-xl font-bold text-[#2D2459] ml-1">Trackr</span>
          </Link>

          {/* Feature List */}
          <div className="flex flex-col gap-6 relative z-20">
            {/* Feature 1 */}
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEECFF] text-violet-600">
                <Sprout className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-[#2D2459] mb-1">Track Progress</h3>
                <p className="text-[14px] leading-relaxed text-[#615C75]">Monitor your daily learning and<br/>achieve your engineering goals.</p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E6F8F1] text-emerald-600">
                <ChartNoAxesColumn className="h-6 w-6" strokeWidth={2.1} aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-[#2D2459] mb-1">Stay Consistent</h3>
                <p className="text-[14px] leading-relaxed text-[#615C75]">Build streak flames and make<br/>consistency your superpower.</p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFEAF0] text-rose-500">
                <UsersRound className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-[#2D2459] mb-1">Grow Together</h3>
                <p className="text-[14px] leading-relaxed text-[#615C75]">Share code, find SIH teammates,<br/>and learn with campus peers.</p>
              </div>
            </div>
          </div>

          {/* Decorative Stars */}
          <div className="absolute top-24 right-16 text-[#D6BCFA] opacity-50 z-0">✦</div>
          <div className="absolute top-[40%] right-10 text-[#F6E05E] opacity-70 z-0 text-sm">✦</div>
          <div className="absolute top-1/2 left-8 text-[#D6BCFA] opacity-50 z-0 text-sm">✦</div>

          {/* Bottom Illustration Container */}
          <div className="mt-auto -mx-12 flex justify-center relative items-end min-h-[220px]">
             {/* Background Smooth Mound */}
             <div className="absolute bottom-[-150px] left-[-20%] right-[-20%] h-[400px] bg-[#F2F0FF] rounded-[100%] z-0"></div>
             
             {/* Character Image */}
             <div className="relative z-10 w-[92%] max-w-[340px] flex justify-center pb-2">
               <img 
                 src="/auth-character.webp" 
                 alt="Trackr Mascot" 
                 width={340}
                 height={300}
                 loading="eager"
                 decoding="async"
                 className="w-full h-auto object-contain drop-shadow-sm"
               />
             </div>
          </div>
        </div>

        {/* Right Side - Interactive Authentication Center (Pinned top alignment to eliminate all layout shift) */}
        <div className="flex w-full h-full flex-col items-center justify-start pt-7 sm:pt-9 pb-4 px-5 sm:px-10 lg:w-[55%] overflow-y-auto">
          <div className="w-full max-w-[420px] text-center">
            
            {/* Mascot, headline and form */}
            <AuthForm />

          </div>
        </div>
        
      </div>
    </div>
  )
}
