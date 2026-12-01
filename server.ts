import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

type SupportedDispatchChannel = 'google_chat' | 'slack' | 'discord' | 'telegram';

interface DispatchRequestBody {
  channel?: unknown;
  message?: unknown;
  webhookUrl?: unknown;
  chatId?: unknown;
}

const VALID_CHANNELS = new Set<SupportedDispatchChannel>([
  'google_chat',
  'slack',
  'discord',
  'telegram',
]);

async function verifyGoogleBearerToken(authHeader: string | undefined): Promise<{ email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 20 || token.length > 4096) {
    return null;
  }

  try {
    const body = new URLSearchParams({ access_token: token });
    const response = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as { email?: string; exp?: string };
    const expSeconds = Number(payload.exp ?? 0);
    if (expSeconds > 0 && expSeconds * 1000 < Date.now()) {
      return null;
    }

    return { email: payload.email };
  } catch {
    return null;
  }
}

function validateAllowedWebhookUrl(channel: Exclude<SupportedDispatchChannel, 'telegram'>, rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '443') return null;

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (channel === 'google_chat') {
    if (host !== 'chat.googleapis.com' || !pathname.startsWith('/v1/spaces/')) {
      return null;
    }
    return parsed;
  }

  if (channel === 'slack') {
    if (host !== 'hooks.slack.com' || !pathname.startsWith('/services/')) {
      return null;
    }
    return parsed;
  }

  if (channel === 'discord') {
    const allowedDiscordHost = host === 'discord.com' || host === 'discordapp.com';
    if (!allowedDiscordHost || !pathname.startsWith('/api/webhooks/')) {
      return null;
    }
    return parsed;
  }

  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/capabilities', (_req: Request, res: Response) => {
    res.json({
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN.trim().length > 0),
    });
  });

  app.post('/api/dispatch', async (req: Request, res: Response) => {
    const verifiedUser = await verifyGoogleBearerToken(req.headers.authorization);
    if (!verifiedUser) {
      res.status(401).json({
        error: 'Sesi Google Anda belum aktif atau sudah kedaluwarsa. Silakan masuk ulang dengan Google terlebih dahulu.',
      });
      return;
    }

    const body = (req.body ?? {}) as DispatchRequestBody;
    const channel = typeof body.channel === 'string' ? body.channel : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!VALID_CHANNELS.has(channel as SupportedDispatchChannel)) {
      res.status(400).json({ error: 'Saluran tujuan tidak dikenali.' });
      return;
    }

    if (!message || message.length > 8000) {
      res.status(400).json({ error: 'Isi pesan laporan tidak boleh kosong dan maksimal 8.000 karakter.' });
      return;
    }

    const typedChannel = channel as SupportedDispatchChannel;

    try {
      if (typedChannel === 'telegram') {
        const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
        if (!botToken) {
          res.status(400).json({
            error:
              'Token Bot Telegram belum dikonfigurasi di server. Tambahkan TELEGRAM_BOT_TOKEN pada panel Secrets atau gunakan Webhook Google Chat / Slack / Discord.',
          });
          return;
        }

        const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
        if (!/^(-?\d{5,20}|@[a-zA-Z0-9_]{5,32})$/.test(chatId)) {
          res.status(400).json({
            error: 'Format Chat ID Telegram tidak valid. Gunakan angka ID grup (contoh: -1001234567890) atau @username.',
          });
          return;
        }

        const tgResponse = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
          }),
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        });

        const tgJson = (await tgResponse.json().catch(() => ({}))) as { ok?: boolean; description?: string };
        if (!tgResponse.ok || !tgJson.ok) {
          res.status(502).json({
            error: tgJson.description
              ? `Telegram menolak pengiriman: ${tgJson.description}`
              : 'Gagal mengirim pesan ke Telegram. Pastikan bot sudah menjadi anggota grup tujuan.',
          });
          return;
        }

        res.json({ ok: true, channel: 'telegram', deliveredAt: new Date().toISOString() });
        return;
      }

      const rawWebhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl : '';
      const safeUrl = validateAllowedWebhookUrl(typedChannel, rawWebhookUrl);
      if (!safeUrl) {
        const expectedHostMap: Record<Exclude<SupportedDispatchChannel, 'telegram'>, string> = {
          google_chat: 'https://chat.googleapis.com/v1/spaces/...',
          slack: 'https://hooks.slack.com/services/...',
          discord: 'https://discord.com/api/webhooks/...',
        };
        res.status(400).json({
          error: `URL Webhook tidak valid untuk saluran ini. Harus menggunakan HTTPS dengan awalan ${expectedHostMap[typedChannel]}.`,
        });
        return;
      }

      const webhookPayload =
        typedChannel === 'discord'
          ? { content: message.slice(0, 2000) }
          : { text: message };

      const webhookResponse = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(webhookPayload),
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });

      if (!webhookResponse.ok) {
        res.status(502).json({
          error: `Webhook tujuan merespons dengan status ${webhookResponse.status}. Periksa kembali URL webhook grup Anda.`,
        });
        return;
      }

      res.json({ ok: true, channel: typedChannel, deliveredAt: new Date().toISOString() });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'TimeoutError';
      res.status(504).json({
        error: isTimeout
          ? 'Permintaan ke saluran tujuan melewati batas waktu (timeout). Silakan coba lagi.'
          : 'Terjadi gangguan jaringan saat mengirim laporan ke saluran tujuan.',
      });
    }
  });

  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LaporBot server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
