import { LegalPage } from "@/components/legal/legal-page"

export const metadata = { title: "Terms of Service" }

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 20, 2026">
      <p>By creating an account or using Trackr you agree to these terms.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must provide accurate information and keep your login secure.</li>
        <li>One person, one account. Do not impersonate other people or organisations.</li>
      </ul>

      <h2>Community rules</h2>
      <ul>
        <li>Share genuine progress. Do not post spam, scams, hate, harassment or sexual content.</li>
        <li>Respect copyright: only share code and images you have the right to share.</li>
        <li>Do not attempt to cheat streaks, the Daily Arena or leaderboards, or to access other users&apos; data.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. You give Trackr permission to display it within the service so the
        community can see it. You can delete your content at any time.
      </p>

      <h2>Moderation</h2>
      <p>We may remove content or suspend accounts that break these rules.</p>

      <h2>No warranty</h2>
      <p>
        Trackr is provided “as is”. Opportunity listings are gathered from public sources; always confirm details
        on the organiser&apos;s official website before applying.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. Continued use after an update means you accept the new terms.</p>
    </LegalPage>
  )
}
