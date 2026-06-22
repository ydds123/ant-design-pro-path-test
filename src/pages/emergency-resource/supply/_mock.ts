import type { Request, Response } from 'express';
import { initialBaseData, initialInspectionData, initialAvailabilityData, initialCompletenessData } from './constants';
import type { SupplyBase, SupplyInspection, SupplyAvailability, SupplyCompleteness } from './data.d';

let bases = [...initialBaseData];
let inspections = [...initialInspectionData];
let availabilities = [...initialAvailabilityData];
let completenesses = [...initialCompletenessData];

export default {
  'GET /api/supply/bases': (_req: Request, res: Response) => {
    res.json({ data: bases });
  },
  'POST /api/supply/base': (req: Request, res: Response) => {
    const item = req.body as SupplyBase;
    bases.push(item);
    res.json({ success: true, data: item });
  },
  'PUT /api/supply/base': (req: Request, res: Response) => {
    const item = req.body as SupplyBase;
    bases = bases.map((b) => (b.id === item.id ? item : b));
    res.json({ success: true, data: item });
  },
  'DELETE /api/supply/base': (req: Request, res: Response) => {
    const { id } = req.query;
    bases = bases.filter((b) => b.id !== id);
    res.json({ success: true });
  },

  'GET /api/supply/inspections': (_req: Request, res: Response) => {
    res.json({ data: inspections });
  },
  'POST /api/supply/inspection': (req: Request, res: Response) => {
    const item = req.body as SupplyInspection;
    inspections.push(item);
    res.json({ success: true, data: item });
  },
  'PUT /api/supply/inspection': (req: Request, res: Response) => {
    const item = req.body as SupplyInspection;
    inspections = inspections.map((i) => (i.id === item.id ? item : i));
    res.json({ success: true, data: item });
  },
  'DELETE /api/supply/inspection': (req: Request, res: Response) => {
    const { id } = req.query;
    inspections = inspections.filter((i) => i.id !== id);
    res.json({ success: true });
  },

  'GET /api/supply/availabilities': (_req: Request, res: Response) => {
    res.json({ data: availabilities });
  },
  'POST /api/supply/availability': (req: Request, res: Response) => {
    const item = req.body as SupplyAvailability;
    availabilities.push(item);
    res.json({ success: true, data: item });
  },
  'PUT /api/supply/availability': (req: Request, res: Response) => {
    const item = req.body as SupplyAvailability;
    availabilities = availabilities.map((a) => (a.id === item.id ? item : a));
    res.json({ success: true, data: item });
  },
  'DELETE /api/supply/availability': (req: Request, res: Response) => {
    const { id } = req.query;
    availabilities = availabilities.filter((a) => a.id !== id);
    res.json({ success: true });
  },

  'GET /api/supply/completenesses': (_req: Request, res: Response) => {
    res.json({ data: completenesses });
  },
  'POST /api/supply/completeness': (req: Request, res: Response) => {
    const item = req.body as SupplyCompleteness;
    completenesses.push(item);
    res.json({ success: true, data: item });
  },
  'PUT /api/supply/completeness': (req: Request, res: Response) => {
    const item = req.body as SupplyCompleteness;
    completenesses = completenesses.map((c) => (c.id === item.id ? item : c));
    res.json({ success: true, data: item });
  },
  'DELETE /api/supply/completeness': (req: Request, res: Response) => {
    const { id } = req.query;
    completenesses = completenesses.filter((c) => c.id !== id);
    res.json({ success: true });
  },
};
