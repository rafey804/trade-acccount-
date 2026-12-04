import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);
const PYTHON_URL = process.env.PYTHON_SERVICE_URL || 'http://127.0.0.1:8765';

export async function POST(req: NextRequest) {
  let tempFilePath: string | null = null;
  try {
    const formData = await req.formData();

    // 1. Try FastAPI service first
    try {
      const res = await fetch(`${PYTHON_URL}/api/backtest/run`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data);
      }
      const errText = await res.text();
      if (res.status < 500) {
        return NextResponse.json({ error: errText }, { status: res.status });
      }
    } catch {
      // Fall through to local Python CLI runner if FastAPI isn't running
    }

    // 2. Fallback: spawn local Python CLI runner
    const rootDir = process.cwd();
    const pyExe = path.join(rootDir, 'python-service', '.venv', 'Scripts', 'python.exe');
    const cliPath = path.join(rootDir, 'python-service', 'backtester', 'run_cli.py');
    const dataDir = path.join(rootDir, 'python-service', 'data');

    const uploadedFile = formData.get('file') as File | null;
    const datasetName = (formData.get('dataset_name') as string) || 'XAUUSD_1m_sample.csv';
    const symbol = (formData.get('symbol') as string) || 'XAUUSD';
    const risk = (formData.get('risk_per_trade') as string) || '0.005';
    const balance = (formData.get('starting_balance') as string) || '100000';
    const maxDd = (formData.get('max_drawdown_pct') as string) || '0.03';
    const spread = (formData.get('spread') as string) || '0.25';
    const commission = (formData.get('commission') as string) || '7';

    let csvPath = path.join(dataDir, datasetName);
    if (uploadedFile && uploadedFile.size > 0) {
      tempFilePath = path.join(os.tmpdir(), `backtest_${Date.now()}_${uploadedFile.name}`);
      const buffer = Buffer.from(await uploadedFile.arrayBuffer());
      await fs.writeFile(tempFilePath, buffer);
      csvPath = tempFilePath;
    }

    const outJson = path.join(dataDir, 'last_backtest_results.json');
    await execFileAsync(
      pyExe,
      [
        cliPath,
        '--file', csvPath,
        '--symbol', symbol,
        '--balance', balance,
        '--risk', risk,
        '--max-dd', maxDd,
        '--spread', spread,
        '--commission', commission,
        '--output', outJson,
      ],
      { cwd: path.join(rootDir, 'python-service'), timeout: 120_000 }
    );

    const raw = await fs.readFile(outJson, 'utf-8');
    return NextResponse.json(JSON.parse(raw));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backtest execution failed';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (tempFilePath) {
      await fs.unlink(tempFilePath).catch(() => {});
    }
  }
}

