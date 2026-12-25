import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  AUTH_USER_SELECT,
  mapPermissions,
  mapUserBranches,
  type AuthenticatedRequest,
} from '../types/auth.types.js';

interface JwtPayload {
  sub: string;
  email: string;
  tv?: number;
  impersonatedBy?: string;
  impersonatorTv?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  /** Verifies the Bearer JWT, checks token revocation, and attaches the active user to the request. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException('Missing or invalid authorization token');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: AUTH_USER_SELECT,
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    if (
      typeof payload.tv !== 'number' ||
      payload.tv !== (user.tokenVersion ?? 0)
    ) {
      throw new UnauthorizedException('Session has been revoked');
    }

    let impersonatedBy: { id: string; email: string; name: string } | null =
      null;
    if (payload.impersonatedBy) {
      const impersonator = await this.prisma.user.findUnique({
        where: { id: payload.impersonatedBy },
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
          tokenVersion: true,
          role: {
            select: {
              name: true,
              permissions: {
                select: { permission: { select: { key: true } } },
              },
            },
          },
        },
      });
      const impersonatorPerms = impersonator
        ? mapPermissions(impersonator.role.permissions)
        : [];
      const canStillImpersonate =
        impersonator?.role.name === 'super-admin' ||
        impersonatorPerms.includes('user:manage');

      if (
        !impersonator ||
        !impersonator.isActive ||
        !canStillImpersonate ||
        typeof payload.impersonatorTv !== 'number' ||
        payload.impersonatorTv !== (impersonator.tokenVersion ?? 0)
      ) {
        throw new UnauthorizedException(
          'Impersonation session is no longer valid',
        );
      }
      impersonatedBy = {
        id: impersonator.id,
        email: impersonator.email,
        name: impersonator.name,
      };
    }

    request.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isActive: user.isActive,
      role: {
        id: user.role.id,
        name: user.role.name,
        label: user.role.label,
      },
      permissions: mapPermissions(user.role.permissions),
      branches: mapUserBranches(user.branches),
      impersonatedBy,
    };

    return true;
  }

  /** Extracts the raw JWT from a Bearer Authorization header. */
  private extractBearerToken(header?: string): string | null {
    if (!header) {
      return null;
    }
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return null;
    }
    return token;
  }
}
