"""
CLI Runner for Multi-Strategy Quantitative Backtesting Engine.
Usage:
    python python-service/backtester/run_cli.py --file python-service/data/XAUUSD_1m_sample.csv
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Ensure python-service root is on sys.path
PYTHON_SERVICE_DIR = Path(__file__).resolve().parent.parent
if str(PYTHON_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(PYTHON_SERVICE_DIR))

from backtester.runner import BacktestRunner


def main() -> None:
    parser = argparse.ArgumentParser(description="Run all 5 institutional SMC/ICT strategies on OHLCV CSV.")
    parser.add_argument("--file", required=True, help="Path to 1m OHLCV CSV file")
    parser.add_argument("--symbol", default="XAUUSD", help="Trading symbol (default: XAUUSD)")
    parser.add_argument("--balance", type=float, default=100000.0, help="Starting balance (default: 100000)")
    parser.add_argument("--risk", type=float, default=0.005, help="Risk per trade fraction (default: 0.005 = 0.5%%)")
    parser.add_argument("--max-dd", type=float, default=0.03, help="Max drawdown fraction (default: 0.03 = 3%%)")
    parser.add_argument("--spread", type=float, default=0.25, help="Spread in price units (default: 0.25)")
    parser.add_argument("--commission", type=float, default=7.0, help="Commission $/lot round-trip (default: 7.0)")
    parser.add_argument("--output", default=None, help="Optional path to save full JSON output")
    args = parser.parse_args()

    config = {
        "symbol": args.symbol,
        "starting_balance": args.balance,
        "risk_per_trade": args.risk,
        "max_drawdown_pct": args.max_dd,
        "daily_loss_limit_pct": args.max_dd,
        "spread": args.spread,
        "commission": args.commission,
    }

    runner = BacktestRunner()
    results = runner.run(args.file, config=config, save_cache=True)

    print("\n" + "=" * 96)
    print(f" BACKTEST LAB SUMMARY | Symbol: {args.symbol} | Candles: {results['dataset_candles']:,}")
    print("=" * 96)
    header = f"{'Rank':<5} {'Strategy':<36} {'Trades':<7} {'WR%':<7} {'PF':<6} {'Net $':<11} {'DD%':<7} {'Score':<7} {'Prop'}"
    print(header)
    print("-" * 96)
    for r in results["strategy_results"]:
        status = "PASS" if r["prop_firm_passed"] else "BREACH"
        print(
            f"#{r['rank']:<4} {r['strategy_name']:<36} {r['total_trades']:<7} "
            f"{r['win_rate']:<7.1f} {r['profit_factor']:<6.2f} {r['net_profit']:<11,.2f} "
            f"{r['max_drawdown_pct']:<7.2f} {r['prop_firm_score']:<7.1f} {status}"
        )
    print("-" * 96)
    best = results["best_strategy"]
    print(f" #1 WINNER: {best['name']}")
    for reason in best["reasons"]:
        print(f"   - {reason}")
    print("=" * 96 + "\n")

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(results, f, indent=2, default=str)
        print(f"Saved JSON results to {out_path}")


if __name__ == "__main__":
    main()

