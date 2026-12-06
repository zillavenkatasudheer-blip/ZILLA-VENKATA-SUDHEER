import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { buildIceServerConfig } from './server/iceServers';

dotenv.config();

function getFirebaseConfig(): { apiKey: string; projectId: string } | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const apiKey = typeof raw?.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim() : '';
    const projectId = typeof raw?.projectId === 'string' && raw.projectId.trim() ? raw.projectId.trim() : '';
    return apiKey && projectId ? { apiKey, projectId } : null;
  } catch {
    return null;
  }
}

function hasExpectedProjectClaims(idToken: string, projectId: string): boolean {
  const parts = idToken.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (payload?.aud !== projectId) return false;
    if (payload?.iss !== `https://securetoken.google.com/${projectId}`) return false;
    if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) return false;
    return typeof payload?.sub === 'string' && payload.sub.length > 0;
  } catch {
    return false;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string } | null> {
  const cfg = getFirebaseConfig();
  if (!cfg || !idToken || idToken.length > 8192) return null;
  if (!hasExpectedProjectClaims(idToken, cfg.projectId)) return null;

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!response.ok) return null;
    const data: any = await response.json();
    const user = data?.users?.[0];
    if (!user || user.disabled === true) return null;
    const uid = user.localId;
    return typeof uid === 'string' && uid.length > 0 ? { uid } : null;
  } catch {
    return null;
  }
}

const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX_REQUESTS = 20;
const AI_MAX_PROMPT_LENGTH = 4000;
const aiRateLimitStore = new Map<string, number[]>();

function checkAiRateLimit(uid: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
  // Periodic cleanup to keep in-memory store bounded
  if (aiRateLimitStore.size > 1000) {
    for (const [key, timestamps] of aiRateLimitStore.entries()) {
      const recent = timestamps.filter((t) => nowMs - t < AI_RATE_LIMIT_WINDOW_MS);
      if (recent.length === 0) aiRateLimitStore.delete(key);
      else aiRateLimitStore.set(key, recent);
    }
  }

  const existing = aiRateLimitStore.get(uid) || [];
  const recent = existing.filter((t) => nowMs - t < AI_RATE_LIMIT_WINDOW_MS);

  if (recent.length >= AI_RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((AI_RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000));
    aiRateLimitStore.set(uid, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(nowMs);
  aiRateLimitStore.set(uid, recent);
  return { allowed: true, retryAfterSec: 0 };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '64kb' }));

  // Authenticated WebRTC ICE/TURN server configuration endpoint
  app.get('/api/webrtc/ice-servers', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      return res.status(401).json({
        error: 'Authentication required to retrieve WebRTC ICE server configuration.',
      });
    }

    const verified = await verifyFirebaseIdToken(match[1].trim());
    if (!verified) {
      return res.status(401).json({
        error: 'Invalid or expired Firebase authentication token.',
      });
    }

    const config = buildIceServerConfig(process.env, verified.uid);
    return res.json(config);
  });

  // Authenticated & rate-limited API endpoint for AI Study Assistant
  app.post('/api/ai/chat', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    try {
      const authHeader = req.headers.authorization || '';
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!match || !match[1]) {
        return res.status(401).json({
          error: 'Authentication required to use the AI Study Assistant.',
        });
      }

      const verified = await verifyFirebaseIdToken(match[1].trim());
      if (!verified) {
        return res.status(401).json({
          error: 'Invalid or expired Firebase authentication token.',
        });
      }

      const rateStatus = checkAiRateLimit(verified.uid);
      if (!rateStatus.allowed) {
        res.setHeader('Retry-After', String(rateStatus.retryAfterSec));
        return res.status(429).json({
          error: `Rate limit exceeded. Please wait ${rateStatus.retryAfterSec}s before sending another AI request.`,
        });
      }

      const rawPrompt = req.body?.prompt;
      if (typeof rawPrompt !== 'string' || rawPrompt.trim().length === 0) {
        return res.status(400).json({ error: 'Prompt is required.' });
      }

      const trimmedPrompt = rawPrompt.trim();
      if (trimmedPrompt.length > AI_MAX_PROMPT_LENGTH) {
        return res.status(400).json({
          error: `Prompt exceeds maximum allowed length of ${AI_MAX_PROMPT_LENGTH} characters.`,
        });
      }

      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please configure GEMINI_API_KEY in the Settings > Secrets panel.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: trimmedPrompt }] }],
      });

      return res.json({ text: response.text || 'No response generated.' });
    } catch (error: any) {
      console.error('Gemini API Error:', error);
      return res.status(500).json({ error: 'Failed to generate AI response. Please try again.' });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = fs.existsSync(distDir);
  let viteServer: any = null;

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
  } else {
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  }

  // Always use SPA fallback for all non-API routes so direct shared links never 404
  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/assets') || req.path.includes('.')) {
      return next();
    }
    try {
      const indexPath = path.resolve(process.cwd(), 'index.html');
      let html = fs.readFileSync(indexPath, 'utf-8');
      if (!isProd && viteServer) {
        html = await viteServer.transformIndexHtml(req.originalUrl, html);
      }
      res.setHeader('Content-Type', 'text/html');
      return res.status(200).send(html);
    } catch (e) {
      next(e);
    }
  });

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer();
