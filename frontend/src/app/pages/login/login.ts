import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth/auth';
import { VerClave } from '../../shared/ver-clave';

type Modo = 'ingresar' | 'registrar';

// Ingresar y registrarse en la misma página, con dos pestañas
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink, VerClave],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly modo = signal<Modo>('ingresar');

  // Formulario de ingreso
  readonly email = signal('');
  readonly password = signal('');

  // Formulario de registro
  readonly nombreNuevo = signal('');
  readonly emailNuevo = signal('');
  readonly passwordNueva = signal('');
  readonly passwordRepetida = signal('');

  readonly procesando = signal(false);
  readonly error = signal('');
  readonly aviso = signal('');

  // Adónde volver después de entrar, como /carrito si lo mandaron acá al querer comprar
  private volverA = '/';

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.volverA = params.get('volverA') || '/';
      if (params.get('modo') === 'registrar') this.modo.set('registrar');
    });

    if (this.auth.estaLogueado()) {
      this.router.navigateByUrl(this.volverA);
    }
  }

  cambiarModo(modo: Modo): void {
    this.modo.set(modo);
    this.error.set('');
    this.aviso.set('');
  }

  ingresar(): void {
    this.error.set('');
    this.aviso.set('');

    if (!this.email().includes('@') || this.password().length < 1) {
      this.error.set('Ingresá tu email y contraseña.');
      return;
    }

    this.procesando.set(true);
    this.auth.login(this.email().trim(), this.password()).subscribe({
      next: () => this.volver(),
      error: err => {
        this.procesando.set(false);
        if (err?.status === 401) {
          this.error.set('Email o contraseña incorrectos.');
        } else {
          this.error.set(err?.error?.message || 'No pudimos iniciar sesión. Intentá de nuevo.');
        }
      }
    });
  }

  registrar(): void {
    this.error.set('');
    this.aviso.set('');

    if (this.nombreNuevo().trim().length < 2) {
      this.error.set('Escribí tu nombre y apellido.');
      return;
    }
    if (!this.emailNuevo().includes('@')) {
      this.error.set('El email no es válido.');
      return;
    }
    if (this.passwordNueva().length < 6) {
      this.error.set('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (this.passwordNueva() !== this.passwordRepetida()) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }

    const email = this.emailNuevo().trim();
    this.procesando.set(true);
    this.auth.registrar(this.nombreNuevo().trim(), email, this.passwordNueva()).subscribe({
      // Crear la cuenta no inicia sesión, así que después del registro se hace el login
      next: () => {
        this.auth.login(email, this.passwordNueva()).subscribe({
          next: () => this.volver(),
          error: () => {
            this.procesando.set(false);
            this.aviso.set('Tu cuenta se creó correctamente. Iniciá sesión para continuar.');
            this.modo.set('ingresar');
            this.email.set(email);
          }
        });
      },
      error: err => {
        this.procesando.set(false);
        if (err?.status === 409) {
          this.error.set('Ya existe una cuenta con ese email.');
        } else {
          this.error.set(err?.error?.message || 'No pudimos crear la cuenta. Intentá de nuevo.');
        }
      }
    });
  }

  // El botón queda deshabilitado mientras se navega, si la navegación no se completa se vuelve a habilitar
  private volver(): void {
    this.router.navigateByUrl(this.volverA).then(navego => {
      if (!navego) this.procesando.set(false);
    });
  }
}
