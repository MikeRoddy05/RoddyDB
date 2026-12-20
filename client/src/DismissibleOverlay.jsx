import { useRef } from "react";

export function DismissibleOverlay({ children, className, onDismiss, onKeyDown }) {
  const gesture = useRef(null);
  return <div className={className} onKeyDown={onKeyDown}
    onPointerDown={event => {
      gesture.current = event.button === 0 && event.target === event.currentTarget
        ? { id: event.pointerId, endedOnBackdrop: false } : null;
    }}
    onPointerUp={event => {
      if (gesture.current?.id !== event.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      gesture.current.endedOnBackdrop = hit === event.currentTarget;
    }}
    onPointerCancel={() => { gesture.current = null; }}
    onClick={event => {
      event.stopPropagation();
      const shouldDismiss = gesture.current?.endedOnBackdrop && event.target === event.currentTarget;
      gesture.current = null;
      if (shouldDismiss) onDismiss?.();
    }}>{children}</div>;
}
