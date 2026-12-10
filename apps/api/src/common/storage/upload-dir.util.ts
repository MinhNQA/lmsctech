import * as path from 'node:path';

export function resolveUploadRoot(): string {
  if (process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()) {
    return path.resolve(process.env.UPLOAD_DIR.trim());
  }
  if (process.env.VERCEL) {
    return path.resolve('/tmp', 'lms-uploads');
  }
  return path.resolve(process.cwd(), 'uploads');
}
