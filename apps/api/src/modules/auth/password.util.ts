import { BadRequestException } from '@nestjs/common';
import { PASSWORD_MIN_LENGTH } from '@lms/shared';
import * as bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 10;
const HAS_LETTER_REGEX = /[A-Za-z]/;
const HAS_DIGIT_REGEX = /\d/;

export function hashPassword(raw: string): Promise<string> {
  return bcrypt.hash(raw, BCRYPT_ROUNDS);
}

export function verifyPassword(raw: string, hash: string): Promise<boolean> {
  if (!raw || !hash) {
    return Promise.resolve(false);
  }
  return bcrypt.compare(raw, hash);
}

export function isPasswordPolicyValid(raw: string): boolean {
  return (
    typeof raw === 'string' &&
    raw.length >= PASSWORD_MIN_LENGTH &&
    HAS_LETTER_REGEX.test(raw) &&
    HAS_DIGIT_REGEX.test(raw)
  );
}

export function assertPasswordPolicy(raw: string): void {
  if (!isPasswordPolicyValid(raw)) {
    throw new BadRequestException({
      code: 'WEAK_PASSWORD',
      message: `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự, bao gồm chữ cái và chữ số.`,
    });
  }
}
