import { createApp } from './app.js';
import { RequestStore } from './store.js';

const port = Number(process.env.PORT ?? 4000);
const store = new RequestStore(process.env.DATA_FILE);
const app = createApp(store);

app.listen(port, () => {
  console.log(`API сервер запущен: http://localhost:${port}`);
  console.log(`Проверка: http://localhost:${port}/api/health`);
});
