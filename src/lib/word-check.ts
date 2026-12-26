/**
 * Refuses abusive and sexual words in English, Hindi and Hinglish before anything is posted.
 *
 * The same rules run twice: here, so the person hears about it at once, and in the database, so nobody gets around
 * them by skipping the app. The database's copy is written from this file: after a change, run
 * `node scripts/word-check-sql.mjs`, give the new SQL file to the database, and run `node scripts/test-word-check.mjs`.
 *
 * Also covers the abusive words of three public lists: LDNOOBW (CC BY 4.0), Hinglish_Profanity_List by pmathur5k10 and
 * indian_swear_words by code-bhai. Their everyday and medical words ("chup", "haathi", "vagina") are left out on purpose.
 *
 * Milder words live in the moderation_words table, where a reviewer can add and remove them at /moderation.
 */

/**
 * How the Latin patterns are written: every letter also matches when it is repeated ("fuuuck"), and
 *   a?     may be missing          T   exactly one t ("chutiya", but not "chuttiya", a holiday)
 *   space  something in between    ~   maybe something in between ("madarchod", "madar chod")
 */
const LATIN = [
  // English
  "(mother~?|mutha~?)?fu[ck]*k(ing|in|ers?|ed|s|u|you|off|all|boy|face|head)?|fck(ing|in|ers?|ed|u|you|off)?|fuc|fuq|fcuk(ing)?|phuck(ing)?|fkn|stfu|gtfo|motherf",
  "(son of a )?b[iy]a?tch(es|y|ing|ass|a)?|btch|biatch|a[sz][sz]~holes?|arse~holes?|(dumb|jack|dip)~(ass|shit)",
  "(ape|bull|horse|holy|piece of)?~?shit(s|ty|ter|head|heads|hole|show|bag|blimp)?|bastard(s|o)?|ass(munch|hat|wipe|lick|licker|fuck)|(smart|lazy|fat|big|my|your|ur|his|her) ass|butt~(hole|holes|plug|cheeks|fuck)|bung~hole|bollocks|piss off|wank|tosser",
  "dicks?|cocks?|clits?|anal|boners?|jizz|bukkake|bdsm|bondage|camel toe|cam~(girl|slut|whore)s?|circle~jerk|(cunni|ani)lingus|fellatio|cumming|cum (on|in|inside) (my|your|her|me|you)|dog(gy|gie|y)~style|double penetration|dry hump(ing)?",
  "finger~bang|fisting|foot fetish|fem~dom|futanari|golden showers?|goatse|hookers?|incest|jack off|jerk~off|jail~bait|pthc|orgy|orgies|orgasms?|pant(y|ies)|rimming|she~male|sodom(y|ize)|strap~on|strip club|threesome|tits|titt(y|ies)|topless|upskirt|voyeur|nympho(mania|maniac)?|ecchi|yaoi|bimbos?|busty",
  "auto~erotic|erotica?|be?a?stiality|blumpkin|bulldyke|carpet~muncher|cornhole|dirty sanchez|dominatrix|felch(ing)?|fudge~packer|humping|jigg?erboo|kinky|muff~div(er|ing)|nambla|poon~tang|punany|queef|schlong|shota|splooge|spooge|smut|spread legs|tub~girl|zoophilia|two girls one cup|one cup two girls|nsfw|booty call|big breasts|barely legal|reverse cowgirl|tea bagging|yiffy|voyeurweb|mound of venus",
  "wetbacks?|trann(y|ies)|(rag|towel)~heads?|kikes?|spics?|coons?|nig~nogs?|beaners?|darkies|jigg?aboo|slant~eye|white power|chink(s|i|is|y|ies)?|paKis|paKi (bastard|terrorist|dog)s?",
  "cunt[a-z]*|twats?|wankers?|whores?|sluts?|slutty|puss(y|ies)|dick~(head|face|suckers?)|cock~suckers?",
  "(suck|lick|ride|my|your|ur|big|huge|small|tiny) (my |your |ur )?(dick|cock|penis|vagina)s?|suck my balls",
  "nigg(a|er)(s|z)?|fagg[oi]t(s)?",
  "kill (your|ur) ?self|kys|hang (your|ur)self|(i|we) (will|wil|ll|am going to|am gonna|m gonna) (kill|rape|murder) (you|u|ur|your|her|him)",
  "(rape|raping) (you|u|her|him|them)|(should|must) be raped",
  "porn(o|s|hub|star|stars|site|sites|ography|ographic)?|xnxx|xvideos?|xhamster|redtube|youporn|brazzers|onlyfans|chaturbate|hentai|child porn|cp links",
  "(blow|hand|rim|foot)~jobs?|cum~shots?|creampie|deep~throat|gang~bang|milfs?|dildos?|horny|boobs|boobies|sexting",
  "(send|share|show|post|want|leaked?|your|ur|her) (me |us )?(your |ur |some |her )?nudes?|nude (pic|pics|photo|photos|image|images|video|videos|girls?|selfies?)|nudes",
  "(group|gay|live|phone|anal|oral|desi) ?sex|sex~(videos?|chats?|tapes?|calls?|cam|clips?|story|stories|toys?|services?)|sexy (videos?|photos?|pics?|girls?|bhabhi|aunty)|(want|wanna|let us|lets) (to )?(have )?sex|(hot|desi) (bhabhi|aunty)|(leaked|viral|desi) mms|call~girls?|escort (services?|girls?)",

  // Hinglish
  "ma?dh?[aeiu]?r[aeiu]?~ch[ou]d(h|a|e|o|on|i|u|s|ne|ni)?|ma?dh?[aeiu]?r?[aeiu]?ch[ou]d(h|a|e|o|on|i|u|s|ne|ni)?|mdrchd|madar~j[aou]+[dt]",
  "(ba?e?h[aei]?n|ben|ban|bh?n|pen|bhain)[aeo]?~ch[ou]d(h|a|e|o|on|i|u|s|ne|ni)?|(bh?en|behen|bahen|bhain|pen|ban)cho|beti~chod",
  "bh?[ou]sa?d[iy]?(k|ke|ka|ki|a|e|i|o|u|wal[aei]|kay|key)|bh?sd[iy]?k[aeiy]?|bh[ou]sa?d(a|e|i|o)?~(k[aeiy]|wal[aei])|bh[ou]sd[a-z]?|bhosad|bho?n?sri~k[aeiy]|bhon?s[dr]iwal[aei]|bkl|bakl[ou]l",
  "cH(u|oo)T(i|y|iy)[aeo](pa|panti|s|on)?|ch(u|oo)tmar(i|iya|ike|ika)?|cH(u|oo)T(ad|iyad)|cH(u|oo)T(?! *(ga|gy|gi|ja|ra|rh|na|ne|pa|ch|hu|di|ti|si))",
  "chudai(khana|baaz)?|chodai|chudaap|tu chuda|chodu (bhagat|hai|saa?l[ae])|chode(la|ra)|chodra|ma+chudi|chud(wa|wana|wane|wale|akkad|akad|asi|enge|unga)|chud (ga|gy|gi|ja|le)[a-z]*|(ma|bh?e?he?n|gand|gaand) ?(ko )?~chod[a-z]*|tuj?h?e chod(u|unga|enge)",
  "gand(u|o|oo)?|gaand(?!h)[a-z]*|gand(mar|mas|fa|pha|kat|nat|pai|chod)[a-z]*|gaa?nd (ma|me|pe|fa|pha)[a-z]*",
  "l(a|o)[uvw]+d(a|e|o|u|i|on|iya)|loda|lodu|lundu?~(le|lo|pe|par|chus|choos|choot|khada|khor|fakir)[a-z]*|lund(topi|ure|oos|u|baaz)|(mera|mere|tera|tere|uska|apna|sabka) (lund|lauda|loda)|lund",
  "(bh?e?he?n|ma|maa) ?k[aei]~(lod|lo[uvw]d|la[uvw]d)[aeiou]|baa?k~ch[ou]d(i|e|u|a)?",
  "raand[a-z]*|rundi|randaap|r[au]nd[iy](ya|yo|yon|khana|baaz|baz|bazi|rona|s)?|rand(wa|we|ikhana)|rand k[iey] (aulad|olad|bacch?[ae])",
  "jhaant(u|o|e|a)?|jhant(u|o|e|a|en|ein)?|jhaat(u|o|e|on)?|jhatu",
  "hara+m(i|io|iyo|zad[aei]|jad[aei]|khor|kh?or[aeio]?|ipan|ipana)|ka+m[ie]+n(a|e|ey|on|apan|epan)",
  "kut[aei](ya)? (sal[aei]|kamin[ae]|harami)|(saa?l[aei]|abe|oye) (kut[aei]|kutiya|suar)|(kut[aeiy]|suar|sooar|suwar|gadhe) k[iey] (aulaa?d|olaa?d|jaa?t|pil+[ae])|kut[iy]+a|sua+r|suwar|soow?er",
  "bakland|bhoo?tni k[aeiy]|bhangi|chooch(i|e|iya|iyan)|chuch(i|e|iya|iyan)|gh?ashti|ghasti|muth?thal|tatt[ei]|thara?ki|tharak|pucchi|najayaz (aulaa?d|paida)[a-z]*|mu+h me(i|n|in)? le(le)?|mul+[aei]~katu[aei]|katu[ae]|mul+[aei]~ke~baal|(momedan|musalman)~katu[ae]",
  "bh[ae]n?dh?[wv][aeiou]|chh?ina+l|betichod|mu+th (mar|maar)[a-z]*|phud[iy]|fudd[iy]",
  "ter[iey] (ma|maa|maan|behe?n|bh?e?hen|bahan) k[aiey]( (chu|cho|bho|sal|saa|gand|gaand)[a-z]*| a?ankh|(?! *[a-z]))|(ma|maa|behen|bhen) ~chud(a|w|v|g|n|e)[a-z]*",
  "tmk[cb]|mkc|mc bc|bc mc|(abe|oye|saa?l[ae]|teri|kya|yaar|yar|bhai|tu|hai) bc|(abe|oye|saa?l[ae]) mc|bc (kya|tu|tere|teri|abe|saa?l[ae]|yaar|yar|chup|kaun)",
]

/** These are refused inside a longer word or name too: "@madarchod_king" */
const ANYWHERE = ["fuck", "motherfuc", "madarcH[ou]d", "b(eh|h)[ea]?ncH[ou]d", "bahencH[ou]d", "bhosd[ik]", "cHuTiy[ae](?!n)", "(bal|bhai|bach+[aei]|bosad|bhosad|bum|bhagat|fakeer|pari|pati|biwi|khandan|madhav|beti|didi)chod", "chudai(?!l|p)", "pornhub", "xvideos", "a[s][s]hole"]

/** Written without the dot under the letter, with one spelling for the nasal sound (see forms) */
const HINDI = [
  "मा?दर ?च[ोौु][दत]", "(बहन|बहिन|बेहन|बहेन|भेन|भैन|बेन|भहन) ?(के ?ल|च[ोौु]द|चो([^ऀ-ॿ]|$))", "भ[ोौु]स[िीा]?ड", "भोसरी ?के",
  "च[ुू]त[िी]य", "च[ुू]त(ड|मार|([^ऀ-ॿ]|$))", "गांड([ूुोमफ]|([^ऀ-ॿ]|$))", "लंड([^ऀ-ॿ]|$)", "ल[ोौ]ड[ाेू]([^ऀ-ॿ]|$)", "लवड[ाेू]",
  "रंड[ीि]", "झां?ट[ूुोे]?([^ऀ-ॿ]|$)", "हराम(ी|ि|जा|जद|खो)", "कमीन[ाेो]", "भड[वु][ाेएआ]", "छिना?ल([^ऀ-ॿ]|$)", "चोद", "चुद(ा|व|ने|ी|ेग|ते|ती)",
  "(कुत्ते|सूअर|सुअर|गधे) (की औलाद|के पिल्ल)", "साल[ाेी] (कुत्त|सूअर|सुअर)", "(मां|मा) ?(की|के) ?(चूत|चुत|भोस)", "तेरी (मां|मा|बहन) (की|का|के)( आंख([^ऀ-ॿ]|$)|[^ऀ-ॿ ]| *$| *[^ऀ-ॿ ])",
  "फुद्दी", "मुठ मार", "पोर्न", "सेक्सी? (वीडियो|विडियो|फोटो|चैट)", "नंगी (फोटो|तस्वीर|वीडियो|विडियो|लडकी|पिक)", "फक ?(यू|ऑफ)", "फकिंग", "बास्टर्ड",
]

/** Harmless, and removed before looking */
const FINE = "moby dick|dick (smith|cheney|van dyke|johnson)|philip k dick|(cum|summa|magna) laude|niki lauda|lund (university|universitet|sweden)|(university of|at|in) lund"

function pattern(source: string): string {
  let out = ""
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    let unit = ""
    if (c === "[") { const end = source.indexOf("]", i); unit = source.slice(i, end + 1); i = end }
    else if (c >= "a" && c <= "z") unit = c
    else if (c >= "A" && c <= "Z") { const x = c.toLowerCase(); out += `${x}(?!${x})`; continue }
    else if (c === " " && source[i + 1] !== "*" && source[i + 1] !== "?") { out += "[^a-z0-9]+"; continue }
    else if (c === "~") { out += "[^a-z0-9]{0,4}"; if (source[i + 1] === "?") i++; continue }
    else { out += c; continue }
    const next = source[i + 1]
    if (next === "?") { out += `${unit}*`; i++ } else if (next === "+" || next === "*") { out += unit + next; i++ } else out += `${unit}+`
  }
  return out
}

/** Plain regular expressions that mean the same to a browser and to the database */
export const RULES = {
  latin: `(^|[^a-z0-9])(${LATIN.map(pattern).join("|")})(?![a-z0-9])`,
  anywhere: ANYWHERE.map(pattern).join("|"),
  hindi: `(^|[^ऀ-ॿ])(${HINDI.join("|")})`,
  fine: `(^|[^a-z0-9])(${FINE.replace(/ /g, "[^a-z0-9]+")})(?![a-z0-9])`,
}
export const LOOKALIKES = ["асеорхуіѕԁαοε013457$", "aceopxyisdaoeoieasts"] as const

const latin = new RegExp(RULES.latin), anywhere = new RegExp(RULES.anywhere), hindi = new RegExp(RULES.hindi), fine = new RegExp(RULES.fine, "g")

/** The text in every way someone might have disguised it: "ch00tiya", "f.u.c.k", "f*ck", "cuuunt", hidden characters */
function forms(text: string): string {
  let t = text.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f\u093c\u00ad\u200b-\u200f\u2060\ufe00-\ufe0f\ufeff]/g, "")
    .replace(/ँ/g, "ं").replace(/[णन]्ड/g, "ंड").replace(/_/g, " ")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, " ") // the id in "repost:..."
  const raw = t.replace(/[<>]/g, " ") // code and hidden text: only looked at as it is written
  t = t.replace(/```[\s\S]*?```/g, " ").replace(/<\/?(br|div|p|li|ul|ol)[^>]*>/g, " ").replace(/<\/?[a-z][^>]*>/g, "").replace(/&[a-z]+;|&#[0-9]+;/g, " ")
  const plain = t.replace(/[0-9]/g, "")
  t = t.replace(/(^|[^a-z0-9])[0-9]+(?![a-z0-9])/g, "$1") // plain numbers are not disguised words
  t = t.replace(/([a-z0-9])@(?=[a-z0-9])/g, "$1a").replace(/([a-z])!(?=[a-z])/g, "$1i")
    .replace(/[асеорхуіѕԁαοε013457$]/g, c => LOOKALIKES[1][LOOKALIKES[0].indexOf(c)])
  // "f u c k": four letters or more, because colleges and people have initials
  const spelled = (t.match(/(^|[^a-z0-9])[a-z]([ .*-]+[a-z](?![a-z0-9])){3,}/g) || []).map(m => m.replace(/[^a-z]/g, ""))
  const all = [t, spelled.join(" 0 "), t.replace(/([a-z])[.,'’*~|/+-]+(?=[a-z])/g, "$1"), plain, raw]
  if (/[a-z][*#%•]+[a-z]/.test(t)) for (const v of "aiuoe") all.push(t.replace(/([a-z])[*#%•]+(?=[a-z])/g, `$1${v}`))
  return all.join(" 0 ").replace(fine, " ")
}

export function hasBlockedWords(text: string): boolean {
  if (!text) return false
  const t = forms(text)
  return latin.test(t) || anywhere.test(t) || hindi.test(t) || /(^|[^a-z0-9])f([*]{2,}(k|ing|er)|[*]{3,})(?![a-z0-9*])|🖕/u.test(t)
}

/** Call before saving. Throws the same reason the database gives (see lib/moderation.ts). */
export function checkWords(...texts: (string | null | undefined)[]): void {
  if (texts.some(t => t && hasBlockedWords(t))) throw new Error("blocked_words")
}
