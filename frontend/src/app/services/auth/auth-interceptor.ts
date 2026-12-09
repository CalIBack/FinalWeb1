import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_URL } from '../api';
import { AuthService } from './auth';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  // La cookie de sesión solo viaja a nuestra API
  const esNuestraApi = req.url.startsWith(API_URL);
  const pedido = esNuestraApi ? req.clone({ withCredentials: true }) : req;

  return next(pedido).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && esNuestraApi && auth.estaLogueado() && !req.url.endsWith('/logout')) {
        auth.olvidarSesion();
        router.navigate(['/login'], {
          queryParams: { volverA: router.url }
        });
      }
      return throwError(() => error);
    })
  );
};
