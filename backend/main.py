"""FastAPI entrypoint for SolarSure."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent))
from predictor import SolarSurePredictor

app = FastAPI(
    title="SolarSure API",
    description="Calibrated rooftop solar estimator and exact Odisha bill engine.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

predictor = SolarSurePredictor()


class EstimateRequest(BaseModel):
    circle: str
    division: str
    tariff: str = "DOM_OTH"
    phase: str = "1Ph"
    capacity_kwp: float = Field(default=3.0, ge=0.5, le=50.0)
    sanc_load_kw: float = Field(default=3.0, ge=0.5, le=100.0)
    avg_monthly_kwh: Optional[float] = Field(default=280.0, ge=0.0, le=50000.0)
    monthly_consumption_kwh: Optional[list[float]] = None
    quote_cost_inr: Optional[float] = Field(default=None, ge=10000.0, le=10000000.0)


class QuoteCheckRequest(BaseModel):
    circle: str
    division: str
    tariff: str = "DOM_OTH"
    phase: str = "1Ph"
    capacity_kwp: float = Field(default=3.0, ge=0.5, le=50.0)
    promised_annual_kwh: Optional[float] = Field(default=None, ge=100.0, le=200000.0)
    claimed_monthly_savings_inr: Optional[float] = Field(default=None, ge=50.0, le=500000.0)


class DiscomPreviewRequest(EstimateRequest):
    connections_count: int = Field(default=1, ge=1, le=200)


class BatchRow(BaseModel):
    division: str
    sub_division: str = ""
    section: str = "Unspecified"
    ucrate_cat: str = "DOM_OTH"
    phase: str = Field(default="1Ph", pattern="^(1Ph|3Ph|HT)$")
    sanc_load: float = Field(..., ge=0.5, le=100.0)
    sol_inst_pack: float = Field(..., ge=0.5, le=50.0)


class BatchRequest(BaseModel):
    rows: list[BatchRow] = Field(..., min_length=1, max_length=200)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "solarsure"}


@app.get("/api/metadata")
def get_metadata() -> dict:
    return predictor.metadata()


@app.post("/api/estimate")
def post_estimate(req: EstimateRequest) -> dict:
    return predictor.estimate_household(req.model_dump())


@app.post("/api/quote-check")
def post_quote_check(req: QuoteCheckRequest) -> dict:
    if req.promised_annual_kwh is None and req.claimed_monthly_savings_inr is None:
        raise HTTPException(
            status_code=422,
            detail="Provide promised_annual_kwh or claimed_monthly_savings_inr",
        )
    return predictor.check_quote(
        circle=req.circle,
        division=req.division,
        capacity_kwp=req.capacity_kwp,
        promised_annual_kwh=req.promised_annual_kwh,
        claimed_monthly_savings_inr=req.claimed_monthly_savings_inr,
        tariff=req.tariff,
        phase=req.phase,
    )


@app.post("/api/discom-preview")
def post_discom_preview(req: DiscomPreviewRequest) -> dict:
    return predictor.discom_preview(req.model_dump())


@app.post("/api/discom-batch")
def post_discom_batch(req: BatchRequest) -> dict:
    lookup = {d: c for c, ds in predictor.benchmarks["circles"].items() for d in ds}
    out = []
    for r in req.rows:
        circle = lookup.get(r.division, "")
        preview = predictor.discom_preview(
            {
                "circle": circle,
                "division": r.division,
                "tariff": r.ucrate_cat,
                "phase": r.phase,
                "capacity_kwp": r.sol_inst_pack,
                "sanc_load_kw": r.sanc_load,
                "avg_monthly_kwh": None,
            }
        )
        out.append({**r.model_dump(), **preview, "known_division": bool(circle)})
    return {"results": out}


@app.get("/api/model-proof")
def get_model_proof() -> dict:
    return predictor.model_proof()
