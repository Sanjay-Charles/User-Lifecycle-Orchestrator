import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import App from './App';
import { authApi, dashboardApi, tokenStorage } from './services/api';

vi.mock('./services/api', async () => {
  const actual = await vi.importActual('./services/api');
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      me: vi.fn()
    },
    dashboardApi: {
      ...actual.dashboardApi,
      stats: vi.fn(),
      recentActivity: vi.fn()
    }
  };
});

describe('ULO Frontend Integration & RBAC UI', () => {
  beforeEach(() => {
    tokenStorage.clear();
    vi.clearAllMocks();
  });

  test('renders login view when unauthenticated', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>
    );
    expect(await screen.findByText(/User Lifecycle Orchestrator/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  test('Employee role hides admin navigation and blocks /users route with 403 UI', async () => {
    tokenStorage.set('mock-jwt');
    authApi.me.mockResolvedValue({
      user: {
        id: 5,
        fullName: 'Jane Employee',
        email: 'jane@ulo.local',
        department: 'Sales',
        designation: 'Rep',
        status: 'Active',
        mustChangePassword: false,
        roles: [{ id: 6, name: 'Employee' }],
        permissions: ['profile.read']
      }
    });

    render(
      <MemoryRouter initialEntries={['/users']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Access Restricted \(403\)/i)).toBeInTheDocument();
    expect(screen.queryByText('User Management')).not.toBeInTheDocument();
    expect(screen.queryByText('Audit Logs')).not.toBeInTheDocument();
  });

  test('Dashboard renders real API KPI stats when authenticated with permissions', async () => {
    tokenStorage.set('mock-jwt');
    authApi.me.mockResolvedValue({
      user: {
        id: 1,
        fullName: 'Super Admin',
        email: 'super@ulo.local',
        department: 'Security',
        designation: 'Super Admin',
        status: 'Active',
        mustChangePassword: false,
        roles: [{ id: 1, name: 'Super Admin' }],
        permissions: ['user.read', 'alert.view', 'audit.view', 'report.view']
      }
    });
    dashboardApi.stats.mockResolvedValue({
      generatedAt: '2026-12-05T15:00:00.000Z',
      users: {
        total: 12,
        active: 9,
        pending: 2,
        inactive: 0,
        deactivated: 1,
        locked: 0,
        recentlyOffboarded: 1
      },
      alerts: {
        total: 4,
        open: 2,
        investigating: 1,
        resolved: 1,
        highCriticalActive: 2
      },
      security: {
        recentLoginFailures24h: 3,
        recentLifecycleEvents30d: 7
      },
      charts: {
        usersByStatus: [],
        alertsBySeverity: [],
        lifecycleTrend: []
      }
    });
    dashboardApi.recentActivity.mockResolvedValue({
      auditActivity: [
        {
          id: 1,
          action: 'LIFECYCLE_ONBOARD',
          actor_email: 'super@ulo.local',
          description: 'Onboarded test user',
          status: 'SUCCESS',
          created_at: '2026-12-05T14:00:00.000Z'
        }
      ],
      lifecycleActivity: [],
      recentAlerts: []
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('12')).toBeInTheDocument();
    });
    expect(screen.getByText('LIFECYCLE_ONBOARD')).toBeInTheDocument();
    expect(screen.getByText('User Management')).toBeInTheDocument();
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
  });
});
