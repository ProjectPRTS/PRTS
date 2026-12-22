import { entry, type Entry } from "./model";
import { infer } from "./persona";
export default function PersonaPanel({
  items,
  start,
  save,
  busy,
  source,
}: {
  items: Entry[];
  start: (index: number) => void;
  save: (e: Entry) => void;
  busy: boolean;
  source: (id: string) => void;
}) {
  return (
    <>
      <h2>Модель личности</h2>
      <p>
        Локальные гипотезы по ключевым словам в ваших ответах и разрешённых
        сообщениях. Это не диагноз. Изученность показывает объём материала, а не
        точность прогноза.
      </p>
      <details>
        <summary>Как считаются показатели?</summary>
        <p>
          Изученность: половина за три разные сессии, половина за шесть
          уникальных наблюдений. Уверенность: две единицы за сессию и одна за
          каждую из первых шести цитат в поддержку вывода, до 12 единиц.
          Результат умножается на долю поддержки среди всех сигналов. Повторы не
          учитываются. Правила могут ошибаться в контексте и отрицаниях.
        </p>
      </details>
      {infer(items).map((a) => (
        <details className="axis" key={a.name}>
          <summary>
            <span className="row">
              <strong>{a.name}</strong>
              <span>{a.label}</span>
            </span>
            <span className="meter">
              <i style={{ width: a.coverage + "%" }} />
            </span>
            <span className="row">
              <code>Изученность {a.coverage}%</code>
              <code>Уверенность {a.clear ? a.confidence + "%" : "—"}</code>
            </span>
          </summary>
          <p>
            Наблюдения: {a.total} · Сессии: {a.sources} · Последний пересмотр:{" "}
            {a.latest ? new Date(a.latest.time).toLocaleString("ru") : "—"}
          </p>
          {[a.support, a.against].map((list, i) => (
            <div key={i}>
              <h3>
                {i ? "Противоречия" : "Основания"} ·{" "}
                {a.poles[i ? 1 - a.side : a.side]}
              </h3>
              {!list.length && <p>Нет примеров</p>}
              {list.map((e) => (
                <button
                  className="listItem"
                  key={e.id}
                  onClick={() => source(e.id)}
                >
                  {e.text} ↗
                </button>
              ))}
            </div>
          ))}
          <div className="row">
            <button
              className="primary"
              disabled={busy}
              onClick={() => start(a.index)}
            >
              Интервью по теме
            </button>
            {!!a.total && (
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  save(
                    entry("review", a.label, "", 0, {
                      target: a.name,
                      status: a.disputed ? "accepted" : "disputed",
                    }),
                  )
                }
              >
                {a.disputed ? "Снять возражение" : "Оспорить вывод"}
              </button>
            )}
          </div>
        </details>
      ))}{" "}
    </>
  );
}
