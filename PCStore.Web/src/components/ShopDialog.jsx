import { useLayoutEffect, useRef } from 'react';

// The browser handles focus trapping, restoring focus and stacking nested dialogs.
export default function ShopDialog({ label, onDismiss, children, className = '' }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'shop-dialog ' + className}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
