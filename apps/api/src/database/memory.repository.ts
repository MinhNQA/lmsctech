import { ConflictException } from '@nestjs/common';
import type { FilterPredicate, IRepository } from './repository.interface';

export interface UniqueConstraint<T> {
  name: string;
  fields: (keyof T)[];
  where?: (item: T) => boolean;
  caseInsensitive?: boolean;
  sparse?: boolean;
  message?: string;
}

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function normalizeFieldValue(
  raw: unknown,
  caseInsensitive: boolean,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw === 'string') {
    return caseInsensitive ? raw.trim().toLowerCase() : raw;
  }
  return String(raw);
}

function matchesFilter<T>(item: T, filter: FilterPredicate<T>): boolean {
  if (typeof filter === 'function') {
    return filter(item);
  }
  for (const [key, expected] of Object.entries(filter)) {
    if (expected === undefined) {
      continue;
    }
    if ((item as Record<string, unknown>)[key] !== expected) {
      return false;
    }
  }
  return true;
}

export class MemoryRepository<T extends { id: string }>
  implements IRepository<T>
{
  private items: T[] = [];

  constructor(private readonly uniqueConstraints: UniqueConstraint<T>[] = []) {}

  private assertUnique(candidate: T, ignoreId?: string): void {
    const duplicateId = this.items.find(
      (item) => item.id === candidate.id && item.id !== ignoreId,
    );
    if (duplicateId) {
      throw new ConflictException({
        code: 'DUPLICATE_ID',
        message: `Bản ghi với id "${candidate.id}" đã tồn tại.`,
      });
    }

    for (const constraint of this.uniqueConstraints) {
      if (constraint.where && !constraint.where(candidate)) {
        continue;
      }

      const sparse = constraint.sparse ?? true;
      const caseInsensitive = constraint.caseInsensitive ?? false;
      const candidateParts = constraint.fields.map((field) =>
        normalizeFieldValue(candidate[field], caseInsensitive),
      );

      if (sparse && candidateParts.some((part) => part === null)) {
        continue;
      }

      const conflict = this.items.find((existing) => {
        if (ignoreId !== undefined && existing.id === ignoreId) {
          return false;
        }
        if (constraint.where && !constraint.where(existing)) {
          return false;
        }
        const existingParts = constraint.fields.map((field) =>
          normalizeFieldValue(existing[field], caseInsensitive),
        );
        if (sparse && existingParts.some((part) => part === null)) {
          return false;
        }
        return candidateParts.every((part, idx) => part === existingParts[idx]);
      });

      if (conflict) {
        throw new ConflictException({
          code: 'CONFLICT',
          message:
            constraint.message ??
            `Vi phạm ràng buộc duy nhất "${constraint.name}".`,
        });
      }
    }
  }

  async findAll(): Promise<T[]> {
    return this.items.map((item) => cloneValue(item));
  }

  async findById(id: string): Promise<T | null> {
    const found = this.items.find((item) => item.id === id);
    return found ? cloneValue(found) : null;
  }

  async findOne(filter: FilterPredicate<T>): Promise<T | null> {
    const found = this.items.find((item) => matchesFilter(item, filter));
    return found ? cloneValue(found) : null;
  }

  async findMany(filter: FilterPredicate<T>): Promise<T[]> {
    return this.items
      .filter((item) => matchesFilter(item, filter))
      .map((item) => cloneValue(item));
  }

  async create(entity: T): Promise<T> {
    const copy = cloneValue(entity);
    this.assertUnique(copy);
    this.items.push(copy);
    return cloneValue(copy);
  }

  async updateById(id: string, patch: Partial<T>): Promise<T | null> {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) {
      return null;
    }
    const updated = cloneValue({ ...this.items[idx], ...patch, id });
    this.assertUnique(updated, id);
    this.items[idx] = updated;
    return cloneValue(updated);
  }

  async deleteById(id: string): Promise<boolean> {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) {
      return false;
    }
    this.items.splice(idx, 1);
    return true;
  }

  async replaceAll(items: T[]): Promise<void> {
    const previous = this.items;
    this.items = [];
    try {
      for (const item of items) {
        const copy = cloneValue(item);
        this.assertUnique(copy);
        this.items.push(copy);
      }
    } catch (error) {
      this.items = previous;
      throw error;
    }
  }

  async count(filter?: FilterPredicate<T>): Promise<number> {
    if (!filter) {
      return this.items.length;
    }
    return this.items.filter((item) => matchesFilter(item, filter)).length;
  }

  async clear(): Promise<void> {
    this.items = [];
  }
}
