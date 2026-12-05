export type AppRoute =
  | 'dashboard'
  | 'all'
  | 'favorites'
  | 'recent'
  | 'uncategorized'
  | 'smart'
  | 'discovery'
  | 'import-export'
  | 'api-status'
  | 'settings';

export function routeFromPathname(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean) {
    case '/':
    case '/home':
      return 'dashboard';
    case '/bookmarks':
      return 'all';
    case '/favorites':
      return 'favorites';
    case '/recent':
      return 'recent';
    case '/uncategorized':
      return 'uncategorized';
    case '/smart-collections':
      return 'smart';
    case '/discovery':
      return 'discovery';
    case '/import-export':
      return 'import-export';
    case '/api-status':
      return 'api-status';
    case '/settings':
      return 'settings';
    default:
      return 'dashboard';
  }
}

export function pathnameForRoute(route: AppRoute): string {
  switch (route) {
    case 'dashboard':
      return '/';
    case 'all':
      return '/bookmarks';
    case 'favorites':
      return '/favorites';
    case 'recent':
      return '/recent';
    case 'uncategorized':
      return '/uncategorized';
    case 'smart':
      return '/smart-collections';
    case 'discovery':
      return '/discovery';
    case 'import-export':
      return '/import-export';
    case 'api-status':
      return '/api-status';
    case 'settings':
      return '/settings';
  }
}
