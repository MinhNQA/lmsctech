export type FilterPredicate<T> = Partial<T> | ((item: T) => boolean);

export interface IRepository<T extends { id: string }> {
  findAll(): Promise<T[]>;
  findById(id: string): Promise<T | null>;
  findOne(filter: FilterPredicate<T>): Promise<T | null>;
  findMany(filter: FilterPredicate<T>): Promise<T[]>;
  create(entity: T): Promise<T>;
  updateById(id: string, patch: Partial<T>): Promise<T | null>;
  deleteById(id: string): Promise<boolean>;
  replaceAll(items: T[]): Promise<void>;
  count(filter?: FilterPredicate<T>): Promise<number>;
  clear(): Promise<void>;
}
