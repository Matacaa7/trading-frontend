'use client'
import { useState, useEffect, useRef } from 'react'
import { Card, CardTitle, MetricCard, Tag } from '@/components/ui'
import { apiGet, apiPost } from '@/lib/api'

export default function RealtimeTab(){
  const[signals,setSignals]=useState<any[]>([])
  const[decisions,setDecisions]=useState<any[]>([])
  const[trades,setTrades]=useState<any[]>([])
  const[liveStatus,setLiveStatus]=useState<any>({running:false})
  const[portfolio,setPortfolio]=useState({total:101479,exposed:0})
  const chartRef=useRef<HTMLDivElement>(null)
  const chartInstance=useRef<any>(null)

  const loadData=async()=>{
    try{
      const[sig,dec,trd,status]=await Promise.all([
        apiGet('/api/signals/latest'),
        apiGet('/api/decisions/today'),
        apiGet('/api/trades'),
        apiGet('/api/live/status'),
      ])
      if(sig.signals)setSignals(sig.signals)
      if(dec.decisions)setDecisions(dec.decisions)
      if(trd.trades)setTrades(trd.trades)
      setLiveStatus(status)
    }catch(e){}
  }

  useEffect(()=>{loadData();const id=setInterval(loadData,30000);return()=>clearInterval(id)},[])

  useEffect(()=>{
    if(!chartRef.current||typeof window==='undefined')return
    import('lightweight-charts').then(({createChart})=>{
      if(chartInstance.current)return
      const chart=createChart(chartRef.current!,{
        width:chartRef.current!.clientWidth,height:260,
        layout:{background:{color:'transparent'},textColor:'#8b949e',fontFamily:'SF Mono,Consolas,monospace',fontSize:10},
        grid:{vertLines:{color:'rgba(48,54,61,0.3)'},horzLines:{color:'rgba(48,54,61,0.3)'}},
        crosshair:{mode:0},rightPriceScale:{borderColor:'#30363d'},timeScale:{borderColor:'#30363d',timeVisible:true,secondsVisible:false},
      })
      const cs=chart.addCandlestickSeries({upColor:'#2ea043',downColor:'#f85149',borderUpColor:'#2ea043',borderDownColor:'#f85149',wickUpColor:'#2ea043',wickDownColor:'#f85149'})
      apiGet('/api/candles').then(d=>{
        if(d.candles?.length){
          cs.setData(d.candles.map((c:any)=>({time:Math.floor(new Date(c.ts).getTime()/1000) as any,open:+c.open,high:+c.high,low:+c.low,close:+c.close})))
          chart.timeScale().fitContent()
        }
      }).catch(()=>{})
      chartInstance.current=chart
      const ro=new ResizeObserver(()=>{if(chartRef.current)chart.applyOptions({width:chartRef.current.clientWidth})})
      ro.observe(chartRef.current!)
    })
  },[])

  const openTrades=trades.filter(t=>t.status==='open')
  const closedToday=trades.filter(t=>t.status==='closed')
  const todayPnl=closedToday.reduce((s,t)=>s+(t.pnl||0),0)
  const wins=closedToday.filter(t=>(t.pnl||0)>0).length
  const winRate=closedToday.length?wins/closedToday.length*100:0
  const latestScore=decisions.length?decisions[0].score_final:0
  const exposed=openTrades.reduce((s,t)=>s+(t.precio_entrada||0)*(t.qty||0),0)

  const toggleLive=async()=>{
    try{
      if(liveStatus.running)await apiPost('/api/live/stop',{})
      else await apiPost('/api/live/start',{config_name:'ensemble'})
      setTimeout(loadData,1000)
    }catch(e){}
  }

  return(
    <div className="p-4 space-y-0">
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded mb-3" style={{background:'var(--surface)',border:'0.5px solid var(--border)'}}>
        <label className="text-[9px] uppercase tracking-wider whitespace-nowrap" style={{color:'var(--dim)'}}>Config activa</label>
        <select className="flex-1"><option>aapl_backtest_v1 — 6 modelos | SL 5% | TP 10%</option></select>
        <button onClick={toggleLive} className="px-3 py-1 rounded text-[10px] font-medium uppercase" style={{background:liveStatus.running?'var(--red-bg)':'var(--green-bg)',color:liveStatus.running?'var(--red)':'var(--green)',border:`0.5px solid ${liveStatus.running?'var(--red)':'var(--green)'}`}}>
          {liveStatus.running?'Detener':'Iniciar'}</button>
        <Tag type={liveStatus.running?'live':'hold'}>{liveStatus.running?'live':'parado'}</Tag>
      </div>

      <div className="grid gap-3" style={{gridTemplateColumns:'minmax(0,1fr) 190px'}}>
        <div ref={chartRef} className="rounded mb-3" style={{background:'var(--surface2)',height:260}}/>
        <div className="space-y-2">
          <MetricCard label="Capital total" value={`$${portfolio.total.toLocaleString()}`} tip="Capital total en Alpaca."/>
          <MetricCard label="Capital expuesto" value={`$${exposed.toLocaleString()}`} color="var(--amber)" tip="Dinero en posiciones abiertas."/>
          <MetricCard label="Ops. hoy" value={String(closedToday.length+openTrades.length)} tip="Operaciones del día."/>
          <MetricCard label="P&L día" value={`${todayPnl>=0?'+':''}$${todayPnl.toFixed(2)}`} color={todayPnl>=0?'var(--green)':'var(--red)'} tip="Ganancia/pérdida del día."/>
          <MetricCard label="Win rate" value={closedToday.length?`${winRate.toFixed(1)}%`:'—'} color={winRate>=50?'var(--green)':undefined} tip="% operaciones con beneficio."/>
          <MetricCard label="Score actual" value={latestScore.toFixed(1)} color="var(--blue)" tip="Puntuación actual del ensemble."/>
          <MetricCard label="Posición" value={openTrades.length?`LONG ${openTrades.length}`:'Sin posición'} color={openTrades.length?'var(--amber)':'var(--dim)'} tip="Posición abierta ahora."/>
        </div>
      </div>

      <Card><CardTitle>Ensemble — señal actual</CardTitle>
        {signals.length?signals.map((s,i)=>{
          const name=s.experiment_name.replace('aapl_','').replace('_1m_v1','')
          const buy=s.y_pred===1
          return(<div key={s.experiment_name} className="flex justify-between items-center py-1.5" style={{borderBottom:i<signals.length-1?'0.5px solid rgba(48,54,61,0.5)':'none'}}>
            <div className="flex items-center gap-1.5"><div className="w-[5px] h-[5px] rounded-full" style={{background:buy?'var(--green)':'var(--red)'}}/><span className="text-[11px]">{name}</span></div>
            <span className="font-mono text-[11px]" style={{color:buy?'var(--green)':'var(--muted)'}}>{s.y_prob.toFixed(2)}</span>
            <Tag type={buy?'buy':'hold'}>{buy?'buy':'hold'}</Tag></div>)
        }):<div className="text-[12px] py-4 text-center" style={{color:'var(--dim)'}}>Sin señales. Arranca el pipeline para ver datos.</div>}
      </Card>

      <Card><CardTitle>Historial de señales</CardTitle>
        <div className="overflow-y-auto font-mono text-[11px]" style={{maxHeight:220}}>
          {decisions.length?decisions.map((d,i)=>{
            const time=new Date(d.ts).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'America/New_York'})
            const above=d.score_final>=50
            let tt:'buy'|'hold'|'rej'='hold',tx='hold'
            if(d.decision==='BUY'&&d.ejecutada){tt='buy';tx='buy ejecutada'}
            else if(d.decision==='BUY'&&!d.ejecutada){tt='rej';tx=d.motivo_rechazo||'rechazada'}
            return(<div key={`${d.ts}-${i}`} className="flex justify-between items-center py-1.5" style={{borderBottom:'0.5px solid rgba(48,54,61,0.5)'}}>
              <span style={{color:'var(--dim)',width:44}}>{time}</span>
              <span style={{width:80}}>Score <span style={{color:above?'var(--blue)':'var(--dim)'}}>{d.score_final.toFixed(1)}</span></span>
              <Tag type={tt}>{tx}</Tag></div>)
          }):<div className="text-[12px] py-4 text-center" style={{color:'var(--dim)',fontFamily:'inherit'}}>Sin historial.</div>}
        </div>
      </Card>
    </div>)
}
