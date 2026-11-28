import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "./memoryStorage";

const KEY = "study-bloom.tasks.v1";

async function freshTasks() {
  vi.resetModules();
  vi.stubGlobal("localStorage", memoryStorage());
  return import("../tasks");
}

function stored() {
  return JSON.parse(localStorage.getItem(KEY) ?? "null");
}

describe("tasks (browser/localStorage)", () => {
  let tasks: Awaited<ReturnType<typeof freshTasks>>;
  beforeEach(async () => {
    tasks = await freshTasks();
  });

  it("semeia na 1ª leitura e persiste", async () => {
    const list = await tasks.listTasks();
    expect(list.length).toBeGreaterThan(0);
    expect(stored()).toHaveLength(list.length);
  });

  it("cria, atualiza, move e apaga", async () => {
    const created = await tasks.createTask({
      title: "  Nova  ",
      subjectId: "bd",
      status: "todo",
      priority: "alta",
    });
    expect(created.title).toBe("Nova");
    expect(created.tag).toBe("Alta prioridade");

    const updated = await tasks.updateTask(created.id, {
      title: "Renomeada",
      priority: "baixa",
    });
    expect(updated.tag).toBe("Baixa prioridade");

    const afterMove = await tasks.setTaskStatus(created.id, "done");
    expect(afterMove.find((t) => t.id === created.id)?.status).toBe("done");

    await tasks.deleteTask(created.id);
    const ids = (stored() as { id: string }[]).map((t) => t.id);
    expect(ids).not.toContain(created.id);
  });

  it("board vazio persiste (não ressemeia)", async () => {
    for (const t of await tasks.listTasks()) await tasks.deleteTask(t.id);
    expect(await tasks.listTasks()).toEqual([]);
  });

  it("valida entrada", async () => {
    await expect(
      tasks.createTask({ title: " ", subjectId: "bd", status: "todo", priority: "media" }),
    ).rejects.toThrow("Título obrigatório");
    await expect(tasks.updateTask("nao-existe", { title: "x" })).rejects.toThrow(
      "Tarefa não encontrada",
    );
  });

  it("fila serializa mutações concorrentes na ordem de chamada", async () => {
    const [first] = await tasks.listTasks();
    const results = await Promise.all([
      tasks.setTaskStatus(first.id, "done"),
      tasks.setTaskStatus(first.id, "review"),
      tasks.createTask({ title: "A", subjectId: "bd", status: "todo", priority: "media" }),
      tasks.setTaskStatus(first.id, "doing"),
    ]);
    expect(results[0].find((t) => t.id === first.id)?.status).toBe("done");
    expect(results[1].find((t) => t.id === first.id)?.status).toBe("review");
    const final = await tasks.listTasks();
    expect(final.find((t) => t.id === first.id)?.status).toBe("doing");
    expect(final.some((t) => t.title === "A")).toBe(true);
  });

  it("um erro na fila não trava as mutações seguintes", async () => {
    const [first] = await tasks.listTasks();
    await expect(
      tasks.setTaskStatus(first.id, "invalido" as never),
    ).rejects.toThrow("Coluna inválida");
    const after = await tasks.setTaskStatus(first.id, "done");
    expect(after.find((t) => t.id === first.id)?.status).toBe("done");
  });
});
