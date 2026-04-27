'use client'
import { useState, useEffect } from 'react'
import { Card, CardTitle, MetricCard, Tooltip, Spinner } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'
import { PieChart, Pie, Cell, ResponsiveContainer, Legend } from 'recharts'

const P: Record<string, Array<{ l: string; v: number; mn: number; mx: number; s: number; tip: string }>> = {
  xgboost: [{ l: 'n_estimators', v: 200, mn: 10, mx: 500, s: 10, tip: 'Árboles de decisión.' }, { l: 'max_depth', v: 6, mn: 2, mx: 15, s: 1, tip: 'Profundidad.' }, { l: 'learning_rate', v: 0.1, mn: 0.001, mx: 1, s: 0.01, tip: 'Velocidad de aprendizaje.' }, { l: 'subsample', v: 0.8, mn: 0.3, mx: 1, s: 0.05, tip: '% datos por árbol.' }],
  random_forest: [{ l: 'n_estimators', v: 200, mn: 10, mx: 500, s: 10, tip: 'Árboles en el bosque.' }, { l: 'max_depth', v: 8, mn: 2, mx: 20, s: 1, tip: 'Profundidad máxima.' }, { l: 'min_samples_split', v: 2, mn: 2, mx: 20, s: 1, tip: 'Mínimo datos para dividir.' }],
  lightgbm: [{ l: 'n_estimators', v: 200, mn: 10, mx: 500, s: 10, tip: 'Número de árboles.' }, { l: 'max_depth', v: 6, mn: 2, mx: 15, s: 1, tip: 'Profundidad.' }, { l: 'learning_rate', v: 0.1, mn: 0.001, mx: 1, s: 0.01, tip: 'Velocidad de aprendizaje.' }],
  lstm: [{ l: 'hidden_size', v: 32, mn: 8, mx: 256, s: 8, tip: 'Tamaño memoria.' }, { l: 'num_layers', v: 1, mn: 1, mx: 4, s: 1, tip: 'Capas.' }, { l: 'epochs', v: 50, mn: 5, mx: 200, s: 5, tip: 'Pasadas.' }, { l: 'dropout', v: 0.1, mn: 0, mx: 0.5, s: 0.05, tip: 'Regularización.' }, { l: 'sequence_length', v: 10, mn: 5, mx: 60, s: 5, tip: 'Velas hacia atrás.' }, { l: 'batch_size', v: 32, mn: 8, mx: 128, s: 8, tip: 'Datos por lote.' }],
  gru: [{ l: 'hidden_size', v: 32, mn: 8, mx: 256, s: 8, tip: 'Memoria.' }, { l: 'num_layers', v: 1, mn: 1, mx: 4, s: 1, tip: 'Capas.' }, { l: 'epochs', v: 50, mn: 5, mx: 200, s: 5, tip: 'Pasadas.' }, { l: 'dropout', v: 0.1, mn: 0, mx: 0.5, s: 0.05, tip: 'Regularización.' }, { l: 'sequence_length', v: 10, mn: 5, mx: 60, s: 5, tip: 'Ventana.' }, { l: 'batch_size', v: 32, mn: 8, mx: 128, s: 8, tip: 'Lote.' }],
  transformer: [{ l: 'd_model', v: 32, mn: 8, mx: 128, s: 8, tip: 'Dimensión interna.' }, { l: 'nhead', v: 4, mn: 1, mx: 8, s: 1, tip: 'Cabezas de atención.' }, { l: 'num_layers', v: 1, mn: 1, mx: 4, s: 1, tip: 'Bloques.' }, { l: 'epochs', v: 50, mn: 5, mx: 200, s: 5, tip: 'Pasadas.' }, { l: 'dropout', v: 0.1, mn: 0, mx: 0.5, s: 0.05, tip: 'Regularización.' }, { l: 'sequence_length', v: 10, mn: 5, mx: 60, s: 5, tip: 'Ventana.' }, { l: 'batch_size', v: 32, mn: 8, mx: 128, s: 8, tip: 'Lote.' }],
}

const FEATURES = [
  { id: 'ema_9', label: 'EMA 9', d: true }, { id: 'ema_12', label: 'EMA 12', d: true },
  { id: 'ema_21', label: 'EMA 21', d: true }, { id: 'rsi_14', label: 'RSI 14', d: true },
  { id: 'macd_line', label: 'MACD Line', d: true }, { id: 'macd_signal', label: 'MACD Signal', d: true },
  { id: 'bb_pct', label: 'BB %B', d: true }, { id: 'bb_width', label: 'BB Width', d: true },
  { id: 'vwap', label: 'VWAP', d: true }, { id: 'atr_14', label: 'ATR 14', d: true },
  { id: 'returns_5', label: 'Returns 5', d: true }, { id: 'volume_norm', label: 'Vol. norm.', d: true },
  { id: 'sentiment_score', label: 'Sentiment', d: false }, { id: 'news_count_1h', label: 'News 1h', d: false },
]

interface Props { ticker: string; tickers: { ticker: string; name: string; has_data?: boolean }[]; onTickerChange: (t: string) => void; dark: boolean }

export default function TrainTab({ ticker, tickers, onTickerChange, dark }: Props) {
  const [model, setModel] = useState('xgboost')
  const [tf, setTf] = useState('1m')
  const [expName, setExpName] = useState('')
  const [ts, setTs] = useState('2026-04-10')
  const [te, setTe] = useState('2026-04-15')
  const [vs, setVs] = useState('2026-04-16')
  const [ve, setVe] = useState('2026-04-17')
  const [ctxTickers, setCtxTickers] = useState<Record<string, boolean>>({})
  const [features, setFeatures] = useState<Record<string, boolean>>(Object.fromEntries(FEATURES.map(m => [m.id, m.d])))
  const [params, setParams] = useState<Record<string, number>>({})
  const [training, setTraining] = useState(false)
  const [logs, setLogs] = useState('')
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const [dr, setDr] = useState({ min: '', max: '' })
  const [allModels, setAllModels] = useState<any[]>([])
  const [loadingModels, setLoadingModels] = useState(true)

  useEffect(() => { setParams(Object.fromEntries(P[model].map(p => [p.l, p.v]))) }, [model])

  useEffect(() => {
    const t = tickers.find(t => t.ticker === ticker)
    if (t && t.has_data === false) { setDr({ min: '', max: '' }); return }
    apiGet(`/api/data-range?ticker=${ticker}&timeframe=${tf}`)
      .then(d => { if (d.min) { setDr({ min: d.min, max: d.max }) } else { setDr({ min: '', max: '' }) } })
      .catch(() => setDr({ min: '', max: '' }))
  }, [ticker, tf, tickers])

  useEffect(() => {
    setLoadingModels(true)
    apiGet('/api/models/all').then(d => setAllModels(d.models || [])).catch(() => {}).finally(() => setLoadingModels(false))
  }, [result])

  useEffect(() => {
    if (tickers.length > 0) {
      const defaults: Record<string, boolean> = {}
      tickers.forEach(t => { defaults[t.ticker] = ['YPF', 'UNG', 'BBAR', 'GGAL'].includes(t.ticker) })
      setCtxTickers(defaults)
    }
  }, [tickers])

  const selectedHasData = tickers.find(t => t.ticker === ticker)?.has_data !== false

  const handleTrain = async () => {
    setTraining(true); setError(''); setLogs('Iniciando entrenamiento...'); setResult(null)
    const ctx = Object.entries(ctxTickers).filter(([, v]) => v).map(([k]) => k).filter(t => t !== ticker)
    try {
      const res = await apiPost('/api/train', {
        model, ticker, timeframe: tf, train_start: ts, train_end: te, test_start: vs, test_end: ve,
        context_tickers: ctx, columns: FEATURES.filter(f => features[f.id]).map(f => f.id),
        params, experiment_name: expName,
      })
      setLogs(res.stdout || '')
      if (res.success && res.metrics) {
        const m = res.metrics
        const ms = typeof m.metrics_summary === 'string' ? JSON.parse(m.metrics_summary) : (m.metrics_summary || {})
        setResult({ experiment: m.experiment_name || res.experiment_name, version: m.version, ...ms, duration: ms.training_duration_s || m.training_duration || res.duration || 0 })
      } else if (!res.success) { setError(res.stderr || res.error || 'Error desconocido') }
    } catch (e: any) { setError(e.message) } finally { setTraining(false) }
  }

  const Label = ({ children }: { children: string }) =>
    <label className="block text-[9px] uppercase tracking-wider mb-1" style={{ color: 'var(--dim)' }}>{children}</label>

  const parseMetrics = (m: any) => {
    if (!m?.metrics_summary) return {}
    return typeof m.metrics_summary === 'string' ? JSON.parse(m.metrics_summary) : m.metrics_summary
  }

  const pieData = result ? [
    { name: 'Aciertos', value: Math.round((result.accuracy || 0) * 100) },
    { name: 'Errores', value: Math.round((1 - (result.accuracy || 0)) * 100) },
  ] : []
  const PIE_COLORS = ['#2ea043', '#f85149']

  return (
    <div className="p-4 space-y-0">
      <Card><CardTitle>Configuración del experimento</CardTitle>
        <div className="flex gap-2.5 mb-2.5">
          <div className="flex-1"><Label>Modelo</Label>
            <select value={model} onChange={e => setModel(e.target.value)}>
              {[['xgboost', 'XGBoost'], ['random_forest', 'Random Forest'], ['lightgbm', 'LightGBM'], ['lstm', 'LSTM'], ['gru', 'GRU'], ['transformer', 'Transformer']].map(([v, l]) =>
                <option key={v} value={v}>{l}</option>)}
            </select></div>
          <div className="flex-1"><Label>Ticker</Label>
            <select value={ticker} onChange={e => onTickerChange(e.target.value)}>
              {tickers.map(t => (<option key={t.ticker} value={t.ticker}>{t.ticker} — {t.name}{t.has_data === false ? ' (sin datos)' : ''}</option>))}
            </select></div>
          <div className="flex-1"><Label>Timeframe</Label>
            <select value={tf} onChange={e => setTf(e.target.value)}>
              <option value="1m">1 min</option><option value="5m">5 min</option><option value="15m">15 min</option>
            </select></div>
        </div>
        {!selectedHasData && (
          <div className="text-[11px] px-3 py-2 rounded mb-2.5" style={{ background: 'var(--amber-bg)', color: 'var(--amber)' }}>
            {ticker} no tiene datos ingestados. Ejecuta primero la ingesta histórica.</div>)}
        <div className="mb-2.5"><Label>Nombre del experimento (opcional)</Label>
          <input type="text" value={expName} onChange={e => setExpName(e.target.value)} placeholder={`${ticker.toLowerCase()}_${model}_${tf}_v1 (auto)`} /></div>
        <div className="flex gap-2.5 mb-2.5">
          {[{ l: 'Train desde', v: ts, s: setTs, t: 'Inicio entrenamiento.' }, { l: 'Train hasta', v: te, s: setTe, t: 'Fin entrenamiento.' }, { l: 'Test desde', v: vs, s: setVs, t: 'Inicio validación.' }, { l: 'Test hasta', v: ve, s: setVe, t: 'Fin validación.' }].map(f =>
            <Tooltip key={f.l} tip={f.t}><div className="flex-1"><Label>{f.l}</Label>
              <input type="date" min={dr.min} max={dr.max} value={f.v} onChange={e => f.s(e.target.value)} /></div></Tooltip>)}
        </div>
        {dr.min && <div className="text-[10px]" style={{ color: 'var(--dim)' }}>Datos disponibles: {dr.min} → {dr.max}</div>}
      </Card>

      <Card><CardTitle>Context tickers</CardTitle>
        <div className="flex flex-wrap gap-1.5">
          {tickers.filter(t => t.ticker !== ticker).map(t => {
            const on = ctxTickers[t.ticker] || false
            return (<label key={t.ticker} className="flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer"
              style={{ background: on ? 'var(--blue-bg)' : 'var(--surface2)', border: `0.5px solid ${on ? 'var(--blue)' : 'var(--border)'}`, opacity: t.has_data === false ? 0.4 : 1 }}>
              <input type="checkbox" checked={on} onChange={e => setCtxTickers(p => ({ ...p, [t.ticker]: e.target.checked }))}
                className="w-[11px] h-[11px]" style={{ accentColor: 'var(--blue)' }} />{t.ticker}{t.has_data === false ? ' ⚠' : ''}</label>)})}
        </div></Card>

      <Card><CardTitle>Features del modelo</CardTitle>
        <div className="flex flex-wrap gap-1.5">{FEATURES.map(f =>
          <label key={f.id} className="flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer"
            style={{ background: features[f.id] ? 'var(--blue-bg)' : 'var(--surface2)', border: `0.5px solid ${features[f.id] ? 'var(--blue)' : 'var(--border)'}` }}>
            <input type="checkbox" checked={features[f.id]} onChange={e => setFeatures(p => ({ ...p, [f.id]: e.target.checked }))}
              className="w-[11px] h-[11px]" style={{ accentColor: 'var(--blue)' }} />{f.label}</label>)}</div></Card>

      <Card><CardTitle>Hiperparámetros</CardTitle>
        <div className="grid grid-cols-2 gap-2">{P[model].map(p =>
          <Tooltip key={p.l} tip={p.tip}><div><Label>{p.l}</Label>
            <input type="number" value={params[p.l] ?? p.v} min={p.mn} max={p.mx} step={p.s}
              onChange={e => { const v = Math.max(p.mn, Math.min(p.mx, Number(e.target.value))); setParams(pr => ({ ...pr, [p.l]: v })) }} />
          </div></Tooltip>)}</div></Card>

      <div className="mb-3 flex items-center gap-3">
        <button onClick={handleTrain} disabled={training || !selectedHasData}
          className="px-5 py-2 rounded text-[11px] font-medium uppercase tracking-wider text-white disabled:opacity-50"
          style={{ background: 'var(--blue)' }}>{training ? 'Entrenando...' : 'Entrenar modelo'}</button>
        {training && <span className="text-[11px] animate-pulse" style={{ color: 'var(--muted)' }}>Puede tardar hasta 2 min...</span>}
      </div>

      {error && <Card><div className="text-[11px] font-mono p-2 rounded overflow-auto max-h-32" style={{ background: 'var(--red-bg)', color: 'var(--red)' }}>{error}</div></Card>}
      {logs && !error && <Card><CardTitle>Log</CardTitle><div className="text-[10px] font-mono p-2 rounded overflow-auto max-h-40" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
        {logs.split('\n').slice(-15).map((l, i) => <div key={i}>{l}</div>)}</div></Card>}

      {/* Resultado con pie chart */}
      {result && <Card><CardTitle>Resultado — {result.experiment} v{result.version}</CardTitle>
        <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 160px' }}>
          <div className="grid grid-cols-3 gap-2">
            <MetricCard label="Accuracy" value={`${((result.accuracy || 0) * 100).toFixed(1)}%`} tip="Predicciones correctas." />
            <MetricCard label="F1" value={(result.f1 || 0).toFixed(3)} tip="Equilibrio precisión/cobertura." />
            <MetricCard label="AUC" value={(result.roc_auc || 0).toFixed(3)} color="var(--blue)" tip=">0.7 útil." />
            <MetricCard label="Precision" value={`${((result.precision || 0) * 100).toFixed(1)}%`} tip="Cuando dice sube, acierta este %." />
            <MetricCard label="Recall" value={`${((result.recall || 0) * 100).toFixed(1)}%`} tip="De subidas reales, detectó este %." />
            <MetricCard label="Tiempo" value={`${(result.duration || 0).toFixed(1)}s`} color="var(--amber)" tip="Duración del entrenamiento." />
          </div>
          <div style={{ height: 140 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={55} paddingAngle={3} dataKey="value">
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                </Pie>
                <Legend wrapperStyle={{ fontSize: 10, color: 'var(--muted)' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>}

      <Card><CardTitle>Modelos entrenados</CardTitle>
        {loadingModels ? <Spinner text="Cargando modelos..." /> :
          allModels.length === 0 ? <div className="text-[11px] py-2" style={{ color: 'var(--dim)' }}>No hay modelos entrenados</div> :
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead><tr style={{ color: 'var(--dim)', borderBottom: '0.5px solid var(--border)' }}>
                  <th className="text-left py-1.5 font-medium">Experimento</th>
                  <th className="text-left py-1.5 font-medium">Modelo</th>
                  <th className="text-center py-1.5 font-medium">Ticker</th>
                  <th className="text-center py-1.5 font-medium">v</th>
                  <th className="text-center py-1.5 font-medium">Acc</th>
                  <th className="text-center py-1.5 font-medium">F1</th>
                  <th className="text-center py-1.5 font-medium">AUC</th>
                  <th className="text-center py-1.5 font-medium">Estado</th>
                </tr></thead>
                <tbody>{allModels.slice(0, 20).map((m, i) => {
                  const ms = parseMetrics(m)
                  return (
                    <tr key={`${m.experiment_name}-${m.version}-${i}`} style={{ borderBottom: '0.5px solid var(--border)', opacity: m.is_active ? 1 : 0.5 }}>
                      <td className="py-1.5 font-mono">{m.experiment_name}</td>
                      <td className="py-1.5">{m.model_name}</td>
                      <td className="py-1.5 text-center">{m.ticker || '—'}</td>
                      <td className="py-1.5 text-center">v{m.version}</td>
                      <td className="py-1.5 text-center font-mono">{ms.accuracy ? (ms.accuracy * 100).toFixed(1) + '%' : '—'}</td>
                      <td className="py-1.5 text-center font-mono">{ms.f1 ? ms.f1.toFixed(3) : '—'}</td>
                      <td className="py-1.5 text-center font-mono" style={{ color: ms.roc_auc > 0.7 ? 'var(--blue)' : undefined }}>{ms.roc_auc ? ms.roc_auc.toFixed(3) : '—'}</td>
                      <td className="py-1.5 text-center">
                        <span className="text-[9px] px-1.5 py-0.5 rounded" style={{ background: m.is_active ? 'var(--green-bg)' : 'var(--surface2)', color: m.is_active ? 'var(--green)' : 'var(--dim)' }}>
                          {m.is_active ? 'activo' : 'inactivo'}</span></td>
                    </tr>)
                })}</tbody>
              </table></div>}
      </Card>
    </div>)
}
