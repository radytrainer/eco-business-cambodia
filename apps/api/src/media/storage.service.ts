import { Injectable } from '@nestjs/common';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { dirname, join, resolve } from 'path';
import { env } from '../config/env';

export const LOCAL_UPLOAD_DIR = resolve(process.cwd(), 'uploads');

/** Local disk in development, S3 (served via CloudFront) in production. */
@Injectable()
export class StorageService {
  private s3?: S3Client;

  async put(key: string, body: Buffer, contentType: string): Promise<string> {
    const e = env();
    if (e.STORAGE_DRIVER === 's3') {
      this.s3 ??= new S3Client({ region: e.S3_REGION });
      await this.s3.send(new PutObjectCommand({ Bucket: e.S3_BUCKET, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
      return `${(e.S3_PUBLIC_BASE_URL ?? `https://${e.S3_BUCKET}.s3.${e.S3_REGION}.amazonaws.com`).replace(/\/$/, '')}/${key}`;
    }
    const path = join(LOCAL_UPLOAD_DIR, key);
    if (!path.startsWith(LOCAL_UPLOAD_DIR)) throw new Error('Invalid storage key');
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return `${e.PUBLIC_API_URL.replace(/\/$/, '')}/uploads/${key}`;
  }

  async remove(key: string) {
    const e = env();
    if (e.STORAGE_DRIVER === 's3') {
      this.s3 ??= new S3Client({ region: e.S3_REGION });
      await this.s3.send(new DeleteObjectCommand({ Bucket: e.S3_BUCKET, Key: key }));
    } else await unlink(join(LOCAL_UPLOAD_DIR, key)).catch(() => undefined);
  }
}
