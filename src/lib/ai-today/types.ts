export const KINDS = ["Mind-blowing", "Science", "Robots", "Strange but true", "New AI", "Future of work", "Watch out", "India"] as const

export type Story = {
  id: string
  kind: (typeof KINDS)[number]
  title: string
  /** The one number or word that makes you look twice, and what it is: "97%" "of its brain cells removed" */
  big: string
  bigIs: string
  /** What happened, in plain words */
  what: string
  /** Why it matters to a student */
  why: string
  source: string
  url: string
  /** The site's own preview picture, shown from the site */
  image?: string
  /** When the source published it */
  at: string
  /** How many of our sources wrote about it */
  seenIn: number
}

export type Word = { word: string; means: string; say: string }

/** One day's stories. The day starts at 6 in the morning in India. */
export type Edition = { day: string; stories: Story[]; word: Word }

export type AiToday = { today: Edition | null; before: Edition | null }
