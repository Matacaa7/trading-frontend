# trading-frontend

Terminal de trading algorítmico en Next.js. Interfaz para entrenar modelos, ejecutar backtests y operar en tiempo real con un ensemble de 6 modelos ML.

## Stack

- **Next.js 14** + TypeScript
- **Tailwind CSS** — tema dark/light con paleta terminal
- **Lightweight Charts** — gráficos de velas con marcadores de trades
- **Recharts** — gráfico de tarta para métricas de training
- **Supabase JS** — (disponible, no usado — datos vía FastAPI)
- **Lucide React** — iconos

## Estructura

```
trading-frontend/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Página principal — 3 pestañas + estado global
│   │   ├── layout.tsx            # Root layout
│   │   └── globals.css           # CSS variables dark/light (14 variables)
│   ├── components/
│   │   ├── Header.tsx            # Logo, ticker selector, reloj ET, health check, dark/light
│   │   ├── train/TrainTab.tsx    # Entrenar modelos — config + métricas + pie chart
│   │   ├── backtest/BacktestTab.tsx  # Backtests — chart + guardrails + historial
│   │   ├── realtime/RealtimeTab.tsx  # Live — pipeline/trading controls + señales + decisiones
│   │   └── ui/index.tsx          # Tooltip, MetricCard, Toggle, Tag, Card, CardTitle, Spinner
│   └── lib/
│       └── api.ts                # Cliente HTTP para FastAPI :8000
├── package.json
├── tailwind.config.js            # Paleta dark (t.*) y light (l.*)
└── tsconfig.json
```

## Setup

```bash
# 1. Clonar
git clone https://github.com/Matacaa7/trading-frontend.git
cd trading-frontend

# 2. Instalar dependencias
npm install

# 3. Configurar Supabase (opcional, datos vía FastAPI)
copy .env.local.example .env.local
# Editar con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY

# 4. Arrancar
npm run dev
# → http://localhost:3001
```

**Requisito**: el backend FastAPI debe estar corriendo en localhost:8000.

```bash
# En otra terminal, en el repo trading-system:
python -m uvicorn apps.api.main:app --host 0.0.0.0 --port 8000 --reload
```

## Las 3 pestañas

### Train — Entrenar modelos

- Selector de los 16 tickers del universo (muestra cuáles tienen datos)
- 6 tipos de modelo: XGBoost, Random Forest, LightGBM, LSTM, GRU, Transformer
- Hiperparámetros editables por modelo con tooltips explicativos
- 14 features seleccionables (12 técnicas + 2 sentiment)
- Context tickers como checkboxes (cross-ticker features)
- Nombre custom del experimento (o auto-generado)
- Date pickers reactivos al ticker y timeframe
- Post-training: 6 métricas + gráfico de tarta aciertos/errores
- Tabla de todos los modelos entrenados con métricas

### Backtest — Probar configuraciones

Layout 2 columnas + guardrails:
- **Izquierda**: gráfico de velas (Lightweight Charts) con marcadores BUY/SELL, trades ejecutados y rechazados por guardrails
- **Derecha**: métricas (P&L, trades, win rate, Sharpe, drawdown), config (nombre, fecha, context tickers), ensemble (modelos + pesos), botón lanzar
- **Abajo**: 14 guardrails en 3 secciones (Capital/SL/TP, Indicadores técnicos, Sentiment/Operativa) + historial de backtests

Modelos filtrados por ticker — warning si no hay modelos para el ticker seleccionado.

### Real-time — Operar en vivo

- **Selector de config**: dropdown de backtests → aplica config al ensemble.yaml
- **2 controles independientes**:
  - **Pipeline** (start/stop): arranca/detiene el motor de predicción
  - **Invertir** (on/off): activa/desactiva ejecución real de órdenes en Alpaca
- **Gráfico de velas** en tiempo real con marcadores de trades
- **7 métricas**: capital total, disponible, expuesto, ops hoy, P&L día, win rate, score
- **Señales del ensemble**: cada modelo con probabilidad y tag buy/hold
- **Posiciones abiertas**: ticker, cantidad, precio entrada
- **Historial de decisiones**: hora, score, resultado (compra/hold/rechazada + motivo)

## Tema dark/light

14 CSS variables en `globals.css`:

```
--bg, --surface, --surface2, --border, --text, --muted, --dim,
--green, --green-bg, --red, --red-bg, --blue, --blue-bg, --amber, --amber-bg
```

Toggle en el Header. El gráfico de Lightweight Charts se recrea al cambiar tema.

## Conexión con el backend

Todo pasa por FastAPI en localhost:8000:

| Acción del usuario | Endpoint |
|---|---|
| Ver tickers disponibles | GET /api/tickers |
| Entrenar modelo | POST /api/train |
| Lanzar backtest | POST /api/backtest |
| Ver modelos | GET /api/models?ticker=AAPL |
| Arrancar pipeline | POST /api/live/start |
| Activar trading | POST /api/trading/toggle |
| Ver señales | GET /api/signals/latest |
| Ver decisiones | GET /api/decisions/today |
| Cambiar config ensemble | POST /api/live/config |
| Ver portfolio Alpaca | GET /api/portfolio |

## Dependencias

```json
{
  "next": "^14.2",
  "react": "^18.3",
  "lightweight-charts": "^4.1",
  "recharts": "^2.x",
  "lucide-react": "^0.383",
  "@supabase/supabase-js": "^2.45"
}
```

## Puerto

localhost:3001 (configurado en `package.json`: `next dev -p 3001`)

## Licencia

MIT — Copyright 2026 Javier Garcia
