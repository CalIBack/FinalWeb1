// El descuento se guarda como texto, un porcentaje como '15%' o un monto fijo como '-10000'
// Es la misma cuenta que hace postPedidos en el backend, si cambia acá tiene que cambiar allá

export function tieneDescuento(descuento: string | null | undefined): boolean {
  return !!descuento && descuento.trim() !== '';
}

export function precioConDescuento(precio: number | string, descuento?: string | null): number {
  const base = Number(precio) || 0;
  if (!tieneDescuento(descuento)) return base;
  const texto = descuento!.trim();

  if (texto.endsWith('%')) {
    const porcentaje = Math.abs(parseFloat(texto));   // de '15%' queda 15
    if (isNaN(porcentaje)) return base;
    const final = base - base * porcentaje / 100;
    return Math.round(final * 100) / 100;              // redondea a centavos, como el backend
  }

  const monto = Math.abs(parseFloat(texto));
  if (isNaN(monto)) return base;
  return Math.max(0, base - monto);
}

// Lo que dice la etiqueta de la tarjeta, '-15%' o '-$10.000'
export function etiquetaDescuento(descuento: string | null | undefined): string {
  if (!tieneDescuento(descuento)) return '';
  const texto = descuento!.trim();
  const numero = Math.abs(parseFloat(texto));
  if (isNaN(numero)) return texto;

  if (texto.endsWith('%')) return `-${numero}%`;
  return `-$${numero.toLocaleString('es-AR')}`;
}

// 59500 queda '$59.500'
export function formatearPrecio(valor: number): string {
  return '$' + Math.round(valor).toLocaleString('es-AR');
}
