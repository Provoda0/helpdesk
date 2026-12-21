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
