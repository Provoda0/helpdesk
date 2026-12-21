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
        // Повреждённый файл не должен ронять сервер — пересоздадим демо-данные.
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
