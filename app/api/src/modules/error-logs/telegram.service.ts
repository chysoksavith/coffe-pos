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

export interface TelegramOrderPayload {
  orderNumber: string;
  branchName: string;
  branchCode: string;
  orderType: string;
  cashierName: string;
  customerName: string;
  paymentMethod: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  exchangeRateKhr: number;
  items: Array<{
    quantity: number;
    productNameEn: string;
    variantNameEn?: string | null;
    modifiers: Array<{ nameEn: string }>;
    lineTotalCents: number;
    note?: string | null;
  }>;
}

/** Escapes HTML special characters for Telegram HTML parse_mode. */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** Formats integer cents as USD string. */
function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Formats integer cents as rounded KHR string. */
function formatKhr(cents: number, rate: number): string {
  const riel = Math.round(((cents / 100) * rate) / 100) * 100;
  return `${riel.toLocaleString('en-US')} ៛`;
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(private readonly configService: ConfigService) {}

  /** Sends an HTML message to the configured Telegram chat; returns true if delivered. */
  private async sendHtmlMessage(html: string): Promise<boolean> {
    const token =
      this.configService.get<string>('TELEGRAM_BOT_TOKEN') ??
      process.env.TELEGRAM_BOT_TOKEN;
    const chatId =
      this.configService.get<string>('TELEGRAM_SYSTEM_CHAT_ID') ??
      process.env.TELEGRAM_SYSTEM_CHAT_ID;

    if (!token || !chatId) {
      return false;
    }

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: html.slice(0, 3900),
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

  /** Sends an error alert to the configured Telegram chat; returns true if delivered. */
  async sendErrorAlert(payload: TelegramErrorPayload): Promise<boolean> {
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

    return this.sendHtmlMessage(lines.join('\n'));
  }

  /** Sends a clean new-order receipt alert to the configured Telegram chat. */
  async sendOrderAlert(payload: TelegramOrderPayload): Promise<boolean> {
    const MAX_RENDERED_ITEMS = 25;
    const visibleItems = payload.items.slice(0, MAX_RENDERED_ITEMS);
    const remainingItems = payload.items.length - visibleItems.length;

    const itemLines = visibleItems.map((item) => {
      const variant = item.variantNameEn ? ` (${item.variantNameEn})` : '';
      const mods =
        item.modifiers.length > 0
          ? ` + ${item.modifiers.map((m) => m.nameEn).join(', ')}`
          : '';
      const note = item.note ? ` [${item.note}]` : '';
      return `• ${item.quantity}x ${escapeHtml(item.productNameEn + variant + mods + note)} — <b>${formatUsd(item.lineTotalCents)}</b>`;
    });
    if (remainingItems > 0) {
      itemLines.push(`<i>…and ${remainingItems} more item(s)</i>`);
    }

    const lines = [
      `<b>☕ New Order · <code>${escapeHtml(payload.orderNumber)}</code></b>`,
      `<b>Branch:</b> ${escapeHtml(payload.branchName)} (${escapeHtml(payload.branchCode)})`,
      `<b>Type:</b> ${escapeHtml(payload.orderType === 'DINE_IN' ? 'Dine-In' : 'Takeaway')} · <b>Cashier:</b> ${escapeHtml(payload.cashierName)}`,
      `<b>Customer:</b> ${escapeHtml(payload.customerName)}`,
      '',
      '<b>Items:</b>',
      ...itemLines,
      '',
      `<b>Subtotal:</b> ${formatUsd(payload.subtotalCents)}`,
      payload.taxCents > 0 ? `<b>Tax:</b> ${formatUsd(payload.taxCents)}` : null,
      `<b>Total:</b> <b>${formatUsd(payload.totalCents)}</b> (${formatKhr(payload.totalCents, payload.exchangeRateKhr)})`,
      `<b>Payment:</b> ${escapeHtml(payload.paymentMethod)}`,
    ].filter((line): line is string => line !== null);

    return this.sendHtmlMessage(lines.join('\n'));
  }
}
