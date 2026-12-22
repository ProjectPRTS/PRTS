"use client";
import { useEffect, useState } from "react";
import {
  Settings,
  ArrowRight,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  Terminal,
  Sun,
  Moon,
  X,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { Terrain, Emblem } from "./art";
import Workspace from "./workspace";
import { api, Profile, completion, Config } from "./model";
import { SecurityDialogs, Boot } from "./security";
import { abortRequests } from "./providers";
const defaults: Config = {
  url: "http://127.0.0.1:11434/v1",
  model: "",
  key: "",
  offline: true,
  idle: 15,
};
export default function App() {
  const [boot, B] = useState(true),
    [dark, D] = useState(false),
    [prefs, P] = useState(false),
    [reg, R] = useState(false),
    [show, S] = useState(false),
    [error, E] = useState(""),
    [busy, W] = useState(false),
    [profile, U] = useState<Profile>(),
    [note, N] = useState(""),
    [cfg, C] = useState<Config>({
      url: "http://127.0.0.1:11434/v1",
      model: "",
      key: "",
    });
  useEffect(() => {
    D(localStorage.theme === "dark");
  }, []);
  const current = profile?.settings || defaults;
  const [deleting, Delete] = useState(false);
  function logout(locked = false) {
    abortRequests();
    void api("logout");
    U(undefined);
    C(defaults);
    P(false);
    R(false);
    S(false);
    Delete(false);
    N("");
    E(locked ? "Профиль заблокирован из-за бездействия. Войдите снова." : "");
  }
  useEffect(() => {
    if (!profile) return;
    let timer = 0,
      last = Date.now();
    const limit = (current.idle || 15) * 60000;
    function reset() {
      clearTimeout(timer);
      if (Date.now() - last >= limit) {
        logout(true);
        return;
      }
      last = Date.now();
      timer = window.setTimeout(() => logout(true), limit);
    }
    const events = ["pointerdown", "keydown", "wheel", "pointermove", "focus"];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [profile, current.idle]);
  return (
    <div className={"app " + (dark ? "dark " : "") + (profile ? "inside" : "")}>
      <Terrain />
      <header>
        <div className="brand">
          <i className="mark" />
          PRTS
        </div>
        <small>
          PERSONA RECONVENER
          <br />
          TECHNOLOGY SYSTEMS
        </small>
        <div className="grow" />
        <span className="online">
          <b />
          {current.offline === false
            ? "Внешний API разрешён"
            : "Локальный режим"}
        </span>
        <button
          className="gear"
          title="Настройки"
          onClick={() => {
            C(current);
            Delete(false);
            P(true);
            N("");
          }}
        >
          <Settings />
          <span>Настройки</span>
        </button>
        {profile && (
          <button title="Выйти" onClick={() => logout()}>
            <LogOut />
          </button>
        )}
      </header>
      {profile ? (
        <Workspace
          user={profile}
          cfg={
            current.offline !== false &&
            !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(
              current.url,
            )
              ? { ...current, model: "" }
              : current
          }
          settings={() => {
            C(current);
            Delete(false);
            P(true);
            N("");
          }}
        />
      ) : (
        <main className="access">
          <div className="identity">
            <Emblem />
            <strong>PRTS</strong>
            <small>
              PERSONA RECONVENER
              <br />
              TECHNOLOGY SYSTEMS
            </small>
          </div>
          <form
            className="card auth"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              W(true);
              E("");
              try {
                const u = await api(
                  reg ? "register" : "login",
                  Object.fromEntries(f),
                );
                U(u);
                if (u.settings) C(u.settings);
              } catch (e) {
                E((e as Error).message);
              } finally {
                W(false);
              }
            }}
          >
            <div className="micro">
              <span className="bars" />
              PRTS <em>//</em> LOCAL ACCESS
            </div>
            <h1>Локальный доступ</h1>
            <div className="tabs">
              {["Вход", "Регистрация"].map((t, i) => (
                <button
                  type="button"
                  className={reg === !!i ? "active" : ""}
                  key={t}
                  onClick={() => {
                    R(!!i);
                    E("");
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <label>
              Имя пользователя
              <div className="field">
                <UserRound />
                <input
                  required
                  name="name"
                  autoComplete="username"
                  maxLength={64}
                  placeholder="Введите имя"
                />
              </div>
            </label>
            <label>
              Пароль
              <div className="field">
                <LockKeyhole />
                <input
                  required
                  name="password"
                  autoComplete={reg ? "new-password" : "current-password"}
                  type={show ? "text" : "password"}
                  placeholder={reg ? "Не менее 6 символов" : "Введите пароль"}
                />
                <button
                  type="button"
                  title={show ? "Скрыть пароль" : "Показать пароль"}
                  onClick={() => S(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary submit" disabled={busy}>
              {busy ? "Проверка…" : reg ? "Создать профиль" : "Войти"}
              <ArrowRight />
            </button>
            <div className="safe">
              <ShieldCheck />
              Данные хранятся локально
            </div>
          </form>
        </main>
      )}
      <footer>
        <Terminal /> SYSTEM READY <span className="cursor" />
        <div className="grow" />
        PRTS <em>//</em> V.1.0.0 <span className="barcode" />
      </footer>
      {prefs && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) P(false);
          }}
        >
          <section className="card settings">
            <div className="row">
              <h2>Настройки</h2>
              <button onClick={() => P(false)}>
                <X />
              </button>
            </div>
            <h3>Оформление</h3>
            <div className="tabs">
              {["Светлая", "Тёмная"].map((t, i) => (
                <button
                  className={dark === !!i ? "active" : ""}
                  key={t}
                  onClick={() => {
                    D(!!i);
                    localStorage.theme = i ? "dark" : "light";
                  }}
                >
                  {i ? <Moon /> : <Sun />}
                  {t}
                </button>
              ))}
            </div>
            <button
              className="outline"
              onClick={() => {
                P(false);
                B(true);
              }}
            >
              <RotateCcw />
              Повторить запуск
            </button>
            {profile ? (
              <>
                <h3>Конфиденциальность</h3>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={cfg.offline !== false}
                    onChange={(e) => C({ ...cfg, offline: e.target.checked })}
                  />
                  Строгий офлайн-режим
                </label>
                <p>
                  Только встроенные правила и локальные серверы. Внешние запросы
                  требуют отключения режима и отдельного согласия.
                </p>
                <label>
                  Блокировка при бездействии
                  <select
                    value={cfg.idle || 15}
                    onChange={(e) => C({ ...cfg, idle: +e.target.value })}
                  >
                    {[1, 5, 15, 30, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} мин
                      </option>
                    ))}
                  </select>
                </label>
                <h3>OpenAI-совместимый API</h3>
                <div className="row">
                  {["Ollama", "LM Studio"].map((v, i) => (
                    <button
                      key={v}
                      className="outline"
                      onClick={() =>
                        C({
                          ...cfg,
                          key: "",
                          url: `http://127.0.0.1:${i ? 1234 : 11434}/v1`,
                        })
                      }
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {(["url", "model", "key"] as const).map((k, i) => (
                  <label key={k}>
                    {["Base URL", "Модель", "API-ключ"][i]}
                    <input
                      type={i === 2 ? "password" : "text"}
                      value={cfg[k]}
                      onChange={(e) => C({ ...cfg, [k]: e.target.value })}
                    />
                  </label>
                ))}
                <p>
                  При выборе внешнего сервера текст диалогов и разрешённые
                  фрагменты будут переданы провайдеру. Без модели работают
                  локальные вопросы.
                </p>
                <div className="row">
                  <button
                    className="outline"
                    onClick={async () => {
                      N("Проверка…");
                      try {
                        await completion(cfg, "Ответь OK");
                        N("Подключено");
                      } catch (e) {
                        N(String(e));
                      }
                    }}
                  >
                    Проверить
                  </button>
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        abortRequests();
                        await api("settings", {
                          config: cfg,
                          owner: profile.name,
                        });
                        U({ ...profile, settings: cfg });
                        N("Сохранено");
                      } catch (e) {
                        N(String(e));
                      }
                    }}
                  >
                    Сохранить
                  </button>
                </div>
                <p role="status">{note}</p>
                <hr />
                {deleting ? (
                  <>
                    <p>
                      Безвозвратно удалить профиль «{profile.name}», все
                      материалы и настройки на этом устройстве? Скачанные копии
                      останутся.
                    </p>
                    <div className="row">
                      <button onClick={() => Delete(false)}>Отмена</button>
                      <button
                        className="outline danger"
                        onClick={async () => {
                          try {
                            await api("delete", { owner: profile.name });
                            logout();
                          } catch (err) {
                            N(String(err));
                          }
                        }}
                      >
                        Удалить навсегда
                      </button>
                    </div>
                  </>
                ) : (
                  <button className="danger" onClick={() => Delete(true)}>
                    Удалить профиль
                  </button>
                )}
              </>
            ) : (
              <p>Настройки API доступны после входа.</p>
            )}
          </section>
        </div>
      )}
      {profile && <SecurityDialogs />}
      {boot && <Boot done={() => B(false)} />}
    </div>
  );
}
