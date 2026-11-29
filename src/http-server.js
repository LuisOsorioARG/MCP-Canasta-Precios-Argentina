import 'dotenv/config';
import { crearApp } from './http/app.js';

const port = Number(process.env.PORT ?? 3000);
const app = crearApp();

app.listen(port, () => {
  console.error(`API de precios disponible en http://localhost:${port}`);
  console.error(`Swagger UI disponible en http://localhost:${port}/docs`);
});
