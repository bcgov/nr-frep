import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DashboardPage from './index';

// Mutable so a case can drop the mailbox; the component reads it per render.
const { envMock } = vi.hoisted(() => ({ envMock: {} as Record<string, string> }));
vi.mock('@/env', () => ({ env: envMock }));

vi.mock('@/context/auth/useAuth', () => ({ useAuth: () => ({ isLoggedIn: true }) }));
const authzMock = vi.hoisted(() => ({ isMasterListAdmin: false, canUseSiteScreens: true }));
vi.mock('@/hooks/useAuthorization', () => ({ useAuthorization: () => authzMock }));
vi.mock('@/hooks/useOnlineStatus', () => ({ useOnlineStatus: () => true }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );

describe('DashboardPage — welcome banner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    envMock.VITE_SUPPORT_EMAIL = 'frep@gov.bc.ca';
  });
  afterEach(() => window.localStorage.clear());

  it('greets the user and points them at the support mailbox', () => {
    renderPage();

    expect(screen.getByText('Welcome to the new FREP IMS!')).toBeTruthy();
    // The same shared mailbox the side nav's "Report an issue" uses, shown as its own address.
    expect(screen.getByRole('link', { name: 'frep@gov.bc.ca' }).getAttribute('href')).toBe(
      'mailto:frep@gov.bc.ca',
    );
  });

  it('stays closed once it has been dismissed', async () => {
    const { unmount } = renderPage();

    await userEvent.click(screen.getByRole('button', { name: /close notification/i }));
    expect(screen.queryByTestId('dashboard-welcome')).toBeNull();

    // A welcome that returns on every visit to the dashboard is not really dismissible.
    unmount();
    renderPage();
    expect(screen.queryByTestId('dashboard-welcome')).toBeNull();
  });

  it('drops the invitation when no support mailbox is configured', () => {
    // Same rule as the side nav: no mailbox, no mailto: that goes nowhere.
    delete envMock.VITE_SUPPORT_EMAIL;
    renderPage();

    expect(screen.getByText('Welcome to the new FREP IMS!')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /@/ })).toBeNull();
    expect(screen.getByText(/Your feedback helps us improve the system\./)).toBeTruthy();
  });
});

describe('DashboardPage — tiles by role', () => {
  const tileTitles = () =>
    [
      'District Random List',
      'Accepted Sites',
      'Checklist Search',
      'Exports',
      'Generate Master List',
    ].filter((title) => screen.queryByText(title) !== null);

  afterEach(() => {
    authzMock.isMasterListAdmin = false;
    authzMock.canUseSiteScreens = true;
  });

  it('shows a site-role user every site tile but not Generate Master List', () => {
    renderPage();

    expect(screen.getByText(/drill into individual site details/)).toBeTruthy();

    expect(tileTitles()).toEqual([
      'District Random List',
      'Accepted Sites',
      'Checklist Search',
      'Exports',
    ]);
  });

  it('shows a Master List-only user the Random List and Generate Master List tiles', () => {
    authzMock.isMasterListAdmin = true;
    authzMock.canUseSiteScreens = false;
    renderPage();

    expect(tileTitles()).toEqual(['District Random List', 'Generate Master List']);
    // They can't open Site Details, so the tile mustn't promise it.
    expect(screen.queryByText(/drill into individual site details/)).toBeNull();
    expect(screen.getByText(/and export them to CSV\./)).toBeTruthy();
  });

  it('shows a user holding both kinds of role every tile', () => {
    authzMock.isMasterListAdmin = true;
    renderPage();

    expect(tileTitles()).toHaveLength(5);
  });
});

describe('DashboardPage — tile layout', () => {
  afterEach(() => {
    authzMock.isMasterListAdmin = false;
    authzMock.canUseSiteScreens = true;
  });

  it('packs a short row of tiles together instead of spreading them across the page', () => {
    // A Master List-only user has two tiles. The grid used to stretch each column to half the row
    // while the tile inside stayed capped, leaving a wide empty gulf between the two.
    authzMock.isMasterListAdmin = true;
    authzMock.canUseSiteScreens = false;
    document.body.style.width = '1600px';
    renderPage();

    const [first, second] = ['District Random List', 'Generate Master List'].map((name) =>
      screen.getByText(name).closest('.dashboard__tile')!.getBoundingClientRect(),
    );
    const gap = second.left - first.right;
    // 1.5rem grid gap at the default 16px root size; a few px of slack for rounding.
    expect(gap).toBeGreaterThan(20);
    expect(gap).toBeLessThan(30);
    expect(second.top).toBe(first.top);
    document.body.style.width = '';
  });
});
