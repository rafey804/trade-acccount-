import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

export async function GET() {
  try {
    const dataDir = path.join(process.cwd(), 'python-service', 'data');
    const entries = await fs.readdir(dataDir);
    const datasets = entries.filter((f) => f.toLowerCase().endsWith('.csv')).sort();
    return NextResponse.json({ datasets });
  } catch {
    return NextResponse.json({ datasets: [] });
  }
}

