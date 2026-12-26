export type MediaKind = 'photo' | 'video';

export type BuiltinCollectionType =
  | 'character'
  | 'vacation'
  | 'occasion'
  | 'independent';

export interface MediaItem {
  /** Content hash (e.g. 16-char SHA-256 hex) used for immutable filenames. */
  id: string;
  kind: MediaKind;
  /** Display width in pixels (after EXIF orientation). */
  w: number;
  /** Display height in pixels (after EXIF orientation). */
  h: number;
  /** Capture timestamp in epoch milliseconds. */
  takenAt: number;
  /** Video duration in seconds (present when kind === 'video'). */
  duration?: number;
  /** Compact ThumbHash bytes (~25 bytes) for instant placeholder rendering. */
  thumbHash: Uint8Array;
  /** Optional stripped EXIF bytes (GPS removed). */
  rawExif?: Uint8Array;
  /** Original file extension including leading dot (e.g. ".jpg", ".mp4"). */
  originalExt: string;
  /** Size of the GPS-stripped original file in bytes. */
  originalBytes: number;
  /** Collection IDs this item belongs to. */
  collections: string[];
}

export type Photo = MediaItem;

export interface Collection {
  id: string;
  /** Open string so new collection types require no schema migration. */
  type: string;
  title: string;
  /** MediaItem.id used as the collection cover. */
  coverId: string;
  /** Optional parent collection ID for subcategories. */
  parentId?: string;
}

export interface CustomCategory {
  type: string;
  label: string;
}

export interface CatalogEdits {
  customCategories: CustomCategory[];
  customCollections: Collection[];
  categoryOverrides?: Record<string, string>;
  deletedCategories?: string[];
  collectionOverrides?: Record<string, string>;
  deletedCollections?: string[];
  /** Per-item collection ID overrides (used for tagging, copy, and move). */
  itemTags: Record<string, string[]>;
  /** Item IDs deleted via duplicate cleanup or individual delete. */
  deletedIds: string[];
  /** Duplicate group keys the user chose to "Keep all". */
  ignoredDuplicateGroups: string[];
  /** Manually grouped duplicate item IDs. */
  manualDuplicateGroups: string[][];
}

export interface EventItemMeta {
  id: string;
  kind: MediaKind;
  w: number;
  h: number;
  takenAt: number;
  duration?: number;
}

export interface AlbumEvent {
  id: string;
  title: string;
  createdAt: number;
  expiresAt: number | null;
  items: EventItemMeta[];
}

export interface Catalog {
  schemaVersion: 1;
  generatedAt: number;
  items: MediaItem[];
  collections: Collection[];
}

export interface VersionManifest {
  version: string;
  catalogFile: string;
  generatedAt: number;
  itemCount: number;
}

export interface CollectionRule {
  id: string;
  type: string;
  title: string;
  /** Relative folder prefix under the originals root (e.g. "trips/goa"). */
  folder?: string;
  /** Glob patterns relative to the originals root (e.g. ["trips/goa/IMG_01*.jpg"]). */
  files?: string[];
  /** Optional inclusive ISO date range [from, to]. */
  dateRange?: {
    from: string;
    to: string;
  };
}

export interface AlbumManifestConfig {
  collections: CollectionRule[];
}
