import { useCallback, useState } from "react";

interface TextHistoryState {
  past: string[];
  present: string;
  future: string[];
  original: string;
}

const MAX_HISTORY_LENGTH = 100;

/**
 * Metin düzenleme alanı için geri al (undo), yinele (redo) ve orijinale dönme durumunu yönetir.
 */
export function useTextHistory(initialText = "") {
  const [state, setState] = useState<TextHistoryState>({
    past: [],
    present: initialText,
    future: [],
    original: initialText,
  });

  const setFromOcr = useCallback((ocrText: string) => {
    setState({
      past: [],
      present: ocrText,
      future: [],
      original: ocrText,
    });
  }, []);

  const updateText = useCallback((nextText: string) => {
    setState((prev) => {
      if (nextText === prev.present) {
        return prev;
      }
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY_LENGTH) {
        nextPast.shift();
      }
      return {
        ...prev,
        past: nextPast,
        present: nextText,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    setState((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        ...prev,
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        ...prev,
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  const restoreOriginal = useCallback(() => {
    setState((prev) => {
      if (prev.present === prev.original) return prev;
      return {
        ...prev,
        past: [...prev.past, prev.present],
        present: prev.original,
        future: [],
      };
    });
  }, []);

  const clearText = useCallback(() => {
    setState((prev) => {
      if (prev.present === "") return prev;
      return {
        ...prev,
        past: [...prev.past, prev.present],
        present: "",
        future: [],
      };
    });
  }, []);

  const resetAll = useCallback(() => {
    setState({
      past: [],
      present: "",
      future: [],
      original: "",
    });
  }, []);

  return {
    text: state.present,
    originalText: state.original,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    isModified: state.present !== state.original,
    setFromOcr,
    updateText,
    undo,
    redo,
    restoreOriginal,
    clearText,
    resetAll,
  };
}
