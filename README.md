# PRTS — Persona Reconvener Technology Systems

Полностью клиентское приложение (React + Vite + Tailwind). Бэкенда нет:
профили шифруются (PBKDF2 + AES-GCM) и хранятся в IndexedDB браузера пользователя.
Поэтому его можно бесплатно хостить как обычный статический сайт.

## Локальный запуск

```bash
npm ci
npm run dev       # разработка
npm run build     # сборка в dist/ (один index.html + pdf.worker.min.mjs)
npm run preview   # проверить сборку
```

## Публикация на GitHub Pages

1. Положите содержимое этой папки в репозиторий (ветка `main`), включая `.github/workflows/deploy.yml`.
2. Репозиторий → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Сделайте `git push` в `main`. Вкладка **Actions** покажет деплой.
4. Сайт будет по адресу `https://<user>.github.io/PRTS/`.

Сборка не зависит от имени репозитория и подпапки: пути к ресурсам относительные,
поэтому она работает и на `user.github.io/PRTS/`, и на собственном домене.

## Бесплатные альтернативы

| Сервис | Как |
| --- | --- |
| **Cloudflare Pages** | Connect to Git → build `npm run build`, output `dist`. Применит `public/_headers` (CSP). |
| **Netlify** | Import from Git → build `npm run build`, publish `dist`. Применит `_headers`. |
| **Vercel** | Import project → framework Vite, output `dist`. |
| **GitLab Pages** | Нужен `.gitlab-ci.yml`, публикующий `dist` в `public`. |

Cloudflare Pages и Netlify дают заголовки безопасности. GitHub Pages — нет, но для
приложения без бэкенда это некритично.

## Важно знать пользователям публичного сайта

- **Данные остаются в браузере.** Другое устройство или очистка данных сайта означают
  потерю профиля. Пользуйтесь экспортом.
- **Локальная модель (Ollama / LM Studio)** на `127.0.0.1` работает и с https-сайта, но сервер
  должен разрешать CORS для вашего origin, например
  `OLLAMA_ORIGINS=https://<user>.github.io ollama serve`.
  Браузеры (Chrome/Edge) могут спросить разрешение на доступ к локальной сети.
- **Внешние API** требуют HTTPS и CORS со стороны провайдера. Ключ API вводит
  пользователь и он хранится только у него. Не вшивайте свои ключи в код.
