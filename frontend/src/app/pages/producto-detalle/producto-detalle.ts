import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Producto, ProductoService, TalleStock, carpetaDeFotos, fotoPortada, referenciaProducto } from '../../services/producto';
import { CarritoService } from '../../services/carrito';
import { etiquetaDescuento, formatearPrecio, precioConDescuento, tieneDescuento } from '../../services/precio';
import { tituloPagina } from '../../services/titulo';
import { Aparecer } from '../../shared/aparecer';

// La ficha de un producto, con sus fotos, los otros colores del modelo, el talle y la cantidad para agregar al carrito
@Component({
  selector: 'app-producto-detalle',
  standalone: true,
  imports: [RouterLink, TitleCasePipe, Aparecer],
  templateUrl: './producto-detalle.html',
  styleUrl: './producto-detalle.scss'
})
export class ProductoDetalleComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private productoService = inject(ProductoService);
  private carrito = inject(CarritoService);
  private title = inject(Title);

  readonly precio = formatearPrecio;
  readonly referencia = referenciaProducto;
  readonly fotoPortada = fotoPortada;

  readonly producto = signal<Producto | null>(null);
  readonly cargando = signal(true);
  readonly error = signal('');

  readonly otrosColores = signal<Producto[]>([]);   // el mismo modelo en otros colores, para los cuadraditos
  readonly fotoActiva = signal(0);                  // posición de la foto grande en la lista
  readonly talleElegido = signal<TalleStock | null>(null);
  readonly cantidad = signal(1);
  readonly mensajeCarrito = signal('');

  // Fotos
  readonly fotos = computed(() => {
    const p = this.producto();
    if (!p) return [];
    if (p.imagenes && p.imagenes.length > 0) return p.imagenes;
    return [p.imagen_portada];
  });
  readonly fotoGrande = computed(() => {
    const nombre = this.fotos()[this.fotoActiva()];
    if (!nombre) return '';
    return this.urlDeFoto(nombre);
  });

  // Precio
  readonly tieneDescuento = computed(() => tieneDescuento(this.producto()?.descuento));
  readonly etiqueta = computed(() => etiquetaDescuento(this.producto()?.descuento));
  readonly precioFinal = computed(() => {
    const p = this.producto();
    if (!p) return 0;
    return precioConDescuento(p.precio, p.descuento);
  });

  // Talles y stock
  readonly talles = computed(() => this.producto()?.variaciones_stock ?? []);
  readonly hayStock = computed(() => this.talles().some(t => t.stock > 0));

  // Un producto con un único talle llamado 'Único' no muestra el selector
  readonly mostrarTalles = computed(() => {
    const talles = this.talles();
    if (talles.length > 1) return true;
    return talles.length === 1 && talles[0].talle.toLowerCase() !== 'único';
  });

  // El stock del talle elegido, o del único talle si hay uno solo
  readonly stockDisponible = computed(() => {
    const elegido = this.talleElegido();
    if (elegido) return elegido.stock;
    if (this.talles().length === 1) return this.talles()[0].stock;
    return 0;
  });

  readonly puedeComprar = computed(() =>
    this.stockDisponible() > 0 && this.cantidad() <= this.stockDisponible()
  );

  ngOnInit(): void {
    // Al tocar otro color se navega a otro id con el mismo componente, por eso se escucha cada cambio de URL
    this.route.paramMap.subscribe(params => {
      const id = Number(params.get('id'));
      if (!id) {
        this.error.set('Producto no encontrado.');
        this.cargando.set(false);
        return;
      }
      this.cargar(id);
    });
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.error.set('');
    this.fotoActiva.set(0);
    this.talleElegido.set(null);
    this.cantidad.set(1);
    this.mensajeCarrito.set('');
    this.otrosColores.set([]);

    this.productoService.obtener(id).subscribe({
      next: producto => {
        this.producto.set(producto);
        this.title.setTitle(tituloPagina(producto.nombre));
        this.cargando.set(false);

        // Deja elegido el primer talle con stock
        const conStock = this.talles().find(t => t.stock > 0);
        if (conStock) this.talleElegido.set(conStock);

        this.cargarOtrosColores(producto);
      },
      error: () => {
        this.error.set('No pudimos cargar este producto.');
        this.cargando.set(false);
      }
    });
  }

  // Los otros colores son los productos con la misma categoría y el mismo modelo
  private cargarOtrosColores(producto: Producto): void {
    this.productoService.listar().subscribe({
      next: todos => {
        const mismoModelo = todos.filter(p => p.categoria === producto.categoria && p.modelo === producto.modelo);
        this.otrosColores.set(mismoModelo.sort((a, b) => a.id - b.id));
      },
      error: () => this.otrosColores.set([])
    });
  }

  urlDeFoto(nombre: string): string {
    const p = this.producto();
    if (!p) return '';
    return `${carpetaDeFotos(p)}/${nombre}`;
  }

  elegirTalle(talle: TalleStock): void {
    if (talle.stock < 1) return;
    this.talleElegido.set(talle);
    this.cantidad.set(1);
    this.mensajeCarrito.set('');
  }

  cambiarCantidad(cambio: number): void {
    const nueva = this.cantidad() + cambio;
    if (nueva < 1) return;
    if (nueva > this.stockDisponible()) return;
    this.cantidad.set(nueva);
  }

  agregarAlCarrito(): void {
    const producto = this.producto();
    const talle = this.talleElegido() ?? this.talles()[0];
    if (!producto || !talle || !this.puedeComprar()) return;

    const agregadas = this.carrito.agregar({
      stockId: Number(talle.id),
      productoId: producto.id,
      nombre: producto.nombre,
      talle: talle.talle,
      precio: this.precioFinal(),
      precioOriginal: Number(producto.precio),
      imagen: fotoPortada(producto),
      stockMax: talle.stock
    }, this.cantidad());

    if (agregadas === 0) {
      this.mensajeCarrito.set('Ya tenés en el carrito todas las unidades disponibles de este talle.');
      return;
    }

    let nombre = producto.nombre;
    if (talle.talle && talle.talle !== 'Único') nombre += ` (talle ${talle.talle})`;

    if (agregadas < this.cantidad()) {
      this.mensajeCarrito.set(`Agregamos ${agregadas}: es todo el stock disponible de ${nombre}.`);
    } else {
      this.mensajeCarrito.set(`Agregado: ${agregadas} × ${nombre}.`);
    }
    this.cantidad.set(1);
    this.carrito.panelAbierto.set(true);
  }

  // Solo estética, la foto nueva aparece sobre la anterior, que queda de fondo hasta que la nueva cargó
  private fotoAnterior = '';
  fundirFoto(evento: Event): void {
    const img = evento.target as HTMLImageElement;
    const caja = img.parentElement!;
    const anterior = this.fotoAnterior;
    this.fotoAnterior = img.currentSrc || img.src;
    if (!anterior || anterior === this.fotoAnterior || !img.animate) return;
    caja.style.backgroundImage = `url("${anterior}")`;
    img.animate(
      [{ opacity: 0, scale: '1.03' }, { opacity: 1, scale: '1' }],
      { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }
}
