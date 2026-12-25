/** After a suggestion with gaps (___) went into the box: the first gap is marked, so typing fills it */
export function markGap(box: HTMLTextAreaElement | null) {
  requestAnimationFrame(() => {
    const at = box?.value.search(/_{3,}/) ?? -1
    if (box && at >= 0) box.setSelectionRange(at, at + (box.value.slice(at).match(/^_+/)?.[0].length ?? 3))
  })
}
