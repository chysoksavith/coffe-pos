import { Injectable, Logger } from '@nestjs/common';
import * as net from 'node:net';
import * as os from 'node:os';
import * as tls from 'node:tls';

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

interface SmtpResponse {
  code: number;
  lines: string[];
}

const SMTP_TIMEOUT_MS = 10_000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  /** Returns true when SMTP host is configured for outbound email delivery. */
  isConfigured(): boolean {
    return Boolean(process.env.SMTP_HOST?.trim());
  }

  /** Sends a 6-digit login verification OTP email via SMTP (STARTTLS or implicit TLS). */
  async sendLoginOtpEmail(params: {
    to: string;
    code: string;
    expiresInMinutes: number;
    recipientName?: string;
  }): Promise<void> {
    const config = this.getSmtpConfig();
    const to = this.sanitizeHeaderValue(params.to);
    const fromHeader = this.sanitizeHeaderValue(config.from);
    const fromAddress = this.extractEmailAddress(fromHeader);
    const name = params.recipientName?.trim() || 'Staff';
    const subject = `Coffe POS — Your Login Verification Code (${params.code})`;
    const boundary = `----=_CoffePos_${Date.now().toString(36)}`;

    const textBody = [
      `Hello ${name},`,
      '',
      `Your Coffe POS login verification code is: ${params.code}`,
      '',
      `This code expires in ${params.expiresInMinutes} minute(s) and can only be used once.`,
      'If you did not try to sign in, please ignore this email and change your password immediately.',
    ].join('\r\n');

    const htmlBody = [
      '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2937;">',
      '<h2 style="margin:0 0 12px;color:#111827;">Coffe POS Login Verification</h2>',
      `<p style="margin:0 0 16px;">Hello ${this.escapeHtml(name)},</p>`,
      '<p style="margin:0 0 16px;">Use the verification code below to complete your sign-in:</p>',
      `<div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#f3f4f6;border-radius:12px;margin:0 0 16px;">${this.escapeHtml(params.code)}</div>`,
      `<p style="margin:0 0 8px;font-size:14px;color:#4b5563;">This code expires in <strong>${params.expiresInMinutes} minute(s)</strong> and can only be used once.</p>`,
      '<p style="margin:0;font-size:13px;color:#6b7280;">If you did not request this code, please ignore this email and secure your account.</p>',
      '</div>',
    ].join('');

    const rawMessage = [
      `From: ${fromHeader}`,
      `To: <${to}>`,
      `Subject: ${this.sanitizeHeaderValue(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      textBody,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      htmlBody,
      '',
      `--${boundary}--`,
      '',
    ].join('\r\n');

    await this.sendRawSmtp(config, fromAddress, to, rawMessage);
  }

  /** Reads SMTP connection settings from environment variables. */
  private getSmtpConfig(): SmtpConfig {
    const host = process.env.SMTP_HOST?.trim() || '';
    if (!host) {
      throw new Error('SMTP_HOST is not configured');
    }

    const parsedPort = Number(process.env.SMTP_PORT || '587');
    const port =
      Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 587;
    const secure =
      process.env.SMTP_SECURE === 'true' ||
      (process.env.SMTP_SECURE !== 'false' && port === 465);
    const user = process.env.SMTP_USER?.trim() || '';
    const pass = process.env.SMTP_PASS || '';
    const from =
      process.env.SMTP_FROM?.trim() ||
      (user ? `Coffe POS <${user}>` : 'Coffe POS <no-reply@coffepos.local>');

    return { host, port, secure, user, pass, from };
  }

  /** Executes a minimal RFC 5321 SMTP transaction over TCP/TLS with optional STARTTLS and AUTH. */
  private async sendRawSmtp(
    config: SmtpConfig,
    fromAddress: string,
    toAddress: string,
    rawMessage: string,
  ): Promise<void> {
    let socket: net.Socket | tls.TLSSocket = config.secure
      ? tls.connect({
          host: config.host,
          port: config.port,
          servername: config.host,
        })
      : net.createConnection({ host: config.host, port: config.port });

    socket.setTimeout(SMTP_TIMEOUT_MS);

    try {
      await this.waitForConnect(socket, config.secure);
      this.assertCode(await this.readResponse(socket), [220], 'SMTP greeting');

      const ehloHost = os.hostname() || 'localhost';
      let ehlo = await this.sendCommand(socket, `EHLO ${ehloHost}`, [250]);

      const supportsStartTls = ehlo.lines.some((line) =>
        /\bSTARTTLS\b/i.test(line),
      );
      if (!config.secure && supportsStartTls) {
        await this.sendCommand(socket, 'STARTTLS', [220]);
        socket = await this.upgradeToTls(socket, config.host);
        socket.setTimeout(SMTP_TIMEOUT_MS);
        ehlo = await this.sendCommand(socket, `EHLO ${ehloHost}`, [250]);
      }

      if (config.user) {
        const authLine = ehlo.lines.find((line) => /\bAUTH\b/i.test(line)) ?? '';
        if (/\bPLAIN\b/i.test(authLine)) {
          const token = Buffer.from(
            `\0${config.user}\0${config.pass}`,
            'utf8',
          ).toString('base64');
          await this.sendCommand(socket, `AUTH PLAIN ${token}`, [235]);
        } else {
          await this.sendCommand(socket, 'AUTH LOGIN', [334]);
          await this.sendCommand(
            socket,
            Buffer.from(config.user, 'utf8').toString('base64'),
            [334],
          );
          await this.sendCommand(
            socket,
            Buffer.from(config.pass, 'utf8').toString('base64'),
            [235],
          );
        }
      }

      await this.sendCommand(socket, `MAIL FROM:<${fromAddress}>`, [250]);
      await this.sendCommand(socket, `RCPT TO:<${toAddress}>`, [250, 251]);
      await this.sendCommand(socket, 'DATA', [354]);

      // RFC 5321 dot-stuffing: lines beginning with "." must be prefixed with an extra ".".
      const stuffed = rawMessage.replace(/\r\n\./g, '\r\n..');
      await this.writeSocket(socket, `${stuffed}\r\n.\r\n`);
      this.assertCode(await this.readResponse(socket), [250], 'SMTP DATA');

      await this.sendCommand(socket, 'QUIT', [221]).catch(() => undefined);
    } catch (error) {
      this.logger.error(
        `SMTP delivery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    } finally {
      socket.destroy();
    }
  }

  /** Waits for a TCP or TLS socket to finish establishing its connection. */
  private waitForConnect(
    socket: net.Socket | tls.TLSSocket,
    secure: boolean,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const event = secure ? 'secureConnect' : 'connect';
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const onTimeout = () => {
        cleanup();
        reject(new Error('SMTP connection timed out'));
      };
      const cleanup = () => {
        socket.off(event, onConnect);
        socket.off('error', onError);
        socket.off('timeout', onTimeout);
      };
      socket.once(event, onConnect);
      socket.once('error', onError);
      socket.once('timeout', onTimeout);
    });
  }

  /** Upgrades an established plain TCP socket to TLS after STARTTLS negotiation. */
  private upgradeToTls(
    socket: net.Socket,
    servername: string,
  ): Promise<tls.TLSSocket> {
    return new Promise((resolve, reject) => {
      const tlsSocket = tls.connect({ socket, servername });
      const onSecure = () => {
        cleanup();
        resolve(tlsSocket);
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        tlsSocket.off('secureConnect', onSecure);
        tlsSocket.off('error', onError);
      };
      tlsSocket.once('secureConnect', onSecure);
      tlsSocket.once('error', onError);
    });
  }

  /** Sends an SMTP command line and validates that the reply code matches expectedCodes. */
  private async sendCommand(
    socket: net.Socket | tls.TLSSocket,
    command: string,
    expectedCodes: number[],
  ): Promise<SmtpResponse> {
    await this.writeSocket(socket, `${command}\r\n`);
    const response = await this.readResponse(socket);
    this.assertCode(response, expectedCodes, command.split(' ')[0]);
    return response;
  }

  /** Writes UTF-8 payload to the socket and waits for callback completion. */
  private writeSocket(
    socket: net.Socket | tls.TLSSocket,
    data: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      socket.write(data, 'utf8', (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
  }

  /** Reads a single or multi-line SMTP response until the final status line arrives. */
  private readResponse(
    socket: net.Socket | tls.TLSSocket,
  ): Promise<SmtpResponse> {
    return new Promise((resolve, reject) => {
      let buffer = '';
      const lines: string[] = [];

      const onData = (chunk: Buffer | string) => {
        buffer += chunk.toString('utf8');
        let idx = buffer.indexOf('\r\n');
        while (idx !== -1) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          lines.push(line);

          if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) {
            cleanup();
            resolve({ code: Number(line.slice(0, 3)), lines });
            return;
          }
          idx = buffer.indexOf('\r\n');
        }
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const onTimeout = () => {
        cleanup();
        reject(new Error('SMTP server response timed out'));
      };
      const onClose = () => {
        cleanup();
        reject(new Error('SMTP connection closed unexpectedly'));
      };
      const cleanup = () => {
        socket.off('data', onData);
        socket.off('error', onError);
        socket.off('timeout', onTimeout);
        socket.off('close', onClose);
      };

      socket.on('data', onData);
      socket.once('error', onError);
      socket.once('timeout', onTimeout);
      socket.once('close', onClose);
    });
  }

  /** Throws a descriptive error when the SMTP server returns an unexpected status code. */
  private assertCode(
    response: SmtpResponse,
    expected: number[],
    step: string,
  ): void {
    if (!expected.includes(response.code)) {
      throw new Error(
        `Unexpected SMTP response during ${step}: ${response.lines.join(' | ')}`,
      );
    }
  }

  /** Removes CR/LF characters from header values to prevent SMTP header injection. */
  private sanitizeHeaderValue(value: string): string {
    return value.replace(/[\r\n]+/g, ' ').trim();
  }

  /** Extracts the bare email address from a "Display Name <email>" header string. */
  private extractEmailAddress(fromHeader: string): string {
    const match = fromHeader.match(/<([^>]+)>/);
    return (match?.[1] ?? fromHeader).trim();
  }

  /** Escapes HTML special characters for safe rendering inside the email body. */
  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
