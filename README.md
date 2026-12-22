<<<<<<< HEAD
# Why Adding More 5G Towers Can Make Dead Zones Worse

2D street-canyon simulator comparing 1-channel omnidirectional poles against 3-channel frequency reuse using FastAPI, NumPy, and React.

- **Design Note & README (PDF):** [docs/5G-Street-Canyon-README-Design-Doc.docx.pdf](./docs/5G-Street-Canyon-README-Design-Doc.pdf)
- **Status:** Phase 1 complete (`v0.1-phase1`); Phase 2 targeted early 2027.

## Run Locally

Backend (`backend/`):
```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
=======
# CanyonRF (GridCell-5G)

Street-canyon 5G coverage and interference simulator built with a **FastAPI + NumPy** backend and a **React + SVG** frontend.

## What It Demonstrates
- 3GPP TR 38.901 UMi-style line-of-sight / non-line-of-sight path loss across building footprints
- Channel-gain matrix `G` and greedy pole placement
- Why uncoordinated omni-directional densification can cause dead zones to rebound from co-channel interference, and how a 3-channel reuse toggle mitigates it

## Scope & Limitations
This is a deterministic modeling/simulation prototype—not a trained ML surrogate or commercial ray-tracer. Static OpenStreetMap/GeoJSON footprint import is planned as a later extension.

## Run Locally
### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
fastapi dev main.py
>>>>>>> ee40583 (Phase 1: add backend, frontend, and docs)
