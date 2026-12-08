import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface AnchoredPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'left' | 'right';
  offset?: number;
  widthPx?: number;
  maxHeightPx?: number;
  className?: string;
  children: React.ReactNode;
}

const VIEWPORT_PADDING = 10;

export const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  isOpen,
  anchorRef,
  onClose,
  align = 'left',
  offset = 8,
  widthPx,
  maxHeightPx = 440,
  className = '',
  children,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    maxHeight: maxHeightPx,
    ready: false,
  });

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popoverRef.current;
    if (!anchor || !pop) return;

    const triggerRect = anchor.getBoundingClientRect();
    const popWidth = Math.min(
      widthPx || pop.offsetWidth || 288,
      window.innerWidth - VIEWPORT_PADDING * 2
    );
    const popHeight = pop.offsetHeight || 240;

    // Horizontal alignment clamped strictly inside viewport bounds
    let left =
      align === 'right' ? triggerRect.right - popWidth : triggerRect.left;
    if (left + popWidth > window.innerWidth - VIEWPORT_PADDING) {
      left = window.innerWidth - VIEWPORT_PADDING - popWidth;
    }
    if (left < VIEWPORT_PADDING) {
      left = VIEWPORT_PADDING;
    }

    // Vertical placement: prefer below trigger, flip upward if cramped below and roomier above
    const spaceBelow = window.innerHeight - triggerRect.bottom - offset - VIEWPORT_PADDING;
    const spaceAbove = triggerRect.top - offset - VIEWPORT_PADDING;
    const openUpward = spaceBelow < Math.min(260, popHeight) && spaceAbove > spaceBelow;

    const availableVertical = Math.max(
      140,
      Math.min(maxHeightPx, openUpward ? spaceAbove : spaceBelow)
    );

    const renderedHeight = Math.min(popHeight, availableVertical);
    const top = openUpward
      ? Math.max(VIEWPORT_PADDING, triggerRect.top - offset - renderedHeight)
      : Math.min(
          window.innerHeight - VIEWPORT_PADDING - renderedHeight,
          triggerRect.bottom + offset
        );

    setCoords({
      top: Math.round(top),
      left: Math.round(left),
      maxHeight: Math.round(availableVertical),
      ready: true,
    });
  }, [anchorRef, align, offset, widthPx, maxHeightPx]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords((prev) => ({ ...prev, ready: false }));
      return;
    }
    updatePosition();
    const rafId = window.requestAnimationFrame(() => updatePosition());
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleReposition = () => updatePosition();
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorRef, onClose, updatePosition]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        maxHeight: `${coords.maxHeight}px`,
        maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
        ...(widthPx ? { width: `${Math.min(widthPx, window.innerWidth - VIEWPORT_PADDING * 2)}px` } : {}),
        opacity: coords.ready ? 1 : 0,
      }}
      className={`z-[90] overflow-y-auto transition-opacity duration-100 ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
