import type {
  EditableTextAlign,
  ElementPatch,
  VisualSiteEditsDocument,
} from './visual-editor-model';

export type DesignerMode = 'browse' | 'edit';

export interface SelectedElementSnapshot {
  selector: string;
  tagName: string;
  label: string;
  isTextEditable: boolean;
  isDraggable: boolean;
  currentText: string;
  originalText: string;
  computedColor: string;
  computedBackground: string;
  computedFontSize: number;
  computedFontWeight: string;
  computedBorderRadius: number;
  computedWidth: number;
  computedHeight: number;
  computedTextAlign: EditableTextAlign;
  hasFlexOrGridParent: boolean;
  isEditingInline: boolean;
}

export type StudioToRuntimeMessage =
  | {
      type: 'tc-ve:sync-state';
      mode: DesignerMode;
      highlightAllText: boolean;
      snapToGrid: boolean;
      doc: VisualSiteEditsDocument;
      selectedSelector: string | null;
    }
  | {
      type: 'tc-ve:select-element';
      selector: string | null;
      startInlineEdit?: boolean;
    }
  | {
      type: 'tc-ve:focus-inline-edit';
      selector: string;
    };

export type RuntimeToStudioMessage =
  | {
      type: 'tc-ve:ready';
      route: string;
      editableCount: number;
    }
  | {
      type: 'tc-ve:selected';
      route: string;
      info: SelectedElementSnapshot | null;
    }
  | {
      type: 'tc-ve:patch';
      route: string;
      selector: string;
      patch: Partial<ElementPatch>;
      label: string;
      originalText?: string;
    }
  | {
      type: 'tc-ve:live-text';
      route: string;
      selector: string;
      text: string;
    };
