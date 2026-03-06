import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type ThreadMode = 'CRITIC' | 'BOUNCER' | 'SHAMAN';

export interface ExtractedFeatures {
  image?: {
    width: number;
    height: number;
    aspectRatio: string;
    brightness: number;
    palette: string[];
  };
  audio?: {
    bpm: number;
    loudness: number;
    energy: number;
  };
  video?: {
    keyframes: string[]; // base64
    keyframeCount: number;
    audio?: ExtractedFeatures['audio'];
  };
  document?: {
    pageCount: number;
    charCount: number;
    tokenEstimate: number;
  };
}

export interface Attachment {
  id: string;
  file: File;
  type: string;
  name: string;
  size: number;
  dataUrl: string;
  features?: ExtractedFeatures;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  threadMode: ThreadMode;
  attachments?: Attachment[];
  metadata?: ExtractedFeatures;
  isPinned?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface VaultItem {
  id: string;
  text: string;
  sourceMessageId: string;
  timestamp: number;
  features?: ExtractedFeatures;
  tags?: string[];
}

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}
