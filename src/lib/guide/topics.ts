/**
 * What Tracky (components/guide) knows about Trackr by heart. These answers need no internet, no database and no AI.
 * Keep them true: when a feature changes, change its answer here.
 */

export type Run = "compose" | "contact" | "install" | "display"
export type Step = { label: string; href?: string; run?: Run }
export type Topic = {
  id: string
  /** How the question reads when Tracky offers it */
  q: string
  /** Words that belong to it. Every word of a phrase has to be in the question. */
  ask: string[]
  a: string
  steps?: string[]
  /** Drawn next to the words */
  show?: "ticks"
  go?: Step[]
  next?: string[]
}

export const TOPICS: Topic[] = [
  {
    id: "about", q: "What is Trackr?",
    ask: ["what trackr", "about trackr", "trackr app", "trackr for", "use trackr", "purpose", "how trackr work", "platform", "features", "get started", "start here", "new here", "why trackr", "what app", "this app"],
    a: "Trackr is where students show what they worked on today. You post it, others see it, and a streak keeps you coming back.\nThere's also a daily quiz, a list of open internships and hackathons, and private chats.",
    go: [{ label: "Write a post", run: "compose" }, { label: "See opportunities", href: "/dashboard?feed=opportunities" }],
    next: ["streak", "arena", "opportunities"],
  },
  {
    id: "streak", q: "How does my streak work?",
    ask: ["streak", "streak work", "keep streak", "daily streak", "what streak", "increase streak", "streak time", "streak reset", "day end"],
    a: "One post a day keeps it going. A second post on the same day is welcome, but it doesn't add another day.\nThe day changes at {dayEnd} where you are.",
    show: "ticks",
    go: [{ label: "Post today", run: "compose" }],
    next: ["ticks", "streak-lost", "ideas"],
  },
  {
    id: "ticks", q: "How do I get the Blue Tick?",
    ask: ["blue tick", "golden tick", "gold tick", "diamond tick", "tick", "ticks", "badge", "badges", "verified", "verification", "buy tick", "get verified", "checkmark"],
    a: "Ticks are earned with your streak and can't be bought. A tick stays next to your name for as long as the streak does.",
    show: "ticks",
    go: [{ label: "Post today", run: "compose" }],
    next: ["streak", "streak-lost", "ideas"],
  },
  {
    id: "streak-lost", q: "I missed a day. What now?",
    ask: ["lost streak", "miss day", "missed day", "missed streak", "streak gone", "streak broke", "broken streak", "restore streak", "streak back", "streak zero", "tick gone", "lost tick", "recover streak"],
    a: "The streak starts again from 1 with your next post, and so does the way to your tick. Lost days can't be brought back.\nEverything you posted stays on your profile.",
    go: [{ label: "Start again", run: "compose" }],
    next: ["streak", "ideas"],
  },
  {
    id: "post", q: "How do I write a post?",
    ask: ["write post", "create post", "make post", "new post", "how post", "add post", "share post", "post something", "post", "first post", "publish", "tweet"],
    a: "Tap the pencil next to me. On a computer, use the Post button on the left or press C.\nYou can add a photo, a piece of code, emoji and people. On your phone, the cross clears what you wrote. Going back keeps it for later.",
    go: [{ label: "Write a post", run: "compose" }],
    next: ["ideas", "photo", "code"],
  },
  {
    id: "ideas", q: "I don't know what to post",
    ask: ["what post", "post idea", "post ideas", "know post", "nothing post", "what write", "know what write", "dont know", "idea post", "suggest post", "topic post"],
    a: "Small and real works best. Pick one:",
    steps: ["One thing you understood today, in your own words", "Something you got stuck on, and where you are with it", "A photo of your notes or your screen", "A question you'd ask a senior"],
    go: [{ label: "Write one now", run: "compose" }],
    next: ["help-writing", "photo", "streak"],
  },
  {
    id: "photo", q: "Can I add photos to a post?",
    ask: ["photo post", "add photo", "upload photo", "image post", "add image", "upload image", "picture", "gif", "video", "upload video", "photo rejected", "photo not uploading", "photo"],
    a: "Yes, one JPG, PNG, WebP or GIF per post. Videos aren't supported yet.\nEvery photo is checked for nudity and sexual content on your own device before it's uploaded.",
    go: [{ label: "Write a post", run: "compose" }],
    next: ["post", "code"],
  },
  {
    id: "code", q: "How do I share code?",
    ask: ["code", "add code post", "code post", "code snippet", "share code", "snippet", "add code", "program"],
    a: "In the post box, tap the </> button. Paste your code, choose the language and a look, and it's shown as a tidy block in the feed.",
    go: [{ label: "Write a post", run: "compose" }],
    next: ["photo", "mention"],
  },
  {
    id: "mention", q: "How do I tag someone?",
    ask: ["tag", "tag someone", "tag friend", "mention", "mention someone", "hashtag", "@"],
    a: "Type @ and the first letters of their name, then pick them from the list. They get a notification.\nWords with a # become topics that others can open.",
    next: ["post", "notifications"],
  },
  {
    id: "edit-post", q: "Can I edit or delete my post?",
    ask: ["edit post", "delete post", "remove post", "change post", "pin post", "unpin", "pin", "correct post", "copy link post"],
    a: "Yes. Tap the three dots on your post. You can edit it, pin it to the top of your profile, copy its link or delete it. Its photo is deleted too.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["post", "repost"],
  },
  {
    id: "repost", q: "What's the difference between Repost and Quote?",
    ask: ["repost", "quote", "retweet", "undo repost", "share someone post", "repost quote"],
    a: "Repost shows someone's post to your followers as it is. Quote does the same with your own words on top.\nTap the repost arrows again to undo.",
    next: ["save", "edit-post"],
  },
  {
    id: "comment", q: "How do comments work?",
    ask: ["comment", "comments", "reply comment", "delete comment", "edit comment", "photo comment", "reply post"],
    a: "Tap the speech bubble under a post. You can reply to a comment, like it and add a photo.\nYou can edit or delete your own comments, and delete any comment under your own posts.",
    next: ["report", "mention"],
  },
  {
    id: "save", q: "Where are the posts I saved?",
    ask: ["saved", "saved post", "save post", "bookmark", "bookmarks", "find saved", "where saved"],
    a: "In Saved. Tap the bookmark under any post to keep it there. Only you can see it.\nSaved opportunities have their own place: the Saved filter in Opportunities.",
    go: [{ label: "Open Saved", href: "/saved" }],
    next: ["opportunities", "repost"],
  },
  {
    id: "arena", q: "How does the Daily Arena work?",
    ask: ["arena", "daily arena", "quiz", "daily quiz", "challenge", "daily challenge", "arena work", "play arena", "questions", "contest daily"],
    a: "Five new questions a day, the same for everyone, and 10 minutes to answer them. You get one try.\nTopics are DSA, OOP, DBMS, operating systems, networks, AI and aptitude.",
    go: [{ label: "Open the Arena", href: "/challenges" }],
    next: ["arena-score", "arena-leave", "leaderboard"],
  },
  {
    id: "arena-score", q: "How is the Arena scored?",
    ask: ["arena score", "arena point", "score calculate", "how score", "points", "marks", "negative marking", "wrong answer", "scoring"],
    a: "A right answer is worth 100. A wrong one costs 20, and a skipped one costs nothing. Every second takes off half a point, so fast and careful wins.",
    go: [{ label: "Open the Arena", href: "/challenges" }],
    next: ["leaderboard", "arena-time"],
  },
  {
    id: "arena-time", q: "When do new Arena questions come?",
    ask: ["next arena", "new question", "new questions", "arena time", "arena reset", "when arena", "arena start", "quiz time", "play again", "retake"],
    a: "Every day at {dayEnd} where you are. Until then you can go through today's answers.",
    go: [{ label: "Open the Arena", href: "/challenges" }],
    next: ["arena-score", "leaderboard"],
  },
  {
    id: "arena-leave", q: "Why was my quiz submitted by itself?",
    ask: ["quiz submitted", "auto submit", "automatic submit", "submitted itself", "left tab", "leave tab", "switch tab", "arena submitted", "arena closed"],
    a: "The Arena wants you to stay on its screen. The first time you leave it warns you, the second time your answers are handed in. The same happens when the 10 minutes are over.",
    next: ["arena-score", "arena-time"],
  },
  {
    id: "leaderboard", q: "How do I get on the leaderboard?",
    ask: ["leaderboard", "rank", "ranking", "top 50", "top student", "my rank", "position"],
    a: "Play the Daily Arena. The leaderboard shows the 50 best scores of the day, and you can look back at the days before.",
    go: [{ label: "Open the leaderboard", href: "/leaderboard" }],
    next: ["arena-score", "arena"],
  },
  {
    id: "opportunities", q: "Where do I find internships?",
    ask: ["internship", "internships", "job", "jobs", "find job", "hackathon", "hackathons", "opportunity", "opportunities", "scholarship", "scholarships", "contest", "competition", "placement", "hiring", "fresher", "vacancy"],
    a: "In Home, under Opportunities: internships, jobs, hackathons, contests, programs and scholarships that are open now.\nYou can search, pick a place or only remote ones, and put those closing soon on top.",
    go: [{ label: "Open Opportunities", href: "/dashboard?feed=opportunities" }],
    next: ["opp-real", "opp-save", "opp-apply"],
  },
  {
    id: "opp-real", q: "Are these opportunities real?",
    ask: ["opportunity real", "opportunities real", "job real", "jobs real", "internship real", "fake", "fake job", "scam", "trust", "genuine", "job source", "opportunities from", "where opportunity come"],
    a: "They're collected automatically from company career pages, hackathon and contest sites and student job feeds. Closed ones drop out by themselves.\nTrackr doesn't run them, so read the official page before you apply. Never pay anyone to apply for a job.",
    go: [{ label: "Open Opportunities", href: "/dashboard?feed=opportunities" }],
    next: ["opp-apply", "opp-save", "contact"],
  },
  {
    id: "opp-apply", q: "How do I apply?",
    ask: ["apply", "how apply", "apply job", "apply internship", "register hackathon", "application status", "applied"],
    a: "Open a listing and tap the apply button. It takes you to the official page, and everything from there on happens with the company, so Trackr can't see your application.",
    go: [{ label: "Open Opportunities", href: "/dashboard?feed=opportunities" }],
    next: ["opp-real", "opp-save"],
  },
  {
    id: "opp-save", q: "Can I save an opportunity for later?",
    ask: ["save opportunity", "save job", "save internship", "saved job", "saved internship", "saved opportunities", "bookmark job", "deadline"],
    a: "Yes, tap the bookmark on a listing. The Saved filter shows them all, the ones that close first on top, on every device you sign in to.",
    go: [{ label: "Open Opportunities", href: "/dashboard?feed=opportunities" }],
    next: ["opportunities", "opp-apply"],
  },
  {
    id: "ai-today", q: "What is AI Today?",
    ask: ["ai today", "ai news", "news", "tech news", "latest ai", "ai update", "ai word", "word of the day", "event", "events", "events tab"],
    a: "The most surprising AI news of the day, new every morning at 6. Tap a story to read it in easy words, with why it matters to you. There's also one AI word a day. It's the last tab in Home.\nThey are written by AI from the linked articles, so open the full story before you rely on it.\nHackathons and contests are in Opportunities.",
    go: [{ label: "Open AI Today", href: "/dashboard?feed=ai" }],
    next: ["opportunities", "arena"],
  },
  {
    id: "message", q: "How do I message someone?",
    ask: ["message", "messages", "send message", "message someone", "chat", "start chat", "new chat", "dm", "talk someone", "group chat", "call"],
    a: "Open Messages and tap the message icon at the top right. Search by name, or pick one of the students suggested there.\nChats are between two people. There are no groups or calls yet.",
    go: [{ label: "Open Messages", href: "/messages" }],
    next: ["chat-actions", "encryption", "pin"],
  },
  {
    id: "chat-actions", q: "Can I delete or edit a message?",
    ask: ["delete message", "edit message", "unsend", "reply message", "delete chat", "select message", "copy message", "remove message", "delete photo chat"],
    a: "Press and hold a message to reply, copy, edit, select or delete it. On a computer, use the three dots next to it.\nDelete removes it for both of you.",
    go: [{ label: "Open Messages", href: "/messages" }],
    next: ["encryption", "message"],
  },
  {
    id: "encryption", q: "Are my chats private?",
    ask: ["chat private", "chats private", "chat safe", "message safe", "messages private", "read my chat", "read my messages", "encrypted", "chat encrypted", "message encrypted", "encryption", "end to end", "chat secure"],
    a: "Yes. Once you and the other person have both opened the current Trackr, texts and photos are locked on your device and only you two can open them. We can't read them.\nOlder messages aren't locked, and we can still see who wrote to whom and when.",
    go: [{ label: "Open Messages", href: "/messages" }],
    next: ["pin", "chat-actions"],
  },
  {
    id: "pin", q: "What is the chat PIN for?",
    ask: ["chat pin", "pin chat", "forgot pin", "forget pin", "reset pin", "new phone chat", "old chat missing", "cant see chat", "change phone", "earlier chat", "set pin", "pin"],
    a: "It opens your private chats on a new phone. Set it in Messages while you still have the old one.\nWe can't see it or reset it, so choose one you'll remember. Without it, earlier private chats stay on the old device.",
    go: [{ label: "Open Messages", href: "/messages" }],
    next: ["encryption", "message"],
  },
  {
    id: "notifications", q: "How do I turn on phone notifications?",
    ask: ["notification", "notifications", "turn on notification", "phone notification", "notification not coming", "no notification", "push", "alert", "stop notification", "turn off notification", "notification off"],
    a: "Open Notifications and tap the settings button at the top. You'll then hear about likes, comments, followers and messages when Trackr is closed. The same switch turns them off.\nOn an iPhone, first add Trackr to the Home Screen and open it from there.",
    go: [{ label: "Open Notifications", href: "/notifications" }],
    next: ["install", "contact"],
  },
  {
    id: "install", q: "How do I install Trackr?",
    ask: ["install", "install app", "download", "download app", "play store", "app store", "home screen", "apk", "ios app", "android app", "iphone"],
    a: "Trackr installs from the browser, so there's nothing to get from an app store. It then opens full screen like your other apps.",
    go: [{ label: "Install Trackr", run: "install" }],
    next: ["notifications", "offline"],
  },
  {
    id: "profile", q: "How do I change my profile?",
    ask: ["edit profile", "change profile", "change name", "change username", "username", "change bio", "bio", "change college", "college name", "profile", "profile setting", "website link"],
    a: "Open your profile and tap Edit profile. You can change your photo, banner, name, username, bio, college, link and resume.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["avatar", "resume", "share-profile"],
  },
  {
    id: "my-profile", q: "Where is my profile?",
    ask: ["open profile", "my profile", "meri profile", "profile kaha", "profile kahan", "following me", "follows me", "find profile", "where profile", "see profile", "view profile", "go profile", "my posts", "see posts", "old posts", "my likes", "liked posts", "my followers", "who follow me", "my account"],
    a: "On a phone it's the last button at the bottom, your own picture. On a computer it's Profile in the menu on the left.\nYour posts, replies, likes and followers are all there.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["profile", "share-profile", "avatar"],
  },
  {
    id: "views", q: "Can I see who viewed my profile?",
    ask: ["who viewed", "who view profile", "profile views", "who visit profile", "who visited", "who saw profile", "see viewers", "profile visitors", "stalk"],
    a: "No. Trackr doesn't note who looks at a profile, so nobody sees when you look at theirs either.\nYou do get a notification when someone follows you, likes your post or comments.",
    go: [{ label: "Open notifications", href: "/notifications" }],
    next: ["notifications", "data", "follow"],
  },
  {
    id: "calls", q: "Can I call someone?",
    ask: ["video call", "voice call", "call someone", "audio call", "phone call", "group call", "voice message", "group chat", "make group chat", "make group", "create group"],
    a: "Not in Trackr. Chats are between two people, with text and photos.",
    go: [{ label: "Open messages", href: "/messages" }],
    next: ["message", "encryption"],
  },
  {
    id: "avatar", q: "How do I change my photo or banner?",
    ask: ["change photo", "change dp", "profile photo", "profile picture", "dp", "avatar", "avatars", "banner", "change banner", "cover photo", "animated avatar"],
    a: "On your own profile, tap your photo or the banner. Use a picture of yours, or pick one of our moving berries and scenes.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["profile", "share-profile"],
  },
  {
    id: "resume", q: "Can I add my resume?",
    ask: ["resume", "cv", "upload resume", "add resume", "remove resume", "see resume"],
    a: "Yes, in Edit profile. A PDF or Word file up to 5 MB. Anyone who opens your profile can see it, so leave out your home address and phone number.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["profile", "share-profile"],
  },
  {
    id: "share-profile", q: "How do I share my profile?",
    ask: ["share profile", "profile link", "qr", "qr code", "profile card", "3d card", "invite", "invite friend"],
    a: "On your profile, open the three dots and choose Share profile. You get a 3D card with a QR code that you can save as a picture, or a link to copy.",
    go: [{ label: "Open my profile", href: "/profile" }],
    next: ["follow", "profile"],
  },
  {
    id: "follow", q: "How do I find people to follow?",
    ask: ["someone profile", "someones profile", "other profile", "friend profile", "follow", "follow someone", "unfollow", "find people", "find friend", "find student", "find classmate", "search people", "search student", "search", "follower", "followers", "gain followers", "following"],
    a: "Search for a name or college in Explore, or look at the most consistent students there. Tap Follow on a profile, and their posts show up under Following in Home.",
    go: [{ label: "Open Explore", href: "/explore" }],
    next: ["college", "message"],
  },
  {
    id: "college", q: "How do I see posts from my college?",
    ask: ["my college", "college feed", "college tab", "college post", "college student", "same college"],
    a: "Home has a College tab with posts from students of your college. It needs the college on your profile, chosen from the list.",
    go: [{ label: "Open College", href: "/dashboard?feed=college" }, { label: "Set my college", href: "/profile" }],
    next: ["follow", "profile"],
  },
  {
    id: "report", q: "Someone is bothering me",
    ask: ["block", "block someone", "mute", "mute someone", "report", "report post", "report someone", "report account", "fake account", "fake profile", "unblock", "unmute", "harass", "harassment", "abuse", "bully", "spam", "bother", "threat", "harassing", "abusing"],
    a: "I'm sorry. Tap the three dots on their post or in the chat.\nMute hides their posts without telling them. Block also stops messages. Report sends it to a moderator. What three people report is hidden until it has been looked at.\nYou can undo a mute or block on your profile: three dots, then Muted and blocked. If you're in danger, please tell someone you trust or the police.",
    go: [{ label: "Write to the creator", run: "contact" }],
    next: ["hidden", "encryption"],
  },
  {
    id: "hidden", q: "Why was my post hidden or refused?",
    ask: ["post hidden", "post removed", "post refused", "post blocked", "suspended", "account suspended", "banned", "cant post", "post not going", "not allowed", "why post remove", "why post hidden"],
    a: "Abusive or sexual words in English, Hindi or Hinglish are refused right away, also when they're disguised. So are nude photos. One that three people reported is hidden until a moderator has looked at it, and comes back if it's fine.\nThink it was a mistake? Write to the creator.",
    go: [{ label: "Write to the creator", run: "contact" }],
    next: ["report", "contact"],
  },
  {
    id: "theme", q: "How do I change the colours?",
    ask: ["change color", "dark mode", "light mode", "theme", "change theme", "colour", "color", "black background", "dim", "dark", "change dark", "make dark", "night mode", "dark theme", "snow", "snowfall", "display", "appearance"],
    a: "In Display you choose a light, dim or black background and one of six colours. You can even let it snow. It's saved on this device.\nOn a phone, tap your photo at the top left, then Display & theme. On a computer it's in the menu on the left.",
    go: [{ label: "Open Display", run: "display" }],
    next: ["install", "profile"],
  },
  {
    id: "settings", q: "Where are the settings?",
    ask: ["setting", "settings", "trackr setting", "open settings", "find settings", "settings page", "preferences"],
    a: "There's no single settings page. Colours and background are in Display, your name, photo and college in Edit profile, and phone alerts in Notifications.\nOn a phone, tap your photo at the top left for the menu. On a computer it's on the left.",
    go: [{ label: "Open Display", run: "display" }, { label: "Open my profile", href: "/profile" }],
    next: ["theme", "profile", "notifications"],
  },
  {
    id: "offline", q: "Does Trackr work without internet?",
    ask: ["offline", "without internet", "no internet", "slow internet", "internet"],
    a: "You can still read the feed you last loaded, and I can still answer. Posting and messages need a connection.",
    next: ["install", "problem"],
  },
  {
    id: "shortcuts", q: "Are there keyboard shortcuts?",
    ask: ["keyboard", "shortcut", "shortcuts", "keyboard shortcut", "hotkey"],
    a: "On a computer, yes. C writes a post and / jumps to the search. G and then a letter opens a page: H Home, E Explore, M Messages, A Arena.\nPress ? to see them all.",
    next: ["post", "theme"],
  },
  {
    id: "password", q: "I forgot my password",
    ask: ["password", "forgot password", "reset password", "change password", "cant login", "login problem", "log in", "sign in", "email change"],
    a: "On the sign-in page, choose Forgot password? and we'll send a link to your email. Look in spam too.\nIf you joined with Google, just use Continue with Google. There's no separate password.",
    next: ["logout", "contact"],
  },
  {
    id: "logout", q: "How do I log out?",
    ask: ["logout", "log out", "sign out", "signout"],
    a: "On a phone, tap your photo at the top left of Home and then Log out. On a computer it's the icon next to your name, at the bottom left. Your posts and streak stay.",
    next: ["password", "delete-account"],
  },
  {
    id: "delete-account", q: "How do I delete my account?",
    ask: ["delete account", "remove account", "close account", "deactivate", "delete my data", "delete profile"],
    a: "Write to the creator from the email address of your account and ask for it. Your account and what belongs to it are then deleted.",
    go: [{ label: "Write to the creator", run: "contact" }, { label: "Privacy", href: "/privacy" }],
    next: ["data", "logout"],
  },
  {
    id: "data", q: "What does Trackr know about me?",
    ask: ["privacy", "my data", "data safe", "personal data", "sell data", "who see post", "private account", "public profile", "who can see", "tracking"],
    a: "Your email is only used to sign you in. Your profile and posts are public, so there's no private account. Private chats are locked.\nNothing is sold and there are no ads.",
    go: [{ label: "Read the privacy page", href: "/privacy" }],
    next: ["encryption", "delete-account"],
  },
  {
    id: "free", q: "Does Trackr cost anything?",
    ask: ["free", "cost", "price", "paid", "premium", "subscription", "money", "pay", "charge", "ads"],
    a: "No. Everything in Trackr is free, and there are no ads.",
    next: ["about", "maker"],
  },
  {
    id: "maker", q: "Who made Trackr?",
    ask: ["who made", "who created", "who built", "creator", "founder", "owner", "developer", "samir", "made trackr", "behind trackr"],
    a: "Samir Alam. Trackr is a one-person project, and Samir reads what you send from here.",
    go: [{ label: "Write to Samir", run: "contact" }],
    next: ["contact", "about"],
  },
  {
    id: "contact", q: "I have an idea or found a bug",
    ask: ["contact", "support", "help desk", "bug", "report bug", "feedback", "idea", "feature request", "suggestion", "contact creator", "customer care", "email support", "complaint"],
    a: "Tell the creator. It lands straight in Samir's inbox, and the answer usually comes within a day. For a bug, say what you did and what happened.",
    go: [{ label: "Write to the creator", run: "contact" }],
    next: ["problem", "maker"],
  },
  {
    id: "problem", q: "Something isn't working",
    ask: ["not working", "not loading", "problem", "error", "stuck", "slow", "crash", "blank", "white screen", "loading", "lag", "issue", "broken"],
    a: "Try these first:",
    steps: ["Pull the page down to refresh it", "Close Trackr completely and open it again", "Check your internet with another site"],
    go: [{ label: "Still broken? Tell the creator", run: "contact" }],
    next: ["contact", "offline"],
  },
  {
    id: "help-writing", q: "Can you write a post for me?",
    ask: ["write for me", "post for me", "ai write", "ai post", "help write", "help me write", "ai", "write with ai", "generate post", "improve post", "fix grammar", "rewrite"],
    a: "I can help. In the post box, tap my face. Give me a few words and I'll make them a post, or let me fix, shorten or translate what you wrote.\nYou read it first, and nothing is posted by itself.",
    go: [{ label: "Write a post", run: "compose" }],
    next: ["ideas", "post"],
  },
  {
    id: "tracky", q: "Who are you?",
    ask: ["who you", "who are you", "your name", "what are you", "are you ai", "are you bot", "are you robot", "are you real", "are you human", "tracky", "what you do", "what can you do"],
    a: "I'm Tracky, the berry behind the pencil. I'm a computer program, not a person. I know Trackr well, and I can take you to the right screen.",
    next: ["about", "hide", "opportunities"],
  },
  {
    id: "hide", q: "Can I hide you?",
    ask: ["hide you", "hide tracky", "remove tracky", "turn you off", "go away", "remove berry", "hide berry", "disable you"],
    a: "Of course. In Display, turn off Tracky and I'll leave the button. On a phone you can still call me from the side menu.",
    go: [{ label: "Open Display", run: "display" }],
    next: ["theme", "about"],
  },
]

export const topic = (id: string) => TOPICS.find(t => t.id === id)

/** The five things most people want to know, each about another part of Trackr */
const MAIN = ["ticks", "ideas", "opportunities", "arena", "message"]

/** What to offer first: always the same five, starting with the one about the screen Tracky was called on */
export function startersFor(path: string): string[] {
  const here = /^\/(challenges|leaderboard)/.test(path) ? "arena" : path.startsWith("/messages") ? "message" : MAIN[0]
  return [here, ...MAIN.filter(id => id !== here)]
}
