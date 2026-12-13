import fs from "fs";
import path from "path";
import type { MemStorage } from "./storage";

const FILE = process.env.DATA_FILE || path.resolve(process.cwd(), "data", "storage.json");
const KEYS = ["decks", "tarotCards", "readings", "spreadReadings", "customUploads"] as const;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export function withPersistence(s: MemStorage): MemStorage {
  const a = s as any;
  const seeded: Record<string, Set<string>> = {};
  for (const k of KEYS) seeded[k] = new Set<string>(a[k].keys());

  try {
    if (fs.existsSync(FILE)) {
      const snap = JSON.parse(fs.readFileSync(FILE, "utf8"), (_k, v) =>
        typeof v === "string" && ISO.test(v) ? new Date(v) : v,
      );
      for (const k of KEYS) for (const [id, val] of snap[k] ?? []) a[k].set(id, val);
      console.log(`[persist] snapshot carregado de ${FILE}`);
    }
  } catch (e) {
    console.error("[persist] falha ao carregar snapshot:", e);
  }

  let timer: NodeJS.Timeout | null = null;
  const save = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        const snap: Record<string, [string, unknown][]> = {};
        for (const k of KEYS)
          snap[k] = [...a[k].entries()].filter(([id]) => !seeded[k].has(id as string));
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        fs.writeFileSync(FILE + ".tmp", JSON.stringify(snap));
        fs.renameSync(FILE + ".tmp", FILE);
      } catch (e) {
        console.error("[persist] falha ao salvar:", e);
      }
    }, 300);
  };

  return new Proxy(s, {
    get(t, p) {
      const v = (t as any)[p];
      if (typeof v !== "function") return v;
      if (/^(create|update|delete)/.test(String(p))) {
        return (...args: any[]) => {
          const out = v.apply(t, args);
          Promise.resolve(out).then(save);
          return out;
        };
      }
      return v.bind(t);
    },
  });
}
