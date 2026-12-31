import { useEffect, useMemo, useRef, useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

const BEATS = [
  {
    secs: 6,
    mode: "omni",
    tone: "general",
    towers: 1,
    point: "building",
    text: "This models 3.5 GHz 5G coverage in a 2D street canyon => comparing 1-channel and 3-channel tower plans.",
  },
  {
    secs: 7,
    mode: "omni",
    tone: "general",
    towers: 1,
    point: "building",
    text: "Signals weaken over distance and drop even further when buildings block the path, while nearby towers sharing the same channel create interference.",
  },
  {
    secs: 11,
    mode: "omni",
    tone: "general",
    towers: 1,
    point: "tower",
    text: "Each step slices the gain matrix G, converts power to mW, computes SINR = S / (I + N), and picks the spot with the lowest dead-zone % (tie-break: highest median SINR).",
    note: "SINR: Signal-to-Interference-plus-Noise Ratio tells about quality and clarity of connections.",
    noteColor: "#0f172a",
  },
  {
    secs: 5,
    mode: "omni",
    towers: 1,
    point: "tower",
    text: "1-Channel (best case): 1 tower reaches every street with 0% dead zones.",
  },
  {
    secs: 7,
    mode: "omni",
    towers: 4,
    point: "red",
    highlightOmni: true,
    text: (d) =>
      `1-Channel (4 towers): extra same-channel towers interfere => dead zones rebound to ${d.omni[3].dead_zone_pct}%.`,
  },
  {
    secs: 6,
    mode: "reuse3",
    towers: 3,
    point: "tower",
    highlightReuse: true,
    text: (d) =>
      `3-Channel (3 towers): each tower gets its own channel => dead zones drop back to ${d.reuse3[2].dead_zone_pct}%.`,
  },
  {
    secs: 7,
    mode: "reuse3",
    towers: 4,
    point: "tower",
    highlightReuse: true,
    text: (d) =>
      `3-Channel (worsened, 4 towers): a 4th tower must reuse a channel => median SINR dips from ${d.reuse3[2].median_sinr_db} to ${d.reuse3[3].median_sinr_db} dB.`,
  },
  {
    secs: 10,
    mode: "reuse3",
    tone: "general",
    towers: 3,
    showActionsOnEnter: true,
    text: takeawaySummary,
    note: "Next: Phase#2 adds configurable RF inputs & layout presets.",
    noteColor: "#0f172a",
  },
];

function captionTextColor(scene, mode) {
  if (scene?.tone === "general") return "#1d4ed8";
  return mode === "reuse3" ? "#065f46" : "#991b1b";
}

function rates(step, share) {
  const r = step.sinr_points
    .map((p) => share * Math.min(Math.log2(1 + 10 ** (p.sinr / 10)), 7.4))
    .sort((a, b) => a - b);
  return { typical: r[Math.floor(r.length / 2)], weak: r[Math.floor(r.length * 0.05)] };
}

function takeawaySummary(d) {
  const one = rates(d.omni[2], 1);
  const three = rates(d.reuse3[2], 1 / 3);
  const faster = one.weak > 0 ? Math.round((three.weak / one.weak - 1) * 100) : 0;
  const slower = one.typical > 0 ? Math.round((1 - three.typical / one.typical) * 100) : 0;
  return `Takeaway: 3-channel reuse cuts interference enough to raise the Shannon throughput estimate of the bottom 5% of street cells by ~${faster}%, while splitting bandwidth (1/3 per channel) lowers the typical spot's estimate by ~${slower}%.`;
}

function densest(points, limit, cell) {
  const bad = points.filter((p) => p.sinr < limit);
  let best = null;
  let bestCount = -1;
  for (const p of bad) {
    const count = bad.filter(
      (q) => Math.abs(p.x - q.x) <= cell * 2 && Math.abs(p.y - q.y) <= cell * 2
    ).length;
    if (count > bestCount) [best, bestCount] = [p, count];
  }
  return best;
}

function sinrColor(sinr, threshold) {
  if (sinr >= 15) return "#10b981";
  if (sinr >= threshold) return "#3b82f6";
  if (sinr >= 0) return "#f59e0b";
  return "#ef4444";
}

function channelColor(ch, isReuse) {
  if (!isReuse) return "#f87171";
  return ["#38bdf8", "#a78bfa", "#34d399"][(ch - 1) % 3];
}

function formatBuildingLabel(id) {
  if (typeof id !== "string") return id;
  if (/^B\d+$/i.test(id)) return `Building #${id.slice(1)}`;
  return id;
}

function TradeoffChart({ omniSteps, reuseSteps, activeStepIdx, onSelectStep }) {
  const W = 440;
  const H = 290;
  const pad = { top: 20, right: 18, bottom: 42, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const n = Math.max(omniSteps.length, reuseSteps.length, 1);
  const maxDead = Math.max(
    25,
    ...omniSteps.map((s) => s.dead_zone_pct),
    ...reuseSteps.map((s) => s.dead_zone_pct)
  );
  const yMax = Math.ceil(maxDead / 10) * 10;

  const tickStep = yMax <= 20 ? 5 : 10;
  const ticks = [];
  for (let v = 0; v <= yMax; v += tickStep) ticks.push(v);

  const xPos = (i) => pad.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yPos = (val) => pad.top + plotH - (val / yMax) * plotH;

  const makePath = (steps) =>
    steps.map((s, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(s.dead_zone_pct)}`).join(" ");

  const safeIdx = Math.min(activeStepIdx, n - 1);
  const activeX = xPos(safeIdx);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {ticks.map((val) => {
        const y = yPos(val);
        return (
          <g key={val}>
            <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="#1f2d42" strokeWidth={1} />
            <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize={10}>
              {val}%
            </text>
          </g>
        );
      })}

      <rect
        x={activeX - 10}
        y={pad.top}
        width={20}
        height={plotH}
        fill="#38bdf8"
        opacity={0.06}
        rx={4}
      />
      <line x1={activeX} y1={pad.top} x2={activeX} y2={H - pad.bottom} stroke="#64748b" strokeDasharray="4 4" />

      {omniSteps.length > 0 && (
        <path d={makePath(omniSteps)} fill="none" stroke="#f87171" strokeWidth={2.5} />
      )}
      {reuseSteps.length > 0 && (
        <path d={makePath(reuseSteps)} fill="none" stroke="#34d399" strokeWidth={2.5} />
      )}

      {omniSteps.map((s, i) => (
        <circle
          key={`o-${i}`}
          cx={xPos(i)}
          cy={yPos(s.dead_zone_pct)}
          r={i === safeIdx ? 5.5 : 3.2}
          fill="#f87171"
          style={{ cursor: "pointer" }}
          onClick={() => onSelectStep?.(i)}
        />
      ))}
      {reuseSteps.map((s, i) => (
        <circle
          key={`r-${i}`}
          cx={xPos(i)}
          cy={yPos(s.dead_zone_pct)}
          r={i === safeIdx ? 5.5 : 3.2}
          fill="#34d399"
          style={{ cursor: "pointer" }}
          onClick={() => onSelectStep?.(i)}
        />
      ))}

      {omniSteps.map((s, i) => (
        <text key={`x-${i}`} x={xPos(i)} y={H - pad.bottom + 16} textAnchor="middle" fill="#94a3b8" fontSize={10}>
          {s.step}
        </text>
      ))}

      <text x={pad.left + plotW / 2} y={H - 6} textAnchor="middle" fill="#cbd5e1" fontSize={11}>
        Towers Placed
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

const cardStyle = {
  background: "linear-gradient(180deg, rgba(17, 26, 46, 0.92), rgba(13, 20, 36, 0.94))",
  border: "1px solid rgba(148, 163, 184, 0.16)",
  borderRadius: 14,
  boxShadow: "0 14px 34px rgba(2, 6, 23, 0.35)",
};

export default function App() {
  const [maxPoles, setMaxPoles] = useState(10);
  const [sinrThreshold, setSinrThreshold] = useState(5);
  const [appliedConfig, setAppliedConfig] = useState({ maxPoles: 10, sinrThreshold: 5 });
  const [mode, setMode] = useState("omni");
  const [stepIdx, setStepIdx] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [beat, setBeat] = useState(null);
  const [done, setDone] = useState(false);
  const [zoom, setZoom] = useState(1);
  const defaults = useRef(null);
  const page = useRef(null);

  async function runCompare(overrides = {}) {
    const nextMax = overrides.maxPoles ?? maxPoles;
    const nextThresh = overrides.sinrThreshold ?? sinrThreshold;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_poles: nextMax,
          sinr_threshold_db: nextThresh,
          tx_power_dbm: 33,
          noise_floor_dbm: -95,
          mode: "omni",
        }),
      });
      if (!res.ok) throw new Error(`API error (${res.status})`);
      const json = await res.json();
      setData(json);
      if (nextMax === 10 && nextThresh === 5) defaults.current = json;
      setAppliedConfig({ maxPoles: nextMax, sinrThreshold: nextThresh });
      setStepIdx((prev) => Math.min(prev, (json.omni?.length ?? 1) - 1));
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
  const activeThreshold = data?.sinr_threshold_db ?? appliedConfig.sinrThreshold;
  const cell = data?.cell_size ?? 8;
  const mapW = data?.map_width ?? 400;
  const mapH = data?.map_height ?? 340;

  const playing = beat !== null;
  const scene = playing ? BEATS[beat] : null;
  const totalSecs = BEATS.reduce((sum, b) => sum + b.secs, 0);
  const showActions = Boolean(done || scene?.showActionsOnEnter);

  function showBeat(i) {
    setBeat(i);
    setMode(BEATS[i].mode);
    setStepIdx(BEATS[i].towers - 1);
  }

  function startDemo() {
    setZoom(Math.min(1, (window.innerHeight - 135) / Math.max(page.current?.offsetHeight || 1, 1)));
    setData(defaults.current);
    setMaxPoles(10);
    setSinrThreshold(5);
    setAppliedConfig({ maxPoles: 10, sinrThreshold: 5 });
    setDone(false);
    window.scrollTo(0, 0);
    document.body.style.background = "#090f1d";
    showBeat(0);
  }

  function stopDemo() {
    setBeat(null);
    document.body.style.background = "";
    setDone(false);
  }

  useEffect(() => {
    if (beat === null || done) return undefined;
    const timer = setTimeout(() => {
      if (beat === BEATS.length - 1) setDone(true);
      else showBeat(beat + 1);
    }, BEATS[beat].secs * 1000);
    return () => clearTimeout(timer);
  }, [beat, done]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && stopDemo();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let target = null;
  if (scene?.point && activeStep) {
    if (scene.point === "tower") target = activeStep.selected_poles[activeStep.selected_poles.length - 1];
    if (scene.point === "weak") target = densest(activeStep.sinr_points, activeThreshold, cell);
    if (scene.point === "red") target = densest(activeStep.sinr_points, 0, cell);
    if (scene.point === "building" && data?.buildings?.[1]) {
      const b = data.buildings[1];
      target = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }
  }
  const arrowX = target && target.x < mapW / 2 ? 1 : -1;
  const arrowY = target && target.y < mapH / 2 ? 1 : -1;

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at 18% 0%, rgba(56, 189, 248, 0.11), transparent 42%), radial-gradient(circle at 85% 12%, rgba(99, 102, 241, 0.11), transparent 40%), #090f1d",
        color: "#e2e8f0",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "16px 24px 24px",
      }}
    >
      <style>{`
        @keyframes captionFade {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes beatProgress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>

      <div ref={page} style={{ maxWidth: 1520, margin: "0 auto", zoom: playing ? zoom : 1 }}>
        <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 12 }}>
          <div>
            <h1 style={{ color: "#f8fafc", margin: 0, fontSize: 25, letterSpacing: "-0.025em", fontWeight: 700 }}>
              Why Adding More 5G Towers Can Make Dead Zones Worse
            </h1>
            <p style={{ margin: "2px 0 0", color: "#94a3b8", fontSize: 13.5 }}>
              2D street-canyon simulation comparing 1-channel towers against 3-channel frequency reuse.
            </p>
          </div>
          {!playing && (
            <button
              type="button"
              disabled={!defaults.current}
              onClick={startDemo}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                border: "1px solid rgba(56, 189, 248, 0.45)",
                background: "rgba(14, 116, 144, 0.28)",
                color: "#f8fafc",
                cursor: defaults.current ? "pointer" : "not-allowed",
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              Play demo ({totalSecs} s)
            </button>
          )}
        </header>

        <section style={{ ...cardStyle, padding: "10px 16px", marginBottom: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 14, alignItems: "center" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setMode("omni")}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: mode === "omni" ? "1px solid rgba(248, 113, 113, 0.65)" : "1px solid rgba(148, 163, 184, 0.2)",
                    background: mode === "omni" ? "rgba(127, 29, 29, 0.55)" : "rgba(15, 23, 42, 0.7)",
                    color: "#f8fafc",
                    cursor: "pointer",
                    fontWeight: 600,
                    fontSize: 12.5,
                  }}
                >
                  1-Channel (Omni)
                </button>
                <button
                  type="button"
                  onClick={() => setMode("reuse3")}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: mode === "reuse3" ? "1px solid rgba(52, 211, 153, 0.65)" : "1px solid rgba(148, 163, 184, 0.2)",
                    background: mode === "reuse3" ? "rgba(6, 78, 59, 0.55)" : "rgba(15, 23, 42, 0.7)",
                    color: "#f8fafc",
                    cursor: "pointer",
                    fontWeight: 600,
                    fontSize: 12.5,
                  }}
                >
                  3-Channel Reuse
                </button>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#cbd5e1" }}>
                Towers: <strong>{stepIdx + 1}</strong> / {data?.omni?.length ?? appliedConfig.maxPoles}
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, (data?.omni?.length ?? 1) - 1)}
                  value={stepIdx}
                  onChange={(e) => setStepIdx(Number(e.target.value))}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#cbd5e1" }}>
                Max
                <input
                  type="number"
                  min={3}
                  max={14}
                  value={maxPoles}
                  onChange={(e) => setMaxPoles(Number(e.target.value))}
                  style={{
                    width: 54,
                    padding: "4px 6px",
                    background: "#0b1324",
                    color: "#e2e8f0",
                    border: "1px solid rgba(148, 163, 184, 0.28)",
                    borderRadius: 6,
                  }}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#cbd5e1" }}>
                Dead zone &lt; (dB)
                <input
                  type="number"
                  min={-5}
                  max={15}
                  value={sinrThreshold}
                  onChange={(e) => setSinrThreshold(Number(e.target.value))}
                  style={{
                    width: 54,
                    padding: "4px 6px",
                    background: "#0b1324",
                    color: "#e2e8f0",
                    border: "1px solid rgba(148, 163, 184, 0.28)",
                    borderRadius: 6,
                  }}
                />
              </label>
            </div>

            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                Deterministic 3GPP UMi greedy sweep (1 → Max towers).
              </span>
              <button
                type="button"
                disabled={loading}
                onClick={() => runCompare()}
                style={{
                  padding: "6px 12px",
                  borderRadius: 7,
                  background: loading ? "rgba(37, 99, 235, 0.28)" : "rgba(15, 23, 42, 0.85)",
                  color: "#e2e8f0",
                  border: "1px solid rgba(148, 163, 184, 0.34)",
                  cursor: loading ? "wait" : "pointer",
                  fontWeight: 500,
                  fontSize: 12.5,
                  whiteSpace: "nowrap",
                }}
              >
                {loading ? "Computing..." : "Re-run"}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div style={{ padding: 12, marginBottom: 14, background: "#450a0a", border: "1px solid #991b1b", borderRadius: 10 }}>
            {error} — make sure FastAPI is running on {API_BASE}.
          </div>
        )}

        {activeStep && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(420px, 1.45fr) minmax(320px, 1fr) minmax(240px, 0.78fr)",
              gap: 16,
              alignItems: "stretch",
            }}
          >
            {/* Col 1: Heatmap */}
            <div style={{ ...cardStyle, padding: 14, display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  Street-Canyon Signal Map ({mode === "omni" ? "1-Channel" : "3-Channel Reuse"})
                </span>
                <span style={{ fontSize: 12, color: "#94a3b8" }}>
                  Grid: {mapW}m × {mapH}m
                </span>
              </div>

              <svg
                viewBox={`0 0 ${mapW} ${mapH}`}
                style={{ width: "100%", maxHeight: "56vh", borderRadius: 10, background: "#0b1324", display: "block" }}
              >
                {activeStep.sinr_points.map((pt, i) => (
                  <rect
                    key={i}
                    x={pt.x - cell / 2}
                    y={pt.y - cell / 2}
                    width={cell + 0.5}
                    height={cell + 0.5}
                    fill={sinrColor(pt.sinr, activeThreshold)}
                    opacity={0.78}
                  />
                ))}

                {(data?.buildings ?? []).map((b) => (
                  <g key={b.id}>
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#090f1d" stroke="#64748b" strokeWidth={1.5} rx={3} />
                    <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 3.5} textAnchor="middle" fill="#cbd5e1" fontSize={9.5} fontWeight={600}>
                      {formatBuildingLabel(b.id)}
                    </text>
                  </g>
                ))}

                <g pointerEvents="none">
                  {[
                    { x: mapW / 2, y: 26, label: "1ST AVE" },
                    { x: mapW / 2, y: 174, label: "MAIN STREET" },
                    { x: mapW / 2, y: 322, label: "2ND AVE" },
                  ].map((item) => (
                    <text
                      key={item.label}
                      x={item.x}
                      y={item.y}
                      textAnchor="middle"
                      fill="#f8fafc"
                      stroke="rgba(9, 15, 29, 0.9)"
                      strokeWidth={3}
                      paintOrder="stroke"
                      fontSize={9}
                      fontWeight={700}
                      letterSpacing="0.12em"
                    >
                      {item.label}
                    </text>
                  ))}
                </g>

                {activeStep.selected_poles.map((pole, idx) => (
                  <g key={`${pole.id}-${idx}`}>
                    <circle cx={pole.x} cy={pole.y} r={11.5} fill="#090f1d" opacity={0.85} />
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

                {target && (
                  <path
                    d={`M${target.x + arrowX * 44} ${target.y + arrowY * 44}L${target.x + arrowX * 14} ${target.y + arrowY * 14}m0 ${arrowY * 13}v${-arrowY * 13}h${arrowX * 13}`}
                    fill="none"
                    stroke="#fff"
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: "drop-shadow(0 0 3px #000)" }}
                  />
                )}
              </svg>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10, fontSize: 11.5, color: "#cbd5e1" }}>
                {[
                  ["#ef4444", "Dead (< 0 dB)"],
                  ["#f59e0b", `Weak (0–${activeThreshold} dB)`],
                  ["#3b82f6", `Usable (${activeThreshold}–15 dB)`],
                  ["#10b981", "Strong (≥ 15 dB)"],
                ].map(([color, label]) => (
                  <span key={label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: color, display: "inline-block" }} />
                    {label}
                  </span>
                ))}
              </div>
              <div style={{ marginTop: 4, fontSize: 11, color: "#64748b" }}>
                Dark boxes = buildings · Colored cells = streets · Numbered circles = 5G small-cell towers
              </div>
            </div>

            {/* Col 2: Tradeoff Chart */}
            <div style={{ ...cardStyle, padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
                  Dead-Zone % vs. Towers Placed
                </div>
                <div style={{ display: "flex", gap: 14, fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
                  <span><strong style={{ color: "#f87171" }}>●</strong> 1-Channel (Omni)</span>
                  <span><strong style={{ color: "#34d399" }}>●</strong> 3-Channel Reuse</span>
                </div>
              </div>
              <TradeoffChart
                omniSteps={data.omni}
                reuseSteps={data.reuse3}
                activeStepIdx={stepIdx}
                onSelectStep={setStepIdx}
              />
              <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 6 }}>
                Click any marker to inspect that step’s SINR map.
              </div>
            </div>

            {/* Col 3: Metrics & Model */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ ...cardStyle, padding: 14, outline: scene?.highlightOmni ? "3px solid #f87171" : "none" }}>
                <div style={{ fontSize: 12, color: "#94a3b8" }}>1-Channel Dead Zones</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: "#f87171", marginTop: 2 }}>
                  {omniStep?.dead_zone_pct}%
                </div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Median: {omniStep?.median_sinr_db} dB</div>
              </div>

              <div style={{ ...cardStyle, padding: 14, outline: scene?.highlightReuse ? "3px solid #34d399" : "none" }}>
                <div style={{ fontSize: 12, color: "#94a3b8" }}>3-Channel Dead Zones</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: "#34d399", marginTop: 2 }}>
                  {reuseStep?.dead_zone_pct}%
                </div>
                <div style={{ fontSize: 11.5, color: "#64748b" }}>Median: {reuseStep?.median_sinr_db} dB</div>
              </div>

              <div style={{ ...cardStyle, padding: 14, fontSize: 12, color: "#94a3b8", lineHeight: 1.55, flex: 1 }}>
                <strong style={{ color: "#e2e8f0" }}>Model:</strong> Flat 2D street grid with straight-line building blockage and greedy step-by-step tower placement.
              </div>
            </div>
          </div>
        )}
      </div>

      {playing && data && (
        <div
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            minHeight: 88,
            display: "flex",
            gap: 20,
            alignItems: "center",
            justifyContent: "center",
            padding: "13px 28px",
            background: "linear-gradient(180deg, #ffffff, #f1f5f9)",
            borderTop: "3px solid #38bdf8",
            boxShadow: "0 -10px 28px rgba(2, 6, 23, 0.42)",
            fontSize: 19,
            fontWeight: 600,
            textAlign: "center",
            color: captionTextColor(scene, mode),
          }}
        >
          {!done && (
            <div
              key={`bar-${beat}`}
              style={{
                position: "absolute",
                top: -3,
                left: 0,
                height: 3,
                width: "100%",
                background: "#1d4ed8",
                transformOrigin: "left center",
                animation: `beatProgress ${scene.secs}s linear forwards`,
              }}
            />
          )}
          <div
            key={`txt-${beat}`}
            style={{
              maxWidth: 1120,
              display: "flex",
              flexDirection: "column",
              gap: 5,
              animation: "captionFade 260ms ease-out",
            }}
          >
            <span>{typeof scene.text === "function" ? scene.text(data) : scene.text}</span>
            {scene.note && (
              <span
                style={{
                  fontStyle: "italic",
                  fontWeight: 500,
                  fontSize: 15.5,
                  color: scene.noteColor ?? "#0f172a",
                }}
              >
                {scene.note}
              </span>
            )}
          </div>
          {showActions && (
            <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={startDemo}
                style={{
                  padding: "7px 14px",
                  borderRadius: 7,
                  border: "1px solid #1d4ed8",
                  background: "#1d4ed8",
                  color: "#ffffff",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                Replay
              </button>
              <button
                type="button"
                onClick={stopDemo}
                style={{
                  padding: "7px 14px",
                  borderRadius: 7,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#0f172a",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                Exit
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}