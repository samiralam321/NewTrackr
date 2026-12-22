import type { MetadataRoute } from "next"

const BASE = process.env.NEXT_PUBLIC_APP_URL || "https://trackr-connect.vercel.app"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/auth", "/privacy", "/terms"],
        disallow: ["/api/", "/dashboard", "/messages", "/notifications", "/saved", "/challenges", "/moderation"],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  }
}
