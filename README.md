# Why Adding More 5G Towers Can Make Dead Zones Worse

A 2D street-canyon simulator comparing 1-channel omnidirectional towers against 3-channel frequency reuse at 3.5 GHz, built with FastAPI, NumPy, and React.

## What It Shows
- 3GPP TR 38.901 UMi-inspired LOS and building-blocked (NLOS) path loss at 3.5 GHz
- Linear-mW SINR (`S / (I + N)`) across open street cells
- Greedy step-by-step tower placement and dead-zone vs. tower-count trade-offs
- Capped Shannon throughput estimates accounting for `1/3` per-channel spectrum sharing in `reuse3`
- [Design note & technical reference (PDF)](docs/5G-Street-Canyon-README-Design-Doc.pdf)

## Run Locally
Backend:

    cd backend
    python -m venv .venv
    .venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
    python -m pip install -r requirements.txt
    python -m uvicorn main:app --reload --port 8000

Frontend (second terminal):

    cd frontend
    npm install
    npm run dev

Open `http://localhost:5173` (the app calls `http://127.0.0.1:8000/api/compare`).

## Limitations & Scope
- Flat 2D street geometry (`400m x 340m`, `B1`–`B6`) with straight-line building blockage only
- No 3D reflections, shadow fading, antenna downtilt/sectoring, or user mobility
- Throughput values are capped Shannon spectral-efficiency estimates, not full 5G link/MAC measurements
- Greedy `reuse3` placement can choose different coordinates than `omni` until a fixed-pole toggle is added
