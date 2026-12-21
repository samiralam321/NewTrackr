'use client'

import { useState, useEffect } from 'react'

export function Greeting({ name, className }: { name: string; className?: string }) {
  const [greeting, setGreeting] = useState("Good morning")

  useEffect(() => {
    const hour = new Date().getHours()
    if (hour < 12) {
      setGreeting("Good morning")
    } else if (hour < 18) {
      setGreeting("Good afternoon")
    } else {
      setGreeting("Good evening")
    }
  }, [])

  return (
    <span 
      suppressHydrationWarning
      className={className || "text-xl sm:text-2xl md:text-[25px] font-bold tracking-tight text-[#0f1419] dark:text-[#e7e9ea] transition-colors leading-tight inline-block"}
    >
      {greeting}, {name}
    </span>
  )
}
