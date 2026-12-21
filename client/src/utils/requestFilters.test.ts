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
