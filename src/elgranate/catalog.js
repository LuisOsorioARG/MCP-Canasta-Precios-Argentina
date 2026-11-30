export const PRODUCTOS_EL_GRANATE = Object.freeze([
  {
    id: 'alpino-repostero-semiamargo-1kg',
    nombre: 'Alpino Repostero Alta Fluidez Semiamargo 1 Kg',
    url: 'https://www.distribuidoraelgranate.com.ar/shop/1098-alpino-repostero-alta-fluidez-semiamargo-1-kg-4132?category=1',
  },
  {
    id: 'confites-frutales-lentejas-1kg',
    nombre: 'Confites Frutales Lentejas Chicas por 1 Kg',
    url: 'https://www.distribuidoraelgranate.com.ar/shop/1524-confites-frutales-lentejas-chicas-por-1-kg-4546',
  },
]);

export function obtenerProductoConfigurado(id) {
  return PRODUCTOS_EL_GRANATE.find((producto) => producto.id === id) ?? null;
}
