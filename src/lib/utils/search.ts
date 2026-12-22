/** Search text made safe to put inside a database filter: % _ , ( ) " \ and * have a meaning there */
export const searchText = (s: string, max = 60) => s.replace(/^@/, "").replace(/[%_,()"\\*]/g, " ").trim().slice(0, max)

/** Text that must match exactly in an ilike filter ("a_b" would also match "axb") */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, c => `\\${c}`)
