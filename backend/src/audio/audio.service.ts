import { BadRequestException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';
import { Pool } from 'pg';
import path from 'path';

type UploadResponse =
  | { status: 'success'; message: string; hash: string; storagePath: string }
  | { status: 'duplicate'; message: string; hash: string };

@Injectable()
export class AudioService implements OnModuleDestroy {
  private readonly logger = new Logger(AudioService.name);
  private readonly pool: Pool;
  private readonly supabase: SupabaseClient;

  private readonly bucket = process.env.SUPABASE_BUCKET ?? 'audio-files';

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_KEY; // ideally service role key on backend
    const databaseUrl = process.env.DATABASE_URL;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_KEY');
    }
    if (!databaseUrl) {
      throw new Error('Missing DATABASE_URL');
    }

    this.supabase = createClient(supabaseUrl, supabaseKey);
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  async handleUpload(file: Express.Multer.File): Promise<UploadResponse> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Empty file');
    }

    const hash = this.generateHash(file.buffer);

    // Use hash-based storage path so duplicates converge cleanly
    const ext = this.safeExt(file.originalname, file.mimetype);
    const storagePath = `${hash}${ext}`;

    // 1) Try to insert row guarded by UNIQUE(content_hash)
    const insertRes = await this.pool.query(
      `
      insert into audio_files (content_hash, storage_path, original_filename, mime_type, size_bytes)
      values ($1, $2, $3, $4, $5)
      on conflict (content_hash) do nothing
      returning id
      `,
      [hash, storagePath, file.originalname, file.mimetype, file.size],
    );

    // If no row inserted → duplicate
    if (insertRes.rowCount === 0) {
      await this.pool.query(
        `
        insert into duplicate_attempts (content_hash, original_filename, mime_type, size_bytes, reason)
        values ($1, $2, $3, $4, $5)
        `,
        [hash, file.originalname, file.mimetype, file.size, 'HASH_EXISTS'],
      );

      return {
        status: 'duplicate',
        message: 'Duplicate file detected (same content hash). Upload skipped.',
        hash,
      };
    }

    // 2) Upload to Supabase Storage
    const { error: uploadError } = await this.supabase.storage
      .from(this.bucket)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (uploadError) {
      // cleanup DB row if storage failed
      this.logger.error(`Storage upload failed: ${uploadError.message}`);
      await this.pool.query(`delete from audio_files where content_hash = $1`, [hash]);
      throw new Error('Storage upload failed');
    }

    return {
      status: 'success',
      message: 'File uploaded and stored successfully',
      hash,
      storagePath,
    };
  }

  private generateHash(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  private safeExt(originalName: string, mimetype: string): string {
    const extFromName = path.extname(originalName || '').toLowerCase();
    if (['.wav', '.mp3', '.m4a'].includes(extFromName)) return extFromName;

    // fallback from mime
    if (mimetype === 'audio/mpeg') return '.mp3';
    if (mimetype === 'audio/wav' || mimetype === 'audio/x-wav') return '.wav';
    if (mimetype === 'audio/mp4' || mimetype === 'audio/x-m4a' || mimetype === 'audio/aac') return '.m4a';

    return ''; // last resort
  }
}