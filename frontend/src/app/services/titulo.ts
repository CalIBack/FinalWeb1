import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { sitio } from './sitio';

// Título de la pestaña, como 'Productos | Somos Gentleman', con el nombre que se eligió al instalar
export function tituloPagina(titulo?: string): string {
  if (titulo) return `${titulo} | ${sitio.nombre}`;
  return sitio.nombre;
}

// Angular la usa en cada cambio de página, toma el title de la ruta en app.routes.ts y le agrega el nombre del sitio
@Injectable({ providedIn: 'root' })
export class TituloPagina extends TitleStrategy {
  private title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(tituloPagina(this.buildTitle(snapshot)));
  }
}
