'use client'
import { useState, useEffect } from 'react'
import { Card, CardTitle, MetricCard, Toggle, Tooltip } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

export default function BacktestTab(){
  const[ds,setDs]=useState('2026-04-21')
  const[de,setDe]=useState('2026-04-24')
  const[dr,setDr]=useState({min:'2026-04-10',max:'2026-04-24'})
  const[g,setG]=useState({score_threshold:50,stop_loss:5,take_profit:10,posicion_abierta:true,cierre_fin_dia:true,solo_mercado:true,circuit_breaker:true})
  const[models,setModels]=useState<any[]>([])
  const[result,setResult]=useState<any>(null)
  const[trades,setTrades]=useState<any[]>([])
  const[running,setRunning]=useState(false)
  const[error,setError]=useState('')
  const[logs,setLogs]=useState('')

  useEffect(()=>{
    apiGet('/api/data-range').then(d=>{if(d.min)setDr({min:d.min,max:d.max})}).catch(()=>{})
    apiGet('/api/models').then(d=>{
      if(d.models){
        const w:Record<string,number>={xgboost:20,rf:20,lgbm:20,lstm:15,gru:15,transformer:10}
        setModels(d.models.map((m:any)=>({...m,checked:true,weight:Object.entries(w).find(([k])=>m.experiment_name.includes(k))?.[1]||15})))
      }
    }).catch(()=>{})
  },[])

  const handleRun=async()=>{
    setRunning(true);setError('');setLogs('Lanzando backtest...')
    try{
      const res=await apiPost('/api/backtest',{
        name:'backtest_from_ui',tickers:['AAPL'],context_tickers:['YPF','UNG','BBAR','GGAL'],
        test_start:ds,test_end:de,timeframe:'1m',
        modelos:models.filter(m=>m.checked).map(m=>({experiment_name:m.experiment_name,activo:true,peso:m.weight/100})),
        guardrails:g,capital:{inicial:100000,posicion_max_pct:10,stop_loss_pct:g.stop_loss,take_profit_pct:g.take_profit,cierre_fin_dia:g.cierre_fin_dia}
      })
      setLogs(res.stdout||'')
      if(res.success&&res.backtest){
        setResult(res.backtest.metrics)
        setTrades(res.backtest.trades||[])
      }else setError(res.stderr||res.error||'Error')
    }catch(e:any){setError(e.message)}finally{setRunning(false)}
  }

  const ug=(k:string,v:any)=>setG(p=>({...p,[k]:v}))
  const Label=({children}:{children:string})=><label className="block text-[9px] uppercase tracking-wider mb-1" style={{color:'var(--dim)'}}>{children}</label>

  return(
    <div className="p-4 space-y-0">
      <div className="grid gap-3" style={{gridTemplateColumns:'minmax(0,1fr) 190px'}}>
        <div className="rounded mb-3 flex items-center justify-center" style={{background:'var(--surface2)',height:260}}>
          {!result?<div className="flex flex-col items-center gap-2" style={{color:'var(--dim)'}}><span style={{opacity:0.3,fontSize:24}}>&#9655;</span><span className="text-[12px]">Configura y lanza un backtest</span></div>
          :<div className="p-4 text-[11px] space-y-1" style={{color:'var(--muted)'}}>
            <div>Trades ejecutados: {trades.filter(t=>t.ejecutada).length}</div>
            <div>Trades rechazados: {trades.filter(t=>!t.ejecutada).length}</div>
            {trades.filter(t=>t.ejecutada).map((t,i)=><div key={i} style={{color:t.pnl>=0?'var(--green)':'var(--red)'}}>
              {new Date(t.ts_entrada).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false})} → ${t.precio_entrada?.toFixed(2)} → ${t.precio_salida?.toFixed(2)} ({t.pnl>=0?'+':''}${t.pnl?.toFixed(2)}) {t.motivo_salida}
            </div>)}
          </div>}
        </div>
        <div className="space-y-2">
          <MetricCard label="P&L" value={result?`$${(result.pnl||0).toFixed(2)}`:'—'} color={result?(result.pnl>=0?'var(--green)':'var(--red)'):'var(--dim)'} tip="Ganancia o pérdida total."/>
          <MetricCard label="Trades" value={result?String(result.total_trades||0):'—'} tip="Operaciones ejecutadas."/>
          <MetricCard label="Win rate" value={result?`${(result.win_rate||0).toFixed(1)}%`:'—'} color={result&&result.win_rate>=50?'var(--green)':undefined} tip="% operaciones con beneficio."/>
          <MetricCard label="Sharpe" value={result?String((result.sharpe||0).toFixed(2)):'—'} color={result?(result.sharpe>=1?'var(--green)':result.sharpe>=0?undefined:'var(--red)'):undefined} tip="Rentabilidad ajustada al riesgo. >1 bueno, >2 excelente."/>
          <MetricCard label="Drawdown" value={result?`${(result.max_drawdown_pct||0).toFixed(2)}%`:'—'} color="var(--red)" tip="Peor caída desde un pico."/>
        </div>
      </div>

      <Card><CardTitle>Periodo</CardTitle>
        <div className="flex gap-2.5">
          <Tooltip tip="Primer día de simulación."><div className="flex-1"><Label>Desde</Label><input type="date" min={dr.min} max={dr.max} value={ds} onChange={e=>setDs(e.target.value)}/></div></Tooltip>
          <Tooltip tip="Último día."><div className="flex-1"><Label>Hasta</Label><input type="date" min={dr.min} max={dr.max} value={de} onChange={e=>setDe(e.target.value)}/></div></Tooltip>
        </div>
      </Card>

      <Card><CardTitle>Guardrails — protecciones</CardTitle>
        {[
          {k:'score_threshold',l:'Score threshold',tip:'Puntuación mínima para operar.',type:'num',mn:0,mx:100,unit:'/100'},
          {k:'stop_loss',l:'Stop loss',tip:'Si cae este %, se cierra para limitar pérdidas.',type:'num',mn:0.5,mx:20,s:0.5,unit:'%'},
          {k:'take_profit',l:'Take profit',tip:'Si sube este %, se cierra para asegurar ganancia.',type:'num',mn:1,mx:30,s:0.5,unit:'%'},
          {k:'posicion_abierta',l:'Posición abierta',tip:'No abre nueva op. si hay una abierta.',type:'toggle'},
          {k:'cierre_fin_dia',l:'Cierre fin de día',tip:'Cierra todo antes de fin de sesión.',type:'toggle'},
          {k:'solo_mercado',l:'Solo horario mercado',tip:'Solo opera 9:30-16:00 ET.',type:'toggle'},
          {k:'circuit_breaker',l:'Circuit breaker',tip:'Emergencia: detiene todo el trading.',type:'toggle'},
        ].map((gr,i,a)=>
          <Tooltip key={gr.k} tip={gr.tip}>
            <div className="flex justify-between items-center py-1.5" style={{borderBottom:i<a.length-1?'0.5px solid rgba(48,54,61,0.5)':'none'}}>
              <span className="text-[11px]">{gr.l}</span>
              {gr.type==='num'?
                <div className="flex items-center gap-1.5"><input type="number" value={(g as any)[gr.k]} min={gr.mn} max={gr.mx} step={gr.s||1} onChange={e=>ug(gr.k,Number(e.target.value))} className="w-11 text-center text-[11px] font-mono" style={{padding:'4px'}}/><span className="text-[10px]" style={{color:'var(--dim)'}}>{gr.unit}</span></div>
                :<Toggle on={(g as any)[gr.k]} onChange={v=>ug(gr.k,v)}/>}
            </div>
          </Tooltip>)}
      </Card>

      <Card><CardTitle>Ensemble — mix de modelos</CardTitle>
        {models.map((m,i)=>
          <div key={m.experiment_name} className="flex justify-between items-center py-1.5" style={{borderBottom:i<models.length-1?'0.5px solid rgba(48,54,61,0.5)':'none'}}>
            <div className="flex items-center gap-1.5">
              <input type="checkbox" checked={m.checked} onChange={e=>setModels(p=>p.map((x,j)=>j===i?{...x,checked:e.target.checked}:x))} className="w-[13px] h-[13px]" style={{accentColor:'var(--blue)'}}/>
              <span className="text-[11px]">{m.experiment_name.replace('aapl_','').replace('_1m_v1','')}</span>
              <span className="text-[9px]" style={{color:'var(--dim)'}}>v{m.version}</span>
            </div>
            <div className="flex items-center gap-1"><input type="number" value={m.weight} min={0} max={100} onChange={e=>setModels(p=>p.map((x,j)=>j===i?{...x,weight:Number(e.target.value)}:x))} className="w-11 text-center text-[11px] font-mono" style={{padding:'4px'}}/><span className="text-[10px]" style={{color:'var(--dim)'}}>%</span></div>
          </div>)}
        <div className="mt-3">
          <button onClick={handleRun} disabled={running} className="px-5 py-2 rounded text-[11px] font-medium uppercase tracking-wider text-white disabled:opacity-50" style={{background:'var(--blue)'}}>{running?'Ejecutando...':'Lanzar backtest'}</button>
        </div>
      </Card>

      {error&&<Card><div className="text-[11px] font-mono p-2 rounded overflow-auto max-h-32" style={{background:'var(--red-bg)',color:'var(--red)'}}>{error}</div></Card>}
      {logs&&!error&&<Card><CardTitle>Log</CardTitle><div className="text-[10px] font-mono p-2 rounded overflow-auto max-h-32" style={{background:'var(--surface2)',color:'var(--muted)'}}>{logs.split('\n').slice(-10).map((l,i)=><div key={i}>{l}</div>)}</div></Card>}
    </div>)
}
