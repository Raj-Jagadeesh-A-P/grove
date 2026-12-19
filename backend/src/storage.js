import crypto from 'node:crypto';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const ALLOWED_IMAGE_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

export function validateImageUpload({ contentType, sizeBytes }, maxUploadBytes) {
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    return { ok: false, error: 'Unsupported image type. Allowed: JPEG, PNG, WebP, GIF.' };
  }
  if (!sizeBytes || sizeBytes <= 0) {
    return { ok: false, error: 'Uploaded image file is empty.' };
  }
  if (sizeBytes > maxUploadBytes) {
    return {
      ok: false,
      error: `Image exceeds maximum size of ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true };
}

export function buildStorageKey(partyId, originalFilename, contentType) {
  const ext = ALLOWED_IMAGE_TYPES.get(contentType) || path.extname(originalFilename || '') || '.bin';
  const id = crypto.randomUUID();
  return `parties/${partyId}/${id}${ext}`;
}

export function createStorageService(s3Config) {
  const client = new S3Client({
    endpoint: s3Config.endpoint,
    region: s3Config.region,
    forcePathStyle: s3Config.forcePathStyle,
    credentials: {
      accessKeyId: s3Config.accessKey,
      secretAccessKey: s3Config.secretKey,
    },
  });

  async function uploadObject({ key, body, contentType }) {
    await client.send(
      new PutObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );
    return { key };
  }

  async function getObjectStream(key) {
    const result = await client.send(
      new GetObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
      })
    );
    return {
      body: result.Body,
      contentType: result.ContentType || 'application/octet-stream',
      contentLength: result.ContentLength,
    };
  }

  async function getPresignedDownloadUrl(key, expiresIn = 900) {
    return getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: s3Config.bucket, Key: key }),
      { expiresIn }
    );
  }

  async function deleteObject(key) {
    await client.send(
      new DeleteObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
      })
    );
  }

  return {
    uploadObject,
    getObjectStream,
    getPresignedDownloadUrl,
    deleteObject,
  };
}
