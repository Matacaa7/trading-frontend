'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Card, CardTitle, MetricCard, Tag, Spinner } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

interface Props { ticker: string; dark: boolean }

export default function RealtimeTab({ ticker, dark }: Props) {
  const [signals, setSignals] = useState<any[]>([])
  const [decisions, setDecisions] = useState<any[]>([])
  const [trades, setTrades] = useState<any[]>([])
  const [liveStatus, setLiveStatus] = useState<any>({ running: false, trading_enabled: false })
  const [portfolio, setPortfolio] = useState<any>({ capital: 0, portfolio_value: 0, posiciones: {}, n_posiciones: 0 })
  const [togglingTrading, setTogglingTrading] = useState(false)
  const [togglingPipeline, setTogglingPipeline] = useState(false)
  const [backtests, setBacktests] = useState<any[]>([])
  const [activeConfig, setActiveConfig] = useState<any>(null)
  const [selectedBt, setSelectedBt] = useState('')
  const [configWarning, setConfigWarning] = useState('')
  const chartRef = useRef<HTMLDivElement>(null)
  const chartInstance = useRef<any>(null)
  const candleSeriesRef = useRef<any>(null)

  const loadData = useCallback(async () => {
    try {
      const [sig, dec, trd, status, port] = await Promise.all([
        apiGet(`/api/signals/latest?ticker=${ticker}`),
        apiGet(`/api/decisions/today?ticker=${ticker}`),
        apiGet(`/api/trades?ticker=${ticker}`),
        apiGet('/api/live/status'),
        apiGet('/api/portfolio'),
      ])
      if (sig.signals) setSignals(sig.signals)
      if (dec.decisions) setDecisions(dec.decisions)
      if (trd.trades) setTrades(trd.trades)
      setLiveStatus(status)
      if (!port.error) setPortfolio(port)
    } catch (e) {}
  }, [ticker])

  useEffect(() => { loadData(); const id = setInterval(loadData, 30000); return () => clearInterval(id) }, [loadData])

  // Load backtests + active config
  useEffect(() => {
    apiGet('/api/backtest/list').then(d => setBacktests(d.backtests || [])).catch(() => {})
    apiGet('/api/live/config').then(d => { if (d.config) setActiveConfig(d.config) }).catch(() => {})
  }, [])

  // Chart
  useEffect(() => {
    if (!chartRef.current || typeof window === 'undefined') return
    if (chartInstance.current) { chartInstance.current.remove(); chartInstance.current = null; candleSeriesRef.current = null }

    import('lightweight-charts').then(({ createChart }) => {
      const colors = dark
        ? { bg: 'transparent', text: '#8b949e', grid: 'rgba(48,54,61,0.3)', border: '#30363d' }
        : { bg: 'transparent', text: '#656d76', grid: 'rgba(208,215,222,0.5)', border: '#d0d7de' }
      const chart = createChart(chartRef.current!, {
        width: chartRef.current!.clientWidth, height: 260,
        layout: { background: { color: colors.bg }, textColor: colors.text, fontFamily: 'SF Mono,Consolas,monospace', fontSize: 10 },
        grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: colors.border },
        timeScale: { borderColor: colors.border, timeVisible: true, secondsVisible: false },
      })
      const cs = chart.addCandlestickSeries({
        upColor: '#2ea043', downColor: '#f85149',
        borderUpColor: '#2ea043', borderDownColor: '#f85149',
        wickUpColor: '#2ea043', wickDownColor: '#f85149',
      })
      candleSeriesRef.current = cs

      apiGet(`/api/candles?ticker=${ticker}`).then(d => {
        if (d.candles?.length) {
          cs.setData(d.candles.map((c: any) => ({
            time: Math.floor(new Date(c.ts).getTime() / 1000) as any,
            open: +c.open, high: +c.high, low: +c.low, close: +c.close,
          })))
          const markers: any[] = []
          trades.forEach(t => {
            if (t.ts_entrada) markers.push({ time: Math.floor(new Date(t.ts_entrada).getTime() / 1000) as any, position: 'belowBar', color: '#2ea043', shape: 'arrowUp', text: 'BUY' })
            if (t.ts_salida) markers.push({ time: Math.floor(new Date(t.ts_salida).getTime() / 1000) as any, position: 'aboveBar', color: (t.pnl || 0) >= 0 ? '#2ea043' : '#f85149', shape: 'arrowDown', text: t.motivo_salida || 'SELL' })
          })
          if (markers.length) { markers.sort((a, b) => a.time - b.time); cs.setMarkers(markers) }
          chart.timeScale().fitContent()
        }
      }).catch(() => {})

      chartInstance.current = chart
      const ro = new ResizeObserver(() => { if (chartRef.current) chart.applyOptions({ width: chartRef.current.clientWidth }) })
      ro.observe(chartRef.current!)
    })
    return () => { if (chartInstance.current) { chartInstance.current.remove(); chartInstance.current = null } }
  }, [dark, ticker])

  // Auto-refresh candles
  useEffect(() => {
    if (!liveStatus.running || !candleSeriesRef.current) return
    const id = setInterval(() => {
      apiGet(`/api/candles?ticker=${ticker}&limit=5`).then(d => {
        if (d.candles?.length && candleSeriesRef.current) {
          d.candles.forEach((c: any) => {
            candleSeriesRef.current.update({ time: Math.floor(new Date(c.ts).getTime() / 1000) as any, open: +c.open, high: +c.high, low: +c.low, close: +c.close })
          })
        }
      }).catch(() => {})
    }, 60000)
    return () => clearInterval(id)
  }, [liveStatus.running, ticker])

  const openTrades = trades.filter(t => !t.ts_salida)
  const closedToday = trades.filter(t => t.ts_salida)
  const todayPnl = closedToday.reduce((s, t) => s + (t.pnl || 0), 0)
  const wins = closedToday.filter(t => (t.pnl || 0) > 0).length
  const winRate = closedToday.length ? wins / closedToday.length * 100 : 0
  const latestScore = decisions.length ? decisions[0].score_final : 0
  const exposed = openTrades.reduce((s, t) => s + (t.precio_entrada || 0) * (t.qty || 0), 0)

  const togglePipeline = async () => {
    setTogglingPipeline(true)
    try {
      if (liveStatus.running) await apiPost('/api/live/stop', {})
      else await apiPost('/api/live/start', { config_name: 'ensemble' })
      setTimeout(loadData, 1500)
    } catch (e) {} finally { setTogglingPipeline(false) }
  }

  const toggleTrading = async () => {
    setTogglingTrading(true)
    try {
      await apiPost('/api/trading/toggle', { enabled: !liveStatus.trading_enabled })
      setTimeout(loadData, 500)
    } catch (e) {} finally { setTogglingTrading(false) }
  }

  const applyBacktestConfig = async (btName: string) => {
    const bt = backtests.find(b => b.name === btName)
    if (!bt) return
    setSelectedBt(btName)
    try {
      const modelos = typeof bt.modelos === 'string' ? JSON.parse(bt.modelos) : bt.modelos
      const guardrails = typeof bt.guardrails === 'string' ? JSON.parse(bt.guardrails) : bt.guardrails
      const btTickers = typeof bt.tickers === 'string' ? JSON.parse(bt.tickers) : bt.tickers
      const res = await apiPost('/api/live/config', {
        tickers: btTickers || [ticker],
        context_tickers: [],
        modelos: modelos || [],
        guardrails: guardrails || {},
        capital: { inicial: bt.capital_inicial || 100000, posicion_max_pct: 10, stop_loss_pct: 5, take_profit_pct: 10, cierre_fin_dia: true },
      })
      if (res.restart_needed) setConfigWarning('Reinicia el pipeline para aplicar la nueva configuración')
      else setConfigWarning('')
      // Reload active config
      apiGet('/api/live/config').then(d => { if (d.config) setActiveConfig(d.config) }).catch(() => {})
    } catch (e) {}
  }

  // Build display of active config
  const activeModelos = activeConfig?.modelos || []
  const activeModelNames = activeModelos.map((m: any) => {
    const short = (m.experiment_name || '').replace(`${ticker.toLowerCase()}_`, '').replace('_1m_v1', '')
    return `${short} (${Math.round((m.peso || 0) * 100)}%)`
  }).join(', ')

  return (
    <div className="p-4 space-y-0">
      {/* Config selector */}
      <Card><CardTitle>Configuración del ensemble</CardTitle>
        <div className="flex gap-2.5 items-end mb-2">
          <div className="flex-1">
            <label className="block text-[9px] uppercase tracking-wider mb-1" style={{ color: 'var(--dim)' }}>Aplicar config de un backtest</label>
            <select value={selectedBt} onChange={e => applyBacktestConfig(e.target.value)}
              style={{ background: 'var(--surface2)', border: '0.5px solid var(--border)', color: 'var(--text)', padding: '7px 10px', borderRadius: 4, fontSize: 12, width: '100%' }}>
              <option value="">— Seleccionar backtest —</option>
              {backtests.map(b => {
                const mods = typeof b.modelos === 'string' ? JSON.parse(b.modelos) : (b.modelos || [])
                return <option key={b.name} value={b.name}>{b.name} — {mods.length} modelos — {b.test_start}</option>
              })}
            </select>
          </div>
        </div>
        {activeModelNames && (
          <div className="text-[10px] px-2 py-1.5 rounded" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
            <span style={{ color: 'var(--dim)' }}>Activa: </span>{activeModelNames}
          </div>
        )}
        {configWarning && (
          <div className="text-[11px] px-3 py-2 rounded mt-2" style={{ background: 'var(--amber-bg)', color: 'var(--amber)' }}>
            ⚠ {configWarning}
          </div>
        )}
      </Card>

      {/* Control bar */}
      <div className="flex items-center gap-3 px-3.5 py-2.5 rounded mb-3"
        style={{ background: 'var(--surface)', border: '0.5px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <label className="text-[9px] uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--dim)' }}>Pipeline</label>
          <button onClick={togglePipeline} disabled={togglingPipeline}
            className="px-3 py-1 rounded text-[10px] font-medium uppercase disabled:opacity-50"
            style={{ background: liveStatus.running ? 'var(--red-bg)' : 'var(--green-bg)', color: liveStatus.running ? 'var(--red)' : 'var(--green)', border: `0.5px solid ${liveStatus.running ? 'var(--red)' : 'var(--green)'}` }}>
            {togglingPipeline ? '...' : liveStatus.running ? 'Detener' : 'Iniciar'}
          </button>
          <Tag type={liveStatus.running ? 'live' : 'hold'}>{liveStatus.running ? 'activo' : 'parado'}</Tag>
        </div>
        <div style={{ width: 1, height: 20, background: 'var(--border)' }} />
        <div className="flex items-center gap-2">
          <label className="text-[9px] uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--dim)' }}>Invertir</label>
          <button onClick={toggleTrading} disabled={togglingTrading}
            className="px-3 py-1 rounded text-[10px] font-medium uppercase disabled:opacity-50"
            style={{ background: liveStatus.trading_enabled ? 'var(--green-bg)' : 'var(--amber-bg)', color: liveStatus.trading_enabled ? 'var(--green)' : 'var(--amber)', border: `0.5px solid ${liveStatus.trading_enabled ? 'var(--green)' : 'var(--amber)'}` }}>
            {togglingTrading ? '...' : liveStatus.trading_enabled ? 'Desactivar' : 'Activar'}
          </button>
          <Tag type={liveStatus.trading_enabled ? 'buy' : 'off'}>{liveStatus.trading_enabled ? 'invirtiendo' : 'solo observar'}</Tag>
        </div>
        <div className="flex-1" />
        {liveStatus.last_run && (
          <span className="text-[10px] font-mono" style={{ color: 'var(--dim)' }}>
            Último: {new Date(liveStatus.last_run.run_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/New_York' })} ET ({liveStatus.last_run.duration_s?.toFixed(1)}s)
          </span>
        )}
      </div>

      {/* Chart + Metrics */}
      <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 190px' }}>
        <div ref={chartRef} className="rounded mb-3" style={{ background: 'var(--surface2)', height: 260 }} />
        <div className="space-y-2">
          <MetricCard label="Capital total" value={`$${(portfolio.portfolio_value || 0).toLocaleString()}`} tip="Portfolio en Alpaca." />
          <MetricCard label="Disponible" value={`$${Math.round(portfolio.capital || 0).toLocaleString()}`} tip="Cash disponible." />
          <MetricCard label="Expuesto" value={`$${Math.round(exposed).toLocaleString()}`} color="var(--amber)" tip="En posiciones." />
          <MetricCard label="Ops. hoy" value={String(closedToday.length + openTrades.length)} tip="Operaciones del día." />
          <MetricCard label="P&L día" value={`${todayPnl >= 0 ? '+' : ''}$${todayPnl.toFixed(2)}`} color={todayPnl >= 0 ? 'var(--green)' : 'var(--red)'} tip="P&L del día." />
          <MetricCard label="Win rate" value={closedToday.length ? `${winRate.toFixed(0)}%` : '—'} color={winRate >= 50 ? 'var(--green)' : undefined} />
          <MetricCard label="Score" value={latestScore ? latestScore.toFixed(1) : '—'} color="var(--blue)" tip="Score del ensemble." />
        </div>
      </div>

      {/* Ensemble signals */}
      <Card><CardTitle>Ensemble — señal actual</CardTitle>
        {signals.length ? signals.map((s, i) => {
          const name = s.experiment_name.replace(`${ticker.toLowerCase()}_`, '').replace('_1m_v1', '')
          const buy = s.y_pred === 1
          return (
            <div key={s.experiment_name} className="flex justify-between items-center py-1.5"
              style={{ borderBottom: i < signals.length - 1 ? '0.5px solid var(--border)' : 'none' }}>
              <div className="flex items-center gap-1.5">
                <div className="w-[5px] h-[5px] rounded-full" style={{ background: buy ? 'var(--green)' : 'var(--red)' }} />
                <span className="text-[11px]">{name}</span>
              </div>
              <span className="font-mono text-[11px]" style={{ color: buy ? 'var(--green)' : 'var(--muted)' }}>{(+s.y_prob).toFixed(2)}</span>
              <Tag type={buy ? 'buy' : 'hold'}>{buy ? 'buy' : 'hold'}</Tag>
            </div>)
        }) : (
          <div className="text-[12px] py-4 text-center" style={{ color: 'var(--dim)' }}>
            {liveStatus.running ? 'Esperando primera señal...' : 'Inicia el pipeline para ver señales'}
          </div>
        )}
      </Card>

      {/* Open positions */}
      {openTrades.length > 0 && (
        <Card><CardTitle>Posiciones abiertas</CardTitle>
          {openTrades.map((t, i) => (
            <div key={i} className="flex justify-between items-center py-1.5 text-[11px]" style={{ borderBottom: i < openTrades.length - 1 ? '0.5px solid var(--border)' : 'none' }}>
              <span className="font-mono">{t.ticker}</span>
              <span>Qty: {t.qty}</span>
              <span>Entry: ${(+t.precio_entrada).toFixed(2)}</span>
              <Tag type="buy">LONG</Tag>
            </div>))}
        </Card>
      )}

      {/* Decision history */}
      <Card><CardTitle>Historial de decisiones</CardTitle>
        <div className="overflow-y-auto font-mono text-[11px]" style={{ maxHeight: 220 }}>
          {decisions.length ? decisions.map((d, i) => {
            const time = new Date(d.ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/New_York' })
            let tt: 'buy' | 'hold' | 'rej' = 'hold', tx = 'hold'
            if (d.decision === 'BUY' && d.ejecutada) { tt = 'buy'; tx = 'compra ejecutada' }
            else if (d.decision === 'BUY' && !d.ejecutada) { tt = 'rej'; tx = d.motivo_rechazo || 'rechazada' }
            return (
              <div key={`${d.ts}-${i}`} className="flex justify-between items-center py-1.5" style={{ borderBottom: '0.5px solid var(--border)' }}>
                <span style={{ color: 'var(--dim)', width: 44 }}>{time}</span>
                <span style={{ width: 80 }}>Score <span style={{ color: d.score_final >= 50 ? 'var(--blue)' : 'var(--dim)' }}>{d.score_final.toFixed(1)}</span></span>
                <Tag type={tt}>{tx}</Tag>
              </div>)
          }) : <div className="text-[12px] py-4 text-center" style={{ color: 'var(--dim)', fontFamily: 'inherit' }}>Sin historial.</div>}
        </div>
      </Card>
    </div>)
}
