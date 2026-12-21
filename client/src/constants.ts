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
