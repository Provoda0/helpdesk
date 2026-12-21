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
    description: 'Проверила кабель питания и HDMI — индикатор на мониторе не горит. Нужна замена или диагностика.',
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
