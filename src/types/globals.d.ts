import type { GlossServerInfo, GlossComment, GlossConfig } from './doc.ts';
import type { Comments } from '../comments.ts';
import type { ExportResult } from '../export.ts';

// The programmatic surface (window.Gloss) used by the CLI and tests.
export interface GlossApi {
  version: string;
  config: GlossConfig;
  themes: string[];
  comments: Comments;
  serialize: () => string;
  buildExport: (opts?: { format?: 'png' | 'svg'; withImages?: boolean }) => Promise<ExportResult>;
  readComments: () => GlossComment[];
  isDirty: () => boolean;
  autosave: { readonly enabled: boolean; paused: () => boolean; flush: () => Promise<void> };
  server: { path: string } | null;
  toc: { count: number; active: () => string | undefined } | null;
  motion: { isOff: () => boolean; progress: () => number | null };
}

// Browser APIs the DOM lib does not describe yet, and the globals gloss serve injects.
declare global {
  interface Window {
    __GLOSS_SERVER__?: GlossServerInfo;
    Gloss?: GlossApi;
    __dragEl?: HTMLElement;   // test helper scratch
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: { description?: string; accept: Record<string, string[]> }[];
    }) => Promise<FileSystemFileHandle>;
  }
  interface FileSystemFileHandle {
    queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
    requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  }
}
