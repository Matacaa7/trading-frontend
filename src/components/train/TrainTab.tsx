'use client'
import { useState, useEffect } from 'react'
import { Card, CardTitle, MetricCard, Tooltip } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

const P: Record<string, Array<{l:string;v:number;mn:number;mx:number;s:number;tip:string}>> = {
  xgboost:[{l:'n_estimators',v:200,mn:10,mx:500,s:10,tip:'Árboles de decisión. Más = más preciso pero más lento.'},{l:'max_depth',v:6,mn:2,mx:15,s:1,tip:'Profundidad. Valores altos memorizan.'},{l:'learning_rate',v:0.1,mn:0.001,mx:1,s:0.01,tip:'Velocidad de aprendizaje. 0.05-0.2 habitual.'},{l:'subsample',v:0.8,mn:0.3,mx:1,s:0.05,tip:'% datos por árbol. <1 evita memorizar.'}],
  random_forest:[{l:'n_estimators',v:200,mn:10,mx:500,s:10,tip:'Árboles en el bosque.'},{l:'max_depth',v:8,mn:2,mx:20,s:1,tip:'Profundidad máxima.'},{l:'min_samples_split',v:2,mn:2,mx:20,s:1,tip:'Mínimo datos para dividir.'}],
  lightgbm:[{l:'n_estimators',v:200,mn:10,mx:500,s:10,tip:'Número de árboles.'},{l:'max_depth',v:6,mn:2,mx:15,s:1,tip:'Profundidad.'},{l:'learning_rate',v:0.1,mn:0.001,mx:1,s:0.01,tip:'Velocidad de aprendizaje.'}],
  lstm:[{l:'hidden_size',v:32,mn:8,mx:256,s:8,tip:'Tamaño memoria.'},{l:'num_layers',v:1,mn:1,mx:4,s:1,tip:'Capas.'},{l:'epochs',v:50,mn:5,mx:200,s:5,tip:'Pasadas sobre datos.'},{l:'dropout',v:0.1,mn:0,mx:0.5,s:0.05,tip:'Regularización.'},{l:'sequence_length',v:10,mn:5,mx:60,s:5,tip:'Velas hacia atrás.'},{l:'batch_size',v:32,mn:8,mx:128,s:8,tip:'Datos por lote.'}],
  gru:[{l:'hidden_size',v:32,mn:8,mx:256,s:8,tip:'Memoria.'},{l:'num_layers',v:1,mn:1,mx:4,s:1,tip:'Capas.'},{l:'epochs',v:50,mn:5,mx:200,s:5,tip:'Pasadas.'},{l:'dropout',v:0.1,mn:0,mx:0.5,s:0.05,tip:'Regularización.'},{l:'sequence_length',v:10,mn:5,mx:60,s:5,tip:'Ventana.'},{l:'batch_size',v:32,mn:8,mx:128,s:8,tip:'Lote.'}],
  transformer:[{l:'d_model',v:32,mn:8,mx:128,s:8,tip:'Dimensión interna.'},{l:'nhead',v:4,mn:1,mx:8,s:1,tip:'Cabezas de atención.'},{l:'num_layers',v:1,mn:1,mx:4,s:1,tip:'Bloques.'},{l:'epochs',v:50,mn:5,mx:200,s:5,tip:'Pasadas.'},{l:'dropout',v:0.1,mn:0,mx:0.5,s:0.05,tip:'Regularización.'},{l:'sequence_length',v:10,mn:5,mx:60,s:5,tip:'Ventana.'},{l:'batch_size',v:32,mn:8,mx:128,s:8,tip:'Lote.'}],
}
const CTX=[{id:'ema_9',label:'EMA 9',d:true},{id:'ema_12',label:'EMA 12',d:true},{id:'ema_21',label:'EMA 21',d:true},{id:'rsi_14',label:'RSI 14',d:true},{id:'macd_line',label:'MACD Line',d:true},{id:'macd_signal',label:'MACD Signal',d:true},{id:'bb_pct',label:'BB %B',d:true},{id:'bb_width',label:'BB Width',d:true},{id:'vwap',label:'VWAP',d:true},{id:'atr_14',label:'ATR 14',d:true},{id:'returns_5',label:'Returns 5',d:true},{id:'volume_norm',label:'Vol. norm.',d:true},{id:'sentiment_score',label:'Sentiment',d:false},{id:'news_count_1h',label:'News count',d:false}]

export default function TrainTab(){
  const[model,setModel]=useState('xgboost')
  const[tf,setTf]=useState('1m')
  const[ts,setTs]=useState('2026-04-10')
  const[te,setTe]=useState('2026-04-15')
  const[vs,setVs]=useState('2026-04-16')
  const[ve,setVe]=useState('2026-04-17')
  const[ctx,setCtx]=useState('YPF, UNG, BBAR, GGAL')
  const[cm,setCm]=useState<Record<string,boolean>>(Object.fromEntries(CTX.map(m=>[m.id,m.d])))
  const[params,setParams]=useState<Record<string,number>>({})
  const[training,setTraining]=useState(false)
  const[logs,setLogs]=useState('')
  const[result,setResult]=useState<any>(null)
  const[error,setError]=useState('')
  const[dr,setDr]=useState({min:'2026-04-10',max:'2026-04-24'})

  useEffect(()=>{setParams(Object.fromEntries(P[model].map(p=>[p.l,p.v])))},[model])
  useEffect(()=>{
    apiGet('/api/data-range').then(d=>{if(d.min)setDr({min:d.min,max:d.max})}).catch(()=>{})
    apiGet('/api/models').then(d=>{if(d.models?.[0]?.metrics_summary){const m=d.models[0];setResult({experiment:m.experiment_name,version:m.version,...m.metrics_summary,duration:m.training_duration||0})}}).catch(()=>{})
  },[])

  const handleTrain=async()=>{
    setTraining(true);setError('');setLogs('Iniciando...')
    try{
      const res=await apiPost('/api/train',{model,ticker:'AAPL',timeframe:tf,train_start:ts,train_end:te,test_start:vs,test_end:ve,context_tickers:ctx.split(',').map(t=>t.trim()).filter(Boolean),columns:CTX.filter(m=>cm[m.id]).map(m=>m.id),params})
      setLogs(res.stdout||'')
      if(res.success&&res.metrics){const m=res.metrics;setResult({experiment:m.experiment_name,version:m.version,...m.metrics_summary,duration:m.training_duration||res.duration})}
      else if(!res.success)setError(res.stderr||res.error||'Error')
    }catch(e:any){setError(e.message)}finally{setTraining(false)}
  }

  const Label=({children}:{children:string})=><label className="block text-[9px] uppercase tracking-wider mb-1" style={{color:'var(--dim)'}}>{children}</label>

  return(
    <div className="p-4 space-y-0">
      <Card><CardTitle>Configuración del experimento</CardTitle>
        <div className="flex gap-2.5 mb-2.5">
          <div className="flex-1"><Label>Modelo</Label><select value={model} onChange={e=>setModel(e.target.value)}>{[['xgboost','XGBoost'],['random_forest','Random Forest'],['lightgbm','LightGBM'],['lstm','LSTM'],['gru','GRU'],['transformer','Transformer']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
          <div className="flex-1"><Label>Ticker</Label><select disabled><option>AAPL</option></select></div>
          <div className="flex-1"><Label>Timeframe</Label><select value={tf} onChange={e=>setTf(e.target.value)}><option value="1m">1 min</option><option value="5m">5 min</option><option value="15m">15 min</option></select></div>
        </div>
        <div className="flex gap-2.5 mb-2.5">
          {[{l:'Train desde',v:ts,s:setTs,t:'Inicio entrenamiento.'},{l:'Train hasta',v:te,s:setTe,t:'Fin entrenamiento.'},{l:'Test desde',v:vs,s:setVs,t:'Inicio validación.'},{l:'Test hasta',v:ve,s:setVe,t:'Fin validación.'}].map(f=>
            <Tooltip key={f.l} tip={f.t}><div className="flex-1"><Label>{f.l}</Label><input type="date" min={dr.min} max={dr.max} value={f.v} onChange={e=>f.s(e.target.value)}/></div></Tooltip>)}
        </div>
        <div><Label>Context tickers</Label><input type="text" value={ctx} onChange={e=>setCtx(e.target.value)} placeholder="Separados por coma"/></div>
      </Card>

      <Card><CardTitle>Context metrics</CardTitle>
        <div className="flex flex-wrap gap-1.5">{CTX.map(m=>
          <label key={m.id} className="flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer" style={{background:cm[m.id]?'var(--blue-bg)':'var(--surface2)',border:`0.5px solid ${cm[m.id]?'var(--blue)':'var(--border)'}`}}>
            <input type="checkbox" checked={cm[m.id]} onChange={e=>setCm(p=>({...p,[m.id]:e.target.checked}))} className="w-[11px] h-[11px]" style={{accentColor:'var(--blue)'}}/>{m.label}</label>)}</div>
      </Card>

      <Card><CardTitle>Hiperparámetros</CardTitle>
        <div className="grid grid-cols-2 gap-2">{P[model].map(p=>
          <Tooltip key={p.l} tip={p.tip}><div><Label>{p.l}</Label>
            <input type="number" value={params[p.l]??p.v} min={p.mn} max={p.mx} step={p.s} onChange={e=>{let v=Math.max(p.mn,Math.min(p.mx,Number(e.target.value)));setParams(pr=>({...pr,[p.l]:v}))}}/>
            <div className="flex justify-between text-[8px] mt-0.5 font-mono" style={{color:'var(--dim)'}}><span>min:{p.mn}</span><span>max:{p.mx}</span></div></div></Tooltip>)}</div>
      </Card>

      <div className="mb-3 flex items-center gap-3">
        <button onClick={handleTrain} disabled={training} className="px-5 py-2 rounded text-[11px] font-medium uppercase tracking-wider text-white disabled:opacity-50" style={{background:'var(--blue)'}}>{training?'Entrenando...':'Entrenar modelo'}</button>
        {training&&<span className="text-[11px] animate-pulse" style={{color:'var(--muted)'}}>Puede tardar hasta 2 min...</span>}</div>

      {error&&<Card><div className="text-[11px] font-mono p-2 rounded overflow-auto max-h-32" style={{background:'var(--red-bg)',color:'var(--red)'}}>{error}</div></Card>}
      {logs&&!error&&<Card><CardTitle>Log</CardTitle><div className="text-[10px] font-mono p-2 rounded overflow-auto max-h-40" style={{background:'var(--surface2)',color:'var(--muted)'}}>{logs.split('\n').slice(-15).map((l,i)=><div key={i}>{l}</div>)}</div></Card>}
      {result&&<Card><CardTitle>Resultado — {result.experiment} v{result.version}</CardTitle>
        <div className="grid grid-cols-3 gap-2">
          <MetricCard label="Accuracy" value={`${((result.accuracy||0)*100).toFixed(1)}%`} tip="Porcentaje de predicciones correctas."/>
          <MetricCard label="F1" value={(result.f1||0).toFixed(3)} tip="Equilibrio precisión/cobertura."/>
          <MetricCard label="AUC" value={(result.roc_auc||0).toFixed(3)} color="var(--blue)" tip="Distinguir subidas de bajadas. >0.7 útil."/>
          <MetricCard label="Precision" value={`${((result.precision||0)*100).toFixed(1)}%`} tip="Cuando dice 'sube', acierta este %."/>
          <MetricCard label="Recall" value={`${((result.recall||0)*100).toFixed(1)}%`} tip="De subidas reales, detectó este %."/>
          <MetricCard label="Tiempo" value={`${(result.duration||0).toFixed(1)}s`} color="var(--amber)" tip="Duración del entrenamiento."/>
        </div></Card>}
    </div>)
}
