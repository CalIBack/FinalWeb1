import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth/auth';
import { Pedido } from '../../services/pedido';
import { formatearPrecio } from '../../services/precio';
import { urlDeFoto } from '../../services/api';
import { ClienteDetalle, PanelService, fechaCorta, crearAviso } from '../../services/panel';
import { iniciales } from '../../services/perfil';

const MOTIVOS_SUSPENSION = [
  'Lookbooks con contenido inapropiado.',
  'Lenguaje ofensivo o contenido inapropiado.',
  'Pedidos sin pagar en forma reiterada.'
];

const ESTADOS_PEDIDO: Record<string, string> = {
  'pendiente': 'Pendiente', 'en proceso': 'En preparación', 'listo': 'Listo',
  'enviado': 'Enviado', 'entregado': 'Entregado', 'cancelado': 'Cancelado'
};

@Component({
  selector: 'app-panel-cliente-detalle',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './panel-cliente-detalle.html',
  styleUrl: './panel-cliente-detalle.scss'
})
export class PanelClienteDetalleComponent implements OnInit {
  private panel = inject(PanelService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly precio = formatearPrecio;
  readonly fechaCorta = fechaCorta;
  readonly iniciales = iniciales;
  readonly urlDeFoto = urlDeFoto;
  readonly motivos = MOTIVOS_SUSPENSION;

  readonly cliente = signal<ClienteDetalle | null>(null);
  readonly cargando = signal(true);
  readonly noEncontrado = signal(false);
  readonly aviso = crearAviso();
  readonly procesando = signal(false);

  readonly suspendiendo = signal(false);
  readonly motivo = signal('');

  readonly esUnoMismo = computed(() => this.cliente()?.id === this.auth.usuario()?.id);

  ngOnInit(): void {
    this.route.paramMap.subscribe(p => this.cargar(Number(p.get('id'))));
  }

  private cargar(id: number): void {
    this.panel.cliente(id).subscribe({
      next: c => { this.cliente.set(c); this.cargando.set(false); },
      error: () => { this.cargando.set(false); this.noEncontrado.set(true); }
    });
  }

  private recargar(texto: string): void {
    this.procesando.set(false);
    this.suspendiendo.set(false);
    this.aviso.set({ texto });
    this.cargar(this.cliente()!.id);
  }

  private fallar(err: HttpErrorResponse): void {
    this.procesando.set(false);
    this.aviso.set({ texto: err?.error?.message || 'No se pudo completar la acción.', error: true });
  }

  estadoPedido(p: Pedido): string {
    if (p.estado === 'pendiente' && p.tiene_comprobante) return 'Pago en revisión';
    return ESTADOS_PEDIDO[p.estado];
  }

  cambiarRol(): void {
    const c = this.cliente()!;
    const nuevo = c.rol === 'admin' ? 'cliente' : 'admin';
    const texto = nuevo === 'admin'
      ? `¿Hacer administrador a ${c.nombre_completo}? Va a tener acceso a todo el panel.`
      : `¿Quitarle el rol de administrador a ${c.nombre_completo}?`;
    if (!confirm(texto)) return;
    this.procesando.set(true);
    this.panel.actualizarUsuario(c.id, { rol: nuevo }).subscribe({
      next: () => this.recargar(nuevo === 'admin' ? 'Ahora es administrador.' : 'Ya no es administrador.'),
      error: err => this.fallar(err)
    });
  }

  suspender(): void {
    const c = this.cliente()!;
    const motivo = this.motivo().trim();
    if (motivo.length < 5) {
      this.aviso.set({ texto: 'Escribí el motivo: el usuario lo ve al intentar entrar.', error: true });
      return;
    }
    this.procesando.set(true);
    this.panel.actualizarUsuario(c.id, { suspendido: true, motivo_suspension: motivo }).subscribe({
      next: () => this.recargar('Cuenta suspendida: ya no puede iniciar sesión.'),
      error: err => this.fallar(err)
    });
  }

  reactivar(): void {
    const c = this.cliente()!;
    this.procesando.set(true);
    this.panel.actualizarUsuario(c.id, { suspendido: false }).subscribe({
      next: () => this.recargar('Cuenta reactivada.'),
      error: err => this.fallar(err)
    });
  }

  eliminarCuenta(): void {
    const c = this.cliente()!;
    if (!confirm(`¿Eliminar la cuenta de ${c.nombre_completo}? Se borran sus lookbooks. No se puede deshacer.`)) return;
    this.procesando.set(true);
    this.panel.eliminarUsuario(c.id).subscribe({
      next: () => this.router.navigate(['/panel/clientes']),
      error: err => this.fallar(err)
    });
  }

  ocultarLookbook(id: number, titulo: string): void {
    this.panel.publicarLookbook(id, false).subscribe({
      next: () => this.recargar(`"${titulo}" se ocultó de la galería.`),
      error: err => this.fallar(err)
    });
  }

  eliminarLookbook(id: number, titulo: string): void {
    if (!confirm(`¿Eliminar "${titulo}"? Se borra también para su autor. No se puede deshacer.`)) return;
    this.panel.eliminarLookbook(id).subscribe({
      next: () => this.recargar(`"${titulo}" eliminado.`),
      error: err => this.fallar(err)
    });
  }
}
