import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Producto, ProductoService } from './producto';
import { precioConDescuento } from './precio';

export interface ItemCarrito {
  stockId: number;          // productos_stock.id (producto + talle)
  productoId: number;
  nombre: string;
  talle: string;
  precio: number;
  precioOriginal: number;
  imagen: string;
  cantidad: number;
  stockMax: number;
}

// El carrito vive en el localStorage del navegador, así no se pierde al recargar
// Los precios de acá son para mostrar, el backend recalcula el total al crear el pedido
@Injectable({
  providedIn: 'root'
})
export class CarritoService {
  private productoService = inject(ProductoService);
  private readonly CLAVE = 'sg_carrito';

  private readonly _items = signal<ItemCarrito[]>(this.leer());
  readonly items = this._items.asReadonly();

  // Se recalculan solos cada vez que cambian los items
  readonly cantidadTotal = computed(() => {
    let total = 0;
    for (const item of this._items()) total += item.cantidad;
    return total;
  });
  readonly subtotal = computed(() => {
    let total = 0;
    for (const item of this._items()) total += item.precio * item.cantidad;
    return total;
  });
  readonly ahorro = computed(() => {
    let total = 0;
    for (const item of this._items()) total += (item.precioOriginal - item.precio) * item.cantidad;
    return total;
  });

  readonly panelAbierto = signal(false);

  constructor() {
    // Cada vez que cambian los items se guardan en el localStorage
    effect(() => this.guardar(this._items()));

    // Sincroniza entre pestañas
    window.addEventListener('storage', evento => {
      if (evento.key === this.CLAVE) this._items.set(this.leer());
    });
  }

  // Agrega unidades sin pasarse del stock, y devuelve cuántas pudo agregar
  agregar(item: Omit<ItemCarrito, 'cantidad'>, cantidad: number): number {
    const existente = this._items().find(i => i.stockId === item.stockId);
    const yaEnCarrito = existente?.cantidad ?? 0;
    const lugarLibre = item.stockMax - yaEnCarrito;
    const agregar = Math.max(0, Math.min(cantidad, lugarLibre));
    if (agregar === 0) return 0;

    if (existente) {
      this._items.update(lista => lista.map(i =>
        i.stockId === item.stockId ? { ...i, ...item, cantidad: i.cantidad + agregar } : i
      ));
    } else {
      this._items.update(lista => [...lista, { ...item, cantidad: agregar }]);
    }
    return agregar;
  }

  cambiarCantidad(stockId: number, cantidad: number): void {
    if (cantidad < 1) {
      this.quitar(stockId);
      return;
    }
    this._items.update(lista => lista.map(i =>
      i.stockId === stockId ? { ...i, cantidad: Math.min(cantidad, i.stockMax) } : i
    ));
  }

  quitar(stockId: number): void {
    this._items.update(lista => lista.filter(i => i.stockId !== stockId));
  }

  vaciar(): void {
    this._items.set([]);
  }

  // Lo que espera POST /pedidos, un id de talle por unidad, 2 del talle 9 y 1 del 14 queda '9####9####14'
  detallesParaPedido(): string {
    const ids: number[] = [];
    for (const item of this._items()) {
      for (let i = 0; i < item.cantidad; i++) ids.push(item.stockId);
    }
    return ids.join('####');
  }

  // Vuelve a pedir los productos del carrito, porque el precio o el stock pudieron cambiar desde que se agregaron
  // Corrige el carrito y devuelve los avisos para mostrarle al usuario
  revalidar(): Observable<string[]> {
    const items = this._items();
    const ids = [...new Set(items.map(i => i.productoId))];
    if (!ids.length) return of([]);

    // Un pedido por producto, si alguno falla queda en null, forkJoin espera a que terminen todos
    const pedidos = ids.map(id =>
      this.productoService.obtener(id).pipe(catchError(() => of(null as Producto | null)))
    );

    return forkJoin(pedidos).pipe(
      map(productos => {
        const porId = new Map<number, Producto>();
        productos.forEach(p => { if (p) porId.set(Number(p.id), p); });

        const avisos: string[] = [];
        const actualizados: ItemCarrito[] = [];

        for (const item of items) {
          const producto = porId.get(item.productoId);
          const variante = producto?.variaciones_stock?.find(v => Number(v.id) === item.stockId);
          const etiqueta = item.talle && item.talle !== 'Único' ? `${item.nombre} (talle ${item.talle})` : item.nombre;

          if (!producto || !variante) {
            avisos.push(`${etiqueta} ya no está disponible y lo sacamos del carrito.`);
            continue;
          }

          const stock = Number(variante.stock);
          if (stock < 1) {
            avisos.push(`${etiqueta} se quedó sin stock y lo sacamos del carrito.`);
            continue;
          }

          const precio = precioConDescuento(producto.precio, producto.descuento);
          if (precio !== item.precio) {
            avisos.push(`El precio de ${item.nombre} cambió.`);
          }

          let cantidad = item.cantidad;
          if (cantidad > stock) {
            avisos.push(`Solo quedan ${stock} de ${etiqueta}: ajustamos la cantidad.`);
            cantidad = stock;
          }

          actualizados.push({
            ...item,
            nombre: producto.nombre,
            precio,
            precioOriginal: Number(producto.precio),
            stockMax: stock,
            cantidad
          });
        }

        this._items.set(actualizados);
        return avisos;
      })
    );
  }

  private leer(): ItemCarrito[] {
    try {
      const crudo = localStorage.getItem(this.CLAVE);
      const lista = crudo ? JSON.parse(crudo) : [];
      return Array.isArray(lista)
        ? lista.filter(i => Number(i?.stockId) > 0 && Number(i?.cantidad) > 0)
        : [];
    } catch {
      return [];
    }
  }

  private guardar(items: ItemCarrito[]): void {
    try {
      localStorage.setItem(this.CLAVE, JSON.stringify(items));
    } catch {
      // Modo privado o almacenamiento lleno: sigue en memoria
    }
  }
}
