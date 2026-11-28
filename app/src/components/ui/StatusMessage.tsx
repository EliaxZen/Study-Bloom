import type { ReactNode } from "react";

type StatusMessageProps = {
  variant?: "loading" | "empty" | "error";
  children: ReactNode;
};

const STYLES = {
  loading: "text-muted",
  empty: "text-muted",
  error: "text-pastel-pink-ink",
} as const;

/** Mensagem leve de loading / vazio / erro — sem card extra */
export function StatusMessage({
  variant = "loading",
  children,
}: StatusMessageProps) {
  return (
    <p
      role={variant === "error" ? "alert" : "status"}
      className={`text-sm ${STYLES[variant]}`}
    >
      {children}
    </p>
  );
}
