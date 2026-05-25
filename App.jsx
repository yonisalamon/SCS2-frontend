import { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export default function App() {
  const [lb, setLb]           = useState([]);
  const [trades, setTrades]   = useState([]);
  const [hist, setHist]       = useState({});
  const [status, setStatus]   = useState({});
  const [running, setRunning] = useState(false);

  const refresh = () => Promise.all([
    fetch(`${API}/api/leaderboard`).then(r => r.json()).then(setLb).catch(() => {}),
    fetch(`${API}/api/trades`).then(r => r.json()).then(setTrades).catch(() => {}),
    fetch(`${API}/api/history`).then(r => r.json()).then(setHist).catch(() => {}),
    fetch(`${API}/api/status`).then(r => r.json()).then(setStatus).catch(() => {}),
  ]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, []);

  const run = async () => {
    setRunning(true);
    await fetch(`${API}/api/run`, { method: 'POST' }).catch(() => {});
    setTimeout(() => { refresh(); setRunning(false); }, 8000);
  };

  const reset = async () => {
    if (!confirm('Reset all bots to $10,000?')) return;
    await fetch(`${API}/api/reset`, { method: 'POST' }).catch(() => {});
    refresh();
  };

  const chartData = (() => {
    const byTime = {};
    for (const [botId, { data }] of Object.entries(hist)) {
      for (const pt of data) {
        if (!byTime[pt.t]) byTime[pt.t] = { t: pt.t };
        byTime[pt.t][botId] = pt.v;
      }
    }
    return Object.values(byTime).sort((a, b) => new Date(a.t) - new Date(b.t));
  })();

  const s = {
    app:   { background: '#0a0a0a', color: '#ccc', fontFamily: 'monospace', minHeight: '100vh', padding: 16 },
    h1:    { color: '#fff', fontSize: 20, marginBottom: 0 },
    bar:   { display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' },
    btn:   { background: '#222', color: '#fff', border: '1px solid #444', padding: '6px 14px', cursor: 'pointer', fontSize: 13 },
    card:  { background: '#111', border: '1px solid #222', padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    green: { color: '#00ff88' },
    red:   { color: '#ff4444' },
    gray:  { color: '#555' },
    label: { fontSize: 11, color: '#555' },
    sect:  { marginBottom: 24 },
    trade: { borderBottom: '1px solid #1a1a1a', padding: '6px 0', fontSize: 12 },
  };

  const fmt    = n  => n  == null ? '—' : `$${Number(n).toFixed(2)}`;
  const fmtPct = n  => n  == null ? '—' : `${n > 0 ? '+' : ''}${Number(n).toFixed(2)}%`;
  const color  = n  => n  >= 0 ? s.green : s.red;

  const actionColor = a => {
    if (!a) return s.gray;
    if (a === 'buy_long' || a === 'open_short') return s.green;
    if (a === 'sell_long' || a === 'sell_partial' || a === 'cover_short' || a === 'cover_partial') return s.red;
    if (a === 'rejected') return s.gray;
    return {};
  };

  return (
    <div style={s.app}>
      <div style={s.bar}>
        <span style={s.h1}>SCS2</span>
        <span style={{ ...s.label, marginLeft: 8 }}>
          {status.time} {status.marketOpen ? '🟢 OPEN' : '🔴 CLOSED'}
        </span>
        <button style={s.btn} onClick={run} disabled={running}>
          {running ? 'Running...' : 'RUN CYCLE'}
        </button>
        <button style={{ ...s.btn, color: '#ff4444' }} onClick={reset}>RESET</button>
      </div>

      {/* LEADERBOARD */}
      <div style={s.sect}>
        {lb.map((b, i) => (
          <div key={b.id} style={{ ...s.card, borderLeft: `3px solid ${b.color}` }}>
            <div>
              <span style={{ color: b.color, fontWeight: 'bold' }}>
                #{i + 1} {b.emoji} {b.name}
              </span>
              <span style={{ ...s.label, marginLeft: 8 }}>{b.strategy}</span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 18, color: '#fff' }}>{fmt(b.totalValue)}</div>
              <div style={color(b.pctChange)}>{fmtPct(b.pctChange)}</div>
              <div style={s.label}>{b.wins}W {b.losses}L · {b.openPositions} open</div>
            </div>
          </div>
        ))}
      </div>

      {/* PERFORMANCE CHART */}
      <div style={{ ...s.sect, height: 220 }}>
        <div style={{ ...s.label, marginBottom: 4 }}>PORTFOLIO VALUE</div>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <XAxis dataKey="t" hide />
            <YAxis
              domain={['auto', 'auto']}
              width={72}
              tick={{ fill: '#555', fontSize: 11 }}
              tickFormatter={v => `$${(v/1000).toFixed(1)}k`}
            />
            <Tooltip
              contentStyle={{ background: '#111', border: '1px solid #333', fontSize: 11 }}
              labelStyle={{ color: '#555' }}
              formatter={(v, name) => {
                const bot = lb.find(b => b.id === name);
                return [fmt(v), bot ? `${bot.emoji} ${bot.name}` : name];
              }}
            />
            <ReferenceLine y={10000} stroke="#333" strokeDasharray="3 3" />
            {lb.map(b => (
              <Line
                key={b.id}
                type="monotone"
                dataKey={b.id}
                stroke={b.color}
                dot={false}
                strokeWidth={1.5}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* TRADE FEED */}
      <div style={s.sect}>
        <div style={{ ...s.label, marginBottom: 6 }}>RECENT TRADES</div>
        {trades.slice(0, 80).map(t => {
          const botColor = lb.find(b => b.id === t.bot_id)?.color ?? '#888';
          return (
            <div key={t.id} style={s.trade}>
              <span style={{ color: botColor }}>{t.emoji} {t.bot_name}</span>
              {' '}
              <span style={actionColor(t.action)}>[{t.action?.toUpperCase()}]</span>
              {t.symbol && t.action !== 'rejected' && <span> {t.symbol}</span>}
              {t.shares > 0 && t.price > 0 && (
                <span style={s.gray}> {t.shares}sh @${Number(t.price).toFixed(2)}</span>
              )}
              {t.pnl !== 0 && (
                <span style={color(t.pnl)}> pnl={fmt(t.pnl)}</span>
              )}
              {t.action === 'rejected'
                ? <span style={s.gray}> {t.symbol} — {t.rejection_reason}</span>
                : <span style={s.gray}> {t.reasoning?.slice(0, 90)}</span>
              }
            </div>
          );
        })}
      </div>
    </div>
  );
}
