import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, concat, of } from 'rxjs';
import { catchError, map, toArray } from 'rxjs/operators';
import { formatearPrecio, precioConDescuento } from '../../services/precio';
import { PanelService, ProductoGuardar, ProductoPanel, fechaCorta, crearAviso } from '../../services/panel';
import { carpetaDeFotos, referenciaProducto } from '../../services/producto';

interface Formulario {
  nombre: string;
  referencia: string;
  descripcion: string;
  precio: string;
  descuento: string;
  categoria: string;
  subcategoria: string;
  modelo: string;
  detalle: string;
  destacada: boolean;
  visible: boolean;
  imagenes: string[];
  portada: string;
}

// Una fila de la tabla de talles, guarda cómo estaba al cargar para saber si hay que actualizarla
interface FilaTalle {
  id?: number;                                  // sin id es un talle nuevo
  talle: string;
  stock: number;
  original?: { talle: string; stock: number };
  eliminar?: boolean;                           // marcado para borrar al guardar
}

const VACIO: Formulario = {
  nombre: '', referencia: '', descripcion: '', precio: '', descuento: '', categoria: '', subcategoria: '', modelo: '', detalle: '',
  destacada: false, visible: true, imagenes: [], portada: ''
};

// Pasa lo que escribe el admin a un nombre válido de carpeta, 'Camisa Lisa' queda 'camisa-lisa'
function aNombreDeCarpeta(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // saca las tildes
    .replace(/\s+/g, '-')                               // espacios a guiones
    .replace(/[^a-z0-9_-]/g, '')                        // saca lo que no sea letra, número o guion
    .replace(/-{2,}/g, '-');                            // guiones repetidos a uno
}

// La misma regla que NOMBRE_CARPETA del backend, solo minúsculas, números y guiones
const NOMBRE_CARPETA = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
@Component({
  selector: 'app-panel-producto-detalle',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-producto-detalle.html',
  styleUrl: './panel-producto-detalle.scss'
})
export class PanelProductoDetalleComponent implements OnInit {
  private panel = inject(PanelService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly precio = formatearPrecio;
  readonly fechaCorta = fechaCorta;

  readonly id = signal<number | null>(null);
  readonly producto = signal<ProductoPanel | null>(null);
  readonly referenciaPorDefecto = computed(() =>
    referenciaProducto({ id: this.id() ?? undefined, modelo: this.form().modelo || 'modelo' }));
  readonly cargando = signal(true);
  readonly noEncontrado = signal(false);
  readonly editando = signal(false);

  readonly form = signal<Formulario>({ ...VACIO });
  readonly talles = signal<FilaTalle[]>([]);
  readonly archivosCarpeta = signal<string[]>([]);
  readonly cargandoCarpeta = signal(false);
  readonly subiendo = signal(0);

  readonly guardando = signal(false);
  readonly error = signal('');
  readonly aviso = crearAviso();
  readonly productoVendido = signal(false);

  readonly esNuevo = computed(() => this.id() === null);

  readonly carpetaValida = computed(() => {
    const f = this.form();
    return NOMBRE_CARPETA.test(f.categoria) && NOMBRE_CARPETA.test(f.modelo) && (f.detalle === '' || NOMBRE_CARPETA.test(f.detalle));
  });

  readonly carpeta = computed(() => carpetaDeFotos(this.form()));

  readonly carpetaCambio = computed(() => {
    const p = this.producto();
    if (!p || this.esNuevo()) return false;
    const f = this.form();
    return f.categoria !== p.categoria || f.modelo !== p.modelo || f.detalle !== (p.detalle ?? '');
  });

  readonly disponibles = computed(() => this.archivosCarpeta().filter(a => !this.form().imagenes.includes(a)));

  readonly descuentoNormalizado = computed(() => {
    const d = this.form().descuento.replace(/\s/g, '');
    return /^\d+$/.test(d) ? '-' + d : d;
  });

  readonly precioFinal = computed(() => precioConDescuento(Number(this.form().precio) || 0, this.descuentoNormalizado()));

  readonly stockTotal = computed(() => this.talles().filter(t => !t.eliminar).reduce((s, t) => s + (Number(t.stock) || 0), 0));

  readonly problema = computed<string | null>(() => {
    const f = this.form();
    if (f.nombre.trim().length < 2) return 'Falta el nombre.';
    const precio = Number(f.precio);
    if (!f.precio || isNaN(precio) || precio <= 0) return 'El precio tiene que ser mayor a 0.';
    const d = this.descuentoNormalizado();
    if (d && !/^\d{1,2}%$/.test(d) && !/^-\d+$/.test(d)) return 'El descuento va como porcentaje (15%) o monto fijo (10000).';
    if (/^-\d+$/.test(d) && Math.abs(Number(d)) >= precio) return 'El descuento no puede ser mayor al precio.';
    if (!NOMBRE_CARPETA.test(f.categoria)) return 'Falta la categoría.';
    if (f.subcategoria && !NOMBRE_CARPETA.test(f.subcategoria)) return 'La subcategoría solo admite minúsculas, números y guiones.';
    if (!NOMBRE_CARPETA.test(f.modelo)) return 'Falta el modelo.';
    if (f.detalle && !NOMBRE_CARPETA.test(f.detalle)) return 'El detalle solo admite minúsculas, números y guiones.';
    const activos = this.talles().filter(t => !t.eliminar);
    if (!activos.length) return 'Agregá al menos un talle (si no tiene, "Único").';
    const nombres = activos.map(t => t.talle.trim().toLowerCase());
    if (nombres.some(n => !n)) return 'Hay un talle sin nombre.';
    if (new Set(nombres).size !== nombres.length) return 'Hay talles repetidos.';
    if (activos.some(t => !Number.isInteger(Number(t.stock)) || Number(t.stock) < 0)) return 'El stock tiene que ser un número entero, 0 o más.';
    return null;
  });

  ngOnInit(): void {
    const avisoNavegacion = history.state?.aviso;
    if (typeof avisoNavegacion === 'string') this.aviso.set({ texto: avisoNavegacion });

    this.route.paramMap.subscribe(params => {
      const id = Number(params.get('id'));
      if (!id) {
        this.id.set(null);
        this.form.set({ ...VACIO });
        this.talles.set([{ talle: 'Único', stock: 0 }]);
        this.editando.set(true);
        this.cargando.set(false);
        return;
      }
      this.id.set(id);
      this.cargar(id);
    });
  }

  private cargar(id: number, alTerminar?: () => void): void {
    this.panel.producto(id).subscribe({
      next: p => {
        this.producto.set(p);
        this.llenarFormulario(p);
        this.cargando.set(false);
        alTerminar?.();
      },
      error: () => {
        this.cargando.set(false);
        this.noEncontrado.set(true);
      }
    });
  }

  private llenarFormulario(p: ProductoPanel): void {
    this.form.set({
      nombre: p.nombre,
      referencia: p.referencia ?? '',
      descripcion: p.descripcion ?? '',
      precio: String(p.precio),
      descuento: (p.descuento ?? '').replace(/^-/, ''),
      categoria: p.categoria,
      subcategoria: p.subcategoria,
      modelo: p.modelo,
      detalle: p.detalle ?? '',
      destacada: !!p.variante_destacada,
      visible: p.visible,
      imagenes: [...(p.imagenes ?? [])],
      portada: p.imagen_portada
    });
    this.talles.set((p.variaciones_stock ?? []).map(v => ({
      id: v.id, talle: v.talle, stock: v.stock, original: { talle: v.talle, stock: v.stock }
    })));
  }

  cambiar<K extends keyof Formulario>(campo: K, valor: Formulario[K]): void {
    this.form.update(f => ({ ...f, [campo]: valor }));
  }

  cambiarCarpeta(campo: 'categoria' | 'subcategoria' | 'modelo' | 'detalle', valor: string): void {
    this.cambiar(campo, aNombreDeCarpeta(valor));
  }

  editar(): void {
    this.aviso.set(null);
    this.error.set('');
    this.editando.set(true);
    this.cargarCarpeta();
  }

  descartar(): void {
    if (this.esNuevo()) {
      this.router.navigate(['/panel/productos']);
      return;
    }
    const p = this.producto();
    if (p) this.llenarFormulario(p);
    this.error.set('');
    this.editando.set(false);
  }

  url(archivo: string): string {
    return `${this.carpeta()}/${archivo}`;
  }

  cargarCarpeta(): void {
    if (!this.carpetaValida()) {
      this.archivosCarpeta.set([]);
      return;
    }
    const f = this.form();
    this.cargandoCarpeta.set(true);
    this.panel.imagenesCarpeta(f.categoria, f.modelo, f.detalle).subscribe({
      next: r => { this.archivosCarpeta.set(r.archivos); this.cargandoCarpeta.set(false); },
      error: () => { this.archivosCarpeta.set([]); this.cargandoCarpeta.set(false); }
    });
  }

  agregarFoto(archivo: string): void {
    this.form.update(f => ({
      ...f,
      imagenes: [...f.imagenes, archivo],
      portada: f.portada && f.imagenes.includes(f.portada) ? f.portada : archivo
    }));
  }

  quitarFoto(archivo: string): void {
    this.form.update(f => {
      const imagenes = f.imagenes.filter(a => a !== archivo);
      return { ...f, imagenes, portada: f.portada === archivo ? (imagenes[0] ?? '') : f.portada };
    });
  }

  moverFoto(indice: number, delta: number): void {
    this.form.update(f => {
      const imagenes = [...f.imagenes];
      const destino = indice + delta;
      if (destino < 0 || destino >= imagenes.length) return f;
      [imagenes[indice], imagenes[destino]] = [imagenes[destino], imagenes[indice]];
      return { ...f, imagenes };
    });
  }

  hacerPortada(archivo: string): void {
    this.cambiar('portada', archivo);
  }

  subir(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = '';
    this.subirArchivos(archivos);
  }

  private subirArchivos(archivos: File[]): void {
    if (!archivos.length || !this.carpetaValida() || this.subiendo()) return;

    const f = this.form();
    this.subiendo.set(archivos.length);
    // De a una: el backend numera cada foto con el siguiente libre
    concat(...archivos.map(a => this.panel.subirImagenProducto(a, f.categoria, f.modelo, f.detalle).pipe(
      catchError(err => {
        this.error.set(err?.error?.message || `No se pudo subir ${a.name}.`);
        return of(null);
      })
    ))).subscribe({
      next: r => {
        this.subiendo.update(n => n - 1);
        if (r) {
          this.archivosCarpeta.update(lista => [...lista, r.archivo]);
          this.agregarFoto(r.archivo);
        }
      },
      complete: () => this.subiendo.set(0)
    });
  }

  sinFoto(evento: Event): void {
    (evento.target as HTMLImageElement).classList.add('rota');
  }

  agregarTalle(): void {
    this.talles.update(t => [...t, { talle: '', stock: 0 }]);
  }

  cambiarTalle(indice: number, cambios: Partial<FilaTalle>): void {
    this.talles.update(t => t.map((fila, i) => (i === indice ? { ...fila, ...cambios } : fila)));
  }

  quitarTalle(indice: number): void {
    const fila = this.talles()[indice];
    if (fila.id) this.cambiarTalle(indice, { eliminar: !fila.eliminar });
    else this.talles.update(t => t.filter((_, i) => i !== indice));
  }

  private datos(): ProductoGuardar {
    const f = this.form();
    return {
      nombre: f.nombre.trim(),
      referencia: f.referencia.trim(),
      descripcion: f.descripcion.trim(),
      precio: Number(f.precio),
      descuento: this.descuentoNormalizado(),
      categoria: f.categoria,
      subcategoria: f.subcategoria,
      modelo: f.modelo,
      detalle: f.detalle,
      variante_destacada: f.destacada,
      visible: f.visible,
      imagenes: f.imagenes,
      imagen_portada: f.portada || f.imagenes[0] || '1.png'
    };
  }

  guardar(): void {
    const problema = this.problema();
    if (problema) {
      this.error.set(problema);
      return;
    }
    this.error.set('');
    this.guardando.set(true);
    const datos = this.datos();

    if (this.esNuevo()) {
      const variaciones = this.talles().map(t => ({ talle: t.talle.trim(), stock: Number(t.stock) }));
      this.panel.crearProducto({ ...datos, variaciones_stock: variaciones }).subscribe({
        next: r => {
          this.guardando.set(false);
          this.editando.set(false);
          // Otra ruta, otro componente: el aviso viaja en el estado de la navegación
          this.router.navigate(['/panel/productos', r.id], { replaceUrl: true, state: { aviso: 'Producto creado.' } });
        },
        error: err => this.fallar(err)
      });
      return;
    }

    const id = this.id()!;
    this.panel.actualizarProducto(id, datos).subscribe({
      next: () => this.guardarTalles(id),
      error: err => this.fallar(err)
    });
  }

  // Después de guardar el producto, guarda cada talle que cambió, de a uno
  // Cada operación termina en null si salió bien o en el texto del error, así un talle que falla no frena a los demás
  private guardarTalles(productoId: number): void {
    const operaciones: Observable<string | null>[] = [];

    for (const fila of this.talles()) {
      const nombre = fila.talle.trim();
      const stock = Number(fila.stock);
      const cambio = nombre !== fila.original?.talle || stock !== fila.original?.stock;

      if (fila.id && fila.eliminar) {
        operaciones.push(this.resultado(this.panel.eliminarTalle(fila.id), `No se pudo borrar el talle ${fila.talle}.`));
      } else if (fila.id && cambio) {
        operaciones.push(this.resultado(this.panel.actualizarTalle(fila.id, nombre, stock), `No se pudo actualizar el talle ${fila.talle}.`));
      } else if (!fila.id) {
        operaciones.push(this.resultado(this.panel.crearTalle(productoId, nombre, stock), `No se pudo agregar el talle ${fila.talle}.`));
      }
    }

    // concat las ejecuta en orden, toArray junta los resultados en una lista cuando terminan todas
    let todas: Observable<(string | null)[]> = of([]);
    if (operaciones.length > 0) todas = concat(...operaciones).pipe(toArray());

    todas.subscribe(resultados => {
      const errores = resultados.filter((r): r is string => r !== null);
      this.cargar(productoId, () => {
        this.guardando.set(false);
        if (errores.length) {
          this.error.set(errores.join(' '));
          this.editando.set(true);
          this.cargarCarpeta();
        } else {
          this.editando.set(false);
          this.aviso.set({ texto: 'Cambios guardados.' });
        }
      });
    });
  }

  // Convierte un pedido al backend en null si salió bien, o en el mensaje de error si falló
  private resultado(pedido: Observable<unknown>, mensajePorDefecto: string): Observable<string | null> {
    return pedido.pipe(
      map(() => null),
      catchError((err: HttpErrorResponse) => of(err?.error?.message || mensajePorDefecto))
    );
  }

  private fallar(err: HttpErrorResponse): void {
    this.guardando.set(false);
    this.error.set(err?.error?.message || 'No se pudo guardar.');
  }

  eliminar(): void {
    const p = this.producto();
    if (!p || !confirm(`¿Eliminar "${p.nombre}"? No se puede deshacer.`)) return;
    this.panel.eliminarProducto(p.id).subscribe({
      next: () => this.router.navigate(['/panel/productos']),
      error: err => {
        if (err?.status === 409) this.productoVendido.set(true);
        this.error.set(err?.error?.message || 'No se pudo eliminar.');
      }
    });
  }

  cambiarVisibilidad(visible: boolean): void {
    const p = this.producto();
    if (!p) return;
    this.panel.actualizarProducto(p.id, { visible }).subscribe({
      next: () => {
        this.productoVendido.set(false);
        this.error.set('');
        this.aviso.set({ texto: visible ? 'El producto volvió a la tienda.' : 'Producto oculto: ya no aparece en la tienda.' });
        this.cargar(p.id);
      },
      error: err => this.error.set(err?.error?.message || 'No se pudo cambiar.')
    });
  }
}
