import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { checkRateLimit, getClientIp, sanitizeText } from '@/lib/security/api-security'

const CREATOR_EMAIL = process.env.CONTACT_CREATOR_EMAIL || 'sa8103339@gmail.com'
const CREATOR_USER_ID = process.env.CONTACT_CREATOR_USER_ID || '149304fc-ee0a-4980-83ed-9ed88cf48d6d'

const ContactSchema = z.object({
  name: z.string().max(100).optional(),
  email: z.string().email().max(254).optional().or(z.literal('')),
  subject: z.string().max(150).optional(),
  message: z.string().trim().min(2, 'Message is too short.').max(2000, 'Message cannot exceed 2000 characters.'),
})

export async function POST(req: NextRequest) {
  try {
    // Rate limit: max 5 contact submissions per IP every 10 minutes
    const clientIp = getClientIp(req)
    const rateCheck = checkRateLimit(`contact:${clientIp}`, 5, 10 * 60 * 1000)
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please wait a few minutes and try again.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) }
        }
      )
    }

    const body = await req.json().catch(() => null)
    const parsed = ContactSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid contact form payload.' },
        { status: 400 }
      )
    }

    // Identify signed-in senders from their session, not from the form body
    const supabase = await createClient()
    const user = await supabase.auth
      .getUser()
      .then(r => r.data.user)
      .catch(() => null)

    const senderName = sanitizeText(parsed.data.name || 'Trackr User', 100) || 'Trackr User'
    const senderEmail = user?.email || (parsed.data.email || '').trim() || 'noreply@trackr.app'
    const verifiedLabel = user ? 'signed-in account' : 'not signed in, unverified'
    const messageContent = sanitizeText(parsed.data.message, 2000)
    const customSubject = parsed.data.subject ? sanitizeText(parsed.data.subject, 150) : ''

    if (!messageContent) {
      return NextResponse.json(
        { success: false, error: 'Message cannot be empty.' },
        { status: 400 }
      )
    }

    // Dynamic subject line prevents Gmail from threading/collapsing messages under [...]
    const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    const preview = messageContent.length > 40 ? `${messageContent.slice(0, 40)}...` : messageContent
    const emailSubject = customSubject || `[Trackr Message] ${senderName}: "${preview}" (${timeStr})`

    // 1. Forward directly to Creator's email via FormSubmit server-side
    // Running server-side bypasses browser ad-blockers and CORS restrictions
    try {
      await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(CREATOR_EMAIL)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'Origin': 'https://trackr-connect.vercel.app',
          'Referer': 'https://trackr-connect.vercel.app/dashboard',
        },
        body: JSON.stringify({
          "_subject": emailSubject,
          "_template": "box",
          "_captcha": "false",
          "_replyto": senderEmail,
          "Sender": senderName,
          "Email": `${senderEmail} (${verifiedLabel})`,
          "Message": messageContent,
          "Sent At": new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        }),
      })
    } catch (emailErr) {
      console.error('Server-side email dispatch failed:', emailErr)
    }

    // 2. Also record in Supabase messages for Creator if authenticated
    try {
      if (user && user.id !== CREATOR_USER_ID) {
        await supabase.from('messages').insert({
          sender_id: user.id,
          receiver_id: CREATOR_USER_ID,
          content: `📬 [Contact Admin / Creator Submission]\n\nFrom: ${senderName} (${senderEmail})\n\nMessage:\n${messageContent}`
        })
      }
    } catch (dbErr) {
      console.warn('Could not mirror contact message into in-app messages:', dbErr)
    }

    return NextResponse.json({
      success: true,
      message: 'Message sent successfully to the creator!'
    })
  } catch (error: any) {
    console.error('Error handling contact submission:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error. Please try again.' },
      { status: 500 }
    )
  }
}
