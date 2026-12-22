# Why Adding More 5G Towers Can Make Dead Zones Worse

2D street-canyon simulator comparing 1-channel omnidirectional poles against 3-channel frequency reuse using FastAPI, NumPy, and React.

- **Design Note & README (PDF):** [docs/5G-Street-Canyon-README-Design-Doc.docx.pdf](./docs/5G-Street-Canyon-README-Design-Doc.pdf)
- **Status:** Phase 1 complete (`v0.1-phase1`); Phase 2 targeted early 2027.

## Run Locally

Backend (`backend/`):
```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
