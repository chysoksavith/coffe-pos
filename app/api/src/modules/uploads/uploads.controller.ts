import {
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  RATE_LIMITS,
  RateLimit,
} from '../../common/decorators/rate-limit.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import {
  UploadsService,
  type UploadedImageFile,
} from './uploads.service.js';

@Controller('uploads')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  /** Uploads and optimizes a product image (max 5MB, converted to WebP). */
  @Post('product-image')
  @RequirePermissions('menu:manage')
  @RateLimit(RATE_LIMITS.USER_MUTATION)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadProductImage(@UploadedFile() file: UploadedImageFile) {
    const result = await this.uploadsService.uploadProductImage(file);
    return sendSuccess(result, 'Product image uploaded');
  }
}
