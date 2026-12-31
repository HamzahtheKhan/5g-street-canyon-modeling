<div style="font-family: 'Segoe UI', Arial, sans-serif; color: #1f2937;">
<h1 style="color: #0f172a; margin-bottom: 6px;"># Why Adding More 5G Towers Can Make Dead Zones Worse</h1>
<div style="color: #475569; font-size: 14px; margin-bottom: 6px;">  
**2D Street-Canyon Signal & Interference Simulator :: Design Note** 
</div>  
<div style="color: #64748b; font-size: 12px; margin-bottom: 20px;">  
Author: Hamzah Khan | Status: Phase 1 Complete (`v0.1-phase1`) | Updated: December 2026
</div>
</div>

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
- **Grid:** Flat `400 m × 340 m` street grid with six rectangular buildings (`B1`–`B6`).
- **Sampling:** Receivers every `8 m` on open streets; candidate poles buffered `12 m` from building walls.
- **Frequency:** `fc = 3.5 GHz`; distance floored at `4.0 m` to prevent blow-ups under a pole.

### Path Loss (3GPP TR 38.901 UMi-inspired)
Straight-line segment intersection checks whether each receiver–pole path crosses a building edge:

- **LOS (clear line of sight):** `PL_LOS = 32.4 + 20.0 * log10(d) + 20.0 * log10(fc)`
- **NLOS (building-blocked):** `PL_NLOS = 35.3 + 22.4 * log10(d) + 21.3 * log10(fc) + 12.0`

Gains are stored in a 2D matrix `G` (receivers × candidate poles) so evaluating a layout only slices columns out of `G`.

### Linear Power & SINR
Power must be summed in milliwatts (linear), not dBm (logarithmic):

$$P_{\text{rx, mW}} = 10^{(P_{\text{tx, dBm}} + G_{\text{dB}}) / 10}$$

At each receiver, the strongest pole is the desired signal $S$, other active poles on the same channel sum into interference $I$, and thermal noise defaults to $-95\text{ dBm}$ ($N$):

$$\text{SINR}_{\text{linear}} = \frac{S}{I + N}, \qquad \text{SINR}_{\text{dB}} = 10\log_{10}(\text{SINR}_{\text{linear}})$$

### Greedy Tower Placement
For steps `1 .. max_poles`, the backend tests each unused candidate pole, recomputes SINR across the street grid, and selects the spot with the lowest dead-zone % (`SINR < sinr_threshold_db`, default `5.0 dB`; tie-break: highest median SINR).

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
