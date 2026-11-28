/**
 * Service de tarefas (Kanban)
 * ---------------------------
 * Tauri: tabela SQLite `tasks` (fonte de verdade; seed vem de db/seed.ts).
 * Browser (vite sem Tauri): localStorage — a chave também é a origem do
 * import único para o SQLite (db/legacyImport.ts).
 */

import type { Task, TaskStatus } from "../types";
import { execute, isTauriRuntime, query } from "./database";

export const TASKS_STORAGE_KEY = "study-bloom.tasks.v1";
const STORAGE_KEY = TASKS_STORAGE_KEY;

export type TaskPriority = "alta" | "media" | "baixa";

export type TaskInput = {
  title: string;
  subjectId: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
};

const PRIORITY_TAG: Record<TaskPriority, string> = {
  alta: "Alta prioridade",
  media: "Média prioridade",
  baixa: "Baixa prioridade",
};

const VALID_STATUS = new Set<TaskStatus>(["todo", "doing", "review", "done"]);

const SEED_TASKS: Task[] = [
  {
    id: "t1",
    title: "Lista de integrais",
    subjectId: "calc-1",
    status: "todo",
    tag: "Alta prioridade",
    dueDate: "2026-11-12",
  },
  {
    id: "t2",
    title: "Estudar sub-redes",
    subjectId: "redes",
    status: "todo",
    tag: "Média prioridade",
    dueDate: "2026-11-15",
  },
  {
    id: "t3",
    title: "Modelar banco",
    subjectId: "bd",
    status: "todo",
    tag: "Média prioridade",
    dueDate: "2026-11-14",
  },
  {
    id: "t4",
    title: "Projeto de Python",
    subjectId: "algoritmos",
    status: "doing",
    tag: "Alta prioridade",
  },
  {
    id: "t5",
    title: "Resumo de SQL",
    subjectId: "bd",
    status: "doing",
    tag: "Média prioridade",
  },
  {
    id: "t6",
    title: "Slides de Redes",
    subjectId: "redes",
    status: "review",
    tag: "Baixa prioridade",
  },
  {
    id: "t7",
    title: "Exercícios de limites",
    subjectId: "calc-1",
    status: "review",
    tag: "Média prioridade",
  },
  {
    id: "t8",
    title: "Quiz de derivadas",
    subjectId: "calc-1",
    status: "done",
    tag: "Baixa prioridade",
  },
  {
    id: "t9",
    title: "Configurar Git",
    subjectId: "es",
    status: "done",
    tag: "Baixa prioridade",
  },
  {
    id: "t10",
    title: "Leitura de RFC",
    subjectId: "redes",
    status: "done",
    tag: "Média prioridade",
  },
  {
    id: "t11",
    title: "Lista de funções",
    subjectId: "calc-1",
    status: "done",
    tag: "Baixa prioridade",
  },
];

export type KanbanColumnMeta = {
  status: TaskStatus;
  title: string;
  accent: string;
  tagClass: string;
};

export const KANBAN_COLUMNS: KanbanColumnMeta[] = [
  {
    status: "todo",
    title: "A fazer",
    accent: "bg-bloom-500",
    tagClass: "bg-pastel-lavender text-accent-ink",
  },
  {
    status: "doing",
    title: "Em andamento",
    accent: "bg-sky-400",
    tagClass: "bg-pastel-blue text-pastel-blue-ink",
  },
  {
    status: "review",
    title: "Em revisão",
    accent: "bg-amber-400",
    tagClass: "bg-pastel-yellow text-pastel-yellow-ink",
  },
  {
    status: "done",
    title: "Concluído",
    accent: "bg-emerald-400",
    tagClass: "bg-pastel-mint text-pastel-mint-ink",
  },
];

export const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: "alta", label: "Alta prioridade" },
  { value: "media", label: "Média prioridade" },
  { value: "baixa", label: "Baixa prioridade" },
];

function cloneTasks(tasks: Task[]): Task[] {
  return tasks.map((t) => ({ ...t }));
}

function normalizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== "string" || !t.id) return null;
  if (typeof t.title !== "string" || !t.title.trim()) return null;
  if (typeof t.subjectId !== "string" || !t.subjectId) return null;
  if (typeof t.status !== "string" || !VALID_STATUS.has(t.status as TaskStatus)) {
    return null;
  }
  const tag =
    typeof t.tag === "string" && t.tag.trim()
      ? t.tag
      : PRIORITY_TAG.media;
  const dueDate =
    typeof t.dueDate === "string" && t.dueDate.trim()
      ? t.dueDate
      : undefined;
  return {
    id: t.id,
    title: t.title.trim(),
    subjectId: t.subjectId,
    status: t.status as TaskStatus,
    tag,
    dueDate,
  };
}

/** JSON do localStorage → tarefas válidas; null se ausente/corrompido. */
export function parseStoredTasks(raw: string | null): Task[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    // Chave existe (mesmo `[]`) → não ressemear. Board vazio após deletes deve persistir.
    return parsed
      .map(normalizeTask)
      .filter((t): t is Task => t !== null);
  } catch {
    return null;
  }
}

function readStore(): Task[] | null {
  if (typeof localStorage === "undefined") return null;
  return parseStoredTasks(localStorage.getItem(STORAGE_KEY));
}

export const UPSERT_TASK_SQL = `INSERT OR REPLACE INTO tasks
  (id, title, subject_id, status, tag, due_date, sort_order)
  VALUES ($1, $2, $3, $4, $5, $6, $7)`;

export function taskToParams(task: Task, index: number): unknown[] {
  return [
    task.id,
    task.title,
    task.subjectId,
    task.status,
    task.tag,
    task.dueDate ?? null,
    index,
  ];
}

export function taskFromRow(row: Record<string, unknown>): Task | null {
  return normalizeTask({
    id: row.id,
    title: row.title,
    subjectId: row.subject_id,
    status: row.status,
    tag: row.tag,
    dueDate: row.due_date ?? undefined,
  });
}

/** SQLite: grava só linhas alteradas e apaga as removidas (ordem = sort_order). */
async function writeTasks(prev: Task[], next: Task[]): Promise<void> {
  if (!isTauriRuntime()) {
    writeStore(next);
    return;
  }
  const before = new Map(
    prev.map((t, i) => [t.id, JSON.stringify(taskToParams(t, i))]),
  );
  for (const [i, task] of next.entries()) {
    const params = taskToParams(task, i);
    if (before.get(task.id) !== JSON.stringify(params)) {
      await execute(UPSERT_TASK_SQL, params);
    }
  }
  const keep = new Set(next.map((t) => t.id));
  for (const task of prev) {
    if (!keep.has(task.id)) {
      await execute("DELETE FROM tasks WHERE id = $1", [task.id]);
    }
  }
}

function writeStore(tasks: Task[]): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function priorityFromTag(tag: string): TaskPriority {
  const lower = tag.toLowerCase();
  if (lower.includes("alta")) return "alta";
  if (lower.includes("baixa")) return "baixa";
  return "media";
}

export function tagFromPriority(priority: TaskPriority): string {
  return PRIORITY_TAG[priority];
}

export function formatDueLabel(dueDate?: string): string | null {
  if (!dueDate) return null;
  const date = new Date(`${dueDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dueDate;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

/** Lista tarefas. Browser: na 1ª visita semeia o mock no store local. */
export async function listTasks(): Promise<Task[]> {
  if (isTauriRuntime()) {
    const rows = await query<Record<string, unknown>>(
      "SELECT * FROM tasks ORDER BY sort_order, id",
    );
    return rows.map(taskFromRow).filter((t): t is Task => t !== null);
  }
  const stored = readStore();
  if (stored) return cloneTasks(stored);
  const seed = cloneTasks(SEED_TASKS);
  writeStore(seed);
  return cloneTasks(seed);
}

/** Serializa mutações — evita race de DnD rápido sobrescrevendo o store. */
let mutateQueue: Promise<unknown> = Promise.resolve();

async function mutate(
  updater: (tasks: Task[]) => Task[],
): Promise<Task[]> {
  const run = async (): Promise<Task[]> => {
    const current = await listTasks();
    const next = updater(current);
    await writeTasks(current, next);
    return cloneTasks(next);
  };
  const result = mutateQueue.then(run, run);
  mutateQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export async function createTask(input: TaskInput): Promise<Task> {
  const title = input.title.trim();
  if (!title) throw new Error("Título obrigatório");
  if (!input.subjectId) throw new Error("Disciplina obrigatória");
  if (!VALID_STATUS.has(input.status)) {
    throw new Error("Coluna inválida");
  }

  const task: Task = {
    id: newId(),
    title,
    subjectId: input.subjectId,
    status: input.status,
    tag: tagFromPriority(input.priority),
    dueDate: input.dueDate || undefined,
  };

  await mutate((tasks) => [...tasks, task]);
  return { ...task };
}

export async function updateTask(
  id: string,
  patch: Partial<TaskInput>,
): Promise<Task> {
  if (patch.title !== undefined && !patch.title.trim()) {
    throw new Error("Título obrigatório");
  }
  if (patch.subjectId !== undefined && !patch.subjectId) {
    throw new Error("Disciplina obrigatória");
  }
  if (patch.status !== undefined && !VALID_STATUS.has(patch.status)) {
    throw new Error("Coluna inválida");
  }

  let updated: Task | null = null;

  await mutate((tasks) =>
    tasks.map((task) => {
      if (task.id !== id) return task;
      const next: Task = {
        ...task,
        title:
          patch.title !== undefined ? patch.title.trim() : task.title,
        subjectId: patch.subjectId ?? task.subjectId,
        status: patch.status ?? task.status,
        tag:
          patch.priority !== undefined
            ? tagFromPriority(patch.priority)
            : task.tag,
        dueDate:
          patch.dueDate !== undefined
            ? patch.dueDate || undefined
            : task.dueDate,
      };
      updated = next;
      return next;
    }),
  );

  if (!updated) throw new Error("Tarefa não encontrada");
  return updated;
}

export async function deleteTask(id: string): Promise<void> {
  await mutate((tasks) => tasks.filter((t) => t.id !== id));
}

/** Atualiza status (DnD) e persiste. */
export async function setTaskStatus(
  taskId: string,
  status: TaskStatus,
): Promise<Task[]> {
  if (!VALID_STATUS.has(status)) {
    throw new Error("Coluna inválida");
  }
  return mutate((tasks) => moveTask(tasks, taskId, status));
}

/** Helper síncrono para UI otimista. */
export function moveTask(
  tasks: Task[],
  taskId: string,
  status: TaskStatus,
): Task[] {
  return tasks.map((task) =>
    task.id === taskId ? { ...task, status } : task,
  );
}
