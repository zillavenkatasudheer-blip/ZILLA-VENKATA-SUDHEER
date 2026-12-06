import crypto from 'crypto';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceServerConfigResponse {
  iceServers: IceServerEntry[];
  turnConfigured: boolean;
  turnMode: 'ephemeral-hmac' | 'static-env' | 'none';
  ttlSeconds?: number;
  message: string;
}

export const DEFAULT_STUN_SERVERS: IceServerEntry[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

const TURN_URL_REGEX = /^turns?:[a-zA-Z0-9._\-:\[\]]+(\?transport=(udp|tcp))?$/i;

export function parseValidatedTurnUrls(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => TURN_URL_REGEX.test(entry));
}

export function buildIceServerConfig(
  env: Record<string, string | undefined>,
  userUid: string
): IceServerConfigResponse {
  const validTurnUrls = parseValidatedTurnUrls(env.TURN_URLS);
  const authSecret = env.TURN_AUTH_SECRET?.trim();
  const staticUsername = env.TURN_USERNAME?.trim();
  const staticCredential = env.TURN_CREDENTIAL?.trim();

  // Mode 1 (Recommended): RFC-style short-lived HMAC-SHA1 TURN REST API credentials
  // Permanent TURN_AUTH_SECRET never leaves the server.
  if (validTurnUrls.length > 0 && authSecret) {
    const parsedTtl = Number(env.TURN_TTL_SECONDS);
    const ttlSeconds = Number.isFinite(parsedTtl)
      ? Math.min(Math.max(Math.floor(parsedTtl), 60), 86400)
      : 3600;
    const expiryEpoch = Math.floor(Date.now() / 1000) + ttlSeconds;
    const safeUid = (userUid || 'user').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'user';
    const username = `${expiryEpoch}:${safeUid}`;
    const credential = crypto
      .createHmac('sha1', authSecret)
      .update(username)
      .digest('base64');

    return {
      iceServers: [
        ...DEFAULT_STUN_SERVERS,
        {
          urls: validTurnUrls,
          username,
          credential,
        },
      ],
      turnConfigured: true,
      turnMode: 'ephemeral-hmac',
      ttlSeconds,
      message: 'TURN relay configured with short-lived server-generated credentials.',
    };
  }

  // Mode 2: Managed TURN provider credentials stored strictly in server-side env secrets
  if (validTurnUrls.length > 0 && staticUsername && staticCredential) {
    return {
      iceServers: [
        ...DEFAULT_STUN_SERVERS,
        {
          urls: validTurnUrls,
          username: staticUsername,
          credential: staticCredential,
        },
      ],
      turnConfigured: true,
      turnMode: 'static-env',
      message: 'TURN relay configured via server environment credentials.',
    };
  }

  // Mode 3: STUN-only fallback (no fake credentials)
  return {
    iceServers: [...DEFAULT_STUN_SERVERS],
    turnConfigured: false,
    turnMode: 'none',
    message:
      'TURN server is not configured. Calls currently use Google STUN servers only and may fail across different networks, mobile CGNAT, or strict campus firewalls.',
  };
}
