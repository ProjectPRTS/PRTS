"use client";
import { useEffect, useRef, useState } from "react";
import {
  ScanFace,
  Target,
  LayoutDashboard,
  MessagesSquare,
  BookOpen,
  FolderInput,
  Terminal,
  Download,
  Plus,
  Send,
  Drama,
  Settings,
} from "lucide-react";
import {
  Entry,
  Config,
  Profile,
  api,
  entry,
  modes,
  rounds,
  scenes,
  permitted,
  completion,
  compact,
  analyze,
  journal,
  download,
} from "./model";
import Archive, { backup } from "./archive";
import PersonaPanel from "./PersonaPanel";
import Validation from "./validation";
import { interview } from "./interview";
const pages = [
  "Обзор",
  "Сессии",
  "Журнал принципов",
  "Архив",
  "Ситуации",
  "Сырой лог",
  "Модель личности",
  "Проверка модели",
];
const icons = [
  LayoutDashboard,
  MessagesSquare,
  BookOpen,
  FolderInput,
  Drama,
  Terminal,
  ScanFace,
  Target,
];
const date = (e: Entry) => new Date(e.time).toLocaleString("ru");
export default function Workspace({
  user,
  cfg,
  settings,
}: {
  user: Profile;
  cfg: Config;
  settings: () => void;
}) {
  const [items, I] = useState(user.items),
    [page, P] = useState(0),
    [sid, S] = useState(""),
    [draft, D] = useState(""),
    [mode, M] = useState(0),
    [title, T] = useState(""),
    [query, Q] = useState(""),
    [filter, F] = useState(""),
    [note, N] = useState(""),
    [busy, B] = useState(false),
    [exporting, Export] = useState(false),
    [running, R] = useState(false);
  const pause = useRef(false),
    box = useRef<HTMLDivElement>(null);
  const sessions = items.filter((e) => e.type === "session").reverse(),
    s = sessions.find((e) => e.id === sid)!,
    log = items.filter((e) => e.sid === sid && e.type !== "file"),
    chat = log.filter((e) => e.type === "message"),
    manual = chat.filter((e) => e.source !== "import"),
    imports = chat.filter((e) => e.source === "import" && e.share),
    j = journal(items).reverse(),
    progress = log.filter((e) => e.type === "progress").at(-1)?.progress || 0;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [items, sid, page]);
  useEffect(
    () => () => {
      pause.current = true;
    },
    [],
  );
  async function save(list: Entry[]) {
    await api("append", { items: list, owner: user.name });
    I((old) => [...old, ...list]);
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    B(true);
    N("");
    try {
      await task();
    } catch (e) {
      N(String(e));
    } finally {
      B(false);
      R(false);
    }
  }
  function go(n: number) {
    P(n);
    Q("");
    N("");
    D("");
    F("");
  }
  function open(id: string) {
    S(id);
    go(7);
  }
  async function start(m: number, focus?: number) {
    const session = entry(
      "session",
      title.trim() || `${modes[m]} · ${sessions.length + 1}`,
      "",
      m,
    );
    let prompt = [
      "R1 · " + interview(items, 0, focus),
      "Расскажите о мысли или событии, которое хотите разобрать.",
      "Опишите контекст и сообщение, на которое хотите ответить.",
      scenes[sessions.filter((e) => e.mode === 3).length % scenes.length],
    ][m];
    if (m === 3 && cfg.model)
      prompt = await completion(
        cfg,
        "Придумай реалистичную ситуацию. Опиши роль собеседника, конфликт, ставки, ограничения. Задай один вопрос. Никогда не отвечай за пользователя.",
      );
    await save([
      session,
      entry("message", prompt, session.id, m, {
        role: "assistant",
        source: "prompt",
      }),
    ]);
    T("");
    open(session.id);
  }
  async function answer() {
    const text = draft.trim();
    if (!text) return;
    const m = s.mode;
    const msg = entry("message", text, sid, m, { role: "user" });
    const list = [...manual, msg],
      answers = list.filter((x) => x.role === "user");
    const n = answers.length;
    const bot = (v: string) =>
      entry("message", v, sid, m, {
        role: "assistant",
        source: cfg.model ? "ai" : "prompt",
      });
    const result = [msg];
    if (m === 2) {
      const evidence = items
        .filter(
          (e) =>
            e.source === "approved_suggestion" ||
            (e.source === "import" && permitted(e)),
        )
        .sort(
          (a, b) =>
            Number(b.source === "approved_suggestion") -
            Number(a.source === "approved_suggestion"),
        );
      const context = [
        ...evidence.slice(0, 50),
        ...j.slice(0, 20),
        ...items.filter((e) => e.type === "red_line"),
      ];
      if (!evidence.length && !j.length)
        result.push(
          bot(
            "Пока не хватает примеров. Какой принцип важен для вас здесь? Добавьте его через интервью или импортируйте примеры ответов.",
          ),
        );
      else {
        const suggestion = cfg.model
          ? await completion(
              cfg,
              "Предложи короткий ответ от первого лица. Учитывай только предоставленные принципы и сообщения, приоритет approved. red_line — запрещенные формулировки. При нехватке данных задай вопрос с префиксом «Уточнение:».",
              {
                request: text,
                examples: context.map((e) => [e.type, e.source, e.text]),
              },
            )
          : evidence.find((e) => e.source === "approved_suggestion")?.text ||
            j[0]?.text ||
            "Уточнение: Каким принципом следует руководствоваться?";
        result.push(
          suggestion.startsWith("Уточнение:")
            ? bot(suggestion)
            : { ...bot(suggestion), status: "draft", source: "suggested" },
        );
      }
    } else {
      const block = m === 0 ? 5 : 3;
      const pos = n % block;
      if (pos === 0) {
        const recent = answers.slice(-block);
        const principle = cfg.model
          ? await analyze(cfg, list.slice(-block * 2), s)
          : entry("principle", recent[m === 0 ? 2 : 1].text, sid, m, {
              refs: recent.map((e) => e.id),
              summary: recent[0].text,
            });
        if (principle) result.push(principle);
        result.push(
          bot(
            principle
              ? "Блок завершён. Запись добавлена в журнал."
              : "Модель не нашла подтверждения принципа. Уточните ответы.",
          ),
        );
      } else {
        const q =
          m === 0
            ? interview([...items, msg], pos)
            : pos === 1
              ? rounds[2]
              : rounds[3];
        const question = cfg.model
          ? await completion(
              cfg,
              "Задай ровно один уточняющий вопрос по текущей теме, не отвечай за пользователя. Цель вопроса: " +
                q,
              compact(list.slice(-10)),
            )
          : q;
        result.push(bot((m === 0 ? `R${pos + 1} · ` : "") + question));
      }
    }
    await save(result);
    D("");
  }
  async function batch() {
    pause.current = false;
    R(true);
    for (let i = progress; i < imports.length; i += 25) {
      if (pause.current) {
        N("Анализ приостановлен");
        return;
      }
      const part = imports.slice(i, i + 25);
      N(`ANALYSIS // ${i} — ${i + part.length} / ${imports.length}`);
      const p = await analyze(cfg, part, s);
      await save([
        ...(p ? [p] : []),
        entry(
          "progress",
          p ? "Найден принцип" : "Нет подтверждений",
          sid,
          s.mode,
          { progress: i + part.length },
        ),
      ]);
    }
    N("Анализ завершён");
  }
  async function audit(p: Entry) {
    if (!cfg.model) {
      settings();
      return;
    }
    const list = items
      .filter(
        (e) =>
          (permitted(e) && e.mode !== 2) || e.source === "approved_suggestion",
      )
      .slice(-300);
    const a = await analyze(
      cfg,
      list,
      sessions.find((e) => e.id === p.sid)!,
      p,
    );
    if (a) {
      await save([a]);
      N("Аудит завершён");
    }
  }
  const matches = (e: Entry) =>
    e.text.toLowerCase().includes(query.toLowerCase()) || e.id.includes(query);
  const search = (
    <input
      placeholder="Поиск по тексту или ID"
      value={query}
      onChange={(e) => Q(e.target.value)}
    />
  );
  const recent = sessions.filter(
    (e) =>
      (page !== 4 || e.mode === 3) &&
      (matches(e) ||
        items.some(
          (x) => x.sid === e.id && x.type === "message" && matches(x),
        )),
  );
  const blocks = (page === 0 ? j.slice(0, 3) : j)
    .filter((e) => matches(e) && (!filter || e.status === filter))
    .map((e) => (
      <details key={e.id}>
        <summary>
          {e.text}{" "}
          <code>
            {e.status} · {e.count}/3
          </code>
        </summary>
        <p>{e.summary}</p>
        <p>
          Уверенность по числу источников:{" "}
          {e.status === "disputed"
            ? "спорная"
            : Math.min(100, Math.round((100 * e.count) / 3)) + "%"}
        </p>
        {[...e.refs, ...e.against].map((id) => (
          <button
            key={id}
            className="listItem"
            onClick={() => {
              go(5);
              Q(id);
            }}
          >
            {e.against.includes(id) ? "Противоречие" : "Источник"} ·{" "}
            {items.find((x) => x.id === id)?.text} ↗
          </button>
        ))}
        <button
          className="outline"
          disabled={busy}
          onClick={() => run(() => audit(e))}
        >
          {cfg.model ? "Аудит принципа" : "Настроить модель для аудита"}
        </button>
      </details>
    ));
  const closed = manual.at(-1)?.text.startsWith("Блок завершён");
  return (
    <main className="work">
      <aside>
        <div className="micro">ПРОФИЛЬ // {user.name}</div>
        {[0, 6, 7, 1, 2, 3, 4, 5].map((index) => {
          const Icon = icons[index],
            t = pages[index],
            i = index >= 6 ? index + 2 : index;
          return (
            <button
              key={t}
              disabled={busy}
              className={
                page === i || (i === 1 && (page === 6 || page === 7))
                  ? "selected"
                  : ""
              }
              onClick={() => go(i)}
            >
              <Icon />
              {t}
            </button>
          );
        })}
        <hr />
        <button onClick={settings}>
          <Settings />
          {cfg.model || "Настроить API"}
        </button>
        <button onClick={() => Export(true)}>
          <Download />
          Резервная копия
        </button>
      </aside>
      {exporting && (
        <div className="overlay">
          <form
            className="card settings"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                pass = String(f.get("pass"));
              if (pass !== f.get("again")) {
                e.currentTarget.querySelector("p")!.textContent =
                  "Пароли не совпадают";
                return;
              }
              Export(false);
              run(() => backup(items, pass));
            }}
          >
            <h2>Резервная копия</h2>
            <p>
              Сессии, файлы и выводы без ключей API. Используйте отдельный
              пароль от 8 символов.
            </p>
            <label>
              Пароль копии
              <input
                autoFocus
                type="password"
                name="pass"
                minLength={8}
                required
              />
            </label>
            <label>
              Повторите пароль
              <input type="password" name="again" required />
            </label>
            <div className="row">
              <button type="button" onClick={() => Export(false)}>
                Отмена
              </button>
              <button className="primary">Скачать .prts</button>
            </div>
          </form>
        </div>
      )}
      <section className="card panel" key={page}>
        {page === 8 && (
          <PersonaPanel
            items={items}
            busy={busy}
            save={(e) => run(() => save([e]))}
            start={(index) => run(() => start(0, index))}
            source={(id) => {
              go(5);
              Q(id);
            }}
          />
        )}
        {page === 9 && (
          <Validation
            items={items}
            busy={busy}
            save={(e) => run(() => save([e]))}
          />
        )}

        {note && <div className="notice mono">{note}</div>}
        {[0, 1, 4].includes(page) && (
          <>
            <div className="row">
              <h2>{pages[page]}</h2>
              <button
                disabled={busy}
                className="primary"
                onClick={() => (page === 4 ? run(() => start(3)) : go(6))}
              >
                <Plus />
                {page === 4 ? "Новая ситуация" : "Новая сессия"}
              </button>
            </div>
            {page === 0 ? (
              <>
                <div className="stats">
                  {["Сессии", "Принципы", "Импорты"].map((t, i) => (
                    <button key={t} onClick={() => go(i + 1)}>
                      {t}
                      <strong>
                        {
                          [
                            sessions.length,
                            j.length,
                            items.filter((e) => e.type === "file").length,
                          ][i]
                        }
                      </strong>
                    </button>
                  ))}
                </div>
                <div className="row">
                  <button className="outline" onClick={() => go(8)}>
                    <ScanFace />
                    Модель личности
                  </button>
                  <button className="outline" onClick={() => go(9)}>
                    <Target />
                    Проверка модели
                  </button>
                </div>
                <div className="row">
                  <h3>Последние сессии</h3>
                  <button onClick={() => go(3)}>
                    <FolderInput />
                    Импорт переписки
                  </button>
                </div>
              </>
            ) : (
              <div className="space">{search}</div>
            )}
            {!recent.length && (
              <p>
                Сессий пока нет. Начните новый диалог или загрузите переписку.
              </p>
            )}
            {recent.slice(0, page ? undefined : 4).map((e) => (
              <button
                key={e.id}
                className="listItem"
                onClick={() => open(e.id)}
              >
                {e.text}
                <code>{date(e)}</code>
              </button>
            ))}
            {!page && (
              <>
                <h3>Последние принципы</h3>
                {blocks.length ? (
                  blocks
                ) : (
                  <p>
                    Принципы появятся здесь после завершения интервью или
                    анализа переписки.
                  </p>
                )}
              </>
            )}
          </>
        )}
        {page === 6 && (
          <>
            <h2>Новая сессия</h2>
            <label>
              Название
              <input
                placeholder="Автоматическое название"
                value={title}
                onChange={(e) => T(e.target.value)}
              />
            </label>
            <label>
              Режим
              <select value={mode} onChange={(e) => M(+e.target.value)}>
                {modes.slice(0, 4).map((v, i) => (
                  <option value={i} key={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {cfg.model
                ? "Модель: " + cfg.model
                : "Локальный режим без ИИ. Для генерации и анализа подключите модель в настройках."}
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(() => start(mode))}
            >
              Начать сессию
            </button>
          </>
        )}
        {page === 2 && (
          <>
            <h2>Журнал принципов</h2>
            <p>
              Подтверждение требует трёх разных сессий. Аудит проверяет до 300
              последних разрешённых сообщений через API.
            </p>
            {search}
            <select value={filter} onChange={(e) => F(e.target.value)}>
              <option value="">Все статусы</option>
              {["draft", "confirmed", "disputed", "insufficient"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {blocks.length ? blocks : <p>Нет записей</p>}
          </>
        )}
        {page === 3 && <Archive items={items} save={save} open={open} />}
        {page === 5 && (
          <>
            <h2>Сырой лог</h2>
            <p>
              События профиля в обратном порядке. Оригиналы файлов доступны в
              архиве.
            </p>
            {search}
            {items
              .filter((e) => e.type !== "file" && matches(e))
              .reverse()
              .map((e) => (
                <pre key={e.id}>{JSON.stringify(e, null, 2)}</pre>
              ))}
          </>
        )}
        {page === 7 && s && (
          <>
            <div className="row">
              <h2>{s.text}</h2>
              <div className="row">
                <button
                  onClick={() =>
                    download(
                      "session.jsonl",
                      [s, ...log].map((e) => JSON.stringify(e)).join("\n"),
                    )
                  }
                >
                  <Download />
                  JSONL
                </button>
                <button
                  onClick={() =>
                    download(
                      "session.md",
                      "# " +
                        s.text +
                        "\n\n" +
                        log
                          .map((e) => `**${e.role} · ${e.type}** ${e.text}`)
                          .join("\n\n"),
                    )
                  }
                >
                  Markdown
                </button>
              </div>
            </div>
            <p>
              {modes[s.mode]} // {chat.length} сообщений
            </p>
            {imports.length > 0 && (
              <div className="row">
                <code>
                  INDEX // {progress} / {imports.length}
                </code>
                {running ? (
                  <button onClick={() => (pause.current = true)}>
                    Остановить
                  </button>
                ) : (
                  progress < imports.length && (
                    <button
                      className="outline"
                      onClick={() => (cfg.model ? run(batch) : settings())}
                    >
                      {!cfg.model
                        ? "Настроить модель для анализа"
                        : progress
                          ? "Продолжить"
                          : "Пакетный анализ"}
                    </button>
                  )
                )}
              </div>
            )}
            <div className="chat" ref={box}>
              {chat.map((e) => {
                const decision = log.find((x) => x.target === e.id);
                return (
                  <article
                    key={e.id}
                    className={e.role === "user" ? "mine" : ""}
                  >
                    <code>
                      {e.sender || (e.role === "user" ? "ВЫ" : "PRTS")} //{" "}
                      {decision?.status || e.status || date(e)}
                    </code>
                    <div>{e.text}</div>
                    {e.status === "draft" && !decision && (
                      <div className="row">
                        <button
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              save([
                                entry("message", e.text, sid, s.mode, {
                                  role: "user",
                                  source: "approved_suggestion",
                                  target: e.id,
                                  status: "approved",
                                }),
                              ]),
                            )
                          }
                        >
                          Принять
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            const reason = prompt("Причина отказа", "Это не я");
                            if (reason)
                              run(() =>
                                save([
                                  entry(
                                    reason.toLowerCase().includes("это не я")
                                      ? "red_line"
                                      : "reject",
                                    reason + ": " + e.text,
                                    sid,
                                    s.mode,
                                    { target: e.id, status: "rejected" },
                                  ),
                                ]),
                              );
                          }}
                        >
                          Отклонить
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {s.mode !== 4 &&
              (closed ? (
                <button className="primary" onClick={() => go(2)}>
                  Открыть журнал
                </button>
              ) : (
                <form
                  className="row composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(answer);
                  }}
                >
                  <textarea
                    required
                    placeholder="Ваш ответ…"
                    rows={2}
                    value={draft}
                    onChange={(e) => D(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        run(answer);
                      }
                    }}
                  />
                  <button className="primary" disabled={busy} title="Отправить">
                    <Send />
                  </button>
                </form>
              ))}
            {log
              .filter((e) => e.type === "principle")
              .map((e) => (
                <p key={e.id}>Принцип: {e.text}</p>
              ))}
          </>
        )}
        {busy && !running && <p className="mono">Обработка…</p>}
      </section>
    </main>
  );
}
