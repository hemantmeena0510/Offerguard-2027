import type { AnomalyLogEntry, ScanResult } from '../types/scan';
import { SEED_ANOMALY_LOGS } from './presets';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const DEFAULT_CAMPUS_TAG = 'IIIT Sonepat · Campus Pool';
const VALID_VECTORS: readonly AnomalyLogEntry['vector'][] = [
  'WHATSAPP_TEXT',
  'QR_QUISHING',
  'PHISHING_URL',
  'EMAIL_OFFER',
];
const VALID_RISK_LEVELS: readonly AnomalyLogEntry['riskLevel'][] = ['LOW', 'MEDIUM', 'HIGH'];
const VALID_STATUSES: readonly AnomalyLogEntry['status'][] = [
  'MONITORING',
  'SPIKE_DETECTED',
  'REPORTED_1930',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isVector(value: unknown): value is AnomalyLogEntry['vector'] {
  return typeof value === 'string' && VALID_VECTORS.some((vector) => vector === value);
}

function isRiskLevel(value: unknown): value is AnomalyLogEntry['riskLevel'] {
  return typeof value === 'string' && VALID_RISK_LEVELS.some((riskLevel) => riskLevel === value);
}

function isStatus(value: unknown): value is AnomalyLogEntry['status'] {
  return typeof value === 'string' && VALID_STATUSES.some((status) => status === value);
}

export function riskAwareAnomalyStatus(
  riskLevel: AnomalyLogEntry['riskLevel'],
  hitCount: number,
  currentStatus: AnomalyLogEntry['status'],
): AnomalyLogEntry['status'] {
  if (riskLevel === 'LOW') return 'MONITORING';
  if (currentStatus === 'REPORTED_1930') return currentStatus;
  if (hitCount >= 3) return 'SPIKE_DETECTED';
  return currentStatus;
}

function mapCampusThreatRow(value: unknown): AnomalyLogEntry {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.fingerprint !== 'string'
    || !isVector(value.vector)
    || typeof value.risk_score !== 'number'
    || !isRiskLevel(value.risk_level)
    || (value.campus_tag !== null && typeof value.campus_tag !== 'string')
    || typeof value.top_signal !== 'string'
    || typeof value.hit_count !== 'number'
    || !isStatus(value.status)
    || typeof value.last_seen_at !== 'string') {
    throw new Error('Supabase returned an invalid campus threat record.');
  }

  return {
    id: value.id,
    timestamp: value.last_seen_at,
    fingerprint: value.fingerprint,
    vector: value.vector,
    riskScore: value.risk_score,
    riskLevel: value.risk_level,
    campusTag: value.campus_tag ?? DEFAULT_CAMPUS_TAG,
    topSignal: value.top_signal,
    hitCount: value.hit_count,
    status: riskAwareAnomalyStatus(value.risk_level, value.hit_count, value.status),
  };
}

function getTopSignal(result: ScanResult): string {
  return result.signals[0]?.title.slice(0, 160) || 'No matched signal';
}

export async function fetchCampusAnomalies(): Promise<AnomalyLogEntry[]> {
  if (!isSupabaseConfigured || !supabase) return [...SEED_ANOMALY_LOGS];

  const { data, error } = await supabase
    .from('campus_threat_logs')
    .select('id, fingerprint, vector, risk_score, risk_level, campus_tag, top_signal, hit_count, status, last_seen_at')
    .order('last_seen_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(`Could not load campus threat logs: ${error.message}`);
  return (data ?? []).map(mapCampusThreatRow);
}

export async function recordAnonymousScan(
  result: ScanResult,
  campusTag = DEFAULT_CAMPUS_TAG,
): Promise<AnomalyLogEntry> {
  const timestamp = new Date().toISOString();
  const entryCampusTag = campusTag.trim().slice(0, 100) || DEFAULT_CAMPUS_TAG;
  const topSignal = getTopSignal(result);

  if (!isSupabaseConfigured || !supabase) {
    return {
      id: result.fingerprint,
      timestamp,
      fingerprint: result.fingerprint,
      vector: result.vector,
      riskScore: result.score,
      riskLevel: result.riskLevel,
      campusTag: entryCampusTag,
      topSignal,
      hitCount: 1,
      status: riskAwareAnomalyStatus(result.riskLevel, 1, 'MONITORING'),
    };
  }

  const { data, error } = await supabase.rpc('increment_threat_hit', {
    p_fingerprint: result.fingerprint,
    p_vector: result.vector,
    p_risk_score: result.score,
    p_risk_level: result.riskLevel,
    p_campus_tag: entryCampusTag,
    p_top_signal: topSignal,
  });

  if (error) throw new Error(`Could not record anonymous scan: ${error.message}`);
  return mapCampusThreatRow(data);
}

interface EdgeInspectionResponse {
  finalUrl?: unknown;
  statusCode?: unknown;
  redirectCount?: unknown;
  ssrfBlocked?: unknown;
  reason?: unknown;
}

export async function inspectUrlViaEdge(url: string): Promise<{
  ok: boolean;
  finalUrl?: string;
  redirectCount?: number;
  ssrfBlocked?: boolean;
  note: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      ssrfBlocked: false,
      note: 'URL inspection is unavailable because Supabase is not configured.',
    };
  }

  const { data, error } = await supabase.functions.invoke<EdgeInspectionResponse>('inspect-offer', {
    body: { url },
  });
  if (error) {
    return { ok: false, ssrfBlocked: false, note: `URL inspection failed: ${error.message}` };
  }
  if (!data) {
    return { ok: false, ssrfBlocked: false, note: 'URL inspection returned no result.' };
  }

  const finalUrl = typeof data.finalUrl === 'string' ? data.finalUrl : undefined;
  const redirectCount = typeof data.redirectCount === 'number' ? data.redirectCount : undefined;
  const ssrfBlocked = typeof data.ssrfBlocked === 'boolean' ? data.ssrfBlocked : false;
  const statusCode = typeof data.statusCode === 'number' ? data.statusCode : 0;
  const reason = typeof data.reason === 'string' ? data.reason : undefined;

  return {
    ok: !ssrfBlocked && !reason && statusCode >= 200 && statusCode < 400,
    ...(finalUrl ? { finalUrl } : {}),
    ...(redirectCount !== undefined ? { redirectCount } : {}),
    ssrfBlocked,
    note: reason ?? (ssrfBlocked
      ? 'The destination was blocked by the SSRF guard.'
      : `Destination responded with HTTP ${statusCode}.`),
  };
}
