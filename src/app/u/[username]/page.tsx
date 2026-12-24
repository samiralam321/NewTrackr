import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { GraduationCap, Link2 } from "lucide-react"
import { ProfileBanner } from "@/components/profile/profile-banners"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getPublicProfile } from "@/lib/share-card/public-profile"
import { cardName, profilePath } from "@/lib/share-card/profile"
import { smallImage } from "@/lib/small-image"
import { getBadgeLevel, liveStreak, plural } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

/**
 * A profile for people without an account, and for the previews chats show. lib/supabase/middleware.ts serves it
 * at /profile/<name> to everyone who isn't signed in. It is made once and kept for an hour, so a link that goes
 * round costs the database nothing.
 */
export const revalidate = 3600
export const generateStaticParams = () => []

type Props = { params: Promise<{ username: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getPublicProfile((await params).username)
  if (!found) return { title: "Profile not found", robots: { index: false } }
  const { profile, image } = found
  const title = `${cardName(profile)} (${getUserHandle(profile.full_name, profile.username)})`
  const description = profile.bio?.replace(/\s+/g, " ").trim()
    || `${profile.college ? `${profile.college}. ` : ""}See what ${cardName(profile)} is learning and building on Trackr.`
  const url = profilePath(profile)
  return {
    title, description,
    alternates: { canonical: url },
    // People share their own link; search engines don't list them
    robots: { index: false, follow: true },
    openGraph: { type: "profile", siteName: "Trackr", title, description, url, images: [{ ...image, alt: `${title} on Trackr` }] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image.url, alt: `${title} on Trackr` }] },
  }
}

export default async function PublicProfile({ params }: Props) {
  const found = await getPublicProfile((await params).username)
  if (!found) notFound()
  const { profile, posts, followers, following } = found
  const name = cardName(profile), first = name.split(" ")[0], streak = liveStreak(profile)
  const auth = `/auth?redirectTo=${encodeURIComponent(profilePath(profile))}`
  const quiet = "text-[#536471] dark:text-[#71767b]"
  const numbers: [string, string][] = [
    [following.toLocaleString("en-US"), "Following"],
    [followers.toLocaleString("en-US"), followers === 1 ? "Follower" : "Followers"],
    [posts.toLocaleString("en-US"), posts === 1 ? "Post" : "Posts"],
  ]
  return (
    <div className="min-h-[100dvh] bg-white dark:bg-black text-[#0f1419] dark:text-[#e7e9ea]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-[600px] sm:border-x border-[#eff3f4] dark:border-[#2f3336]">
        <header className="sticky top-0 z-10 flex h-[56px] items-center justify-between bg-white/85 dark:bg-black/80 px-4 backdrop-blur-xl">
          <Link href="/" className="flex items-center gap-1.5 text-[19px] font-extrabold tracking-tight">
            {/* eslint-disable-next-line @next/next/no-img-element -- already small */}
            <img src="/logo-160.webp" alt="" className="-mx-1 h-11 w-11 object-contain" />Trackr
          </Link>
          <Link href={auth} className="grid h-9 place-items-center rounded-full border border-[#cfd9de] dark:border-[#536471] px-4 text-[14px] font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.08]">Log in</Link>
        </header>
        <main>
          <div className="relative h-[130px] sm:h-[200px] bg-[#f7f9f9] dark:bg-[#16181c]">
            <ProfileBanner banner={profile.banner} userId={profile.id} className="absolute inset-0" />
          </div>
          <div className="px-4 pb-10">
            <div className="flex items-start justify-between">
              {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
              <img
                src={smallImage(profile.avatar_url, 384) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff`}
                alt={`Photo of ${name}`}
                className="relative -mt-[15%] sm:-mt-[68px] aspect-square w-[25%] min-w-[84px] max-w-[134px] rounded-full border-4 border-white dark:border-black bg-white object-cover"
              />
              <Link href={auth} className="mt-3 grid h-10 place-items-center rounded-full bg-violet-600 hover:bg-violet-700 px-6 text-[15px] font-bold text-white transition-colors">Follow</Link>
            </div>
            <h1 className="mt-3 flex items-center gap-1 text-[20px] font-extrabold leading-6">
              <span className="min-w-0 break-words">{name}</span>
              <VerifiedBadge level={getBadgeLevel(profile.consistency_score, profile)} nameOrHandle={profile} size="md" />
            </h1>
            <p className={`text-[15px] ${quiet}`}>{getUserHandle(profile.full_name, profile.username)}</p>
            {profile.bio && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-5">{profile.bio}</p>}
            <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14.5px] ${quiet}`}>
              {profile.college && <span className="inline-flex items-center gap-1"><GraduationCap className="h-[17px] w-[17px] shrink-0" />{profile.college}</span>}
              {profile.website && (
                <a href={/^https?:\/\//.test(profile.website) ? profile.website : `https://${profile.website}`} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 text-violet-600 dark:text-violet-400 hover:underline">
                  <Link2 className={`h-[17px] w-[17px] shrink-0 ${quiet}`} /><span className="max-w-[220px] truncate">{profile.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
                </a>
              )}
            </div>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14.5px]">
              {numbers.map(([n, label]) => <span key={label}><strong className="tabular-nums">{n}</strong> <span className={quiet}>{label}</span></span>)}
              {streak > 0 && <span><strong className="tabular-nums">{plural(streak)}</strong> <span className={quiet}>streak</span></span>}
            </p>
            <section className="mt-8 border-t border-[#eff3f4] dark:border-[#2f3336] pt-7">
              <h2 className="text-[22px] font-extrabold leading-7 tracking-[-0.01em]">See what {first} is working on</h2>
              <p className={`mt-1.5 text-[15px] leading-[22px] ${quiet}`}>Trackr is where students post what they learned today, keep a streak and find opportunities. It&apos;s free.</p>
              <Link href={auth} className="mt-5 grid h-12 w-full place-items-center rounded-full bg-violet-600 hover:bg-violet-700 text-[16px] font-bold text-white transition-colors">Join Trackr</Link>
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}
