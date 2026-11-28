import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Check, Sparkles } from "lucide-react";
import { StatusMessage } from "../components/ui/StatusMessage";
import { subjectContentPath } from "../constants/contentRoutes";
import { useSubjects } from "../hooks/useSubjects";
import {
  getStaggerContainer,
  getStaggerItem,
  useReducedMotionPreference,
} from "../lib/motion";
import { SUBJECT_BG } from "../lib/subjectColors";
import { cn } from "../lib/utils";
import {
  EMPTY_DASHBOARD_STATS,
  getDashboardStats,
  getTodayAgenda,
  getTodaySummary,
  getUpcomingDeliveries,
  setDeliveryDone,
  type AgendaItem,
  type DashboardStat,
  type DeliveryItem,
  type TodaySummary,
} from "../services/dashboard";

const SHORT_NAMES: Record<string, string> = {
  "calc-1": "Cálculo 1",
  redes: "Redes",
  algoritmos: "Algoritmos",
  bd: "Banco de Dados",
};

const STAT_ICON_BG = {
  lavender: "bg-pastel-lavender text-accent-ink-soft",
  blue: "bg-pastel-blue text-pastel-blue-ink",
  pink: "bg-pastel-pink text-pastel-pink-ink",
} as const;

function todayLabel(now = new Date()) {
  return now
    .toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "short",
    })
    .replace(/\./g, "");
}

export function InicioPage() {
  const reduced = useReducedMotionPreference();
  const stagger = getStaggerContainer(reduced);
  const item = getStaggerItem(reduced);
  const { subjects, loading, error } = useSubjects();
  const [stats, setStats] = useState<DashboardStat[]>([]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([]);
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [dashLoading, setDashLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, a, d, t] = await Promise.all([
          getDashboardStats(),
          getTodayAgenda(),
          getUpcomingDeliveries(),
          getTodaySummary(),
        ]);
        if (!alive) return;
        setStats(s);
        setAgenda(a);
        setDeliveries(d);
        setSummary(t);
      } catch {
        if (!alive) return;
        setStats(EMPTY_DASHBOARD_STATS.map((s) => ({ ...s })));
        setAgenda([]);
        setDeliveries([]);
      } finally {
        if (alive) setDashLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function handleToggleDelivery(delivery: DeliveryItem) {
    const nextDone = !delivery.done;
    // Otimista: ao desmarcar, tira "Concluído" imediatamente (label real vem no refresh)
    setDeliveries((prev) =>
      prev.map((d) =>
        d.id === delivery.id
          ? {
              ...d,
              done: nextDone,
              when: nextDone ? "Concluído" : "…",
              overdue: nextDone ? false : d.overdue,
            }
          : d,
      ),
    );
    try {
      await setDeliveryDone(delivery.id, nextDone);
      const [refreshed, nextStats, nextSummary] = await Promise.all([
        getUpcomingDeliveries(),
        getDashboardStats(),
        getTodaySummary(),
      ]);
      setDeliveries(refreshed);
      setStats(nextStats);
      setSummary(nextSummary);
    } catch {
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === delivery.id
            ? {
                ...d,
                done: delivery.done,
                when: delivery.when,
                overdue: delivery.overdue,
              }
            : d,
        ),
      );
    }
  }

  const todayTiles = summary
    ? [
        { label: "Aulas hoje", value: agenda.length, to: "/grade" },
        { label: "Tarefas para hoje", value: summary.tasksToday, to: "/kanban" },
        {
          label: "Tarefas atrasadas",
          value: summary.overdueTasks,
          to: "/kanban",
          alert: summary.overdueTasks > 0,
        },
        { label: "Lembretes hoje", value: summary.remindersToday, to: "/lembretes" },
        { label: "Flashcards p/ revisar", value: summary.flashcardsDue, to: "/revisao" },
      ]
    : [];
  const todayEmpty = todayTiles.every((tile) => tile.value === 0);

  // Qualquer disciplina cadastrada — sem filtrar por seed/Figma
  const spotlight = subjects.slice(0, 4);

  return (
    <div className="space-y-6">
      <motion.div
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        variants={stagger}
        initial="initial"
        animate="animate"
      >
        {dashLoading && stats.length === 0 ? (
          <StatusMessage>Carregando resumo…</StatusMessage>
        ) : (
          stats.map((stat) => (
            <motion.div
              key={stat.id}
              variants={item}
              className="rounded-2xl border border-bloom-100/80 bg-surface p-4 shadow-sm sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-muted">{stat.label}</p>
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full",
                    STAT_ICON_BG[stat.iconTone],
                  )}
                >
                  <Sparkles className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold tracking-tight text-ink">
                {stat.value}
              </p>
            </motion.div>
          ))
        )}
      </motion.div>

      <section className="rounded-2xl border border-bloom-100/80 bg-surface p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Hoje</h2>
          <span className="rounded-full bg-pastel-lavender px-3 py-1 text-xs font-medium text-accent-ink">
            {todayLabel()}
          </span>
        </div>
        {dashLoading && !summary ? (
          <StatusMessage>Carregando o dia…</StatusMessage>
        ) : todayEmpty ? (
          <StatusMessage variant="empty">
            Dia tranquilo por aqui ✦ nada de aulas, prazos, lembretes ou
            revisões para hoje.
          </StatusMessage>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {todayTiles.map((tile) => (
              <li key={tile.label}>
                <Link
                  to={tile.to}
                  className={cn(
                    "flex h-full flex-col gap-1 rounded-xl px-3 py-3 transition hover:brightness-[0.98]",
                    tile.alert
                      ? "bg-rose-100 text-rose-700"
                      : "bg-bloom-50 text-ink",
                  )}
                >
                  <span className="text-2xl font-bold tracking-tight">
                    {tile.value}
                  </span>
                  <span
                    className={cn(
                      "text-xs",
                      tile.alert ? "font-semibold" : "text-muted",
                    )}
                  >
                    {tile.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-bloom-100/80 bg-surface p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">Agenda de hoje</h2>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-pastel-lavender px-3 py-1 text-xs font-medium text-accent-ink">
                {todayLabel()}
              </span>
              <Link
                to="/grade"
                className="text-xs font-medium text-accent-ink-soft hover:text-accent-ink"
              >
                Grade →
              </Link>
            </div>
          </div>
          {dashLoading ? (
            <StatusMessage>Carregando agenda…</StatusMessage>
          ) : agenda.length === 0 ? (
            <StatusMessage variant="empty">
              Nenhuma aula marcada para hoje.{" "}
              <Link
                to="/grade"
                className="font-medium text-accent-ink-soft hover:text-accent-ink"
              >
                Ver grade
              </Link>
            </StatusMessage>
          ) : (
            <ul className="space-y-2">
              {agenda.map((slot) => (
                <li
                  key={slot.id}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-3",
                    SUBJECT_BG[slot.color],
                  )}
                >
                  <span className="w-12 shrink-0 text-sm font-semibold text-ink/80">
                    {slot.time}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {slot.title}
                    </p>
                  </div>
                  <p className="hidden max-w-[45%] truncate text-right text-xs text-muted sm:block">
                    {slot.detail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-bloom-100/80 bg-surface p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">
              Próximas entregas
            </h2>
            <Link
              to="/kanban"
              className="text-xs font-medium text-accent-ink-soft hover:text-accent-ink"
            >
              Kanban →
            </Link>
          </div>
          {dashLoading ? (
            <StatusMessage>Carregando entregas…</StatusMessage>
          ) : deliveries.length === 0 ? (
            <StatusMessage variant="empty">
              Sem entregas próximas.{" "}
              <Link
                to="/kanban"
                className="font-medium text-accent-ink-soft hover:text-accent-ink"
              >
                Abrir Kanban
              </Link>
            </StatusMessage>
          ) : (
            <ul className="space-y-3">
              {deliveries.map((delivery) => (
                <li key={delivery.id} className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleDelivery(delivery)}
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition",
                      delivery.done
                        ? "border-bloom-400 bg-bloom-500 text-white"
                        : "border-bloom-200 bg-surface hover:border-bloom-300",
                    )}
                    aria-pressed={delivery.done}
                    aria-label={
                      delivery.done
                        ? `Desmarcar ${delivery.title}`
                        : `Concluir ${delivery.title}`
                    }
                  >
                    {delivery.done ? (
                      <Check className="h-3 w-3" strokeWidth={3} />
                    ) : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    {delivery.id.startsWith("task:") ? (
                      <Link
                        to="/kanban"
                        className={cn(
                          "text-sm font-medium hover:text-accent-ink",
                          delivery.done
                            ? "text-muted line-through"
                            : "text-ink",
                        )}
                      >
                        {delivery.title}
                      </Link>
                    ) : (
                      <Link
                        to="/calendario"
                        className={cn(
                          "text-sm font-medium hover:text-accent-ink",
                          delivery.done
                            ? "text-muted line-through"
                            : "text-ink",
                        )}
                      >
                        {delivery.title}
                      </Link>
                    )}
                  </div>
                  {delivery.overdue ? (
                    <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                      Atrasada · {delivery.when}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">{delivery.when}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Minhas disciplinas</h2>
          <Link
            to="/disciplinas"
            className="text-sm font-medium text-accent-ink-soft hover:text-accent-ink"
          >
            Ver todas →
          </Link>
        </div>

        {loading ? (
          <StatusMessage>Carregando…</StatusMessage>
        ) : error ? (
          <StatusMessage variant="error">{error}</StatusMessage>
        ) : spotlight.length === 0 ? (
          <StatusMessage variant="empty">
            Nenhuma disciplina ainda.{" "}
            <Link
              to="/disciplinas"
              className="font-medium text-accent-ink-soft hover:text-accent-ink"
            >
              Adicionar em Disciplinas
            </Link>
          </StatusMessage>
        ) : (
          <motion.div
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            variants={stagger}
            initial="initial"
            animate="animate"
          >
            {spotlight.map((subject) => (
              <motion.div key={subject.id} variants={item}>
                <Link
                  to={subjectContentPath(subject.id)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 rounded-2xl px-4 py-6 text-center shadow-sm transition hover:brightness-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bloom-500",
                    SUBJECT_BG[subject.color],
                  )}
                >
                  <span className="text-2xl font-semibold text-ink/80">
                    {subject.icon}
                  </span>
                  <span className="text-sm font-semibold text-ink">
                    {SHORT_NAMES[subject.id] ?? subject.name}
                  </span>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}
      </section>
    </div>
  );
}
