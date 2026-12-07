import React, { useState, useRef, useCallback, useEffect } from 'react';
import { triggerHaptic } from '../utils/haptics';
import { useSpatialDepth, setSpatialDragProgress } from '../utils/spatialDepth';

interface UseBottomSheetDragOptions {
  isOpen: boolean;
  onClose: () => void;
  dismissThreshold?: number;
  velocityThreshold?: number;
}

interface BottomSheetDragResult {
  dragY: number;
  isDragging: boolean;
  sheetStyle: React.CSSProperties;
  backdropStyle: React.CSSProperties;
  dragHandleProps: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
}

/**
 * Tactile native-style drag-to-dismiss gesture hook for mobile bottom sheets.
 * Automatically activates iOS-style spatial depth on the underlying app stage
 * and live-interpolates the background scale back toward 1.0 as you drag down.
 */
export function useBottomSheetDrag({
  isOpen,
  onClose,
  dismissThreshold = 96,
  velocityThreshold = 0.55,
}: UseBottomSheetDragOptions): BottomSheetDragResult {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useSpatialDepth(isOpen);

  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastYRef = useRef<number>(0);
  const isTrackingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      setDragY(0);
      setIsDragging(false);
      startYRef.current = null;
      isTrackingRef.current = false;
      setSpatialDragProgress(0);
    }
  }, [isOpen]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    startYRef.current = touch.clientY;
    lastYRef.current = touch.clientY;
    startTimeRef.current = Date.now();
    isTrackingRef.current = true;
    setIsDragging(true);
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isTrackingRef.current || startYRef.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    lastYRef.current = touch.clientY;
    const delta = touch.clientY - startYRef.current;

    if (delta >= 0) {
      setDragY(delta);
      setSpatialDragProgress(delta / 280);
    } else {
      // Subtle upward rubber-band resistance
      setDragY(Math.max(-14, delta * 0.14));
      setSpatialDragProgress(0);
    }
  }, []);

  const finishDrag = useCallback(() => {
    if (!isTrackingRef.current || startYRef.current === null) return;
    const delta = lastYRef.current - startYRef.current;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = delta / elapsed; // px per ms

    isTrackingRef.current = false;
    startYRef.current = null;
    setIsDragging(false);

    if (delta > dismissThreshold || (delta > 36 && velocity > velocityThreshold)) {
      triggerHaptic('light');
      setDragY(0);
      setSpatialDragProgress(1);
      onClose();
    } else {
      setDragY(0);
      setSpatialDragProgress(0);
    }
  }, [dismissThreshold, velocityThreshold, onClose]);

  const sheetStyle: React.CSSProperties =
    dragY !== 0 || isDragging
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : {
          transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        };

  const backdropOpacity = dragY > 0 ? Math.max(0.22, 1 - dragY / 340) : 1;
  const backdropStyle: React.CSSProperties =
    dragY > 0
      ? {
          opacity: backdropOpacity,
          transition: isDragging ? 'none' : 'opacity 0.24s ease',
        }
      : {
          transition: 'opacity 0.24s ease',
        };

  return {
    dragY,
    isDragging,
    sheetStyle,
    backdropStyle,
    dragHandleProps: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finishDrag,
      onTouchCancel: finishDrag,
    },
  };
}
