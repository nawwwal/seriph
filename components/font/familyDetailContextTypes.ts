import type { ChangeEvent, RefObject } from 'react';
import type { Font, FontFamily } from '@/models/font.models';
import type { PairingTarget, PlaygroundMode } from '@/components/font/typePlaygroundPairingModel';

export interface FamilyDetailContextState {
  family: FontFamily;
  isPreview: boolean;
  error: string | null;
  selectedFaceId: string | null;
  selectedFace: Font | undefined;
  playgroundMode: PlaygroundMode;
  pairingTarget: PairingTarget | null;
  playgroundText: string;
  isDeleteOpen: boolean;
  isDeleting: boolean;
  deleteError: string | null;
}

export interface FamilyDetailContextActions {
  selectFace: (face: Font | undefined) => void;
  setPlaygroundMode: (mode: PlaygroundMode) => void;
  setPairingTarget: (target: PairingTarget | null) => void;
  openPairing: (target: PairingTarget) => void;
  setPlaygroundText: (text: string) => void;
  focusPlayground: () => void;
  retryLoad: () => void;
  addStyleFiles: (event: ChangeEvent<HTMLInputElement>) => void;
  registerEditor: (node: HTMLTextAreaElement | null) => void;
  requestDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
}

export interface FamilyDetailContextMeta {
  testerRef: RefObject<HTMLDivElement | null>;
  editorRef: RefObject<HTMLTextAreaElement | null>;
}

export interface FamilyDetailContextValue {
  state: FamilyDetailContextState;
  actions: FamilyDetailContextActions;
  meta: FamilyDetailContextMeta;
}
