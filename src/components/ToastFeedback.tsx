"use client";

import { useEffect, useRef } from "react";
import { useToasts } from "@/components/providers/ToastProvider";

export function ToastFeedback({
  success,
  error,
}: {
  success?: string;
  error?: string;
}) {
  const { addToast } = useToasts();
  const shown = useRef("");

  useEffect(() => {
    const key = `${success ?? ""}|${error ?? ""}`;
    if (!key || key === "|" || key === shown.current) return;
    shown.current = key;
    if (error) addToast(error, { appearance: "error" });
    else if (success) addToast(success, { appearance: "success" });
  }, [addToast, error, success]);

  return null;
}
