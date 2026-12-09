import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EstadoPedido, Pedido, PedidoService, etapasPedido, pedidoFinalizado } from '../../services/pedido';
import { formatearPrecio } from '../../services/precio';
import { PagoTransferenciaComponent } from '../../shared/pago-transferencia/pago-transferencia';

const NOMBRES_ESTADO: Record<EstadoPedido, string> = {
  'pendiente': 'Pendiente de pago',
  'en proceso': 'En preparación',
  'listo': 'Listo',
  'enviado': 'Enviado',
  'entregado': 'Entregado',
  'cancelado': 'Cancelado'
};

@Component({
  selector: 'app-pedidos',
  standalone: true,
  imports: [RouterLink, PagoTransferenciaComponent],
  templateUrl: './pedidos.html',
  styleUrl: './pedidos.scss'
})
export class PedidosComponent implements OnInit {
  private pedidoService = inject(PedidoService);

  readonly precio = formatearPrecio;
  readonly pedidos = signal<Pedido[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');
  readonly pestania = signal<'curso' | 'finalizados'>('curso');
  readonly aviso = signal<{ pedidoId: number; texto: string } | null>(null);
  readonly pagando = signal<number | null>(null);

  readonly enCurso = computed(() => this.pedidos().filter(p => !pedidoFinalizado(p)));
  readonly finalizados = computed(() => this.pedidos().filter(p => pedidoFinalizado(p)));
  readonly visibles = computed(() => this.pestania() === 'curso' ? this.enCurso() : this.finalizados());

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(alTerminar?: () => void): void {
    this.pedidoService.listar().subscribe({
      next: lista => {
        this.pedidos.set(lista);
        this.cargando.set(false);
        alTerminar?.();
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No pudimos cargar tus pedidos. Intentá de nuevo en un momento.');
      }
    });
  }

  nombreEstado(pedido: Pedido): string {
    if (pedido.estado === 'pendiente' && pedido.metodo_pago === 'transferencia') {
      return pedido.tiene_comprobante ? 'Pago en revisión' : 'Esperando transferencia';
    }
    if (pedido.estado === 'listo') return pedido.metodo_entrega === 'retiro' ? 'Listo para retirar' : 'Listo para enviar';
    if (pedido.estado === 'entregado' && pedido.metodo_entrega === 'retiro') return 'Retirado';
    return NOMBRES_ESTADO[pedido.estado];
  }

  etapas(pedido: Pedido) {
    return etapasPedido(pedido);
  }

  etapaActual(pedido: Pedido): number {
    return this.etapas(pedido).findIndex(e => e.estado === pedido.estado);
  }

  fecha(texto: string): string {
    const d = new Date(texto.replace(' ', 'T'));
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  unidades(pedido: Pedido): number {
    return pedido.items.reduce((suma, i) => suma + i.cantidad, 0);
  }

  comprobanteSubido(pedido: Pedido): void {
    this.cargar(() => this.aviso.set({ pedidoId: pedido.id, texto: 'Recibimos tu comprobante. Lo revisamos y te confirmamos el pago.' }));
  }

  pagarConMercadoPago(pedido: Pedido): void {
    this.aviso.set(null);
    this.pagando.set(pedido.id);
    this.pedidoService.linkMercadoPago(pedido.id).subscribe({
      next: ({ url }) => window.location.href = url,
      error: err => {
        this.pagando.set(null);
        this.aviso.set({ pedidoId: pedido.id, texto: err?.error?.message || 'No pudimos abrir Mercado Pago.' });
      }
    });
  }

  verComprobante(pedido: Pedido): void {
    // Se abre dentro del clic para que el navegador no la bloquee
    const pestania = window.open('', '_blank');
    this.pedidoService.verComprobante(pedido.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (pestania) pestania.location.href = url; else window.open(url, '_blank');
      },
      error: () => {
        pestania?.close();
        this.aviso.set({ pedidoId: pedido.id, texto: 'No pudimos abrir el comprobante.' });
      }
    });
  }

  cancelarPedido(pedido: Pedido): void {
    const devolucion = pedido.estado === 'en proceso' ? ' Como ya lo pagaste, te devolvemos el dinero.' : '';
    if (!confirm(`¿Cancelar el pedido #${pedido.id}? No se puede deshacer.${devolucion}`)) return;
    this.pedidoService.cambiarEstado(pedido.id, 'cancelado').subscribe({
      next: () => this.cargar(() => this.aviso.set({ pedidoId: pedido.id, texto: 'Pedido cancelado.' })),
      error: err => this.aviso.set({ pedidoId: pedido.id, texto: err?.error?.message || 'No se pudo cancelar el pedido.' })
    });
  }
}
