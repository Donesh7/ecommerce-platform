import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { open, mkdir, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Request } from 'express';
import { config } from '@ecommerce/config';
import { AppError, ValidationError } from '@ecommerce/shared-types';

type UploadedFile = { filepath: string; mimetype: string | null; originalFilename: string | null; size: number };
type ParsedFiles = Record<string, UploadedFile | UploadedFile[] | undefined>;
type FormidableFactory = (options: {
  uploadDir: string;
  maxFiles: number;
  maxFileSize: number;
  maxTotalFileSize: number;
  maxFields: number;
  maxFieldsSize: number;
  allowEmptyFiles: boolean;
  keepExtensions: boolean;
  filename: (name: string, extension: string, part: { mimetype: string | null }) => string;
  filter: (part: { name: string; mimetype: string | null }) => boolean;
}) => { parse(request: Request): Promise<[Record<string, string | string[] | undefined>, ParsedFiles]> };

const apiRequire = createRequire(resolve(__dirname, '../../../package.json'));
const createForm = (apiRequire('formidable') as { formidable: FormidableFactory }).formidable;

const imageTypes = {
  'image/jpeg': { extension: '.jpg', matches: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  'image/png': { extension: '.png', matches: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { extension: '.webp', matches: (bytes: Buffer) => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' },
  'image/gif': { extension: '.gif', matches: (bytes: Buffer) => ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6)) },
} as const;

type AllowedImageType = keyof typeof imageTypes;
type FormidableError = Error & { code?: number };

export async function identifyImage(path: string): Promise<AllowedImageType | null> {
  const file = await open(path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (bytesRead < 8) return null;
    return (Object.entries(imageTypes) as Array<[AllowedImageType, (typeof imageTypes)[AllowedImageType]]>)
      .find(([, definition]) => definition.matches(header))?.[0] ?? null;
  } finally {
    await file.close();
  }
}

function mapParserError(error: unknown): Error {
  const code = (error as FormidableError | null)?.code;
  if (code === 1009 || code === 1016) {
    return new AppError('FILE_TOO_LARGE', `Image must be no larger than ${Math.ceil(config.upload.maxFileSize / 1024 / 1024)} MB`, 413);
  }
  if (typeof code === 'number' && code >= 1000 && code <= 1016) {
    return new ValidationError('Upload one valid image using the image field.');
  }
  return error instanceof Error ? error : new Error('Image upload failed');
}

export const imageService = {
  async upload(request: Request, uploadDirectorySetting = config.upload.uploadDir) {
    const uploadDirectory = resolve(uploadDirectorySetting);
    await mkdir(uploadDirectory, { recursive: true });

    const temporaryPaths: string[] = [];
    const form = createForm({
      uploadDir: uploadDirectory,
      maxFiles: 1,
      maxFileSize: config.upload.maxFileSize,
      maxTotalFileSize: config.upload.maxFileSize,
      maxFields: 2,
      maxFieldsSize: 2048,
      allowEmptyFiles: false,
      keepExtensions: false,
      filename: () => {
        const name = randomUUID();
        temporaryPaths.push(join(uploadDirectory, name));
        return name;
      },
      filter: ({ name, mimetype }) => name === 'image' && Object.hasOwn(imageTypes, mimetype ?? ''),
    });

    let uploadedFile: UploadedFile | undefined;
    try {
      const [, files] = await form.parse(request);
      const imageField = files.image;
      uploadedFile = Array.isArray(imageField) ? imageField[0] : imageField;
      if (!uploadedFile || Object.keys(files).some((field) => field !== 'image')) {
        throw new ValidationError('Choose a JPEG, PNG, WebP, or GIF image to upload.');
      }

      const detectedType = await identifyImage(uploadedFile.filepath);
      if (!detectedType || uploadedFile.mimetype !== detectedType) {
        throw new ValidationError('The selected file is not a supported image.');
      }

      const id = randomUUID();
      const filename = `${id}${imageTypes[detectedType].extension}`;
      const destination = join(uploadDirectory, filename);
      await rename(uploadedFile.filepath, destination);
      temporaryPaths.splice(temporaryPaths.indexOf(uploadedFile.filepath), 1);

      return {
        id,
        url: new URL(`/uploads/${filename}`, config.app.apiUrl).toString(),
        mimeType: detectedType,
        size: uploadedFile.size,
      };
    } catch (error) {
      await Promise.all(temporaryPaths.map((path) => unlink(path).catch(() => undefined)));
      throw error instanceof ValidationError ? error : mapParserError(error);
    }
  },
};
