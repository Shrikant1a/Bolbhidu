'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_HISTORY_SIZE = 50;

export interface EditorHistoryControls<T> {
  state: T;
  canUndo: boolean;
  canRedo: boolean;
  historyLength: number;
  futureLength: number;
  set: (updater: T | ((prev: T) => T)) => void;
  setTransient: (updater: T | ((prev: T) => T)) => void;
  commitSnapshot: (snapshotBeforeDrag: T) => void;
  undo: () => void;
  redo: () => void;
  reset: (initialState: T) => void;
}

/**
 * Reusable undo/redo state manager for timeline editing operations.
 */
export function useEditorHistory<T>(initialState: T): EditorHistoryControls<T> {
  const [past, setPast] = useState<T[]>([]);
  const [present, setPresent] = useState<T>(initialState);
  const [future, setFuture] = useState<T[]>([]);
  const presentRef = useRef<T>(present);

  useEffect(() => {
    presentRef.current = present;
  }, [present]);

  const set = useCallback((updater: T | ((prev: T) => T)) => {
    setPresent((prev) => {
      const next =
        typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater;
      if (Object.is(prev, next)) return prev;
      setPast((p) => [...p.slice(-(MAX_HISTORY_SIZE - 1)), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const setTransient = useCallback((updater: T | ((prev: T) => T)) => {
    setPresent((prev) =>
      typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater
    );
  }, []);

  const commitSnapshot = useCallback((snapshotBeforeDrag: T) => {
    if (Object.is(snapshotBeforeDrag, presentRef.current)) return;
    setPast((p) => [...p.slice(-(MAX_HISTORY_SIZE - 1)), snapshotBeforeDrag]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((prevFuture) => [presentRef.current, ...prevFuture]);
      setPresent(previous);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((prevPast) => [
        ...prevPast.slice(-(MAX_HISTORY_SIZE - 1)),
        presentRef.current,
      ]);
      setPresent(next);
      return prevFuture.slice(1);
    });
  }, []);

  const reset = useCallback((nextInitial: T) => {
    setPast([]);
    setFuture([]);
    setPresent(nextInitial);
  }, []);

  return {
    state: present,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    historyLength: past.length,
    futureLength: future.length,
    set,
    setTransient,
    commitSnapshot,
    undo,
    redo,
    reset,
  };
}
