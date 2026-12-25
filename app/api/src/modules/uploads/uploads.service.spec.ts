import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { UploadsService } from './uploads.service.js';

describe('UploadsService', () => {
  const service = new UploadsService();

  it('rejects missing files', async () => {
    await expect(service.uploadProductImage(undefined)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects unsupported MIME types', async () => {
    await expect(
      service.uploadProductImage({
        buffer: Buffer.from('<svg></svg>'),
        mimetype: 'image/svg+xml',
        size: 11,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects spoofed SVG payloads claiming to be image/png', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
    );
    await expect(
      service.uploadProductImage({
        buffer: svg,
        mimetype: 'image/png',
        size: svg.length,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects corrupted binary data as 400 BadRequestException instead of 500', async () => {
    const junk = Buffer.from('not-a-real-image-at-all');
    await expect(
      service.uploadProductImage({
        buffer: junk,
        mimetype: 'image/jpeg',
        size: junk.length,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
