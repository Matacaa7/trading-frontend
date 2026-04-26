'use client'
import { useState, ReactNode } from 'react'

export function Tooltip({ children, tip }: { children: ReactNode; tip: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 rounded text-[11px] leading-snug w-52 z-50 pointer-events-none"
          style={{ background: 'var(--surface2)', border: '0.5px solid var(--border)', color: 'var(--muted)' }}>
          {tip}
        </div>
      )}
    </div>
  )
}

export function MetricCard({ label, value, color, tip }: {
  label: string; value: string; color?: string; tip?: string
}) {
  const inner = (
    <div className="rounded px-3 py-2.5" style={{ background: 'var(--surface2)' }}>
      <div className="text-[9px] uppercase tracking-wider mb-1" style={{ color: 'var(--dim)' }}>{label}</div>
      <div className="text-lg font-medium font-mono" style={{ color: color || 'var(--text)' }}>{value}</div>
    </div>
  )
  return tip ? <Tooltip tip={tip}>{inner}</Tooltip> : inner
}

export function Toggle({ on, onChange, disabled, label }: {
  on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => !disabled && onChange(!on)}
        className="relative w-8 h-[18px] rounded-full transition-colors"
        style={{ background: on ? 'var(--green)' : 'var(--dim)', opacity: disabled ? 0.5 : 1 }}
      >
        <div
          className="absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white transition-transform"
          style={{ left: on ? '16px' : '2px' }}
        />
      </button>
      {label && <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{label}</span>}
    </div>
  )
}

export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <div className="text-[10px] font-medium uppercase tracking-widest mb-3 flex items-center gap-1.5"
      style={{ color: 'var(--muted)' }}>
      <div className="w-[3px] h-3 rounded-sm" style={{ background: 'var(--blue)' }} />
      {children}
    </div>
  )
}

export function Tag({ type, children }: { type: 'buy' | 'hold' | 'rej' | 'live' | 'off'; children: ReactNode }) {
  const styles: Record<string, { bg: string; color: string }> = {
    buy: { bg: 'var(--green-bg)', color: 'var(--green)' },
    hold: { bg: 'rgba(139,148,158,0.1)', color: 'var(--muted)' },
    rej: { bg: 'var(--red-bg)', color: 'var(--red)' },
    live: { bg: 'var(--green-bg)', color: 'var(--green)' },
    off: { bg: 'var(--amber-bg)', color: 'var(--amber)' },
  }
  const s = styles[type] || styles.hold
  return (
    <span className="text-[9px] px-2 py-0.5 rounded font-medium uppercase tracking-wide"
      style={{ background: s.bg, color: s.color, animation: type === 'live' ? 'pulse 2s infinite' : 'none' }}>
      {children}
    </span>
  )
}

export function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md p-3.5 mb-3" style={{ background: 'var(--surface)', border: '0.5px solid var(--border)' }}>
      {children}
    </div>
  )
}

export function Spinner({ text }: { text?: string }) {
  return (
    <div className="flex items-center gap-2 py-2">
      <div className="w-3.5 h-3.5 border-2 rounded-full animate-spin"
        style={{ borderColor: 'var(--border)', borderTopColor: 'var(--blue)' }} />
      {text && <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{text}</span>}
    </div>
  )
}
