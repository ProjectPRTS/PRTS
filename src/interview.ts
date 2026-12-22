import { infer } from "./persona";
import type { Entry } from "./model";
const quote = (text: string) =>
  "«" + text.slice(0, 110) + (text.length > 110 ? "…" : "") + "»";
export function interview(items: Entry[], position = 0, focus?: number) {
  const axes = infer(items),
    last = items.at(-1);
  const asked = (i: number) =>
    items.filter(
      (e) => e.source === "prompt" && e.text === "R1 · " + axes[i].question,
    ).length;
  const a =
    focus !== undefined
      ? axes[focus]
      : (axes.find(
          (x) =>
            x.disputed ||
            (x.against.length && x.support.some((e) => e.id === last?.id)),
        ) ??
        [...axes].sort(
          (x, y) => x.coverage - y.coverage || asked(x.index) - asked(y.index),
        )[0]);
  if (!position) {
    if (a.disputed)
      return `Вы оспорили вывод по теме «${a.name}». Какой случай лучше отражает вашу позицию?`;
    if (a.against.length)
      return `В разных ситуациях вы писали ${quote(a.support[0].text)} и ${quote(a.against[0].text)}. Что изменилось между этими ситуациями?`;
    return a.question;
  }
  const current = last!,
    text = quote(current.text);
  const relevant = axes.find((x) =>
    [...x.support, ...x.against].some((e) => e.id === current.id),
  );
  const other =
    relevant &&
    (relevant.support.includes(current)
      ? relevant.against
      : relevant.support
    ).find((e) => e.id !== current.id);
  if (other && position !== 2)
    return `Ранее вы написали ${quote(other.text)}, а сейчас — ${text}. Изменилась ваша позиция или обстоятельства?`;
  if (current.text.length < 28 && position === 1)
    return `Вы ответили ${text}. Вспомните конкретный эпизод: что вы сделали и к чему это привело?`;
  return [
    "",
    `Вы написали ${text}. В каком другом случае вы поступили подобным образом?`,
    `Что для вас было важнее всего в этом выборе (${text})? Сформулируйте принцип.`,
    `При каких обстоятельствах вы бы отступили от позиции ${text}?`,
    `Как на ваш подход повлиял опыт последних лет? Приведите пример ${relevant ? "по теме «" + relevant.name + "»" : "из другой области жизни"}.`,
  ][position];
}
