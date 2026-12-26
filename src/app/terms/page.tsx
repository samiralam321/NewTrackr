import { LegalPage } from "@/components/legal/legal-page"

export const metadata = { title: "Terms of Service" }

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 26, 2026">
      <p>By creating an account or using Trackr you agree to these terms.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must provide accurate information and keep your login secure.</li>
        <li>One person, one account. Do not impersonate other people or organisations.</li>
      </ul>

      <h2>Community rules</h2>
      <ul>
        <li>No abusive language in any language or spelling, in posts, comments, messages, names or bios.</li>
        <li>No nudity, pornography or other sexual content, in photos or in words.</li>
        <li>No hate, threats, bullying or harassment, and nothing that encourages someone to hurt themselves or others.</li>
        <li>Share genuine progress. No spam or scams.</li>
        <li>Respect copyright: only share code and images you have the right to share.</li>
        <li>Do not attempt to cheat streaks, the Daily Arena or leaderboards, or to access other users&apos; data.</li>
      </ul>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. You give Trackr permission to display it within the service so the
        community can see it. You can delete your content at any time.
      </p>

      <h2>Moderation</h2>
      <p>
        Words and photos are checked before they are shared, and anything that looks abusive or sexual is refused. The
        check is automatic, so it can miss something or get it wrong. Please report what it misses. We may remove
        content and suspend accounts that break these rules, for a while or for good.
      </p>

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
