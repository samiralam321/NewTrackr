'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", margin: 0, background: "#FAF9FF" }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 24, margin: 0, color: "#17152F" }}>Trackr hit an unexpected error</h1>
          <p style={{ color: "#6B7280" }}>Please reload the page. If this keeps happening, try again in a few minutes.</p>
          <button
            onClick={reset}
            style={{ marginTop: 12, background: "#6B46C1", color: "#fff", border: 0, borderRadius: 999, padding: "12px 24px", fontWeight: 600, cursor: "pointer" }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  )
}
