export enum ItemType {
  Quote = 'quote',
  Image = 'image',
  Video = 'video',
}

export interface MotivationItem {
  id: string;
  type: ItemType;
  content: string;
  author?: string;
  tags?: string[];
  score: number;
  createdAt: number;
}

export interface ItemDraft {
  type: ItemType;
  content: string;
  author?: string;
  tags?: string[];
}

export type SortOption = 'newest' | 'score-desc' | 'score-asc';
