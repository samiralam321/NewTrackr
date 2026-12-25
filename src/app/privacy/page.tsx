import { LegalPage } from "@/components/legal/legal-page"

export const metadata = { title: "Privacy Policy" }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 25, 2026">
      <p>
        Trackr is a community where students share their learning progress. This page explains what we
        collect, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details</strong>: your email address and sign-in provider, used only to log you in.</li>
        <li><strong>Profile</strong>: name, username, photo, bio, college, website and an optional resume you upload. These are public.</li>
        <li><strong>Content</strong>: posts, comments, likes, reposts, bookmarks and follows. Posts and comments are public.</li>
        <li><strong>Messages</strong>: direct messages are visible only to you and the person you message. Once you have both opened the current version of Trackr, texts and photos are end-to-end encrypted: we store only the locked version. Older messages are not. We can still see who wrote to whom and when.</li>
        <li><strong>Phone notifications</strong>: if you turn them on, an address for your device, used only to send them. Turning them off deletes it.</li>
        <li><strong>Daily Arena</strong>: your answers, score and time for each challenge. Scores appear on the leaderboard.</li>
        <li><strong>Writing help and Tracky</strong>: when you ask for help with a post, or ask Tracky, our berry guide, something without a ready answer, that text is sent to Groq, a company that runs open AI models, to write the answer. Your name and account are not sent with it. Common answers are kept for a week, without a name.</li>
        <li><strong>Usage analytics</strong>: anonymous page-view statistics (no advertising trackers).</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run the product: show your feed, streaks, badges, notifications and leaderboards.</li>
        <li>To keep Trackr safe: prevent spam, abuse and cheating.</li>
        <li>We do not sell your personal data and we do not run ads.</li>
      </ul>

      <h2>Where it is stored</h2>
      <p>
        Data is stored with our infrastructure providers (Supabase for the database, authentication and file
        storage, and Vercel for hosting). Access is restricted by row-level security so that private data such
        as messages and bookmarks can only be read by their owners.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Edit or remove profile details and your resume at any time from your profile.</li>
        <li>Delete any post or comment you created.</li>
        <li>Ask us to delete your account and associated data by contacting us from the app&apos;s Contact option.</li>
      </ul>

      <h2>Contact</h2>
      <p>Questions about privacy? Use the Contact option in the app menu and we will get back to you.</p>
    </LegalPage>
  )
}
