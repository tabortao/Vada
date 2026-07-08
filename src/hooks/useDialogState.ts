import { useCallback, useState } from "react";

/** 简单的对话框开关 hook */
export function useDialogState(initial = false) {
  const [isOpen, setOpen] = useState(initial);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  return { isOpen, setOpen, open, close };
}
