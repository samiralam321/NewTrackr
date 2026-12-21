'use client'

import { PhoneMenuButton } from "@/components/layout/viewer-context"
import { layoutWidth } from "@/lib/layout-width"
import { useEffect, useState, useRef, Suspense } from "react"
import { createClient } from "@/lib/supabase/client"
import { 
  Send, 
  Search, 
  MessageCircle, 
  ChevronLeft, 
  MailPlus,
  Smile, 
  Image as ImageIcon, 
  Loader2, 
  Check, 
  CheckCheck, 
  X, 
  User,
  Plus,
  PenSquare,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Radio
} from "lucide-react"
import { usePresence } from "@/components/providers/presence-provider"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { validateFileSecurity, IMAGE_UPLOAD_CONSTRAINTS } from "@/lib/security/api-security"

type Profile = {
  id: string
  full_name: string
  avatar_url: string
  college?: string
  consistency_score?: number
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
}

// In-memory instant cache for zero-lag conversation switching
const chatMemoryCache = new Map<string, Message[]>()

function MessagesContent() {
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [users, setUsers] = useState<Profile[]>([])
  const [allProfiles, setAllProfiles] = useState<Profile[]>([])
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({})
  const [newMessage, setNewMessage] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [directorySearchQuery, setDirectorySearchQuery] = useState("")
  const [isNewChatOpen, setIsNewChatOpen] = useState(false)
  const [latestMessages, setLatestMessages] = useState<Record<string, Message>>({})
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [wsConnected, setWsConnected] = useState(true)
  const [isLoadingConvos, setIsLoadingConvos] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  
  // Real-Time Typing Indicators & Modals
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null)
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const emojiPickerRef = useRef<HTMLDivElement>(null)
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const activeRoomChannelRef = useRef<any>(null)
  const hasUserManuallySelected = useRef(false)
  const selectedUserRef = useRef<Profile | null>(null)

  useEffect(() => {
    selectedUserRef.current = selectedUser
  }, [selectedUser])
  
  const supabase = createClient()
  const onlineUsers = usePresence()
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
    if (!targetUserId) return
    if (selectedUser?.id === targetUserId) return

    const found = users.find(u => u.id === targetUserId) || allProfiles.find(u => u.id === targetUserId)
    if (found) {
      setSelectedUser(found)
    } else {
      supabase
        .from('profiles')
        .select('id, full_name, avatar_url, college, consistency_score')
        .eq('id', targetUserId)
        .single()
        .then(({ data }) => {
          if (data) {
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
        if (found) selectUserAndUrl(found)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [users, allProfiles])

  const selectUserAndUrl = (user: Profile | null) => {
    if (selectedUser?.id === user?.id) return
    hasUserManuallySelected.current = true
    setSelectedUser(user)

    if (user && currentUser) {
      const cacheKey = `${currentUser.id}_${user.id}`
      const chatCacheKey = `trackr_chat_cache_${cacheKey}`

      // 1. Instant RAM cache check (0ms, no JSON parse, no layout flash)
      const memCached = chatMemoryCache.get(cacheKey)
      if (memCached && memCached.length > 0) {
        setMessages(memCached)
        setIsLoadingMessages(false)
      } else {
        // 2. LocalStorage fallback
        try {
          const cached = localStorage.getItem(chatCacheKey)
          if (cached) {
            const parsed = JSON.parse(cached)
            if (Array.isArray(parsed) && parsed.length > 0) {
              chatMemoryCache.set(cacheKey, parsed)
              setMessages(parsed)
              setIsLoadingMessages(false)
            } else {
              setMessages([])
              setIsLoadingMessages(true)
            }
          } else {
            setMessages([])
            setIsLoadingMessages(true)
          }
        } catch {
          setMessages([])
          setIsLoadingMessages(true)
        }
      }
    } else {
      setMessages([])
      setIsLoadingMessages(false)
    }

    if (typeof window !== 'undefined') {
      if (user) {
        window.history.replaceState(null, '', `/messages?userId=${user.id}`)
      } else {
        window.history.replaceState(null, '', `/messages`)
      }
    }
  }

  const commonEmojis = ["👍", "❤️", "🔥", "🚀", "💡", "😂", "🎉", "🙌", "✨", "💯", "🎯", "💻"]

  // Close emoji popover on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false)
      }
    }
    if (showEmojiPicker) {
      document.addEventListener("mousedown", handleClickOutside)
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [showEmojiPicker])

  // Fetch full student directory so user can message ANY user
  const fetchDirectoryProfiles = async (currentUserId?: string) => {
    try {
      let query = supabase
        .from('profiles')
        .select('id, full_name, avatar_url, college, consistency_score')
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
      // 2. Fetch all messages involving the current user
      const { data: msgs, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order('created_at', { ascending: false })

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
        setLatestMessages(latest)
        setUnreadCounts(unreads)
      }

      // Fetch user profiles for active conversations
      if (activeUserIds.size > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, college, consistency_score')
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
            if (foundUser) {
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
          .select('id, full_name, avatar_url, college, consistency_score')
          .eq('id', targetUserId)
          .single()
        
        if (targetProfile) {
          setUsers([targetProfile])
          setSelectedUser(targetProfile)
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

    const init = async () => {
      // 1. Fast local session retrieval (0ms synchronous read from browser storage)
      const { data: sessionData } = await supabase.auth.getSession()
      let user: any = sessionData?.session?.user

      if (!user) {
        const { data: userData } = await supabase.auth.getUser()
        user = userData?.user
      }

      if (!isMounted) return

      try {
        if (user) {
          localStorage.setItem('trackr_last_user_id', user.id)
          setCurrentUser(user)
          await loadConversations(user)
          await fetchDirectoryProfiles(user.id)
        }
      } finally {
        if (isMounted) {
          setIsLoadingConvos(false)
        }
      }
    }

    init()

    // Listen to Supabase Auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return
      if (session?.user && session.user.id !== currentUser?.id) {
        setCurrentUser(session.user)
        await loadConversations(session.user)
        await fetchDirectoryProfiles(session.user.id)
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  const markAsRead = (otherUserId: string) => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('trackr_read_timestamps') : null
    const readTimestamps = stored ? JSON.parse(stored) : {}
    readTimestamps[otherUserId] = new Date().toISOString()
    if (typeof window !== 'undefined') {
      localStorage.setItem('trackr_read_timestamps', JSON.stringify(readTimestamps))
    }
    setUnreadCounts(prev => ({ ...prev, [otherUserId]: 0 }))

    if (currentUser) {
      supabase
        .from('messages')
        .update({ is_read: true })
        .eq('receiver_id', currentUser.id)
        .eq('sender_id', otherUserId)
        .then(() => {})
    }
  }

  // Global Realtime Updates for Incoming Messages across conversations (stays connected, never bounces on chat switch)
  useEffect(() => {
    if (!currentUser?.id) return

    const channel = supabase
      .channel(`global-messages:${currentUser.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      }, async (payload) => {
        const newMsg = payload.new as Message
        
        if (newMsg.sender_id === currentUser.id || newMsg.receiver_id === currentUser.id) {
          const otherId = newMsg.sender_id === currentUser.id ? newMsg.receiver_id : newMsg.sender_id
          
          setLatestMessages(prev => ({ ...prev, [otherId]: newMsg }))
          
          setUsers(prev => {
            const exists = prev.some(u => u.id === otherId)
            if (!exists) {
              supabase
                .from('profiles')
                .select('id, full_name, avatar_url, college, consistency_score')
                .eq('id', otherId)
                .single()
                .then(({ data }) => {
                  if (data) {
                    setUsers(current => {
                      if (!current.some(u => u.id === otherId)) {
                        return [data, ...current]
                      }
                      return current
                    })
                  }
                })
            }
            return prev
          })

          // Live append to active conversation if user is currently viewing otherId
          if (selectedUserRef.current?.id === otherId) {
            setMessages(prev => {
              if (prev.some(m => m.id === newMsg.id)) return prev
              const updated = [...prev, newMsg]
              const cacheKey = `${currentUser.id}_${otherId}`
              chatMemoryCache.set(cacheKey, updated)
              try {
                localStorage.setItem(`trackr_chat_cache_${cacheKey}`, JSON.stringify(updated))
              } catch (e) {}
              return updated
            })
            markAsRead(otherId)
            scrollToBottom()
          } else if (newMsg.sender_id !== currentUser.id) {
            setUnreadCounts(prev => ({ ...prev, [otherId]: (prev[otherId] || 0) + 1 }))
          }
        }
      })
      .subscribe((status) => {
        setWsConnected(status === 'SUBSCRIBED')
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentUser?.id])

  // Active Conversation Channel (Instant broadcast + Peer typing indicators)
  useEffect(() => {
    if (!currentUser?.id || !selectedUser?.id) return

    const currentChatUser = selectedUser
    const cacheKey = `${currentUser.id}_${currentChatUser.id}`
    const chatCacheKey = `trackr_chat_cache_${cacheKey}`

    // 1. Instant Cache Hydration: Never show blank chat if previously cached in memory or localStorage
    let hasCached = false
    const memCached = chatMemoryCache.get(cacheKey)
    if (memCached && memCached.length > 0) {
      setMessages(memCached)
      setIsLoadingMessages(false)
      hasCached = true
      scrollToBottom('auto')
    } else {
      try {
        const cached = localStorage.getItem(chatCacheKey)
        if (cached) {
          const parsed = JSON.parse(cached)
          if (Array.isArray(parsed) && parsed.length > 0) {
            chatMemoryCache.set(cacheKey, parsed)
            setMessages(parsed)
            setIsLoadingMessages(false)
            hasCached = true
            scrollToBottom('auto')
          }
        }
      } catch (e) {}
    }

    if (!hasCached) {
      setMessages([])
      setIsLoadingMessages(true)
    }

    // 2. Fast Indexed Fetch from DB using native .in() syntax
    let isCancelled = false
    const fetchMessages = async () => {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .in('sender_id', [currentUser.id, currentChatUser.id])
          .in('receiver_id', [currentUser.id, currentChatUser.id])
          .order('created_at', { ascending: true })
        
        if (!isCancelled && data && !error) {
          const filtered = data.filter(m => 
            (m.sender_id === currentUser.id && m.receiver_id === currentChatUser.id) ||
            (m.sender_id === currentChatUser.id && m.receiver_id === currentUser.id)
          )
          setMessages(filtered)
          chatMemoryCache.set(cacheKey, filtered)
          try {
            localStorage.setItem(chatCacheKey, JSON.stringify(filtered))
          } catch (e) {}
          scrollToBottom('auto')
        }
      } catch (err) {
        console.error("Failed to fetch messages:", err)
      } finally {
        if (!isCancelled) {
          setIsLoadingMessages(false)
        }
      }
    }

    fetchMessages()

    // 3. WebSocket Real-Time Broadcast Room: Instant peer-to-peer delivery (<50ms latency)
    const chatRoom = [currentUser.id, currentChatUser.id].sort().join('-')
    const roomChannel = supabase
      .channel(`chat_room:${chatRoom}`, {
        config: { broadcast: { ack: true } }
      })
      .on('broadcast', { event: 'chat_message' }, (payload) => {
        const incomingMsg = payload.payload as Message
        if (incomingMsg && incomingMsg.sender_id === currentChatUser.id) {
          setMessages(prev => {
            if (prev.some(m => m.id === incomingMsg.id)) return prev
            const updated = [...prev, incomingMsg]
            chatMemoryCache.set(cacheKey, updated)
            try {
              localStorage.setItem(chatCacheKey, JSON.stringify(updated))
            } catch (e) {}
            return updated
          })
          markAsRead(currentChatUser.id)
          scrollToBottom()
        }
      })
      .on('broadcast', { event: 'typing' }, (payload) => {
        if (payload.payload?.senderId === currentChatUser.id) {
          setIsOtherUserTyping(true)
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
          typingTimeoutRef.current = setTimeout(() => {
            setIsOtherUserTyping(false)
          }, 2500)
        }
      })
      .subscribe((status) => {
        setWsConnected(status === 'SUBSCRIBED')
      })

    activeRoomChannelRef.current = roomChannel

    return () => {
      isCancelled = true
      supabase.removeChannel(roomChannel)
      activeRoomChannelRef.current = null
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    }
  }, [currentUser?.id, selectedUser?.id])

  useEffect(() => {
    if (selectedUser) {
      markAsRead(selectedUser.id)
    }
  }, [selectedUser])

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    setTimeout(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior
        })
      }
    }, 60)
  }

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewMessage(e.target.value)

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`
    }

    if (activeRoomChannelRef.current && currentUser) {
      activeRoomChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { senderId: currentUser.id }
      })
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const sendMessage = async () => {
    if (!newMessage.trim() || !currentUser || !selectedUser) return

    const messageText = newMessage.trim()
    setNewMessage("")

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    const optimisticMessage: Message = {
      id: tempId,
      sender_id: currentUser.id,
      receiver_id: selectedUser.id,
      content: messageText,
      created_at: new Date().toISOString(),
      status: 'sending'
    }
    
    // Instant UI update
    setMessages(prev => [...prev, optimisticMessage])
    setLatestMessages(prev => ({ ...prev, [selectedUser.id]: optimisticMessage }))
    scrollToBottom()

    // 1. Instant WebSocket Realtime Broadcast (sub-millisecond peer delivery)
    if (activeRoomChannelRef.current) {
      activeRoomChannelRef.current.send({
        type: 'broadcast',
        event: 'chat_message',
        payload: optimisticMessage
      })
    }

    // 2. Persist to Postgres database with error handling & retry
    try {
      const { data, error } = await supabase.from('messages').insert({
        sender_id: currentUser.id,
        receiver_id: selectedUser.id,
        content: messageText
      }).select().single()

      if (error) {
        console.error("Message insert failed:", error)
        // Mark message as error
        setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'error' } : m))
      } else if (data) {
        // Update optimistic message with persisted DB record
        setMessages(prev => prev.map(m => m.id === tempId ? { ...data, status: 'sent' } : m))
        setLatestMessages(prev => ({ ...prev, [selectedUser.id]: data }))
        
        // Ensure conversation is in users list
        setUsers(prev => {
          if (!prev.some(u => u.id === selectedUser.id)) {
            return [selectedUser, ...prev]
          }
          return prev
        })
      }
    } catch (err) {
      console.error("Network or database error sending message:", err)
      setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'error' } : m))
    }
  }

  const retryMessage = async (msg: Message) => {
    if (!currentUser || !selectedUser) return
    
    setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'sending' } : m))
    
    try {
      const { data, error } = await supabase.from('messages').insert({
        sender_id: currentUser.id,
        receiver_id: selectedUser.id,
        content: msg.content
      }).select().single()

      if (error) {
        setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'error' } : m))
      } else if (data) {
        setMessages(prev => prev.map(m => m.id === msg.id ? { ...data, status: 'sent' } : m))
        setLatestMessages(prev => ({ ...prev, [selectedUser.id]: data }))
      }
    } catch {
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'error' } : m))
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !currentUser || !selectedUser) return

    const validation = validateFileSecurity(file, IMAGE_UPLOAD_CONSTRAINTS)
    if (!validation.valid) {
      alert(validation.error || "Please select a valid image (JPG, PNG, WEBP under 5MB)")
      if (fileInputRef.current) fileInputRef.current.value = ""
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
      status: 'sending'
    }
    
    setMessages(prev => [...prev, optimisticMessage])
    setLatestMessages(prev => ({ ...prev, [selectedUser.id]: optimisticMessage }))
    scrollToBottom()

    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `chat-${currentUser.id}-${Date.now()}.${fileExt}`
      
      const { error: uploadError } = await supabase.storage
        .from('post_images')
        .upload(fileName, file)
      
      if (uploadError) throw uploadError

      const { data } = supabase.storage
        .from('post_images')
        .getPublicUrl(fileName)
      
      const publicUrl = data.publicUrl
      const finalContent = `[IMAGE]: ${publicUrl}`

      // WebSocket broadcast image
      if (activeRoomChannelRef.current) {
        activeRoomChannelRef.current.send({
          type: 'broadcast',
          event: 'chat_message',
          payload: { ...optimisticMessage, content: finalContent }
        })
      }

      const { data: dbMsg, error: insertError } = await supabase.from('messages').insert({
        sender_id: currentUser.id,
        receiver_id: selectedUser.id,
        content: finalContent
      }).select().single()

      if (insertError) throw insertError

      if (dbMsg) {
        setMessages(prev => prev.map(m => m.id === tempId ? { ...dbMsg, status: 'sent' } : m))
        setLatestMessages(prev => ({ ...prev, [selectedUser.id]: dbMsg }))
      }
    } catch (err) {
      console.error("Failed to upload image:", err)
      setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'error' } : m))
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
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
      textareaRef.current?.focus()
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

  const formatDateDivider = (dateStr: string) => {
    const d = new Date(dateStr)
    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    if (isSameDay(d, today)) return "Today"
    if (isSameDay(d, yesterday)) return "Yesterday"
    return d.toLocaleDateString(undefined, { 
      month: "short", 
      day: "numeric", 
      year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined 
    })
  }

  const formatMessageTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr)
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return ""
    }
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

  return (
    <div className="flex h-full w-full bg-[#FDFCFE] dark:bg-[#07060A] text-gray-900 dark:text-white transition-colors overflow-hidden">
      
      {/* ──────────────────────────────────────────────────────────────────
          PANEL 1: CONVERSATION LIST & DIRECTORY SEARCH
          Hidden on mobile when chat is open
          ────────────────────────────────────────────────────────────────── */}
      <aside 
        className={`w-full md:w-[360px] lg:w-[400px] flex-col border-r border-gray-100 dark:border-[#22212E] bg-white dark:bg-[#0B0A10] shrink-0 transition-all ${
          selectedUser ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Header & New Chat Action */}
        <div className="px-4 pt-3 pb-3 border-b border-gray-100 dark:border-[#22212E] space-y-3 shrink-0">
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
        <div className="flex-1 overflow-y-auto divide-y divide-gray-50 dark:divide-[#181724]">
          {/* Loading Skeleton */}
          {isLoadingConvos ? (
            <div className="p-3 space-y-2 animate-in fade-in duration-200">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-2xl animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-[#1E1D2A] shrink-0" />
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="h-3.5 bg-gray-200 dark:bg-[#1E1D2A] rounded-md w-28" />
                    <div className="h-2.5 bg-gray-100 dark:bg-[#161522] rounded-md w-40" />
                  </div>
                  <div className="w-8 h-2.5 bg-gray-100 dark:bg-[#161522] rounded-md shrink-0" />
                </div>
              ))}
            </div>
          ) : filteredUsers.length > 0 ? (
            <div>
              {searchQuery.trim() && directoryMatches.length > 0 && (
                <div className="px-3.5 py-1.5 bg-gray-50/60 dark:bg-[#12111A] text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  Active Chats
                </div>
              )}
              {filteredUsers.map((user) => {
                const isSelected = selectedUser?.id === user.id
                const isOnline = onlineUsers.includes(user.id)
                const latestMsg = latestMessages[user.id]
                const unread = unreadCounts[user.id] || 0
                
                let previewText = "Start chatting..."
                if (latestMsg) {
                  previewText = latestMsg.content.startsWith('[IMAGE]: ') ? '📷 Photo' : latestMsg.content
                }

                const timeText = formatListTimestamp(latestMsg?.created_at)

                return (
                  <button
                    key={user.id}
                    onClick={() => selectUserAndUrl(user)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-all duration-150 ease-out active:scale-[0.99] cursor-pointer relative ${
                      isSelected 
                        ? 'bg-violet-50/80 dark:bg-violet-950/30 border-l-[3px] border-violet-600 shadow-2xs' 
                        : 'hover:bg-gray-50/80 dark:hover:bg-[#14131D]'
                    }`}
                  >
                    {/* User Avatar with Online Dot */}
                    <div className="relative shrink-0">
                      <img 
                        src={user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name || 'User')}&background=7C3AED&color=fff`} 
                        alt="" 
                        className="w-12 h-12 rounded-full object-cover border border-gray-100 dark:border-gray-800"
                      />
                      {isOnline && (
                        <span className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-[#0B0A10] rounded-full" />
                      )}
                    </div>

                    {/* Name, Preview, and Metadata */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h3 className={`text-[15.5px] font-bold truncate ${
                          isSelected 
                            ? 'text-violet-950 dark:text-violet-200 font-bold' 
                            : 'text-gray-900 dark:text-white'
                        }`}>
                          {user.full_name}
                        </h3>
                        {timeText && (
                          <span className="text-[13px] text-[#536471] dark:text-[#71767b] font-normal shrink-0">
                            {timeText}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <p className={`text-[14.5px] truncate pr-1 ${
                          unread > 0 
                            ? 'text-gray-900 dark:text-white font-bold' 
                            : 'text-gray-500 dark:text-gray-400'
                        }`}>
                          {previewText}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 bg-violet-600 text-white rounded-full flex items-center justify-center text-[11px] font-bold shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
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
                    src={profile.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || 'User')}&background=7C3AED&color=fff`} 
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
                        src={profile.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || 'User')}&background=7C3AED&color=fff`}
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
      <main className={`
        ${selectedUser 
          ? 'fixed inset-0 z-40 flex flex-col h-[100dvh] w-full md:relative md:inset-auto md:z-auto md:h-full md:w-auto md:flex-1 max-md:animate-in max-md:fade-in max-md:slide-in-from-right-3 max-md:duration-200' 
          : 'hidden md:flex md:flex-1 md:h-full flex-col'
        }
        bg-[#FCFBFE] dark:bg-[#07060A] overflow-hidden
      `}>
        {selectedUser ? (
          <>
            {/* Conversation Header */}
            <div className="px-4 py-2.5 border-b border-gray-100 dark:border-[#22212E] bg-white/95 dark:bg-[#0B0A10]/95 backdrop-blur-md flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => selectUserAndUrl(null)}
                  className="md:hidden p-1.5 -ml-1 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#1A1A24] rounded-full"
                  aria-label="Back to conversations"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                
                <div className="relative">
                  <img 
                    src={selectedUser.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(selectedUser.full_name || 'User')}&background=7C3AED&color=fff`} 
                    alt="" 
                    className="w-9 h-9 rounded-full object-cover border border-gray-100 dark:border-gray-800"
                  />
                  {onlineUsers.includes(selectedUser.id) && (
                    <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-[#0B0A10] rounded-full" />
                  )}
                </div>

                <div>
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white leading-tight">
                    {selectedUser.full_name}
                  </h2>
                  <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 flex items-center gap-1">
                    {onlineUsers.includes(selectedUser.id) ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active now
                      </span>
                    ) : (
                      selectedUser.college || "Trackr Student"
                    )}
                  </p>
                </div>
              </div>

              {/* Actions Header */}
              <div className="flex items-center gap-2">
                <Link
                  href={`/profile/${selectedUser.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors"
                  title="View student profile"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Profile</span>
                </Link>
              </div>
            </div>

            {/* Message Stream */}
            <div 
              ref={messagesContainerRef} 
              className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 py-4 space-y-2.5 overscroll-contain transition-opacity duration-150"
            >
              {isLoadingMessages ? (
                <div className="h-full flex flex-col justify-end space-y-3.5 p-4 animate-in fade-in duration-150">
                  <div className="flex items-start gap-2.5 max-w-[70%]">
                    <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-[#1E1D2A] animate-pulse shrink-0" />
                    <div className="h-9 w-44 bg-gray-200 dark:bg-[#1E1D2A] rounded-2xl rounded-tl-xs animate-pulse" />
                  </div>
                  <div className="flex items-end justify-end">
                    <div className="h-10 w-52 bg-violet-200/50 dark:bg-violet-900/30 rounded-2xl rounded-tr-xs animate-pulse" />
                  </div>
                  <div className="flex items-start gap-2.5 max-w-[65%]">
                    <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-[#1E1D2A] animate-pulse shrink-0" />
                    <div className="h-14 w-60 bg-gray-200 dark:bg-[#1E1D2A] rounded-2xl rounded-tl-xs animate-pulse" />
                  </div>
                  <div className="flex items-end justify-end">
                    <div className="h-9 w-40 bg-violet-200/50 dark:bg-violet-900/30 rounded-2xl rounded-tr-xs animate-pulse" />
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-gray-400 animate-in fade-in duration-200">
                  <div className="w-12 h-12 bg-violet-50 dark:bg-violet-950/30 rounded-full flex items-center justify-center mb-2.5">
                    <MessageCircle className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                  </div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">Start the conversation</h3>
                  <p className="text-xs text-gray-400 mt-1 max-w-xs">
                    Say hello to {selectedUser.full_name}! Discuss progress, collaborate, or share daily study streaks.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMe = msg.sender_id === currentUser?.id
                  const isSameSenderAsPrev = idx > 0 && messages[idx - 1].sender_id === msg.sender_id
                  
                  // Date separator calculation
                  const currentDate = new Date(msg.created_at)
                  const prevDate = idx > 0 ? new Date(messages[idx - 1].created_at) : null
                  const showDateDivider = !prevDate || !isSameDay(currentDate, prevDate)

                  return (
                    <div key={msg.id || idx}>
                      {/* Date Divider */}
                      {showDateDivider && (
                        <div className="flex items-center justify-center my-3">
                          <span className="px-3 py-0.5 rounded-full bg-gray-100 dark:bg-[#161520] text-gray-500 dark:text-gray-400 text-[10.5px] font-medium border border-gray-200/50 dark:border-[#272635]">
                            {formatDateDivider(msg.created_at)}
                          </span>
                        </div>
                      )}

                      {/* Message Bubble Row */}
                      <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} ${isSameSenderAsPrev ? 'mt-1' : 'mt-2.5'}`}>
                        <div className={`max-w-[82%] sm:max-w-[70%] px-3.5 py-2 text-[15px] leading-[1.45] break-words rounded-2xl shadow-2xs ${
                          isMe 
                            ? msg.status === 'error'
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-800'
                              : 'bg-violet-600 text-white rounded-tr-xs' 
                            : 'bg-white dark:bg-[#161520] text-gray-900 dark:text-gray-100 border border-gray-100 dark:border-[#262534] rounded-tl-xs'
                        }`}>
                          {msg.content.startsWith('[IMAGE]: ') ? (
                            imageErrors[msg.id] ? (
                              <div className="flex items-center gap-2 py-1.5 px-1 text-xs text-gray-500 dark:text-gray-400">
                                <ImageIcon className="w-4 h-4 text-violet-500 shrink-0" />
                                <span>Attachment unavailable</span>
                              </div>
                            ) : (
                              <div 
                                className="rounded-xl overflow-hidden max-h-72 cursor-pointer" 
                                onClick={() => setSelectedImageModal(msg.content.replace('[IMAGE]: ', ''))}
                              >
                                <img 
                                  src={msg.content.replace('[IMAGE]: ', '')} 
                                  alt="Shared attachment" 
                                  className="w-full h-auto object-cover hover:opacity-95 transition-opacity" 
                                  onError={() => setImageErrors(prev => ({ ...prev, [msg.id]: true }))}
                                  loading="lazy"
                                />
                              </div>
                            )
                          ) : (
                            <span className="whitespace-pre-wrap">{msg.content}</span>
                          )}
                        </div>

                        {/* Timestamp & Status Indicator */}
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 px-1">
                          <span>{formatMessageTime(msg.created_at)}</span>
                          {isMe && (
                            msg.status === 'error' ? (
                              <button 
                                onClick={() => retryMessage(msg)}
                                className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-600 font-semibold"
                                title="Failed to send. Click to retry."
                              >
                                <AlertCircle className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            ) : msg.status === 'sending' ? (
                              <Loader2 className="w-3 h-3 animate-spin text-gray-400" />
                            ) : msg.is_read ? (
                              <CheckCheck className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                            ) : (
                              <Check className="w-3 h-3 text-gray-400" />
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}

              {/* Realtime Live Typing Indicator Bubble */}
              {isOtherUserTyping && (
                <div className="flex items-center gap-2 text-xs text-gray-400 animate-in fade-in duration-200">
                  <div className="bg-white dark:bg-[#161520] border border-gray-100 dark:border-[#262534] px-3 py-1.5 rounded-full flex items-center gap-1 shadow-xs">
                    <span className="w-1.5 h-1.5 bg-violet-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 bg-violet-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 bg-violet-600 rounded-full animate-bounce" />
                  </div>
                  <span className="text-[11px] font-medium text-gray-400">{selectedUser.full_name} is typing...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Message Composer (Android Safe & Auto-expanding) */}
            <div className="p-2.5 sm:p-3 border-t border-gray-100 dark:border-[#22212E] bg-white dark:bg-[#0B0A10] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))] z-10">
              
              <div className="flex items-end gap-1.5 max-w-4xl mx-auto w-full relative">
                <input 
                  type="file" 
                  className="hidden" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  accept="image/jpeg,image/png,image/webp,image/jpg" 
                />
                
                {/* Media Attachment Button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40 active:scale-95 transition-all shrink-0 mb-0.5"
                  title="Attach photo"
                  aria-label="Attach photo"
                >
                  {isUploading ? <Loader2 className="w-4 h-4 animate-spin text-violet-600" /> : <ImageIcon className="w-4.5 h-4.5" />}
                </button>

                {/* Emoji Button with Popover */}
                <div className="relative mb-0.5" ref={emojiPickerRef}>
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40 active:scale-95 transition-all shrink-0 ${
                      showEmojiPicker ? 'text-violet-600 bg-violet-50 dark:bg-violet-950/40' : ''
                    }`}
                    title="Insert emoji"
                    aria-label="Insert emoji"
                  >
                    <Smile className="w-4.5 h-4.5" />
                  </button>

                  {/* Popover */}
                  {showEmojiPicker && (
                    <div className="absolute bottom-full mb-2 left-0 z-50 bg-white dark:bg-[#161520] border border-gray-200 dark:border-[#2D2B3B] p-2 rounded-2xl shadow-xl grid grid-cols-4 gap-1.5 w-44 animate-in fade-in zoom-in-95 duration-150">
                      {commonEmojis.map(emoji => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setNewMessage(prev => prev + emoji)
                            setShowEmojiPicker(false)
                            textareaRef.current?.focus()
                          }}
                          className="w-8 h-8 hover:bg-gray-100 dark:hover:bg-[#252436] rounded-lg transition-transform active:scale-90 flex items-center justify-center text-base"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Multiline Auto-expanding Textarea Input */}
                <div className="flex-1 bg-gray-50 dark:bg-[#15141D] border border-gray-200/70 dark:border-[#282736] rounded-2xl px-3.5 py-2 flex items-center min-w-0 focus-within:ring-1 focus-within:ring-violet-500 focus-within:border-violet-500 transition-all">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={newMessage}
                    onChange={handleTextareaInput}
                    onKeyDown={handleKeyDown}
                    onFocus={() => setTimeout(scrollToBottom, 150)}
                    placeholder={`Message ${selectedUser.full_name}...`}
                    className="w-full bg-transparent text-[15px] text-gray-900 dark:text-white outline-none placeholder:text-gray-400 resize-none max-h-28 overflow-y-auto leading-normal"
                  />
                </div>

                {/* Send Button */}
                <button
                  onClick={sendMessage}
                  disabled={!newMessage.trim()}
                  className="w-9 h-9 bg-violet-600 hover:bg-violet-700 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded-full flex items-center justify-center shadow-xs active:scale-95 transition-all shrink-0 mb-0.5"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              </div>
            </div>
          </>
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
                  const isOnline = onlineUsers.includes(student.id)
                  return (
                    <button
                      key={student.id}
                      onClick={() => startConversationWith(student)}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-violet-50/70 dark:hover:bg-violet-950/20 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <img 
                            src={student.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.full_name || 'User')}&background=7C3AED&color=fff`} 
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
                        {student.consistency_score ? (
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                            🔥 {student.consistency_score}
                          </span>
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
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="relative max-w-3xl max-h-[90vh]">
            <img src={selectedImageModal} alt="Preview" className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl" />
            <button 
              onClick={() => setSelectedImageModal(null)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center"
              aria-label="Close image preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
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
