import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './auth';

/** Comodidad de navegación: el backend vuelve a verificar token y rol */
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.estaLogueado()) return true;

  return router.createUrlTree(['/login'], {
    queryParams: { volverA: state.url }
  });
};

export const adminGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.esAdmin()) return true;

  if (!auth.estaLogueado()) {
    return router.createUrlTree(['/login'], {
      queryParams: { volverA: state.url }
    });
  }

  return router.createUrlTree(['/']);
};