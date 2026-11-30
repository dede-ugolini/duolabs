import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

// Toasts and a confirmation dialog, replacing window.alert/confirm (which
// block the page and look out of place).
const FeedbackContext = createContext(null);

const tones = {
  success: { icon: '✓', box: 'border-emerald-700/60 bg-emerald-950/95 text-emerald-100', badge: 'bg-emerald-500 text-gray-950' },
  error: { icon: '!', box: 'border-red-800/70 bg-red-950/95 text-red-100', badge: 'bg-red-500 text-white' },
  info: { icon: 'i', box: 'border-gray-700 bg-gray-900/95 text-gray-100', badge: 'bg-gray-500 text-white' }
};

let nextToastId = 1;

function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 w-80 max-w-[calc(100vw-3rem)]" aria-live="polite">
      {toasts.map((t) => {
        const tone = tones[t.tone];
        return (
          <button
            key={t.id}
            onClick={() => onDismiss(t.id)}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`animate-toast-in flex items-start gap-3 text-left px-4 py-3 rounded-xl border shadow-2xl backdrop-blur text-sm ${tone.box}`}
          >
            <span className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs font-black ${tone.badge}`}>
              {tone.icon}
            </span>
            <span className="leading-snug">{t.message}</span>
          </button>
        );
      })}
    </div>
  );
}

function ConfirmDialog({ dialog, onClose }) {
  const confirmRef = useRef(null);
  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/60 animate-fade-in" onClick={() => onClose(false)}>
      <div
        role="dialog"
        aria-modal="true"
        className="animate-slide-up w-full max-w-sm bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-white mb-2">{dialog.title}</h3>
        {dialog.message && <p className="text-sm text-gray-400 mb-6">{dialog.message}</p>}
        <div className="flex justify-end gap-3">
          <button
            onClick={() => onClose(false)}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-300 bg-gray-800 hover:bg-gray-700 transition"
          >
            {dialog.cancelLabel || 'Cancelar'}
          </button>
          <button
            ref={confirmRef}
            onClick={() => onClose(true)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-900 ${
              dialog.danger ? 'bg-red-600 hover:bg-red-500 focus-visible:ring-red-400' : 'bg-emerald-600 hover:bg-emerald-500 focus-visible:ring-emerald-400'
            }`}
          >
            {dialog.confirmLabel || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (tone, message) => {
      const id = nextToastId++;
      setToasts((list) => [...list.slice(-2), { id, tone, message }]);
      setTimeout(() => dismiss(id), tone === 'error' ? 5000 : 3000);
    },
    [dismiss]
  );

  // confirm({ title, message, confirmLabel, cancelLabel, danger }) resolves
  // to true or false.
  const confirm = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve })), []);

  const closeDialog = useCallback((answer) => {
    setDialog((current) => {
      current?.resolve(answer);
      return null;
    });
  }, []);

  const value = useMemo(
    () => ({
      toast: {
        success: (message) => push('success', message),
        error: (message) => push('error', message),
        info: (message) => push('info', message)
      },
      confirm
    }),
    [push, confirm]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismiss} />
      {dialog && <ConfirmDialog dialog={dialog} onClose={closeDialog} />}
    </FeedbackContext.Provider>
  );
}

export const useFeedback = () => useContext(FeedbackContext);
