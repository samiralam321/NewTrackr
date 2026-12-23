import crypto from "crypto"

// On its own, not in api-security.ts: pages use that file too, and `crypto` would be sent to every visitor (127 KB)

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
