import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const PYTHON_URL = process.env.PYTHON_SERVICE_URL || 'http://127.0.0.1:8765';

export async function GET() {
  try {
    // Try FastAPI first
    try {
      const res = await fetch(`${PYTHON_URL}/api/backtest/results`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        return NextResponse.json(await res.json());
      }
    } catch {
      // Fallback to cached JSON file on disk
    }

    const cachePath = path.join(
      process.cwd(),
      'python-service',
      'data',
      'last_backtest_results.json'
    );
    const raw = await fs.readFile(cachePath, 'utf-8');
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json(
      { error: 'No cached backtest results found' },
      { status: 404 }
    );
  }
}

