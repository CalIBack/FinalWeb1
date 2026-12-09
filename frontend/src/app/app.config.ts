import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withViewTransitions, Router, TitleStrategy } from '@angular/router';
import { TituloPagina } from './services/titulo';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { cargarSitio } from './services/sitio';

import { routes } from './app.routes';
import { authInterceptor } from './services/auth/auth-interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Al navegar vuelve arriba; los enlaces con #ancla saltan a su sección
    provideRouter(
      routes,
      withInMemoryScrolling({
        scrollPositionRestoration: 'enabled',
        anchorScrolling: 'enabled'
      }),
      // Fundido entre páginas, solo estética
      // Si cambia solo un filtro de la misma página, o se navega dentro del panel, cambia al instante sin fundido
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition }) => {
          const router = inject(Router);
          const destino = router.currentNavigation()?.finalUrl;
          if (!destino) return;

          const sinFiltros = (url: string) => url.split(/[?#]/)[0];   // /productos?categoria=sacos queda /productos
          const desde = sinFiltros(router.url);
          const hasta = sinFiltros(router.serializeUrl(destino));
          const mismaPagina = desde === hasta;
          const dentroDelPanel = desde.startsWith('/panel') && hasta.startsWith('/panel');
          if (mismaPagina || dentroDelPanel) transition.skipTransition();
        }
      })
    ),
    // Todos los pedidos al backend pasan por authInterceptor, que agrega la cookie de sesión
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: TitleStrategy, useClass: TituloPagina },
    // Antes de mostrar la primera página pide al backend el nombre del sitio y el tema
    provideAppInitializer(() => cargarSitio(inject(HttpClient)))
  ]
};