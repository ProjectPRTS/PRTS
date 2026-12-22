import { useEffect, useState } from "react";
import { initVault } from "./vault";
import { Emblem } from "./art";
export function Boot({ done }: { done: () => void }) {
  const [lines, L] = useState<string[]>([]),
    [error, E] = useState("");
  useEffect(() => {
    let live = true,
      timer = 0;
    const step = (s: string) => {
      if (live) L((prev) => [...prev, s]);
    };
    async function run() {
      L([]);
      step("INITIALIZING PRTS...");
      await initVault();
      step("LOCAL DATABASE READY");
      await crypto.subtle.digest("SHA-256", new Uint8Array(8));
      step("CRYPTOGRAPHY READY");
      await document.fonts.ready;
      step("INTERFACE READY");
      step("SYSTEM READY");
      if (live) timer = window.setTimeout(done, 1250);
    }
    run().catch(() => {
      if (live) E("Проверьте доступ к хранилищу браузера и HTTPS.");
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="boot">
      <Emblem />
      <h2>PRTS</h2>
      <small>PERSONA RECONVENER // LOCAL ARCHIVE</small>
      <div>
        {lines.map((s, i) => (
          <code key={s} style={{ animationDelay: `${i * 0.16}s` }}>
            &gt; {s}
          </code>
        ))}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      <button onClick={done}>Пропустить →</button>
    </div>
  );
}
type Preview = { url: string; body: string; resolve: (ok: boolean) => void };
export function SecurityDialogs() {
  const [preview, P] = useState<Preview>(),
    [password, S] = useState<(s: string) => void>();
  useEffect(() => {
    function show(e: Event) {
      P((e as CustomEvent).detail);
    }
    function ask(e: Event) {
      S(() => (e as CustomEvent).detail);
    }
    window.addEventListener("prts-preview", show);
    window.addEventListener("prts-password", ask);
    return () => {
      window.removeEventListener("prts-preview", show);
      window.removeEventListener("prts-password", ask);
    };
  }, []);
  useEffect(
    () => () => {
      preview?.resolve(false);
      password?.("");
    },
    [preview, password],
  );
  if (!preview && !password) return null;
  return (
    <div className="overlay">
      <section role="dialog" aria-modal="true" className="card settings">
        {preview ? (
          <>
            <h2>Передача данных</h2>
            <p>
              Получатель: {preview.url}
              <br />
              Проверьте содержимое запроса. Ключ авторизации не показан.
            </p>
            <pre className="preview">
              {JSON.stringify(JSON.parse(preview.body), null, 2)}
            </pre>
            <div className="row">
              <button
                autoFocus
                className="outline"
                onClick={() => P(undefined)}
              >
                Отмена
              </button>
              <button
                className="primary"
                onClick={() => {
                  preview.resolve(true);
                  P(undefined);
                }}
              >
                Отправить один раз
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              password?.(String(new FormData(e.currentTarget).get("secret")));
              S(undefined);
            }}
          >
            <h2>Восстановление</h2>
            <label>
              Пароль резервной копии
              <input autoFocus required type="password" name="secret" />
            </label>
            <div className="row">
              <button type="button" onClick={() => S(undefined)}>
                Отмена
              </button>
              <button className="primary">Расшифровать</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
