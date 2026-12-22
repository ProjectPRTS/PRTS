export type Config = {
  url: string;
  key: string;
  offline?: boolean;
  idle?: number;
  model: string;
};
export type Entry = {
  id: string;
  time: string;
  type: string;
  text: string;
  sid: string;
  mode: number;
  source: string;
  role: string;
  refs?: string[];
  against?: string[];
  status?: string;
  summary?: string;
  sender?: string;
  share?: boolean;
  target?: string;
  progress?: number;
};
export type Profile = { name: string; items: Entry[]; settings?: Config };
export { api } from "./vault";
import { completion } from "./providers";
export { completion };
export const modes = [
  "Интервью R1–R5",
  "С нуля",
  "Предложи за меня",
  "Жизненные ситуации",
  "Импорт",
];
export const rounds = [
  "Вспомните конкретный случай, когда пришлось принять непростое решение. Что произошло?",
  "В какой ещё ситуации вы поступили похожим образом?",
  "Какой принцип лежит в основе этого выбора и что для вас важнее всего?",
  "При каких обстоятельствах вы поступили бы иначе?",
  "Приведите три разных примера, где этот принцип повлиял на ваш выбор.",
];
export const scenes = [
  "Вы руководите проектом. Коллега просит скрыть ошибку перед завтрашней сдачей, иначе команда лишится премии. До встречи с заказчиком пять минут. Что вы скажете коллеге?",
  "Друг просит одолжить крупную сумму сегодня, но эти деньги отложены на лечение. Как вы ему ответите?",
  "Ваша сестра рассчитывает на помощь с переездом, но в тот же день проходит важное собеседование. Перенести его нельзя. Что вы скажете сестре?",
];
export function entry(
  type: string,
  text: string,
  sid = "",
  mode = 0,
  extra: Partial<Entry> = {},
): Entry {
  return {
    id: crypto.randomUUID(),
    time: new Date().toISOString(),
    type,
    text,
    sid,
    mode,
    role: "system",
    source: "manual",
    ...extra,
  };
}
export const compact = (list: Entry[]) =>
  list.map(({ id, role, text, status }) => ({ id, role, text, status }));
export const permitted = (e: Entry) =>
  e.type === "message" &&
  e.role === "user" &&
  (e.source !== "import" || e.share);
export function journal(items: Entry[]) {
  return items
    .filter((e) => e.type === "principle")
    .map((e) => {
      const all = items.filter((x) => x.type === "audit" && x.target === e.id);
      const refs = Array.from(
        new Set([...(e.refs || []), ...all.flatMap((a) => a.refs || [])]),
      );
      const against = Array.from(
        new Set([...(e.against || []), ...all.flatMap((a) => a.against || [])]),
      );
      const count = new Set(
        items
          .filter((x) => refs.includes(x.id) && x.role === "user")
          .map((x) => x.sid),
      ).size;
      return {
        ...e,
        refs,
        against,
        count,
        summary: all.at(-1)?.summary || e.summary,
        status: against.length
          ? "disputed"
          : count >= 3
            ? "confirmed"
            : all.length
              ? "insufficient"
              : "draft",
      };
    });
}
export async function analyze(
  c: Config,
  list: Entry[],
  s: Entry,
  prior?: Entry,
) {
  const raw = await completion(
    c,
    (prior
      ? "Проведи аудит принципа: найди подтверждения, противоречия и пробелы."
      : "Извлеки один принцип, опиши паттерн, стиль речи, исключения и границы. Не домысливай.") +
      ' Только JSON {"text":"принцип","summary":"краткая сводка","refs":["id подтверждений"],"against":["id противоречий"]}. Используй только id user из данных.',
    { principle: prior?.text, messages: compact(list) },
  );
  const result = JSON.parse(raw.replace(/```(json)?/g, ""));
  const valid = (a: unknown) =>
    list
      .filter((e) => e.role === "user" && Array.isArray(a) && a.includes(e.id))
      .map((e) => e.id);
  const refs = valid(result.refs);
  if (!prior && (!refs.length || !result.text)) return null;
  return entry(
    prior ? "audit" : "principle",
    prior?.text || String(result.text),
    s.id,
    s.mode,
    {
      refs,
      against: valid(result.against),
      target: prior?.id,
      summary: String(result.summary || ""),
      source: "ai",
    },
  );
}
export function download(filename: string, data: string | Uint8Array) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([typeof data === "string" ? data : new Uint8Array(data)]),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
