'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Card, CardTitle, MetricCard, Tag } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

interface Props { ticker: string; dark: boolean }

function todayET(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

function isToday(ts: string): boolean {
  return new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) === todayET()
}

export default function RealtimeTab({ ticker: globalTicker, dark }: Props) {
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
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)

  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<any>(null)
  const seriesRef = useRef<any>(null)
  const resizeObRef = useRef<ResizeObserver | null>(null)
  const tradesRef = useRef<any[]>([])

  // Effective ticker from active config (backtest)
  const configTicker = activeConfig?.data?.tickers?.[0] || ''
  const ticker = configTicker || globalTicker
  tradesRef.current = trades

  // Whether a backtest config has been applied
  const hasConfig = !!configTicker

  // ── Data polling ──────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!ticker) return
    try {
      const [dec, trd, status, port] = await Promise.all([
        apiGet(`/api/decisions/today?ticker=${ticker}`),
        apiGet(`/api/trades?ticker=${ticker}`),
        apiGet('/api/live/status'),
        apiGet('/api/portfolio'),
      ])
      if (dec.decisions) setDecisions(dec.decisions)
      if (trd.trades) setTrades(trd.trades)
      setLiveStatus(status)
      if (!port.error) setPortfolio(port)
      setLastRefresh(new Date())
    } catch (e) {}
  }, [ticker])

  useEffect(() => {
    loadData()
    const id = setInterval(loadData, 15000)
    return () => clearInterval(id)
  }, [loadData])

  // ── Backtests + config ────────────────────────────────────────
  useEffect(() => {
    apiGet('/api/backtest/list').then(d => setBacktests(d.backtests || [])).catch(() => {})
    apiGet('/api/live/config').then(d => { if (d.config) setActiveConfig(d.config) }).catch(() => {})
  }, [])

  // ── loadCandles ───────────────────────────────────────────────
  const loadCandles = useCallback(() => {
    if (!seriesRef.current || !ticker) return

    apiGet(`/api/candles?ticker=${ticker}`).then(d => {
      if (!d.candles?.length || !seriesRef.current) return

      const today = todayET()
      const todayCandles = d.candles.filter((c: any) => {
        const dateET = new Date(c.ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
        return dateET === today
      })
      if (!todayCandles.length) return

      seriesRef.current.setData(todayCandles.map((c: any) => ({
        time: Math.floor(new Date(c.ts).getTime() / 1000) as any,
        open: +c.open, high: +c.high, low: +c.low, close: +c.close,
      })))

      const currentTrades = tradesRef.current.filter(t => t.ts_entrada)
      const markers: any[] = []
      currentTrades.forEach(t => {
        markers.push({
          time: Math.floor(new Date(t.ts_entrada).getTime() / 1000) as any,
          position: 'belowBar', color: '#2ea043', shape: 'arrowUp',
          text: `BUY $${(+t.precio_entrada).toFixed(0)}`,
        })
        if (t.ts_salida) {
          const win = (t.pnl || 0) >= 0
          markers.push({
            time: Math.floor(new Date(t.ts_salida).getTime() / 1000) as any,
            position: 'aboveBar', color: win ? '#2ea043' : '#f85149', shape: 'arrowDown',
            text: `${t.motivo_salida || 'SELL'} ${win ? '+' : ''}$${(+t.pnl || 0).toFixed(2)}`,
          })
        }
      })
      if (markers.length) {
        markers.sort((a, b) => a.time - b.time)
        seriesRef.current.setMarkers(markers)
      }
      chartRef.current?.timeScale().fitContent()
    }).catch(() => {})
  }, [ticker])

  // ── Chart: create on dark change ──────────────────────────────
  useEffect(() => {
    const container = chartContainerRef.current
    if (!container || typeof window === 'undefined') return

    if (resizeObRef.current) { resizeObRef.current.disconnect(); resizeObRef.current = null }
    if (chartRef.current) { chartRef.current.remove(); chartRef.current = null; seriesRef.current = null }
    container.innerHTML = ''

    let cancelled = false

    import('lightweight-charts').then(({ createChart }) => {
      if (cancelled || !container) return

      const c = dark
        ? { bg: 'transparent', text: '#8b949e', grid: 'rgba(48,54,61,0.15)', border: '#30363d' }
        : { bg: 'transparent', text: '#656d76', grid: 'rgba(208,215,222,0.4)', border: '#d0d7de' }

      const chart = createChart(container, {
        width: container.clientWidth,
        height: container.clientHeight || 300,
        layout: { background: { color: c.bg }, textColor: c.text, fontFamily: 'SF Mono,Consolas,monospace', fontSize: 10 },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: c.border },
        timeScale: { borderColor: c.border, timeVisible: true, secondsVisible: false },
      })

      const series = chart.addCandlestickSeries({
        upColor: '#2ea043', downColor: '#f85149',
        borderUpColor: '#2ea043', borderDownColor: '#f85149',
        wickUpColor: '#2ea043', wickDownColor: '#f85149',
      })

      chartRef.current = chart
      seriesRef.current = series

      const ro = new ResizeObserver(() => {
        if (container && chartRef.current) {
          chartRef.current.applyOptions({ width: container.clientWidth, height: container.clientHeight || 300 })
        }
      })
      ro.observe(container)
      resizeObRef.current = ro

      setTimeout(loadCandles, 100)
    })

    return () => {
      cancelled = true
      if (resizeObRef.current) { resizeObRef.current.disconnect(); resizeObRef.current = null }
      if (chartRef.current) { chartRef.current.remove(); chartRef.current = null; seriesRef.current = null }
    }
  }, [dark, loadCandles])

  // Reload candles on ticker/trades change
  useEffect(() => { loadCandles() }, [ticker, trades, loadCandles])

  // Auto-refresh candles every 15s
  useEffect(() => {
    const id = setInterval(loadCandles, 15000)
    return () => clearInterval(id)
  }, [loadCandles])

  // ── Derived data (API already filters by today) ────────────────
  const openTrades = trades.filter(t => !t.ts_salida)
  const closedToday = trades.filter(t => t.ts_salida)
  const todayPnl = closedToday.reduce((s, t) => s + (t.pnl || 0), 0)
  const wins = closedToday.filter(t => (t.pnl || 0) > 0).length
  const winRate = closedToday.length ? wins / closedToday.length * 100 : 0
  const latestScore = decisions.length ? decisions[0].score_final : 0
  const exposed = openTrades.reduce((s, t) => s + (t.precio_entrada || 0) * (t.qty || 0), 0)
  const sessionDecisions = decisions

  // ── Actions ───────────────────────────────────────────────────
  const togglePipeline = async () => {
    setTogglingPipeline(true)
    try {
      if (liveStatus.running) await apiPost('/api/live/stop', {})
      else await apiPost('/api/live/start', { config_name: 'ensemble' })
      setConfigWarning('')
      setTimeout(() => { loadData(); loadCandles() }, 3000)
      setTimeout(() => { loadData(); loadCandles() }, 8000)
    } catch (e) {} finally { setTogglingPipeline(false) }
  }

  const toggleTrading = async () => {
    setTogglingTrading(true)
    try {
      await apiPost('/api/trading/toggle', { enabled: !liveStatus.trading_enabled })
      // Reload multiple times: the pipeline might not have run yet
      setTimeout(loadData, 500)
      setTimeout(loadData, 3000)
      setTimeout(loadData, 8000)
      setTimeout(loadData, 15000)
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
        tickers: btTickers || [globalTicker],
        context_tickers: [],
        modelos: modelos || [],
        guardrails: guardrails || {},
        capital: { inicial: bt.capital_inicial || 100000, posicion_max_pct: 10, stop_loss_pct: 5, take_profit_pct: 10, cierre_fin_dia: true },
      })
      if (res.restart_needed) setConfigWarning('Reinicia el pipeline para aplicar la nueva config')
      else setConfigWarning('')
      const cfgResp = await apiGet('/api/live/config')
      if (cfgResp.config) setActiveConfig(cfgResp.config)
    } catch (e) {}
  }

  // ── Helpers ───────────────────────────────────────────────────
  const activeModelos = activeConfig?.modelos || []
  const activeModelNames = activeModelos.map((m: any) => {
    const short = (m.experiment_name || '').replace(`${ticker.toLowerCase()}_`, '').replace('_1m_v1', '')
    return `${short} (${Math.round((m.peso || 0) * 100)}%)`
  }).join(', ')

  const fmtTime = (ts: string) =>
    new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="p-4 flex flex-col gap-2">

      <Card>
        <CardTitle>Configuración del ensemble</CardTitle>
        <div className="mb-2">
          <label className="block text-[9px] uppercase tracking-wider mb-1" style={{ color: 'var(--dim)' }}>
            Seleccionar backtest para operar
          </label>
          <select
            value={selectedBt}
            onChange={e => applyBacktestConfig(e.target.value)}
            style={{ background: 'var(--surface2)', border: '0.5px solid var(--border)', color: 'var(--text)', padding: '7px 10px', borderRadius: 4, fontSize: 12, width: '100%' }}
          >
            <option value="">— Seleccionar backtest —</option>
            {backtests.map(b => {
              const mods = typeof b.modelos === 'string' ? JSON.parse(b.modelos) : (b.modelos || [])
              const btTickers = typeof b.tickers === 'string' ? JSON.parse(b.tickers) : (b.tickers || [])
              return <option key={b.name} value={b.name}>{b.name} — {btTickers.join(',')} — {mods.length} modelos</option>
            })}
          </select>
        </div>
        {hasConfig && (
          <div className="text-[10px] px-2.5 py-1.5 rounded" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
            <span style={{ color: 'var(--dim)' }}>Ticker: </span>
            <span style={{ color: 'var(--text)' }}>{ticker}</span>
            <span style={{ color: 'var(--dim)' }}> · Modelos: </span>{activeModelNames}
          </div>
        )}
        {!hasConfig && (
          <div className="text-[11px] px-3 py-2 rounded" style={{ background: 'var(--amber-bg)', color: 'var(--amber)' }}>
            Selecciona un backtest para poder iniciar el pipeline
          </div>
        )}
        {configWarning && (
          <div className="text-[11px] px-3 py-2 rounded mt-2" style={{ background: 'var(--amber-bg)', color: 'var(--amber)' }}>
            ⚠ {configWarning}
          </div>
        )}
      </Card>

      <div
        className="flex items-center gap-3 px-3.5 py-2.5 rounded-md"
        style={{ background: 'var(--surface)', border: '0.5px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <label className="text-[9px] uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--dim)' }}>Pipeline</label>
          <button
            onClick={togglePipeline}
            disabled={togglingPipeline || (!liveStatus.running && !hasConfig)}
            className="px-3 py-1 rounded text-[10px] font-medium uppercase tracking-wide disabled:opacity-40 transition-colors"
            style={{
              background: liveStatus.running ? 'var(--red-bg)' : 'var(--green-bg)',
              color: liveStatus.running ? 'var(--red)' : 'var(--green)',
              border: `0.5px solid ${liveStatus.running ? 'var(--red)' : 'var(--green)'}`,
            }}
          >
            {togglingPipeline ? '...' : liveStatus.running ? 'Detener' : 'Iniciar'}
          </button>
          <Tag type={liveStatus.running ? 'live' : 'hold'}>{liveStatus.running ? 'activo' : 'parado'}</Tag>
        </div>

        <div style={{ width: 1, height: 20, background: 'var(--border)' }} />

        <div className="flex items-center gap-2">
          <label className="text-[9px] uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--dim)' }}>Invertir</label>
          <button
            onClick={toggleTrading}
            disabled={togglingTrading || !liveStatus.running}
            className="px-3 py-1 rounded text-[10px] font-medium uppercase tracking-wide disabled:opacity-40 transition-colors"
            style={{
              background: liveStatus.trading_enabled ? 'var(--green-bg)' : 'var(--amber-bg)',
              color: liveStatus.trading_enabled ? 'var(--green)' : 'var(--amber)',
              border: `0.5px solid ${liveStatus.trading_enabled ? 'var(--green)' : 'var(--amber)'}`,
            }}
          >
            {togglingTrading ? '...' : liveStatus.trading_enabled ? 'Desactivar' : 'Activar'}
          </button>
          <Tag type={liveStatus.trading_enabled ? 'buy' : 'off'}>
            {liveStatus.trading_enabled ? 'invirtiendo' : 'solo observar'}
          </Tag>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-3">
          {liveStatus.last_run && (
            <span className="text-[10px] font-mono" style={{ color: 'var(--dim)' }}>
              Último: {fmtTime(liveStatus.last_run.run_at)} UTC ({liveStatus.last_run.duration_s?.toFixed(1)}s)
            </span>
          )}
          {lastRefresh && (
            <span className="text-[9px]" style={{ color: 'var(--dim)', opacity: 0.5 }}>
              ↻ {lastRefresh.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-2" style={{ gridTemplateColumns: 'minmax(0,1fr) 170px' }}>
        <div className="relative rounded-md overflow-hidden" style={{ background: 'var(--surface2)', border: '0.5px solid var(--border)' }}>
          <div ref={chartContainerRef} className="w-full h-full" />
          {!hasConfig && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ color: 'var(--dim)', pointerEvents: 'none' }}>
              <span className="text-[12px]">Selecciona un backtest para ver el gráfico</span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <MetricCard label="Capital total" value={`$${(portfolio.portfolio_value || 0).toLocaleString()}`} tip="Portfolio en Alpaca." />
          <MetricCard label="Disponible" value={`$${Math.round(portfolio.capital || 0).toLocaleString()}`} tip="Cash disponible." />
          <MetricCard label="Expuesto" value={`$${Math.round(exposed).toLocaleString()}`} color="var(--amber)" tip="En posiciones abiertas." />
          <MetricCard label="Ops. sesión" value={String(trades.length)} tip="Operaciones de hoy." />
          <MetricCard label="P&L sesión" value={`${todayPnl >= 0 ? '+' : ''}$${todayPnl.toFixed(2)}`} color={todayPnl >= 0 ? 'var(--green)' : 'var(--red)'} tip="P&L cerrado de hoy." />
          <MetricCard label="Win rate" value={closedToday.length ? `${winRate.toFixed(0)}%` : '—'} color={winRate >= 50 ? 'var(--green)' : undefined} tip="Trades con beneficio hoy." />
          <MetricCard label="Score" value={latestScore ? latestScore.toFixed(1) : '—'} color="var(--blue)" tip="Último score del ensemble." />
        </div>
      </div>

      <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="rounded-md p-3" style={{ background: 'var(--surface)', border: '0.5px solid var(--border)' }}>
          <CardTitle>Posiciones abiertas — sesión</CardTitle>
          <div className="overflow-y-auto" style={{ maxHeight: 160 }}>
            {openTrades.length > 0 ? openTrades.map((t, i) => (
              <div
                key={i}
                className="flex justify-between items-center py-1.5 text-[11px]"
                style={{ borderBottom: i < openTrades.length - 1 ? '0.5px solid var(--border)' : 'none' }}
              >
                <span className="font-mono font-medium" style={{ width: 44 }}>{t.ticker}</span>
                <span style={{ color: 'var(--muted)' }}>Qty: <span style={{ color: 'var(--text)' }}>{t.qty}</span></span>
                <span className="font-mono" style={{ color: 'var(--text)' }}>${(+t.precio_entrada).toFixed(2)}</span>
                <Tag type="buy">LONG</Tag>
              </div>
            )) : (
              <div className="text-[11px] py-3 text-center" style={{ color: 'var(--dim)' }}>Sin posiciones abiertas hoy</div>
            )}
          </div>
        </div>

        <div className="rounded-md p-3" style={{ background: 'var(--surface)', border: '0.5px solid var(--border)' }}>
          <CardTitle>Decisiones — sesión</CardTitle>
          <div className="overflow-y-auto" style={{ maxHeight: 160 }}>
            {sessionDecisions.length ? sessionDecisions.map((d, i) => {
              const time = fmtTime(d.ts)
              const isBuy = d.decision === 'BUY'

              // Column 3: what happened
              let actionType: 'buy' | 'hold' | 'rej' = 'hold'
              let actionText = '—'
              if (isBuy && d.ejecutada) { actionType = 'buy'; actionText = 'ejecutada' }
              else if (d.motivo_rechazo) { actionType = 'rej'; actionText = d.motivo_rechazo }

              return (
                <div
                  key={`${d.ts}-${i}`}
                  className="flex items-center py-1.5 text-[11px] font-mono"
                  style={{ borderBottom: '0.5px solid var(--border)' }}
                >
                  {/* Col 1: Time */}
                  <span style={{ color: 'var(--dim)', width: 42, flexShrink: 0 }}>{time}</span>
                  {/* Col 2: Model verdict */}
                  <span style={{ width: 80, flexShrink: 0 }}>
                    <span style={{ color: isBuy ? 'var(--green)' : 'var(--muted)', fontWeight: 500 }}>{d.decision}</span>
                    {' '}
                    <span style={{ color: d.score_final >= 50 ? 'var(--blue)' : 'var(--dim)' }}>{d.score_final.toFixed(1)}</span>
                  </span>
                  {/* Col 3: Action / Guardrail */}
                  <div className="flex-1 text-right">
                    <Tag type={actionType}>{actionText}</Tag>
                  </div>
                </div>
              )
            }) : (
              <div className="text-[11px] py-3 text-center" style={{ color: 'var(--dim)' }}>
                {liveStatus.running ? 'Esperando decisiones...' : hasConfig ? 'Inicia el pipeline' : 'Selecciona un backtest'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}