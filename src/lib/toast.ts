export type Toast = {
  text: string
  tone?: "done" | "repost" | "plain" | "error"
  /** Show it above a full-screen sheet such as the comments */
  over?: boolean
  action?: { label: string; onClick?: () => void; href?: string }
}

/** Small message at the bottom of the screen, with an optional button (components/ui/app-toast.tsx) */
export function showToast(toast: Toast) {
  window.dispatchEvent(new CustomEvent<Toast>("trackr:toast", { detail: toast }))
}
