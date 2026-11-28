/**
 * Classificação de prazos por dia civil local (startOfDay), nunca por timestamp cru.
 * Usado por Início, Kanban e Lembretes.
 */

import { isBefore, isSameDay, parseISO, startOfDay } from "date-fns";

function toDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const date = parseISO(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Atrasado = dia anterior a hoje e não concluído. Vence hoje nunca é atrasado. */
export function isOverdue(
  iso: string | undefined | null,
  done: boolean,
  now = new Date(),
): boolean {
  const date = toDate(iso);
  return !done && date !== null && isBefore(startOfDay(date), startOfDay(now));
}

export function isDueToday(
  iso: string | undefined | null,
  now = new Date(),
): boolean {
  const date = toDate(iso);
  return date !== null && isSameDay(date, now);
}
