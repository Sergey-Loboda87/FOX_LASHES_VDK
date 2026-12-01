# Свободные окна из Google Calendar

Cloudflare Worker, который читает занятость из Google Calendar и отдаёт сайту
только свободные интервалы. Онлайн-записи нет: клиент видит окно и пишет в WhatsApp.

## Как это работает

1. Сайт запрашивает JSON у Worker.
2. Worker получает занятость через Google Calendar API (`freeBusy`).
3. Вычитает занятые интервалы из рабочих часов.
4. Возвращает свободные окна; подробности встреч и имена клиентов не передаются.
5. Сайт показывает дни и окна, каждое окно ведёт в WhatsApp с готовым сообщением.

## Файлы

- `worker.js` — код Worker (один файл, можно вставить в панель Cloudflare).
- `sample-response.json` — пример ответа для проверки вёрстки.
- `test.html` — тест расчёта окон без Google и Cloudflare.
- `wrangler.toml` — необязательный конфиг для деплоя через Wrangler.

Проверка логики: откройте `worker/test.html` через локальный сервер
(например, `http://localhost:8099/worker/test.html`) — внизу должно быть `PASS`.

## 1. Google Cloud

1. Откройте https://console.cloud.google.com/ и создайте проект (или выберите существующий).
2. Включите **Google Calendar API**:
   - APIs & Services → Library → Google Calendar API → Enable.
3. Создайте сервисный аккаунт:
   - IAM & Admin → Service Accounts → Create Service Account.
   - Имя: `foxlashes-slots`. Роли не нужны.
4. Создайте ключ:
   - Откройте сервисный аккаунт → Keys → Add key → Create new key → JSON.
   - Скачайте JSON. Это секрет, его нельзя коммитить в Git.
5. Скопируйте e-mail сервисного аккаунта:
   - вида `foxlashes-slots@project-id.iam.gserviceaccount.com`.

## 2. Google Calendar

1. Откройте Google Calendar в браузере под рабочим аккаунтом.
2. Настройки нужного календаря → **Поделиться с конкретными людьми**
   (Share with specific people).
3. Добавьте e-mail сервисного аккаунта.
4. Права: **«Просмотр сведений о занятости»** (See only free/busy) — этого достаточно.
5. Скопируйте **ID календаря**:
   - Настройки → Интегрировать календарь → Идентификатор календаря.
6. Убедитесь, что на телефоне в Google Calendar открыт этот же аккаунт/календарь:
   - записи, добавленные на телефоне, синхронизируются в Google и попадают в Worker.

Важно: не делайте календарь публичным. Сервисному аккаунту нужен только free/busy.

## 3. Cloudflare Worker

1. Зарегистрируйтесь на https://dash.cloudflare.com/ (бесплатный план).
2. Workers & Pages → Create application → Create Worker.
3. Имя: `foxlashes-slots` → Deploy.
4. Откройте **Edit code**, вставьте содержимое `worker.js`, нажмите **Deploy**.
5. Откройте Settings → Variables and Secrets и добавьте:

| Имя | Тип | Значение |
|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT` | Secret | всё содержимое JSON-ключа |
| `CALENDAR_ID` | Text | ID календаря из Google Calendar |
| `ALLOWED_ORIGINS` | Text | `https://sergey-loboda87.github.io,https://fox-lashes-vdk.vercel.app,http://localhost:8099` |

6. Скопируйте адрес Worker вида `https://foxlashes-slots.<account>.workers.dev/`.
7. Откройте его в браузере — должен вернуться JSON с `days`.

Если в JSON ошибка — смотрите раздел «Ошибки» ниже.

### Необязательные настройки

Добавляются там же, в Variables and Secrets, как Text:

| Переменная | По умолчанию | Что значит |
|---|---|---|
| `TIME_ZONE` | `Asia/Vladivostok` | часовой пояс для подписей |
| `UTC_OFFSET_MINUTES` | `600` | смещение Владивостока (UTC+10) |
| `WORK_START` | `10:00` | начало рабочего дня |
| `WORK_END` | `20:00` | конец рабочего дня |
| `WORKDAYS` | `1,2,3,4,5,6` | рабочие дни, 0=воскресенье |
| `MIN_SLOT_MINUTES` | `120` | минимальная длительность окна |
| `SLOT_STEP_MINUTES` | `60` | шаг стартов (60 = каждый час) |
| `BUFFER_MINUTES` | `15` | запас до/после записи |
| `DAYS_AHEAD` | `14` | на сколько дней вперёд считать |
| `MIN_NOTICE_MINUTES` | `120` | не показывать окна раньше чем через 2 часа |
| `MAX_SLOTS_PER_DAY` | `8` | максимум окон в день |
| `CACHE_TTL_SECONDS` | `300` | кэш Worker (5 минут) |

Например, для работы только по будням: `WORKDAYS=1,2,3,4,5`.
Для услуг по 3 часа: `MIN_SLOT_MINUTES=180`.

## 4. Подключение к сайту

В `index.html` найдите блок:

```html
<div class="slots" data-slots data-endpoint="">
```

Укажите адрес Worker:

```html
<div class="slots" data-slots data-endpoint="https://foxlashes-slots.<account>.workers.dev/">
```

После коммита и пуша секция «Свободные окна» и пункт меню «Запись» появятся
на сайте. Пока `data-endpoint` пустой, секция скрыта.

## Ошибки

| Ответ Worker | Причина |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT is not configured` | не добавлен секрет |
| `GOOGLE_SERVICE_ACCOUNT is not valid JSON` | в секрет попал не JSON или обрезанный ключ |
| `Calendar not found or not shared` | неверный `CALENDAR_ID` или календарь не расшарен сервисному аккаунту |
| `Google token error` | ключ недействителен, Calendar API не включён, ключ удалён |
| `origin_not_allowed` | добавьте домен сайта в `ALLOWED_ORIGINS` |
| Нет свободных окон | проверьте `WORK_START`, `WORK_END`, `WORKDAYS`, `MIN_NOTICE_MINUTES` и занятость календаря |

## Безопасность

- `GOOGLE_SERVICE_ACCOUNT` — секрет. Не коммитьте JSON-ключ, не вставляйте его в чат.
- При утечке ключа удалите его в Google Cloud и создайте новый.
- Worker отдаёт только свободные интервалы; названия и описания встреч не передаются.
- Доступ к Worker ограничен списком `ALLOWED_ORIGINS` (CORS). Сам URL Worker
  публичный, но данных, кроме свободных окон, не раскрывает.
