import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AudioService } from './audio.service';

const ALLOWED_MIME = new Set([
  'audio/mpeg',        // mp3
  'audio/wav',         // wav
  'audio/x-wav',       // wav (some systems)
  'audio/mp4',         // m4a
  'audio/x-m4a',       // m4a
  'audio/aac',         // m4a/aac variants
]);

@Controller('audio')  // The controller listens to /audio routes
export class AudioController {
  constructor(private readonly audioService: AudioService) {}

  @Post('upload')  // The upload route should be /audio/upload
  @UseInterceptors(FileInterceptor('file'))  // Handle file uploads
  async uploadFile(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException(
        'Invalid file type. Only wav, mp3, m4a are allowed.',
      );
    }

    return this.audioService.handleUpload(file);
  }
}