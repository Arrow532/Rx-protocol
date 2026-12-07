import React from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Code,
  Highlighter,
  Link as LinkIcon,
  RemoveFormatting,
  List,
  ListOrdered,
  BookmarkPlus,
} from 'lucide-react';
import { BubbleMenuState } from './editorTypes';
import { ACCENT_COLOR_CLASSES, AccentColorClasses } from '../../utils/theme';

interface EditorBubbleToolbarProps {
  bubbleMenuRef: React.RefObject<HTMLDivElement | null>;
  bubbleMenu: BubbleMenuState;
  accent?: AccentColorClasses;
  onExecuteCommand: (cmd: string, val?: string) => void;
  onToggleWrapTag: (tagName: 'code' | 'mark') => void;
  onOpenLinkModal: () => void;
  onToggleList: (type: 'ul' | 'ol') => void;
  onRemoveFormat: () => void;
  onSaveSnippet?: () => void;
}

export const EditorBubbleToolbar: React.FC<EditorBubbleToolbarProps> = ({
  bubbleMenuRef,
  bubbleMenu,
  accent = ACCENT_COLOR_CLASSES.blue,
  onExecuteCommand,
  onToggleWrapTag,
  onOpenLinkModal,
  onToggleList,
  onRemoveFormat,
  onSaveSnippet,
}) => {
  if (!bubbleMenu.visible) return null;

  const bubbleBtnClass = (active: boolean) =>
    `w-8 h-8 shrink-0 flex items-center justify-center rounded-[9px] transition-all cursor-pointer active:scale-95 ${
      active
        ? `${accent.bg} text-white shadow-xs`
        : 'text-white/80 hover:text-white hover:bg-white/14'
    }`;

  const toolbarNode = (
    <div
      ref={bubbleMenuRef}
      role="toolbar"
      aria-label="Text formatting toolbar"
      style={{
        position: 'fixed',
        top: `${bubbleMenu.top}px`,
        left: `${bubbleMenu.left}px`,
        zIndex: 60,
      }}
      className="flex items-center gap-0.5 px-1.5 py-1 bg-[#1C1C1E]/95 dark:bg-[#2C2C32]/96 text-white rounded-[14px] shadow-[0_12px_34px_rgba(0,0,0,0.3)] border border-white/15 backdrop-blur-2xl max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar apple-modal-enter"
      onMouseDown={(e) => e.preventDefault()}
    >
      {onSaveSnippet && (
        <>
          <button
            type="button"
            onClick={onSaveSnippet}
            className={`inline-flex items-center gap-1 px-2.5 h-8 shrink-0 rounded-[9px] text-[12px] font-semibold ${accent.button} transition-all cursor-pointer active:scale-95 whitespace-nowrap`}
            title="Save selected text or block as a reusable snippet"
          >
            <BookmarkPlus className="w-[14px] h-[14px]" />
            <span>Save Snippet</span>
          </button>
          <div className="h-4 w-px bg-white/18 mx-0.5 shrink-0" />
        </>
      )}

      <button
        type="button"
        onClick={() => onExecuteCommand('bold')}
        aria-pressed={bubbleMenu.isBold}
        className={bubbleBtnClass(bubbleMenu.isBold)}
        title="Bold (⌘B)"
      >
        <Bold className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={() => onExecuteCommand('italic')}
        aria-pressed={bubbleMenu.isItalic}
        className={bubbleBtnClass(bubbleMenu.isItalic)}
        title="Italic (⌘I)"
      >
        <Italic className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={() => onExecuteCommand('underline')}
        aria-pressed={bubbleMenu.isUnderline}
        className={bubbleBtnClass(bubbleMenu.isUnderline)}
        title="Underline (⌘U)"
      >
        <UnderlineIcon className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={() => onExecuteCommand('strikeThrough')}
        aria-pressed={bubbleMenu.isStrike}
        className={bubbleBtnClass(bubbleMenu.isStrike)}
        title="Strikethrough"
      >
        <Strikethrough className="w-[15px] h-[15px]" />
      </button>

      <div className="h-4 w-px bg-white/18 mx-0.5 shrink-0" />

      <button
        type="button"
        onClick={() => onToggleWrapTag('code')}
        aria-pressed={bubbleMenu.isCode}
        className={bubbleBtnClass(bubbleMenu.isCode)}
        title="Inline Code / Unit"
      >
        <Code className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={() => onToggleWrapTag('mark')}
        aria-pressed={bubbleMenu.isMark}
        className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-[9px] transition-all cursor-pointer active:scale-95 ${
          bubbleMenu.isMark
            ? 'bg-[#FFD60A] text-[#1C1C1E] shadow-xs'
            : 'text-[#FFD60A] hover:bg-white/14'
        }`}
        title="Highlight Text"
      >
        <Highlighter className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={onOpenLinkModal}
        aria-pressed={bubbleMenu.hasLink}
        className={bubbleBtnClass(bubbleMenu.hasLink)}
        title="Insert Link (⌘K)"
      >
        <LinkIcon className="w-[15px] h-[15px]" />
      </button>

      <div className="h-4 w-px bg-white/18 mx-0.5 shrink-0" />

      <button
        type="button"
        onClick={() => onToggleList('ul')}
        aria-pressed={bubbleMenu.isUL}
        className={bubbleBtnClass(bubbleMenu.isUL)}
        title="Bullet List"
      >
        <List className="w-[15px] h-[15px]" />
      </button>
      <button
        type="button"
        onClick={() => onToggleList('ol')}
        aria-pressed={bubbleMenu.isOL}
        className={bubbleBtnClass(bubbleMenu.isOL)}
        title="Numbered List"
      >
        <ListOrdered className="w-[15px] h-[15px]" />
      </button>

      <div className="h-4 w-px bg-white/18 mx-0.5 shrink-0" />

      <button
        type="button"
        onClick={onRemoveFormat}
        className="w-8 h-8 shrink-0 flex items-center justify-center rounded-[9px] text-white/65 hover:text-white hover:bg-white/14 transition-all cursor-pointer active:scale-95"
        title="Clear Formatting"
      >
        <RemoveFormatting className="w-[15px] h-[15px]" />
      </button>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(toolbarNode, document.body);
  }
  return toolbarNode;
};
