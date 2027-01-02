import React, { useCallback, useEffect, useRef } from 'react';

interface ModalDialogControls {
  requestClose: () => void;
}

interface ModalDialogProps {
  onClose?: () => void;
  dismissible?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  panelClassName?: string;
  children: React.ReactNode | ((controls: ModalDialogControls) => React.ReactNode);
}

function isOutsideDialog(el: HTMLDialogElement, event: PointerEvent): boolean {
  const rect = el.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export function ModalDialog({
  onClose,
  dismissible = true,
  ariaLabel,
  ariaLabelledBy,
  panelClassName = '',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  const closingRef = useRef(false);
  const notifiedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const cleanupTransitionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    dismissibleRef.current = dismissible;
  }, [dismissible]);

  const notifyCloseOnce = useCallback(() => {
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    onCloseRef.current?.();
  }, []);

  const clearPendingClose = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (cleanupTransitionRef.current) {
      cleanupTransitionRef.current();
      cleanupTransitionRef.current = null;
    }
  }, []);

  const requestClose = useCallback(() => {
    const el = dialogRef.current;
    if (!el || !el.open || closingRef.current) return;
    closingRef.current = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      delete el.dataset.closing;
      el.close();
      notifyCloseOnce();
      return;
    }

    const finalize = () => {
      clearPendingClose();
      if (dialogRef.current) {
        delete dialogRef.current.dataset.closing;
        if (dialogRef.current.open) {
          dialogRef.current.close();
        }
      }
      notifyCloseOnce();
    };

    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target === el) {
        finalize();
      }
    };

    el.addEventListener('transitionend', handleTransitionEnd);
    cleanupTransitionRef.current = () => {
      el.removeEventListener('transitionend', handleTransitionEnd);
    };
    el.dataset.closing = '';
    timerRef.current = window.setTimeout(finalize, 230);
  }, [clearPendingClose, notifyCloseOnce]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    closingRef.current = false;
    notifiedRef.current = false;

    if (!el.open && typeof el.showModal === 'function') {
      el.showModal();
    }

    const handleCancel = (event: Event) => {
      if (event.target !== el) {
        event.stopPropagation();
        return;
      }
      if (!el.open) return;
      event.preventDefault();
      if (dismissibleRef.current) {
        requestClose();
      }
    };

    const handleClose = () => {
      if (el.open) return;
      clearPendingClose();
      delete el.dataset.closing;
      notifyCloseOnce();
    };

    el.addEventListener('cancel', handleCancel);
    el.addEventListener('close', handleClose);

    // Explicit matched pointerdown+pointerup backdrop light-dismiss so stray pointerups
    // from native OS file pickers or slider drags outside the dialog never dismiss it.
    let pointerDownOutside = false;

    const handlePointerDown = (event: PointerEvent) => {
      pointerDownOutside =
        dismissibleRef.current && event.target === el && isOutsideDialog(el, event);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (
        pointerDownOutside &&
        dismissibleRef.current &&
        event.target === el &&
        isOutsideDialog(el, event)
      ) {
        requestClose();
      }
      pointerDownOutside = false;
    };

    el.addEventListener('pointerdown', handlePointerDown);
    el.addEventListener('pointerup', handlePointerUp);

    return () => {
      clearPendingClose();
      el.removeEventListener('cancel', handleCancel);
      el.removeEventListener('close', handleClose);
      el.removeEventListener('pointerdown', handlePointerDown);
      el.removeEventListener('pointerup', handlePointerUp);
      if (el.open) {
        el.close();
      }
    };
  }, [clearPendingClose, notifyCloseOnce, requestClose]);

  const closedByProp = {
    closedby: dismissible ? 'closerequest' : 'none',
  } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`mwg-modal ${panelClassName}`.trim()}
      {...closedByProp}
    >
      {typeof children === 'function' ? children({ requestClose }) : children}
    </dialog>
  );
}
