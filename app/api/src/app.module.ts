import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { RateLimitGuard } from './common/guards/rate-limit.guard.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ActivityLogsModule } from './modules/activity-logs/activity-logs.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { CustomerDisplayModule } from './modules/customer-display/customer-display.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { ErrorLogsModule } from './modules/error-logs/error-logs.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ModifiersModule } from './modules/modifiers/modifiers.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { ShiftsModule } from './modules/shifts/shifts.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

/** Returns true when the optional customer display module is enabled. */
export function isCustomerDisplayEnabled(): boolean {
  return process.env.ENABLE_CUSTOMER_DISPLAY !== 'false';
}

/** Returns true when real Nest Observe credentials are configured in the environment. */
export function isObserveEnabled(): boolean {
  return Boolean(
    process.env.OBSERVE_APP_KEY?.trim() &&
      process.env.OBSERVE_APP_SECRET?.trim(),
  );
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    ActivityLogsModule,
    ErrorLogsModule,
    AuthModule,
    BranchesModule,
    CategoriesModule,
    CustomersModule,
    ModifiersModule,
    OrdersModule,
    ProductsModule,
    ReportsModule,
    UploadsModule,
    RolesModule,
    ShiftsModule,
    UsersModule,
    HealthModule,
    ...(isCustomerDisplayEnabled() ? [CustomerDisplayModule] : []),
    ...(isObserveEnabled()
      ? [
          ObserveModule.forRoot({
            appKey: process.env.OBSERVE_APP_KEY!,
            appSecret: process.env.OBSERVE_APP_SECRET!,
            serviceId: 'api',
          }),
        ]
      : []),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
})
export class AppModule {}
