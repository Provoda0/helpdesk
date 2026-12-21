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
