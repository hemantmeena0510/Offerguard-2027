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

interface DestinationCheck {
  addresses: string[];
  ssrfBlocked: boolean;
  reason?: string;
}

interface HeadResponse {
  statusCode: number;
  location: string | null;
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
    || (first === 192 && second === 0 && (third === 2 || (third === 0 && octets[3] !== 9 && octets[3] !== 10)))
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

function isValidIp(address: string): boolean {
  const normalized = address.replace(/^\[|\]$/g, '');
  return parseIpv4(normalized) !== null || parseIpv6(normalized) !== null;
}

function isNoDnsDataError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const dnsError = error as { ares_code?: unknown; code?: unknown; name?: unknown; message?: unknown };
  const identifiers = [dnsError.ares_code, dnsError.code, dnsError.name];
  return identifiers.some((value) => value === 'ENODATA' || value === 'NoData')
    || (typeof dnsError.message === 'string' && /\bENODATA\b/i.test(dnsError.message));
}

function isDnsNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const dnsError = error as { ares_code?: unknown; code?: unknown; name?: unknown; message?: unknown };
  const codes = [dnsError.ares_code, dnsError.code, dnsError.name];
  return codes.some((code) =>
    typeof code === 'string' && ['NOTFOUND', 'ENOTFOUND', 'NXDOMAIN', 'NotFound'].includes(code),
  ) || (typeof dnsError.message === 'string' && /\b(?:ENOTFOUND|NXDOMAIN)\b/i.test(dnsError.message));
}

async function resolveDnsAddresses(host: string, recordType: 'A' | 'AAAA'): Promise<string[]> {
  return await Deno.resolveDns(host, recordType);
}

async function destinationIsSafe(hostname: string): Promise<DestinationCheck> {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return {
      addresses: [],
      ssrfBlocked: true,
      reason: 'Local hostnames are not allowed.',
    };
  }
  if (isBlockedIp(host)) {
    return {
      addresses: [],
      ssrfBlocked: true,
      reason: 'Private, loopback, and reserved IP addresses are not allowed.',
    };
  }
  if (isValidIp(host)) {
    return { addresses: [host], ssrfBlocked: false };
  }

  const [ipv4Result, ipv6Result] = await Promise.allSettled([
    resolveDnsAddresses(host, 'A'),
    resolveDnsAddresses(host, 'AAAA'),
  ]);
  const addresses = Array.from(new Set([
    ...(ipv4Result.status === 'fulfilled' ? ipv4Result.value : []),
    ...(ipv6Result.status === 'fulfilled' ? ipv6Result.value : []),
  ]));

  if (addresses.some((address) => isValidIp(address) && isBlockedIp(address))) {
    return {
      addresses: [],
      ssrfBlocked: true,
      reason: 'The destination resolves to a private, loopback, or reserved IP address.',
    };
  }
  const publicAddresses = addresses.filter(isValidIp);
  if (publicAddresses.length > 0) {
    return { addresses: publicAddresses, ssrfBlocked: false };
  }

  const dnsResults = [ipv4Result, ipv6Result];
  const allNotFound = dnsResults.every(
    (result) => result.status === 'rejected' && isDnsNotFoundError(result.reason),
  );
  const allNoRecords = dnsResults.every((result) =>
    result.status === 'fulfilled'
      ? result.value.length === 0
      : isNoDnsDataError(result.reason) || isDnsNotFoundError(result.reason),
  );
  const reason = allNotFound
    ? 'Could not resolve destination DNS (domain not found) — verify domain manually.'
    : allNoRecords
      ? 'Could not resolve destination DNS — no A or AAAA records; verify domain manually.'
      : 'Could not resolve destination DNS — resolver unavailable or transient error; verify domain manually.';
  return {
    addresses: [],
    ssrfBlocked: false,
    reason,
  };
}

async function writeAll(connection: Deno.Conn, data: Uint8Array): Promise<void> {
  let written = 0;
  while (written < data.length) {
    const bytesWritten = await connection.write(data.subarray(written));
    if (bytesWritten === 0) throw new Error('The destination connection closed while writing.');
    written += bytesWritten;
  }
}

async function requestHead(
  url: URL,
  address: string,
  signal: AbortSignal,
): Promise<HeadResponse> {
  const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
  const connectionOptions: Deno.ConnectOptions = {
    hostname: address.replace(/^\[|\]$/g, ''),
    port,
    transport: 'tcp',
    signal,
  };
  let connection = await Deno.connect(connectionOptions);
  let connectionClosed = false;
  const closeConnection = () => {
    if (connectionClosed) return;
    connectionClosed = true;
    connection.close();
  };
  signal.addEventListener('abort', closeConnection, { once: true });

  try {
    if (signal.aborted) throw new Error('URL inspection was aborted.');
    if (url.protocol === 'https:') {
      connection = await Deno.startTls(connection, {
        hostname: url.hostname.replace(/^\[|\]$/g, ''),
      });
      connectionClosed = false;
      if (signal.aborted) throw new Error('URL inspection was aborted.');
    }

    const requestTarget = `${url.pathname}${url.search}` || '/';
    const request = [
      `HEAD ${requestTarget} HTTP/1.1`,
      `Host: ${url.host}`,
      'User-Agent: OfferGuard URL Inspector',
      'Connection: close',
      '',
      '',
    ].join('\r\n');
    await writeAll(connection, new TextEncoder().encode(request));

    let responseLength = 0;
    let responseText = '';
    const decoder = new TextDecoder();
    const buffer = new Uint8Array(4_096);
    while (responseLength < 16_384) {
      const bytesRead = await connection.read(buffer);
      if (bytesRead === null) break;
      const chunk = buffer.slice(0, bytesRead);
      responseLength += bytesRead;
      responseText += decoder.decode(chunk, { stream: true });
      if (responseText.includes('\r\n\r\n')) break;
    }

    const headerEnd = responseText.indexOf('\r\n\r\n');
    if (headerEnd < 0) throw new Error('The destination returned invalid HTTP headers.');
    const headerLines = responseText.slice(0, headerEnd).split('\r\n');
    const statusMatch = headerLines[0].match(/^HTTP\/\d(?:\.\d)?\s+(\d{3})(?:\s|$)/);
    if (!statusMatch) throw new Error('The destination returned an invalid HTTP status line.');
    const locationLine = headerLines.find((line) => /^location:/i.test(line));
    return {
      statusCode: Number(statusMatch[1]),
      location: locationLine?.slice(locationLine.indexOf(':') + 1).trim() ?? null,
    };
  } finally {
    signal.removeEventListener('abort', closeConnection);
    closeConnection();
  }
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

    const destination = await destinationIsSafe(currentUrl.hostname);
    if (destination.reason) {
      return {
        finalUrl: currentUrl.href,
        statusCode: 0,
        redirectCount,
        isHttps: currentUrl.protocol === 'https:',
        ssrfBlocked: destination.ssrfBlocked,
        reason: destination.reason,
      };
    }

    let response: HeadResponse | undefined;
    let lastConnectionError: unknown;
    for (const address of destination.addresses) {
      try {
        response = await requestHead(currentUrl, address, signal);
        break;
      } catch (error) {
        lastConnectionError = error;
        if (signal.aborted) throw error;
      }
    }
    if (!response) {
      throw lastConnectionError ?? new Error('No public destination address was available.');
    }

    const location = response.location;
    if (location && [301, 302, 303, 307, 308].includes(response.statusCode)) {
      if (redirectCount >= MAX_REDIRECTS) {
        return {
          finalUrl: currentUrl.href,
          statusCode: response.statusCode,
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
          statusCode: response.statusCode,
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
      statusCode: response.statusCode,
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
