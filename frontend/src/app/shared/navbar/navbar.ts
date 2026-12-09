import { Component, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth/auth';
import { CarritoService } from '../../services/carrito';
import { urlDeFoto } from '../../services/api';

@Component({
  selector: 'app-navbar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss'
})
export class Navbar {
  readonly auth = inject(AuthService);
  readonly carrito = inject(CarritoService);
  readonly urlDeFoto = urlDeFoto;
  private router = inject(Router);

  readonly menuAbierto = signal(false);
  readonly desplazada = signal(false);

  @HostListener('window:scroll')
  alDesplazar(): void {
    const abajo = window.scrollY > 8;
    if (abajo !== this.desplazada()) this.desplazada.set(abajo);
  }

  cerrarSesion(): void {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}