/** Opens Tracky's chat (components/guide/guide-root.tsx), with a question already asked if there is one */
export function askTracky(topicId?: string) {
  window.dispatchEvent(new CustomEvent<string | undefined>("trackr:tracky", { detail: topicId }))
}
