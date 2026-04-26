'use client'
import { useEffect, useState } from 'react'
import { Sun, Moon } from 'lucide-react'

interface HeaderProps {
  dark: boolean
  onToggleTheme: () => void
  ticker: string
  tickers: { ticker: string; name: string }[]
  onTickerChange: (t: string) => void
}

export default function Header({ dark, onToggleTheme, ticker, tickers, onTickerChange }: HeaderProps) {
  const [clock, setClock] = useState('')
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const tick = () => {
      setClock(new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false }))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const check = () => {
      fetch('http://localhost:8000/api/health')
        .then(r => r.ok ? setConnected(true) : setConnected(false))
        .catch(() => setConnected(false))
    }
    check()
    const id = setInterval(check, 15000)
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
          <span className="w-1.5 h-1.5 rounded-full"
            style={{ background: connected ? 'var(--green)' : 'var(--red)', animation: connected ? 'pulse 2s infinite' : 'none' }} />
          {connected ? 'Conectado' : 'Desconectado'}
        </span>
        {tickers.length > 1 ? (
          <select value={ticker} onChange={e => onTickerChange(e.target.value)}
            className="font-medium text-[11px] py-0.5 px-1 rounded"
            style={{ background: 'var(--surface2)', border: '0.5px solid var(--border)', color: 'var(--text)', width: 'auto' }}>
            {tickers.map(t => <option key={t.ticker} value={t.ticker}>{t.ticker}</option>)}
          </select>
        ) : (
          <span className="font-medium" style={{ color: 'var(--text)' }}>{ticker}</span>
        )}
        <span className="font-mono text-[11px]">{clock} ET</span>
        <button onClick={onToggleTheme} className="p-1 rounded hover:opacity-70 transition-opacity"
          style={{ color: 'var(--muted)' }}>
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </div>
  )
}
