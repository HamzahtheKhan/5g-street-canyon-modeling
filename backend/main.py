import math
import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="5G Street-Canyon Modeling API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_BUILDINGS = [
    {"id": "Building#1", "x": 45, "y": 45, "w": 75, "h": 95},
    {"id": "Building#2", "x": 162, "y": 45, "w": 75, "h": 95},
    {"id": "Building#3", "x": 280, "y": 45, "w": 75, "h": 95},
    {"id": "Building#4", "x": 45, "y": 200, "w": 75, "h": 95},
    {"id": "Building#5", "x": 162, "y": 200, "w": 75, "h": 95},
    {"id": "Building#6", "x": 280, "y": 200, "w": 75, "h": 95},
]

MAP_WIDTH = 400
MAP_HEIGHT = 340
CELL_SIZE = 8

CARRIER_GHZ = 3.5
POLE_HEIGHT_M = 10.0
USER_HEIGHT_M = 1.5
BREAKPOINT_M = 4 * (POLE_HEIGHT_M - 1.0) * (USER_HEIGHT_M - 1.0) * CARRIER_GHZ * 1e9 / 3.0e8


class OptimizeRequest(BaseModel):
    max_poles: int = 10
    sinr_threshold_db: float = 5.0
    tx_power_dbm: float = 33.0
    noise_floor_dbm: float = -95.0
    mode: str = "omni"


def point_in_building(x: float, y: float, buildings: list[dict], pad: float = 0.0) -> bool:
    for b in buildings:
        if (
            b["x"] - pad <= x <= b["x"] + b["w"] + pad
            and b["y"] - pad <= y <= b["y"] + b["h"] + pad
        ):
            return True
    return False


def _ccw(ax: float, ay: float, bx: float, by: float, cx: float, cy: float) -> bool:
    return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax)


def _segments_intersect(
    ax: float, ay: float, bx: float, by: float, cx: float, cy: float, dx: float, dy: float
) -> bool:
    return (
        _ccw(ax, ay, cx, cy, dx, dy) != _ccw(bx, by, cx, cy, dx, dy)
        and _ccw(ax, ay, bx, by, cx, cy) != _ccw(ax, ay, bx, by, dx, dy)
    )


def segment_blocked(
    x1: float, y1: float, x2: float, y2: float, buildings: list[dict]
) -> bool:
    for b in buildings:
        x0, y0, w, h = b["x"], b["y"], b["w"], b["h"]
        edges = [
            (x0, y0, x0 + w, y0),
            (x0 + w, y0, x0 + w, y0 + h),
            (x0 + w, y0 + h, x0, y0 + h),
            (x0, y0 + h, x0, y0),
        ]
        for ex1, ey1, ex2, ey2 in edges:
            if _segments_intersect(x1, y1, x2, y2, ex1, ey1, ex2, ey2):
                return True
    return False


def path_loss_db(dist_2d_m: float, blocked: bool) -> float:
    """3GPP TR 38.901 Table 7.4.1-1, UMi street canyon, without shadow fading."""
    d2 = max(dist_2d_m, 10.0)
    height_gap = POLE_HEIGHT_M - USER_HEIGHT_M
    d3 = math.hypot(d2, height_gap)
    frequency_term = 20.0 * math.log10(CARRIER_GHZ)

    if d2 <= BREAKPOINT_M:
        los = 32.4 + 21.0 * math.log10(d3) + frequency_term
    else:
        los = (32.4 + 40.0 * math.log10(d3) + frequency_term
               - 9.5 * math.log10(BREAKPOINT_M**2 + height_gap**2))

    if not blocked:
        return los

    nlos = (35.3 * math.log10(d3) + 22.4 + 21.3 * math.log10(CARRIER_GHZ)
            - 0.3 * (USER_HEIGHT_M - 1.5))
    return max(los, nlos)


def build_gain_matrix(
    receivers: np.ndarray, candidates: np.ndarray, buildings: list[dict]
) -> np.ndarray:
    gain_db = np.zeros((len(receivers), len(candidates)), dtype=float)

    for j, (tx_x, tx_y) in enumerate(candidates):
        for i, (rx_x, rx_y) in enumerate(receivers):
            blocked = segment_blocked(tx_x, tx_y, rx_x, rx_y, buildings)
            gain_db[i, j] = -path_loss_db(math.hypot(rx_x - tx_x, rx_y - tx_y), blocked)

    return gain_db


def compute_sinr_db(
    selected_indices: list[int],
    gain_db: np.ndarray,
    tx_power_dbm: float,
    noise_floor_dbm: float,
    mode: str,
) -> np.ndarray:
    if not selected_indices:
        return np.full(gain_db.shape[0], -30.0, dtype=float)

    rx_mw = 10.0 ** ((tx_power_dbm + gain_db[:, selected_indices]) / 10.0)
    noise_mw = 10.0 ** (noise_floor_dbm / 10.0)

    best_signal = np.max(rx_mw, axis=1)
    total_rx = np.sum(rx_mw, axis=1)

    if mode == "reuse3":
        channels = np.array([pos % 3 for pos in range(len(selected_indices))])
        best_ch = channels[np.argmax(rx_mw, axis=1)]
        same_ch_mask = channels[None, :] == best_ch[:, None]
        same_ch_rx = np.sum(rx_mw * same_ch_mask, axis=1)
        interference_mw = np.maximum(same_ch_rx - best_signal, 0.0)
    else:
        interference_mw = np.maximum(total_rx - best_signal, 0.0)

    sinr_linear = best_signal / (interference_mw + noise_mw)
    return 10.0 * np.log10(np.maximum(sinr_linear, 1e-12))


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/compare")
def compare(req: OptimizeRequest):
    buildings = DEFAULT_BUILDINGS
    rx_x = np.arange(CELL_SIZE, MAP_WIDTH, CELL_SIZE, dtype=float)
    rx_y = np.arange(CELL_SIZE, MAP_HEIGHT, CELL_SIZE, dtype=float)
    receivers = np.array(
        [(x, y) for y in rx_y for x in rx_x if not point_in_building(x, y, buildings)]
    )

    cand_x = np.arange(20, MAP_WIDTH - 10, 60, dtype=float)
    cand_y = np.arange(20, MAP_HEIGHT - 10, 60, dtype=float)
    candidates = np.array(
        [(x, y) for y in cand_y for x in cand_x if not point_in_building(x, y, buildings, pad=12.0)]
    )

    G = build_gain_matrix(receivers, candidates, buildings)
    limit = min(req.max_poles, len(candidates))

    def run_mode(mode_name: str):
        selected: list[int] = []
        remaining = list(range(len(candidates)))
        steps = []
        for step in range(1, limit + 1):
            best_idx, best_dead, best_med = None, 101.0, -999.0
            for idx in remaining:
                sinr = compute_sinr_db(
                    selected + [idx], G, req.tx_power_dbm, req.noise_floor_dbm, mode_name
                )
                dead = float(100.0 * np.mean(sinr < req.sinr_threshold_db))
                med = float(np.median(sinr))
                if (dead, -med) < (best_dead, -best_med):
                    best_idx, best_dead, best_med = idx, dead, med

            selected.append(best_idx)
            remaining.remove(best_idx)
            sinr = compute_sinr_db(
                selected, G, req.tx_power_dbm, req.noise_floor_dbm, mode_name
            )
            steps.append({
                "step": step,
                "selected_poles": [
                    {
                        "id": i,
                        "x": float(candidates[i][0]),
                        "y": float(candidates[i][1]),
                        "channel": (pos % 3) + 1 if mode_name == "reuse3" else 1,
                    }
                    for pos, i in enumerate(selected)
                ],
                "dead_zone_pct": round(best_dead, 1),
                "median_sinr_db": round(best_med, 1),
                "sinr_points": [
                    {"x": float(receivers[i][0]), "y": float(receivers[i][1]), "sinr": round(float(sinr[i]), 1)}
                    for i in range(len(receivers))
                ],
            })
        return steps

    return {
        "buildings": buildings,
        "map_width": MAP_WIDTH,
        "map_height": MAP_HEIGHT,
        "cell_size": CELL_SIZE,
        "sinr_threshold_db": req.sinr_threshold_db,
        "matrix_shape": list(G.shape),
        "omni": run_mode("omni"),
        "reuse3": run_mode("reuse3"),
    }