'use client'

import { shrinkImage } from "@/lib/shrink-image"
import { uploadFile } from "@/lib/upload"
import { StreakBadge } from "@/components/ui/streak-flame"
import { PhoneMenuButton } from "@/components/layout/viewer-context"
import { layoutWidth } from "@/lib/layout-width"
import { useEffect, useMemo, useState, useRef, Suspense } from "react"
import { moderationMessage } from "@/lib/moderation"
import { checkPhoto } from "@/lib/photo-check"
import { blockedUsers, hideUser, onHiddenUsers, removePicture } from "@/lib/post-actions"
import { smallImage } from "@/lib/small-image"
import { ConfirmSheet } from "@/components/ui/ask-sheets"
import { showToast } from "@/lib/toast"
import { createClient } from "@/lib/supabase/client"
import { Search, MailPlus, Loader2, Trash2, X, User, ImageIcon } from "lucide-react"
import { onOverlayEntry, useBackToClose } from "@/lib/overlay-history"
import { chatRead } from "@/lib/unread-messages"
import { liveChannel } from "@/lib/live"
import { ChatView } from "@/components/messages/chat-view"
import { SlidingRows } from "@/components/messages/chat-motion"
import { MAX_PICKED, chatImage, confirmMessage, mergeMessage, messagePreview, restoreMessage, syncMessages } from "@/lib/chat-message"
import { stillAvatar } from "@/lib/still-avatar"
import { liveStreak } from "@/lib/utils/streak"
import { usePresence } from "@/components/providers/presence-provider"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { validateFileSecurity, IMAGE_UPLOAD_CONSTRAINTS } from "@/lib/security/api-security"

type Profile = {
  id: string
  full_name: string
  avatar_url: string
  college?: string
  consistency_score?: number
  last_post_date?: string | null
  badge_level?: number
}

type Message = {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  created_at: string
  is_read?: boolean
  status?: 'sending' | 'sent' | 'error'
  client_id?: string
  /** The message this one answers */
  reply_to?: string | null
  edited_at?: string | null
  /** Not sent because there was no internet: goes out by itself once there is */
  waiting?: boolean
}

// Marks the history entry of a chat opened on a phone
const CHAT_ENTRY = '__trackrChat'

/** Messages loaded at a time: the newest first, earlier ones when you scroll up */
const CHAT_PAGE = 200
/** Newest messages read to build the list of chats */
const LIST_PAGE = 400
/** The same, when only catching up */
const LIST_SYNC = 100

// In-memory instant cache for zero-lag conversation switching
const chatMemoryCache = new Map<string, Message[]>()

const cacheName = (me: string, other: string) => `trackr_chat_cache_${me}_${other}`

/** Messages stays loaded behind the other tabs, so an open chat is not always one you are looking at */
const inFront = () => document.visibilityState === 'visible' && window.location.pathname === '/messages'

/** The copy of a chat kept on this device, or null */
function cachedChat(me: string, other: string): Message[] | null {
  const key = `${me}_${other}`
  const inMemory = chatMemoryCache.get(key)
  if (inMemory) return inMemory
  try {
    const kept = JSON.parse(localStorage.getItem(cacheName(me, other)) || 'null')
    if (!Array.isArray(kept)) return null
    chatMemoryCache.set(key, kept)
    return kept
  } catch { return null }
}

/** Without what is on its way (it may arrive or not) and unsent photos (their picture is gone after a reload) */
function cacheChat(me: string, other: string, chat: Message[]) {
  const keep = chat.filter(m => m.status !== 'sending' && !m.content.startsWith('[IMAGE]: blob:'))
  chatMemoryCache.set(`${me}_${other}`, keep)
  try { localStorage.setItem(cacheName(me, other), JSON.stringify(keep.slice(-CHAT_PAGE))) } catch {}
}

/** Saves a message. Before migrations/20261229_chat_reply_edit.sql has run there is no place for `reply_to`: it is sent without. */
async function insertMessage(supabase: ReturnType<typeof createClient>, row: { sender_id: string; receiver_id: string; content: string }, replyTo?: string | null) {
  const add = (r: object) => supabase.from('messages').insert(r).select().single()
  const saved = await add(replyTo ? { ...row, reply_to: replyTo } : row)
  return replyTo && saved.error && /^(PGRST204|42703)$/.test(saved.error.code) ? add(row) : saved
}

function MessagesContent() {
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [allUsers, setUsers] = useState<Profile[]>([])
  const [blocked, setBlocked] = useState<string[]>([])
  const users = useMemo(() => allUsers.filter(u => !blocked.includes(u.id)), [allUsers, blocked])
  const [allProfiles, setAllProfiles] = useState<Profile[]>([])
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [hasOlder, setHasOlder] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [directorySearchQuery, setDirectorySearchQuery] = useState("")
  const [isNewChatOpen, setIsNewChatOpen] = useState(false)
  const [latestMessages, setLatestMessages] = useState<Record<string, Message>>({})
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [isLoadingConvos, setIsLoadingConvos] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  
  // Real-Time Typing Indicators & Modals
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null)
  // The message you are asked about; it stays set while the question slides away
  const [toDelete, setToDelete] = useState<Message[]>([])
  const [askingDelete, setAskingDelete] = useState(false)
  /** Photos that were not sent, to send them again */
  const unsentPhotos = useRef(new Map<string, File>())
  
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const activeRoomChannelRef = useRef<any>(null)
  const hasUserManuallySelected = useRef(false)
  const openedTarget = useRef<string | null>(null)
  const selectedUserRef = useRef<Profile | null>(null)
  const usersRef = useRef<Profile[]>([])
  useEffect(() => { usersRef.current = allUsers }, [allUsers])

  useEffect(() => {
    selectedUserRef.current = selectedUser
  }, [selectedUser])
  const messagesRef = useRef<Message[]>([])
  useEffect(() => { messagesRef.current = messages }, [messages])

  
  const supabase = createClient()

  // Deleted messages never come back: a live copy of a new message, or an answer that was on its way, can arrive
  // after the message was already deleted
  const goneIds = useRef(new Set<string>())
  // Edits being saved: until then the database still answers with the old text
  const savingEdits = useRef(new Map<string, string>())
  // Rows that fold away before they are taken out
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const latestRef = useRef<Record<string, Message>>({})
  useEffect(() => { latestRef.current = latestMessages }, [latestMessages])

  // What replies quote: messages of this chat, or older ones that are not loaded. Deleted ones are not quoted.
  const [gone, setGone] = useState<Set<string>>(new Set())
  const [fetchedQuotes, setFetchedQuotes] = useState<Record<string, Message>>({})
  const askedQuotes = useRef(new Set<string>())
  const quotes = useMemo(() => {
    const all: Record<string, Message> = {}
    const byId = new Map(messages.map(m => [m.id, m]))
    for (const { reply_to: id } of messages) {
      const quoted = id && !gone.has(id) ? byId.get(id) || fetchedQuotes[id] : undefined
      if (id && quoted) all[id] = quoted
    }
    return all
  }, [messages, fetchedQuotes, gone])
  useEffect(() => {
    const here = new Set(messages.map(m => m.id))
    const missing = [...new Set(messages.map(m => m.reply_to))].filter((id): id is string => !!id && !here.has(id) && !gone.has(id) && !askedQuotes.current.has(id)).slice(0, 100)
    if (!missing.length) return
    missing.forEach(id => askedQuotes.current.add(id))
    void supabase.from('messages').select('*').in('id', missing).then(({ data, error }) => {
      if (error) missing.forEach(id => askedQuotes.current.delete(id))
      else if (data?.length) setFetchedQuotes(prev => ({ ...prev, ...Object.fromEntries(data.map(m => [m.id, m])) }))
    })
  }, [messages, gone])
  const searchParams = useSearchParams()
  const targetUserId = searchParams.get('userId')
  
  // Reset manual selection flag when targetUserId is cleared
  useEffect(() => {
    if (!targetUserId) {
      hasUserManuallySelected.current = false
    }
  }, [targetUserId])

  // Keep latest messages synchronized to localStorage cache for 0ms mount hydration
  useEffect(() => {
    if (currentUser?.id && Object.keys(latestMessages).length > 0) {
      try {
        localStorage.setItem(`trackr_latest_msgs_${currentUser.id}`, JSON.stringify(latestMessages))
      } catch (e) {}
    }
  }, [latestMessages, currentUser?.id])
  
  // Immediate cache hydration on mount so convos render with 0ms delay
  useEffect(() => {
    try {
      const lastUserId = localStorage.getItem('trackr_last_user_id')
      if (lastUserId) {
        const cached = localStorage.getItem(`trackr_recent_convos_${lastUserId}`)
        const cachedLatest = localStorage.getItem(`trackr_latest_msgs_${lastUserId}`)
        let latestMap: Record<string, Message> = {}
        if (cachedLatest) {
          try {
            latestMap = JSON.parse(cachedLatest)
            setLatestMessages(latestMap)
          } catch {}
        }

        if (cached) {
          const parsed = JSON.parse(cached)
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Sort parsed convos strictly by latest message timestamp descending
            const sorted = [...parsed].sort((a, b) => {
              const timeA = latestMap[a.id]?.created_at ? new Date(latestMap[a.id].created_at).getTime() : 0
              const timeB = latestMap[b.id]?.created_at ? new Date(latestMap[b.id].created_at).getTime() : 0
              return timeB - timeA
            })

            setUsers(sorted)
            setIsLoadingConvos(false)
            if (targetUserId) {
              const found = sorted.find((u: Profile) => u.id === targetUserId)
              if (found) setSelectedUser(found)
            } else if (typeof window !== 'undefined' && layoutWidth() >= 768) {
              if (!hasUserManuallySelected.current) {
                // Auto-select the conversation with the latest message
                setSelectedUser(sorted[0])
              }
            }
          }
        }
      }
    } catch (e) {}
  }, [])

  // Sync external navigation targetUserId changes (e.g. from student directory / profile link)
  useEffect(() => {
    if (!targetUserId) { openedTarget.current = null; return }
    // Each link opens its chat once: after Back, the old address must not open it again
    if (openedTarget.current === targetUserId) return
    if (selectedUser?.id === targetUserId) { openedTarget.current = targetUserId; return }

    const found = users.find(u => u.id === targetUserId) || allProfiles.find(u => u.id === targetUserId)
    if (found) {
      openedTarget.current = targetUserId
      setSelectedUser(found)
    } else {
      supabase
        .from('profiles')
        .select('id, full_name, avatar_url, college, consistency_score, last_post_date')
        .eq('id', targetUserId)
        .single()
        .then(({ data }) => {
          if (data && openedTarget.current !== targetUserId) {
            openedTarget.current = targetUserId
            setUsers(prev => prev.some(u => u.id === data.id) ? prev : [data, ...prev])
            setSelectedUser(data)
          }
        })
    }
  }, [targetUserId, users, allProfiles, selectedUser?.id])

  // Hardware Android back button sync
  useEffect(() => {
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search)
      const uId = p.get('userId')
      if (!uId) {
        setSelectedUser(null)
        setMessages([])
        setIsLoadingMessages(false)
      } else {
        const found = users.find(u => u.id === uId) || allProfiles.find(u => u.id === uId)
        if (found) showChat(found)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [users, allProfiles])

  // Phones: an open chat is its own step in the history, always with the list underneath, so the phone's Back
  // button and the arrow both lead to the list. It gets there however the chat was opened (list, profile, resume).
  useEffect(() => {
    if (!selectedUser || layoutWidth() >= 768 || window.location.pathname !== '/messages') return
    if (window.history.state?.[CHAT_ENTRY]) return
    if (new URLSearchParams(window.location.search).get('userId') !== selectedUser.id) return
    window.history.replaceState(null, '', '/messages')
    window.history.pushState({ [CHAT_ENTRY]: true }, '', `/messages?userId=${selectedUser.id}`)
  }, [selectedUser])

  useBackToClose(!!selectedImageModal, () => setSelectedImageModal(null))
  useBackToClose(isNewChatOpen, () => setIsNewChatOpen(false))

  const selectUserAndUrl = (user: Profile | null) => {
    if (selectedUser?.id === user?.id) return
    showChat(user)
    if (!user) {
      if (window.history.state?.[CHAT_ENTRY]) window.history.back()
      else window.history.replaceState(null, '', '/messages')
      return
    }
    const url = `/messages?userId=${user.id}`
    if (layoutWidth() >= 768) window.history.replaceState(null, '', url)
    else if (window.history.state?.[CHAT_ENTRY] || onOverlayEntry()) window.history.replaceState({ [CHAT_ENTRY]: true }, '', url)
    else window.history.pushState({ [CHAT_ENTRY]: true }, '', url)
  }

  /** Shows a chat (or the list) without touching the address */
  const showChat = (user: Profile | null) => {
    if (selectedUser?.id === user?.id) return
    hasUserManuallySelected.current = true
    setSelectedUser(user)

    const kept = user && currentUser ? cachedChat(currentUser.id, user.id) : null
    setMessages(kept || [])
    setIsLoadingMessages(!!user && !!currentUser && !kept?.length)
  }

  // Fetch full student directory so user can message ANY user
  const fetchDirectoryProfiles = async (currentUserId?: string) => {
    try {
      let query = supabase
        .from('profiles')
        .select('id, full_name, avatar_url, college, consistency_score, last_post_date')
        .order('consistency_score', { ascending: false })
        .limit(60)
      
      if (currentUserId) {
        query = query.neq('id', currentUserId)
      }

      const { data, error } = await query
      if (!error && data) {
        setAllProfiles(data)
      }
    } catch (e) {
      console.warn("Could not load full profile directory:", e)
    }
  }

  // Load previous conversations and auth state
  const loadConversations = async (user: any) => {
    if (!user) {
      setIsLoadingConvos(false)
      return
    }

    // 1. Load cached conversations from localStorage for instantaneous rendering
    const cacheKey = `trackr_recent_convos_${user.id}`
    const latestMsgsKey = `trackr_latest_msgs_${user.id}`
    try {
      const cached = localStorage.getItem(cacheKey)
      const cachedLatest = localStorage.getItem(latestMsgsKey)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) {
          let latestMap: Record<string, Message> = {}
          if (cachedLatest) {
            try {
              latestMap = JSON.parse(cachedLatest)
              setLatestMessages(latestMap)
            } catch {}
          }
          const sorted = [...parsed].sort((a, b) => {
            const timeA = latestMap[a.id]?.created_at ? new Date(latestMap[a.id].created_at).getTime() : 0
            const timeB = latestMap[b.id]?.created_at ? new Date(latestMap[b.id].created_at).getTime() : 0
            return timeB - timeA
          })
          setUsers(sorted)
        }
      }
    } catch (e) {
      // Ignore storage errors
    }

    try {
      // 2. The newest messages say which chats there are. Older chats are in this device's saved list; on a new
      //    device one more step back finds them.
      const newest = (from: number, to: number) => supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .range(from, to)
      const { data: msgs, error } = await newest(0, LIST_PAGE - 1)
      const full = msgs?.length === LIST_PAGE
      let older: Record<string, Message> = {}
      if (full) {
        try { older = JSON.parse(localStorage.getItem(latestMsgsKey) || '{}') } catch {}
        if (!Object.keys(older).length) msgs.push(...((await newest(LIST_PAGE, LIST_PAGE + 999)).data || []))
      }

      if (error) {
        console.error("Error fetching conversations messages:", error)
      }

      const activeUserIds = new Set<string>()
      if (targetUserId && targetUserId !== user.id) {
        activeUserIds.add(targetUserId)
      }

      const latest: Record<string, Message> = {}
      const unreads: Record<string, number> = {}
      const stored = typeof window !== 'undefined' ? localStorage.getItem('trackr_read_timestamps') : null
      const readTimestamps = stored ? JSON.parse(stored) : {}

      if (msgs && msgs.length > 0) {
        msgs.forEach(m => {
          const otherId = m.sender_id === user.id ? m.receiver_id : m.sender_id
          activeUserIds.add(otherId)
          if (!latest[otherId]) {
            latest[otherId] = m
          }
          if (m.sender_id !== user.id) {
            const lastRead = readTimestamps[otherId] || 0
            if (new Date(m.created_at).getTime() > new Date(lastRead).getTime() && !m.is_read) {
              unreads[otherId] = (unreads[otherId] || 0) + 1
            }
          }
        })
        for (const id of Object.keys(older)) {
          if (latest[id]) continue
          latest[id] = older[id]
          activeUserIds.add(id)
        }
        setLatestMessages(latest)
        setUnreadCounts(unreads)
      }

      // Fetch user profiles for active conversations
      if (activeUserIds.size > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, college, consistency_score, last_post_date')
          .in('id', Array.from(activeUserIds))
        
        if (profilesData && profilesData.length > 0) {
          // Strictly sort conversations by newest message timestamp descending
          const sortedProfiles = [...profilesData].sort((a, b) => {
            const timeA = latest[a.id]?.created_at ? new Date(latest[a.id].created_at).getTime() : 0
            const timeB = latest[b.id]?.created_at ? new Date(latest[b.id].created_at).getTime() : 0
            return timeB - timeA
          })

          setUsers(sortedProfiles)
          try {
            localStorage.setItem(cacheKey, JSON.stringify(sortedProfiles))
            localStorage.setItem(latestMsgsKey, JSON.stringify(latest))
          } catch (e) {}

          if (targetUserId) {
            const foundUser = sortedProfiles.find(u => u.id === targetUserId)
            if (foundUser && openedTarget.current !== targetUserId) {
              openedTarget.current = targetUserId
              setSelectedUser(foundUser)
            }
          } else if (typeof window !== 'undefined' && layoutWidth() >= 768) {
            // Auto-select conversation with the latest message on desktop screens
            if (!hasUserManuallySelected.current) {
              setSelectedUser(sortedProfiles[0])
            }
          }
        }
      } else if (targetUserId) {
        // Query target user profile directly if no previous messages exist
        const { data: targetProfile } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, college, consistency_score, last_post_date')
          .eq('id', targetUserId)
          .single()
        
        if (targetProfile) {
          setUsers([targetProfile])
          if (openedTarget.current !== targetUserId) {
            openedTarget.current = targetUserId
            setSelectedUser(targetProfile)
          }
        }
      }
    } catch (err) {
      console.error("Failed to load conversations:", err)
    } finally {
      setIsLoadingConvos(false)
    }
  }

  // Initialize Auth & Conversation List with session persistence (runs once on mount)
  useEffect(() => {
    let isMounted = true
    let startedFor: string | null = null

    const start = async (user: any) => {
      if (startedFor === user.id) return
      startedFor = user.id
      try { localStorage.setItem('trackr_last_user_id', user.id) } catch {}
      setCurrentUser(user)
      await Promise.all([loadConversations(user), fetchDirectoryProfiles(user.id)])
    }

    const init = async () => {
      // 1. Fast local session retrieval (0ms synchronous read from browser storage)
      const { data: sessionData } = await supabase.auth.getSession()
      let user: any = sessionData?.session?.user

      if (!user) {
        const { data: userData } = await supabase.auth.getUser()
        user = userData?.user
      }

      if (!isMounted) return

      if (user) await start(user)
      if (isMounted) setIsLoadingConvos(false)
    }

    init()

    // Listen to Supabase Auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user
      // Supabase holds its sign-in lock while this runs: querying from in here waits for that lock forever
      if (user) setTimeout(() => { if (isMounted) void start(user) }, 0)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  /** Puts someone in the list of chats who is not there yet */
  const addPeople = async (ids: string[]) => {
    const missing = ids.filter(id => !usersRef.current.some(u => u.id === id))
    if (!missing.length) return
    const { data } = await supabase.from('profiles').select('id, full_name, avatar_url, college, consistency_score, last_post_date').in('id', missing)
    if (data?.length) setUsers(prev => [...data.filter(d => !prev.some(u => u.id === d.id)), ...prev])
  }

  /** The list of chats: last messages, unread numbers, new people. Also notices what was deleted meanwhile. */
  const syncList = async (me: string) => {
    const { data: rows, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${me},receiver_id.eq.${me}`)
      .order('created_at', { ascending: false })
      .limit(LIST_SYNC)
    if (error || !rows) return
    const live = (rows as Message[]).filter(m => !goneIds.current.has(m.id))
    const from = rows.length < LIST_SYNC ? -Infinity : Date.parse(rows[rows.length - 1].created_at)
    const newest: Record<string, Message> = {}
    const waiting: Record<string, number> = {}
    let readAt: Record<string, string> = {}
    try { readAt = JSON.parse(localStorage.getItem('trackr_read_timestamps') || '{}') } catch {}
    for (const m of live) {
      const other = m.sender_id === me ? m.receiver_id : m.sender_id
      newest[other] ??= m
      if (m.receiver_id === me && !m.is_read && Date.parse(m.created_at) > (Date.parse(readAt[other] || '') || 0)) waiting[other] = (waiting[other] || 0) + 1
    }
    setLatestMessages(prev => {
      const next: Record<string, Message> = {}
      for (const [id, m] of Object.entries(prev)) if (m.id.startsWith('temp-') || Date.parse(m.created_at) < from) next[id] = m
      return { ...next, ...newest }
    })
    setUnreadCounts(waiting)
    void addPeople(Object.keys(newest))
  }

  /** `until`: the time of a message that only just came in */
  const markAsRead = (otherUserId: string, until?: string) => {
    const last = latestRef.current[otherUserId]
    const newest = [last, ...(selectedUserRef.current?.id === otherUserId ? messagesRef.current : [])]
      .filter(m => m && !m.id.startsWith('temp-') && (m.sender_id === otherUserId || m.receiver_id === otherUserId))
      .map(m => Date.parse(m.created_at)).concat(Date.parse(until || '')).filter(t => t > 0)
    chatRead(otherUserId, false, newest.length ? new Date(Math.max(...newest)).toISOString() : undefined)
    setUnreadCounts(prev => ({ ...prev, [otherUserId]: 0 }))

    if (currentUser) {
      supabase
        .from('messages')
        .update({ is_read: true })
        .eq('receiver_id', currentUser.id)
        .eq('sender_id', otherUserId)
        .eq('is_read', false)
        .then(() => chatRead(otherUserId, true))
    }
  }

  // Global Realtime Updates for Incoming Messages across conversations (stays connected, never bounces on chat switch)
  useEffect(() => {
    if (!currentUser?.id) return

    const me = currentUser.id as string
    const onMessage = (payload: { new: unknown }) => {
      const m = payload.new as Message
      if ((m.sender_id !== me && m.receiver_id !== me) || goneIds.current.has(m.id)) return
      const otherId = m.sender_id === me ? m.receiver_id : m.sender_id
      setLatestMessages(prev => ({ ...prev, [otherId]: m }))
      void addPeople([otherId])
      const open = selectedUserRef.current?.id === otherId
      if (open) setMessages(prev => mergeMessage(prev, m))
      if (m.sender_id === me) return
      if (open) setIsOtherUserTyping(false) // together with the message, which takes the place of the "typing…" bubble
      // Read only when it is really in front of you
      if (open && inFront()) markAsRead(otherId, m.created_at)
      else setUnreadCounts(prev => ({ ...prev, [otherId]: (prev[otherId] || 0) + 1 }))
    }
    // Edited, or read by the other person
    const onChange = (payload: { new: unknown }) => {
      const m = payload.new as Message
      if ((m.sender_id !== me && m.receiver_id !== me) || goneIds.current.has(m.id) || savingEdits.current.has(m.id)) return
      const otherId = m.sender_id === me ? m.receiver_id : m.sender_id
      const same = (x?: Message) => !x || (x.content === m.content && !!x.is_read === !!m.is_read && (x.edited_at || null) === (m.edited_at || null))
      const put = (x: Message) => (x.id === m.id ? { ...x, content: m.content, edited_at: m.edited_at, is_read: m.is_read } : x)
      changeChat(me, otherId, chat => (same(chat.find(x => x.id === m.id)) ? chat : chat.map(put)))
      setLatestMessages(prev => (prev[otherId]?.id === m.id ? { ...prev, [otherId]: put(prev[otherId]) } : prev))
    }
    // The database only says which id is gone, to everyone who has Messages open
    let listTimer: ReturnType<typeof setTimeout> | undefined
    const onDelete = (payload: { old: unknown }) => {
      const id = (payload.old as { id?: string }).id
      if (!id || goneIds.current.has(id)) return
      const open = selectedUserRef.current?.id
      if (open && messagesRef.current.some(m => m.id === id)) return forgetMessages(me, open, [id])
      let other = Object.keys(latestRef.current).find(k => latestRef.current[k].id === id)
      other ??= usersRef.current.find(u => chatMemoryCache.get(`${me}_${u.id}`)?.some(m => m.id === id))?.id
      if (!other) return
      goneIds.current.add(id)
      changeChat(me, other, chat => chat.filter(m => m.id !== id))
      clearTimeout(listTimer)
      listTimer = setTimeout(() => void syncList(me), 400)
    }
    // Only your own: without the filters the database checks every message on Trackr against everyone who has this open
    const mine = (column: string) => ({ schema: 'public', table: 'messages', filter: `${column}=eq.${me}` })
    let wasLive = false
    const channel = liveChannel(`global-messages:${me}`, c => c
      .on('postgres_changes', { event: 'INSERT', ...mine('receiver_id') }, onMessage)
      .on('postgres_changes', { event: 'INSERT', ...mine('sender_id') }, onMessage)
      .on('postgres_changes', { event: 'UPDATE', ...mine('receiver_id') }, onChange)
      .on('postgres_changes', { event: 'UPDATE', ...mine('sender_id') }, onChange)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, onDelete),
      // Connected again: catch up on what was missed
      on => { if (on) { if (wasLive) void catchUp(); wasLive = true } })

    // A phone cuts the live connection when the screen locks or another app is open
    let lastCatchUp = 0
    let later: ReturnType<typeof setTimeout> | undefined
    const catchUp = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      clearTimeout(later)
      const wait = lastCatchUp + 1500 - Date.now()
      if (wait > 0) { later = setTimeout(() => void catchUp(), wait); return }
      lastCatchUp = Date.now()
      const open = selectedUserRef.current?.id
      if (open && inFront()) markAsRead(open)
      await Promise.all([syncList(me), syncChat.current?.()])
      // First what is on the screen has to know what did arrive, or it would go out twice
      setTimeout(() => sendWaiting.current(), 400)
    }
    const back = () => void catchUp()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    window.addEventListener('focus', back)
    // A connection can be dead for a while before anyone notices: one small question now and then finds out
    const missed = async () => {
      const { data } = await supabase.from('messages').select('id, sender_id, created_at').eq('receiver_id', me).order('created_at', { ascending: false }).limit(1)
      const m = data?.[0]
      if (m && !goneIds.current.has(m.id) && !(Date.parse(latestRef.current[m.sender_id]?.created_at) >= Date.parse(m.created_at))) void catchUp()
    }
    let turn = 0
    const every = setInterval(() => {
      if (!inFront() || !navigator.onLine) return
      if (!channel.on()) void catchUp()
      else if (++turn % 3 === 0) void missed()
    }, 5_000)

    return () => {
      clearTimeout(listTimer)
      clearTimeout(later)
      clearInterval(every)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
      window.removeEventListener('focus', back)
      channel.stop()
    }
  }, [currentUser?.id])

  /** Brings the open chat up to date */
  const syncChat = useRef<(() => Promise<void>) | null>(null)
  /** Sends what could not go out without internet */
  const sendWaiting = useRef<() => void>(() => {})

  // Back from another tab: what came in meanwhile is read now
  const here = usePathname() === '/messages'
  useEffect(() => { if (here) window.dispatchEvent(new Event('focus')) }, [here])

  // The copy of the open chat on this device follows what is on the screen
  useEffect(() => {
    const me = currentUser?.id
    const other = selectedUser?.id
    const m = messages[0]
    // Right after switching, the messages can still be the ones of the chat before
    if (!me || !other || !m || (m.sender_id === me ? m.receiver_id : m.sender_id) !== other) return
    const t = setTimeout(() => cacheChat(me, other, messages), 250)
    return () => clearTimeout(t)
  }, [messages, currentUser?.id, selectedUser?.id])

  // Active Conversation Channel (Instant broadcast + Peer typing indicators)
  useEffect(() => {
    if (!currentUser?.id || !selectedUser?.id) return

    const currentChatUser = selectedUser
    const me = currentUser.id as string

    // 1. What this device remembers, at once
    const kept = cachedChat(me, currentChatUser.id)
    setMessages(kept || [])
    setIsLoadingMessages(!kept?.length)
    setHasOlder(false)

    // 2. The newest part of the chat from the database
    let isCancelled = false
    const fetchMessages = async (first: boolean) => {
      const known = new Set(first ? kept?.map(m => m.id) : messagesRef.current.map(m => m.id))
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .in('sender_id', [me, currentChatUser.id])
          .in('receiver_id', [me, currentChatUser.id])
          .order('created_at', { ascending: false })
          .limit(CHAT_PAGE)
        if (isCancelled || error || !data) return
        const complete = data.length < CHAT_PAGE
        if (first) setHasOlder(!complete)
        const rows = (data as Message[]).reverse()
          .filter(m => m.sender_id !== m.receiver_id && !goneIds.current.has(m.id))
          .map(m => (savingEdits.current.has(m.id) ? { ...m, content: savingEdits.current.get(m.id)! } : m))
        // Opening shows the newest part only; catching up keeps the earlier messages you scrolled to
        setMessages(prev => syncMessages(first ? prev.filter(m => m.id.startsWith('temp-') || !known.has(m.id)) : prev, rows, complete, known))
        if (!rows.length) cacheChat(me, currentChatUser.id, [])
        if (!messagesRef.current.some(m => m.status === 'sending')) noteLatest(me, currentChatUser.id, rows)
        if (first) setTimeout(() => sendWaiting.current(), 400)
      } catch (err) {
        console.error("Failed to fetch messages:", err)
      } finally {
        if (!isCancelled) setIsLoadingMessages(false)
      }
    }
    void fetchMessages(true)
    syncChat.current = () => fetchMessages(false)

    // 3. WebSocket Real-Time Broadcast Room: Instant peer-to-peer delivery (<50ms latency)
    const chatRoom = [currentUser.id, currentChatUser.id].sort().join('-')
    const room = liveChannel(`chat_room:${chatRoom}`, c => (activeRoomChannelRef.current = c)
      // This channel is open to anyone who knows its name, so it only says "message X is there". The text comes
      // from the database, which shows it to the two people in the chat and nobody else.
      .on('broadcast', { event: 'chat_message' }, async (payload) => {
        const id = payload.payload?.id
        if (typeof id !== 'string') return
        const { data } = await supabase.from('messages').select('*').eq('id', id).maybeSingle()
        const incomingMsg = data as Message | null
        if (!isCancelled && incomingMsg?.sender_id === currentChatUser.id && incomingMsg.receiver_id === currentUser.id && !goneIds.current.has(id)) {
          setMessages(prev => mergeMessage(prev, incomingMsg))
          setIsOtherUserTyping(false)
          if (inFront()) markAsRead(currentChatUser.id, incomingMsg.created_at)
        }
      })
      // Anyone who knows the channel's name can say these too, so the database is asked what is really gone or changed
      .on('broadcast', { event: 'chat_deleted' }, async (payload) => {
        const list: unknown = payload.payload?.ids ?? [payload.payload?.id]
        const ids = Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && messagesRef.current.some(m => m.id === id)).slice(0, MAX_PICKED) : []
        if (!ids.length) return
        const { data, error } = await supabase.from('messages').select('id').in('id', ids)
        if (isCancelled || error || !data) return
        const left = ids.filter(id => !data.some(m => m.id === id))
        if (left.length) forgetMessages(currentUser.id, currentChatUser.id, left)
      })
      .on('broadcast', { event: 'chat_edited' }, async (payload) => {
        const id = payload.payload?.id
        if (typeof id !== 'string' || !messagesRef.current.some(m => m.id === id)) return
        const { data } = await supabase.from('messages').select('*').eq('id', id).maybeSingle()
        if (!isCancelled && data) putText(currentUser.id, currentChatUser.id, id, data.content, data.edited_at)
      })
      .on('broadcast', { event: 'typing' }, (payload) => {
        if (payload.payload?.senderId === currentChatUser.id) {
          setIsOtherUserTyping(true)
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
          typingTimeoutRef.current = setTimeout(() => {
            setIsOtherUserTyping(false)
          }, 2500)
        }
      }), undefined, { config: { broadcast: { ack: true } } })

    return () => {
      isCancelled = true
      syncChat.current = null
      setIsOtherUserTyping(false)
      room.stop()
      activeRoomChannelRef.current = null
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    }
  }, [currentUser?.id, selectedUser?.id])

  useEffect(() => {
    if (selectedUser) {
      markAsRead(selectedUser.id)
    }
    // Again once we know who is signed in: a chat can be open before that, and only then can the database be told
  }, [selectedUser, currentUser?.id])

  useEffect(() => {
    if (!currentUser?.id) return
    const load = () => setBlocked(blockedUsers(currentUser.id))
    load()
    return onHiddenUsers(load)
  }, [currentUser?.id])

  // Scrolled up to the first message that is loaded: the ones before it
  const loadingOlder = useRef(false)
  /** `back`: everything from that moment on, to show a quoted message */
  const loadOlder = async (back?: string) => {
    const other = selectedUser?.id
    const first = messages[0]
    if (loadingOlder.current || !hasOlder || !currentUser || !other || !first) return
    loadingOlder.current = true
    const earlier = supabase
      .from('messages')
      .select('*')
      .in('sender_id', [currentUser.id, other])
      .in('receiver_id', [currentUser.id, other])
      .lt('created_at', first.created_at)
    const { data, error } = await (back ? earlier.gte('created_at', back) : earlier)
      .order('created_at', { ascending: false })
      .limit(back ? 1000 : CHAT_PAGE)
    loadingOlder.current = false
    if (error || !data || selectedUserRef.current?.id !== other) return
    if (!back) setHasOlder(data.length === CHAT_PAGE)
    setMessages(prev => [...data.reverse().filter(m => m.sender_id !== m.receiver_id && !prev.some(p => p.id === m.id)), ...prev])
  }

  /** What the list of chats shows for one chat, here and in the copy this device opens with */
  const noteLatest = (me: string, other: string, chat: Message[]) => {
    const last = chat.findLast(m => m.status !== 'error')
    const put = (all: Record<string, Message>) => {
      const next = { ...all }
      if (last) next[other] = last
      else delete next[other]
      return next
    }
    setLatestMessages(put)
    try {
      const key = `trackr_latest_msgs_${me}`
      localStorage.setItem(key, JSON.stringify(put(JSON.parse(localStorage.getItem(key) || '{}'))))
    } catch {}
  }

  /** Changes a chat on the screen (when it is the open one) and in the copies kept on this device */
  const changeChat = (me: string, other: string, change: (chat: Message[]) => Message[]) => {
    if (selectedUserRef.current?.id === other) setMessages(change)
    const kept = cachedChat(me, other)
    const next = kept && change(kept)
    if (next && next !== kept) cacheChat(me, other, next)
  }

  const forgetMessages = (me: string, other: string, ids: string[]) => {
    ids.forEach(id => goneIds.current.add(id))
    setGone(prev => new Set([...prev, ...ids]))
    // They fold away first; put back meanwhile (deleting did not work) means they stay
    const takeOut = () => {
      changeChat(me, other, chat => chat.filter(m => !ids.includes(m.id) || !goneIds.current.has(m.id)))
      setLeaving(prev => new Set([...prev].filter(id => !ids.includes(id))))
    }
    if (selectedUserRef.current?.id === other && document.visibilityState === 'visible') {
      setLeaving(prev => new Set([...prev, ...ids]))
      setTimeout(takeOut, 200)
    } else takeOut()
    setSelectedImageModal(shown => shown && messagesRef.current.some(m => ids.includes(m.id) && chatImage(m.content) === shown) ? null : shown)
    if (selectedUserRef.current?.id === other) noteLatest(me, other, messagesRef.current.filter(m => !goneIds.current.has(m.id)))
  }

  /** The message as it is now: it may have been saved, under its real id, while you were looking at its options */
  const nowSaved = (m: Message) => messagesRef.current.find(x => x.id === m.id || (!!x.client_id && x.client_id === m.id)) ?? m

  /** Deletes messages you sent for both people: first from the database, then their photo files */
  const deleteMessages = async (list: Message[]) => {
    if (!currentUser) return
    const me = currentUser.id as string
    const mine = list.filter(m => m.sender_id === me).map(nowSaved)
    const other = mine[0]?.receiver_id
    if (!other) return
    const unsent = mine.filter(m => m.id.startsWith('temp-')).map(m => m.id)
    if (unsent.length) {
      unsent.forEach(id => unsentPhotos.current.delete(id))
      forgetMessages(me, other, unsent)
    }
    const saved = mine.filter(m => !m.id.startsWith('temp-'))
    if (!saved.length) return
    if (!navigator.onLine) {
      showToast({ text: "You're offline. Try again when you're connected.", tone: 'error' })
      return
    }
    const ids = saved.map(m => m.id)
    const room = selectedUserRef.current?.id === other ? activeRoomChannelRef.current : null
    const before = messagesRef.current
    forgetMessages(me, other, ids)
    const { data, error } = await supabase.from('messages').delete().in('id', ids).eq('sender_id', me).select('id')
    let kept = error ? ids : ids.filter(id => !data?.some(m => m.id === id))
    if (!error && kept.length) { // not deleted: not allowed, or already deleted on another device?
      const check = await supabase.from('messages').select('id').in('id', kept)
      if (!check.error) kept = kept.filter(id => check.data.some(m => m.id === id))
    }
    const deleted = saved.filter(m => !kept.includes(m.id))
    if (deleted.length) {
      room?.send({ type: 'broadcast', event: 'chat_deleted', payload: { id: deleted[0].id, ids: deleted.map(m => m.id) } })
      // Only files that were uploaded for a chat: a message could also hold the link of one of your posts' photos
      for (const m of deleted) {
        const image = chatImage(m.content)
        if (image?.includes(`/post_images/chat-${me}-`)) void removePicture(image)
      }
    }
    const say = (ms: Message[]) => ms.length > 1 ? `${ms.length} messages` : chatImage(ms[0].content) ? 'photo' : 'message'
    if (kept.length) {
      console.warn('Could not delete:', error?.message || 'the database did not allow it')
      const back = saved.filter(m => kept.includes(m.id))
      const restore = (chat: Message[]) => back.reduce((all, m) => restoreMessage(all, m), chat)
      kept.forEach(id => goneIds.current.delete(id))
      setGone(prev => new Set([...prev].filter(id => !kept.includes(id))))
      setLeaving(prev => new Set([...prev].filter(id => !kept.includes(id))))
      changeChat(me, other, restore)
      noteLatest(me, other, selectedUserRef.current?.id === other ? restore(messagesRef.current.filter(m => !goneIds.current.has(m.id))) : before)
      showToast({ text: `Couldn't delete ${back.length > 1 ? '' : 'the '}${say(back)}.`, tone: 'error', action: { label: 'Try again', onClick: () => void deleteMessages(back) } })
      return
    }
    showToast({ text: deleted.length > 1 ? `${say(deleted)} deleted` : say(deleted) === 'photo' ? 'Photo deleted' : 'Message deleted' })
  }

  const [staying, setStaying] = useState(0) // selected messages of the other person
  const askToDelete = (picked: Message[], others = 0) => {
    const list = picked.map(nowSaved)
    if (list.every(m => m.id.startsWith('temp-'))) return void deleteMessages(list) // never sent
    setToDelete(list)
    setStaying(others)
    setAskingDelete(true)
  }

  const putText = (me: string, other: string, id: string, content: string, edited_at?: string | null) => {
    const change = (chat: Message[]) => chat.map(m => (m.id === id ? { ...m, content, edited_at } : m))
    changeChat(me, other, change)
    if (selectedUserRef.current?.id === other) noteLatest(me, other, change(messagesRef.current))
  }

  /** Changes the text of a message you sent. False when it can't be tried now, so the text stays in the box. */
  const editMessage = (m: Message, text: string): boolean => {
    if (!currentUser) return false
    if (!navigator.onLine) {
      showToast({ text: "You're offline. Try again when you're connected.", tone: 'error' })
      return false
    }
    const me = currentUser.id as string
    const other = m.receiver_id
    const room = selectedUserRef.current?.id === other ? activeRoomChannelRef.current : null
    savingEdits.current.set(m.id, text)
    putText(me, other, m.id, text, new Date().toISOString())
    void supabase.from('messages').update({ content: text }).eq('id', m.id).eq('sender_id', me).select('*').maybeSingle().then(({ data, error }) => {
      savingEdits.current.delete(m.id)
      if (error || data?.content !== text) {
        console.warn('Could not edit the message:', error?.message || 'the database did not allow it')
        putText(me, other, m.id, m.content, m.edited_at)
        const reason = moderationMessage(error)
        showToast({ text: reason || "Couldn't save your edit.", tone: 'error', action: reason ? undefined : { label: 'Try again', onClick: () => void editMessage(m, text) } })
        return
      }
      putText(me, other, m.id, text, data.edited_at || new Date().toISOString())
      room?.send({ type: 'broadcast', event: 'chat_edited', payload: { id: m.id } })
    })
    return true
  }
  const shownPhoto = selectedImageModal ? messages.find(m => m.sender_id === currentUser?.id && !m.id.startsWith('temp-') && chatImage(m.content) === selectedImageModal) : undefined

  const sendTyping = () => {
    if (activeRoomChannelRef.current && currentUser) {
      activeRoomChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { senderId: currentUser.id }
      })
    }
  }

  // Straight to the other person's open chat, once the database has accepted the message
  const deliver = (saved: Message) => {
    activeRoomChannelRef.current?.send({ type: 'broadcast', event: 'chat_message', payload: { id: saved.id } })
  }
  const explain = (err: unknown) => {
    const text = moderationMessage(err)
    if (text) showToast({ text, tone: 'error' })
  }

  const sendMessage = async (messageText: string, replyTo?: string) => {
    if (!messageText || !currentUser || !selectedUser) return

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    const optimisticMessage: Message = {
      id: tempId,
      sender_id: currentUser.id,
      receiver_id: selectedUser.id,
      content: messageText,
      created_at: new Date().toISOString(),
      reply_to: replyTo,
      status: 'sending'
    }
    
    // Instant UI update
    setMessages(prev => [...prev, optimisticMessage])
    setLatestMessages(prev => ({ ...prev, [selectedUser.id]: optimisticMessage }))

    await putInDatabase(optimisticMessage)
  }

  // One after the other, or two messages sent quickly could be saved in the wrong order
  const lastSend = useRef<Promise<unknown>>(Promise.resolve())
  const putInDatabase = (m: Message) => {
    const run = async () => {
      const other = m.receiver_id
      const failed = (waiting: boolean) => {
        const kept: Message = { ...m, status: 'error', waiting }
        if (selectedUserRef.current?.id === other) return setMessages(prev => prev.map(x => (x.id === m.id ? kept : x)))
        cacheChat(m.sender_id, other, [...(cachedChat(m.sender_id, other) || []), kept]) // another chat is open by now
      }
      if (goneIds.current.has(m.id)) return // deleted before it was sent
      if (!navigator.onLine) return failed(true)
      try {
        const { data, error } = await insertMessage(supabase, { sender_id: m.sender_id, receiver_id: other, content: m.content }, m.reply_to)
        if (error || !data) {
          console.warn('Message not saved:', error?.message)
          explain(error)
          return failed(!navigator.onLine || /fetch|network/i.test(error?.message || ''))
        }
        saved(m.id, data)
      } catch {
        failed(true)
      }
    }
    lastSend.current = lastSend.current.then(run, run)
    return lastSend.current
  }

  /** The database has accepted a message */
  const saved = (tempId: string, row: Message) => {
    const other = row.receiver_id
    // Deleted while it was being sent
    if (goneIds.current.has(tempId)) return void deleteMessages([row])
    if (selectedUserRef.current?.id === other) {
      deliver(row)
      setMessages(prev => confirmMessage(prev, tempId, row))
    }
    setLatestMessages(prev => {
      const now = prev[other]
      return !now || now.id === tempId || now.id === row.id || (!now.id.startsWith('temp-') && Date.parse(now.created_at) <= Date.parse(row.created_at)) ? { ...prev, [other]: row } : prev
    })
    void addPeople([other])
  }

  const retryMessage = async (msg: Message) => {
    if (!currentUser || !selectedUser) return
    // A photo has to be uploaded again: its message only holds an address on this device
    const photo = unsentPhotos.current.get(msg.id)
    if (photo) {
      unsentPhotos.current.delete(msg.id)
      setMessages(prev => prev.filter(m => m.id !== msg.id))
      return handleFileUpload(photo, msg.reply_to || undefined)
    }
    
    // It moves to the end, like a new message
    const again: Message = { ...msg, status: 'sending', waiting: false, created_at: new Date().toISOString() }
    setMessages(prev => [...prev.filter(m => m.id !== msg.id), again])
    await putInDatabase(again)
  }
  useEffect(() => {
    sendWaiting.current = () => messagesRef.current.filter(m => m.status === 'error' && m.waiting).forEach(m => void retryMessage(m))
  })

  const handleFileUpload = async (file: File, replyTo?: string) => {
    if (!currentUser || !selectedUser) return

    const validation = validateFileSecurity(file, IMAGE_UPLOAD_CONSTRAINTS)
    if (!validation.valid) {
      showToast({ text: validation.error || "Pick a JPG, PNG or WebP photo under 5 MB.", tone: 'error' })
      return
    }
    
    setIsUploading(true)
    const tempUrl = URL.createObjectURL(file)
    const tempId = `temp-img-${Date.now()}`

    const optimisticMessage: Message = {
      id: tempId,
      sender_id: currentUser.id,
      receiver_id: selectedUser.id,
      content: `[IMAGE]: ${tempUrl}`,
      created_at: new Date().toISOString(),
      reply_to: replyTo,
      status: 'sending'
    }
    
    setMessages(prev => [...prev, optimisticMessage])
    setLatestMessages(prev => ({ ...prev, [selectedUser.id]: optimisticMessage }))

    try {
      await checkPhoto(file)
      const publicUrl = await uploadFile(supabase, 'post_images', currentUser.id, await shrinkImage(file), true)
      const finalContent = `[IMAGE]: ${publicUrl}`

      const { data: dbMsg, error: insertError } = await insertMessage(supabase, { sender_id: currentUser.id, receiver_id: selectedUser.id, content: finalContent }, replyTo)

      if (insertError) throw insertError

      if (dbMsg) {
        saved(tempId, dbMsg)
      }
    } catch (err) {
      console.error("Failed to upload image:", err)
      unsentPhotos.current.set(tempId, file)
      explain(err)
      if (selectedUserRef.current?.id !== selectedUser.id) showToast({ text: `Your photo to ${selectedUser.full_name} was not sent.`, tone: 'error' })
      setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'error', waiting: !navigator.onLine } : m))
    } finally {
      setIsUploading(false)
    }
  }

  // Quick Start Conversation from Modal or Directory
  const startConversationWith = (targetUser: Profile) => {
    // Add to active users list if not already present
    setUsers(prev => {
      if (!prev.some(u => u.id === targetUser.id)) {
        return [targetUser, ...prev]
      }
      return prev
    })
    selectUserAndUrl(targetUser)
    setIsNewChatOpen(false)
    setSearchQuery("")
    setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>('[data-chat-input]')?.focus()
    }, 150)
  }

  // Helper date functions
  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    )
  }

  const formatListTimestamp = (dateStr?: string) => {
    if (!dateStr) return ""
    try {
      const d = new Date(dateStr)
      const now = new Date()
      if (isSameDay(d, now)) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
      const yesterday = new Date(now)
      yesterday.setDate(yesterday.getDate() - 1)
      if (isSameDay(d, yesterday)) {
        return "Yesterday"
      }
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
    } catch {
      return ""
    }
  }

  // Filtered active conversations
  const filteredUsers = users
    .filter(u => u.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) || u.college?.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      const timeA = latestMessages[a.id]?.created_at ? new Date(latestMessages[a.id].created_at).getTime() : 0
      const timeB = latestMessages[b.id]?.created_at ? new Date(latestMessages[b.id].created_at).getTime() : 0
      return timeB - timeA
    })

  // Directory users matching search query (not already in active conversations)
  const directoryMatches = searchQuery.trim() ? allProfiles.filter(p => 
    p.id !== currentUser?.id &&
    !users.some(u => u.id === p.id) &&
    (p.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) || p.college?.toLowerCase().includes(searchQuery.toLowerCase()))
  ) : []

  // Modal directory users
  const modalFilteredProfiles = allProfiles.filter(p =>
    p.id !== currentUser?.id &&
    (!directorySearchQuery.trim() || 
     p.full_name?.toLowerCase().includes(directorySearchQuery.toLowerCase()) || 
     p.college?.toLowerCase().includes(directorySearchQuery.toLowerCase()))
  )

  // The rows you can see without scrolling
  const onlineUsers = usePresence([
    selectedUser?.id,
    ...filteredUsers.slice(0, 10).map(u => u.id),
    ...(isNewChatOpen ? modalFilteredProfiles.slice(0, 8).map(u => u.id) : []),
  ])

  return (
    <div className="flex h-full w-full bg-white dark:bg-black text-[#0f1419] dark:text-[#e7e9ea] overflow-hidden">
      
      {/* ──────────────────────────────────────────────────────────────────
          PANEL 1: CONVERSATION LIST & DIRECTORY SEARCH
          Hidden on mobile when chat is open
          ────────────────────────────────────────────────────────────────── */}
      <aside 
        className={`w-full md:w-[360px] lg:w-[400px] flex-col border-r border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black shrink-0 ${
          selectedUser ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Header & New Chat Action */}
        <div className="px-4 pt-3 pb-3 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PhoneMenuButton />
              <h1 className="text-[22px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Messages</h1>
            </div>

            {/* New Chat Button */}
            <button
              onClick={() => setIsNewChatOpen(true)}
              className="grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-all"
              title="New message"
              aria-label="New message"
            >
              <MailPlus className="w-5 h-5" strokeWidth={1.9} />
            </button>
          </div>

          {/* Unified Search Input (Search conversations & all students) */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#536471]" />
            <input 
              type="text" 
              placeholder="Search chats or students"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-11 pr-10 bg-[#eff3f4] dark:bg-[#202327] border border-transparent rounded-full text-[15px] focus:outline-none focus:bg-white dark:focus:bg-black focus:border-violet-500 focus:ring-1 focus:ring-violet-500 placeholder:text-[#536471] transition-all text-[#0f1419] dark:text-white"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery("")} 
                className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-violet-600 text-white grid place-items-center"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Continuous Conversation Stream & Directory Matches */}
        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar pb-24 md:pb-4">
          {/* Loading Skeleton */}
          {isLoadingConvos ? (
            <div role="status" aria-label="Loading chats">
              {[36, 28, 44, 32, 40].map((w, i) => (
                <div key={i} className="flex items-center gap-3 px-4 h-[72px] animate-pulse">
                  <div className="w-12 h-12 rounded-full bg-[#eff3f4] dark:bg-[#202327] shrink-0" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-3 rounded-full bg-[#eff3f4] dark:bg-[#202327]" style={{ width: `${w}%` }} />
                    <div className="h-3 rounded-full bg-[#eff3f4] dark:bg-[#202327]" style={{ width: `${w + 30}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredUsers.length > 0 ? (
            <div>
              {searchQuery.trim() && directoryMatches.length > 0 && (
                <div className="px-4 pt-2 pb-2 text-[17px] font-extrabold">Your chats</div>
              )}
              <SlidingRows order={filteredUsers.map(u => u.id).join()}>
              {filteredUsers.map((user) => {
                const isSelected = selectedUser?.id === user.id
                const isOnline = onlineUsers.has(user.id)
                const latestMsg = latestMessages[user.id]
                const unread = unreadCounts[user.id] || 0
                
                const timeText = formatListTimestamp(latestMsg?.created_at)
                const mine = latestMsg?.sender_id === currentUser?.id
                const photo = !!latestMsg && latestMsg.content.startsWith('[IMAGE]: ')

                return (
                  <button
                    key={user.id}
                    data-row={user.id}
                    data-offline-ok
                    onClick={() => selectUserAndUrl(user)}
                    aria-current={isSelected || undefined}
                    className={`relative w-full flex items-center gap-3 px-4 h-[72px] text-left cursor-pointer transition-colors duration-150 active:bg-black/[0.05] dark:active:bg-white/[0.07] ${
                      isSelected ? 'md:bg-[#f2effc] md:dark:bg-violet-500/[0.13]' : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    {isSelected && <span aria-hidden="true" className="hidden md:block absolute right-0 inset-y-0 w-[2px] bg-violet-600" />}
                    <span className="relative shrink-0">
                      <img
                        src={stillAvatar(user.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name || 'User')}&background=7C3AED&color=fff`}
                        alt=""
                        className="w-12 h-12 rounded-full object-cover"
                      />
                      {isOnline && <span title="Active now" className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-black rounded-full" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline gap-2">
                        <span className="flex-1 min-w-0 truncate text-[16px] leading-5 font-bold">{user.full_name}</span>
                        {timeText && <span className={`shrink-0 text-[13px] tabular-nums ${unread > 0 ? 'text-violet-700 dark:text-violet-400 font-semibold' : 'text-[#536471] dark:text-[#8b9096]'}`}>{timeText}</span>}
                      </span>
                      <span className="mt-[3px] flex items-center gap-2">
                        <span className={`flex-1 min-w-0 truncate text-[15px] leading-5 ${unread > 0 ? 'font-semibold' : 'text-[#536471] dark:text-[#8b9096]'}`}>
                          {latestMsg ? <>{mine && 'You: '}{photo && <ImageIcon aria-hidden="true" className="inline w-4 h-4 mr-1 -mt-0.5" />}{messagePreview(latestMsg.content)}</> : 'Say hi'}
                        </span>
                        {unread > 0 && (
                          <span aria-label={`${unread} unread`} className="animate-in zoom-in-50 fade-in duration-200 shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-violet-600 text-white grid place-items-center text-[12px] font-bold tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                )
              })}
              </SlidingRows>
            </div>
          ) : null}

          {/* Directory Search Matches: Click to message any student */}
          {directoryMatches.length > 0 && (
            <div>
              <div className="px-4 pt-4 pb-2 text-[17px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">
                Students on Trackr
              </div>
              {directoryMatches.map((profile) => (
                <button
                  key={profile.id}
                  onClick={() => startConversationWith(profile)}
                  className="w-full flex items-center gap-3.5 px-4 py-3 text-left hover:bg-[#f7f9f9] dark:hover:bg-[#16181c] transition-colors"
                >
                  <img 
                    src={stillAvatar(profile.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || 'User')}&background=7C3AED&color=fff`} 
                    alt="" 
                    className="w-11 h-11 rounded-full object-cover border border-gray-100 dark:border-gray-800 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[15px] font-bold text-gray-900 dark:text-white truncate">
                      {profile.full_name}
                    </h4>
                    <p className="text-[13.5px] text-[#536471] truncate">
                      {profile.college || "Trackr Student"}
                    </p>
                  </div>
                  <span className="h-8 px-3.5 inline-flex items-center rounded-full bg-[#0f1419] dark:bg-white text-white dark:text-black text-[13.5px] font-bold shrink-0">
                    Message
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Empty Conversation State: Suggest popular students to message */}
          {!isLoadingConvos && filteredUsers.length === 0 && directoryMatches.length === 0 && (
            <div className="px-6 pt-10 pb-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
              {/* Floating chat bubbles */}
              <div className="relative w-[184px] h-[128px]" aria-hidden="true">
                <div className="absolute left-0 top-4 w-[120px] h-[64px] rounded-[22px] rounded-bl-md bg-violet-600 shadow-[0_14px_30px_-12px_rgba(124,58,237,0.6)] msg-float-a flex items-center gap-1.5 px-5">
                  <span className="w-2 h-2 rounded-full bg-white/90 msg-dot" />
                  <span className="w-2 h-2 rounded-full bg-white/90 msg-dot [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-white/90 msg-dot [animation-delay:300ms]" />
                </div>
                <div className="absolute right-0 bottom-0 w-[112px] h-[56px] rounded-[20px] rounded-br-md bg-[#eff3f4] dark:bg-[#202327] msg-float-b flex flex-col justify-center gap-2 px-4">
                  <span className="h-2 w-16 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />
                  <span className="h-2 w-10 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />
                </div>
              </div>
              <h2 className="mt-6 text-[28px] leading-[1.15] font-extrabold tracking-[-0.02em] text-[#0f1419] dark:text-[#e7e9ea]">
                Welcome to your inbox!
              </h2>
              <p className="mt-2 text-[15px] leading-[1.45] text-[#536471] dark:text-[#71767b]">
                Ask for help with a bug, find a hackathon teammate or just say hi. Your chats with other students live here.
              </p>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(true)}
                className="mt-6 h-12 px-7 rounded-full bg-violet-600 hover:bg-violet-700 active:scale-[0.98] text-white text-[16px] font-bold shadow-[0_10px_24px_-10px_rgba(124,58,237,0.7)] transition-all"
              >
                Write a message
              </button>

              {allProfiles.length > 0 && (
                <div className="mt-9 -mx-6">
                  <div className="px-6 pb-2 text-[17px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Students to say hi to</div>
                  {allProfiles.slice(0, 5).map(profile => (
                    <button
                      key={profile.id}
                      onClick={() => startConversationWith(profile)}
                      className="w-full flex items-center gap-3.5 px-6 py-3 text-left hover:bg-[#f7f9f9] dark:hover:bg-[#16181c] active:bg-[#eff3f4] dark:active:bg-[#202327] transition-colors"
                    >
                      <img
                        src={stillAvatar(profile.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || 'User')}&background=7C3AED&color=fff`}
                        alt=""
                        className="w-11 h-11 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{profile.full_name}</div>
                        <div className="text-[13.5px] text-[#536471] dark:text-[#71767b] truncate">{profile.college || "Trackr student"}</div>
                      </div>
                      <span className="h-8 px-3.5 inline-flex items-center rounded-full border border-[#cfd9de] dark:border-[#536471] text-[13.5px] font-bold text-[#0f1419] dark:text-[#e7e9ea] shrink-0">
                        Say hi 👋
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* ──────────────────────────────────────────────────────────────────
          PANEL 2: ACTIVE CONVERSATION PANEL
          Takes remaining space on desktop; full screen on mobile
          ────────────────────────────────────────────────────────────────── */}
      <main className={`min-w-0 md:flex-1 md:h-full bg-white dark:bg-black ${selectedUser ? 'md:block' : 'hidden md:block'}`}>
        {selectedUser ? (
          <ChatView
            key={selectedUser.id}
            person={selectedUser}
            meId={currentUser?.id}
            messages={messages}
            loading={isLoadingMessages}
            online={onlineUsers.has(selectedUser.id)}
            typing={isOtherUserTyping}
            uploading={isUploading}
            onBack={() => selectUserAndUrl(null)}
            hasOlder={hasOlder}
            onOlder={() => void loadOlder()}
            onFind={m => void loadOlder(m.created_at)}
            quotes={quotes}
            leaving={leaving}
            onEdit={editMessage}
            onSend={sendMessage}
            onTyping={sendTyping}
            onPickImage={handleFileUpload}
            onRetry={retryMessage}
            onOpenImage={setSelectedImageModal}
            onDelete={askToDelete}
            onBlock={() => {
              if (!currentUser) return
              void hideUser('blocked', currentUser.id, selectedUser.id, selectedUser.full_name)
              selectUserAndUrl(null)
            }}
          />
        ) : (
          <div className="h-full flex flex-col justify-center px-10 bg-white dark:bg-black">
            <div className="max-w-[400px]">
              <h3 className="text-[31px] leading-[1.15] font-extrabold tracking-[-0.02em] text-[#0f1419] dark:text-[#e7e9ea]">Select a message</h3>
              <p className="mt-2 text-[15px] leading-[1.45] text-[#536471] dark:text-[#71767b]">
                Pick a chat from your existing conversations, or start a new one with any student on Trackr.
              </p>
              <button
                onClick={() => setIsNewChatOpen(true)}
                className="mt-7 h-[52px] px-8 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-[17px] font-bold shadow-[0_10px_24px_-10px_rgba(124,58,237,0.7)] transition-all active:scale-[0.98]"
              >
                New message
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ──────────────────────────────────────────────────────────────────
          MODAL: "NEW CHAT" STUDENT DIRECTORY PICKER
          Allows starting a conversation with ANY student on Trackr
          ────────────────────────────────────────────────────────────────── */}
      {isNewChatOpen && (
        <div 
          onClick={() => setIsNewChatOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div 
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#12111A] border border-gray-100 dark:border-[#22212E] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-100 dark:border-[#22212E] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">New Conversation</h3>
                <p className="text-[11px] text-gray-400">Choose any student to start messaging</p>
              </div>
              <button 
                onClick={() => setIsNewChatOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-gray-100 dark:hover:bg-[#1E1D2A] text-gray-400 flex items-center justify-center transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Search Input */}
            <div className="p-3 border-b border-gray-100 dark:border-[#22212E] bg-gray-50/50 dark:bg-[#0B0A10]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="Search students by name or college..."
                  value={directorySearchQuery}
                  onChange={e => setDirectorySearchQuery(e.target.value)}
                  autoFocus
                  className="w-full pl-8.5 pr-3 py-2 bg-white dark:bg-[#161520] border border-gray-200 dark:border-[#2D2B3B] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 text-gray-900 dark:text-white placeholder:text-gray-400"
                />
              </div>
            </div>

            {/* Student Directory List */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-50 dark:divide-[#181724] p-2">
              {modalFilteredProfiles.length === 0 ? (
                <div className="p-8 text-center text-gray-400">
                  <User className="w-7 h-7 mx-auto mb-2 opacity-40 text-violet-600" />
                  <p className="text-xs font-semibold">No students found</p>
                  <p className="text-[11px] mt-0.5">Try searching with a different name or college.</p>
                </div>
              ) : (
                modalFilteredProfiles.map((student) => {
                  const isOnline = onlineUsers.has(student.id)
                  return (
                    <button
                      key={student.id}
                      onClick={() => startConversationWith(student)}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-violet-50/70 dark:hover:bg-violet-950/20 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <img 
                            src={stillAvatar(student.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.full_name || 'User')}&background=7C3AED&color=fff`} 
                            alt="" 
                            className="w-10 h-10 rounded-full object-cover border border-gray-100 dark:border-gray-800"
                          />
                          {isOnline && (
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-[#12111A] rounded-full" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
                            {student.full_name}
                          </div>
                          <div className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                            {student.college || "Trackr Student"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {liveStreak(student) ? (
                          <StreakBadge days={liveStreak(student)} className="text-[12px]" />
                        ) : null}
                        <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60 px-2.5 py-1 rounded-xl">
                          Message
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Shared Images */}
      {selectedImageModal && (
        <div 
          onClick={() => setSelectedImageModal(null)}
          className="fixed inset-0 z-[205] bg-black/90 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
        >
          <img src={smallImage(selectedImageModal, 2048)} alt="Shared photo" onClick={e => e.stopPropagation()} className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl" />
          <div className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top,0px))] flex gap-2">
            {shownPhoto && (
              <button
                type="button"
                onClick={e => { e.stopPropagation(); askToDelete([shownPhoto]) }}
                className="w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white grid place-items-center cursor-pointer active:scale-90 transition-transform"
                aria-label="Delete photo"
              >
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedImageModal(null)}
              className="w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white grid place-items-center cursor-pointer active:scale-90 transition-transform"
              aria-label="Close photo"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <ConfirmSheet
        open={askingDelete}
        onClose={() => setAskingDelete(false)}
        heading={toDelete.length > 1 ? `Delete ${toDelete.length} messages?` : toDelete[0] && chatImage(toDelete[0].content) ? 'Delete this photo?' : 'Delete this message?'}
        body={`${toDelete.length > 1 ? 'They' : 'It'} will be gone for you and ${allUsers.find(u => u.id === toDelete[0]?.receiver_id)?.full_name || 'the other person'}. This can't be undone.${staying ? ` The ${staying === 1 ? 'one' : staying} they sent will stay.` : ''}`}
        action="Delete"
        zIndex={210}
        onConfirm={() => { setAskingDelete(false); void deleteMessages(toDelete) }}
      />
    </div>
  )
}

export default function MessagesPage() {
  return (
    <Suspense fallback={
      <div className="h-screen w-full flex items-center justify-center bg-[#FDFCFE] dark:bg-[#07060A]">
        <Loader2 className="w-8 h-8 animate-spin text-violet-600" />
      </div>
    }>
      <MessagesContent />
    </Suspense>
  )
}
