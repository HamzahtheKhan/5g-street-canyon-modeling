import { useEffect, useMemo, useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

function sinrColor(sinr) {
  if (sinr >= 15) return "#10b981"; // Strong (emerald)
  if (sinr >= 5) return "#3b82f6";  // Usable (blue)
  if (sinr >= 0) return "#f59e0b";  // Weak (amber)
  return "#ef4444";                 // Dead zone (red)
}

function channelColor(ch, isReuse) {
  if (!isReuse) return "#ef4444";
  return ["#38bdf8", "#a78bfa", "#34d399"][(ch - 1) % 3];
}

function TradeoffChart({ omniSteps, reuseSteps, activeStepIdx }) {
  const W = 420;
  const H = 260;
  const pad = { top: 24, right: 20, bottom: 42, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const n = Math.max(omniSteps.length, reuseSteps.length, 1);
  const maxDead = Math.max(
    25,
    ...omniSteps.map((s) => s.dead_zone_pct),
    ...reuseSteps.map((s) => s.dead_zone_pct)
  );
  const yMax = Math.ceil(maxDead / 10) * 10;

  // Clean round ticks (e.g., 0%, 10%, 20%, 30%)
  const tickStep = yMax <= 20 ? 5 : 10;
  const ticks = [];
  for (let v = 0; v <= yMax; v += tickStep) ticks.push(v);

  const xPos = (i) => pad.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yPos = (val) => pad.top + plotH - (val / yMax) * plotH;

  const makePath = (steps) =>
    steps.map((s, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(s.dead_zone_pct)}`).join(" ");

  const activeX = xPos(Math.min(activeStepIdx, n - 1));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((val) => {
        const y = yPos(val);
        return (
          <g key={val}>
            <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#1e293b" strokeWidth={1} />
            <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize={10}>
              {val}%
            </text>
          </g>
        );
      })}

      <line x1={activeX} y1={pad.top} x2={activeX} y2={H - pad.bottom} stroke="#475569" strokeDasharray="4 4" />

      {omniSteps.length > 0 && (
        <path d={makePath(omniSteps)} fill="none" stroke="#ef4444" strokeWidth={2.5} />
      )}
      {reuseSteps.length > 0 && (
        <path d={makePath(reuseSteps)} fill="none" stroke="#10b981" strokeWidth={2.5} />
      )}

      {omniSteps.map((s, i) => (
        <circle key={`o-${i}`} cx={xPos(i)} cy={yPos(s.dead_zone_pct)} r={i === activeStepIdx ? 5 : 3} fill="#ef4444" />
      ))}
      {reuseSteps.map((s, i) => (
        <circle key={`r-${i}`} cx={xPos(i)} cy={yPos(s.dead_zone_pct)} r={i === activeStepIdx ? 5 : 3} fill="#10b981" />
      ))}

      {omniSteps.map((s, i) => (
        <text key={`x-${i}`} x={xPos(i)} y={H - pad.bottom + 16} textAnchor="middle" fill="#94a3b8" fontSize={10}>
          {s.step}
        </text>
      ))}

      <text x={pad.left + plotW / 2} y={H - 6} textAnchor="middle" fill="#cbd5e1" fontSize={11}>
        Number of 5G Towers Placed
      </text>
      <text
        transform={`translate(14, ${pad.top + plotH / 2}) rotate(-90)`}
        textAnchor="middle"
        fill="#cbd5e1"
        fontSize={11}
      >
        Dead Zone (%)
      </text>
    </svg>
  );
}

export default function App() {
  const [maxPoles, setMaxPoles] = useState(10);
  const [sinrThreshold, setSinrThreshold] = useState(5);
  const [mode, setMode] = useState("omni");
  const [stepIdx, setStepIdx] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runCompare(overrides = {}) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_poles: overrides.maxPoles ?? maxPoles,
          sinr_threshold_db: overrides.sinrThreshold ?? sinrThreshold,
          tx_power_dbm: 33,
          noise_floor_dbm: -95,
          mode: "omni",
        }),
      });
      if (!res.ok) throw new Error(`API error (${res.status})`);
      const json = await res.json();
      setData(json);
      setStepIdx(Math.min(stepIdx, (json.omni?.length ?? 1) - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach backend");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runCompare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const omniStep = useMemo(() => data?.omni?.[Math.min(stepIdx, (data.omni.length || 1) - 1)], [data, stepIdx]);
  const reuseStep = useMemo(() => data?.reuse3?.[Math.min(stepIdx, (data.reuse3.length || 1) - 1)], [data, stepIdx]);
  const activeStep = mode === "omni" ? omniStep : reuseStep;
  const cell = data?.cell_size ?? 8;
  const mapW = data?.map_width ?? 400;
  const mapH = data?.map_height ?? 340;

  return (
    <div style={{ minHeight: "100vh", background: "#0b1120", color: "#e2e8f0", fontFamily: "system-ui, sans-serif", padding: 24 }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header style={{ marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 28, letterSpacing: "-0.02em" }}>
            Why Adding More 5G Towers Can Make Dead Zones Worse
          </h1>
          <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: 15 }}>
            A 2D street-canyon math simulation comparing 1-channel towers (crosstalk) vs. 3-channel reuse.
          </p>
        </header>

        {/* Controls */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
            alignItems: "center",
            padding: 14,
            background: "#111827",
            border: "1px solid #1e293b",
            borderRadius: 10,
            marginBottom: 18,
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              onClick={() => setMode("omni")}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                border: mode === "omni" ? "1px solid #ef4444" : "1px solid #334155",
                background: mode === "omni" ? "#7f1d1d" : "#0f172a",
                color: "#f8fafc",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              1-Channel (Omni)
            </button>
            <button
              type="button"
              onClick={() => setMode("reuse3")}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                border: mode === "reuse3" ? "1px solid #10b981" : "1px solid #334155",
                background: mode === "reuse3" ? "#064e3b" : "#0f172a",
                color: "#f8fafc",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              3-Channel Reuse
            </button>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            Towers placed: <strong>{stepIdx + 1}</strong> / {data?.omni?.length ?? maxPoles}
            <input
              type="range"
              min={0}
              max={Math.max(0, (data?.omni?.length ?? 1) - 1)}
              value={stepIdx}
              onChange={(e) => setStepIdx(Number(e.target.value))}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            Max Towers
            <input
              type="number"
              min={3}
              max={14}
              value={maxPoles}
              onChange={(e) => setMaxPoles(Number(e.target.value))}
              style={{ width: 52, padding: 4, background: "#0f172a", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 4 }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            Dead Zone &lt; (dB)
            <input
              type="number"
              min={-5}
              max={15}
              value={sinrThreshold}
              onChange={(e) => setSinrThreshold(Number(e.target.value))}
              style={{ width: 52, padding: 4, background: "#0f172a", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 4 }}
            />
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={() => runCompare()}
            style={{ marginLeft: "auto", padding: "7px 14px", borderRadius: 6, background: "#2563eb", color: "#fff", border: "none", cursor: "pointer", fontWeight: 600 }}
          >
            {loading ? "Computing..." : "Re-run"}
          </button>
        </div>

        {error && (
          <div style={{ padding: 12, marginBottom: 16, background: "#450a0a", border: "1px solid #991b1b", borderRadius: 8 }}>
            {error} — make sure FastAPI is running on {API_BASE}.
          </div>
        )}

        {/* Main 2-column grid */}
        {activeStep && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(340px, 1.35fr) minmax(300px, 1fr)", gap: 20 }}>
            {/* Left: Smooth Heatmap */}
            <div style={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 12, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  Street-Canyon Signal Map ({mode === "omni" ? "1-Channel" : "3-Channel Reuse"})
                </span>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>
                  Grid: {mapW}m × {mapH}m
                </span>
              </div>

              <svg viewBox={`0 0 ${mapW} ${mapH}`} style={{ width: "100%", borderRadius: 8, background: "#0f172a", display: "block" }}>
                {activeStep.sinr_points.map((pt, i) => (
                  <rect
                    key={i}
                    x={pt.x - cell / 2}
                    y={pt.y - cell / 2}
                    width={cell + 0.5}
                    height={cell + 0.5}
                    fill={sinrColor(pt.sinr)}
                    opacity={0.78}
                  />
                ))}

                {(data?.buildings ?? []).map((b) => (
                  <g key={b.id}>
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#0b1120" stroke="#475569" strokeWidth={1.5} rx={3} />
                    <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4} textAnchor="middle" fill="#cbd5e1" fontSize={11} fontWeight={600}>
                      {b.id}
                    </text>
                  </g>
                ))}

                {activeStep.selected_poles.map((pole, idx) => (
                  <g key={`${pole.id}-${idx}`}>
                    <circle cx={pole.x} cy={pole.y} r={11.5} fill="#0b1120" opacity={0.85} />
                    <circle
                      cx={pole.x}
                      cy={pole.y}
                      r={9}
                      fill="#0f172a"
                      stroke={channelColor(pole.channel, mode === "reuse3")}
                      strokeWidth={2.5}
                    />
                    <text x={pole.x} y={pole.y + 3.5} textAnchor="middle" fill="#f8fafc" fontSize={9.5} fontWeight={700}>
                      {idx + 1}
                    </text>
                  </g>
                ))}
              </svg>

              {/* Color Legend */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 12, fontSize: 12, color: "#cbd5e1" }}>
                {[
                  ["#ef4444", "Dead zone (< 0 dB)"],
                  ["#f59e0b", "Weak (0–5 dB)"],
                  ["#3b82f6", "Usable (5–15 dB)"],
                  ["#10b981", "Strong (≥ 15 dB)"],
                ].map(([color, label]) => (
                  <span key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: "inline-block" }} />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Right: Proof Chart + Metrics */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 12, padding: 16 }}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
                  Dead-Zone % vs. Towers Placed
                </div>
                <div style={{ display: "flex", gap: 14, fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
                  <span><strong style={{ color: "#ef4444" }}>●</strong> 1-Channel (Omni)</span>
                  <span><strong style={{ color: "#10b981" }}>●</strong> 3-Channel Reuse</span>
                </div>
                <TradeoffChart omniSteps={data.omni} reuseSteps={data.reuse3} activeStepIdx={stepIdx} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>1-Channel Dead Zones</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: "#ef4444" }}>
                    {omniStep?.dead_zone_pct}%
                  </div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>Median: {omniStep?.median_sinr_db} dB</div>
                </div>
                <div style={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>3-Channel Dead Zones</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: "#10b981" }}>
                    {reuseStep?.dead_zone_pct}%
                  </div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>Median: {reuseStep?.median_sinr_db} dB</div>
                </div>
              </div>

              <div style={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 10, padding: 14, fontSize: 12.5, color: "#94a3b8", lineHeight: 1.55 }}>
                <strong style={{ color: "#e2e8f0" }}>Model & Assumptions:</strong> Flat 2D grid with straight-line
                building blocking, log-distance signal drop (3GPP UMi-inspired constants), and greedy step-by-step
                placement. Does not model 3D reflections, moving users, or real-world fading.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
