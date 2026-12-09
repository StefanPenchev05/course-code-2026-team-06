import { useEffect, useId, useRef, type ReactNode } from 'react';

export function CalendarDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  function close() {
    if (!dialog.current?.querySelector('[aria-busy="true"]')) onClose();
  }

  return (
    <dialog ref={dialog} className="calendar-dialog" aria-labelledby={heading} onCancel={(event) => {
      event.preventDefault();
      close();
    }}>
      <header className="calendar-dialog__header">
        <h2 id={heading}>{title}</h2>
        <button type="button" className="calendar-arrow" onClick={close} aria-label="Close dialog">×</button>
      </header>
      {children}
    </dialog>
  );
}
