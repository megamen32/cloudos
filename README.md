# Cloud OS

Все твои машины как одна операционная система в браузере: файлы и поиск, терминал, браузер, агенты и любые свои проекты. Похоже на Puter, только на своих компьютерах. Работает поверх [BezHands](https://github.com/megamen32/bezhands).

Первая версия ещё в работе, пользоваться рано.

## Главное правило

Любой сайт становится приложением, как сайт на главном экране телефона. Cloud OS сама только стол, Dock, окна и строка меню. GrepMesh, терминал, Agent Herder, BezHands со своими настройками и всё остальное это сайты, и открывает их DOMBrowser: он же подключает к странице агента.

## Как устроено

- Стол написан на Svelte 5, без своего сервера. Отдаёт его BezHands по адресу `/cloudos/`, если модуль установлен.
- Модуль ставится по желанию и в обычную установку BezHands не входит.
- К машинам Cloud OS ходит обычным подключением к BezHands (`/mcp`): свой вход, свои права. К meshd напрямую не обращается.
- Работает с нынешней версией BezHands и с предыдущей.

## Запуск

```
pnpm install
pnpm dev      # http://localhost:5173/cloudos/
pnpm check
pnpm build    # dist/
```

Адрес GrepMesh задаётся при сборке: `VITE_GREPMESH_URL`. Макет, к которому идём: [docs/maket/index.html](docs/maket/index.html). План: [docs/PLAN.md](docs/PLAN.md).

## Лицензия

AGPL-3.0, как у BezHands, текст в [LICENSE](LICENSE). Оболочка выросла из [PuruVJ/macos-web](https://github.com/PuruVJ/macos-web), коммит `14204808226d67fce14924d0b2ea889c807f12a9`: этот код под MIT, © 2021 Puru Vijay, текст в [LICENSE-macos-web](LICENSE-macos-web). Обои и значки нарисованы заново. Проект не связан с Apple.
