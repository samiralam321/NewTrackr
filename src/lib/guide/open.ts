/** Opens Jamun's chat (components/guide/guide-root.tsx), with a question already asked if there is one */
export function askJamun(topicId?: string) {
  window.dispatchEvent(new CustomEvent<string | undefined>("trackr:jamun", { detail: topicId }))
}
