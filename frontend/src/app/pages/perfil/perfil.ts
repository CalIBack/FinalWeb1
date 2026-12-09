import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { urlDeFoto } from '../../services/api';
import { CambiosPerfil, Perfil, PerfilService, iniciales } from '../../services/perfil';
import { VerClave } from '../../shared/ver-clave';

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANIO_MAXIMO = 15 * 1024 * 1024; // igual que /upload

interface EstadoBloque {
  guardando: boolean;
  ok: string;
  error: string;
}

type Bloque = 'foto' | 'datos' | 'password' | 'cuenta';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [FormsModule, RouterLink, VerClave],
  templateUrl: './perfil.html',
  styleUrl: './perfil.scss'
})
export class PerfilComponent implements OnInit {
  private perfilService = inject(PerfilService);
  private router = inject(Router);

  readonly perfil = signal<Perfil | null>(null);
  readonly cargando = signal(true);
  readonly errorCarga = signal('');

  readonly nombre = signal('');
  readonly telefono = signal('');
  readonly passwordActual = signal('');
  readonly passwordNueva = signal('');
  readonly passwordRepetida = signal('');
  readonly passwordEliminar = signal('');
  readonly confirmandoEliminar = signal(false);

  // La página tiene cuatro bloques que se guardan por separado, cada uno con su propio 'guardando', aviso y error
  readonly estados = signal<Record<Bloque, EstadoBloque>>({
    foto: { guardando: false, ok: '', error: '' },
    datos: { guardando: false, ok: '', error: '' },
    password: { guardando: false, ok: '', error: '' },
    cuenta: { guardando: false, ok: '', error: '' }
  });

  readonly iniciales = computed(() => iniciales(this.perfil()?.nombre_completo));
  readonly urlFoto = computed(() => urlDeFoto(this.perfil()?.foto_perfil));

  readonly miembroDesde = computed(() => {
    const fecha = this.perfil()?.fecha_registro;
    if (!fecha) return '';
    const d = new Date(fecha.replace(' ', 'T'));
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  });

  readonly datosCambiados = computed(() => {
    const p = this.perfil();
    return !!p && (this.nombre().trim() !== p.nombre_completo || this.telefono().trim() !== (p.telefono ?? ''));
  });
  ngOnInit(): void {
    this.perfilService.obtener().subscribe({
      next: perfil => {
        this.cargarFormularios(perfil);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
        this.errorCarga.set('No pudimos cargar tu perfil. Intentá de nuevo en un momento.');
      }
    });
  }

  private cargarFormularios(perfil: Perfil): void {
    this.perfil.set(perfil);
    this.nombre.set(perfil.nombre_completo);
    this.telefono.set(perfil.telefono ?? '');
  }

  estado(bloque: Bloque): EstadoBloque {
    return this.estados()[bloque];
  }

  // Cambia el estado de un solo bloque, como marcar('foto', { guardando: true }), sin tocar los otros
  private marcar(bloque: Bloque, cambios: Partial<EstadoBloque>): void {
    this.estados.update(todos => ({ ...todos, [bloque]: { ...todos[bloque], ...cambios } }));
  }

  private guardar(bloque: Bloque, cambios: CambiosPerfil, mensajeOk: string, alTerminar?: () => void): void {
    this.marcar(bloque, { guardando: true, ok: '', error: '' });
    this.perfilService.actualizar(cambios).subscribe({
      next: respuesta => {
        this.cargarFormularios(respuesta.usuario);
        this.marcar(bloque, { guardando: false, ok: mensajeOk });
        alTerminar?.();
      },
      error: err => {
        this.marcar(bloque, {
          guardando: false,
          error: err?.error?.message || 'No se pudo guardar. Intentá de nuevo.'
        });
      }
    });
  }

  alElegirFoto(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (archivo) this.subirFoto(archivo);
  }

  subirFoto(archivo: File): void {
    if (this.estado('foto').guardando) return;
    if (!TIPOS_FOTO.includes(archivo.type)) {
      this.marcar('foto', { error: 'La foto tiene que ser JPG, PNG o WEBP.', ok: '' });
      return;
    }
    if (archivo.size > TAMANIO_MAXIMO) {
      this.marcar('foto', { error: 'La foto pesa más de 15 MB.', ok: '' });
      return;
    }

    this.marcar('foto', { guardando: true, ok: '', error: '' });
    this.perfilService.subirFoto(archivo).subscribe({
      next: res => this.guardar('foto', { foto_perfil: res.ruta }, 'Foto actualizada.'),
      error: err => this.marcar('foto', {
        guardando: false,
        error: err?.error?.message || 'No se pudo subir la foto.'
      })
    });
  }

  quitarFoto(): void {
    this.guardar('foto', { foto_perfil: '' }, 'Foto quitada.');
  }

  guardarDatos(): void {
    if (this.nombre().trim().length < 2) {
      this.marcar('datos', { error: 'El nombre debe tener al menos 2 caracteres.', ok: '' });
      return;
    }
    const telefono = this.telefono().trim();
    if (telefono && telefono.replace(/\D/g, '').length < 8) {
      this.marcar('datos', { error: 'El teléfono debe tener al menos 8 dígitos.', ok: '' });
      return;
    }
    this.guardar('datos', { nombre_completo: this.nombre().trim(), telefono }, 'Datos guardados.');
  }

  cambiarPassword(): void {
    if (this.passwordNueva().length < 6) {
      this.marcar('password', { error: 'La contraseña nueva debe tener al menos 6 caracteres.', ok: '' });
      return;
    }
    if (this.passwordNueva() !== this.passwordRepetida()) {
      this.marcar('password', { error: 'Las contraseñas nuevas no coinciden.', ok: '' });
      return;
    }
    this.guardar('password', {
      password_nueva: this.passwordNueva(),
      password_actual: this.passwordActual()
    }, 'Contraseña actualizada.', () => {
      this.passwordActual.set('');
      this.passwordNueva.set('');
      this.passwordRepetida.set('');
    });
  }

  eliminarCuenta(): void {
    if (!this.passwordEliminar()) {
      this.marcar('cuenta', { error: 'Ingresá tu contraseña para confirmar.', ok: '' });
      return;
    }
    this.marcar('cuenta', { guardando: true, error: '' });
    this.perfilService.eliminarCuenta(this.passwordEliminar()).subscribe({
      next: () => this.router.navigate(['/']),
      error: err => this.marcar('cuenta', {
        guardando: false,
        error: err?.error?.message || 'No se pudo eliminar la cuenta.'
      })
    });
  }
}
