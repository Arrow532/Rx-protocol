import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react';

type BackHandlerFn = () => boolean | void;

interface BackHandlerEntry {
  id: string;
  priority: number;
  order: number;
  handler: BackHandlerFn;
}

interface BackNavigationContextValue {
  register: (
    id: string,
    priority: number,
    handler: BackHandlerFn
  ) => () => void;
  dispatchBack: () => boolean;
  setOnLayerActivated: (cb: (() => void) | null) => void;
}

const BackNavigationContext =
  createContext<BackNavigationContextValue | null>(null);

export const BackNavigationProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const entriesRef = useRef<BackHandlerEntry[]>([]);
  const orderCounterRef = useRef(0);
  const onLayerActivatedRef = useRef<(() => void) | null>(null);

  const setOnLayerActivated = useCallback((cb: (() => void) | null) => {
    onLayerActivatedRef.current = cb;
  }, []);

  const register = useCallback(
    (id: string, priority: number, handler: BackHandlerFn) => {
      const order = ++orderCounterRef.current;
      entriesRef.current = [
        ...entriesRef.current.filter((item) => item.id !== id),
        { id, priority, order, handler },
      ];
      onLayerActivatedRef.current?.();

      return () => {
        entriesRef.current = entriesRef.current.filter(
          (item) => item.id !== id
        );
      };
    },
    []
  );

  const dispatchBack = useCallback(() => {
    const sorted = [...entriesRef.current].sort(
      (a, b) => b.priority - a.priority || b.order - a.order
    );

    for (const entry of sorted) {
      const handled = entry.handler();
      if (handled !== false) {
        return true;
      }
    }
    return false;
  }, []);

  const value = useMemo(
    () => ({ register, dispatchBack, setOnLayerActivated }),
    [register, dispatchBack, setOnLayerActivated]
  );

  return (
    <BackNavigationContext.Provider value={value}>
      {children}
    </BackNavigationContext.Provider>
  );
};

export function useBackNavigation(): BackNavigationContextValue | null {
  return useContext(BackNavigationContext);
}

/**
 * Registers an active modal, sheet, drawer, or sub-overlay to intercept
 * hardware / browser Back navigation in LIFO priority order.
 */
export function useBackHandler(
  isActive: boolean,
  handler: BackHandlerFn,
  priority = 50
): void {
  const ctx = useBackNavigation();
  const id = useId();
  const handlerRef = useRef<BackHandlerFn>(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!ctx || !isActive) return;
    return ctx.register(id, priority, () => handlerRef.current());
  }, [ctx, isActive, id, priority]);
}
