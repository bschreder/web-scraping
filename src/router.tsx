import { createRouter } from '@tanstack/react-router';
import { routeTree } from '~/routeTree.gen';

/**
 * Creates and returns the TanStack Router instance.
 * @returns Router instance
 */
export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
  });
  return router;
}
