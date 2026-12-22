import crypto from "crypto"

/**
 * Validates administrative secret token using timing-safe comparison.
 * Accepts only the 'Authorization: Bearer <token>' header (never query params).
 */
export function validateAdminSecret(request: Request): boolean {
  const adminSecret = process.env.ADMIN_SECRET_KEY || process.env.CRON_SECRET

  // If no admin secret is configured in the environment, reject for security
  if (!adminSecret) {
    if (process.env.NODE_ENV === 'development') {
      console.warn("[SECURITY WARN] Neither ADMIN_SECRET_KEY nor CRON_SECRET is configured. Falling back to dev secret.")
      return checkTimingSafeToken(request, 'trackr-dev-secret')
    }
    console.error("[SECURITY ERROR] ADMIN_SECRET_KEY is not configured on the server.")
    return false
  }

  return checkTimingSafeToken(request, adminSecret)
}

function checkTimingSafeToken(request: Request, expectedToken: string): boolean {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return false
  }

  const providedToken = authHeader.substring(7).trim()
  if (!providedToken) return false

  const providedBuffer = Buffer.from(providedToken, "utf8")
  const expectedBuffer = Buffer.from(expectedToken, "utf8")

  // Length must match to use timingSafeEqual
  if (providedBuffer.length !== expectedBuffer.length) {
    return false
  }

  try {
    return crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  } catch {
    return false
  }
}

/**
 * File validation options for user uploads
 */
export interface FileValidationOptions {
  maxSizeBytes: number
  allowedMimeTypes: string[]
  allowedExtensions: string[]
}

export const IMAGE_UPLOAD_CONSTRAINTS: FileValidationOptions = {
  maxSizeBytes: 5 * 1024 * 1024, // 5MB
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'],
  allowedExtensions: ['jpg', 'jpeg', 'png', 'webp']
}

export const RESUME_UPLOAD_CONSTRAINTS: FileValidationOptions = {
  maxSizeBytes: 5 * 1024 * 1024, // 5MB
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ],
  allowedExtensions: ['pdf', 'doc', 'docx']
}

/**
 * Validates file size, MIME type, and extension
 */
export function validateFileSecurity(
  file: File,
  constraints: FileValidationOptions
): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: "No file provided" }
  }

  if (file.size > constraints.maxSizeBytes) {
    const maxMb = Math.round(constraints.maxSizeBytes / (1024 * 1024))
    return { valid: false, error: `File size exceeds the ${maxMb}MB limit` }
  }

  const fileType = file.type ? file.type.toLowerCase() : ''
  if (!constraints.allowedMimeTypes.includes(fileType)) {
    return { valid: false, error: "File format is not supported" }
  }

  const parts = file.name.split('.')
  const ext = parts.length > 1 ? parts.pop()?.toLowerCase() || '' : ''
  if (!constraints.allowedExtensions.includes(ext)) {
    return { valid: false, error: "File extension does not match allowed types" }
  }

  return { valid: true }
}

/**
 * Sanitizes text to prevent control character injection while preserving safe content
 */
export function sanitizeText(text: string, maxLength = 2000): string {
  if (!text) return ''
  return text
    // Remove ASCII control characters except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .slice(0, maxLength)
    .trim()
}

const UNSAFE_TAGS = "script,iframe,frame,object,embed,svg,math,style,link,meta,base,form,input,button,textarea,select,video,audio,img,template,noscript"

/**
 * Removes anything that could run code before a draft is put into the editor. The browser's own parser reads it
 * (without running it), because text patterns can be fooled: "<img/onerror=...>" has no space to look for.
 */
export function sanitizeEditorHtml(html: string): string {
  if (!html || typeof html !== 'string' || !html.includes('<')) return html || ''
  const body = new DOMParser().parseFromString(`<body>${html}`, 'text/html').body
  let changed = false
  body.querySelectorAll(UNSAFE_TAGS).forEach(el => { el.remove(); changed = true })
  body.querySelectorAll('*').forEach(el => {
    for (const { name, value } of Array.from(el.attributes)) {
      if (/^on|^(src|srcdoc|action|formaction|xlink:href)$/i.test(name) || (name === 'href' && !/^(https?:\/\/|\/(?!\/))/i.test(value))) {
        el.removeAttribute(name)
        changed = true
      }
    }
  })
  // Untouched text goes back exactly as it was, so the cursor never jumps
  return changed ? body.innerHTML : html
}

// Lightweight per-instance sliding-window rate limiter for public API routes
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()

  // Opportunistic cleanup to keep map bounded
  if (rateLimitBuckets.size > 2000) {
    for (const [k, entry] of rateLimitBuckets.entries()) {
      if (entry.resetAt <= now) rateLimitBuckets.delete(k)
    }
  }

  const existing = rateLimitBuckets.get(key)
  if (!existing || existing.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    }
  }

  existing.count += 1
  return { allowed: true, retryAfterSeconds: 0 }
}

/**
 * Extracts best-effort client IP from reverse proxy headers
 */
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim()
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown'
}
