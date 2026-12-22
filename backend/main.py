"""FastAPI entrypoint for SolarSure."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Optional

from fastapi import FastAPI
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
    promised_annual_kwh: float = Field(..., ge=100.0, le=200000.0)


class DiscomPreviewRequest(EstimateRequest):
    connections_count: int = Field(default=1, ge=1, le=200)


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
    return predictor.check_quote(
        circle=req.circle,
        division=req.division,
        capacity_kwp=req.capacity_kwp,
        promised_annual_kwh=req.promised_annual_kwh,
        tariff=req.tariff,
        phase=req.phase,
    )


@app.post("/api/discom-preview")
def post_discom_preview(req: DiscomPreviewRequest) -> dict:
    return predictor.discom_preview(req.model_dump())


@app.get("/api/model-proof")
def get_model_proof() -> dict:
    return predictor.model_proof()
