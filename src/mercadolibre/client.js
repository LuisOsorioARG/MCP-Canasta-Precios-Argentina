import axios from 'axios';

const BASE_URL = 'https://api.mercadolibre.com';
const DEFAULT_TIMEOUT_MS = 10_000;

export class MercadoLibreConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MercadoLibreConfigurationError';
  }
}

/** Cliente de la API pública de Mercado Libre. */
export class MercadoLibreClient {
  constructor(http = axios.create({
    baseURL: BASE_URL,
    timeout: DEFAULT_TIMEOUT_MS,
    headers: { Accept: 'application/json' },
  }), accessToken = process.env.MELI_ACCESS_TOKEN) {
    this.http = http;
    this.accessToken = accessToken?.trim();
  }

  async buscarPublicaciones({ consulta, limite }) {
    if (!this.accessToken) {
      throw new MercadoLibreConfigurationError('Falta configurar MELI_ACCESS_TOKEN.');
    }

    const response = await this.http.get('/sites/MLA/search', {
      params: { q: consulta, limit: limite },
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    return response.data;
  }
}
