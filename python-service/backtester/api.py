"""
FastAPI Router for the Multi-Strategy Quantitative Backtesting Lab.
Endpoints:
- POST /api/backtest/run
- GET  /api/backtest/results
- GET  /api/backtest/datasets
"""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from .runner import BacktestRunner

router = APIRouter(prefix="/api/backtest", tags=["Backtest Lab"])

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
runner = BacktestRunner()


@router.get("/datasets")
async def list_datasets():
    """List available CSV datasets in python-service/data/."""
    if not DATA_DIR.exists():
        return {"datasets": []}
    files = sorted([f.name for f in DATA_DIR.glob("*.csv")])
    return {"datasets": files}


@router.get("/results")
async def get_cached_results():
    """Return the most recent cached backtest results."""
    cache_path = runner.RESULTS_CACHE_PATH
    if not cache_path.exists():
        raise HTTPException(status_code=404, detail="No backtest results cached yet. Run a backtest first.")
    with open(cache_path, "r", encoding="utf-8") as f:
        return json.load(f)


@router.post("/run")
async def run_backtest(
    file: Optional[UploadFile] = File(None),
    dataset_name: Optional[str] = Form(None),
    symbol: str = Form("XAUUSD"),
    risk_per_trade: float = Form(0.005),
    starting_balance: float = Form(100000.0),
    max_drawdown_pct: float = Form(0.03),
    daily_loss_limit_pct: float = Form(0.03),
    spread: float = Form(0.25),
    commission: float = Form(7.0),
):
    """Run all 5 institutional SMC/ICT strategies on uploaded CSV or server dataset."""
    config = {
        "symbol": symbol,
        "risk_per_trade": risk_per_trade,
        "starting_balance": starting_balance,
        "max_drawdown_pct": max_drawdown_pct,
        "daily_loss_limit_pct": daily_loss_limit_pct,
        "spread": spread,
        "commission": commission,
    }

    temp_path: Optional[str] = None
    try:
        if file is not None and file.filename:
            suffix = Path(file.filename).suffix or ".csv"
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                content = await file.read()
                tmp.write(content)
                temp_path = tmp.name
            target_csv = Path(temp_path)
        else:
            fname = dataset_name or "XAUUSD_1m_sample.csv"
            target_csv = DATA_DIR / fname
            if not target_csv.exists():
                raise HTTPException(status_code=404, detail=f"Dataset not found: {fname}")

        results = runner.run(target_csv, config=config, save_cache=True)
        return results
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Backtest execution failed: {exc}") from exc
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError:
                pass

