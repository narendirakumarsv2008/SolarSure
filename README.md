# SolarSure — Team WattNext

> **Odisha Energy Innovation Hackathon 2027 · Problem 5: Rooftop Solar Adoption Acceleration Platform**

SolarSure is a calibrated rooftop solar estimator and deterministic Odisha net-metering bill engine learned from 1,100 real Odisha rooftop-solar consumers (`rooftop_solar_monthly`).

## Architecture & NDA Compliance
- **Zero raw utility data in GitHub:** Masked utility `.parquet` / `.csv` files stay strictly local (`.gitignore` excludes `data/`, `statement_5/`, `*.parquet`, `*.csv`). Only serialized `HistGradientBoostingRegressor` quantile weights (`P10 / P50 / P90`) and k-anonymized aggregated circle/tariff benchmarks are stored under `backend/artifacts/`.
- **ML + Deterministic Math Separation:**
  - `ml/01_audit_and_train.py`: Audits the local Odisha dataset, trains quantile gradient-boosted models (`P10`, `P50`, `P90`) calibrated against PVGIS/NASA POWER seasonal irradiance priors, and benchmarks against a group-average baseline (`WAPE 18.39%` vs. `21.34%` baseline on unseen active validation rows; `73.9%` P10–P90 empirical coverage).
  - `backend/bill_engine.py`: Plain-Python Odisha tariff slab, net-metering carry-forward, and PM Surya Ghar subsidy calculator ("no AI in the maths").
  - `backend/main.py`: FastAPI service exposing `/api/metadata`, `/api/estimate`, `/api/quote-check`, `/api/discom-preview`, and `/api/model-proof`.
  - `frontend/`: Next.js + Tailwind CSS + Recharts UI featuring **Tab 1: Household SolarSure Calculator** (P10–P90 shaded generation fan chart, before/after monthly bill comparison, 12-month optional bill inputs, right-sizing advice, and plain-Python 12-month ledger).

## Running Locally

### 1. Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.
