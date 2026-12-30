"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastAppearance = "success" | "error";

type Toast = {
  id: number;
  message: string;
  appearance: ToastAppearance;
};

type ToastContextValue = {
  addToast: (
    message: string,
    options?: { appearance?: ToastAppearance }
  ) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToasts() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToasts must be used within ToastProvider");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, options?: { appearance?: ToastAppearance }) => {
      const toast = {
        id: ++nextId.current,
        message,
        appearance: options?.appearance ?? "success",
      };
      setToasts((current) => [...current, toast]);
    },
    []
  );

  const value = useMemo(() => ({ addToast }), [addToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="app-toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <AppToast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function AppToast({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timeout = window.setTimeout(() => onDismiss(toast.id), 5000);
    return () => window.clearTimeout(timeout);
  }, [onDismiss, toast.id]);

  return (
    <div
      className={`app-toast app-toast--${toast.appearance}`}
      role={toast.appearance === "error" ? "alert" : "status"}
    >
      <span>{toast.message}</span>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification">
        ×
      </button>
    </div>
  );
}
