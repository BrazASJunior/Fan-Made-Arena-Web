import { Fragment, useMemo } from 'react';
import { tokenizeRichText } from '../../engine/entityLinks';
import type { EntityCollection, EntityRef, GameDatabase } from '../../types/game';
import { EntityLink } from './EntityLink';

export interface RichEntityTextProps {
  text: string;
  db: GameDatabase;
  excludeRef?: EntityRef;
  preferredRefs?: EntityRef[];
  collections?: EntityCollection[];
  onNavigate?: (ref: EntityRef) => void;
  className?: string;
  showIcons?: boolean;
}

/**
 * Renders programatically generated rules text or custom descriptions with known
 * database entities highlighted as hoverable detail cards and clickable Database Viewer links.
 */
export function RichEntityText({
  text,
  db,
  excludeRef,
  preferredRefs,
  collections,
  onNavigate,
  className = '',
  showIcons = true,
}: RichEntityTextProps) {
  const tokens = useMemo(
    () => tokenizeRichText(text, db, { excludeRef, collections, preferredRefs }),
    [text, db, excludeRef, collections, preferredRefs]
  );

  if (!text) return null;

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {tokens.map((tok, idx) =>
        tok.kind === 'text' ? (
          <Fragment key={idx}>{tok.text}</Fragment>
        ) : (
          <EntityLink
            key={`${idx}:${tok.ref.collection}:${tok.ref.id}`}
            entityRef={tok.ref}
            db={db}
            label={tok.text}
            variant="inline"
            showIcon={showIcons}
            onNavigate={onNavigate}
          />
        )
      )}
    </span>
  );
}
