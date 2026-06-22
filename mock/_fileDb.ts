import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';

interface FileCrudOptions<T> {
  /** JSON 文件路径，相对于项目根目录，如 'mock/data/emergency-plans.json' */
  filePath: string;
  /** API 前缀，如 '/api/emergency-plans' */
  apiBase: string;
  /** 从数据项提取 ID */
  idAccessor: (item: T) => string;
  /** 文件不存在时的初始种子数据 */
  seedData?: T[];
}

export function createFileCrud<T>(options: FileCrudOptions<T>) {
  const { filePath, apiBase, idAccessor, seedData } = options;
  const fullPath = path.join(process.cwd(), filePath);

  function ensureDir() {
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  function ensureFile() {
    if (!fs.existsSync(fullPath)) {
      fs.writeFileSync(fullPath, JSON.stringify(seedData || [], null, 2), 'utf-8');
    }
  }

  function readData(): T[] {
    ensureDir();
    ensureFile();
    try {
      const raw = fs.readFileSync(fullPath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  function writeData(data: T[]): void {
    ensureDir();
    fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  }

  return {
    [`GET ${apiBase}`]: (_req: Request, res: Response) => {
      const data = readData();
      res.json({ success: true, data, total: data.length });
    },

    [`GET ${apiBase}/:id`]: (req: Request, res: Response) => {
      const data = readData();
      const item = data.find((d) => idAccessor(d) === req.params.id);
      if (!item) {
        res.status(404).json({ success: false, message: '不存在' });
        return;
      }
      res.json({ success: true, data: item });
    },

    [`POST ${apiBase}`]: (req: Request, res: Response) => {
      const data = readData();
      const newItem = req.body as T;
      data.push(newItem);
      writeData(data);
      res.json({ success: true, data: newItem });
    },

    [`PUT ${apiBase}/:id`]: (req: Request, res: Response) => {
      const data = readData();
      const idx = data.findIndex((d) => idAccessor(d) === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, message: '不存在' });
        return;
      }
      data[idx] = req.body as T;
      writeData(data);
      res.json({ success: true, data: data[idx] });
    },

    [`DELETE ${apiBase}/:id`]: (req: Request, res: Response) => {
      const data = readData();
      const idx = data.findIndex((d) => idAccessor(d) === req.params.id);
      if (idx === -1) {
        res.status(404).json({ success: false, message: '不存在' });
        return;
      }
      data.splice(idx, 1);
      writeData(data);
      res.json({ success: true });
    },
  };
}

// ═══════════════════════════════════════════════════════════════
// 单文档型 — 适用于 PRD、配置等整体 GET/PUT 场景
// ═══════════════════════════════════════════════════════════════

interface FileDocOptions<T> {
  filePath: string;
  apiBase: string;
  seedData?: T;
}

export function createFileDoc<T>(options: FileDocOptions<T>) {
  const { filePath, apiBase, seedData } = options;
  const fullPath = path.join(process.cwd(), filePath);

  function ensureDir() {
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  function ensureFile() {
    if (!fs.existsSync(fullPath)) {
      fs.writeFileSync(fullPath, JSON.stringify(seedData ?? {}, null, 2), 'utf-8');
    }
  }

  function readDoc(): T {
    ensureDir();
    ensureFile();
    try {
      const raw = fs.readFileSync(fullPath, 'utf-8');
      return JSON.parse(raw) as T;
    } catch {
      return {} as T;
    }
  }

  function writeDoc(data: T): void {
    ensureDir();
    fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  }

  return {
    [`GET ${apiBase}`]: (_req: Request, res: Response) => {
      res.json({ success: true, data: readDoc() });
    },

    [`PUT ${apiBase}`]: (req: Request, res: Response) => {
      writeDoc(req.body as T);
      res.json({ success: true });
    },
  };
}
