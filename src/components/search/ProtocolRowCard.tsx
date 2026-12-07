import React, { useMemo, useState } from 'react';
import { Star, ChevronRight } from 'lucide-react';
import { Department, Protocol, Specialty } from '../../types';
import { AccentColorClasses, getDepartmentIcon } from '../../utils/theme';
import { recordRecentSearch } from '../../services/storage';
import { htmlToPlainText } from '../../utils/sanitize';
import { triggerHaptic } from '../../utils/haptics';
import { HighlightMatch } from '../HighlightMatch';

function formatProtocolDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getProtocolPreviewText(protocol: Protocol): string {
  const sorted = [...(protocol.sections || [])].sort(
    (a, b) => a.order - b.order
  );
  for (const sec of sorted) {
    if (typeof sec.content === 'string' && sec.content.trim()) {
      const plain = htmlToPlainText(sec.content)
        .replace(/\s+/g, ' ')
        .trim();
      if (plain) return plain;
    } else if (
      sec.type === 'checklist' &&
      sec.checklistItems &&
      sec.checklistItems.length > 0
    ) {
      return sec.checklistItems
        .slice(0, 3)
        .map((i) => i.text)
        .join(' · ');
    } else if (
      sec.type === 'table' &&
      sec.content &&
      typeof sec.content === 'object' &&
      !Array.isArray(sec.content)
    ) {
      const headers = sec.content.headers || [];
      const firstRow = sec.content.rows?.[0] || [];
      if (firstRow.length > 0) {
        return firstRow.join(' · ');
      }
      if (headers.length > 0) {
        return headers.join(' · ');
      }
    }
  }
  return '';
}

interface ProtocolRowCardProps {
  protocol: Protocol;
  query: string;
  departments: Department[];
  specialties: Specialty[];
  favorites: string[];
  selectedProtocolId?: string;
  accent: AccentColorClasses;
  matchReasons?: string[];
  snippet?: string;
  hideDept?: boolean;
  headingLevel?: 'h2' | 'h3';
  staggerIndex?: number;
  onSelectProtocol: (protocol: Protocol) => void;
  onToggleFavorite: (id: string) => void;
}

const ProtocolRowCardInner: React.FC<ProtocolRowCardProps> = ({
  protocol,
  query,
  departments,
  specialties,
  favorites,
  selectedProtocolId,
  accent,
  matchReasons,
  snippet,
  hideDept,
  headingLevel = 'h3',
  onSelectProtocol,
  onToggleFavorite,
}) => {
  const [isStarPopping, setIsStarPopping] = useState(false);
  const department = departments.find((d) => d.id === protocol.departmentId);
  const specId = protocol.specialtyId || protocol.categoryId;
  const specialty = specialties.find((s) => s.id === specId);
  const DeptIcon = getDepartmentIcon(department?.icon);
  const isFav = favorites.includes(protocol.id);
  const isSelected = selectedProtocolId === protocol.id;
  const formattedDate = useMemo(
    () => formatProtocolDate(protocol.updatedAt || protocol.createdAt),
    [protocol.updatedAt, protocol.createdAt]
  );
  const computedPreview = useMemo(
    () => (snippet ? snippet : getProtocolPreviewText(protocol)),
    [snippet, protocol]
  );

  const contextMeta: string[] = [];
  if (!hideDept && department) contextMeta.push(department.name);
  if (specialty) contextMeta.push(specialty.name);

  const aliasLine =
    protocol.synonyms && protocol.synonyms.length > 0
      ? protocol.synonyms.slice(0, 3).join(', ')
      : protocol.keywords && protocol.keywords.length > 0
      ? protocol.keywords.slice(0, 3).join(', ')
      : '';

  const hasMatchHint = Boolean(
    matchReasons && matchReasons.length > 0 && query.trim()
  );

  const RowHeading = headingLevel;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (query.trim()) recordRecentSearch(query);
        onSelectProtocol(protocol);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (query.trim()) recordRecentSearch(query);
          onSelectProtocol(protocol);
        }
      }}
      className={`list-row-perf relative group w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 transition-colors cursor-pointer flex items-center justify-between gap-3 sm:gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
        accent.ring
      } ${
        isSelected
          ? `${accent.softBg} ring-1 ring-inset ring-current/15`
          : 'hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)]/80'
      }`}
    >
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        {/* Tactile Department Squircle Icon */}
        <div
          className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0 mt-0.5`}
        >
          <DeptIcon className="w-[17px] h-[17px] stroke-[1.9]" />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          {/* Line 1: Clean Protocol Title */}
          <RowHeading
            className={`font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] leading-[1.35] transition-colors truncate ${
              isSelected
                ? accent.text
                : `text-[var(--text-primary)] ${accent.hoverText}`
            }`}
          >
            <HighlightMatch text={protocol.title} query={query} />
          </RowHeading>

          {/* Line 2: 1-Line Clinical Preview or Alias */}
          {computedPreview ? (
            <p className="text-[13px] text-[var(--text-secondary)] leading-[1.45] line-clamp-1">
              <HighlightMatch text={computedPreview} query={query} />
            </p>
          ) : aliasLine ? (
            <p className="text-[12.5px] text-[var(--text-tertiary)] truncate">
              {aliasLine}
            </p>
          ) : null}

          {/* Line 3: Quiet Unified Metadata (Specialty · Match Hint · Mobile Date) */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[var(--text-tertiary)] leading-snug pt-0.5">
            {contextMeta.length > 0 ? (
              <span className="font-medium text-[var(--text-secondary)]/90">
                {contextMeta.join(' / ')}
              </span>
            ) : (
              <span>Clinical Protocol</span>
            )}

            {hasMatchHint && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  Matched in {matchReasons!.slice(0, 2).join(', ')}
                </span>
              </>
            )}

            <span className="sm:hidden inline-flex items-center gap-1.5 tabular-nums">
              <span aria-hidden="true">·</span>
              <span>{formattedDate}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Right Date Metadata, Bookmark Action & Chevron */}
      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        <span className="hidden sm:inline text-[12px] text-[var(--text-tertiary)] tabular-nums">
          {formattedDate}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic('light');
            setIsStarPopping(true);
            setTimeout(() => setIsStarPopping(false), 360);
            onToggleFavorite(protocol.id);
          }}
          className={`min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-full active:scale-90 transition-all duration-100 cursor-pointer ${
            isFav
              ? 'text-amber-500 hover:bg-amber-500/10'
              : 'text-[var(--text-tertiary)] opacity-75 group-hover:opacity-100 hover:text-amber-500 hover:bg-[var(--bg-secondary)]'
          }`}
          title={isFav ? 'Remove bookmark' : 'Bookmark protocol'}
          aria-label={
            isFav
              ? `Remove ${protocol.title} from bookmarks`
              : `Bookmark ${protocol.title}`
          }
        >
          <span
            className={`inline-flex items-center justify-center ${
              isStarPopping ? 'star-pop' : ''
            }`}
          >
            <Star
              className={`w-[15px] h-[15px] transition-colors duration-200 ${
                isFav
                  ? 'fill-amber-400 text-amber-500 drop-shadow-[0_0_6px_rgba(245,158,11,0.45)]'
                  : ''
              }`}
            />
          </span>
        </button>

        <ChevronRight
          className={`w-4 h-4 transition-all hidden sm:block ${
            isSelected
              ? accent.text
              : 'text-[var(--text-tertiary)] group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]'
          }`}
        />
      </div>
    </div>
  );
};

export const ProtocolRowCard = React.memo(ProtocolRowCardInner);

