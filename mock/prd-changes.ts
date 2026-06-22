import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

const CHANGES_FILE = path.join('E:', 'claude-code', '项目开发', 'prd-changes.jsonl');

export default {
  'POST /api/prd/changes': (req: Request, res: Response) => {
    const dir = path.dirname(CHANGES_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const row = JSON.stringify({ ...req.body, ts: new Date().toISOString() });
    fs.appendFileSync(CHANGES_FILE, row + '\n');
    res.json({ success: true });
  },
};
