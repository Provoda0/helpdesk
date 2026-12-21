# Полный разбор кода HelpDesk

Этот документ – полный путеводитель по проекту: весь исходный код и объяснение, как он работает. Служебные файлы (`node_modules`, `dist`, `package-lock.json`) и демо-данные `server/data/requests.json` не включены – они не пишутся руками.

## 1. Архитектура за 30 секунд

```
┌─────────────────────────────────────────────────────────────┐
│ Браузер: http://localhost:5173                              │
│ React 19 + TypeScript + MUI                                 │
│                                                             │
│ App.tsx  ──хранит состояние──>  components/*                │
│   │                                  │                      │
│   └──> api/requestsApi.ts ──fetch──> │                      │
└──────────────────────────────────────┼──────────────────────┘
                                       │ /api/requests
                                       ▼
┌─────────────────────────────────────────────────────────────┐
│ Vite dev server (порт 5173)                                 │
│ проксирует /api -> http://localhost:4000                    │
└──────────────────────────────────────┬──────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────┐
│ Express API (порт 4000)                                     │
│ app.ts: маршруты GET/POST/PATCH/DELETE                      │
│ validation.ts: проверка тела запроса через Zod              │
│ store.ts: RequestStore                                      │
└──────────────────────────────────────┬──────────────────────┘
                                       ▼
                         server/data/requests.json
```

В production-режиме (`npm run build`, затем `npm start`) Vite не нужен: Express сам раздаёт собранный фронтенд из `client/dist` и API на одном порту 4000.

### Три слоя на клиенте

1. **`api/requestsApi.ts`** – единственное место, где вызывается `fetch`. Компоненты ничего не знают про HTTP.
2. **`utils/`** – чистые функции без React: фильтрация, сортировка, валидация формы, форматирование даты. Их легко тестировать.
3. **`components/`** – отображение и ввод. **`App.tsx`** хранит состояние страницы и связывает всё вместе.

### Четыре роли на сервере

1. **`index.ts`** – запускает сервер.
2. **`app.ts`** – описывает HTTP-маршруты.
3. **`validation.ts`** – проверяет, что пришло от клиента.
4. **`store.ts`** – читает и записывает данные в JSON-файл.

## 2. Как проходит запрос: пять сценариев

### Сценарий 1. Первая загрузка страницы

1. `index.html` подключает `src/main.tsx`.
2. `main.tsx` монтирует `<App />` в `<div id="root">`, оборачивая в `ThemeProvider` (тема MUI) и `CssBaseline` (сброс стилей).
3. `App` вызывает `useEffect(() => { void loadRequests(); }, [loadRequests])`.
4. `loadRequests` ставит `loading = true` и вызывает `requestsApi.getAll()`.
5. `fetch('/api/requests')` уходит на Vite-прокси (5173), тот перенаправляет на Express (4000).
6. Express вызывает `store.list()`: тот возвращает копию массива, отсортированную по `createdAt` от новых к старым, и отвечает JSON-массивом.
7. `setRequests(data)` кладёт массив в состояние, `loading = false`.
8. `useMemo` пересчитывает статистику, отфильтрованный/отсортированный список и текущую страницу.
9. `RequestsTable` рисует строки; пока `loading === true`, вместо строк показываются скелетоны.

### Сценарий 2. Поиск, фильтры и сортировка

1. Пользователь вводит текст в `FiltersBar` или выбирает значение в `select`.
2. `onChange` вызывает `updateFilters({ search: '...' })`; `App` обновляет состояние `filters`.
3. `App` перерисовывается. `useMemo` заново вызывает `filterRequests(requests, filters)` и `sortRequests(result, sort)`.
4. `visibleRequests` – это все подходящие заявки, `pagedRequests` – только текущая страница (`slice`).
5. `useEffect` следит за `filters`/`sort`/`rowsPerPage` и сбрасывает страницу на первую, чтобы не остаться на пустой странице.
6. Клик по карточке статистики вызывает `updateFilters({ status })` – это тот же механизм фильтрации.

### Сценарий 3. Создание заявки

1. Кнопка «Новая заявка» вызывает `openCreateForm()`: `editingRequest = null`, `formOpen = true`.
2. `RequestFormDialog` получает `open=true`, `request=null`. `useEffect` заполняет форму пустыми значениями по умолчанию (`category: 'other'`, `priority: 'medium'`, `status: 'new'`).
3. При отправке `validateRequestForm(values)` проверяет поля. Если есть ошибки – они показываются под полями, запрос на сервер не уходит.
4. Если всё хорошо, `normalizeRequestInput(values)` обрезает пробелы и вызывается `onSubmit` → `App.handleSaveRequest`.
5. `requestsApi.create(values)` делает `POST /api/requests` с JSON-телом.
6. Express: `createRequestSchema.safeParse(req.body)` проверяет типы, обязательные поля и значения enum. При ошибке – `400` и список ошибок по полям.
7. `store.create(parsed.data)` добавляет `id` (`REQ-XXXXXXXX`), `createdAt`, `updatedAt`, сохраняет файл и возвращает объект.
8. Сервер отвечает `201 Created`. `App` добавляет заявку в начало состояния, показывает снекбар, форма закрывается через `onClose()`.

### Сценарий 4. Редактирование заявки

1. Клик по карандашу вызывает `openEditForm(request)`: `editingRequest = request`, `formOpen = true`.
2. `RequestFormDialog` заполняет поля из `request`. Заголовок меняется на «Редактировать заявку».
3. После валидации `App.handleSaveRequest` видит, что `editingRequest` не `null`, и вызывает `requestsApi.update(id, values)` → `PATCH /api/requests/:id`.
4. Сервер валидирует тело частичной схемой `updateRequestSchema`, `store.update` меняет поля и `updatedAt`, возвращает обновлённую заявку.
5. `App` заменяет старую заявку в массиве по `id` через `map`.

### Сценарий 5. Удаление заявки

1. Клик по корзине вызывает `setDeleteTarget(request)` – открывается `ConfirmDeleteDialog`.
2. Кнопка «Удалить» вызывает `handleDeleteRequest`.
3. `requestsApi.remove(id)` → `DELETE /api/requests/:id`. Сервер удаляет запись, сохраняет файл и отвечает `204 No Content` (тела ответа нет).
4. `App` убирает заявку из состояния через `filter(item => item.id !== id)` и показывает снекбар.
5. Если на текущей странице больше нет строк, `useEffect` корректирует номер страницы.

### Обработка ошибок

- Если сервер недоступен, `fetch` выбрасывает исключение – `requestsApi` превращает его в `ApiError` с понятным текстом.
- При ошибке загрузки `App` показывает `Alert` с кнопкой «Повторить».
- При ошибке сохранения форма остаётся открытой, показывает `Alert`, а ошибки валидации с сервера раскладываются по полям (через `ApiError.errors`).
- При ошибке удаления показывается снекбар с ошибкой.

---

## 3. Корень проекта

### `package.json`

Корневой манифест npm workspaces. Кода приложения здесь нет – только общие команды и зависимости для разработки. `workspaces: ["client", "server"]` позволяют держать один `node_modules` и один `package-lock.json` на оба пакета.

- `npm run dev` – `concurrently` запускает два процесса: API (`tsx watch`) и Vite. Флаг `--kill-others-on-fail` остановит второй, если первый упал.
- `npm run build` – сначала компилирует сервер (`tsc`), потом проверяет типы и собирает клиент (`tsc --noEmit && vite build`).
- `npm start` – запускает собранный сервер `server/dist/index.js`; он раздаёт и API, и собранный фронтенд.
- `npm test` – запускает Vitest в пакете `client`.
- `npm run typecheck` – проверка типов в обоих пакетах без сборки.

```json
{
  "name": "helpdesk",
  "version": "1.0.0",
  "private": true,
  "description": "Учебный fullstack-проект: внутренние заявки сотрудников (React + TypeScript + Node.js)",
  "workspaces": [
    "client",
    "server"
  ],
  "scripts": {
    "dev": "concurrently --kill-others-on-fail -n API,WEB -c blue,green \"npm run dev -w server\" \"npm run dev -w client\"",
    "build": "npm run build -w server && npm run build -w client",
    "start": "npm run start -w server",
    "preview": "npm run preview -w client",
    "test": "npm run test -w client",
    "typecheck": "npm run typecheck -w server && npm run typecheck -w client"
  },
  "devDependencies": {
    "concurrently": "^10.1.0",
    "vite": "^8.4.5"
  }
}
```

### `.gitignore`

Что не нужно коммитить в Git: зависимости, результаты сборки, логи, переменные окружения и демо-данные (они создаются автоматически при первом запуске).

```text
node_modules/
dist/
coverage/
.env
.env.local
*.local

# Демо-данные создаются автоматически при первом запуске сервера
server/data/

# Логи и служебные файлы
*.log
.DS_Store
Thumbs.db
```

---

## 4. Сервер (`server/`)

### `server/package.json`

`"type": "module"` включает ESM. Поэтому в TypeScript-импортах сервера указывается расширение `.js` (например, `./store.js`), хотя исходники – `.ts`: так требует режим `NodeNext` – после компиляции импорт будет ссылаться на реальный `.js`-файл.

```json
{
  "name": "server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "cors": "^2.8.6",
    "express": "^5.3.0",
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "@types/cors": "^2.8.19",
    "@types/express": "^5.0.6",
    "@types/node": "^26.6.12",
    "tsx": "^4.23.16",
    "typescript": "^7.1.2"
  }
}
```

### `server/tsconfig.json`

Строгая конфигурация TypeScript: `strict`, `noUncheckedIndexedAccess` (нельзя молча обращаться к элементу массива, не проверив, что он есть), `noUnusedLocals`/`noUnusedParameters` (неиспользуемые переменные – ошибка). Исходники лежат в `src`, результат сборки – в `dist`.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": "src",
    "outDir": "dist",
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  },
  "include": ["src"]
}
```

### `server/src/types.ts`

Доменные типы сервера. Массивы статусов, приоритетов и категорий объявлены через `as const`, а типы `RequestStatus`, `RequestPriority`, `RequestCategory` выводятся из этих массивов через `typeof ...[number]`. Это даёт один источник правды: добавили значение в массив – TypeScript сразу покажет все места, где его не хватает.

`NewRequestData` – заявка без `id` и дат (то, что приходит при создании), `RequestPatch` – те же поля, но все необязательные (для `PATCH`). Все эти типы существуют только на этапе компиляции; во время работы сервера поля проверяет Zod в `validation.ts`.

```ts
export const STATUSES = ['new', 'in_progress', 'done', 'rejected'] as const;
export type RequestStatus = (typeof STATUSES)[number];

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type RequestPriority = (typeof PRIORITIES)[number];

export const CATEGORIES = ['access', 'equipment', 'software', 'documents', 'other'] as const;
export type RequestCategory = (typeof CATEGORIES)[number];

export interface RequestItem {
  id: string;
  title: string;
  description: string;
  author: string;
  department: string;
  assignee: string;
  category: RequestCategory;
  priority: RequestPriority;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

/** Поля, которые клиент передаёт при создании заявки. */
export type NewRequestData = Omit<RequestItem, 'id' | 'createdAt' | 'updatedAt'>;

/** Поля, которые можно изменить при редактировании. */
export type RequestPatch = Partial<NewRequestData>;
```

### `server/src/validation.ts`

Схемы Zod для проверки входящих JSON. Общие правила вынесены в `baseFields`:

- строки обрезаются через `.trim()`, проверяются длина и максимальная длина;
- `category`, `priority`, `status` проверяются через `z.enum(...)` – принимаются только значения из списков.

`createRequestSchema` требует обязательные поля и подставляет значения по умолчанию (`description: ''`, `assignee: ''`, `status: 'new'`). `updateRequestSchema` делает все поля необязательными через `.partial()` и дополнительно запрещает пустой объект через `.refine(...)` – нельзя отправить `PATCH` без единого поля.

```ts
import { z } from 'zod';
import { CATEGORIES, PRIORITIES, STATUSES } from './types.js';

const baseFields = {
  title: z
    .string({ error: 'Укажите название заявки' })
    .trim()
    .min(3, 'Название должно быть не короче 3 символов')
    .max(120, 'Название не должно превышать 120 символов'),
  description: z
    .string({ error: 'Описание должно быть строкой' })
    .trim()
    .max(1000, 'Описание не должно превышать 1000 символов'),
  author: z
    .string({ error: 'Укажите автора заявки' })
    .trim()
    .min(2, 'Имя автора должно быть не короче 2 символов')
    .max(80, 'Имя автора не должно превышать 80 символов'),
  department: z
    .string({ error: 'Укажите отдел' })
    .trim()
    .min(2, 'Название отдела должно быть не короче 2 символов')
    .max(80, 'Название отдела не должно превышать 80 символов'),
  assignee: z
    .string({ error: 'Исполнитель должен быть строкой' })
    .trim()
    .max(80, 'Имя исполнителя не должно превышать 80 символов'),
  category: z.enum(CATEGORIES, { error: 'Выберите категорию из списка' }),
  priority: z.enum(PRIORITIES, { error: 'Выберите приоритет из списка' }),
  status: z.enum(STATUSES, { error: 'Выберите статус из списка' }),
};

export const createRequestSchema = z.object({
  ...baseFields,
  description: baseFields.description.optional().default(''),
  assignee: baseFields.assignee.optional().default(''),
  status: baseFields.status.optional().default('new'),
});

export const updateRequestSchema = z
  .object(baseFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Передайте хотя бы одно поле для изменения',
  });

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;
```

### `server/src/seed.ts`

Демо-данные для первого запуска. Каждая заявка хранит не дату, а `hoursAgo` – сколько часов назад она якобы создана. Функция `createSeedRequests` превращает это в ISO-строки относительно текущего времени, поэтому после первого запуска список выглядит свежим, а не с датами из прошлого года. Коды заявок – `REQ-1001`, `REQ-1002` и т. д.

```ts
import type { NewRequestData, RequestItem } from './types.js';

type SeedItem = NewRequestData & { hoursAgo: number };

/**
 * Демо-заявки для первого запуска. Даты создаются относительно текущего времени,
 * чтобы список выглядел актуальным.
 */
const SEED_ITEMS: SeedItem[] = [
  {
    title: 'Нет доступа к CRM после смены отдела',
    description:
      'После перевода в отдел продаж пропал доступ к карточкам клиентов. Нужен доступ на чтение и редактирование.',
    author: 'Анна Ковалёва',
    department: 'Продажи',
    assignee: 'Игорь Соколов',
    category: 'access',
    priority: 'high',
    status: 'in_progress',
    hoursAgo: 3,
  },
  {
    title: 'Не включается второй монитор',
    description: 'Проверила кабель питания и HDMI – индикатор на мониторе не горит. Нужна замена или диагностика.',
    author: 'Дмитрий Орлов',
    department: 'Разработка',
    assignee: '',
    category: 'equipment',
    priority: 'medium',
    status: 'new',
    hoursAgo: 6,
  },
  {
    title: 'Установить Figma на рабочий ноутбук',
    description: 'Нужна лицензия и установка последней версии Figma для работы над макетами.',
    author: 'Мария Лебедева',
    department: 'Дизайн',
    assignee: 'Игорь Соколов',
    category: 'software',
    priority: 'low',
    status: 'done',
    hoursAgo: 28,
  },
  {
    title: 'Ошибка 500 при выгрузке отчёта за ноябрь',
    description: 'При нажатии «Выгрузить в Excel» в разделе отчётов появляется ошибка 500. Воспроизводится на всех отчётах за ноябрь.',
    author: 'Ольга Никитина',
    department: 'Аналитика',
    assignee: 'Алексей Петров',
    category: 'software',
    priority: 'high',
    status: 'in_progress',
    hoursAgo: 10,
  },
  {
    title: 'Заказать пропуск для нового сотрудника',
    description: 'Выход сотрудника в понедельник, нужен постоянный пропуск и временная карта на вход.',
    author: 'Павел Смирнов',
    department: 'HR',
    assignee: 'Игорь Соколов',
    category: 'access',
    priority: 'medium',
    status: 'done',
    hoursAgo: 52,
  },
  {
    title: 'Восстановить пароль от 1С',
    description: 'Забыла пароль, вход блокируется после трёх попыток. Нужен сброс и временный пароль.',
    author: 'Татьяна Белова',
    department: 'Бухгалтерия',
    assignee: '',
    category: 'access',
    priority: 'high',
    status: 'new',
    hoursAgo: 1,
  },
  {
    title: 'Заменить картридж в принтере на 3 этаже',
    description: 'Принтер печатает с белыми полосами. Картридж заканчивается.',
    author: 'Елена Морозова',
    department: 'Офис',
    assignee: '',
    category: 'equipment',
    priority: 'low',
    status: 'rejected',
    hoursAgo: 74,
  },
  {
    title: 'Настроить корпоративную почту для отдела маркетинга',
    description: 'Нужно создать ящики для двух новых сотрудников и добавить их в общие рассылки.',
    author: 'Илья Захаров',
    department: 'Маркетинг',
    assignee: 'Алексей Петров',
    category: 'software',
    priority: 'medium',
    status: 'in_progress',
    hoursAgo: 20,
  },
  {
    title: 'Обновить шаблон коммерческого предложения',
    description: 'Изменился логотип и реквизиты компании, нужно обновить шаблон в папке «Продажи / Документы».',
    author: 'Анна Ковалёва',
    department: 'Продажи',
    assignee: 'Мария Лебедева',
    category: 'documents',
    priority: 'low',
    status: 'done',
    hoursAgo: 96,
  },
  {
    title: 'Подготовить справку для налоговой',
    description: 'Нужна справка о среднемесячной заработной плате по форме из вложения.',
    author: 'Сергей Волков',
    department: 'Бухгалтерия',
    assignee: '',
    category: 'documents',
    priority: 'medium',
    status: 'new',
    hoursAgo: 15,
  },
];

export function createSeedRequests(now = Date.now()): RequestItem[] {
  return SEED_ITEMS.map(({ hoursAgo, ...item }, index) => {
    const createdAt = new Date(now - hoursAgo * 60 * 60 * 1000).toISOString();
    return {
      ...item,
      id: `REQ-${1001 + index}`,
      createdAt,
      updatedAt: createdAt,
    };
  });
}
```

### `server/src/store.ts`

Класс `RequestStore` – слой хранения. В конструкторе он определяет путь к файлу (по умолчанию `server/data/requests.json`), загружает его или создаёт демо-данные.

- `load()` читает JSON, проверяет, что это массив; если файла нет или он повреждён – пересоздаёт демо-данные.
- `persist()` создаёт папку `data` при необходимости и записывает массив в файл с отступами.
- `list()` возвращает **копию** массива, отсортированную по `createdAt` по убыванию. Копия нужна, чтобы сортировка не меняла внутренний массив хранилища.
- `create()` генерирует код `REQ-` + 8 символов UUID в верхнем регистре, ставит текущие даты, добавляет запись и сохраняет файл.
- `update()` ищет заявку по `id`, меняет переданные поля через `Object.assign`, обновляет `updatedAt` и сохраняет файл.
- `remove()` удаляет элемент через `splice` и сохраняет файл.

Синхронные `readFileSync`/`writeFileSync` выбраны для простоты: в учебном проекте один пользователь и маленький файл. В реальном приложении использовался бы асинхронный доступ к БД, потому что синхронные операции блокируют event loop.

```ts
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeedRequests } from './seed.js';
import type { NewRequestData, RequestItem, RequestPatch } from './types.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const defaultDataFile = path.resolve(currentDir, '..', 'data', 'requests.json');

/**
 * Простое хранилище заявок в JSON-файле.
 * Для учебного проекта этого достаточно; в реальном продукте его заменяет БД (например, PostgreSQL + TypeORM).
 */
export class RequestStore {
  private readonly filePath: string;
  private requests: RequestItem[] = [];

  constructor(filePath: string = defaultDataFile) {
    this.filePath = filePath;
    this.load();
  }

  private load(): void {
    if (existsSync(this.filePath)) {
      try {
        const parsed: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'));
        if (Array.isArray(parsed)) {
          this.requests = parsed as RequestItem[];
          return;
        }
      } catch {
        // Повреждённый файл не должен ронять сервер – пересоздадим демо-данные.
      }
    }

    this.requests = createSeedRequests();
    this.persist();
  }

  private persist(): void {
    mkdirSync(path.dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(this.requests, null, 2), 'utf8');
  }

  list(): RequestItem[] {
    return [...this.requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  findById(id: string): RequestItem | undefined {
    return this.requests.find((item) => item.id === id);
  }

  create(data: NewRequestData): RequestItem {
    const now = new Date().toISOString();
    const item: RequestItem = {
      ...data,
      id: `REQ-${randomUUID().slice(0, 8).toUpperCase()}`,
      createdAt: now,
      updatedAt: now,
    };

    this.requests.push(item);
    this.persist();
    return item;
  }

  update(id: string, patch: RequestPatch): RequestItem | undefined {
    const item = this.findById(id);
    if (!item) return undefined;

    Object.assign(item, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  remove(id: string): boolean {
    const index = this.requests.findIndex((item) => item.id === id);
    if (index === -1) return false;

    this.requests.splice(index, 1);
    this.persist();
    return true;
  }
}
```

### `server/src/app.ts`

Фабрика `createApp(store)` создаёт Express-приложение. Store передаётся снаружи (dependency injection) – поэтому в тестах можно было бы подставить другое хранилище.

Порядок middleware важен:

1. `cors()` – разрешает запросы с других origin (удобно, если фронтенд обращается к API напрямую).
2. `express.json()` – парсит JSON-тело запроса в `req.body` (с ограничением 100 КБ).
3. Маршруты API.
4. Если папка `client/dist` существует (после `npm run build`), Express раздаёт её как статику и на любой не-`/api` GET-запрос возвращает `index.html` – это нужно для SPA-роутинга.
5. 404 для неизвестных маршрутов.
6. Обработчик ошибок с четырьмя аргументами – Express узнаёт его по количеству параметров. Если ошибка – некорректный JSON, возвращается `400`; иначе `500`.

Маршруты:

| Метод | Путь | Успех | Ошибки |
| --- | --- | --- | --- |
| GET | `/api/health` | 200 `{ status: 'ok' }` | – |
| GET | `/api/requests` | 200 массив заявок | – |
| GET | `/api/requests/:id` | 200 заявка | 404 |
| POST | `/api/requests` | 201 созданная заявка + `Location` | 400 |
| PATCH | `/api/requests/:id` | 200 обновлённая заявка | 400, 404 |
| DELETE | `/api/requests/:id` | 204 без тела | 404 |

`safeParse` не бросает исключение, а возвращает результат `{ success, data | error }`. При ошибке `sendValidationError` превращает `error.issues` в массив `{ field, message }`.

```ts
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { ZodError } from 'zod';
import type { RequestStore } from './store.js';
import { createRequestSchema, updateRequestSchema } from './validation.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(currentDir, '..', '..', 'client', 'dist');

function sendValidationError(res: Response, error: ZodError): void {
  res.status(400).json({
    message: 'Проверьте заполнение полей',
    errors: error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    })),
  });
}

export function createApp(store: RequestStore) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/requests', (_req, res) => {
    res.json(store.list());
  });

  app.get('/api/requests/:id', (req, res) => {
    const item = store.findById(req.params.id);
    if (!item) {
      res.status(404).json({ message: 'Заявка не найдена' });
      return;
    }
    res.json(item);
  });

  app.post('/api/requests', (req, res) => {
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    const created = store.create(parsed.data);
    res.status(201).location(`/api/requests/${created.id}`).json(created);
  });

  app.patch('/api/requests/:id', (req, res) => {
    const parsed = updateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    const updated = store.update(req.params.id, parsed.data);
    if (!updated) {
      res.status(404).json({ message: 'Заявка не найдена' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/requests/:id', (req, res) => {
    const removed = store.remove(req.params.id);
    if (!removed) {
      res.status(404).json({ message: 'Заявка не найдена' });
      return;
    }
    res.status(204).send();
  });

  // В production-режиме (после npm run build) Express раздаёт собранный фронтенд.
  if (existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(clientDistDir, 'index.html'));
        return;
      }
      next();
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ message: 'Маршрут не найден' });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
    if (status === 400) {
      res.status(400).json({ message: 'Некорректный JSON в теле запроса' });
      return;
    }

    console.error(error);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
  });

  return app;
}
```

### `server/src/index.ts`

Точка входа: читает порт из `PORT` (по умолчанию 4000), путь к данным из `DATA_FILE`, создаёт хранилище и приложение и запускает прослушивание порта.

```ts
import { createApp } from './app.js';
import { RequestStore } from './store.js';

const port = Number(process.env.PORT ?? 4000);
const store = new RequestStore(process.env.DATA_FILE);
const app = createApp(store);

app.listen(port, () => {
  console.log(`API сервер запущен: http://localhost:${port}`);
  console.log(`Проверка: http://localhost:${port}/api/health`);
});
```

---

## 5. Клиент (`client/`)

### `client/package.json`

Зависимости фронтенда: React 19, MUI, Emotion (нужен MUI для стилей), иконки MUI. Dev-зависимости: Vite, TypeScript, Vitest, типы React. Скрипт `build` сначала проверяет типы (`tsc --noEmit`), и только потом собирает бандл.

```json
{
  "name": "client",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p tsconfig.json --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@emotion/react": "^11.14.0",
    "@emotion/styled": "^11.14.1",
    "@mui/icons-material": "^9.6.0",
    "@mui/material": "^9.6.0",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@types/react": "^19.3.4",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.1",
    "typescript": "^7.1.2",
    "vite": "^8.4.5",
    "vitest": "^5.1.2"
  }
}
```

### `client/tsconfig.json`

`moduleResolution: "bundler"` – современный режим разрешения модулей для Vite. `jsx: "react-jsx"` – не нужно импортировать React в каждый файл с JSX. `verbatimModuleSyntax` требует явно писать `import type` для типов, чтобы они гарантированно стирались при сборке. `noEmit` – TypeScript используется только для проверки, собирает проект Vite.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true
  },
  "include": ["src"]
}
```

### `client/vite.config.ts`

- `@vitejs/plugin-react` – поддержка React и Fast Refresh.
- `server.proxy` – все запросы `/api` с порта 5173 перенаправляются на `http://localhost:4000`. Для браузера фронтенд и API выглядят как один origin, поэтому CORS в dev-режиме не мешает.
- `test` – настройки Vitest: тесты ищутся в `src/**/*.test.ts`, окружение `node` (DOM для тестов чистых функций не нужен).

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

### `client/index.html`

HTML-каркас: `lang="ru"`, мета-теги, пустой `<div id="root">` и подключение модуля `src/main.tsx`. Vite сам подставит собранные скрипты при `npm run build`.

```html
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta
      name="description"
      content="HelpDesk – справочник внутренних заявок сотрудников. Учебный проект на React, TypeScript и Node.js."
    />
    <title>HelpDesk – внутренние заявки</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

### `client/src/vite-env.d.ts`

Ссылка на типы Vite: благодаря ней TypeScript знает про `import.meta.env` и импорт ассетов.

```ts
/// <reference types="vite/client" />
```

### `client/src/types.ts`

Типы клиента повторяют доменные типы сервера. Они продублированы, потому что `client` и `server` – отдельные npm-пакеты. В большом проекте общие типы вынесли бы в третий пакет `shared`, но для учебного проекта дублирование нагляднее.

`RequestInput` – то, что отправляет форма (все поля обязательны, строки – строки, а не `undefined`).

```ts
export const STATUSES = ['new', 'in_progress', 'done', 'rejected'] as const;
export type RequestStatus = (typeof STATUSES)[number];

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type RequestPriority = (typeof PRIORITIES)[number];

export const CATEGORIES = ['access', 'equipment', 'software', 'documents', 'other'] as const;
export type RequestCategory = (typeof CATEGORIES)[number];

export interface RequestItem {
  id: string;
  title: string;
  description: string;
  author: string;
  department: string;
  assignee: string;
  category: RequestCategory;
  priority: RequestPriority;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

/** То, что отправляет форма при создании или редактировании заявки. */
export interface RequestInput {
  title: string;
  description: string;
  author: string;
  department: string;
  assignee: string;
  category: RequestCategory;
  priority: RequestPriority;
  status: RequestStatus;
}
```

### `client/src/constants.ts`

Словари подписей и цветов для статусов, приоритетов и категорий. Тип `Record<RequestStatus, ...>` гарантирует, что для каждого статуса будет запись – если добавить статус и забыть подпись, TypeScript выдаст ошибку. `ChipColor` ограничивает набор цветов MUI.

```ts
import type { RequestCategory, RequestPriority, RequestStatus } from './types';

export type ChipColor = 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';

export const STATUS_META: Record<RequestStatus, { label: string; color: ChipColor }> = {
  new: { label: 'Новая', color: 'info' },
  in_progress: { label: 'В работе', color: 'warning' },
  done: { label: 'Выполнена', color: 'success' },
  rejected: { label: 'Отклонена', color: 'default' },
};

export const PRIORITY_META: Record<RequestPriority, { label: string; color: ChipColor }> = {
  low: { label: 'Низкий', color: 'default' },
  medium: { label: 'Средний', color: 'warning' },
  high: { label: 'Высокий', color: 'error' },
};

export const CATEGORY_LABELS: Record<RequestCategory, string> = {
  access: 'Доступы',
  equipment: 'Оборудование',
  software: 'ПО',
  documents: 'Документы',
  other: 'Другое',
};
```

### `client/src/theme.ts`

Настройка темы MUI: палитра, фон, скругления, шрифты и стили компонентов по умолчанию. Здесь же задано, что все `TextField` маленькие (`size: 'small'`), у кнопок скругление 10 px, а заголовки таблицы – серые и без переносов.

```ts
import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2563eb', dark: '#1d4ed8', light: '#60a5fa' },
    background: { default: '#f4f6fb', paper: '#ffffff' },
    text: { primary: '#0f172a', secondary: '#64748b' },
    divider: '#e2e8f0',
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Roboto, Arial, sans-serif',
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 10 },
      },
    },
    MuiTextField: {
      defaultProps: { size: 'small' },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 8, fontWeight: 600 },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 700,
          color: '#475569',
          backgroundColor: '#f8fafc',
          whiteSpace: 'nowrap',
        },
      },
    },
  },
});
```

### `client/src/main.tsx`

Точка входа React: находит `#root`, создаёт корень через `createRoot`, рендерит `<App />` внутри `ThemeProvider` и `CssBaseline`. `StrictMode` в dev-режиме намеренно вызывает эффекты дважды, чтобы помочь заметить побочные эффекты без очистки.

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import App from './App';
import { theme } from './theme';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>,
);
```

### `client/src/api/requestsApi.ts`

Единственное место с `fetch`.

- `API_BASE` берётся из `VITE_API_URL` или равен `/api`.
- `ApiError` – свой класс ошибки: хранит статус HTTP и массив ошибок валидации по полям, чтобы форма могла их показать.
- `request<T>(path, init)` – обёртка: ловит сетевую ошибку (`fetch` не выбрасывает исключение на 404/500, только на проблемы сети), для `204` возвращает `undefined`, иначе парсит JSON и при `!response.ok` бросает `ApiError` с сообщением сервера.
- `requestsApi` – объект с методами `getAll`, `create`, `update`, `remove`. `id` кодируется через `encodeURIComponent`.

```ts
import type { RequestInput, RequestItem } from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

export interface ApiValidationError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status?: number;
  readonly errors: ApiValidationError[];

  constructor(message: string, status?: number, errors: ApiValidationError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('Не удалось связаться с сервером. Проверьте, что API запущен на порту 4000.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const payload = data as { message?: string; errors?: ApiValidationError[] } | null;
    throw new ApiError(
      payload?.message ?? `Ошибка запроса (${response.status})`,
      response.status,
      payload?.errors ?? [],
    );
  }

  return data as T;
}

export const requestsApi = {
  getAll: () => request<RequestItem[]>('/requests'),

  create: (input: RequestInput) =>
    request<RequestItem>('/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  update: (id: string, input: Partial<RequestInput>) =>
    request<RequestItem>(`/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  remove: (id: string) =>
    request<void>(`/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
```

### `client/src/utils/requestFilters.ts`

Чистые функции фильтрации и сортировки – основа всей таблицы.

- `filterRequests` сначала проверяет статус, приоритет и категорию, затем ищет строку поиска без учёта регистра в одном из полей: `id`, `title`, `description`, `author`, `department`, `assignee`. Пустой поиск пропускает все заявки.
- `sortRequests` всегда создаёт копию массива (`const result = [...requests]`) и сортирует её – исходный массив не мутируется. Даты в ISO-формате (`2026-01-03T10:00:00.000Z`) можно сравнивать лексикографически через `localeCompare`. Для сортировки по приоритету используется вес (`low: 1`, `medium: 2`, `high: 3`), а при равном приоритете – более новые выше.

```ts
import type { RequestCategory, RequestItem, RequestPriority, RequestStatus } from '../types';

export type StatusFilter = RequestStatus | 'all';
export type PriorityFilter = RequestPriority | 'all';
export type CategoryFilter = RequestCategory | 'all';

export interface RequestFilters {
  search: string;
  status: StatusFilter;
  priority: PriorityFilter;
  category: CategoryFilter;
}

export type SortOption = 'created_desc' | 'created_asc' | 'priority_desc';

export const DEFAULT_FILTERS: RequestFilters = {
  search: '',
  status: 'all',
  priority: 'all',
  category: 'all',
};

const PRIORITY_WEIGHT: Record<RequestPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

/** Фильтрует заявки по строке поиска, статусу, приоритету и категории. */
export function filterRequests(requests: RequestItem[], filters: RequestFilters): RequestItem[] {
  const query = filters.search.trim().toLowerCase();

  return requests.filter((item) => {
    if (filters.status !== 'all' && item.status !== filters.status) return false;
    if (filters.priority !== 'all' && item.priority !== filters.priority) return false;
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    if (!query) return true;

    const searchable = [item.id, item.title, item.description, item.author, item.department, item.assignee];
    return searchable.some((value) => value.toLowerCase().includes(query));
  });
}

/** Возвращает новый массив, отсортированный выбранным способом. */
export function sortRequests(requests: RequestItem[], sort: SortOption): RequestItem[] {
  const result = [...requests];

  switch (sort) {
    case 'created_asc':
      return result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case 'priority_desc':
      return result.sort(
        (a, b) =>
          PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] || b.createdAt.localeCompare(a.createdAt),
      );
    case 'created_desc':
    default:
      return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
```

### `client/src/utils/format.ts`

`Intl.DateTimeFormat` создаётся один раз и переиспользуется – это быстрее, чем создавать форматтер на каждый вызов. `formatDateTime` возвращает «–» для некорректной даты. `pluralizeRequests` склоняет слово «заявка» по русским правилам (1 заявка, 2–4 заявки, 5+ заявок).

```ts
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '–';
  return dateTimeFormatter.format(date);
}

export function pluralizeRequests(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return 'заявка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'заявки';
  return 'заявок';
}
```

### `client/src/utils/validation.ts`

Клиентская валидация формы. `validateRequestForm` возвращает объект с ошибками только для проблемных полей. `normalizeRequestInput` обрезает пробелы перед отправкой. Эти правила зеркалят серверные, но сервер всё равно проверяет данные заново – клиентской проверке нельзя доверять.

```ts
import type { RequestInput } from '../types';

export type RequestFormErrors = Partial<Record<keyof RequestInput, string>>;

/** Проверяет поля формы до отправки на сервер. */
export function validateRequestForm(values: RequestInput): RequestFormErrors {
  const errors: RequestFormErrors = {};

  const title = values.title.trim();
  if (title.length < 3) {
    errors.title = 'Укажите название (минимум 3 символа)';
  } else if (title.length > 120) {
    errors.title = 'Название не должно превышать 120 символов';
  }

  if (values.description.trim().length > 1000) {
    errors.description = 'Описание не должно превышать 1000 символов';
  }

  const author = values.author.trim();
  if (author.length < 2) {
    errors.author = 'Укажите автора заявки';
  } else if (author.length > 80) {
    errors.author = 'Имя автора не должно превышать 80 символов';
  }

  const department = values.department.trim();
  if (department.length < 2) {
    errors.department = 'Укажите отдел';
  } else if (department.length > 80) {
    errors.department = 'Название отдела не должно превышать 80 символов';
  }

  if (values.assignee.trim().length > 80) {
    errors.assignee = 'Имя исполнителя не должно превышать 80 символов';
  }

  return errors;
}

/** Убирает лишние пробелы по краям текстовых полей перед отправкой. */
export function normalizeRequestInput(values: RequestInput): RequestInput {
  return {
    ...values,
    title: values.title.trim(),
    description: values.description.trim(),
    author: values.author.trim(),
    department: values.department.trim(),
    assignee: values.assignee.trim(),
  };
}
```

### `client/src/utils/requestFilters.test.ts`

12 unit-тестов на чистые функции. `makeRequest` – вспомогательная фабрика заявок с значениями по умолчанию, чтобы в каждом тесте указывать только то, что важно. Проверяются фильтры по отдельности и вместе, поиск без учёта регистра, сортировки, отсутствие мутации исходного массива, валидация и нормализация формы.

```ts
import { describe, expect, it } from 'vitest';
import type { RequestItem } from '../types';
import { DEFAULT_FILTERS, filterRequests, sortRequests } from './requestFilters';
import { normalizeRequestInput, validateRequestForm } from './validation';

function makeRequest(overrides: Partial<RequestItem> & Pick<RequestItem, 'id'>): RequestItem {
  const { id, ...rest } = overrides;
  return {
    id,
    title: 'Заявка',
    description: '',
    author: 'Иван Петров',
    department: 'Разработка',
    assignee: '',
    category: 'other',
    priority: 'medium',
    status: 'new',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...rest,
  };
}

const requests: RequestItem[] = [
  makeRequest({
    id: 'REQ-1',
    title: 'Нет доступа к CRM',
    description: 'Пропал доступ после смены отдела',
    author: 'Анна Ковалёва',
    department: 'Продажи',
    category: 'access',
    priority: 'high',
    status: 'in_progress',
    createdAt: '2026-01-03T10:00:00.000Z',
  }),
  makeRequest({
    id: 'REQ-2',
    title: 'Не включается монитор',
    author: 'Дмитрий Орлов',
    department: 'Разработка',
    category: 'equipment',
    priority: 'medium',
    status: 'new',
    createdAt: '2026-01-01T10:00:00.000Z',
  }),
  makeRequest({
    id: 'REQ-3',
    title: 'Установить Figma',
    author: 'Мария Лебедева',
    department: 'Дизайн',
    assignee: 'Игорь Соколов',
    category: 'software',
    priority: 'low',
    status: 'done',
    createdAt: '2026-01-02T10:00:00.000Z',
  }),
  makeRequest({
    id: 'REQ-4',
    title: 'Срочно: восстановить пароль от 1С',
    author: 'Татьяна Белова',
    department: 'Бухгалтерия',
    category: 'access',
    priority: 'high',
    status: 'new',
    createdAt: '2026-01-04T10:00:00.000Z',
  }),
];

describe('filterRequests', () => {
  it('returns all requests with default filters', () => {
    expect(filterRequests(requests, DEFAULT_FILTERS)).toHaveLength(4);
  });

  it('filters by status, priority and category', () => {
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, status: 'done' }).map((item) => item.id)).toEqual(['REQ-3']);
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, priority: 'high' }).map((item) => item.id)).toEqual([
      'REQ-1',
      'REQ-4',
    ]);
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, category: 'access' }).map((item) => item.id)).toEqual([
      'REQ-1',
      'REQ-4',
    ]);
  });

  it('searches by title, description, author and assignee case-insensitively', () => {
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, search: 'crm' }).map((item) => item.id)).toEqual(['REQ-1']);
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, search: 'смены отдела' }).map((item) => item.id)).toEqual([
      'REQ-1',
    ]);
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, search: 'игорь' }).map((item) => item.id)).toEqual(['REQ-3']);
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, search: '  АННА ' }).map((item) => item.id)).toEqual(['REQ-1']);
  });

  it('combines several filters at once', () => {
    const result = filterRequests(requests, {
      ...DEFAULT_FILTERS,
      search: 'пароль',
      category: 'access',
      status: 'new',
      priority: 'high',
    });

    expect(result.map((item) => item.id)).toEqual(['REQ-4']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterRequests(requests, { ...DEFAULT_FILTERS, search: 'несуществующий текст' })).toEqual([]);
  });
});

describe('sortRequests', () => {
  it('sorts by creation date: newest first by default', () => {
    expect(sortRequests(requests, 'created_desc').map((item) => item.id)).toEqual([
      'REQ-4',
      'REQ-1',
      'REQ-3',
      'REQ-2',
    ]);
  });

  it('sorts by creation date: oldest first', () => {
    expect(sortRequests(requests, 'created_asc').map((item) => item.id)).toEqual([
      'REQ-2',
      'REQ-3',
      'REQ-1',
      'REQ-4',
    ]);
  });

  it('sorts by priority and then by newest date inside one priority', () => {
    expect(sortRequests(requests, 'priority_desc').map((item) => item.id)).toEqual([
      'REQ-4',
      'REQ-1',
      'REQ-2',
      'REQ-3',
    ]);
  });

  it('does not mutate the original array', () => {
    const source = [...requests];
    sortRequests(source, 'created_asc');
    expect(source.map((item) => item.id)).toEqual(requests.map((item) => item.id));
  });
});

describe('request form validation', () => {
  const validForm = {
    title: 'Новая заявка',
    description: '',
    author: 'Иван',
    department: 'Разработка',
    assignee: '',
    category: 'other' as const,
    priority: 'medium' as const,
    status: 'new' as const,
  };

  it('accepts a valid form', () => {
    expect(validateRequestForm(validForm)).toEqual({});
  });

  it('returns errors for empty required fields', () => {
    const errors = validateRequestForm({ ...validForm, title: '  ', author: '', department: ' ' });
    expect(errors.title).toBeTruthy();
    expect(errors.author).toBeTruthy();
    expect(errors.department).toBeTruthy();
  });

  it('trims text fields before sending', () => {
    expect(
      normalizeRequestInput({
        ...validForm,
        title: '  Заявка  ',
        description: '  Описание  ',
        author: '  Иван  ',
        department: '  Разработка  ',
        assignee: '  Пётр  ',
      }),
    ).toEqual({
      ...validForm,
      title: 'Заявка',
      description: 'Описание',
      author: 'Иван',
      department: 'Разработка',
      assignee: 'Пётр',
    });
  });
});
```

---

## 6. Компоненты (`client/src/components/`)

### `Badges.tsx`

Маленькие презентационные компоненты для чипов статуса и приоритета. Они берут подпись и цвет из `STATUS_META` / `PRIORITY_META`, поэтому в таблице и в форме не дублируются строки вроде «В работе».

```tsx
import { Chip } from '@mui/material';
import { PRIORITY_META, STATUS_META } from '../constants';
import type { RequestPriority, RequestStatus } from '../types';

export function StatusChip({ status }: { status: RequestStatus }) {
  const meta = STATUS_META[status];
  return <Chip size="small" label={meta.label} color={meta.color} variant="outlined" />;
}

export function PriorityChip({ priority }: { priority: RequestPriority }) {
  const meta = PRIORITY_META[priority];
  return <Chip size="small" label={meta.label} color={meta.color} variant="outlined" />;
}
```

### `StatCards.tsx`

Четыре кликабельные карточки статистики. `CARDS` – конфигурация: ключ фильтра, подпись, иконка, акцентный цвет. `stats` приходит из `App` как `Record<StatusFilter, number>`. Клик передаёт выбранный статус наверх через `onSelect`; активная карточка выделяется цветной рамкой и получает `aria-pressed`.

```tsx
import type { ReactNode } from 'react';
import { Box, ButtonBase, Paper, Typography } from '@mui/material';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import AutorenewRoundedIcon from '@mui/icons-material/AutorenewRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import type { StatusFilter } from '../utils/requestFilters';

interface StatCardsProps {
  stats: Record<StatusFilter, number>;
  activeStatus: StatusFilter;
  onSelect: (status: StatusFilter) => void;
}

interface StatCardConfig {
  key: StatusFilter;
  label: string;
  icon: ReactNode;
  accent: string;
  soft: string;
}

const CARDS: StatCardConfig[] = [
  { key: 'all', label: 'Всего заявок', icon: <AssignmentOutlinedIcon />, accent: '#2563eb', soft: '#eff6ff' },
  { key: 'new', label: 'Новые', icon: <InboxOutlinedIcon />, accent: '#0284c7', soft: '#e0f2fe' },
  { key: 'in_progress', label: 'В работе', icon: <AutorenewRoundedIcon />, accent: '#d97706', soft: '#fef3c7' },
  { key: 'done', label: 'Выполнены', icon: <CheckCircleOutlineRoundedIcon />, accent: '#16a34a', soft: '#dcfce7' },
];

export function StatCards({ stats, activeStatus, onSelect }: StatCardsProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
        gap: 2,
        mb: 3,
      }}
    >
      {CARDS.map((card) => {
        const active = activeStatus === card.key;

        return (
          <Paper
            key={card.key}
            elevation={0}
            sx={{
              border: '1px solid',
              borderColor: active ? card.accent : 'divider',
              borderRadius: 3,
              transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
              boxShadow: active ? `0 8px 24px ${card.accent}22` : 'none',
              '&:hover': {
                borderColor: card.accent,
                transform: 'translateY(-2px)',
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
              },
            }}
          >
            <ButtonBase
              onClick={() => onSelect(card.key)}
              aria-pressed={active}
              aria-label={`${card.label}: ${stats[card.key]}`}
              sx={{
                width: '100%',
                height: '100%',
                p: 2.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 2,
                textAlign: 'left',
                borderRadius: 3,
              }}
            >
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: 2.5,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  color: card.accent,
                  bgcolor: card.soft,
                }}
              >
                {card.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h5" component="p" sx={{ lineHeight: 1.1 }}>
                  {stats[card.key]}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {card.label}
                </Typography>
              </Box>
            </ButtonBase>
          </Paper>
        );
      })}
    </Box>
  );
}
```

### `FiltersBar.tsx`

Панель поиска и фильтров. Все поля контролируемые: значение берётся из `filters`/`sort`, изменение вызывает `onChange`/`onSortChange` с частью нового состояния. `selectSx` описывает адаптивную ширину выпадающих списков. Кнопка «Сбросить фильтры» отключена, если фильтры не активны.

```tsx
import { Button, InputAdornment, MenuItem, Paper, TextField } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { CATEGORY_LABELS, PRIORITY_META, STATUS_META } from '../constants';
import { CATEGORIES, PRIORITIES, STATUSES } from '../types';
import type { CategoryFilter, PriorityFilter, RequestFilters, SortOption, StatusFilter } from '../utils/requestFilters';

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'created_desc', label: 'Сначала новые' },
  { value: 'created_asc', label: 'Сначала старые' },
  { value: 'priority_desc', label: 'По приоритету' },
];

interface FiltersBarProps {
  filters: RequestFilters;
  sort: SortOption;
  hasActiveFilters: boolean;
  onChange: (patch: Partial<RequestFilters>) => void;
  onSortChange: (sort: SortOption) => void;
  onReset: () => void;
}

const selectSx = {
  minWidth: { xs: 'calc(50% - 8px)', sm: 160 },
  flex: { xs: '1 1 40%', sm: '0 1 auto' },
} as const;

export function FiltersBar({ filters, sort, hasActiveFilters, onChange, onSortChange, onReset }: FiltersBarProps) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        mb: 3,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 3,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1.5,
      }}
    >
      <TextField
        label="Поиск"
        placeholder="Название, автор, отдел..."
        value={filters.search}
        onChange={(event) => onChange({ search: event.target.value })}
        sx={{ flex: { xs: '1 1 100%', md: '1 1 260px' }, minWidth: { sm: 220 } }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />

      <TextField
        select
        label="Статус"
        value={filters.status}
        onChange={(event) => onChange({ status: event.target.value as StatusFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все статусы</MenuItem>
        {STATUSES.map((status) => (
          <MenuItem key={status} value={status}>
            {STATUS_META[status].label}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Приоритет"
        value={filters.priority}
        onChange={(event) => onChange({ priority: event.target.value as PriorityFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все приоритеты</MenuItem>
        {PRIORITIES.map((priority) => (
          <MenuItem key={priority} value={priority}>
            {PRIORITY_META[priority].label}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Категория"
        value={filters.category}
        onChange={(event) => onChange({ category: event.target.value as CategoryFilter })}
        sx={selectSx}
      >
        <MenuItem value="all">Все категории</MenuItem>
        {CATEGORIES.map((category) => (
          <MenuItem key={category} value={category}>
            {CATEGORY_LABELS[category]}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        label="Сортировка"
        value={sort}
        onChange={(event) => onSortChange(event.target.value as SortOption)}
        sx={selectSx}
      >
        {SORT_OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>

      <Button
        onClick={onReset}
        disabled={!hasActiveFilters}
        color="primary"
        sx={{ ml: { sm: 'auto' }, flexShrink: 0 }}
      >
        Сбросить фильтры
      </Button>
    </Paper>
  );
}
```

### `RequestsTable.tsx`

Таблица заявок. Компонент не хранит состояние: он получает уже нарезанную страницу `requests` и общее количество `total`. Внутри три состояния:

- `loading` – пять строк-скелетонов;
- пустой результат – сообщение «Заявки не найдены» (текст зависит от того, есть ли заявки вообще);
- обычные строки с названием, категорией, автором, приоритетом, статусом, исполнителем, датой и кнопками редактирования/удаления.

Пагинация – `TablePagination` из MUI: страница и количество строк controlled-состоянием из `App`. Иконки-кнопки имеют `aria-label` и подсказки `Tooltip`.

```tsx
import {
  Box,
  Chip,
  IconButton,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import { CATEGORY_LABELS } from '../constants';
import type { RequestItem } from '../types';
import { formatDateTime, pluralizeRequests } from '../utils/format';
import { PriorityChip, StatusChip } from './Badges';

const COLUMN_COUNT = 8;
const SKELETON_ROWS = 5;

interface RequestsTableProps {
  requests: RequestItem[];
  total: number;
  page: number;
  rowsPerPage: number;
  loading: boolean;
  hasAnyRequests: boolean;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
  onEdit: (request: RequestItem) => void;
  onDelete: (request: RequestItem) => void;
}

export function RequestsTable({
  requests,
  total,
  page,
  rowsPerPage,
  loading,
  hasAnyRequests,
  onPageChange,
  onRowsPerPageChange,
  onEdit,
  onDelete,
}: RequestsTableProps) {
  return (
    <Paper elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 3, overflow: 'hidden' }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          px: { xs: 2, sm: 3 },
          py: 2,
        }}
      >
        <Box>
          <Typography variant="h6" component="h2">
            Список заявок
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Поиск, фильтры и сортировка применяются сразу
          </Typography>
        </Box>
        {loading ? (
          <Skeleton variant="rounded" width={96} height={28} />
        ) : (
          <Chip size="small" variant="outlined" label={`${total} ${pluralizeRequests(total)}`} />
        )}
      </Box>

      <TableContainer>
        <Table sx={{ minWidth: 1040 }} aria-label="Список заявок">
          <TableHead>
            <TableRow>
              <TableCell>Заявка</TableCell>
              <TableCell>Категория</TableCell>
              <TableCell>Автор</TableCell>
              <TableCell>Приоритет</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell>Исполнитель</TableCell>
              <TableCell>Создана</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              Array.from({ length: SKELETON_ROWS }).map((_, rowIndex) => (
                <TableRow key={rowIndex}>
                  {Array.from({ length: COLUMN_COUNT }).map((__, cellIndex) => (
                    <TableCell key={cellIndex}>
                      <Skeleton variant="rounded" height={28} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMN_COUNT} sx={{ py: 7, borderBottom: 'none' }}>
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: 0.5,
                    }}
                  >
                    <InboxOutlinedIcon sx={{ fontSize: 52, color: 'text.disabled' }} />
                    <Typography variant="h6" sx={{ mt: 1 }}>
                      Заявки не найдены
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {hasAnyRequests
                        ? 'Попробуйте изменить условия поиска или сбросить фильтры.'
                        : 'Создайте первую заявку – она появится в списке.'}
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              requests.map((request) => (
                <TableRow key={request.id} hover>
                  <TableCell sx={{ minWidth: 250, maxWidth: 340 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} color="text.primary">
                      {request.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                      {request.id}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={CATEGORY_LABELS[request.category]} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap>
                      {request.author}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {request.department}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <PriorityChip priority={request.priority} />
                  </TableCell>
                  <TableCell>
                    <StatusChip status={request.status} />
                  </TableCell>
                  <TableCell>
                    {request.assignee ? (
                      <Typography variant="body2" noWrap>
                        {request.assignee}
                      </Typography>
                    ) : (
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ fontStyle: 'italic' }}>
                        Не назначен
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap>
                      {formatDateTime(request.createdAt)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Редактировать">
                      <IconButton
                        size="small"
                        color="primary"
                        aria-label={`Редактировать заявку ${request.id}`}
                        onClick={() => onEdit(request)}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Удалить">
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Удалить заявку ${request.id}`}
                        onClick={() => onDelete(request)}
                      >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {!loading && total > 0 ? (
        <TablePagination
          component="div"
          count={total}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[5, 10, 25]}
          onPageChange={(_event, newPage) => onPageChange(newPage)}
          onRowsPerPageChange={(event) => onRowsPerPageChange(Number(event.target.value))}
          labelRowsPerPage="Строк на странице:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} из ${count}`}
          sx={{ borderTop: '1px solid', borderColor: 'divider' }}
        />
      ) : null}
    </Paper>
  );
}
```

### `RequestFormDialog.tsx`

Самая насыщенная логикой часть UI.

- `open` управляет видимостью, `request === null` означает создание, иначе редактирование.
- `useEffect` при каждом открытии заново заполняет форму из `request` или пустыми значениями, сбрасывает ошибки и флаг сохранения.
- `values` – одно состояние-объект со всеми полями; `updateField` обновляет одно поле и удаляет его ошибку.
- `handleSubmit`: `preventDefault`, клиентская валидация, затем `await onSubmit(...)`. Если сервер вернул ошибки по полям (`ApiError`), они раскладываются в `errors`; иначе показывается общий `Alert`.
- `saving` блокирует кнопки, закрытие по клику вне окна и обновление формы, пока идёт запрос.
- После успешного сохранения форма сама вызывает `onClose()`.

```tsx
import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { ApiError } from '../api/requestsApi';
import { CATEGORY_LABELS, PRIORITY_META, STATUS_META } from '../constants';
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  type RequestCategory,
  type RequestInput,
  type RequestItem,
  type RequestPriority,
  type RequestStatus,
} from '../types';
import { normalizeRequestInput, validateRequestForm, type RequestFormErrors } from '../utils/validation';

interface RequestFormDialogProps {
  open: boolean;
  /** null – создание новой заявки, иначе – редактирование переданной. */
  request: RequestItem | null;
  onClose: () => void;
  onSubmit: (values: RequestInput) => Promise<void>;
}

function createEmptyForm(): RequestInput {
  return {
    title: '',
    description: '',
    author: '',
    department: '',
    assignee: '',
    category: 'other',
    priority: 'medium',
    status: 'new',
  };
}

function toFormValues(request: RequestItem): RequestInput {
  return {
    title: request.title,
    description: request.description,
    author: request.author,
    department: request.department,
    assignee: request.assignee,
    category: request.category,
    priority: request.priority,
    status: request.status,
  };
}

export function RequestFormDialog({ open, request, onClose, onSubmit }: RequestFormDialogProps) {
  const [values, setValues] = useState<RequestInput>(createEmptyForm);
  const [errors, setErrors] = useState<RequestFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(request ? toFormValues(request) : createEmptyForm());
    setErrors({});
    setSubmitError(null);
    setSaving(false);
  }, [open, request]);

  function updateField<K extends keyof RequestInput>(field: K, value: RequestInput[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handleClose() {
    if (!saving) onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateRequestForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setSubmitError(null);
      return;
    }

    setSaving(true);
    setSubmitError(null);

    try {
      await onSubmit(normalizeRequestInput(values));
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.errors.length > 0) {
        const serverErrors: RequestFormErrors = {};
        for (const item of error.errors) {
          if (item.field in values) {
            serverErrors[item.field as keyof RequestInput] = item.message;
          }
        }
        if (Object.keys(serverErrors).length > 0) setErrors(serverErrors);
      }
      setSubmitError(error instanceof Error ? error.message : 'Не удалось сохранить заявку');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="request-form-title"
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogTitle
          id="request-form-title"
          sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, pb: 1.5 }}
        >
          <Box>
            <Typography variant="h6" component="span" sx={{ display: 'block' }}>
              {request ? 'Редактировать заявку' : 'Новая заявка'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {request
                ? `Код заявки: ${request.id}`
                : 'Опишите проблему или задачу – заявка появится в общем списке.'}
            </Typography>
          </Box>
          <IconButton aria-label="Закрыть окно" onClick={handleClose} disabled={saving} size="small">
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ pt: 2.5 }}>
          {submitError ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {submitError}
            </Alert>
          ) : null}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              gap: 2,
            }}
          >
            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <TextField
                label="Название"
                value={values.title}
                onChange={(event) => updateField('title', event.target.value)}
                error={Boolean(errors.title)}
                helperText={errors.title ?? 'Коротко опишите суть обращения'}
                required
                fullWidth
                autoFocus
                slotProps={{ htmlInput: { maxLength: 120 } }}
              />
            </Box>

            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <TextField
                label="Описание"
                value={values.description}
                onChange={(event) => updateField('description', event.target.value)}
                error={Boolean(errors.description)}
                helperText={errors.description ?? 'Необязательно'}
                multiline
                minRows={3}
                fullWidth
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            </Box>

            <TextField
              label="Автор"
              value={values.author}
              onChange={(event) => updateField('author', event.target.value)}
              error={Boolean(errors.author)}
              helperText={errors.author}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              label="Отдел"
              value={values.department}
              onChange={(event) => updateField('department', event.target.value)}
              error={Boolean(errors.department)}
              helperText={errors.department}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              select
              label="Категория"
              value={values.category}
              onChange={(event) => updateField('category', event.target.value as RequestCategory)}
              fullWidth
            >
              {CATEGORIES.map((category) => (
                <MenuItem key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Приоритет"
              value={values.priority}
              onChange={(event) => updateField('priority', event.target.value as RequestPriority)}
              fullWidth
            >
              {PRIORITIES.map((priority) => (
                <MenuItem key={priority} value={priority}>
                  {PRIORITY_META[priority].label}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Исполнитель"
              value={values.assignee}
              onChange={(event) => updateField('assignee', event.target.value)}
              error={Boolean(errors.assignee)}
              helperText={errors.assignee ?? 'Необязательно'}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />

            <TextField
              select
              label="Статус"
              value={values.status}
              onChange={(event) => updateField('status', event.target.value as RequestStatus)}
              fullWidth
            >
              {STATUSES.map((status) => (
                <MenuItem key={status} value={status}>
                  {STATUS_META[status].label}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} disabled={saving} color="inherit">
            Отмена
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {saving ? 'Сохранение...' : request ? 'Сохранить изменения' : 'Создать заявку'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
```

### `ConfirmDeleteDialog.tsx`

Диалог подтверждения удаления. Открыт, когда `request` не `null`. Пока идёт удаление (`deleting`), кнопки отключены, а `onClose` не передаётся – случайно закрыть окно нельзя. Внутри показываются код и название удаляемой заявки.

```tsx
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import type { RequestItem } from '../types';

interface ConfirmDeleteDialogProps {
  request: RequestItem | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteDialog({ request, deleting, onClose, onConfirm }: ConfirmDeleteDialogProps) {
  return (
    <Dialog
      open={Boolean(request)}
      onClose={deleting ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="delete-dialog-title"
      slotProps={{ paper: { sx: { borderRadius: 3 } } }}
    >
      <DialogTitle id="delete-dialog-title">Удалить заявку?</DialogTitle>
      <DialogContent>
        {request ? (
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              Заявка будет удалена без возможности восстановления.
            </Typography>
            <Alert severity="warning" variant="outlined">
              {request.id} – {request.title}
            </Alert>
          </Box>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={deleting} color="inherit">
          Отмена
        </Button>
        <Button
          onClick={onConfirm}
          disabled={deleting}
          color="error"
          variant="contained"
          startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {deleting ? 'Удаление...' : 'Удалить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
```

---

## 7. Главный компонент `App.tsx`

`App` – «мозг» страницы. Он не содержит сложной вёрстки отдельных блоков, а собирает их и управляет данными.

### Состояние

| Состояние | Назначение |
| --- | --- |
| `requests`, `loading`, `loadError` | заявки с сервера и статус загрузки |
| `filters`, `sort` | поиск, фильтры, сортировка |
| `page`, `rowsPerPage` | пагинация |
| `formOpen`, `editingRequest` | открыта ли форма и какую заявку редактируем |
| `deleteTarget`, `deleting` | какую заявку удаляем и идёт ли запрос |
| `notice` | текст и тип снекбара |

### Загрузка и производные данные

- `loadRequests` обёрнут в `useCallback`, чтобы функция не создавалась заново; `useEffect` вызывает её один раз при монтировании.
- `stats` считается `useMemo` из `requests`.
- `visibleRequests = sortRequests(filterRequests(requests, filters), sort)` – результат фильтрации и сортировки.
- `pagedRequests` – срез `visibleRequests` для текущей страницы.
- Два `useEffect`: один сбрасывает страницу при смене фильтров/сортировки/размера страницы, второй корректирует страницу, если после удаления на ней не осталось строк.

### Обработчики

- `handleSaveRequest` различает создание и редактирование по `editingRequest`, вызывает API и обновляет состояние, не перезагружая список с сервера.
- `handleDeleteRequest` удаляет заявку, обновляет состояние и показывает уведомление.
- `updateFilters`, `openCreateForm`, `openEditForm`, `handleStatSelect` – небольшие обработчики для дочерних компонентов.

### Условный рендер

- Если `loadError` – показывается `Alert` с кнопкой «Повторить» вместо таблицы.
- Иначе рендерится `RequestsTable`.
- Диалоги и `Snackbar` находятся в конце и управляются состоянием.

```tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  Paper,
  Snackbar,
  Toolbar,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { requestsApi } from './api/requestsApi';
import { ConfirmDeleteDialog } from './components/ConfirmDeleteDialog';
import { FiltersBar } from './components/FiltersBar';
import { RequestFormDialog } from './components/RequestFormDialog';
import { RequestsTable } from './components/RequestsTable';
import { StatCards } from './components/StatCards';
import type { RequestInput, RequestItem } from './types';
import type { SortOption, StatusFilter } from './utils/requestFilters';
import { DEFAULT_FILTERS, filterRequests, sortRequests, type RequestFilters } from './utils/requestFilters';

interface Notice {
  message: string;
  severity: 'success' | 'error';
}

function App() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<RequestFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortOption>('created_desc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<RequestItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RequestItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await requestsApi.getAll();
      setRequests(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Не удалось загрузить заявки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    setPage(0);
  }, [filters, sort, rowsPerPage]);

  const stats = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: requests.length, new: 0, in_progress: 0, done: 0, rejected: 0 };
    for (const item of requests) {
      result[item.status] += 1;
    }
    return result;
  }, [requests]);

  const visibleRequests = useMemo(
    () => sortRequests(filterRequests(requests, filters), sort),
    [requests, filters, sort],
  );

  const pagedRequests = useMemo(
    () => visibleRequests.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [visibleRequests, page, rowsPerPage],
  );

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(visibleRequests.length / rowsPerPage) - 1);
    if (page > maxPage) setPage(maxPage);
  }, [page, rowsPerPage, visibleRequests.length]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.category !== 'all';

  function updateFilters(patch: Partial<RequestFilters>) {
    setFilters((previous) => ({ ...previous, ...patch }));
  }

  function handleStatSelect(status: StatusFilter) {
    updateFilters({ status });
  }

  function openCreateForm() {
    setEditingRequest(null);
    setFormOpen(true);
  }

  function openEditForm(request: RequestItem) {
    setEditingRequest(request);
    setFormOpen(true);
  }

  async function handleSaveRequest(values: RequestInput) {
    if (editingRequest) {
      const updated = await requestsApi.update(editingRequest.id, values);
      setRequests((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
      setNotice({ severity: 'success', message: `Изменения в заявке ${updated.id} сохранены` });
      return;
    }

    const created = await requestsApi.create(values);
    setRequests((previous) => [created, ...previous]);
    setNotice({ severity: 'success', message: `Заявка ${created.id} создана` });
  }

  async function handleDeleteRequest() {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await requestsApi.remove(deleteTarget.id);
      setRequests((previous) => previous.filter((item) => item.id !== deleteTarget.id));
      setNotice({ severity: 'success', message: `Заявка ${deleteTarget.id} удалена` });
      setDeleteTarget(null);
    } catch (error) {
      setNotice({
        severity: 'error',
        message: error instanceof Error ? error.message : 'Не удалось удалить заявку',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{ bgcolor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ gap: 1.5, py: 1 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <SupportAgentRoundedIcon />
            </Box>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h1" sx={{ lineHeight: 1.2 }}>
                HelpDesk
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: { xs: 'none', sm: 'block' } }}
              >
                Внутренние заявки сотрудников
              </Typography>
            </Box>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreateForm}>
              Новая заявка
            </Button>
          </Toolbar>
        </Container>
      </AppBar>

      <Container maxWidth="xl" component="main" sx={{ py: { xs: 3, md: 4 }, flexGrow: 1 }}>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" sx={{ fontSize: { xs: 24, sm: 30 } }}>
            Заявки сотрудников
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            Справочник внутренних обращений: доступы, техника, ПО и документы.
          </Typography>
        </Box>

        <StatCards stats={stats} activeStatus={filters.status} onSelect={handleStatSelect} />

        <FiltersBar
          filters={filters}
          sort={sort}
          hasActiveFilters={hasActiveFilters}
          onChange={updateFilters}
          onSortChange={setSort}
          onReset={() => setFilters(DEFAULT_FILTERS)}
        />

        {loadError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadRequests()}>
                Повторить
              </Button>
            }
            sx={{ borderRadius: 2 }}
          >
            {loadError}
          </Alert>
        ) : (
          <RequestsTable
            requests={pagedRequests}
            total={visibleRequests.length}
            page={page}
            rowsPerPage={rowsPerPage}
            loading={loading}
            hasAnyRequests={requests.length > 0}
            onPageChange={setPage}
            onRowsPerPageChange={setRowsPerPage}
            onEdit={openEditForm}
            onDelete={setDeleteTarget}
          />
        )}

        <Box sx={{ mt: 4, display: 'flex', justifyContent: 'center' }}>
          <Paper
            elevation={0}
            sx={{
              px: 2,
              py: 1,
              borderRadius: 999,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Учебный проект · React + TypeScript + MUI · Node.js + Express · REST API
            </Typography>
          </Paper>
        </Box>
      </Container>

      <RequestFormDialog
        open={formOpen}
        request={editingRequest}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveRequest}
      />

      <ConfirmDeleteDialog
        request={deleteTarget}
        deleting={deleting}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void handleDeleteRequest()}
      />

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={4000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity={notice?.severity ?? 'success'}
          variant="filled"
          onClose={() => setNotice(null)}
          sx={{ width: '100%' }}
        >
          {notice?.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default App;
```

---

## 8. Как запускается проект

| Команда | Что делает |
| --- | --- |
| `npm install` | устанавливает зависимости обоих workspace-пакетов |
| `npm run dev` | запускает API (`tsx watch src/index.ts`, порт 4000) и Vite (порт 5173) параллельно |
| `npm test` | запускает 12 unit-тестов Vitest |
| `npm run typecheck` | проверяет типы сервера и клиента |
| `npm run build` | компилирует сервер в `server/dist` и собирает клиент в `client/dist` |
| `npm start` | запускает собранный сервер, который раздаёт API и фронтенд на порту 4000 |

При первом запуске сервер не находит `server/data/requests.json` и создаёт его из демо-данных. При следующих запусках читает существующий файл.

---

## 9. Вопросы на собеседовании по этому проекту

**1. Почему фильтрация и сортировка происходят на клиенте?**
Заявок в справочнике немного, поэтому клиентская фильтрация через `useMemo` даёт мгновенный отклик и не нагружает сервер. Если данных станет много, фильтры, сортировку и пагинацию переносят на сервер (query-параметры + `LIMIT/OFFSET`).

**2. Зачем валидировать данные на сервере, если уже есть проверка в форме?**
Клиентский код выполняется у пользователя, его можно обойти (например, отправить запрос через Postman или curl). Сервер – последняя граница, поэтому он проверяет всё заново через Zod.

**3. Что такое controlled-компоненты?**
Поля формы, значение которых управляется состоянием React (`value={values.title}` + `onChange`). Единственный источник правды – состояние, поэтому легко валидировать, сбрасывать и заполнять форму.

**4. Зачем нужны `useMemo` и `useCallback`?**
`useMemo` кэширует результат вычисления между рендерами, пока не изменились зависимости (фильтрация, статистика, срез страницы). `useCallback` сохраняет ссылку на функцию, чтобы `useEffect` с `loadRequests` в зависимостях не запускался на каждом рендере. Это оптимизации; на маленьких данных они не критичны, но здесь делают код предсказуемым.

**5. Почему `sortRequests` копирует массив?**
Массивы и объекты в JS передаются по ссылке. `sort()` мутирует исходный массив, а состояние React менять напрямую нельзя. Копия через `[...requests]` сохраняет исходные данные и гарантирует, что React увидит новое значение при необходимости.

**6. Почему в таблице `key={request.id}`, а не индекс?**
`id` стабилен для конкретной заявки. Индекс меняется при сортировке, фильтрации и удалении, и React может перепутать строки или неправильно обновить DOM.

**7. Как работает `useEffect` с зависимостями?**
Эффект запускается после рендера, если хотя бы одна зависимость изменилась. Пустой массив зависимостей – один раз после монтирования. В `App` эффект загрузки зависит от `loadRequests`, а эффект сброса страницы – от `filters`, `sort`, `rowsPerPage`.

**8. Что такое REST API?**
Архитектурный стиль, где ресурсы адресуются URL (`/api/requests`), а действие определяется HTTP-методом: `GET` – чтение, `POST` – создание, `PATCH` – частичное изменение, `DELETE` – удаление. Ответы имеют понятные HTTP-статусы: `200`, `201`, `204`, `400`, `404`, `500`.

**9. Зачем в dev-режиме прокси Vite?**
Фронтенд на 5173 и API на 4000 – разные origin. Прокси перенаправляет `/api` на сервер, поэтому браузер считает запросы same-origin и не требует настройки CORS. `cors()` на сервере всё равно оставлен, чтобы можно было обращаться к API напрямую.

**10. Почему JSON-файл – не полноценная база данных?**
Нет транзакций, индексов, конкурентного доступа и нормальной выборки. При одновременной записи двух запросов возможна потеря данных. Для учебного проекта это осознанное упрощение; в реальном приложении используют PostgreSQL и ORM. Благодаря классу `RequestStore` заменить хранилище можно в одном месте.

**11. Что произойдёт, если удалить заявку, которая уже удалена?**
`store.remove` вернёт `false`, сервер ответит `404 { message: 'Заявка не найдена' }`, а клиент покажет ошибку в снекбаре.

**12. Как добавить новую категорию, например «Маркетинг»?**
Добавить значение в массив `CATEGORIES` на сервере и клиенте, добавить подпись в `CATEGORY_LABELS` в `client/src/constants.ts`. TypeScript сам проверит, что все `Record` заполнены, а Zod на сервере начнёт принимать новое значение.

**13. Почему тесты написаны только на утилиты, а не на компоненты?**
Утилиты – чистые функции: один вход – один выход, тестировать их быстро и надёжно. Для компонентов имело бы смысл добавить тесты через Vitest + Testing Library, а для полных сценариев – e2e-тесты Playwright. Сейчас сценарии проверены вручную и через API.

**14. Что можно улучшить в проекте?**
Заменить JSON на PostgreSQL + TypeORM/Prisma, добавить авторизацию и роли, перенести фильтрацию на сервер, добавить e2e-тесты, код-сплиттинг MUI, Docker и CI.

---

## 10. Куда смотреть дальше

- `README.md` – запуск, API, описание возможностей и план улучшений.
- `client/src/App.tsx` – начни отсюда, если хочешь проследить поток данных.
- `server/src/app.ts` – все маршруты API в одном месте.
- `client/src/utils/requestFilters.test.ts` – примеры того, как проверять логику без запуска браузера.
