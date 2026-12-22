import { permitted, type Entry } from "./model";
export const dimensions = [
  {
    name: "Ценности",
    poles: ["Открытость", "Тактичность"],
    patterns: [
      /честн|правд|открыто|не скры|искрен/,
      /тактич|щад|промолч|скрою|умолч|не обид|сберечь чувств/,
    ],
    question:
      "Вспомните, когда правда могла задеть близкого. Что вы сказали и почему?",
  },
  {
    name: "Коммуникация",
    poles: ["Прямой разговор", "Поиск компромисса"],
    patterns: [
      /прямо|напрямую|прямот|скажу как есть|прямолин|настою/,
      /договор|компромисс|обсуд|выслуш|согласи|общий язык/,
    ],
    question:
      "Вспомните спор с коллегой. Какими словами вы попытались его разрешить?",
  },
  {
    name: "Мировоззрение",
    poles: ["Опора на факты", "Опора на интуицию"],
    patterns: [
      /факт|логик|логич|анализ|данны|доказател|рационал/,
      /интуиц|чуть[её]|предчувств|внутренн.*голос|ощущен/,
    ],
    question:
      "Когда факты расходились с интуицией, как вы решили, чему доверять?",
  },
  {
    name: "Эмоции",
    poles: ["Выражение чувств", "Сдержанность"],
    patterns: [
      /делюсь|выражаю|покажу|говорю о чувств|расскажу|плачу|выплес/,
      /сдерж|держу в себе|успоко|скрываю|молчу|остын|пауза/,
    ],
    question:
      "Вспомните сильное волнение. Как окружающие узнали о ваших чувствах?",
  },
  {
    name: "Поведение",
    poles: ["Готовность рисковать", "Осторожность"],
    patterns: [
      /рискну|рискую|рискован|решусь|спонтан|люблю риск|попробую/,
      /осторож|безопас|предусмотр|не рис|избега.*риск|проверю|подстрах|планир/,
    ],
    question:
      "Расскажите о рискованной возможности. Как вы поступили и что повлияло на выбор?",
  },
  {
    name: "Мотивация",
    poles: ["Самостоятельность", "Общий результат"],
    patterns: [
      /самостоят|независ|свобод|автоном|сам[а]? реш|личн.*цел/,
      /помо[гщч]|команд|вместе|общ[аиу].*цел|поддерж|коллектив/,
    ],
    question:
      "Когда ваши цели не совпадали с целями команды, чему вы отдали приоритет?",
  },
];
export function infer(items: Entry[]) {
  const messages = items.filter(
    (e) => permitted(e) && e.mode !== 2 && e.source !== "approved_suggestion",
  );
  return dimensions.map((d, index) => {
    const groups: Entry[][] = [[], []];
    const seen = new Set<string>();
    for (const e of messages) {
      const text = e.text.toLowerCase().trim();
      if (seen.has(text)) continue;
      seen.add(text);
      d.patterns.forEach((re, i) => {
        const match = re.exec(text);
        if (match && !/не\s+$/.test(text.slice(0, match.index)))
          groups[i].push(e);
      });
    }
    const count = (list: Entry[]) => new Set(list.map((e) => e.sid)).size;
    const weight = (list: Entry[]) =>
      count(list) * 2 + Math.min(list.length, 6);
    const side = Number(weight(groups[1]) > weight(groups[0])),
      support = groups[side],
      against = groups[1 - side];
    const all = [...new Set([...support, ...against])],
      sources = count(all),
      total = all.length;
    const coverage = Math.round(
      100 * Math.min(1, sources / 6 + Math.min(total, 6) / 12),
    );
    const confidence = total
      ? Math.round(
          (100 * Math.min(1, weight(support) / 12) * weight(support)) /
            (weight(support) + weight(against)),
        )
      : 0;
    const review = items
      .filter((e) => e.type === "review" && e.target === d.name)
      .at(-1);
    const disputed = review?.status === "disputed";
    const clear = weight(support) > weight(against) && !disputed;
    const latest = [...all, ...(review ? [review] : [])]
      .sort((a, b) => a.time.localeCompare(b.time))
      .at(-1);
    return {
      ...d,
      index,
      side,
      support,
      against,
      total,
      sources,
      confidence,
      coverage,
      review,
      disputed,
      clear,
      latest,
      label: disputed
        ? "Оспорено"
        : clear
          ? d.poles[side]
          : total
            ? "Смешанные сигналы"
            : "Нет наблюдений",
    };
  });
}
export type Axis = ReturnType<typeof infer>[number];
