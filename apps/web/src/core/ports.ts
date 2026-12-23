import type { Catalog, Collection } from '@moialbum/schema';

export interface CatalogRepository {
  getVersion(): Promise<string>;
  load(): Promise<{ version: string; catalog: Catalog }>;
}

export interface CollectionPlugin {
  type: string;
  label: string;
  sort(a: Collection, b: Collection): number;
}
