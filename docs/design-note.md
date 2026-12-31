# Why Adding More 5G Towers Can Make Dead Zones Worse
**2D Street-Canyon Signal & Interference Simulator :: Design Note**  
Author: Hamzah Khan | Status: Phase 1 Complete (`v0.1-phase1`) | Updated: December 2026

---

## 1. Purpose
This 2D simulator tests a practical wireless trade-off; placing more 5G small-cell poles on the same channel in a dense street canyon does not always improve coverage. In this model one pole gives 0% dead zones; each added same-channel pole interferes with the others, and dead zones grow (14.8% at 4 poles, 26.4% at 10).

The app compares two setups as towers are added one at a time:
- **`omni` (1-channel):** all poles share one frequency channel.
- **`reuse3` (3-channel reuse):** poles cycle across three non-overlapping channels (`channel = pos % 3`).

A FastAPI + NumPy backend handles path loss, SINR, and greedy placement;  
a React frontend renders the heatmap, dead-zone curve, and Shannon throughput estimates.

---

## 2. Model & Math
- **Grid:** Flat `400 m × 340 m` street grid with six rectangular buildings (`Building#1`–`Building#6`).
- **Sampling:** Receivers every `8 m` on open streets; candidate poles buffered `12 m` from building walls.
- **Radio settings:** `fc = 3.5 GHz`, transmit power `33 dBm`, pole height `10 m`, user height `1.5 m`; horizontal distance is at least `10 m`.

### Signal Drop & Building Blockage
For every pair of receiver point and candidate pole, the backend checks whether the straight line between them crosses any building edge.  
Path loss (PL), in decibels (dB), follows the 3GPP TR 38.901 Urban Micro (UMi) street-canyon model (Table 7.4.1-1), without shadow fading:

**LOS (clear line of sight), up to the breakpoint (about 210 m):**

$$PL_{\text{LOS}} = 32.4 + 21\log_{10}(d) + 20\log_{10}(f_c)$$

**LOS beyond the breakpoint:**

$$PL_{\text{LOS}} = 32.4 + 40\log_{10}(d) + 20\log_{10}(f_c) - 9.5\log_{10}(d_{BP}^2 + (h_{BS} - h_{UT})^2)$$

**NLOS (building-blocked):**

$$PL_{\text{NLOS}} = \max\big(PL_{\text{LOS}},\ 35.3\log_{10}(d) + 22.4 + 21.3\log_{10}(f_c) - 0.3(h_{UT} - 1.5)\big)$$


Where:
- `d` is the 3D distance in meters from the top of the pole to the user.
- `fc` is the carrier frequency in gigahertz (3.5, a common 5G band).
- `h_BS` and `h_UT` are the pole and user heights in meters.
- `d_BP` is the breakpoint distance, where signal starts to fall off faster.

Because these values are stored in a 2D gain `matrix G` (rows = receivers, columns = candidate poles), looking up a new
pole layout is just slicing columns out of `G`.

### Converting to Linear Power & Computing SINR
Decibels are logarithmic, so you cannot add two interfering signals directly in dBm (decibels relative to 1 milliwatt).  
The backend first converts each received signal into milliwatts (mW):

$$P_{\text{rx, mW}} = 10^{(P_{\text{tx, dBm}} + G_{\text{dB}}) / 10}$$

At each receiver, the strongest pole is the desired signal $S$, other active poles on the same channel sum into interference $I$, and the noise floor defaults to $-95\text{ dBm}$ ($N$):

$$\text{SINR}_{\text{linear}} = \frac{S}{I + N}, \qquad \text{SINR}_{\text{dB}} = 10\log_{10}(\text{SINR}_{\text{linear}})$$

### Greedy Tower Placement
For steps `1 .. max_poles`, the backend tests each unused candidate pole, recomputes SINR across the street grid, and selects the spot with the lowest dead-zone % (`SINR < sinr_threshold_db`, default `5.0 dB`; tie-break: highest median SINR).

---

## 3. Known Limitations
- **2D geometry only:** no 3D reflections, shadow fading, antenna downtilt/sectoring, or user mobility.
- **What counts as a dead zone:** the dead-zone % includes every cell below `sinr_threshold_db` (`5 dB`), which is both the orange and the red cells on the map.
- **Independent greedy paths:** `omni` and `reuse3` pick pole coordinates separately, so differences mix placement and channel reuse.
- **Throughput estimate scope:** the frontend compares `omni` vs. `reuse3` using a capped Shannon spectral-efficiency estimate (`share * min(log2(1 + SINR_linear), 7.4)`, `1/3` share for `reuse3`), not measured 5G Mbps.

---

## 4. Roadmap
- **Phase 2 (`v0.2-phase2`):** add configurable RF inputs and layout presets, add a fixed-pole comparison toggle (`reuse3` evaluated on `omni` coordinates).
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
```
