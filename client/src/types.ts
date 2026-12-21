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
