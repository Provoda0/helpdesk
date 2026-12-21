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
