import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_INPUT_PIXELS = 25_000_000;

export interface UploadedImageFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}

@Injectable()
export class UploadsService {
  private s3Client: S3Client | null = null;

  /** Validates image bytes, resizes to 800x800 WebP via sharp, and stores locally or on R2/S3. */
  async uploadProductImage(file: UploadedImageFile | undefined) {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are supported',
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Image must be 5MB or smaller');
    }

    let optimizedBuffer: Buffer;
    try {
      const metadata = await sharp(file.buffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
      }).metadata();

      if (!metadata.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
        throw new BadRequestException(
          'Only valid JPEG, PNG, and WebP image files are supported',
        );
      }

      optimizedBuffer = await sharp(file.buffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
      })
        .rotate()
        .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Invalid or corrupted image file');
    }

    const filename = `${randomUUID()}.webp`;
    const key = `products/${filename}`;

    const client = this.getS3Client();
    if (client && process.env.R2_BUCKET && process.env.R2_ENDPOINT) {
      await client.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET,
          Key: key,
          Body: optimizedBuffer,
          ContentType: 'image/webp',
        }),
      );

      const publicBase = (
        process.env.R2_PUBLIC_URL ?? process.env.R2_ENDPOINT
      ).replace(/\/+$/, '');
      return { url: `${publicBase}/${key}` };
    }

    const uploadRoot = path.resolve(
      process.cwd(),
      process.env.UPLOAD_DIR ?? 'uploads',
    );
    const targetDir = path.join(uploadRoot, 'products');
    await mkdir(targetDir, { recursive: true });
    await writeFile(path.join(targetDir, filename), optimizedBuffer);

    return { url: `/uploads/${key}` };
  }

  /** Lazily initializes and caches a single S3/R2 client when object storage env vars are set. */
  private getS3Client(): S3Client | null {
    if (
      !process.env.R2_BUCKET ||
      !process.env.R2_ENDPOINT ||
      !process.env.R2_ACCESS_KEY_ID ||
      !process.env.R2_SECRET_ACCESS_KEY
    ) {
      return null;
    }

    if (!this.s3Client) {
      this.s3Client = new S3Client({
        region: process.env.R2_REGION ?? 'auto',
        endpoint: process.env.R2_ENDPOINT,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID,
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        },
      });
    }

    return this.s3Client;
  }
}
