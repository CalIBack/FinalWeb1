import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EstadoPedido, Pedido, etapasPedido, pedidoFinalizado } from '../../services/pedido';
import { formatearPrecio } from '../../services/precio';
import { PanelService, fechaCorta, crearAviso } from '../../services/panel';

type Pestania = 'verificar' | 'preparar' | 'listos' | 'enviados' | 'esperando' | 'finalizados' | 'todos';

interface Etapa { estado: EstadoPedido; nombre: string; }
// El comprobante ya descargado, url es una dirección temporal del navegador para mostrarlo
interface Archivo { url: string; }

const NOMBRES: Record<EstadoPedido, string> = {
  'pendiente': 'Pendiente de pago', 'en proceso': 'En preparación', 'listo': 'Listo',
  'enviado': 'Enviado', 'entregado': 'Entregado', 'cancelado': 'Cancelado'
};

const MOTIVOS_RECHAZO = [
  'No recibimos la transferencia en la cuenta.',
  'El monto transferido no coincide con el total del pedido.',
  'El comprobante no se lee bien. Subí una captura más clara.',
  'El comprobante no corresponde a este pedido.'
];

@Component({
  selector: 'app-panel-pedidos',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-pedidos.html',
  styleUrl: './panel-pedidos.scss'
})
export class PanelPedidosComponent implements OnInit, OnDestroy {
  private panel = inject(PanelService);
  private route = inject(ActivatedRoute);

  readonly precio = formatearPrecio;
  readonly fechaCorta = fechaCorta;
  readonly motivos = MOTIVOS_RECHAZO;

  readonly pedidos = signal<Pedido[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly pestania = signal<Pestania>('verificar');
  readonly buscar = signal('');
  readonly abierto = signal<number | null>(null);
  readonly archivos = signal<Record<number, Archivo | 'error'>>({});

  readonly rechazando = signal<number | null>(null);
  readonly motivo = signal('');
  readonly procesando = signal<number | null>(null);
  readonly aviso = crearAviso();

  // Qué pedidos van en cada pestaña
  private readonly filtros: Record<Pestania, (p: Pedido) => boolean> = {
    verificar: p => p.estado === 'pendiente' && p.tiene_comprobante,
    preparar: p => p.estado === 'en proceso',
    listos: p => p.estado === 'listo',
    enviados: p => p.estado === 'enviado',
    esperando: p => p.estado === 'pendiente' && !p.tiene_comprobante,
    finalizados: p => pedidoFinalizado(p),
    todos: () => true
  };

  readonly pestanias: { clave: Pestania; nombre: string; urgente?: boolean }[] = [
    { clave: 'verificar', nombre: 'Por verificar', urgente: true },
    { clave: 'preparar', nombre: 'Para preparar', urgente: true },
    { clave: 'listos', nombre: 'Para retirar' },
    { clave: 'enviados', nombre: 'Enviados' },
    { clave: 'esperando', nombre: 'Esperando pago' },
    { clave: 'finalizados', nombre: 'Finalizados' },
    { clave: 'todos', nombre: 'Todos' }
  ];

  cambiarPestania(clave: Pestania): void {
    this.pestania.set(clave);
    this.buscar.set('');
    this.abierto.set(null);
  }

  cuenta(clave: Pestania): number {
    return this.pedidos().filter(this.filtros[clave]).length;
  }

  // Dorado: lo que pide acción
  urgente(t: { clave: Pestania; urgente?: boolean }): boolean {
    return !!t.urgente && this.cuenta(t.clave) > 0;
  }

  // Con texto en el buscador se busca en todos los pedidos, sin texto se muestran los de la pestaña
  readonly visibles = computed(() => {
    const texto = this.buscar().trim().toLowerCase().replace(/^#/, '');   // '#12' busca el pedido 12
    const base = texto ? this.pedidos() : this.pedidos().filter(this.filtros[this.pestania()]);
    if (!texto) return base;
    return base.filter(p =>
      String(p.id) === texto ||
      (p.cliente_nombre ?? '').toLowerCase().includes(texto) ||
      (p.cliente_email ?? '').toLowerCase().includes(texto) ||
      (p.nombre_destinatario ?? '').toLowerCase().includes(texto));
  });

  ngOnInit(): void {
    // Si llega con ?pedido=12, desde la ficha de un cliente, abre ese pedido en su pestaña
    // Si no, arranca en la primera pestaña que tenga algo para hacer
    const id = Number(this.route.snapshot.queryParamMap.get('pedido'));
    this.cargar(() => {
      if (id) {
        const p = this.pedidos().find(x => x.id === id);
        if (p) {
          this.pestania.set(this.pestanias.find(t => t.clave !== 'todos' && this.filtros[t.clave](p))?.clave ?? 'todos');
          this.abrir(p);
        }
      } else if (!this.cuenta('verificar')) {
        this.pestania.set(this.cuenta('preparar') ? 'preparar' : 'todos');
      }
    });
  }

  private cargar(alTerminar?: () => void): void {
    this.panel.pedidos().subscribe({
      next: lista => {
        this.pedidos.set(lista);
        this.cargando.set(false);
        alTerminar?.();
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No se pudieron cargar los pedidos.');
      }
    });
  }

  nombreEstado(p: Pedido): string {
    if (p.estado === 'pendiente' && p.metodo_pago === 'transferencia') {
      return p.tiene_comprobante ? 'Pago en revisión' : 'Esperando transferencia';
    }
    if (p.estado === 'entregado' && p.metodo_entrega === 'retiro') return 'Retirado';
    if (p.estado === 'listo') return p.metodo_entrega === 'retiro' ? 'Para retirar' : 'Listo para enviar';
    return NOMBRES[p.estado];
  }

  claseEstado(p: Pedido): string {
    if (p.estado === 'pendiente') return p.tiene_comprobante ? 'lleno' : 'tenue punteado';
    if (p.estado === 'cancelado') return 'peligro';
    if (p.estado === 'entregado') return 'ok';
    return 'oro';
  }

  unidades(p: Pedido): number {
    return p.items.reduce((s, i) => s + i.cantidad, 0);
  }

  etapas(p: Pedido): Etapa[] {
    return etapasPedido(p);
  }

  etapaActual(p: Pedido): number {
    return this.etapas(p).findIndex(e => e.estado === p.estado);
  }

  // El próximo paso del pedido y el texto de su botón, depende de si es envío o retiro
  siguiente(p: Pedido): { estado: EstadoPedido; texto: string } | null {
    switch (p.estado) {
      case 'en proceso': return p.metodo_entrega === 'retiro'
        ? { estado: 'listo', texto: 'Listo para retirar' }
        : { estado: 'enviado', texto: 'Marcar enviado' };
      case 'listo': return p.metodo_entrega === 'retiro'
        ? { estado: 'entregado', texto: 'Marcar retirado' }
        : { estado: 'enviado', texto: 'Marcar enviado' };
      case 'enviado': return { estado: 'entregado', texto: 'Marcar entregado' };
      case 'entregado': return null;
      default: return null;
    }
  }

  abrir(p: Pedido): void {
    if (this.abierto() === p.id) {
      this.abierto.set(null);
      return;
    }
    this.abierto.set(p.id);
    this.rechazando.set(null);
    if (p.tiene_comprobante) this.cargarArchivo(p.id);
  }

  private cargarArchivo(id: number): void {
    if (this.archivos()[id]) return;
    this.panel.verComprobante(id).subscribe({
      next: blob => this.archivos.update(a => ({ ...a, [id]: { url: URL.createObjectURL(blob) } })),
      error: () => this.archivos.update(a => ({ ...a, [id]: 'error' }))
    });
  }

  archivo(id: number): Archivo | 'error' | undefined {
    return this.archivos()[id];
  }

  abrirArchivo(id: number): void {
    const a = this.archivo(id);
    if (a && a !== 'error') window.open(a.url, '_blank');
  }

  avanzar(p: Pedido): void {
    const paso = this.siguiente(p);
    if (!paso) return;
    this.cambiarEstado(p, paso.estado, `Pedido #${p.id}: ${NOMBRES[paso.estado].toLowerCase()}.`);
  }

  marcarPagado(p: Pedido): void {
    if (!confirm(`¿Confirmás que el pedido #${p.id} está pago (${this.precio(p.total)})? Pasa directo a preparación.`)) return;
    this.cambiarEstado(p, 'en proceso', `Pedido #${p.id} pagado: ya está en "Para preparar".`);
  }

  cancelar(p: Pedido): void {
    const texto = p.estado !== 'pendiente'
      ? `¿Cancelar el pedido #${p.id}? Ya está pago: acordate de devolverle ${this.precio(p.total)} al cliente. El stock vuelve a la venta.`
      : `¿Cancelar el pedido #${p.id}? El stock vuelve a la venta.`;
    if (!confirm(texto)) return;
    this.cambiarEstado(p, 'cancelado', `Pedido #${p.id} cancelado.`);
  }

  private cambiarEstado(p: Pedido, estado: EstadoPedido, mensaje: string): void {
    this.procesando.set(p.id);
    this.panel.cambiarEstadoPedido(p.id, estado).subscribe({
      next: () => this.terminar(mensaje),
      error: err => this.fallar(err)
    });
  }

  aprobar(p: Pedido): void {
    if (!confirm(`¿Confirmás que entraron ${this.precio(p.total)} del pedido #${p.id}?`)) return;
    this.procesando.set(p.id);
    this.panel.revisarComprobante(p.id, 'aprobar').subscribe({
      next: () => this.terminar(`Pago del pedido #${p.id} aprobado. Ya está en "Para preparar".`),
      error: err => this.fallar(err)
    });
  }

  empezarRechazo(p: Pedido): void {
    this.rechazando.set(p.id);
    this.motivo.set('');
  }

  rechazar(p: Pedido): void {
    const motivo = this.motivo().trim();
    if (motivo.length < 5) {
      this.aviso.set({ texto: 'Escribí el motivo del rechazo: el cliente lo va a ver.', error: true });
      return;
    }
    this.procesando.set(p.id);
    this.panel.revisarComprobante(p.id, 'rechazar', motivo).subscribe({
      next: () => {
        // Se olvida el comprobante rechazado, el cliente va a subir otro
        this.archivos.update(archivos => {
          const copia = { ...archivos };
          delete copia[p.id];
          return copia;
        });
        this.terminar(`Comprobante del pedido #${p.id} rechazado. El cliente tiene que subir otro.`);
      },
      error: err => this.fallar(err)
    });
  }

  private terminar(texto: string): void {
    this.procesando.set(null);
    this.rechazando.set(null);
    this.aviso.set({ texto });
    this.cargar();
  }

  private fallar(err: HttpErrorResponse): void {
    this.procesando.set(null);
    this.aviso.set({ texto: err?.error?.message || 'No se pudo completar la acción.', error: true });
  }

  // Libera la memoria de los comprobantes descargados
  ngOnDestroy(): void {
    for (const archivo of Object.values(this.archivos())) {
      if (archivo !== 'error') URL.revokeObjectURL(archivo.url);
    }
  }
}
