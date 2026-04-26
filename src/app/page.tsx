'use client'
import { useState, useEffect } from 'react'
import Header from '@/components/Header'
import TrainTab from '@/components/train/TrainTab'
import BacktestTab from '@/components/backtest/BacktestTab'
import RealtimeTab from '@/components/realtime/RealtimeTab'

const TABS = [
  { id: 'train', label: 'Train' },
  { id: 'backtest', label: 'Backtest' },
  { id: 'realtime', label: 'Real-time' },
]

export default function Home() {
  const [tab, setTab] = useState('train')
  const [dark, setDark] = useState(true)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <Header dark={dark} onToggleTheme={() => setDark(!dark)} />

      <div className="flex" style={{ background: 'var(--surface)', borderBottom: '0.5px solid var(--border)' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className="px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider transition-all"
            style={{
              color: tab === t.id ? 'var(--text)' : 'var(--muted)',
              borderBottom: tab === t.id ? '2px solid var(--blue)' : '2px solid transparent',
            }}>
            {t.label}
          </button>
        ))}
      </div>

      <div>
        {tab === 'train' && <TrainTab />}
        {tab === 'backtest' && <BacktestTab />}
        {tab === 'realtime' && <RealtimeTab />}
      </div>
    </div>
  )
}
