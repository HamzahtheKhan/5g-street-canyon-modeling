# Why Adding More 5G Towers Can Make Dead Zones Worse
**2D Street-Canyon Signal & Interference Simulator :: Design Note**  
Author: Hamzah Khan | Status: Phase 1 Complete (`v0.1-phase1`) | Updated: December 2026

---

## 1. Purpose
This 2D simulator tests a practical wireless trade-off; placing more 5G small-cell poles on the same channel in a dense street canyon does not monotonically improve coverage. Beyond a point, dead zones actually rebound because the extra poles start drowning each other out.

The app compares two setups as towers are added one at a time:
- **`omni` (1-channel):** all poles share one frequency channel.
- **`reuse3` (3-channel reuse):** poles cycle across three non-overlapping channels (`channel = pos % 3`).

A FastAPI + NumPy backend handles path loss, SINR, and greedy placement;  
a React frontend renders the heatmap, dead-zone curve, and Shannon throughput estimates.

---

## 2. Model & Math
- **Grid:** Flat `400 m × 340 m` street grid with six rectangular buildings.
- **Sampling:** Receivers every `8 m` on open streets; candidate poles at least `12 m` from building walls.
- **Frequency:** `fc = 3.5 GHz`.
- **Heights:** Pole `10 m`, user `1.5 m`.

### Signal Drop & Building Blockage
For every receiver and candidate pole, the backend checks whether the straight line between them crosses a building edge. It then computes path loss using the 3GPP TR 38.901 Urban Micro (UMi) street-canyon formulas:

- **LOS, up to about 210 m:** `PL_LOS = 32.4 + 21.0*log10(d3D) + 20.0*log10(fc)`
- **LOS, beyond about 210 m:** `PL_LOS = 32.4 + 40.0*log10(d3D) + 20.0*log10(fc) - 9.5*log10(d_BP^2 + (h_pole - h_user)^2)`
- **NLOS (building-blocked):** `PL_NLOS = max(PL_LOS, 35.3*log10(d3D) + 22.4 + 21.3*log10(fc) - 0.3*(h_user - 1.5))`

Where:
- `d3D` is the straight-line distance in meters from antenna to user, including the height difference. Horizontal distance is treated as at least `10 m`.
- `fc` is the carrier frequency in GHz.
- `d_BP` is the breakpoint distance, about `210 m` for these heights and frequency.
- `h_pole` and `h_user` are the antenna heights in meters.

Path loss is how much the signal weakens on the way, so the channel gain is `G_dB = -PL`. These values are stored in a gain matrix `G` (rows = receivers, columns = candidate poles), so testing a new pole layout only needs a selection of columns.

### Converting to Linear Power & Computing SINR
Decibels are logarithmic, so interfering signals cannot be added directly in dBm. The backend first converts each received signal into milliwatts:

$$P_{\text{rx, mW}} = 10^{(P_{\text{tx, dBm}} + G_{\text{dB}}) / 10}$$

Transmit power defaults to `33 dBm`. At each receiver, the strongest pole is the desired signal $S$, other poles on the same channel add up to interference $I$, and noise $N$ defaults to $-95\text{ dBm}$, also converted to milliwatts:

$$\text{SINR}_{\text{linear}} = \frac{S}{I + N}, \qquad \text{SINR}_{\text{dB}} = 10\log_{10}(\text{SINR}_{\text{linear}})$$

### Greedy Tower Placement
For each step up to `max_poles`, the backend tests every unused candidate pole and picks the one with the lowest dead-zone % (`SINR < sinr_threshold_db`, default `5 dB`). Ties go to the highest median SINR. Poles already placed do not move.

---

## 3. Known Limitations
- **2D geometry only:** no 3D reflections, shadow fading, antenna downtilt/sectoring, or user mobility.
- **Threshold vs. legend mismatch:** backend dead-zone % uses `sinr_threshold_db` (`5 dB`), while the heatmap colors red below `0 dB`.
- **Independent greedy paths:** `omni` and `reuse3` pick pole coordinates separately, so differences mix placement and channel reuse.
- **Throughput estimate scope:** the frontend compares `omni` vs. `reuse3` using a capped Shannon spectral-efficiency estimate (`share * min(log2(1 + SINR_linear), 7.4)`, `1/3` share for `reuse3`), not measured 5G Mbps.

---

## 4. Roadmap
- **Phase 2 (`v0.2-phase2`):** align heatmap red cutoff with `sinr_threshold_db`, add a fixed-pole comparison toggle (`reuse3` evaluated on `omni` coordinates), and test a second street layout.
- **Phase 3 (Optional ML):** train a lightweight surrogate model to predict SINR maps from geometry, or benchmark greedy placement against simulated annealing/RL.

---

## 5. Run Locally
```bash
# Backend (from backend/)
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000

# Frontend (from frontend/, second terminal)
npm install
npm run dev
