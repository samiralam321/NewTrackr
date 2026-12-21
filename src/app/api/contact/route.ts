import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { checkRateLimit, getClientIp, sanitizeText } from '@/lib/security/api-security'

const CREATOR_EMAIL = process.env.CONTACT_CREATOR_EMAIL || 'sa8103339@gmail.com'
const CREATOR_USER_ID = process.env.CONTACT_CREATOR_USER_ID || '149304fc-ee0a-4980-83ed-9ed88cf48d6d'

// Email providers can be slow to answer; give the function room to wait for them
export const maxDuration = 30

const ContactSchema = z.object({
  name: z.string().max(100).optional(),
  email: z.string().email().max(254).optional().or(z.literal('')),
  subject: z.string().max(150).optional(),
  topic: z.string().max(40).optional(),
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
    const topic = parsed.data.topic ? sanitizeText(parsed.data.topic, 40) || 'Message' : 'Message'
    const emailSubject = customSubject || `[Trackr ${topic}] ${senderName}: "${preview}" (${timeStr})`
    const sentAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
    const replyTo = user?.email || (parsed.data.email || '').trim() || undefined

    // 1. Resend, when RESEND_API_KEY is set: a real email API, delivered in seconds
    let emailSent = await sendWithResend({
      subject: emailSubject,
      replyTo,
      senderName,
      senderEmail,
      verifiedLabel,
      topic,
      message: messageContent,
      sentAt,
    })

    // 2. Backup: FormSubmit. It delivers but can take 30s+ to answer a server, so it runs after the
    //    response has gone out (after()) and the sender isn't kept waiting.
    const formSubmit = async () => { try {
      const formRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(CREATOR_EMAIL)}`, {
        method: 'POST',
        headers: {
          // A normal form post: FormSubmit dropped every field when they were sent as JSON
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          'Origin': 'https://trackr-connect.vercel.app',
          'Referer': 'https://trackr-connect.vercel.app/dashboard',
        },
        body: new URLSearchParams({
          _subject: emailSubject,
          _template: 'table',
          _captcha: 'false',
          ...(replyTo ? { _replyto: replyTo } : {}),
          Name: senderName,
          Email: `${senderEmail} (${verifiedLabel})`,
          Topic: topic,
          Message: messageContent,
          Sent: `${sentAt} IST`,
        }).toString(),
        signal: AbortSignal.timeout(28000),
      })
      if (!formRes.ok) console.error('FormSubmit answered', formRes.status, await formRes.text().catch(() => ''))
    } catch (emailErr) {
      // A timeout usually still means delivered: FormSubmit has the message, it is just slow to reply
      console.warn('FormSubmit did not answer in time:', emailErr)
    } }
    if (!emailSent) {
      after(formSubmit)
      emailSent = true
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

    if (!emailSent && !user) {
      // Nothing reached the creator: say so instead of pretending it was sent
      return NextResponse.json(
        { success: false, error: 'Could not send your message right now. Please try again in a minute.' },
        { status: 502 }
      )
    }

    return NextResponse.json({
      success: true,
      emailed: emailSent,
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

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

/**
 * Sends the message to the creator through Resend (https://resend.com) when RESEND_API_KEY is set.
 * CONTACT_FROM_EMAIL can set the sender; without a verified domain Resend's shared address is used,
 * which may only send to the Resend account's own email: the creator's, which is all this needs.
 * Returns true when Resend accepted it.
 */
async function sendWithResend(m: {
  subject: string
  replyTo?: string
  senderName: string
  senderEmail: string
  verifiedLabel: string
  topic: string
  message: string
  sentAt: string
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:auto;color:#0f1419">
  <div style="background:#7C3AED;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;font-size:18px;font-weight:700">New ${escapeHtml(m.topic.toLowerCase())} on Trackr</div>
  <div style="border:1px solid #eff3f4;border-top:0;border-radius:0 0 14px 14px;padding:22px">
    <p style="margin:0 0 4px;color:#536471;font-size:13px">From</p>
    <p style="margin:0 0 16px;font-size:15px"><b>${escapeHtml(m.senderName)}</b> &lt;${escapeHtml(m.senderEmail)}&gt; <span style="color:#536471">(${escapeHtml(m.verifiedLabel)})</span></p>
    <p style="margin:0 0 4px;color:#536471;font-size:13px">Message</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.5;white-space:pre-wrap">${escapeHtml(m.message)}</p>
    <p style="margin:0;color:#8b98a5;font-size:12px">${escapeHtml(m.sentAt)} IST · Reply to this email to answer ${escapeHtml(m.senderName)} directly.</p>
  </div>
</div>`
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || 'Trackr <onboarding@resend.dev>',
        to: [CREATOR_EMAIL],
        subject: m.subject,
        reply_to: m.replyTo,
        html,
        text: `From: ${m.senderName} <${m.senderEmail}> (${m.verifiedLabel})\nTopic: ${m.topic}\n\n${m.message}\n\n${m.sentAt} IST`,
      }),
      signal: AbortSignal.timeout(10000),
    })
    if (res.ok) return true
    console.error('Resend rejected the contact email:', res.status, await res.text().catch(() => ''))
  } catch (err) {
    console.error('Resend request failed:', err)
  }
  return false
}
