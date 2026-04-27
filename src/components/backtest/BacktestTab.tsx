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
  const [g, setG] = useState({
    stop_loss: 5, take_profit: 10, cierre_fin_dia: true, posicion_max_pct: 10,
    score_threshold: 50, score_minimo_activo: false, score_minimo_valor: 65,
    rsi_activo: false, rsi_compra_max: 70, rsi_venta_min: 30,
    macd_activo: false, bollinger_activo: false, bollinger_compra_max: 0.95,
    atr_activo: false, atr_max_pct: 2.0, volumen_activo: false, volumen_min: 0.5,
    ema_tendencia_activo: false, vwap_spread_activo: false, vwap_max_spread: 2.0,
    sentiment_activo: false, sentiment_min_score: 0.0,
    horario_mercado_activo: true, posicion_abierta: true,
    max_posiciones_activo: false, max_posiciones_valor: 3,
    ordenes_diarias_activo: false, ordenes_diarias_valor: 5,
    circuit_breaker: false,
  })
  const [models, setModels] = useState<any[]>([])
  const [noModelsForTicker, setNoModelsForTicker] = useState(false)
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
    apiGet(`/api/data-range?ticker=${ticker}`).then(d => { if (d.min) { setDr({ min: d.min, max: d.max }) } }).catch(() => {})
  }, [ticker])

  useEffect(() => {
    apiGet(`/api/models?ticker=${ticker}`).then(d => {
      const mods = d.models || []
      if (mods.length > 0) {
        const w: Record<string, number> = { xgboost: 20, rf: 20, lgbm: 20, lstm: 15, gru: 15, transformer: 10 }
        setModels(mods.map((m: any) => ({ ...m, checked: true, weight: Object.entries(w).find(([k]) => m.experiment_name.includes(k))?.[1] || 15 })))
        setNoModelsForTicker(false)
      } else {
        apiGet('/api/models').then(d2 => {
          const all = d2.models || []
          const w: Record<string, number> = { xgboost: 20, rf: 20, lgbm: 20, lstm: 15, gru: 15, transformer: 10 }
          setModels(all.map((m: any) => ({ ...m, checked: false, weight: Object.entries(w).find(([k]) => m.experiment_name.includes(k))?.[1] || 15 })))
          setNoModelsForTicker(true)
        }).catch(() => {})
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

  useEffect(() => {
    if (!chartRef.current || typeof window === 'undefined' || !result) return
    if (chartInstance.current) { chartInstance.current.remove(); chartInstance.current = null }
    import('lightweight-charts').then(({ createChart }) => {
      const c = dark
        ? { bg: 'transparent', text: '#8b949e', grid: 'rgba(48,54,61,0.3)', border: '#30363d' }
        : { bg: 'transparent', text: '#656d76', grid: 'rgba(208,215,222,0.5)', border: '#d0d7de' }
      const chart = createChart(chartRef.current!, {
        width: chartRef.current!.clientWidth, height: 300,
        layout: { background: { color: c.bg }, textColor: c.text, fontFamily: 'SF Mono,Consolas,monospace', fontSize: 10 },
        grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: c.border },
        timeScale: { borderColor: c.border, timeVisible: true, secondsVisible: false },
      })
      const cs = chart.addCandlestickSeries({ upColor: '#2ea043', downColor: '#f85149', borderUpColor: '#2ea043', borderDownColor: '#f85149', wickUpColor: '#2ea043', wickDownColor: '#f85149' })
      apiGet(`/api/candles/historical?ticker=${ticker}&date=${btDate}&timeframe=1m`).then(d => {
        if (d.candles?.length) {
          cs.setData(d.candles.map((c: any) => ({ time: Math.floor(new Date(c.ts).getTime() / 1000) as any, open: +c.open, high: +c.high, low: +c.low, close: +c.close })))
          const markers: any[] = []
          trades.filter(t => t.ejecutada && t.ts_entrada).forEach(t => {
            markers.push({ time: Math.floor(new Date(t.ts_entrada).getTime() / 1000) as any, position: 'belowBar', color: '#2ea043', shape: 'arrowUp', text: `BUY $${(+t.precio_entrada).toFixed(0)}` })
            if (t.ts_salida) { markers.push({ time: Math.floor(new Date(t.ts_salida).getTime() / 1000) as any, position: 'aboveBar', color: (+t.pnl) >= 0 ? '#2ea043' : '#f85149', shape: 'arrowDown', text: `${t.motivo_salida} ${(+t.pnl) >= 0 ? '+' : ''}$${(+t.pnl).toFixed(2)}` }) }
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
        capital: { inicial: 100000, posicion_max_pct: g.posicion_max_pct, stop_loss_pct: g.stop_loss, take_profit_pct: g.take_profit, cierre_fin_dia: g.cierre_fin_dia },
      })
      setLogs(res.stdout || '')
      if (res.success && res.backtest) { setResult(res.backtest.metrics); setTrades(res.backtest.trades || []) }
      else { setError(res.stderr || res.error || 'Error') }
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
  const SectionLabel = ({ children }: { children: string }) =>
    <div className="text-[8px] uppercase tracking-widest mt-3 mb-1.5 pt-2" style={{ color: 'var(--dim)', borderTop: '0.5px solid var(--border)' }}>{children}</div>

  const pnl = result?.pnl_total ?? result?.pnl ?? 0
  const nTrades = result?.n_trades ?? result?.total_trades ?? 0
  const winRate = result?.win_rate ?? 0
  const sharpe = result?.sharpe_ratio ?? result?.sharpe ?? 0
  const maxDD = result?.max_drawdown ?? result?.max_drawdown_pct ?? 0

  const GR = ({ k, label, tip, numK, numLabel, numMin, numMax, numStep }: {
    k: string; label: string; tip: string; numK?: string; numLabel?: string; numMin?: number; numMax?: number; numStep?: number
  }) => (
    <Tooltip tip={tip}><div className="flex justify-between items-center py-1" style={{ borderBottom: '0.5px solid var(--border)' }}>
      <span className="text-[10px] flex-1">{label}</span>
      {numK && (<div className="flex items-center gap-1 mr-2">
        <input type="number" value={(g as any)[numK]} min={numMin} max={numMax} step={numStep || 1}
          onChange={e => ug(numK, Number(e.target.value))} className="w-12 text-center text-[10px] font-mono" style={{ padding: '2px' }} />
        {numLabel && <span className="text-[8px]" style={{ color: 'var(--dim)' }}>{numLabel}</span>}</div>)}
      <Toggle on={(g as any)[k]} onChange={v => ug(k, v)} />
    </div></Tooltip>
  )

  const Num = ({ label, tip, k, unit, min, max, step }: { label: string; tip: string; k: string; unit: string; min: number; max: number; step?: number }) => (
    <Tooltip tip={tip}><div className="flex justify-between items-center py-1" style={{ borderBottom: '0.5px solid var(--border)' }}>
      <span className="text-[10px]">{label}</span>
      <div className="flex items-center gap-1">
        <input type="number" value={(g as any)[k]} min={min} max={max} step={step || 1}
          onChange={e => ug(k, Number(e.target.value))} className="w-12 text-center text-[10px] font-mono" style={{ padding: '2px' }} />
        <span className="text-[8px]" style={{ color: 'var(--dim)' }}>{unit}</span></div>
    </div></Tooltip>
  )

  return (
    <div className="p-4">
      {/* ROW 1: Chart + Metrics */}
      <div className="grid gap-3 mb-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 170px' }}>
        <div ref={chartRef} className="rounded" style={{ background: 'var(--surface2)', height: 300, border: '0.5px solid var(--border)' }}>
          {!result && (<div className="flex flex-col items-center justify-center h-full gap-2" style={{ color: 'var(--dim)' }}>
            <span style={{ opacity: 0.3, fontSize: 24 }}>&#9655;</span><span className="text-[12px]">Configura y lanza un backtest</span></div>)}
        </div>
        <div className="space-y-1.5">
          <MetricCard label="P&L" value={result ? `${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}` : '—'} color={result ? (pnl >= 0 ? 'var(--green)' : 'var(--red)') : 'var(--dim)'} tip="Ganancia o pérdida." />
          <MetricCard label="Trades" value={result ? String(nTrades) : '—'} tip="Operaciones." />
          <MetricCard label="Win rate" value={result ? `${winRate.toFixed(1)}%` : '—'} color={result && winRate >= 50 ? 'var(--green)' : undefined} tip="% con beneficio." />
          <MetricCard label="Sharpe" value={result ? sharpe.toFixed(2) : '—'} color={result ? (sharpe >= 1 ? 'var(--green)' : sharpe >= 0 ? undefined : 'var(--red)') : undefined} tip=">1 bueno." />
          <MetricCard label="Drawdown" value={result ? `${maxDD.toFixed(2)}%` : '—'} color="var(--red)" tip="Peor caída." />
        </div>
      </div>

      {/* Trades */}
      {trades.filter(t => t.ejecutada).length > 0 && (
        <Card><CardTitle>Trades ejecutados</CardTitle>
          <div className="space-y-0.5 font-mono text-[10px]" style={{ maxHeight: 130, overflowY: 'auto' }}>
            {trades.filter(t => t.ejecutada).map((t, i) => (
              <div key={i} className="flex justify-between py-1" style={{ borderBottom: '0.5px solid var(--border)', color: (+t.pnl) >= 0 ? 'var(--green)' : 'var(--red)' }}>
                <span>{new Date(t.ts_entrada).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                <span>${(+t.precio_entrada).toFixed(2)} → ${t.precio_salida ? (+t.precio_salida).toFixed(2) : '—'}</span>
                <span>{(+t.pnl) >= 0 ? '+' : ''}${(+t.pnl).toFixed(2)}</span>
                <span className="text-[9px]" style={{ color: 'var(--dim)' }}>{t.motivo_salida}</span>
              </div>))}
          </div></Card>)}
      {trades.filter(t => !t.ejecutada).length > 0 && (
        <Card><CardTitle>Rechazados ({trades.filter(t => !t.ejecutada).length})</CardTitle>
          <div className="font-mono text-[10px]" style={{ maxHeight: 80, overflowY: 'auto' }}>
            {trades.filter(t => !t.ejecutada).slice(0, 15).map((t, i) => (
              <div key={i} className="flex justify-between py-0.5" style={{ color: 'var(--dim)' }}>
                <span>{new Date(t.ts_entrada).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                <span className="text-[9px]" style={{ color: 'var(--amber)' }}>{t.guardrail_motivo || 'rechazado'}</span>
              </div>))}
          </div></Card>)}

      {error && <div className="text-[11px] font-mono p-2 rounded mb-3 overflow-auto max-h-24" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>{error}</div>}
      {logs && !error && <div className="text-[10px] font-mono p-2 rounded mb-3 overflow-auto max-h-24" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
        {logs.split('\n').slice(-8).map((l, i) => <div key={i}>{l}</div>)}</div>}

      {/* ROW 2: Config + Ensemble | Guardrails | History */}
      <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>

        {/* COL 1: Config + Ensemble + Button */}
        <Card>
          <CardTitle>Configuración</CardTitle>
          <div className="mb-2"><Label>Nombre (opcional)</Label>
            <input type="text" value={btName} onChange={e => setBtName(e.target.value)} placeholder="auto" style={{ fontSize: 11 }} /></div>
          <div className="mb-2"><Label>Día del backtest</Label>
            <input type="date" min={dr.min} max={dr.max} value={btDate} onChange={e => setBtDate(e.target.value)} style={{ fontSize: 11 }} /></div>
          <div className="text-[9px] mb-3" style={{ color: 'var(--dim)' }}>Datos: {dr.min || '—'} → {dr.max || '—'}</div>

          <CardTitle>Context tickers</CardTitle>
          <div className="flex flex-wrap gap-1 mb-3">
            {tickers.filter(t => t.ticker !== ticker).map(t => {
              const on = ctxTickers[t.ticker] || false
              return (<label key={t.ticker} className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] cursor-pointer"
                style={{ background: on ? 'var(--blue-bg)' : 'var(--surface2)', border: `0.5px solid ${on ? 'var(--blue)' : 'var(--border)'}`, opacity: t.has_data === false ? 0.4 : 1 }}>
                <input type="checkbox" checked={on} onChange={e => setCtxTickers(p => ({ ...p, [t.ticker]: e.target.checked }))}
                  className="w-[9px] h-[9px]" style={{ accentColor: 'var(--blue)' }} />{t.ticker}</label>)})}
          </div>

          <CardTitle>Ensemble</CardTitle>
          {noModelsForTicker && (
            <div className="text-[9px] px-2 py-1 rounded mb-2" style={{ background: 'var(--amber-bg)', color: 'var(--amber)' }}>
              Sin modelos para {ticker}. Resultados poco fiables.</div>)}
          {models.length === 0 ? <Spinner text="..." /> :
            models.map((m, i) =>
              <div key={m.experiment_name} className="flex justify-between items-center py-0.5"
                style={{ borderBottom: i < models.length - 1 ? '0.5px solid var(--border)' : 'none' }}>
                <div className="flex items-center gap-1">
                  <input type="checkbox" checked={m.checked} onChange={e => setModels(p => p.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))}
                    className="w-[11px] h-[11px]" style={{ accentColor: 'var(--blue)' }} />
                  <span className="text-[10px]">{m.model_name}</span></div>
                <div className="flex items-center gap-0.5">
                  <input type="number" value={m.weight} min={0} max={100}
                    onChange={e => setModels(p => p.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x))}
                    className="w-9 text-center text-[10px] font-mono" style={{ padding: '2px' }} />
                  <span className="text-[8px]" style={{ color: 'var(--dim)' }}>%</span></div>
              </div>)}
          <button onClick={handleRun} disabled={running || models.filter(m => m.checked).length === 0}
            className="w-full mt-3 px-3 py-2 rounded text-[11px] font-medium uppercase tracking-wider text-white disabled:opacity-50"
            style={{ background: 'var(--blue)' }}>{running ? 'Ejecutando...' : 'Lanzar backtest'}</button>
        </Card>

        {/* COL 2: All Guardrails in one card */}
        <Card>
          <CardTitle>Guardrails</CardTitle>
          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            <SectionLabel>Capital y SL/TP</SectionLabel>
            <Num label="Posición máx." tip="% máximo del capital." k="posicion_max_pct" unit="%" min={1} max={100} />
            <Num label="Stop loss" tip="Cierra si cae este %." k="stop_loss" unit="%" min={0.5} max={20} step={0.5} />
            <Num label="Take profit" tip="Cierra si sube este %." k="take_profit" unit="%" min={1} max={30} step={0.5} />
            <Tooltip tip="Cierra todo a las 16:00 ET."><div className="flex justify-between items-center py-1" style={{ borderBottom: '0.5px solid var(--border)' }}>
              <span className="text-[10px]">Cierre fin día</span><Toggle on={g.cierre_fin_dia} onChange={v => ug('cierre_fin_dia', v)} /></div></Tooltip>
            <Num label="Score threshold" tip="Score mínimo ensemble." k="score_threshold" unit="/100" min={0} max={100} />

            <SectionLabel>Indicadores técnicos</SectionLabel>
            <GR k="rsi_activo" label="RSI sobrecompra" tip="Rechaza si RSI > max." numK="rsi_compra_max" numLabel="max" numMin={50} numMax={90} />
            <GR k="macd_activo" label="MACD tendencia" tip="Rechaza si MACD bajista." />
            <GR k="bollinger_activo" label="Bollinger techo" tip="Rechaza si BB% > max." numK="bollinger_compra_max" numLabel="max" numMin={0.5} numMax={1} numStep={0.05} />
            <GR k="atr_activo" label="ATR volatilidad" tip="Rechaza si ATR alto." numK="atr_max_pct" numLabel="%" numMin={0.5} numMax={10} numStep={0.5} />
            <GR k="volumen_activo" label="Volumen mín." tip="Rechaza si poco volumen." numK="volumen_min" numLabel="n" numMin={0.1} numMax={2} numStep={0.1} />
            <GR k="ema_tendencia_activo" label="EMA tendencia" tip="Rechaza si close < EMA 21." />
            <GR k="vwap_spread_activo" label="VWAP spread" tip="Rechaza si lejos del VWAP." numK="vwap_max_spread" numLabel="%" numMin={0.5} numMax={5} numStep={0.5} />

            <SectionLabel>Sentiment y operativa</SectionLabel>
            <GR k="sentiment_activo" label="Sentiment mín." tip="Rechaza si FinBERT negativo." numK="sentiment_min_score" numLabel="s" numMin={-1} numMax={1} numStep={0.1} />
            <GR k="horario_mercado_activo" label="Solo mercado" tip="Solo 9:30-16:00 ET." />
            <GR k="posicion_abierta" label="No si hay posición" tip="Bloquea si posición abierta." />
            <GR k="max_posiciones_activo" label="Max posiciones" tip="Límite simultáneo." numK="max_posiciones_valor" numLabel="n" numMin={1} numMax={10} />
            <GR k="ordenes_diarias_activo" label="Max órdenes/día" tip="Límite diario." numK="ordenes_diarias_valor" numLabel="n" numMin={1} numMax={20} />
            <GR k="score_minimo_activo" label="Score mín. extra" tip="Score absoluto mínimo." numK="score_minimo_valor" numLabel="/100" numMin={0} numMax={100} />
            <GR k="circuit_breaker" label="Circuit breaker" tip="Bloquea si config=false." />
          </div>
        </Card>

        {/* COL 3: History */}
        <Card>
          <CardTitle>Historial</CardTitle>
          {loadingHistory ? <Spinner text="..." /> :
            history.length === 0 ? <div className="text-[10px] py-2" style={{ color: 'var(--dim)' }}>Sin backtests</div> :
              <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                {history.map((h, i) => (
                  <button key={`${h.name}-${i}`} onClick={() => loadHistoricResult(h.name, h.test_start)}
                    className="w-full flex flex-col py-1.5 px-1 rounded text-left hover:opacity-80"
                    style={{ borderBottom: '0.5px solid var(--border)', background: 'transparent', color: 'var(--text)' }}>
                    <span className="font-mono text-[10px]">{h.name}</span>
                    <span className="text-[9px]" style={{ color: 'var(--dim)' }}>{h.test_start} · {new Date(h.created_at).toLocaleDateString()}</span>
                  </button>))}
              </div>}
        </Card>
      </div>
    </div>)
}
