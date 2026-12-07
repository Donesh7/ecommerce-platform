import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import supertest from 'supertest';
import { identifyImage, imageService } from '../../src/modules/images/image.service';

let temporaryDirectory = '';

afterEach(async () => {
  if (temporaryDirectory) await rm(temporaryDirectory, { recursive: true, force: true });
  temporaryDirectory = '';
});

describe('uploaded image signature validation', () => {
  it.each([
    ['JPEG', 'photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), 'image/jpeg'],
    ['PNG', 'photo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['WebP', 'photo.webp', Buffer.from('RIFF0000WEBP'), 'image/webp'],
    ['GIF', 'photo.gif', Buffer.from('GIF89a00'), 'image/gif'],
  ])('recognizes %s from file bytes', async (_name, filename, bytes, expected) => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'ecommerce-image-'));
    const filePath = join(temporaryDirectory, filename);
    await writeFile(filePath, bytes);

    await expect(identifyImage(filePath)).resolves.toBe(expected);
  });

  it('rejects an SVG or other file that only claims to be an image', async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'ecommerce-image-'));
    const filePath = join(temporaryDirectory, 'spoofed.png');
    await writeFile(filePath, '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    await expect(identifyImage(filePath)).resolves.toBeNull();
  });

  it('stores a validated multipart image with a generated URL-safe filename', async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'ecommerce-image-upload-'));
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const app = createUploadTestApp();
    const response = await supertest(app).post('/upload').attach('image', png, { filename: 'my photo.png', contentType: 'image/png' }).expect(201);
    const result = response.body as { mimeType: string; url: string; size: number };

    expect(result.mimeType).toBe('image/png');
    expect(result.url).toMatch(/^http:\/\/localhost:3000\/uploads\/[0-9a-f-]+\.png$/);
    expect(result.size).toBe(png.length);
  });

  it('rejects a spoofed image and removes the temporary upload', async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'ecommerce-image-upload-'));
    const spoofed = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const app = createUploadTestApp();
    const response = await supertest(app).post('/upload').attach('image', spoofed, { filename: 'fake.png', contentType: 'image/png' }).expect(400);

    expect(response.body.message).toContain('selected file is not a supported image');
    await expect(readdir(temporaryDirectory)).resolves.toEqual([]);
  });
});

function createUploadTestApp() {
  const app = express();
  app.post('/upload', (request, response, next) => {
    void imageService.upload(request, temporaryDirectory)
      .then((image) => response.status(201).json(image))
      .catch(next);
  });
  app.use((error: { statusCode?: number; message?: string }, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    response.status(error.statusCode ?? 500).json({ message: error.message });
  });
  return app;
}
