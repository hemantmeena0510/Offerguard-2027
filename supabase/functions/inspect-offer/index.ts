const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 4_000;

interface InspectionResult {
  finalUrl: string;
  statusCode: number;
  redirectCount: number;
  isHttps: boolean;
  ssrfBlocked: boolean;
  reason?: string;
}

function jsonResponse(body: InspectionResult, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: CORS_HEADERS });
}

function failureResult(reason: string): InspectionResult {
  return {
    finalUrl: '',
    statusCode: 0,
    redirectCount: 0,
    isHttps: false,
    ssrfBlocked: false,
    reason,
  };
}

function parseIpv4(address: string): number[] | null {
  const parts = address.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) {
    return null;
  }

  const octets = parts.map(Number);
  return octets.every((octet) => octet >= 0 && octet <= 255) ? octets : null;
}

function isBlockedIpv4(address: string): boolean {
  const octets = parseIpv4(address);
  if (!octets) return false;

  const [first, second, third] = octets;
  return first === 0
    || first === 10
    || first === 127
    || first >= 224
    || (first === 100 && second >= 64 && second <= 127)
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 0)
    || (first === 192 && second === 0 && third === 2)
    || (first === 192 && second === 88 && third === 99)
    || (first === 192 && second === 168)
    || (first === 198 && (second === 18 || second === 19))
    || (first === 198 && second === 51 && third === 100)
    || (first === 203 && second === 0 && third === 113);
}

function parseIpv6(address: string): number[] | null {
  let normalized = address.toLowerCase();
  if (normalized.includes('%')) return null;

  if (normalized.includes('.')) {
    const lastColon = normalized.lastIndexOf(':');
    const ipv4 = parseIpv4(normalized.slice(lastColon + 1));
    if (!ipv4) return null;
    const high = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const low = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const parseHalf = (half: string): number[] | null => {
    if (!half) return [];
    const groups = half.split(':');
    if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
    return groups.map((group) => Number.parseInt(group, 16));
  };

  const left = parseHalf(halves[0]);
  const right = parseHalf(halves[1] ?? '');
  if (!left || !right) return null;

  const missingGroups = 8 - left.length - right.length;
  if ((halves.length === 1 && missingGroups !== 0) || missingGroups < 0) return null;
  return [...left, ...Array<number>(missingGroups).fill(0), ...right];
}

function isBlockedIp(address: string): boolean {
  const normalized = address.replace(/^\[|\]$/g, '');
  if (parseIpv4(normalized)) return isBlockedIpv4(normalized);

  const groups = parseIpv6(normalized);
  if (!groups) return false;

  const allZeroPrefix = groups.slice(0, 6).every((group) => group === 0);
  const isIpv4Mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  const isUnspecifiedOrLoopback = groups.slice(0, 7).every((group) => group === 0);
  const isUniqueLocal = (groups[0] & 0xfe00) === 0xfc00;
  const isLinkLocal = (groups[0] & 0xffc0) === 0xfe80;
  const isMulticast = (groups[0] & 0xff00) === 0xff00;
  const isTranslationPrefix = groups[0] === 0x0064 && groups[1] === 0xff9b;
  const isTeredo = groups[0] === 0x2001 && groups[1] === 0;
  const isSixToFour = groups[0] === 0x2002;
  const isDocumentation = groups[0] === 0x2001 && groups[1] === 0x0db8;
  const isNotGlobalUnicast = groups[0] < 0x2000 || groups[0] >= 0x4000;

  return isIpv4Mapped
    || (isUnspecifiedOrLoopback && groups[7] <= 1)
    || allZeroPrefix
    || isUniqueLocal
    || isLinkLocal
    || isMulticast
    || isTranslationPrefix
    || isTeredo
    || isSixToFour
    || isDocumentation
    || isNotGlobalUnicast;
}

function isNoDnsDataError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const dnsError = error as { ares_code?: unknown; code?: unknown };
  return dnsError.ares_code === 'ENODATA' || dnsError.code === 'ENODATA';
}

async function resolveDnsAddresses(host: string, recordType: 'A' | 'AAAA'): Promise<string[]> {
  try {
    return await Deno.resolveDns(host, recordType);
  } catch (error) {
    if (isNoDnsDataError(error)) return [];
    throw error;
  }
}

async function destinationIsSafe(hostname: string): Promise<string | null> {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return 'Local hostnames are not allowed.';
  }
  if (isBlockedIp(host)) return 'Private, loopback, and reserved IP addresses are not allowed.';
  if (parseIpv4(host) || host.includes(':')) return null;

  let addresses: string[];
  try {
    // ENODATA is normal for single-stack hosts; any other DNS failure blocks the destination.
    const [ipv4Addresses, ipv6Addresses] = await Promise.all([
      resolveDnsAddresses(host, 'A'),
      resolveDnsAddresses(host, 'AAAA'),
    ]);
    addresses = [...ipv4Addresses, ...ipv6Addresses];
  } catch {
    return 'DNS resolution failed; the destination was blocked.';
  }

  if (addresses.length === 0) return 'The destination could not be safely resolved.';
  if (addresses.some(isBlockedIp)) {
    return 'The destination resolves to a private, loopback, or reserved IP address.';
  }
  return null;
}

async function inspectTarget(startUrl: URL, signal: AbortSignal): Promise<InspectionResult> {
  let currentUrl = startUrl;
  let redirectCount = 0;

  while (true) {
    if (currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') {
      return {
        finalUrl: currentUrl.href,
        statusCode: 0,
        redirectCount,
        isHttps: currentUrl.protocol === 'https:',
        ssrfBlocked: true,
        reason: 'Only HTTP and HTTPS URLs are allowed.',
      };
    }

    if (currentUrl.username || currentUrl.password) {
      return {
        finalUrl: currentUrl.href,
        statusCode: 0,
        redirectCount,
        isHttps: currentUrl.protocol === 'https:',
        ssrfBlocked: true,
        reason: 'URLs containing credentials are not allowed.',
      };
    }

    const blockedReason = await destinationIsSafe(currentUrl.hostname);
    if (blockedReason) {
      return {
        finalUrl: currentUrl.href,
        statusCode: 0,
        redirectCount,
        isHttps: currentUrl.protocol === 'https:',
        ssrfBlocked: true,
        reason: blockedReason,
      };
    }

    const response = await fetch(currentUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal,
      headers: { 'User-Agent': 'OfferGuard URL Inspector' },
    });

    const location = response.headers.get('location');
    if (location && [301, 302, 303, 307, 308].includes(response.status)) {
      if (redirectCount >= MAX_REDIRECTS) {
        return {
          finalUrl: currentUrl.href,
          statusCode: response.status,
          redirectCount,
          isHttps: currentUrl.protocol === 'https:',
          ssrfBlocked: false,
          reason: 'The destination exceeded the redirect limit.',
        };
      }

      try {
        currentUrl = new URL(location, currentUrl);
      } catch {
        return {
          finalUrl: currentUrl.href,
          statusCode: response.status,
          redirectCount,
          isHttps: currentUrl.protocol === 'https:',
          ssrfBlocked: false,
          reason: 'The destination returned an invalid redirect.',
        };
      }
      redirectCount += 1;
      continue;
    }

    return {
      finalUrl: currentUrl.href,
      statusCode: response.status,
      redirectCount,
      isHttps: currentUrl.protocol === 'https:',
      ssrfBlocked: false,
    };
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse(failureResult('Method not allowed.'), 405);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(failureResult('Request body must be valid JSON.'), 400);
  }
  if (!body || typeof body !== 'object' || !('url' in body) || typeof body.url !== 'string') {
    return jsonResponse(failureResult('A URL string is required.'), 400);
  }
  if (body.url.length === 0 || body.url.length > 2_048) {
    return jsonResponse(failureResult('The URL must contain between 1 and 2048 characters.'), 400);
  }

  let startUrl: URL;
  try {
    startUrl = new URL(body.url);
  } catch {
    return jsonResponse(failureResult('The URL is invalid.'), 400);
  }

  const controller = new AbortController();
  let timeoutId: number | undefined;
  const timeout = new Promise<InspectionResult>((resolve) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      resolve({
        finalUrl: startUrl.href,
        statusCode: 0,
        redirectCount: 0,
        isHttps: startUrl.protocol === 'https:',
        ssrfBlocked: false,
        reason: 'URL inspection timed out after 4 seconds.',
      });
    }, REQUEST_TIMEOUT_MS);
  });

  try {
    const result = await Promise.race([inspectTarget(startUrl, controller.signal), timeout]);
    return jsonResponse(result);
  } catch {
    return jsonResponse({
      finalUrl: startUrl.href,
      statusCode: 0,
      redirectCount: 0,
      isHttps: startUrl.protocol === 'https:',
      ssrfBlocked: false,
      reason: 'The destination could not be reached.',
    }, 502);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
});
