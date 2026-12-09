import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home';
import { adminGuard, authGuard } from './services/auth/auth-guard';

export const routes: Routes = [
  { 
    path: '', 
    component: HomeComponent 
  },
  { 
    path: 'productos',
    title: 'Productos',
    loadComponent: () => import('./pages/productos/productos').then(m => m.ProductosComponent) 
  },
  {
    path: 'productos/:id',
    loadComponent: () => import('./pages/producto-detalle/producto-detalle').then(m => m.ProductoDetalleComponent)
  },
  {
    path: 'contacto',
    title: 'Contacto',
    loadComponent: () => import('./pages/contacto/contacto').then(m => m.ContactoComponent)
  },
  {
    path: 'login',
    title: 'Ingresar',
    loadComponent: () => import('./pages/login/login').then(m => m.LoginComponent)
  },

  {
    path: 'lookbooks',
    title: 'Lookbooks',
    loadComponent: () => import('./pages/lookbooks/lookbooks').then(m => m.LookbooksComponent)
  },
  // 'nuevo' va antes que ':id', si no el router tomaría 'nuevo' como un id
  {
    path: 'lookbooks/nuevo',
    title: 'Nuevo lookbook',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/lookbook-editor/lookbook-editor').then(m => m.LookbookEditorComponent)
  },
  {
    path: 'lookbooks/:id',
    loadComponent: () => import('./pages/lookbook-detalle/lookbook-detalle').then(m => m.LookbookDetalleComponent)
  },
  {
    path: 'lookbooks/:id/editar',
    title: 'Editar lookbook',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/lookbook-editor/lookbook-editor').then(m => m.LookbookEditorComponent)
  },
  {
    path: 'carrito',
    title: 'Carrito',
    loadComponent: () => import('./pages/carrito/carrito').then(m => m.CarritoComponent)
  },

  {
    path: 'perfil',
    title: 'Mi perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/perfil/perfil').then(m => m.PerfilComponent)
  },
  {
    path: 'pedidos',
    title: 'Mis pedidos',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/pedidos/pedidos').then(m => m.PedidosComponent)
  },
  // Vuelta desde Mercado Pago (back_urls)
  {
    path: 'pago/resultado',
    title: 'Pago',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/pago-resultado/pago-resultado').then(m => m.PagoResultadoComponent)
  },

  {
    path: 'panel',
    title: 'Panel',
    canActivate: [adminGuard],
    loadComponent: () => import('./panel/panel-layout/panel-layout').then(m => m.PanelLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'productos' },
      { path: 'productos', loadComponent: () => import('./panel/productos/panel-productos').then(m => m.PanelProductosComponent) },
      { path: 'productos/nuevo', loadComponent: () => import('./panel/producto-detalle/panel-producto-detalle').then(m => m.PanelProductoDetalleComponent) },
      { path: 'productos/:id', loadComponent: () => import('./panel/producto-detalle/panel-producto-detalle').then(m => m.PanelProductoDetalleComponent) },
      { path: 'lookbooks', loadComponent: () => import('./panel/lookbooks/panel-lookbooks').then(m => m.PanelLookbooksComponent) },
      // Mismo editor que la tienda
      { path: 'lookbooks/nuevo', data: { enPanel: true }, loadComponent: () => import('./pages/lookbook-editor/lookbook-editor').then(m => m.LookbookEditorComponent) },
      { path: 'lookbooks/:id/editar', data: { enPanel: true }, loadComponent: () => import('./pages/lookbook-editor/lookbook-editor').then(m => m.LookbookEditorComponent) },
      { path: 'pedidos', loadComponent: () => import('./panel/pedidos/panel-pedidos').then(m => m.PanelPedidosComponent) },
      { path: 'clientes', loadComponent: () => import('./panel/clientes/panel-clientes').then(m => m.PanelClientesComponent) },
      { path: 'clientes/:id', loadComponent: () => import('./panel/cliente-detalle/panel-cliente-detalle').then(m => m.PanelClienteDetalleComponent) }
    ]
  },
  { 
    path: '**', 
    redirectTo: '' 
  }
];