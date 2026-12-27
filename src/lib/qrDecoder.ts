import jsQR from 'jsqr';
import type { QrDecodeResult } from '../types/scan';

export const URL_REGEX = /https?:\/\/[^\s"'<>]+/gi;

export function extractCleanUrls(text: string): string[] {
  return (text.match(URL_REGEX) ?? [])
    .map((url) => url.replace(/[.,);!?]+$/, ''))
    .filter((url) => url.length > 0);
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseQrPayload(raw: string): QrDecodeResult {
  const trimmed = raw.trim();
  const isUpiIntent = /^upi:\/\/pay/i.test(trimmed);

  let upiVpa: string | undefined;
  let upiPayee: string | undefined;
  let upiAmount: string | undefined;

  if (isUpiIntent) {
    try {
      const normalized = trimmed.replace(/^upi:\/\//i, 'https://upi.local/');
      const parsed = new URL(normalized);
      upiVpa = parsed.searchParams.get('pa') ?? undefined;
      upiPayee = parsed.searchParams.get('pn') ?? undefined;
      upiAmount = parsed.searchParams.get('am') ?? undefined;
    } catch {
      // Fallback regex if query string is malformed
      const paMatch = trimmed.match(/[?&]pa=([^&]+)/i);
      const pnMatch = trimmed.match(/[?&]pn=([^&]+)/i);
      const amMatch = trimmed.match(/[?&]am=([^&]+)/i);
      upiVpa = paMatch ? safeDecodeURIComponent(paMatch[1]) : undefined;
      upiPayee = pnMatch ? safeDecodeURIComponent(pnMatch[1]) : undefined;
      upiAmount = amMatch ? safeDecodeURIComponent(amMatch[1]) : undefined;
    }
  }

  const extractedUrls = extractCleanUrls(trimmed);

  return {
    rawPayload: trimmed,
    isUpiIntent,
    upiVpa,
    upiPayee,
    upiAmount,
    extractedUrls,
  };
}

export async function decodeQrFromImageFile(file: File): Promise<QrDecodeResult> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas context is unavailable.');
  }

  const imageBitmap = await createImageBitmap(file);
  canvas.width = imageBitmap.width;
  canvas.height = imageBitmap.height;

  try {
    ctx.drawImage(imageBitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height);

    if (!decoded || !decoded.data) {
      throw new Error('No readable QR code found in this image. Try a clearer crop.');
    }

    return parseQrPayload(decoded.data);
  } finally {
    imageBitmap.close();
  }
}