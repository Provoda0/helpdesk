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
