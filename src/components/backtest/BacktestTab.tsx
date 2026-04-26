'use client'
import { useState, useEffect, useRef } from 'react'
import { Card, CardTitle, MetricCard, Toggle, Tooltip, Spinner } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

interface Props { ticker: string; tickers: { ticker: string; name: string; has_data?: boolean }[]; dark: boolean }

export default function BacktestTab({ ticker, tickers, dark }: Props) {
  const [btName, setBtName] = useState('')
  const [btDate, setBtDate] = useState('2026-04-14')
  const [dr, setDr] = useState({ min: '2026-04-10', max: '2026-04-24' })
  const [ctxTickers, setCtxTickers] = useState<Record<string, boolean>>({})
  const [g, setG] = useState({ score_threshold: 50, stop_loss: 5, take_profit: 10, posicion_abierta: true, cierre_fin_dia: true, solo_mercado: true, circuit_breaker: true })
  const [models, setModels] = useState<any[]>([])
  const [result, setResult] = useState<any>(null)
  const [trades, setTrades] = useState<any[]>([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [logs, setLogs] = useState('')
  const [history, setHistory] = useState<any[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const chartRef = useRef<HTMLDivElement>(null)
  const chartInstance = useRef<any>(null)

  useEffect(() => {
    apiGet(`/api/data-range?ticker=${ticker}`).then(d => { if (d.min) setDr({ min: d.min, max: d.max }) }).catch(() => {})
    apiGet('/api/models').then(d => {
      if (d.models) {
        const w: Record<string, number> = { xgboost: 20, rf: 20, lgbm: 20, lstm: 15, gru: 15, transformer: 10 }
        setModels(d.models.map((m: any) => ({ ...m, checked: true, weight: Object.entries(w).find(([k]) => m.experiment_name.includes(k))?.[1] || 15 })))
      }
    }).catch(() => {})
  }, [ticker])

  useEffect(() => {
    setLoadingHistory(true)
    apiGet('/api/backtest/list').then(d => setHistory(d.backtests || [])).catch(() => {}).finally(() => setLoadingHistory(false))
  }, [result])

  useEffect(() => {
    if (tickers.length > 0) {
      const defaults: Record<string, boolean> = {}
      tickers.forEach(t => { defaults[t.ticker] = ['YPF', 'UNG', 'BBAR', 'GGAL'].includes(t.ticker) })
      setCtxTickers(defaults)
    }
  }, [tickers])

  // Chart: render historical candles + trade markers
  useEffect(() => {
    if (!chartRef.current || typeof window === 'undefined' || !result) return
    if (chartInstance.current) { chartInstance.current.remove(); chartInstance.current = null }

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

      // Cargar velas HISTÓRICAS del día del backtest
      apiGet(`/api/candles/historical?ticker=${ticker}&date=${btDate}&timeframe=1m`).then(d => {
        if (d.candles?.length) {
          cs.setData(d.candles.map((c: any) => ({
            time: Math.floor(new Date(c.ts).getTime() / 1000) as any,
            open: +c.open, high: +c.high, low: +c.low, close: +c.close,
          })))

          // Markers de trades ejecutados
          const executed = trades.filter(t => t.ejecutada && t.ts_entrada)
          const markers: any[] = []
          executed.forEach(t => {
            markers.push({
              time: Math.floor(new Date(t.ts_entrada).getTime() / 1000) as any,
              position: 'belowBar', color: '#2ea043', shape: 'arrowUp',
              text: `BUY $${(+t.precio_entrada).toFixed(0)}`,
            })
            if (t.ts_salida) {
              markers.push({
                time: Math.floor(new Date(t.ts_salida).getTime() / 1000) as any,
                position: 'aboveBar',
                color: (+t.pnl) >= 0 ? '#2ea043' : '#f85149',
                shape: 'arrowDown',
                text: `${t.motivo_salida} ${(+t.pnl) >= 0 ? '+' : ''}$${(+t.pnl).toFixed(2)}`,
              })
            }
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
  }, [result, dark, btDate, trades])

  const handleRun = async () => {
    setRunning(true); setError(''); setLogs('Lanzando backtest...'); setResult(null); setTrades([])
    const ctx = Object.entries(ctxTickers).filter(([, v]) => v).map(([k]) => k).filter(t => t !== ticker)
    try {
      const res = await apiPost('/api/backtest', {
        name: btName, tickers: [ticker], context_tickers: ctx,
        test_start: btDate, test_end: btDate, timeframe: '1m',
        modelos: models.filter(m => m.checked).map(m => ({ experiment_name: m.experiment_name, activo: true, peso: m.weight / 100 })),
        guardrails: g,
        capital: { inicial: 100000, posicion_max_pct: 10, stop_loss_pct: g.stop_loss, take_profit_pct: g.take_profit, cierre_fin_dia: g.cierre_fin_dia },
      })
      setLogs(res.stdout || '')
      if (res.success && res.backtest) { setResult(res.backtest.metrics); setTrades(res.backtest.trades || []) }
      else setError(res.stderr || res.error || 'Error')
    } catch (e: any) { setError(e.message) } finally { setRunning(false) }
  }

  const loadHistoricResult = async (name: string, testDate: string) => {
    try {
      const res = await apiGet(`/api/backtest/results/${encodeURIComponent(name)}`)
      if (res.metrics) { setResult(res.metrics); setTrades(res.trades || []); setBtDate(testDate) }
    } catch (e) {}
  }

  const ug = (k: string, v: any) => setG(p => ({ ...p, [k]: v }))
  const Label = ({ children }: { children: string }) =>
    <label className="block text-[9px] uppercase tracking-wider mb-1" style={{ color: 'var(--dim)' }}>{children}</label>

  const pnl = result?.pnl_total ?? result?.pnl ?? 0
  const nTrades = result?.n_trades ?? result?.total_trades ?? 0
  const winRate = result?.win_rate ?? 0
  const sharpe = result?.sharpe_ratio ?? result?.sharpe ?? 0
  const maxDD = result?.max_drawdown ?? result?.max_drawdown_pct ?? 0

  return (
    <div className="p-4 space-y-0">
      {/* Chart + Metrics */}
      <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 190px' }}>
        <div ref={chartRef} className="rounded mb-3" style={{ background: 'var(--surface2)', height: 260 }}>
          {!result && (
            <div className="flex flex-col items-center justify-center h-full gap-2" style={{ color: 'var(--dim)' }}>
              <span style={{ opacity: 0.3, fontSize: 24 }}>&#9655;</span>
              <span className="text-[12px]">Configura y lanza un backtest</span>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <MetricCard label="P&L" value={result ? `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}` : '—'} color={result ? (pnl >= 0 ? 'var(--green)' : 'var(--red)') : 'var(--dim)'} tip="Ganancia o pérdida total." />
          <MetricCard label="Trades" value={result ? String(nTrades) : '—'} tip="Operaciones ejecutadas." />
          <MetricCard label="Win rate" value={result ? `${winRate.toFixed(1)}%` : '—'} color={result && winRate >= 50 ? 'var(--green)' : undefined} tip="% con beneficio." />
          <MetricCard label="Sharpe" value={result ? sharpe.toFixed(2) : '—'} color={result ? (sharpe >= 1 ? 'var(--green)' : sharpe >= 0 ? undefined : 'var(--red)') : undefined} tip=">1 bueno." />
          <MetricCard label="Drawdown" value={result ? `${maxDD.toFixed(2)}%` : '—'} color="var(--red)" tip="Peor caída." />
        </div>
      </div>

      {/* Trades list */}
      {trades.filter(t => t.ejecutada).length > 0 && (
        <Card><CardTitle>Trades ejecutados</CardTitle>
          <div className="space-y-0.5 font-mono text-[11px]" style={{ maxHeight: 140, overflowY: 'auto' }}>
            {trades.filter(t => t.ejecutada).map((t, i) => (
              <div key={i} className="flex justify-between py-1" style={{ borderBottom: '0.5px solid var(--border)', color: (+t.pnl) >= 0 ? 'var(--green)' : 'var(--red)' }}>
                <span>{new Date(t.ts_entrada).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                <span>${(+t.precio_entrada).toFixed(2)} → ${t.precio_salida ? (+t.precio_salida).toFixed(2) : '—'}</span>
                <span>{(+t.pnl) >= 0 ? '+' : ''}${(+t.pnl).toFixed(2)}</span>
                <span className="text-[9px]" style={{ color: 'var(--dim)' }}>{t.motivo_salida}</span>
              </div>))}
          </div></Card>
      )}

      {/* Config */}
      <Card><CardTitle>Configuración</CardTitle>
        <div className="flex gap-2.5 mb-2.5">
          <div className="flex-1"><Label>Nombre (opcional)</Label>
            <input type="text" value={btName} onChange={e => setBtName(e.target.value)} placeholder="auto si vacío" />
          </div>
          <Tooltip tip="Día de simulación (máximo 1 día).">
            <div className="flex-1"><Label>Día del backtest</Label>
              <input type="date" min={dr.min} max={dr.max} value={btDate} onChange={e => setBtDate(e.target.value)} />
            </div>
          </Tooltip>
        </div>
      </Card>

      {/* Context tickers */}
      <Card><CardTitle>Context tickers</CardTitle>
        <div className="flex flex-wrap gap-1.5">
          {tickers.filter(t => t.ticker !== ticker).map(t => {
            const on = ctxTickers[t.ticker] || false
            return (
              <label key={t.ticker} className="flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer"
                style={{ background: on ? 'var(--blue-bg)' : 'var(--surface2)', border: `0.5px solid ${on ? 'var(--blue)' : 'var(--border)'}`, opacity: t.has_data === false ? 0.4 : 1 }}>
                <input type="checkbox" checked={on} onChange={e => setCtxTickers(p => ({ ...p, [t.ticker]: e.target.checked }))}
                  className="w-[11px] h-[11px]" style={{ accentColor: 'var(--blue)' }} />{t.ticker}
              </label>)
          })}
        </div>
      </Card>

      {/* Guardrails */}
      <Card><CardTitle>Guardrails</CardTitle>
        {[
          { k: 'score_threshold', l: 'Score threshold', tip: 'Puntuación mínima.', type: 'num', mn: 0, mx: 100, unit: '/100' },
          { k: 'stop_loss', l: 'Stop loss', tip: 'Si cae este %, se cierra.', type: 'num', mn: 0.5, mx: 20, s: 0.5, unit: '%' },
          { k: 'take_profit', l: 'Take profit', tip: 'Si sube este %, se cierra.', type: 'num', mn: 1, mx: 30, s: 0.5, unit: '%' },
          { k: 'posicion_abierta', l: 'Posición abierta', tip: 'No abre si hay una abierta.', type: 'toggle' },
          { k: 'cierre_fin_dia', l: 'Cierre fin de día', tip: 'Cierra al final de sesión.', type: 'toggle' },
        ].map((gr, i, a) =>
          <Tooltip key={gr.k} tip={gr.tip}>
            <div className="flex justify-between items-center py-1.5" style={{ borderBottom: i < a.length - 1 ? '0.5px solid var(--border)' : 'none' }}>
              <span className="text-[11px]">{gr.l}</span>
              {gr.type === 'num'
                ? <div className="flex items-center gap-1.5"><input type="number" value={(g as any)[gr.k]} min={gr.mn} max={gr.mx} step={gr.s || 1}
                    onChange={e => ug(gr.k, Number(e.target.value))} className="w-11 text-center text-[11px] font-mono" style={{ padding: '4px' }} />
                    <span className="text-[10px]" style={{ color: 'var(--dim)' }}>{gr.unit}</span></div>
                : <Toggle on={(g as any)[gr.k]} onChange={v => ug(gr.k, v)} />}
            </div>
          </Tooltip>)}
      </Card>

      {/* Ensemble */}
      <Card><CardTitle>Ensemble — modelos</CardTitle>
        {models.length === 0 ? <Spinner text="Cargando modelos..." /> :
          models.map((m, i) =>
            <div key={m.experiment_name} className="flex justify-between items-center py-1.5"
              style={{ borderBottom: i < models.length - 1 ? '0.5px solid var(--border)' : 'none' }}>
              <div className="flex items-center gap-1.5">
                <input type="checkbox" checked={m.checked} onChange={e => setModels(p => p.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))}
                  className="w-[13px] h-[13px]" style={{ accentColor: 'var(--blue)' }} />
                <span className="text-[11px]">{m.experiment_name}</span>
                <span className="text-[9px]" style={{ color: 'var(--dim)' }}>v{m.version}</span>
              </div>
              <div className="flex items-center gap-1">
                <input type="number" value={m.weight} min={0} max={100}
                  onChange={e => setModels(p => p.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x))}
                  className="w-11 text-center text-[11px] font-mono" style={{ padding: '4px' }} />
                <span className="text-[10px]" style={{ color: 'var(--dim)' }}>%</span>
              </div>
            </div>)}
        <div className="mt-3">
          <button onClick={handleRun} disabled={running}
            className="px-5 py-2 rounded text-[11px] font-medium uppercase tracking-wider text-white disabled:opacity-50"
            style={{ background: 'var(--blue)' }}>{running ? 'Ejecutando...' : 'Lanzar backtest'}</button>
        </div>
      </Card>

      {error && <Card><div className="text-[11px] font-mono p-2 rounded overflow-auto max-h-32" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>{error}</div></Card>}
      {logs && !error && <Card><CardTitle>Log</CardTitle><div className="text-[10px] font-mono p-2 rounded overflow-auto max-h-32" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
        {logs.split('\n').slice(-10).map((l, i) => <div key={i}>{l}</div>)}</div></Card>}

      {/* Historial */}
      <Card><CardTitle>Historial de backtests</CardTitle>
        {loadingHistory ? <Spinner text="Cargando..." /> :
          history.length === 0 ? <div className="text-[11px] py-2" style={{ color: 'var(--dim)' }}>Sin backtests guardados</div> :
            <div className="space-y-0.5">
              {history.map((h, i) => (
                <button key={`${h.name}-${i}`} onClick={() => loadHistoricResult(h.name, h.test_start)}
                  className="w-full flex justify-between items-center py-1.5 px-1 rounded text-[11px] hover:opacity-80"
                  style={{ borderBottom: '0.5px solid var(--border)', background: 'transparent', color: 'var(--text)', textAlign: 'left' }}>
                  <span className="font-mono">{h.name}</span>
                  <span style={{ color: 'var(--dim)' }}>{h.test_start}</span>
                  <span className="text-[9px]" style={{ color: 'var(--muted)' }}>{new Date(h.created_at).toLocaleDateString()}</span>
                </button>))}
            </div>}
      </Card>
    </div>)
}
