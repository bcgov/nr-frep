/**
 * Route definitions for the FREP application.
 *
 * PUBLIC_ROUTES  — unauthenticated pages (Landing, 404, Unauthorized).
 * PROTECTED_ROUTES — authenticated pages wrapped in <Layout> (Dashboard).
 *
 * Three route sets correspond to three auth states (selected in AppRoutes):
 *   not logged in            -> getPublicRoutes()
 *   logged in, no FREP role  -> getNoRoleRoutes()
 *   logged in, has role(s)   -> getProtectedRoutes()
 *
 * Exported helpers:
 *   getPublicRoutes()        — returns PUBLIC_ROUTES as-is.
 *   getNoRoleRoutes()        — Layout-wrapped /unauthorized + catch-all redirect to it.
 *   getProtectedRoutes()     — returns PROTECTED_ROUTES with role-restricted routes wrapped in <ProtectedRoute>.
 *   getMenuEntries(roles)    — returns sidebar menu items filtered by role.
 */

import {
  CloudOffline,
  DashboardReference,
  DocumentTasks,
  Document,
  ListChecked,
  Search,
  SettingsAdjust,
  TableSplit,
  Tree,
} from '@carbon/icons-react';
import { Navigate, type RouteObject } from 'react-router-dom';

import Layout from '@/components/Layout';
import AcceptedSitesPage from '@/pages/AcceptedSites';
import AddTargetSitePage from '@/pages/AddTargetSite';
import AuthCallbackPage from '@/pages/AuthCallback';
import ChecklistSearchPage from '@/pages/ChecklistSearch';
import ChrChecklistPage from '@/pages/ChrChecklist';
import DashboardPage from '@/pages/Dashboard';
import GlobalErrorPage from '@/pages/GlobalError';
import LandingPage from '@/pages/Landing';
import MasterListAdminPage from '@/pages/MasterListAdmin';
import NotFoundPage from '@/pages/NotFound';
import OfflineListPage from '@/pages/OfflineList';
import ProtocolChecklistPage from '@/pages/ProtocolChecklist';
import RandomListPage from '@/pages/RandomList';
import ReportsPage from '@/pages/Reports';
import RoleErrorPage from '@/pages/RoleError';
import SiteDetailPage from '@/pages/SiteDetail';

import ProtectedRoute from './ProtectedRoute';

import { SITE_ROLES, type ROLE_TYPE } from '@/context/auth/types';

export type RouteDescription = {
  id: string;
  path: string;
  element: React.ReactNode;
  icon?: React.ComponentType;
  isSideMenu: boolean;
  children?: RouteDescription[];
  roles?: ROLE_TYPE[];
  /**
   * Limits who sees the sidebar entry without gating the route itself. Use it when the page must
   * stay reachable (e.g. /offline, which serves copies already on the device) but is pointless for
   * some roles. Ignored when `roles` is set.
   */
  menuRoles?: ROLE_TYPE[];
} & RouteObject;

export type MenuItem = Pick<RouteDescription, 'id' | 'path' | 'icon'> & {
  children?: MenuItem[];
};

// --- Route arrays --------------------------------------------------------

/** Unauthenticated routes — shown when the user is not logged in. */
export const PUBLIC_ROUTES: RouteDescription[] = [
  {
    path: '/',
    id: 'Landing',
    element: <LandingPage />,
    isSideMenu: false,
  },
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: <RoleErrorPage />,
    isSideMenu: false,
  },
  {
    // OAuth redirect target. AuthCallbackPage performs the authorization-code exchange, which is
    // what creates the session — hence its place in the PUBLIC table rather than the protected one.
    //
    // ORDER IS LOAD-BEARING: it must sit above the '*' catch-all below, which would otherwise match
    // the callback URL (arriving as /authCallback?code=…&state=…) and render Not Found before the
    // code could be spent.
    path: '/authCallback',
    id: 'Auth callback',
    element: <AuthCallbackPage />,
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'Not Found',
    element: <NotFoundPage />,
    isSideMenu: false,
  },
];

/** Authenticated routes — shown when the user is logged in. */
export const PROTECTED_ROUTES: RouteDescription[] = [
  {
    path: '/',
    id: 'RedirectWhileLoggedIn',
    element: <Navigate to="/dashboard" replace />,
    isSideMenu: false,
  },
  {
    // OAuth redirect target — once the session exists, bounce off the callback URL to home. (The
    // exchange itself happens on the public route above; this entry only catches a reload of the
    // callback URL by an already-signed-in user.)
    path: '/authCallback',
    id: 'Auth callback',
    element: <Navigate to="/dashboard" replace />,
    isSideMenu: false,
  },
  {
    path: '/dashboard',
    id: 'Dashboard',
    icon: DashboardReference,
    element: (
      <Layout>
        <DashboardPage />
      </Layout>
    ),
    isSideMenu: true,
  },
  {
    path: '/random-list',
    id: 'District Random List',
    icon: ListChecked,
    element: (
      <Layout>
        <RandomListPage />
      </Layout>
    ),
    isSideMenu: true,
    // Plus the Master List admin, read-only, to check the list they generated. The backend admits
    // them too (FrepAuthorities.RANDOM_LIST_VIEW); the page drops its Site Details links for them.
    roles: [...SITE_ROLES, 'FREP_MASTER_LIST_ADMIN'],
  },
  {
    path: '/accepted-sites',
    id: 'Accepted Sites',
    icon: TableSplit,
    element: (
      <Layout>
        <AcceptedSitesPage />
      </Layout>
    ),
    isSideMenu: true,
    roles: SITE_ROLES,
  },
  {
    // "Add target site" opening search, reached from Accepted Sites (?orgUnit=&orgUnitName=&year=).
    path: '/add-target-site',
    id: 'Add Target Site',
    icon: TableSplit,
    element: (
      <Layout>
        <AddTargetSitePage />
      </Layout>
    ),
    isSideMenu: false,
    roles: SITE_ROLES,
  },
  {
    // "Add Target Site" create flow: ?openingId=&orgUnit=&year=. Static segment wins over :id.
    path: '/site-detail/new',
    id: 'New Targeted Site',
    icon: DocumentTasks,
    element: (
      <Layout>
        <SiteDetailPage />
      </Layout>
    ),
    isSideMenu: false,
    roles: SITE_ROLES,
  },
  {
    path: '/site-detail/:id',
    id: 'Site Details',
    icon: DocumentTasks,
    element: (
      <Layout>
        <SiteDetailPage />
      </Layout>
    ),
    isSideMenu: false,
    roles: SITE_ROLES,
  },
  {
    path: '/protocol-checklists/slr/:id',
    id: 'Protocol Checklist',
    icon: Tree,
    element: (
      <Layout>
        <ProtocolChecklistPage />
      </Layout>
    ),
    isSideMenu: false,
    // Biodiversity: sys-admin or the (Bio-scoped) FREP_EDITOR. A CHR-only user can't open it. The
    // backend also gates the Bio reads (BIO_EDIT).
    roles: ['FREP_ADMINISTRATOR', 'FREP_EDITOR'],
  },
  {
    path: '/protocol-checklists/chr/:id',
    id: 'CHR Checklist',
    icon: Tree,
    element: (
      <Layout>
        <ChrChecklistPage />
      </Layout>
    ),
    isSideMenu: false,
    // CHR: sys-admin or any CHR district editor (coarse gate). The specific district is enforced on
    // the page (edit vs read-only) and by the backend read gate.
    roles: ['FREP_ADMINISTRATOR', 'FREP_CHR_EDITOR'],
  },
  {
    // One list for every protocol that can be taken offline. It reads the device's own IndexedDB
    // stores, so it carries no role gate: a user can only see copies they were already allowed to
    // take offline, and each row links to a detail page that is role-gated in its own right. A gate
    // here would instead lock people out of copies already sitting on their device.
    path: '/offline',
    id: 'Offline Checklists',
    icon: CloudOffline,
    element: (
      <Layout>
        <OfflineListPage />
      </Layout>
    ),
    isSideMenu: true,
    // Menu only, for the reason above. A Master List-only user can't take anything offline, so the
    // entry would only ever show an empty list.
    menuRoles: SITE_ROLES,
  },
  {
    // Superseded by /offline. Kept as redirects: both are bookmarkable, and the PWA shell caches
    // whatever path the user last had open.
    path: '/chr/offline',
    id: 'ChrOfflineRedirect',
    element: <Navigate to="/offline" replace />,
    isSideMenu: false,
  },
  {
    path: '/protocol-checklists/offline',
    id: 'BioOfflineRedirect',
    element: <Navigate to="/offline" replace />,
    isSideMenu: false,
  },
  {
    path: '/search/checklists',
    id: 'Checklist Search',
    icon: Search,
    element: (
      <Layout>
        <ChecklistSearchPage />
      </Layout>
    ),
    isSideMenu: true,
    roles: SITE_ROLES,
  },
  {
    path: '/exports',
    id: 'Exports',
    icon: Document,
    element: (
      <Layout>
        <ReportsPage />
      </Layout>
    ),
    isSideMenu: true,
    roles: SITE_ROLES,
  },
  {
    path: '/admin/master-list',
    id: 'Generate Master List',
    icon: SettingsAdjust,
    element: (
      <Layout>
        <MasterListAdminPage />
      </Layout>
    ),
    isSideMenu: true,
    // FREP_MASTER_LIST_ADMIN only. FREP_ADMINISTRATOR was taken off the Master List; the backend
    // (FrepAuthorities.MASTER_LIST_ADMIN) refuses it too.
    roles: ['FREP_MASTER_LIST_ADMIN'],
  },
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: (
      <Layout>
        <RoleErrorPage />
      </Layout>
    ),
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'Not Found',
    element: (
      <Layout>
        <NotFoundPage />
      </Layout>
    ),
    isSideMenu: false,
  },
];

// --- Helpers --------------------------------------------------------------

/** Returns sidebar menu items the user is allowed to see based on their roles. */
export const getMenuEntries = (roles: string[]): MenuItem[] => {
  return PROTECTED_ROUTES.filter((route) => route.isSideMenu)
    .filter((route) => {
      const allowed = route.roles ?? route.menuRoles;
      return !allowed || allowed.some((r) => roles.includes(r));
    })
    .map(({ id, path, icon }) => ({ id, path, icon }));
};

/** Returns the public (unauthenticated) route array. */
export const getPublicRoutes = (): RouteDescription[] => PUBLIC_ROUTES;

/**
 * Offline route set — served to unauthenticated users while the device is offline. The landing
 * page becomes the FREP IMS (which shows only the Offline Checklist option when logged out), plus
 * the routes that work without a network connection: the unified offline list and the CHR and SLR
 * checklist pages it links to (all device-local IndexedDB). The two superseded list paths stay in
 * the set so a cached bookmark still redirects rather than falling through to the catch-all.
 */
export const OFFLINE_PATHS = new Set([
  '/offline',
  '/chr/offline',
  '/protocol-checklists/chr/:id',
  '/protocol-checklists/offline',
  // Must match a PROTECTED_ROUTES `path` EXACTLY — this is a string-set filter, not a matcher. It
  // held '/protocol-checklists/:protocolType/:checklistId', the generic route from before the SLR
  // rename split it, so no route matched: offline, an SLR checklist fell through to the catch-all
  // and bounced to the landing page while CHR (whose path did match) worked. offlineRoutes.unit.test
  // now fails if any entry here names a route that does not exist.
  '/protocol-checklists/slr/:id',
]);
export const getOfflineRoutes = (): RouteDescription[] => [
  {
    path: '/',
    id: 'Landing',
    element: <LandingPage />,
    isSideMenu: false,
  },
  {
    path: '/dashboard',
    id: 'FREP IMS',
    element: (
      <Layout>
        <DashboardPage />
      </Layout>
    ),
    isSideMenu: false,
  },
  ...PROTECTED_ROUTES.filter((route) => OFFLINE_PATHS.has(route.path)),
  {
    path: '*',
    id: 'OfflineRedirect',
    element: <Navigate to="/" replace />,
    isSideMenu: false,
  },
];

/** Sidebar entries shown while offline / logged out — only the offline-capable routes. */
export const getOfflineMenuEntries = (): MenuItem[] =>
  PROTECTED_ROUTES.filter((route) => route.isSideMenu && OFFLINE_PATHS.has(route.path)).map(
    ({ id, path, icon }) => ({ id, path, icon }),
  );

/**
 * Returns the route set for an authenticated user who has no recognized FREP
 * role. They can reach the Layout-wrapped RoleErrorPage and nothing else;
 * every other path redirects to /unauthorized.
 */
export const getNoRoleRoutes = (): RouteDescription[] => [
  {
    path: '/unauthorized',
    id: 'Unauthorized',
    element: (
      <Layout>
        <RoleErrorPage />
      </Layout>
    ),
    isSideMenu: false,
  },
  {
    path: '*',
    id: 'UnauthorizedRedirect',
    element: <Navigate to="/unauthorized" replace />,
    isSideMenu: false,
  },
];

/** Returns the protected route array with role-gated routes wrapped in <ProtectedRoute>. */
export const getProtectedRoutes = (): RouteDescription[] => {
  return PROTECTED_ROUTES.map((route) => ({
    ...route,
    element: route.roles ? (
      <ProtectedRoute roles={route.roles}>{route.element}</ProtectedRoute>
    ) : (
      route.element
    ),
    errorElement: (
      <Layout>
        <GlobalErrorPage />
      </Layout>
    ),
  }));
};
