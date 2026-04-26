'use client'
import { useEffect, useState } from 'react'
import { Sun, Moon } from 'lucide-react'

export default function Header({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const [clock, setClock] = useState('')

  useEffect(() => {
    const tick = () => {
      const now = new Date()
      setClock(now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false }))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="flex items-center justify-between px-5 py-2.5"
      style={{ borderBottom: '0.5px solid var(--border)', background: 'var(--surface)' }}>
      <div className="text-[15px] font-semibold tracking-wider" style={{ color: 'var(--blue)' }}>
        TRADING SYSTEM
      </div>
      <div className="flex items-center gap-4 text-[11px]" style={{ color: 'var(--muted)' }}>
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--green)', animation: 'pulse 2s infinite' }} />
          Conectado
        </span>
        <span className="font-medium" style={{ color: 'var(--text)' }}>AAPL</span>
        <span className="font-mono text-[11px]">{clock} ET</span>
        <button onClick={onToggleTheme} className="p-1 rounded hover:opacity-70 transition-opacity"
          style={{ color: 'var(--muted)' }}>
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </div>
  )
}
