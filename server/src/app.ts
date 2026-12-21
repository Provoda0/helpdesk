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
