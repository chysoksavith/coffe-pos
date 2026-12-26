import { randomBytes } from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  type MessageEvent,
} from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertBranchAccess,
  resolveWriteBranchId,
} from '../../common/utils/branch-access.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateDisplaySessionDto } from './dto/create-display-session.dto.js';
import type { UpdateDisplayStateDto } from './dto/update-display-state.dto.js';

export interface CustomerDisplaySnapshot extends UpdateDisplayStateDto {
  code: string;
  branchId: string;
  updatedAt: string;
}

interface InternalDisplaySession {
  code: string;
  branchId: string;
  branchName: string;
  exchangeRateKhr: number;
  taxRateBps: number;
  ownerUserId: string;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  connectedCount: number;
  snapshot: CustomerDisplaySnapshot;
  subject: Subject<MessageEvent>;
}

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 25_000;
const MAX_ACTIVE_SESSIONS = 500;

@Injectable()
export class CustomerDisplayService implements OnModuleDestroy {
  private readonly sessions = new Map<string, InternalDisplaySession>();
  private readonly cleanupTimer: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {
    this.cleanupTimer = setInterval(
      () => this.evictExpiredSessions(),
      10 * 60 * 1000,
    );
    this.cleanupTimer.unref();
  }

  /** Cleans up active streams and timers when the NestJS module shuts down. */
  onModuleDestroy(): void {
    clearInterval(this.cleanupTimer);
    for (const session of this.sessions.values()) {
      session.subject.complete();
    }
    this.sessions.clear();
  }

  /** Creates a new branch-scoped customer display pairing session. */
  async createSession(
    dto: CreateDisplaySessionDto,
    actor: AuthenticatedUser,
  ) {
    this.evictExpiredSessions();
    const branchId = resolveWriteBranchId(actor, dto.branchId);

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        id: true,
        name: true,
        exchangeRateKhr: true,
        taxRateBps: true,
      },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    if (this.sessions.size >= MAX_ACTIVE_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) {
        this.disposeSession(oldestKey);
      }
    }

    const code = this.generateUniqueCode();
    const now = Date.now();
    const snapshot: CustomerDisplaySnapshot = {
      code,
      branchId: branch.id,
      status: 'IDLE',
      branchName: branch.name,
      orderType: 'DINE_IN',
      paymentMethod: 'CASH',
      customerName: '',
      items: [],
      subtotalCents: 0,
      taxRateBps: branch.taxRateBps,
      taxCents: 0,
      totalCents: 0,
      exchangeRateKhr: branch.exchangeRateKhr,
      receipt: null,
      updatedAt: new Date(now).toISOString(),
    };

    const session: InternalDisplaySession = {
      code,
      branchId: branch.id,
      branchName: branch.name,
      exchangeRateKhr: branch.exchangeRateKhr,
      taxRateBps: branch.taxRateBps,
      ownerUserId: actor.id,
      createdAt: now,
      lastActivityAt: now,
      expiresAt: now + SESSION_TTL_MS,
      connectedCount: 0,
      snapshot,
      subject: new Subject<MessageEvent>(),
    };

    this.sessions.set(code, session);

    return {
      code: session.code,
      branchId: session.branchId,
      branchName: session.branchName,
      connectedCount: session.connectedCount,
      expiresAt: new Date(session.expiresAt).toISOString(),
    };
  }

  /** Returns live pairing status and connected tablet count for a session. */
  getSessionStatus(code: string, actor: AuthenticatedUser) {
    const session = this.getValidSession(code);
    assertBranchAccess(actor, session.branchId);

    return {
      code: session.code,
      branchId: session.branchId,
      branchName: session.branchName,
      connectedCount: session.connectedCount,
      expiresAt: new Date(session.expiresAt).toISOString(),
      updatedAt: session.snapshot.updatedAt,
    };
  }

  /** Updates the customer-facing order snapshot and broadcasts it to paired tablets. */
  updateState(
    code: string,
    dto: UpdateDisplayStateDto,
    actor: AuthenticatedUser,
  ) {
    const session = this.getValidSession(code);
    assertBranchAccess(actor, session.branchId);

    const now = Date.now();
    const updatedAt = new Date(now).toISOString();
    session.lastActivityAt = now;
    session.expiresAt = now + SESSION_TTL_MS;
    session.snapshot = {
      status: dto.status,
      branchName: dto.branchName,
      orderType: dto.orderType,
      paymentMethod: dto.paymentMethod,
      customerName: dto.customerName,
      items: dto.items,
      subtotalCents: dto.subtotalCents,
      taxRateBps: dto.taxRateBps,
      taxCents: dto.taxCents,
      totalCents: dto.totalCents,
      exchangeRateKhr: dto.exchangeRateKhr,
      receipt: dto.receipt ?? null,
      code: session.code,
      branchId: session.branchId,
      updatedAt,
    };

    session.subject.next({
      type: 'state',
      data: session.snapshot,
    });

    return {
      code: session.code,
      connectedCount: session.connectedCount,
      updatedAt,
    };
  }

  /** Validates a public pairing code before a customer tablet opens an SSE stream. */
  validateSession(code: string) {
    const session = this.getValidSession(code);
    return {
      code: session.code,
      branchName: session.branchName,
      expiresAt: new Date(session.expiresAt).toISOString(),
    };
  }

  /** Closes a pairing session and notifies any connected customer tablets. */
  closeSession(code: string, actor: AuthenticatedUser) {
    const session = this.getValidSession(code);
    assertBranchAccess(actor, session.branchId);
    this.disposeSession(session.code);
    return { code: session.code, closed: true };
  }

  /** Opens a read-only Server-Sent Events stream for a paired customer tablet. */
  streamSession(code: string): Observable<MessageEvent> {
    const session = this.getValidSession(code);

    return new Observable<MessageEvent>((subscriber) => {
      session.connectedCount += 1;
      session.lastActivityAt = Date.now();

      subscriber.next({
        type: 'state',
        data: session.snapshot,
      });

      const subscription = session.subject.subscribe({
        next: (event) => subscriber.next(event),
        complete: () => subscriber.complete(),
      });

      const heartbeat = setInterval(() => {
        subscriber.next({
          type: 'ping',
          data: { ts: Date.now() },
        });
      }, HEARTBEAT_INTERVAL_MS);
      heartbeat.unref();

      return () => {
        clearInterval(heartbeat);
        subscription.unsubscribe();
        session.connectedCount = Math.max(0, session.connectedCount - 1);
      };
    });
  }

  /** Normalizes a pairing code and retrieves its active session or throws 404. */
  private getValidSession(rawCode: string): InternalDisplaySession {
    const code = rawCode.trim().toUpperCase();
    const session = this.sessions.get(code);
    if (!session) {
      throw new NotFoundException('Customer display session not found');
    }
    if (Date.now() > session.expiresAt) {
      this.disposeSession(code);
      throw new NotFoundException('Customer display session expired');
    }
    return session;
  }

  /** Generates a unique 6-character uppercase pairing code. */
  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const bytes = randomBytes(6);
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        const idx = bytes[i]! % PAIRING_ALPHABET.length;
        code += PAIRING_ALPHABET[idx];
      }
      if (!this.sessions.has(code)) {
        return code;
      }
    }
    return randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  }

  /** Emits a closed event and removes a session from memory. */
  private disposeSession(code: string): void {
    const session = this.sessions.get(code);
    if (!session) return;
    session.subject.next({
      type: 'closed',
      data: { code },
    });
    session.subject.complete();
    this.sessions.delete(code);
  }

  /** Removes expired pairing sessions from memory. */
  private evictExpiredSessions(): void {
    const now = Date.now();
    for (const [code, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.disposeSession(code);
      }
    }
  }
}
