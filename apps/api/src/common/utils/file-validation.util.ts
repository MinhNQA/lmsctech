import {
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { extname } from 'path';
import {
  ALLOWED_SUBMISSION_EXTENSIONS,
  ALLOWED_SUPPLEMENT_EXTENSIONS,
  MAX_CLASS_SUPPLEMENT_BYTES,
  MAX_SUBMISSION_BYTES,
} from '@lms/shared';

export interface FileValidationInput {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}

export interface FileValidationResult {
  extension: string;
  mimeType: string;
  sizeBytes: number;
}

type MagicSignature = readonly number[];

const MAGIC_PDF: MagicSignature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const MAGIC_OOXML_ZIP: MagicSignature = [0x50, 0x4b, 0x03, 0x04]; // PK\x03\x04
const MAGIC_LEGACY_OLE: MagicSignature = [0xd0, 0xcf, 0x11, 0xe0]; // D0 CF 11 E0

interface ExtensionSpec {
  mimeTypes: readonly string[];
  magic: MagicSignature;
}

const EXTENSION_SPECS: Record<string, ExtensionSpec> = {
  '.pdf': {
    mimeTypes: ['application/pdf'],
    magic: MAGIC_PDF,
  },
  '.zip': {
    mimeTypes: [
      'application/zip',
      'application/x-zip-compressed',
      'multipart/x-zip',
    ],
    magic: MAGIC_OOXML_ZIP,
  },
  '.docx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    magic: MAGIC_OOXML_ZIP,
  },
  '.xlsx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    magic: MAGIC_OOXML_ZIP,
  },
  '.pptx': {
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    magic: MAGIC_OOXML_ZIP,
  },
  '.doc': {
    mimeTypes: ['application/msword'],
    magic: MAGIC_LEGACY_OLE,
  },
  '.xls': {
    mimeTypes: ['application/vnd.ms-excel'],
    magic: MAGIC_LEGACY_OLE,
  },
  '.ppt': {
    mimeTypes: ['application/vnd.ms-powerpoint'],
    magic: MAGIC_LEGACY_OLE,
  },
};

function matchesMagic(buffer: Buffer, magic: MagicSignature): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length < magic.length) {
    return false;
  }
  for (let i = 0; i < magic.length; i += 1) {
    if (buffer[i] !== magic[i]) {
      return false;
    }
  }
  return true;
}

function validateFileAgainstPolicy(
  file: FileValidationInput,
  allowedExtensions: readonly string[],
  maxBytes: number,
  maxLabel: string,
): FileValidationResult {
  if (!file || !file.originalName) {
    throw new BadRequestException({
      code: 'INVALID_FILE',
      message: 'Thiếu thông tin tệp tải lên.',
    });
  }

  if (file.sizeBytes <= 0 || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_FILE',
      message: 'Tệp tải lên không được rỗng.',
    });
  }

  if (file.sizeBytes > maxBytes) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: `Dung lượng tệp vượt quá giới hạn tối đa ${maxLabel}.`,
    });
  }

  const extension = extname(file.originalName).toLowerCase();
  if (!allowedExtensions.includes(extension)) {
    throw new BadRequestException({
      code: 'INVALID_FILE_EXTENSION',
      message: `Định dạng tệp "${extension || 'không xác định'}" không được hỗ trợ. Chỉ chấp nhận: ${allowedExtensions.join(', ')}.`,
    });
  }

  const spec = EXTENSION_SPECS[extension];
  const normalizedMime = (file.mimeType || '').split(';')[0].trim().toLowerCase();
  if (!spec || !spec.mimeTypes.includes(normalizedMime)) {
    throw new BadRequestException({
      code: 'INVALID_MIME_TYPE',
      message: `MIME type "${file.mimeType || 'không xác định'}" không khớp với định dạng ${extension}.`,
    });
  }

  if (!matchesMagic(file.buffer, spec.magic)) {
    throw new BadRequestException({
      code: 'INVALID_MAGIC_BYTES',
      message: `Nội dung tệp không khớp chữ ký định dạng ${extension}.`,
    });
  }

  return {
    extension,
    mimeType: normalizedMime,
    sizeBytes: file.sizeBytes,
  };
}

export function validateSubmissionFile(
  file: FileValidationInput,
): FileValidationResult {
  return validateFileAgainstPolicy(
    file,
    ALLOWED_SUBMISSION_EXTENSIONS,
    MAX_SUBMISSION_BYTES,
    '50MB',
  );
}

export function validateSupplementFile(
  file: FileValidationInput,
): FileValidationResult {
  return validateFileAgainstPolicy(
    file,
    ALLOWED_SUPPLEMENT_EXTENSIONS,
    MAX_CLASS_SUPPLEMENT_BYTES,
    '500MB',
  );
}
