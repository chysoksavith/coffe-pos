import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { assertBranchAccess } from '../../common/utils/branch-access.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { CreateCustomerDto } from './dto/create-customer.dto.js';
import type { ListCustomersQueryDto } from './dto/list-customers-query.dto.js';
import type { UpdateCustomerDto } from './dto/update-customer.dto.js';

const CUSTOMER_INCLUDE = {
  registeredBranch: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} satisfies Prisma.CustomerInclude;

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Generates a unique uppercase customer code when not provided. */
  private async generateCustomerCode(): Promise<string> {
    for (let i = 0; i < 5; i += 1) {
      const suffix = randomBytes(3).toString('hex').toUpperCase();
      const candidate = `CUST-${suffix}`;
      const existing = await this.prisma.customer.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }
    return `CUST-${Date.now().toString(36).toUpperCase()}`;
  }

  /** Validates that an optional branchId exists and is accessible by the user. */
  private async validateRegisteredBranch(
    branchId: string,
    user: AuthenticatedUser,
  ) {
    assertBranchAccess(user, branchId);
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true },
    });
    if (!branch) {
      throw new NotFoundException('Registered branch not found');
    }
  }

  /** Lists customers with pagination, search, active filter, and Walk-In toggle. */
  async listCustomers(query: ListCustomersQueryDto) {
    const where: Prisma.CustomerWhereInput = {};

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.includeWalkIn === false) {
      where.isWalkIn = false;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        include: CUSTOMER_INCLUDE,
        orderBy: [{ isWalkIn: 'desc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return { items, total };
  }

  /** Returns the default Walk-In customer record, creating it if missing. */
  async getWalkInCustomer() {
    const existing = await this.prisma.customer.findFirst({
      where: { isWalkIn: true },
      include: CUSTOMER_INCLUDE,
    });
    if (existing) {
      return existing;
    }

    return this.prisma.customer.upsert({
      where: { code: 'WALK-IN' },
      update: { isWalkIn: true, isActive: true },
      create: {
        code: 'WALK-IN',
        name: 'Walk-In Customer',
        isWalkIn: true,
        isActive: true,
        pointsBalance: 0,
      },
      include: CUSTOMER_INCLUDE,
    });
  }

  /** Fetches a single customer by ID or throws 404. */
  async getCustomerById(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: CUSTOMER_INCLUDE,
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  /** Creates a new customer profile and logs the activity. */
  async createCustomer(dto: CreateCustomerDto, user: AuthenticatedUser) {
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('Customer name is required');
    }

    const code = dto.code?.trim()
      ? dto.code.trim().toUpperCase()
      : await this.generateCustomerCode();
    const phone = dto.phone?.trim() || null;
    const email = dto.email?.trim() || null;

    if (dto.registeredBranchId) {
      await this.validateRegisteredBranch(dto.registeredBranchId, user);
    }

    const codeConflict = await this.prisma.customer.findUnique({
      where: { code },
      select: { id: true },
    });
    if (codeConflict) {
      throw new ConflictException(`Customer code "${code}" already exists`);
    }

    if (phone) {
      const phoneConflict = await this.prisma.customer.findUnique({
        where: { phone },
        select: { id: true },
      });
      if (phoneConflict) {
        throw new ConflictException(`Phone number "${phone}" is already registered`);
      }
    }

    const created = await this.prisma.customer.create({
      data: {
        code,
        name,
        phone,
        email,
        registeredBranchId: dto.registeredBranchId || null,
        isActive: dto.isActive ?? true,
        isWalkIn: false,
      },
      include: CUSTOMER_INCLUDE,
    });

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'CUSTOMER_CREATED',
      targetType: 'Customer',
      targetId: created.id,
      summary: `Created customer ${created.name} (${created.code})`,
    });

    return created;
  }

  /** Updates an existing customer profile while protecting the Walk-In record. */
  async updateCustomer(
    id: string,
    dto: UpdateCustomerDto,
    user: AuthenticatedUser,
  ) {
    const existing = await this.getCustomerById(id);

    if (existing.isWalkIn && dto.isActive === false) {
      throw new BadRequestException('Default Walk-In customer cannot be disabled');
    }

    const data: Prisma.CustomerUpdateInput = {};

    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) {
        throw new BadRequestException('Customer name cannot be empty');
      }
      data.name = name;
    }

    if (dto.phone !== undefined) {
      const phone = dto.phone ? dto.phone.trim() : null;
      if (phone && phone !== existing.phone) {
        const phoneConflict = await this.prisma.customer.findUnique({
          where: { phone },
          select: { id: true },
        });
        if (phoneConflict && phoneConflict.id !== id) {
          throw new ConflictException(`Phone number "${phone}" is already registered`);
        }
      }
      data.phone = phone;
    }

    if (dto.email !== undefined) {
      data.email = dto.email ? dto.email.trim() : null;
    }

    if (dto.registeredBranchId !== undefined) {
      if (dto.registeredBranchId) {
        await this.validateRegisteredBranch(dto.registeredBranchId, user);
        data.registeredBranch = { connect: { id: dto.registeredBranchId } };
      } else {
        data.registeredBranch = { disconnect: true };
      }
    }

    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    const updated = await this.prisma.customer.update({
      where: { id },
      data,
      include: CUSTOMER_INCLUDE,
    });

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'CUSTOMER_UPDATED',
      targetType: 'Customer',
      targetId: updated.id,
      summary: `Updated customer ${updated.name} (${updated.code})`,
    });

    return updated;
  }

  /** Deletes a non-Walk-In customer profile. */
  async deleteCustomer(id: string, user: AuthenticatedUser) {
    const existing = await this.getCustomerById(id);
    if (existing.isWalkIn) {
      throw new BadRequestException('Cannot delete default Walk-In customer');
    }

    await this.prisma.customer.delete({ where: { id } });

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'CUSTOMER_DELETED',
      targetType: 'Customer',
      targetId: id,
      summary: `Deleted customer ${existing.name} (${existing.code})`,
    });

    return { id };
  }
}
