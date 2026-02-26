import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule } from '@nestjs/config';
import  * as multer from 'multer';

import { AudioController } from './audio.controller';
import { AudioService } from './audio.service';

@Module({
  imports: [
    ConfigModule,
    MulterModule.register({
      storage: multer.memoryStorage(),
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB (adjust if you want)
      },
    }),
  ],
  controllers: [AudioController],
  providers: [AudioService],
})
export class AudioModule {}