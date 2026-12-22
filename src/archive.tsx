"use client";
import { useState } from "react";
import Papa from "papaparse";
import { unzipSync, strFromU8, zipSync, strToU8 } from "fflate";
import { Entry, entry, download } from "./model";
import { protect, unlock } from "./vault";
type Line = { sender: string; text: string; skip?: boolean };
async function parse(file: File): Promise<Line[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text = "";
  if (ext === "pdf") {
    const pdf = await import("pdfjs-dist");
    // Относительно страницы, а не корня домена — работает и на GitHub Pages (/PRTS/), и на своём домене.
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdf.worker.min.mjs",
      document.baseURI,
    ).href;
    const doc = await pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
    }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      text +=
        (await page.getTextContent()).items
          .map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : " ") : ""))
          .join("") + "\n";
    }
  } else text = await file.text();
  if (ext === "html") {
    const template = document.createElement("template");
    template.innerHTML = text;
    const d = template.content;
    let sender = "Я";
    const rows = Array.from(d.querySelectorAll(".message")).map((el) => {
      sender =
        el.querySelector(".from_name,.sender")?.textContent?.trim() || sender;
      return {
        sender,
        text: (el.querySelector(".text") || el).textContent?.trim() || "",
      };
    });
    if (rows.length) return rows;
    text = d.textContent || "";
  }
  if (ext === "csv") {
    const rows = Papa.parse<string[]>(text, { skipEmptyLines: true }).data;
    return rows
      .filter(
        (r, i) => i || !/sender|author|from|отправитель/i.test(r.join(" ")),
      )
      .map((r) => ({ sender: r.at(-2) || "Я", text: r.at(-1) || "" }));
  }
  if (ext === "json" || ext === "jsonl") {
    const src =
      ext === "json"
        ? JSON.parse(text)
        : text
            .split("\n")
            .filter((v) => v.trim())
            .map((v) => JSON.parse(v));
    const rows = src.messages || src;
    return (Array.isArray(rows) ? rows : [rows]).map((x) => {
      const t =
        x.text ??
        x.content ??
        x.message ??
        x.body ??
        (typeof x === "string" ? x : "");
      return {
        sender: String(
          x.sender ?? x.from ?? x.author?.name ?? x.author ?? x.role ?? "Я",
        ),
        text: Array.isArray(t) ? t.map((y) => y.text ?? y).join("") : String(t),
      };
    });
  }
  return text.split(/\r?\n/).map((x) => {
    const m = x.match(/^(?:\[.*?\]\s*)?([^:]{1,45}):\s+(.+)$/);
    return { sender: m?.[1] || "Я", text: m?.[2] || x };
  });
}
export async function backup(list: Entry[], password: string) {
  if (password.length < 8) throw Error("Минимум 8 символов");
  const data = strToU8(JSON.stringify({ version: 1, list }));
  if (data.length >= 100000000)
    throw Error("Размер данных превышает лимит копии 100 МБ");
  const zip = zipSync({ "database.json": data });
  download("PRTS.prts", await protect(zip, password));
}
export default function Archive({
  items,
  save,
  open,
}: {
  items: Entry[];
  save: (a: Entry[]) => Promise<void>;
  open: (id: string) => void;
}) {
  const [lines, L] = useState<Line[]>([]),
    [file, F] = useState<File>(),
    [me, M] = useState(""),
    [mask, K] = useState(true),
    [share, H] = useState(false),
    [msg, N] = useState(""),
    [busy, B] = useState(false),
    [target, T] = useState("");
  const names = Array.from(new Set(lines.map((l) => l.sender)));
  const clean = (s: string) =>
    mask
      ? names
          .filter((n) => n.length > 1)
          .reduce(
            (v, n) => v.split(n).join("[имя]"),
            s
              .replace(/[\w.+-]+@[\w.-]+/g, "[email]")
              .replace(/\+?\d[\d() -]{6,}\d/g, "[телефон]"),
          )
      : s;
  async function run(work: () => Promise<void>) {
    B(true);
    N("Обработка…");
    try {
      await work();
    } catch (e) {
      N(String(e));
    } finally {
      B(false);
    }
  }
  return (
    <>
      <h2>Архив и импорт</h2>
      <p>
        TXT, MD, JSON, JSONL, CSV, HTML, PDF с текстовым слоем или резервная
        зашифрованная копия .prts или старый ZIP. Разбор на устройстве.
      </p>
      <input
        type="file"
        disabled={busy}
        accept=".txt,.md,.csv,.json,.jsonl,.html,.pdf,.zip,.prts"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          e.target.value = "";
          run(async () => {
            L([]);
            F(f);
            if (/\.(zip|prts)$/i.test(f.name)) {
              let bytes = new Uint8Array(await f.arrayBuffer());
              if (/\.prts$/i.test(f.name)) {
                const password = await new Promise<string>((resolve) =>
                  window.dispatchEvent(
                    new CustomEvent("prts-password", { detail: resolve }),
                  ),
                );
                if (!password) return;
                bytes = await unlock(bytes, password);
              }
              const data = unzipSync(bytes, {
                filter: (x) =>
                  x.name === "database.json" && x.originalSize < 100000000,
              });
              const { list, version } = JSON.parse(
                strFromU8(data["database.json"]),
              );
              if (
                version !== 1 ||
                !Array.isArray(list) ||
                list.some(
                  (e) =>
                    typeof e.id !== "string" ||
                    !e.id ||
                    (e.type === "file" &&
                      !/^data:[^,]*;base64,/i.test(e.text)) ||
                    (e.against && !Array.isArray(e.against)) ||
                    [
                      "summary",
                      "sender",
                      "target",
                      "status",
                      "sid",
                      "role",
                      "source",
                    ].some(
                      (key) => e[key] != null && typeof e[key] !== "string",
                    ) ||
                    typeof e.text !== "string" ||
                    !e.type ||
                    typeof e.time !== "string" ||
                    (e.refs && !Array.isArray(e.refs)),
                )
              )
                throw Error("Неверный формат архива");
              const ids = new Set(items.map((e) => e.id));
              const fresh = list.filter((e) => !ids.has(e.id));
              if (
                fresh.length &&
                confirm(`Добавить событий: ${fresh.length}?`)
              ) {
                await save(fresh);
                N("Восстановлено: " + fresh.length);
              } else N("Данные не изменены");
              return;
            }
            const all = await parse(f);
            const seen = new Set(
              items
                .filter((x) => x.source === "import")
                .map((x) => x.sender + x.text),
            );
            const rows = all.filter((x) => {
              const k = x.sender + x.text;
              if (!x.text.trim() || seen.has(k)) return false;
              seen.add(k);
              return true;
            });
            L(rows);
            M(rows[0]?.sender || "");
            N(`Прочитано: ${all.length} // После очистки: ${rows.length}`);
          });
        }}
      />
      <p>{msg}</p>
      {!!lines.length && file && (
        <>
          <label>
            Мои сообщения
            <select value={me} onChange={(e) => M(e.target.value)}>
              {names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <select value={target} onChange={(e) => T(e.target.value)}>
            <option value="">Новая сессия импорта</option>
            {items
              .filter((e) => e.type === "session")
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.text}
                </option>
              ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={mask} onChange={() => K(!mask)} />{" "}
            Маскировать контакты и известные имена
          </label>
          <label className="check">
            <input type="checkbox" checked={share} onChange={() => H(!share)} />{" "}
            Разрешить модели использовать выбранные фрагменты
          </label>
          <div className="preview">
            {lines.map((x, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={!x.skip}
                  onChange={() =>
                    L(
                      lines.map((l, j) =>
                        i === j ? { ...l, skip: !l.skip } : l,
                      ),
                    )
                  }
                />{" "}
                {x.sender} — {clean(x.text)}
              </label>
            ))}
          </div>
          <p>
            ≈{" "}
            {Math.ceil(
              lines.reduce(
                (n, l) => n + (l.skip ? 0 : clean(l.text).length / 3),
                0,
              ),
            )}{" "}
            токенов текста. Проверьте маскировку перед отправкой.
          </p>
          <button
            disabled={busy || lines.every((x) => x.skip)}
            className="primary"
            onClick={() =>
              run(async () => {
                const s = entry("session", file.name, "", 4);
                const sid = target || s.id;
                const original = await new Promise<string>((ok, fail) => {
                  const r = new FileReader();
                  r.onload = () => ok(String(r.result));
                  r.onerror = fail;
                  r.readAsDataURL(file);
                });
                await save([
                  ...(target ? [] : [s]),
                  entry("file", original, sid, 4, { sender: file.name }),
                  ...lines
                    .filter((x) => !x.skip)
                    .map((l) =>
                      entry("message", clean(l.text), sid, 4, {
                        source: "import",
                        sender: l.sender,
                        share,
                        role: l.sender === me ? "user" : "other",
                      }),
                    ),
                ]);
                open(sid);
              })
            }
          >
            Импортировать
          </button>
        </>
      )}
      <h3>Сохранённые оригиналы</h3>
      {items
        .filter((e) => e.type === "file")
        .map((e) => (
          <a className="listItem" href={e.text} download={e.sender} key={e.id}>
            {e.sender}
          </a>
        ))}
    </>
  );
}
