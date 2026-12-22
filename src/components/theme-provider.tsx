'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { applyAppearanceClasses } from '@/lib/appearance'

/**
 * Marketing, auth and legal pages are designed light-only; forcing dark mode
 * on them produced grey inputs on white cards. The app itself follows the
 * user's saved choice, or the system preference when nothing is saved.
 */
export function isLightOnlyPath(pathname: string | null): boolean {
  if (!pathname) return false
  return pathname === '/' || pathname.startsWith('/auth') || pathname === '/privacy' || pathname === '/terms'
}

function readPreferredTheme(): Theme {
  try {
    const saved = localStorage.getItem('trackr-theme')
    if (saved === 'dark' || saved === 'light') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

type Theme = 'dark' | 'light'

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
}

type ThemeProviderState = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const initialState: ThemeProviderState = {
  theme: 'light',
  setTheme: () => null,
}

const ThemeProviderContext = createContext<ThemeProviderState>(initialState)

export function ThemeProvider({
  children,
  defaultTheme = 'light',
  ...props
}: ThemeProviderProps) {
  // null until the saved/system theme is read, so we never flash the wrong theme
  const [resolvedTheme, setTheme] = useState<Theme | null>(null)
  const theme: Theme = resolvedTheme ?? defaultTheme
  const pathname = usePathname()
  const lightOnly = isLightOnlyPath(pathname)

  // Pick up the saved/system theme once on mount
  useEffect(() => {
    setTheme(readPreferredTheme())
  }, [])

  // Keep the <html> class in sync with the theme and the current route
  useEffect(() => {
    if (resolvedTheme === null) return
    const root = window.document.documentElement
    if (resolvedTheme === 'dark' && !lightOnly) root.classList.add('dark')
    else root.classList.remove('dark')
    applyAppearanceClasses(lightOnly)
  }, [resolvedTheme, lightOnly])

  const setThemeHandler = (newTheme: Theme) => {
    localStorage.setItem('trackr-theme', newTheme)
    // A plain light/dark switch: light clears Dim, dark keeps Dim if it was chosen
    try {
      const bg = localStorage.getItem('trackr-bg')
      if (newTheme === 'light') localStorage.setItem('trackr-bg', 'light')
      else if (bg !== 'dim') localStorage.setItem('trackr-bg', 'dark')
    } catch {}
    
    const applyTheme = () => {
      const root = window.document.documentElement
      if (newTheme === 'dark' && !lightOnly) {
        root.classList.add('dark')
      } else {
        root.classList.remove('dark')
      }
      applyAppearanceClasses(lightOnly)
      setTheme(newTheme)
    }

    // Use GPU-accelerated View Transitions API if supported for 60fps butter-smooth transition
    if (typeof document !== 'undefined' && 'startViewTransition' in document) {
      const root = window.document.documentElement
      root.classList.add('theme-transitioning')
      try {
        const transition = (document as any).startViewTransition(() => {
          applyTheme()
        })
        if (transition && transition.finished) {
          transition.finished.finally(() => {
            root.classList.remove('theme-transitioning')
          })
        } else {
          setTimeout(() => root.classList.remove('theme-transitioning'), 300)
        }
      } catch (err) {
        root.classList.remove('theme-transitioning')
        applyTheme()
      }
    } else {
      applyTheme()
    }
  }

  const value = {
    theme,
    setTheme: setThemeHandler,
  }

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext)
  if (context === undefined)
    throw new Error('useTheme must be used within a ThemeProvider')
  return context
}
