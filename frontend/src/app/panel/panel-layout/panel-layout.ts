import { Component, OnInit, ViewEncapsulation, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth/auth';

/** Sin encapsulación: estos estilos son la base de todas las páginas del panel */
@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './panel-layout.html',
  styleUrl: './panel-layout.scss',
  encapsulation: ViewEncapsulation.None
})
export class PanelLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  private router = inject(Router);

  readonly menuAbierto = signal(false);

  ngOnInit(): void {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.menuAbierto.set(false));
  }
}
