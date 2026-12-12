import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import type { ImageGenerationResult } from '@/lib/providers/interfaces';

export const BUCKET = 'generations';

export class PersistenceError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

/** Sniff magic bytes. Never trust a provider Content-Type. SVG rejected deliberately. */
function sniffImage(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (
    b.length > 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

/** Sniff MP4 (ftyp box) or WebM (EBML header) magic bytes. */
function sniffVideo(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    return { mime: 'video/mp4', ext: 'mp4' };
  }
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    return { mime: 'video/webm', ext: 'webm' };
  }
  return null;
}

export interface PersistedMedia {
  bucket: string;
  path: string;
  mime: string;
  bytes: number;
}

async function uploadToStorage(
  userId: string,
  generationId: string,
  bytes: Uint8Array,
  kind: { mime: string; ext: string }
): Promise<PersistedMedia> {
  const reserved = await supabaseAdmin.rpc('try_reserve_storage', {
    p_user_id: userId,
    p_bytes: bytes.byteLength,
    p_cap: env.STORAGE_CAP_BYTES,
  });
  if (reserved.error) throw new PersistenceError('Storage quota check failed.', 'quota_error');
  if (reserved.data !== true) {
    throw new PersistenceError(
      'Your storage quota is full. Delete older generations to free space.',
      'quota_full'
    );
  }

  const path = `${userId}/${generationId}.${kind.ext}`;
  const { error: upErr } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, {
    contentType: kind.mime,
    upsert: false,
  });

  if (upErr) {
    await supabaseAdmin.rpc('release_storage', { p_user_id: userId, p_bytes: bytes.byteLength });
    throw new PersistenceError(`Upload failed: ${upErr.message}`, 'upload_failed');
  }

  return { bucket: BUCKET, path, mime: kind.mime, bytes: bytes.byteLength };
}

/** download -> validate -> reserve quota -> upload. Caller marks completed only after this resolves. */
export async function persistImage(
  userId: string,
  generationId: string,
  result: ImageGenerationResult,
  signal?: AbortSignal
): Promise<PersistedMedia> {
  let bytes: Uint8Array;

  if (result.kind === 'bytes') {
    bytes = result.data;
  } else {
    const res = await fetch(result.url, { signal, headers: result.headers });
    if (!res.ok) {
      throw new PersistenceError(
        `Could not download provider output (HTTP ${res.status}).`,
        'download_failed'
      );
    }
    bytes = new Uint8Array(await res.arrayBuffer());
  }

  if (bytes.byteLength === 0) {
    throw new PersistenceError('Provider returned an empty file.', 'empty_file');
  }
  if (bytes.byteLength > env.MAX_IMAGE_BYTES) {
    throw new PersistenceError(
      `Output is ${(bytes.byteLength / 1048576).toFixed(1)} MB, over the ${env.MAX_IMAGE_BYTES / 1048576} MB cap.`,
      'too_large'
    );
  }

  const kind = sniffImage(bytes);
  if (!kind) {
    throw new PersistenceError('Output is not a supported image format.', 'bad_format');
  }

  return uploadToStorage(userId, generationId, bytes, kind);
}

export async function persistVideoFromUrl(
  userId: string,
  generationId: string,
  outputUrl: string | string[],
  signal?: AbortSignal,
  headers?: Record<string, string>
): Promise<PersistedMedia> {
  const candidates = Array.isArray(outputUrl) ? outputUrl : [outputUrl];
  let bytes: Uint8Array | null = null;
  let lastError = 'Could not download video output.';

  for (const url of candidates) {
    try {
      const res = await fetch(url, { signal, headers });
      if (!res.ok) {
        lastError = `Could not download video output (HTTP ${res.status}).`;
        continue;
      }
      const candidate = new Uint8Array(await res.arrayBuffer());
      if (candidate.byteLength === 0) {
        lastError = 'Provider returned an empty video file.';
        continue;
      }
      bytes = candidate;
      break;
    } catch (error) {
      lastError =
        error instanceof Error ? `Video download failed: ${error.message}` : lastError;
    }
  }

  if (!bytes) throw new PersistenceError(lastError, 'download_failed');

  if (bytes.byteLength > env.MAX_VIDEO_BYTES) {
    throw new PersistenceError(
      `Video is ${(bytes.byteLength / 1048576).toFixed(1)} MB, over the ${env.MAX_VIDEO_BYTES / 1048576} MB cap.`,
      'too_large'
    );
  }

  const kind = sniffVideo(bytes);
  if (!kind) {
    throw new PersistenceError('Output is not a supported video format (MP4/WebM).', 'bad_format');
  }

  return uploadToStorage(userId, generationId, bytes, kind);
}

export async function signedUrl(bucket: string, path: string): Promise<string> {
  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUrl(path, env.SIGNED_URL_TTL_SECONDS);
  if (error || !data) throw new PersistenceError('Media is no longer available.', 'missing_object');
  return data.signedUrl;
}

export async function deleteMedia(
  userId: string,
  bucket: string | null,
  path: string | null,
  bytes: number | null
) {
  if (bucket && path) await supabaseAdmin.storage.from(bucket).remove([path]);
  if (bytes) await supabaseAdmin.rpc('release_storage', { p_user_id: userId, p_bytes: bytes });
}
