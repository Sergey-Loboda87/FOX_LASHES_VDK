# FOX_LASHES_VDK

Студия наращивания ресниц Анны Шиллер во Владивостоке.

<p align="center">
  <a href="https://sergey-loboda87.github.io/foxlashes-vdk/">
    <img src="https://img.shields.io/badge/%D0%9E%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C_%D1%81%D0%B0%D0%B9%D1%82-FOX_LASHES_VDK-d8a93c?style=for-the-badge&labelColor=1b1405" alt="Открыть сайт FOX_LASHES_VDK">
  </a>
</p>

## О проекте

Статический лендинг без сборки: HTML, CSS и JavaScript. Адаптирован под телефоны, планшеты и десктоп.

- `index.html` — разметка страницы;
- `css/style.css` — стили, дизайн-токены и адаптив;
- `js/main.js` — меню, карусель работ, модальные окна и лайтбокс портфолио;
- `worker/` — Cloudflare Worker для показа свободных окон из Google Calendar.

## Сайт

- GitHub Pages: https://sergey-loboda87.github.io/foxlashes-vdk/
- Короткий адрес: https://fox-lashes-vdk.vercel.app/ (после обновления деплоя Vercel)

## Свободные окна

Секция `#schedule` показывает свободные окна из Google Calendar без онлайн-записи:
клиент видит окно и пишет в WhatsApp.

Чтобы включить:

1. Настройте сервисный аккаунт Google и Cloudflare Worker по инструкции
   [`worker/README.md`](worker/README.md).
2. В `index.html` укажите URL Worker в `data-endpoint` у блока `.slots`.
3. Секция и пункт меню «Запись» появятся автоматически.

Пока `data-endpoint` пустой, секция скрыта и на сайте ничего не меняется.

## Локальный запуск

Откройте `index.html` в браузере или поднимите любой статический сервер в корне проекта.
