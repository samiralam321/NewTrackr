/**
 * The same check for abusive words the database does for posts and comments (migrations/20261224_moderation.sql).
 * Private messages are locked before they leave the device, so theirs has to happen here.
 */
const WORDS = (
  "nigger,nigga,faggot,kike,spic,wetback,tranny,raghead,paki,coon,motherfucker,fuck you,fuck u,fuck off,cunt,whore,slut,cocksucker," +
  "kill yourself,kill urself,kys,go kill yourself,i will kill you,i will rape you,rape you,rape her,should be raped," +
  "send nudes,send me nudes,child porn,cp links,pornhub,xvideos,xnxx,xhamster,onlyfans,redtube,youporn," +
  "madarchod,maderchod,madarchood,madarjaat,madharchod,behenchod,bhenchod,behanchod,bhenchodd,bahenchod,benchod,behnchod,bhnchod," +
  "bhosdike,bhosdiwale,bhosadike,bhosdi,bhosda,bsdk,chutiya,chutiye,chutia,chutiyapa,chutmarike," +
  "gaandu,gandu,gaand,gaand mara,gand mara,lavde,lavda,laude,lawde,randi,randwa,rand ki aulad,randi ka bachha," +
  "jhaatu,jhatu,jhaat,katua,katue,teri maa ki,teri maa ka,maa chuda,maa chuda le,tere maa ki,chudai,chudwa"
).split(",")
const HINDI = "मादरचोद,बहनचोद,भेनचोद,भोसड़ीके,भोसडीके,भोसड़ी,चूतिया,चूतिये,गांडू,गाँडू,रंडी,लौड़े,लवड़े".split(",")

const latin = new RegExp(`(?<![a-z0-9])(?:${WORDS.map(w => w.replace(/[a-z]/g, "$&+").replace(/ /g, "\\s+")).join("|")})s?(?![a-z0-9])`)
const hindi = new RegExp(`(?<![\\u0900-\\u097F])(?:${HINDI.join("|")})(?![\\u0900-\\u097F])`)

/** Sees through capital letters, "ch00tiya", "f.u.c.k", "cuuunt" and hidden characters. Code snippets are skipped. */
export function hasBlockedWords(text: string): boolean {
  let t = text.toLowerCase().replace(/```[\s\S]*?```/g, " ").replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "").replace(/_/g, " ")
  const plain = t.replace(/[0-9]/g, "")
  t = t.replace(/([a-z0-9])@(?=[a-z0-9])/g, "$1a").replace(/([a-z])!(?=[a-z])/g, "$1i")
    .replace(/[013457$]/g, c => ({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", $: "s" })[c]!)
  t = `${t} ${t.replace(/(?<=(?<![a-z0-9])[a-z])[ .*-]+(?=[a-z](?![a-z0-9]))/g, "")} ${plain}`
  return latin.test(t) || hindi.test(t)
}
