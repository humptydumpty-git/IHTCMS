type ClaimedDelivery = {
  delivery_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  payload: { title?: string; body?: string; tag?: string };
};

const encoder = new TextEncoder();
const base64UrlAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
type Bytes = Uint8Array;

function arrayBuffer(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

function base64UrlEncode(value: Uint8Array): string {
  let output = '';
  for (let i = 0; i < value.length; i += 3) {
    const a = value[i];
    const hasB = i + 1 < value.length;
    const hasC = i + 2 < value.length;
    const b = hasB ? value[i + 1] : 0;
    const c = hasC ? value[i + 2] : 0;
    output += base64UrlAlphabet[a >> 2];
    output += base64UrlAlphabet[((a & 3) << 4) | (b >> 4)];
    if (hasB) output += base64UrlAlphabet[((b & 15) << 2) | (c >> 6)];
    if (hasC) output += base64UrlAlphabet[c & 63];
  }
  return output;
}

function base64UrlDecode(value: string): Bytes {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function concatBytes(...parts: Bytes[]): Bytes {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

async function hmacSha256(keyBytes: Bytes, message: Bytes): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', arrayBuffer(keyBytes), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, arrayBuffer(message)));
}

async function hkdfExpand(prk: Bytes, info: Bytes, size: number): Promise<Bytes> {
  const blocks: Bytes[] = [];
  let previous: Bytes = new Uint8Array();
  let length = 0;
  for (let counter = 1; length < size; counter += 1) {
    previous = await hmacSha256(prk, concatBytes(previous, info, new Uint8Array([counter])));
    blocks.push(previous);
    length += previous.length;
  }
  return concatBytes(...blocks).slice(0, size);
}

async function webPushBody(payload: unknown, p256dhText: string, authText: string): Promise<Bytes> {
  const receiverKey = await crypto.subtle.importKey(
    'raw', arrayBuffer(base64UrlDecode(p256dhText)), { name: 'ECDH', namedCurve: 'P-256' }, false, [],
  );
  const ephemeral = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const senderPublicKey = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, ephemeral.privateKey, 256));
  const receiverPublicKey = base64UrlDecode(p256dhText);
  const authenticationSecret = base64UrlDecode(authText);
  const authPrk = await hmacSha256(authenticationSecret, sharedSecret);
  const keyInfo = concatBytes(encoder.encode('WebPush: info\0'), receiverPublicKey, senderPublicKey);
  const inputKeyMaterial = await hkdfExpand(authPrk, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmacSha256(salt, inputKeyMaterial);
  const contentKey = await hkdfExpand(prk, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(prk, encoder.encode('Content-Encoding: nonce\0'), 12);
  const plain = concatBytes(encoder.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const recordSize = 4096;
  if (plain.length + 16 > recordSize) throw new Error('Push payload exceeds the supported record size.');

  const aesKey = await crypto.subtle.importKey('raw', arrayBuffer(contentKey), { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: arrayBuffer(nonce), tagLength: 128 }, aesKey, arrayBuffer(plain)));
  const recordSizeBytes = new Uint8Array([0, 0, 16, 0]);
  return concatBytes(salt, recordSizeBytes, new Uint8Array([senderPublicKey.length]), senderPublicKey, ciphertext);
}

async function createVapidToken(endpoint: string, privateJwk: JsonWebKey, subject: string): Promise<string> {
  const audience = new URL(endpoint).origin;
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = base64UrlEncode(encoder.encode(JSON.stringify({ aud: audience, exp: now + 12 * 60 * 60, sub: subject })));
  const signingInput = `${header}.${claims}`;
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, arrayBuffer(encoder.encode(signingInput))));
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

function allowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
  const hostname = url.hostname.toLowerCase();
  return hostname === 'fcm.googleapis.com'
    || hostname === 'push.services.mozilla.com'
    || hostname.endsWith('.push.services.mozilla.com')
    || hostname.endsWith('.push.apple.com');
}

async function rpc<T>(supabaseUrl: string, anonKey: string, name: string, args: Record<string, unknown>): Promise<T> {
  const baseUrl = supabaseUrl.endsWith('/') ? supabaseUrl.slice(0, -1) : supabaseUrl;
  const response = await fetch(`${baseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`RPC ${name} returned HTTP ${response.status}`);
  }
  return await response.json() as T;
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const suppliedSecret = request.headers.get('x-ihtcms-push-token') ?? '';
  if (!/^[a-f0-9]{64}$/i.test(suppliedSecret)) return json({ error: 'Not authorized' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const privateJwkText = Deno.env.get('WEB_PUSH_VAPID_PRIVATE_JWK');
  const publicKey = Deno.env.get('WEB_PUSH_VAPID_PUBLIC_KEY');
  const subject = Deno.env.get('WEB_PUSH_VAPID_SUBJECT');
  if (!supabaseUrl || !anonKey || !privateJwkText || !publicKey || !subject) {
    return json({ error: 'Push delivery is not configured' }, 503);
  }

  let privateJwk: JsonWebKey;
  try {
    const privateJwkValue = privateJwkText.trim();
    const privateJwkJson = privateJwkValue.startsWith('{')
      ? privateJwkValue
      : new TextDecoder().decode(base64UrlDecode(privateJwkValue));
    privateJwk = JSON.parse(privateJwkJson) as JsonWebKey;
  } catch {
    return json({ error: 'Push signing configuration is invalid' }, 503);
  }

  let claimed: unknown;
  try {
    claimed = await rpc<unknown>(supabaseUrl, anonKey, 'claim_ihtcms_push_deliveries', {
      _worker_secret: suppliedSecret,
      _batch_size: 100,
    });
  } catch (error) {
    console.error('IHTCMS push dispatcher could not claim due deliveries:', error instanceof Error ? error.message : 'Unknown RPC error');
    return json({ error: 'Due notifications could not be claimed' }, 503);
  }

  const deliveries = (Array.isArray(claimed) ? claimed : []) as ClaimedDelivery[];
  let sent = 0;
  let failed = 0;
  await Promise.all(deliveries.map(async (delivery) => {
    let status = -1;
    try {
      if (!allowedPushEndpoint(delivery.endpoint)) throw new Error('Push endpoint host is not permitted.');
      const payload = {
        title: typeof delivery.payload?.title === 'string' ? delivery.payload.title.slice(0, 120) : 'IHTCMS update',
        body: typeof delivery.payload?.body === 'string' ? delivery.payload.body.slice(0, 400) : 'There is a new update in your church workspace.',
        tag: typeof delivery.payload?.tag === 'string' ? delivery.payload.tag : 'ihtcms-update',
      };
      const authorization = await createVapidToken(delivery.endpoint, privateJwk, subject);
      const encrypted = await webPushBody(payload, delivery.p256dh, delivery.auth_secret);
      const response = await fetch(delivery.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `vapid t=${authorization}, k=${publicKey}`,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: '2419200',
          Urgency: 'normal',
        },
        body: arrayBuffer(encrypted),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      status = response.status;
    } catch (error) {
      console.warn('IHTCMS push delivery attempt failed.', delivery.delivery_id, error instanceof Error ? error.message : 'Unknown delivery error');
    }

    try {
      await rpc(supabaseUrl, anonKey, 'finish_ihtcms_push_delivery', {
        _worker_secret: suppliedSecret,
        _delivery_id: delivery.delivery_id,
        _http_status: status,
      });
    } catch (error) {
      failed += 1;
      console.error('IHTCMS push delivery could not be acknowledged:', delivery.delivery_id, error instanceof Error ? error.message : 'Unknown RPC error');
      return;
    }
    if (status >= 200 && status < 300) {
      sent += 1;
    } else {
      failed += 1;
    }
  }));

  return json({ claimed: deliveries.length, sent, failed }, 200);
});
