import { Request, Response } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../../config/supabase';

const uuidSchema = z.string().uuid();

export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

function parseCoordinate(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

function sanitizePublicPrinter<T extends Record<string, unknown>>(printer: T): T {
  return {
    ...printer,
    contact_info: null,
  };
}

export async function getPrinters(req: Request, res: Response) {
  try {
    const sort = (req.query.sort as string) || 'nearest';
    const userLat = parseCoordinate(req.query.lat, -90, 90);
    const userLng = parseCoordinate(req.query.lng, -180, 180);

    const { data: printers, error } = await supabaseAdmin
      .from('printers')
      .select('*')
      .neq('is_active', false);
    if (error) {
      return res.status(500).json({ error: { code: 'DATABASE_ERROR', message: error.message } });
    }

    const enrichedPrinters = (printers ?? []).map((p) => {
      let distance: number | null = null;
      if (userLat !== null && userLng !== null && p.lat != null && p.lng != null) {
        distance = calculateDistance(userLat, userLng, Number(p.lat), Number(p.lng));
      }
      return sanitizePublicPrinter({
        ...p,
        distance_km: distance,
      });
    });

    if (sort === 'cheapest') {
      enrichedPrinters.sort((a, b) => Number(a.price_factor) - Number(b.price_factor));
    } else if (sort === 'fastest') {
      enrichedPrinters.sort(
        (a, b) => Number(a.est_completion_hours_per_unit) - Number(b.est_completion_hours_per_unit),
      );
    } else if (userLat !== null && userLng !== null) {
      enrichedPrinters.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    }

    return res.json({ printers: enrichedPrinters });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message } });
  }
}

export async function getPrinterById(req: Request, res: Response) {
  try {
    const { id } = req.params;
    if (!id || !uuidSchema.safeParse(id).success) {
      return res
        .status(400)
        .json({ error: { code: 'VALIDATION_ERROR', message: 'Printer id must be a valid UUID' } });
    }
    const { data: printer, error } = await supabaseAdmin
      .from('printers')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !printer) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Printer not found' } });
    }
    return res.json({ printer: sanitizePublicPrinter(printer) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message } });
  }
}
