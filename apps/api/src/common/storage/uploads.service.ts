import { Injectable, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export type UploadFolder = 'materials' | 'supplements' | 'samples';

export interface SavedUploadResult {
  relativeUrl: string;
  filePath: string;
  sizeBytes: number;
}

const MINIMAL_DEMO_PDF = Buffer.from(
  [
    '%PDF-1.4',
    '1 0 obj',
    '<< /Type /Catalog /Pages 2 0 R >>',
    'endobj',
    '2 0 obj',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    'endobj',
    '3 0 obj',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    'endobj',
    '4 0 obj',
    '<< /Length 55 >>',
    'stream',
    'BT /F1 18 Tf 72 720 Td (Chuong 1 - Tong quan Web) Tj ET',
    'endstream',
    'endobj',
    '5 0 obj',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    'endobj',
    'xref',
    '0 6',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    '0000000241 00000 n ',
    '0000000346 00000 n ',
    'trailer',
    '<< /Size 6 /Root 1 0 R >>',
    'startxref',
    '414',
    '%%EOF',
    '',
  ].join('\n'),
  'utf8',
);

const FOLDERS: readonly UploadFolder[] = ['materials', 'supplements', 'samples'];

@Injectable()
export class UploadsService implements OnModuleInit {
  private readonly uploadRoot: string;

  constructor() {
    this.uploadRoot =
      process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()
        ? path.resolve(process.env.UPLOAD_DIR.trim())
        : path.resolve(process.cwd(), 'uploads');
  }

  async onModuleInit(): Promise<void> {
    for (const folder of FOLDERS) {
      await fs.promises.mkdir(path.join(this.uploadRoot, folder), {
        recursive: true,
      });
    }

    const demoPdfPath = path.join(
      this.uploadRoot,
      'samples',
      'chuong-1-tong-quan-web.pdf',
    );
    if (!fs.existsSync(demoPdfPath)) {
      await fs.promises.writeFile(demoPdfPath, MINIMAL_DEMO_PDF);
    }
  }

  getUploadRoot(): string {
    return this.uploadRoot;
  }

  private sanitizeFilename(originalName: string): string {
    const ext = path.extname(originalName).toLowerCase();
    const base = path.basename(originalName, path.extname(originalName));
    const safeBase =
      base
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'file';

    const safeExt = ext.replace(/[^a-z0-9.]/g, '');
    return `${Date.now()}-${randomUUID().slice(0, 8)}-${safeBase}${safeExt}`;
  }

  async saveBuffer(
    folder: UploadFolder,
    originalName: string,
    buffer: Buffer,
  ): Promise<SavedUploadResult> {
    const targetDir = path.join(this.uploadRoot, folder);
    await fs.promises.mkdir(targetDir, { recursive: true });

    const safeName = this.sanitizeFilename(originalName);
    const filePath = path.join(targetDir, safeName);
    await fs.promises.writeFile(filePath, buffer);

    return {
      relativeUrl: `/uploads/${folder}/${safeName}`,
      filePath,
      sizeBytes: buffer.length,
    };
  }

  async deleteByUrl(relativeUrl: string): Promise<void> {
    if (!relativeUrl || !relativeUrl.startsWith('/uploads/')) {
      return;
    }

    const subPath = relativeUrl.slice('/uploads/'.length);
    if (!subPath) {
      return;
    }

    const resolvedRoot = path.resolve(this.uploadRoot);
    const resolvedTarget = path.resolve(resolvedRoot, subPath);

    if (
      resolvedTarget !== resolvedRoot &&
      !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)
    ) {
      return;
    }

    try {
      await fs.promises.unlink(resolvedTarget);
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
