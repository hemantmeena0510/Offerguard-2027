import { describe, expect, it } from 'vitest';
import { parseQrPayload } from './qrDecoder';

describe('parseQrPayload', () => {
  it('parses UPI payment details', () => {
    const result = parseQrPayload(
      'upi://pay?pa=scammer@ybl&pn=Placement%20Fee&am=1499',
    );

    expect(result).toMatchObject({
      isUpiIntent: true,
      upiVpa: 'scammer@ybl',
      upiPayee: 'Placement Fee',
      upiAmount: '1499',
    });
  });

  it('extracts HTTP and HTTPS URLs from non-UPI payloads', () => {
    const result = parseQrPayload(
      'https://careers.example.com/apply http://campus.example.org/register',
    );

    expect(result.isUpiIntent).toBe(false);
    expect(result.extractedUrls).toEqual([
      'https://careers.example.com/apply',
      'http://campus.example.org/register',
    ]);
  });

  it('does not throw on malformed percent-encoding in a UPI payload', () => {
    expect(() => parseQrPayload('upi://pay?pa=scammer%ZZ@ybl&pn=Placement%')).not.toThrow();
  });
});
