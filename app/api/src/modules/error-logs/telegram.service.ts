import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TelegramErrorPayload {
  id: string;
  source: string;
  level: string;
  statusCode?: number | null;
  method?: string | null;
  path?: string | null;
  message: string;
  stack?: string | null;
  createdAt: Date;
}

/** Escapes HTML special characters for Telegram HTML parse_mode. */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(private readonly configService: ConfigService) {}

  /** Sends an error alert to the configured Telegram chat; returns true if delivered. */
  async sendErrorAlert(payload: TelegramErrorPayload): Promise<boolean> {
    const token =
      this.configService.get<string>('TELEGRAM_BOT_TOKEN') ??
      process.env.TELEGRAM_BOT_TOKEN;
    const chatId =
      this.configService.get<string>('TELEGRAM_SYSTEM_CHAT_ID') ??
      process.env.TELEGRAM_SYSTEM_CHAT_ID;

    if (!token || !chatId) {
      return false;
    }

    const lines = [
      `<b>🚨 Coffe POS ${escapeHtml(payload.source)} ${escapeHtml(payload.level)}</b>`,
      payload.statusCode ? `<b>Status:</b> ${payload.statusCode}` : null,
      payload.path
        ? `<b>Route:</b> <code>${escapeHtml([payload.method, payload.path].filter(Boolean).join(' '))}</code>`
        : null,
      `<b>Message:</b> ${escapeHtml(payload.message.slice(0, 800))}`,
      payload.stack
        ? `<b>Stack:</b>\n<pre>${escapeHtml(payload.stack.slice(0, 1200))}</pre>`
        : null,
      `<b>Log ID:</b> <code>${escapeHtml(payload.id)}</code>`,
      `<b>Time:</b> ${payload.createdAt.toISOString()}`,
    ].filter((line): line is string => Boolean(line));

    const text = lines.join('\n').slice(0, 3900);

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(5000),
        },
      );

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        this.logger.warn(`Telegram alert failed (${response.status}): ${body}`);
        return false;
      }

      return true;
    } catch (error) {
      this.logger.warn(
        `Telegram alert request error: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
