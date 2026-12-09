import { Component, inject, input, output, signal } from '@angular/core';
import { DatosTransferencia, PedidoService } from '../../services/pedido';
import { formatearPrecio } from '../../services/precio';

@Component({
  selector: 'app-pago-transferencia',
  standalone: true,
  templateUrl: './pago-transferencia.html',
  styleUrl: './pago-transferencia.scss'
})
export class PagoTransferenciaComponent {
  private pedidoService = inject(PedidoService);

  readonly pedidoId = input.required<number>();
  readonly total = input.required<number>();
  readonly datos = input.required<DatosTransferencia>();
  readonly rechazo = input<string | null>(null);

  readonly enviado = output<void>();

  readonly precio = formatearPrecio;
  readonly archivo = signal<File | null>(null);
  readonly enviando = signal(false);
  readonly error = signal('');

  elegir(evento: Event): void {
    this.archivo.set((evento.target as HTMLInputElement).files?.[0] ?? null);
    this.error.set('');
  }

  // El tipo y el tamaño los valida el backend
  enviar(): void {
    const archivo = this.archivo();
    if (!archivo || this.enviando()) return;
    this.enviando.set(true);
    this.error.set('');
    this.pedidoService.subirComprobante(this.pedidoId(), archivo).subscribe({
      next: () => {
        this.enviando.set(false);
        this.archivo.set(null);
        this.enviado.emit();
      },
      error: err => {
        this.enviando.set(false);
        this.error.set(err?.error?.message || 'No se pudo subir el comprobante. Probá de nuevo.');
      }
    });
  }
}
