import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from './api';
import { precioConDescuento, tieneDescuento } from './precio';

// Un talle de un producto con su stock, es una fila de productos_stock
export interface TalleStock {
  id?: number;
  producto_id?: number;
  talle: string;
  stock: number;
}

export interface Producto {
  id: number;
  nombre: string;
  referencia?: string | null;
  descripcion: string;
  precio: number;
  descuento?: string | null;
  categoria: string;
  subcategoria: string;
  modelo: string;
  detalle: string;
  variante_destacada?: boolean;
  visible?: boolean;
  imagen_portada: string;
  imagenes?: string[];
  variaciones_stock?: TalleStock[];

  // Solo en las tarjetas que agrupan los colores de un modelo, los calcula agruparPorModelo
  _cantidadVariantes?: number;
  _precioDesde?: number;
  _precioDesdeOriginal?: number;
  _tieneDescuentoDesde?: boolean;
}

// Un producto está agotado si ningún talle tiene stock, sin talles cargados se considera disponible
export function tieneStock(producto: Producto): boolean {
  const talles = producto.variaciones_stock ?? [];
  if (talles.length === 0) return true;
  return talles.some(t => t.stock > 0);
}

// Carpeta de las fotos del producto, como assets/images/productos/camisas/lisa/blanca
export function carpetaDeFotos(producto: { categoria: string; modelo: string; detalle?: string | null }): string {
  let carpeta = `assets/images/productos/${producto.categoria}/${producto.modelo}`;
  if (producto.detalle) carpeta += `/${producto.detalle}`;
  return carpeta;
}

export function fotoPortada(producto: Producto): string {
  return `${carpetaDeFotos(producto)}/${producto.imagen_portada}`;
}

// Código que se muestra en la ficha, el que cargó el admin o uno armado como 'SG-10 // LISA'
export function referenciaProducto(producto: { id?: number; modelo: string; referencia?: string | null }): string {
  const cargada = producto.referencia?.trim();
  if (cargada) return cargada;
  return `SG-${producto.id ?? '?'} // ${producto.modelo.toUpperCase()}`;
}

@Injectable({
  providedIn: 'root'
})
export class ProductoService {
  private http = inject(HttpClient);
  private api = `${API_URL}/productos`;

  listar(): Observable<Producto[]> {
    return this.http.get<Producto[]>(this.api);
  }

  obtener(id: number): Observable<Producto> {
    return this.http.get<Producto>(`${this.api}/${id}`);
  }

  // Junta los colores de un mismo modelo en una sola tarjeta, como 'Botineta Chelsea' con suela, choco y negro
  // La tarjeta muestra la variante marcada como destacada, o la primera, y el precio más bajo del grupo
  agruparPorModelo(productos: Producto[]): Producto[] {
    const grupos = new Map<string, Producto[]>();
    for (const producto of productos) {
      const clave = `${producto.categoria}|${producto.modelo}`.toLowerCase();
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave)!.push(producto);
    }

    const tarjetas: Producto[] = [];
    for (const grupo of grupos.values()) {
      const variantes = [...grupo].sort((a, b) => a.id - b.id);
      const destacada = variantes.find(v => v.variante_destacada) ?? variantes[0];
      const tarjeta: Producto = { ...destacada, _cantidadVariantes: variantes.length };

      if (variantes.length > 1) {
        // El nombre pasa a ser el del modelo, sin el color, como 'Botineta Chelsea'
        const palabras = [tarjeta.subcategoria, tarjeta.modelo].filter(p => p && p.trim() !== '');
        const nombre = palabras.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
        if (nombre) tarjeta.nombre = nombre;

        // 'Desde' el precio más barato del grupo
        const precios = variantes.map(v => precioConDescuento(v.precio, v.descuento));
        const precioMinimo = Math.min(...precios);
        const masBarata = variantes[precios.indexOf(precioMinimo)];
        tarjeta._precioDesde = precioMinimo;
        tarjeta._precioDesdeOriginal = Number(masBarata.precio);
        tarjeta._tieneDescuentoDesde = tieneDescuento(masBarata.descuento);
      }

      tarjetas.push(tarjeta);
    }
    return tarjetas;
  }
}
