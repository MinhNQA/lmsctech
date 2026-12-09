import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import mongoose, { type Connection } from 'mongoose';

const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/lms_ctech';

@Injectable()
export class DatabaseConnectionService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DatabaseConnectionService.name);
  private connection: Connection | null = null;
  private currentUri: string =
    process.env.MONGODB_URI?.trim() ||
    process.env.MONGO_URI?.trim() ||
    DEFAULT_MONGO_URI;

  async onModuleInit(): Promise<void> {
    const dbEnabled = process.env.DB_ENABLED === 'true';
    if (!dbEnabled) {
      this.logger.log('DB_ENABLED=false -> Khởi động với chế độ DB: OFF.');
      return;
    }

    try {
      await this.connect(this.currentUri);
      this.logger.log(`Đã kết nối MongoDB tại ${this.currentUri}`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Lỗi không xác định';
      this.logger.warn(
        `Không thể kết nối MongoDB lúc khởi động (${message}). Tự động fallback về DB: OFF.`,
      );
      await this.disconnect();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.disconnect();
  }

  async connect(mongoUri?: string): Promise<Connection> {
    const targetUri = mongoUri?.trim() || this.currentUri || DEFAULT_MONGO_URI;

    if (this.connection && this.isConnected() && this.currentUri === targetUri) {
      return this.connection;
    }

    if (this.connection) {
      await this.disconnect();
    }

    const conn = mongoose.createConnection(targetUri, {
      serverSelectionTimeoutMS: 3000,
    });

    conn.on('error', (err) => {
      this.logger.warn(`MongoDB connection error: ${err.message}`);
    });

    try {
      await conn.asPromise();
      this.connection = conn;
      this.currentUri = targetUri;
      return conn;
    } catch (error) {
      try {
        await conn.close();
      } catch {
        // Ignore cleanup failure when initial connect fails
      }
      this.connection = null;
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.connection) {
      return;
    }
    const conn = this.connection;
    this.connection = null;
    try {
      await conn.close();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Lỗi đóng kết nối';
      this.logger.warn(`Lỗi khi ngắt kết nối MongoDB: ${message}`);
    }
  }

  isConnected(): boolean {
    return this.connection?.readyState === 1;
  }

  getConnection(): Connection | null {
    return this.isConnected() ? this.connection : null;
  }

  getCurrentUri(): string {
    return this.currentUri;
  }
}
