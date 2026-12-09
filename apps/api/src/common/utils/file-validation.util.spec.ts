import {
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  MAX_CLASS_SUPPLEMENT_BYTES,
  MAX_SUBMISSION_BYTES,
} from '@lms/shared';
import {
  validateSubmissionFile,
  validateSupplementFile,
} from './file-validation.util';

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);

describe('file-validation.util', () => {
  describe('validateSubmissionFile', () => {
    it('accepts valid .pdf, .docx, .xlsx, .zip, .doc, and .xls files', () => {
      expect(
        validateSubmissionFile({
          originalName: 'baitap.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          buffer: PDF_MAGIC,
        }),
      ).toEqual({
        extension: '.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      });

      expect(
        validateSubmissionFile({
          originalName: 'baocao.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          sizeBytes: 2048,
          buffer: ZIP_MAGIC,
        }).extension,
      ).toBe('.docx');

      expect(
        validateSubmissionFile({
          originalName: 'source.zip',
          mimeType: 'application/zip',
          sizeBytes: 4096,
          buffer: ZIP_MAGIC,
        }).extension,
      ).toBe('.zip');

      expect(
        validateSubmissionFile({
          originalName: 'legacy.doc',
          mimeType: 'application/msword',
          sizeBytes: 1500,
          buffer: OLE_MAGIC,
        }).extension,
      ).toBe('.doc');

      expect(
        validateSubmissionFile({
          originalName: 'sheet.xls',
          mimeType: 'application/vnd.ms-excel',
          sizeBytes: 1500,
          buffer: OLE_MAGIC,
        }).extension,
      ).toBe('.xls');
    });

    it('rejects unsupported extensions, mismatched MIME types, spoofed magic bytes, and empty files', () => {
      expect(() =>
        validateSubmissionFile({
          originalName: 'malware.exe',
          mimeType: 'application/octet-stream',
          sizeBytes: 100,
          buffer: Buffer.from('MZ'),
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateSubmissionFile({
          originalName: 'baitap.pdf',
          mimeType: 'text/plain',
          sizeBytes: 100,
          buffer: PDF_MAGIC,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateSubmissionFile({
          originalName: 'fake.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 100,
          buffer: ZIP_MAGIC,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateSubmissionFile({
          originalName: 'empty.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 0,
          buffer: Buffer.alloc(0),
        }),
      ).toThrow(BadRequestException);
    });

    it('rejects submission files larger than 50MB', () => {
      expect(() =>
        validateSubmissionFile({
          originalName: 'huge.pdf',
          mimeType: 'application/pdf',
          sizeBytes: MAX_SUBMISSION_BYTES + 1,
          buffer: PDF_MAGIC,
        }),
      ).toThrow(PayloadTooLargeException);
    });
  });

  describe('validateSupplementFile', () => {
    it('accepts .pptx and large supplement files up to 500MB', () => {
      const result = validateSupplementFile({
        originalName: 'lecture.pptx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        sizeBytes: 100 * 1024 * 1024,
        buffer: ZIP_MAGIC,
      });

      expect(result.extension).toBe('.pptx');
      expect(result.sizeBytes).toBe(100 * 1024 * 1024);
    });

    it('accepts legacy .ppt with OLE magic bytes', () => {
      const result = validateSupplementFile({
        originalName: 'slides.ppt',
        mimeType: 'application/vnd.ms-powerpoint',
        sizeBytes: 5000,
        buffer: OLE_MAGIC,
      });
      expect(result.extension).toBe('.ppt');
    });

    it('rejects .zip for supplement and files larger than 500MB', () => {
      expect(() =>
        validateSupplementFile({
          originalName: 'archive.zip',
          mimeType: 'application/zip',
          sizeBytes: 1024,
          buffer: ZIP_MAGIC,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateSupplementFile({
          originalName: 'massive.pdf',
          mimeType: 'application/pdf',
          sizeBytes: MAX_CLASS_SUPPLEMENT_BYTES + 1,
          buffer: PDF_MAGIC,
        }),
      ).toThrow(PayloadTooLargeException);
    });
  });
});
