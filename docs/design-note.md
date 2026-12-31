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
- **Grid:** Flat `400 m × 340 m` street grid with six rectangular buildings (`B1`–`B6`).
- **Sampling:** Receivers every `8 m` on open streets; candidate poles buffered `12 m` from building walls.
- **Frequency:** `fc = 3.5 GHz`; distance floored at `4.0 m` to prevent blow-ups under a pole.

### Signal Drop & Building Blockage
For every pair of receiver point and candidate pole, the backend checks whether the straight line between them crosses any building edge.  
Based on that line-of-sight check, it computes Path Loss (PL) in decibels (dB) using constants inspired by 3GPP Urban Micro (UMi) :

- **LOS (clear line of sight):** $PL_{\text{LOS}} = 32.4 + 20.0\log_{10}(d) + 20.0\log_{10}(f_c)$
- **NLOS (building-blocked):** $PL_{\text{NLOS}} = 35.3 + 22.4\log_{10}(d) + 21.3\log_{10}(f_c) + 12.0$

  - `d` is the distance from the tower to the point on the street, in meters.
  - `fc` is the carrier frequency, the radio frequency the tower transmits on, in gigahertz. Here it is 3.5 GHz, a common 5G band.

The extra 12.0 dB penalty approximates a signal bending around or attenuating through a building rather than
arriving directly.  
Because these values are stored in a 2D gain `matrix G` (rows = receivers, columns = candidate poles), looking up a new
pole layout is just slicing columns out of `G`.

### Converting to Linear Power & Computing SINR
Decibels are logarithmic, so you cannot add two interfering signals directly in dBm (decibels relative to 1 milliwatt).  
The backend first converts each received signal into milliwatts (mW):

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
