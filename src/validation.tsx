import { useState } from "react";
import { entry, type Entry } from "./model";
import { infer } from "./persona";
const cases: [string, number, string[], number, string[]][] = [
  [
    "Друг просит отзыв о неудачном выступлении за час до следующего выхода. Как вы ответите?",
    0,
    ["Назову слабые места", "Смягчу критику"],
    5,
    ["Дать ему самому решить, что менять", "Поддержать его перед выходом"],
  ],
  [
    "В команде спорят о запуске проекта. Как вы изложите свою позицию?",
    1,
    ["Сразу обозначу своё решение", "Предложу обсудить компромисс"],
    2,
    ["Мне важны измеримые аргументы", "Я доверяю ощущению от разговора"],
  ],
  [
    "Вам предлагают вести незнакомый проект с непредсказуемым результатом. Как поступите?",
    4,
    ["Возьмусь сразу", "Сначала проверю риски"],
    5,
    ["Хочу больше самостоятельности", "Хочу помочь команде"],
  ],
  [
    "На встрече неожиданно отменили вашу инициативу. Как отреагируете?",
    3,
    ["Скажу, что расстроен", "Возьму паузу"],
    0,
    ["Хочу быть искренним", "Хочу сберечь чувства коллег"],
  ],
  [
    "Два маршрута одинаковы по времени. Один советует навигатор, второй вам кажется лучше. Что выберете?",
    2,
    ["Расчёт навигатора", "Собственное чутьё"],
    4,
    ["Мне интересно попробовать новое", "Хочу избежать неожиданностей"],
  ],
  [
    "У команды есть бюджет на один из двух проектов. Как вы его распределите?",
    5,
    ["Выберу свой проект", "Поддержу коллективный проект"],
    1,
    ["Хочу прямо отстоять свою позицию", "Хочу найти общее решение"],
  ],
];
export default function Validation({
  items,
  save,
  busy,
}: {
  items: Entry[];
  save: (e: Entry) => void;
  busy: boolean;
}) {
  const axes = infer(items),
    tests = items.filter((e) => e.type === "test").reverse();
  const options = cases
    .filter((c) => !tests.some((t) => t.target === c[0]) && axes[c[1]].clear)
    .sort((a, b) => Number(axes[b[3]].clear) - Number(axes[a[3]].clear));
  const [trial, set] = useState<{
    scenario: (typeof cases)[number];
    prediction: number;
    reason: number;
  }>();
  const [decision, D] = useState(-1),
    [motivation, M] = useState(-1);
  const next = options[0];
  return (
    <>
      <h2>Проверка модели</h2>
      <p>
        PRTS фиксирует прогноз до вашего ответа по ведущей гипотезе для каждой
        темы. Выберите ближайший вариант. Проверочные ответы не участвуют в
        анализе.
      </p>
      {tests.length > 0 && (
        <div className="notice">
          Совпадения решений: {tests.filter((t) => t.status === "match").length}{" "}
          / {tests.length} · Мотивов:{" "}
          {tests.filter((t) => t.summary === "match").length} /{" "}
          {tests.filter((t) => t.summary !== "unknown").length}
        </div>
      )}
      {!trial ? (
        next ? (
          <button
            className="primary"
            onClick={() => {
              D(-1);
              M(-1);
              set({
                scenario: next,
                prediction: axes[next[1]].side,
                reason: axes[next[3]].clear ? axes[next[3]].side : -1,
              });
            }}
          >
            Начать проверку
          </button>
        ) : (
          <p>
            {tests.length === cases.length
              ? "Все проверочные ситуации пройдены."
              : "Недостаточно данных для нового прогноза. Пройдите интервью по неизученной теме."}
          </p>
        )
      ) : (
        <>
          <h3>{trial.scenario[0]}</h3>
          {[trial.scenario[2], trial.scenario[4]].map((choices, i) => (
            <label key={i}>
              {i ? "Почему?" : "Ваше решение"}
              <select
                value={i ? motivation : decision}
                onChange={(e) => (i ? M : D)(+e.target.value)}
              >
                <option value={-1} disabled>
                  Выберите вариант
                </option>
                {choices.map((s, k) => (
                  <option key={s} value={k}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            disabled={busy || decision < 0 || motivation < 0}
            className="primary"
            onClick={() => {
              const { scenario: c, prediction: p, reason: r } = trial;
              save(
                entry(
                  "test",
                  `Ваш ответ: ${c[2][decision]} · ${c[4][motivation]}\nПрогноз: ${c[2][p]} · ${c[4][r] ?? "недостаточно данных для мотива"}`,
                  "",
                  0,
                  {
                    target: c[0],
                    status: p === decision ? "match" : "miss",
                    summary:
                      r < 0 ? "unknown" : r === motivation ? "match" : "miss",
                  },
                ),
              );
              set(undefined);
            }}
          >
            Сравнить с прогнозом
          </button>
        </>
      )}
      {tests.map((t) => (
        <article className="trial" key={t.id}>
          <h3>{t.target}</h3>
          <p>{t.text}</p>
          <b>
            Решение: {t.status === "match" ? "совпало" : "различается"} · Мотив:{" "}
            {t.summary === "unknown"
              ? "нет прогноза"
              : t.summary === "match"
                ? "совпал"
                : "различается"}
          </b>
        </article>
      ))}
    </>
  );
}
