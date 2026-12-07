import React from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Pill, Plus } from 'lucide-react';
import { DrugQuickOption, PopoverMenuState, SlashCommandItem } from './editorTypes';
import { formatDrugHeaderLine, formatDrugDosageLine } from '../../utils/drugFormat';
import { ACCENT_COLOR_CLASSES, AccentColorClasses } from '../../utils/theme';

interface EditorSlashMenuProps {
  slashMenuRef: React.RefObject<HTMLDivElement | null>;
  slashMenu: PopoverMenuState;
  filteredCommands: SlashCommandItem[];
  accent?: AccentColorClasses;
  onSelectCommand: (cmd: SlashCommandItem) => void;
  onHoverIndex: (idx: number) => void;
}

export const EditorSlashMenu: React.FC<EditorSlashMenuProps> = ({
  slashMenuRef,
  slashMenu,
  filteredCommands,
  accent = ACCENT_COLOR_CLASSES.blue,
  onSelectCommand,
  onHoverIndex,
}) => {
  if (!slashMenu.open) return null;

  const menuNode = (
    <div
      ref={slashMenuRef}
      style={{
        position: 'fixed',
        top: `${slashMenu.top}px`,
        left: `${slashMenu.left}px`,
        zIndex: 70,
      }}
      className="w-80 max-w-[calc(100vw-24px)] max-h-84 overflow-y-auto no-scrollbar bg-[var(--bg-elevated)]/96 backdrop-blur-2xl rounded-2xl shadow-[var(--shadow-modal)] border border-[var(--separator-strong)] p-1.5 apple-modal-enter"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-2 border-b border-[var(--separator)] flex items-center justify-between">
        <span className="apple-section-label flex items-center gap-1.5 text-[var(--text-primary)]">
          <Sparkles className={`w-3.5 h-3.5 ${accent.text}`} />
          <span>Clinical Blocks</span>
        </span>
        <span className="font-mono text-[11px] text-[var(--text-tertiary)] bg-[var(--bg-secondary)] px-1.5 py-0.5 rounded">
          ↑↓ Enter
        </span>
      </div>

      <div className="py-1 space-y-0.5">
        {filteredCommands.length === 0 ? (
          <div className="px-3 py-4 text-[13px] text-[var(--text-secondary)] text-center space-y-1">
            <div>No clinical blocks matching &ldquo;{slashMenu.query}&rdquo;</div>
            <div className="text-[11.5px] text-[var(--text-tertiary)]">Press Esc to dismiss</div>
          </div>
        ) : (
          filteredCommands.map((cmd, idx) => {
            const isSelected = slashMenu.selectedIndex === idx;
            return (
              <button
                key={cmd.id}
                type="button"
                data-command-index={idx}
                onClick={() => onSelectCommand(cmd)}
                onMouseEnter={() => onHoverIndex(idx)}
                className={`w-full text-left px-2.5 py-2 min-h-[42px] rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                    : 'hover:bg-[var(--bg-secondary)]/60 text-[var(--text-primary)]'
                }`}
              >
                <div className="p-1.5 rounded-lg shrink-0 mt-0.5 bg-[var(--bg-secondary)] border border-[var(--separator)]">
                  {cmd.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold truncate flex items-center justify-between">
                    <span>{cmd.title}</span>
                    {isSelected && (
                      <span className="text-[11px] text-[var(--text-tertiary)] font-mono">↵</span>
                    )}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-secondary)] line-clamp-1">
                    {cmd.subtitle}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(menuNode, document.body);
  }
  return menuNode;
};

interface EditorDrugPopoverProps {
  drugMenuRef: React.RefObject<HTMLDivElement | null>;
  drugMenu: PopoverMenuState;
  drugsCount: number;
  filteredDrugQuickOptions: DrugQuickOption[];
  accent?: AccentColorClasses;
  onSelectDrugOption: (opt: DrugQuickOption) => void;
  onHoverIndex: (idx: number) => void;
  onOpenQuickCreateDrug?: (initialName: string) => void;
}

export const EditorDrugPopover: React.FC<EditorDrugPopoverProps> = ({
  drugMenuRef,
  drugMenu,
  drugsCount,
  filteredDrugQuickOptions,
  accent = ACCENT_COLOR_CLASSES.blue,
  onSelectDrugOption,
  onHoverIndex,
  onOpenQuickCreateDrug,
}) => {
  if (!drugMenu.open) return null;

  const trimmedQuery = drugMenu.query.trim();

  const popoverNode = (
    <div
      ref={drugMenuRef}
      style={{
        position: 'fixed',
        top: `${drugMenu.top}px`,
        left: `${drugMenu.left}px`,
        zIndex: 70,
      }}
      className="w-80 max-w-[calc(100vw-24px)] max-h-80 overflow-y-auto no-scrollbar bg-[var(--bg-elevated)]/96 backdrop-blur-2xl rounded-2xl shadow-[var(--shadow-modal)] border border-[var(--separator-strong)] p-1.5 apple-modal-enter"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="px-2.5 py-2 border-b border-[var(--separator)] flex items-center justify-between">
        <span className="apple-section-label flex items-center gap-1.5 text-[var(--text-primary)]">
          <Pill className={`w-3.5 h-3.5 ${accent.text}`} />
          <span>Insert Saved Drug</span>
        </span>
        <span className="font-mono text-[11px] text-[var(--text-tertiary)] bg-[var(--bg-secondary)] px-1.5 py-0.5 rounded">
          ↑↓ Enter
        </span>
      </div>

      <div className="py-1 space-y-0.5">
        {drugsCount === 0 ? (
          <div className="px-3 py-3.5 text-[13px] text-[var(--text-secondary)] text-center space-y-2.5">
            <div>No drugs saved in your Drug Database yet.</div>
            {onOpenQuickCreateDrug ? (
              <button
                type="button"
                onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-xl ${accent.button} text-[12.5px] font-semibold transition-colors cursor-pointer`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.4]" />
                <span className="truncate">
                  {trimmedQuery
                    ? `Create "${trimmedQuery}" & Insert`
                    : 'Quick Create & Insert Drug'}
                </span>
              </button>
            ) : (
              <div className="text-[11.5px] text-[var(--text-tertiary)]">
                Add drugs in the Drugs tab first to quick-insert with @.
              </div>
            )}
          </div>
        ) : filteredDrugQuickOptions.length === 0 ? (
          <div className="px-3 py-3.5 text-[13px] text-[var(--text-secondary)] text-center space-y-2.5">
            <div>No saved drugs matching &ldquo;{trimmedQuery}&rdquo;</div>
            {onOpenQuickCreateDrug ? (
              <button
                type="button"
                onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-xl ${accent.button} text-[12.5px] font-semibold transition-colors cursor-pointer`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.4]" />
                <span className="truncate">
                  Create &ldquo;{trimmedQuery}&rdquo; &amp; Insert
                </span>
                <span className="text-[11px] font-mono opacity-80 shrink-0">↵</span>
              </button>
            ) : (
              <div className="text-[11.5px] text-[var(--text-tertiary)]">Press Esc to dismiss</div>
            )}
          </div>
        ) : (
          <>
            {filteredDrugQuickOptions.map((opt, idx) => {
              const isSelected = drugMenu.selectedIndex === idx;
              const headerLine = formatDrugHeaderLine(opt.drug.name, opt.formulation);
              const dosageLine = formatDrugDosageLine(opt.formulation);
              return (
                <button
                  key={`${opt.drug.id}-${opt.formulation.id}`}
                  type="button"
                  data-drug-index={idx}
                  onClick={() => onSelectDrugOption(opt)}
                  onMouseEnter={() => onHoverIndex(idx)}
                  className={`w-full text-left px-2.5 py-2 min-h-[42px] rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                      : 'hover:bg-[var(--bg-secondary)]/60 text-[var(--text-primary)]'
                  }`}
                >
                  <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${accent.softBg} ${accent.text}`}>
                    <Pill className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold truncate flex items-center justify-between gap-2">
                      <span className="truncate">{headerLine}</span>
                      {isSelected && (
                        <span className="text-[11px] text-[var(--text-tertiary)] font-mono shrink-0">↵</span>
                      )}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)] truncate">
                      {dosageLine || opt.drug.therapeuticClass || 'Tap to insert'}
                    </div>
                  </div>
                </button>
              );
            })}

            {onOpenQuickCreateDrug && (
              <div className="pt-1 mt-1 border-t border-[var(--separator)]">
                <button
                  type="button"
                  onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                  className={`w-full text-left px-2.5 py-2 min-h-[38px] rounded-xl flex items-center gap-2 text-[12.5px] font-semibold ${accent.text} hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer`}
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.4] shrink-0" />
                  <span className="truncate">
                    {trimmedQuery
                      ? `Quick create "${trimmedQuery}"`
                      : 'Quick create new drug…'}
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(popoverNode, document.body);
  }
  return popoverNode;
};
