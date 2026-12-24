<div align="center">
  <img src="public/icon-512x512.png" alt="Trackr" width="104" height="104" />

  # Trackr

  **The social network where students show their work.**

  Share what you learned today, keep your streak alive, play a daily quiz<br />
  and find internships and hackathons that are actually open.

  [**Open Trackr**](https://trackr-connect.vercel.app) · [Features](#features) · [Run it locally](#run-it-locally) · [Docs](#documentation)

  ![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
  ![React 19](https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white)
  ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
  ![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-0EA5E9?style=flat-square&logo=tailwindcss&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
</div>

<br />

<img src="docs/screenshots/desktop.webp" alt="Trackr home feed on a computer" width="100%" />

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/feed.webp" alt="Home feed on a phone" /></td>
    <td width="25%"><img src="docs/screenshots/opps.webp" alt="Opportunities with internships and hackathons" /></td>
    <td width="25%"><img src="docs/screenshots/quote.webp" alt="Quoting a post" /></td>
    <td width="25%"><img src="docs/screenshots/profile.webp" alt="Profile with streak and banner" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Feed</sub></td>
    <td align="center"><sub>Opportunities</sub></td>
    <td align="center"><sub>Quote</sub></td>
    <td align="center"><sub>Profile</sub></td>
  </tr>
</table>

<sub>The students and posts in these screenshots are made up.</sub>

## Why Trackr

Studying alone is easy to quit. Trackr makes daily progress visible: you post what you did, other students see it, and a streak gives you a reason to come back tomorrow.

## Features

**Feed**
- Post text, photos, code snippets, emoji and @mentions
- Like, reply, save, repost (with undo) and quote
- Tabs for everyone, people you follow, your college, opportunities and events

**Streaks and badges**
- Post every day to grow your streak
- 5 days earns the Blue Tick, 30 days the Golden Tick, 100 days the Diamond Tick

**Daily Arena**
- 5 new questions a day, 10 minutes on the clock
- Seven topics: DSA, OOP, DBMS, operating systems, networks, AI and aptitude
- Graded inside the database, with a leaderboard

**Opportunities**
- Internships, hackathons, contests and student programs gathered automatically from Devpost, Unstop, Codeforces, CodeChef, LeetCode and a curated student channel
- Expired listings drop off by themselves, and unpaid or off-topic ones are filtered out
- New openings appear while the page is open

**Messages, profile and more**
- Live direct messages with photos, end-to-end encrypted once both people have opened the current version
- Photos in comments and replies
- Profiles with a resume, animated avatars and banners
- Notifications that group likes and follows together, also on your phone when Trackr is closed
- Light, dim and black themes, six accent colours, and snow if you like it
- Installs on your phone like an app and keeps showing your last feed when you are offline

## Built with

| Part | Technology |
| --- | --- |
| Web app | [Next.js 16](https://nextjs.org) (App Router), [React 19](https://react.dev), TypeScript |
| Styling and motion | [Tailwind CSS 4](https://tailwindcss.com), [Framer Motion](https://motion.dev), [Lucide](https://lucide.dev) icons |
| Database, sign-in, files, live updates | [Supabase](https://supabase.com) (PostgreSQL with row level security) |
| Input checks | [Zod](https://zod.dev) |
| Hosting | [Vercel](https://vercel.com) |

```mermaid
flowchart LR
  U[Browser or installed app] --> N[Next.js on Vercel]
  U <-->|live posts and messages| S[(Supabase)]
  N --> S
  N -->|collects listings| O[Devpost, Unstop, contest sites]
```

## Run it locally

You need [Node.js](https://nodejs.org) 20.9 or newer and a free [Supabase](https://supabase.com) project.

**1. Get the code**

```bash
git clone https://github.com/samiralam321/NewTrackr.git
cd NewTrackr
npm install
```

**2. Set up the database**

In your Supabase project, open the SQL Editor and run these files in order:

1. `supabase_schema.sql`
2. `arena_schema.sql`
3. `seed_questions.sql`
4. every file in `migrations/`, in file name order

To allow Google sign-in, also turn on the Google provider under Authentication in Supabase.

**3. Add your keys**

```bash
cp .env.example .env.local
```

| Variable | Needed | What it is for |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project address |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public key |
| `NEXT_PUBLIC_APP_URL` | For your own deployment | The address your site runs on |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Admin jobs. Keep it on the server only |
| `ADMIN_SECRET_KEY`, `CRON_SECRET` | Optional | Protect the admin and sync endpoints |
| `FEED_SOURCES` | Optional | Extra public feeds for Opportunities, comma separated. Keep it on the server only |
| `PUSH_SECRET` | Optional | Turns on phone notifications. Any random text of 24 characters or more. Keep it on the server only |
| `RESEND_API_KEY`, `CONTACT_CREATOR_EMAIL` | Optional | Send contact form messages by email |

Never commit `.env.local`. It is already ignored by Git.

**4. Start it**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development |
| `npm run build` | Builds the production version |
| `npm run start` | Runs the production version |
| `npm run lint` | Checks the code style |
| `npx tsc --noEmit` | Checks the types |

## Project structure

```text
src/
  app/            Pages and API routes
    (app)/        Signed-in pages: dashboard, challenges, messages, profile, ...
    api/          Opportunities, arena, notifications, phone notifications, contact
  components/     Interface, grouped by feature
  lib/            Data access, live opportunities, streaks, caching, security
migrations/       Database updates, run in file name order
public/           Icons, avatars and pictures
docs/             Longer technical notes and screenshots
```

`backend/` (FastAPI) and `cross-platform/` (Expo) are separate experiments. The live website does not use them.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Security](docs/SECURITY.md)
- [Performance](docs/PERFORMANCE.md)

## Contributing

Found a bug or have an idea? [Open an issue](https://github.com/samiralam321/NewTrackr/issues). For code changes:

1. Fork the repo and create a branch
2. Make your change, then check that `npm run build` and `npx tsc --noEmit` pass
3. Open a pull request that says what changed and why

## Author

Made by **Samir Alam** · [@samiralam321](https://github.com/samiralam321)

If Trackr helps you stay consistent, a star on the repo means a lot.
