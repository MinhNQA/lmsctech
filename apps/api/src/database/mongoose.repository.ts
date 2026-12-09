import { ConflictException } from '@nestjs/common';
import type { Connection, Model, Schema } from 'mongoose';
import type { FilterPredicate, IRepository } from './repository.interface';

function isDuplicateKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { code?: number; cause?: { code?: number } };
  return err.code === 11000 || err.cause?.code === 11000;
}

function stripMongoFields<T extends { id: string }>(doc: unknown): T {
  const plain = { ...(doc as Record<string, unknown>) };
  delete plain._id;
  delete plain.__v;
  return plain as T;
}

export class MongooseRepository<T extends { id: string }>
  implements IRepository<T>
{
  private readonly model: Model<Record<string, unknown>>;

  constructor(
    connection: Connection,
    modelName: string,
    schema: Schema,
    collectionName: string,
  ) {
    this.model =
      (connection.models[modelName] as
        | Model<Record<string, unknown>>
        | undefined) ??
      connection.model<Record<string, unknown>>(
        modelName,
        schema,
        collectionName,
      );
  }

  async findAll(): Promise<T[]> {
    const docs = await this.model.find().lean().exec();
    return docs.map((doc) => stripMongoFields<T>(doc));
  }

  async findById(id: string): Promise<T | null> {
    const doc = await this.model.findOne({ id }).lean().exec();
    return doc ? stripMongoFields<T>(doc) : null;
  }

  async findOne(filter: FilterPredicate<T>): Promise<T | null> {
    if (typeof filter === 'function') {
      const all = await this.findAll();
      return all.find(filter) ?? null;
    }
    const doc = await this.model
      .findOne(filter as Record<string, unknown>)
      .lean()
      .exec();
    return doc ? stripMongoFields<T>(doc) : null;
  }

  async findMany(filter: FilterPredicate<T>): Promise<T[]> {
    if (typeof filter === 'function') {
      const all = await this.findAll();
      return all.filter(filter);
    }
    const docs = await this.model
      .find(filter as Record<string, unknown>)
      .lean()
      .exec();
    return docs.map((doc) => stripMongoFields<T>(doc));
  }

  async create(entity: T): Promise<T> {
    try {
      const created = await this.model.create(
        entity as unknown as Record<string, unknown>,
      );
      return stripMongoFields<T>(created.toObject());
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Dữ liệu đã tồn tại hoặc vi phạm khóa duy nhất.',
        });
      }
      throw error;
    }
  }

  async updateById(id: string, patch: Partial<T>): Promise<T | null> {
    try {
      const safePatch = { ...(patch as Record<string, unknown>) };
      delete safePatch._id;
      const updated = await this.model
        .findOneAndUpdate({ id }, { $set: safePatch }, { new: true })
        .lean()
        .exec();
      return updated ? stripMongoFields<T>(updated) : null;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Dữ liệu cập nhật vi phạm khóa duy nhất.',
        });
      }
      throw error;
    }
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ id }).exec();
    return (result.deletedCount ?? 0) > 0;
  }

  async replaceAll(items: T[]): Promise<void> {
    try {
      await this.model.deleteMany({}).exec();
      if (items.length > 0) {
        await this.model.insertMany(
          items as unknown as Record<string, unknown>[],
        );
      }
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Snapshot chứa dữ liệu trùng khóa duy nhất.',
        });
      }
      throw error;
    }
  }

  async count(filter?: FilterPredicate<T>): Promise<number> {
    if (!filter) {
      return this.model.countDocuments().exec();
    }
    if (typeof filter === 'function') {
      const all = await this.findAll();
      return all.filter(filter).length;
    }
    return this.model
      .countDocuments(filter as Record<string, unknown>)
      .exec();
  }

  async clear(): Promise<void> {
    await this.model.deleteMany({}).exec();
  }
}
