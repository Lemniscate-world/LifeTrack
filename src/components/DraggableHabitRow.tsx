// src/components/DraggableHabitRow.tsx
// Wrapper that makes a habit row draggable via @hello-pangea/dnd.
// The row is draggable, but only a grip icon acts as the drag handle
// so buttons (archive, stack, category, etc.) remain fully clickable.

import { type CSSProperties, type PropsWithChildren } from 'react';
import { Draggable } from '@hello-pangea/dnd';

interface Props {
  habitId: string;
  index: number;
  className?: string;
  /** Learned order is on: manual drag would corrupt it, so it's locked. */
  dragDisabled?: boolean;
  /** Row-level CSS vars (e.g. --habit-color for the checked wash). */
  style?: CSSProperties;
}

export function DraggableHabitRow({ habitId, index, children, className, dragDisabled, style }: PropsWithChildren<Props>) {
  return (
    <Draggable draggableId={habitId} index={index} isDragDisabled={dragDisabled === true}>
      {(provided, snapshot) => (
        <tr
          ref={provided.innerRef}
          {...provided.draggableProps}
          style={{
            ...style,
            ...provided.draggableProps.style,
            // <tr> + transform is flaky in some browsers — force table layout while dragging
            ...(snapshot.isDragging ? { display: 'table', width: '100%', tableLayout: 'fixed' } : null),
          } as CSSProperties}
          className={[
            snapshot.isDragging ? 'habit-row-dragging' : '',
            snapshot.isDropAnimating ? 'habit-row-dropping' : '',
            className ?? '',
          ].filter(Boolean).join(' ')}
        >
          <td className="col-drag-handle" {...provided.dragHandleProps} aria-label="Drag to reorder">
            <span className="drag-grip">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/>
                <line x1="8" y1="14" x2="16" y2="14"/><line x1="8" y1="18" x2="16" y2="18"/>
              </svg>
            </span>
          </td>
          {children}
        </tr>
      )}
    </Draggable>
  );
}