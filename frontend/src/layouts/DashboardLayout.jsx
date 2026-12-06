import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  FileBarChart2,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  ShieldAlert,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/profile', label: 'My Profile & Access', icon: UserCheck }
    ]
  },
  {
    label: 'Identity & RBAC',
    items: [
      { to: '/users', label: 'User Management', icon: Users, permission: 'user.read' },
      { to: '/users/new', label: 'Add User', icon: UserPlus, permission: 'user.create' },
      {
        to: '/roles',
        label: 'Role Management',
        icon: Shield,
        anyPermission: ['role.manage', 'role.assign', 'user.read']
      },
      {
        to: '/permissions',
        label: 'Permission Management',
        icon: KeyRound,
        anyPermission: ['permission.manage', 'role.manage']
      }
    ]
  },
  {
    label: 'Lifecycle Automation',
    items: [
      { to: '/lifecycle/onboard', label: 'Onboarding', icon: UserPlus, permission: 'lifecycle.onboard' },
      { to: '/lifecycle/modify-role', label: 'Role Modification', icon: UserCog, permission: 'lifecycle.modify' },
      { to: '/lifecycle/offboard', label: 'Offboarding', icon: UserMinus, permission: 'lifecycle.offboard' }
    ]
  },
  {
    label: 'Security & Governance',
    items: [
      { to: '/security/monitoring', label: 'Security Monitoring', icon: Activity, permission: 'alert.view' },
      { to: '/security/alerts', label: 'Security Alerts', icon: AlertTriangle, permission: 'alert.view' },
      { to: '/audit-logs', label: 'Audit Logs', icon: FileCheck2, permission: 'audit.view' },
      { to: '/reports', label: 'Reports & CSV', icon: FileBarChart2, permission: 'report.view' }
    ]
  }
];

export default function DashboardLayout() {
  const { user, logout, hasPermission, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const canSeeItem = (item) => {
    if (item.permission) return hasPermission(item.permission);
    if (item.anyPermission) return hasAnyPermission(item.anyPermission);
    return true;
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 border-r border-slate-800">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">ULO IAM</p>
            <p className="text-[11px] text-slate-400">Lifecycle Orchestrator</p>
          </div>
        </div>
        <button
          type="button"
          className="lg:hidden rounded p-1 text-slate-400 hover:text-white"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(canSeeItem);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
              <div className="mt-1.5 space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                            : 'text-slate-300 hover:bg-navy-800 hover:text-white border border-transparent'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-3">
        <div className="rounded-lg bg-navy-950/70 border border-slate-800 p-3">
          <p className="text-xs font-semibold text-white truncate">{user?.fullName}</p>
          <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {user?.roles?.map((r) => (
              <span
                key={r.id}
                className="rounded bg-blue-500/15 border border-blue-500/30 px-1.5 py-0.5 text-[10px] font-medium text-blue-300"
              >
                {r.name}
              </span>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <NavLink
            to="/change-password"
            onClick={() => setMobileOpen(false)}
            className="flex-1 rounded-lg border border-slate-700 bg-navy-800 px-3 py-1.5 text-center text-xs font-medium text-slate-300 hover:bg-navy-700"
          >
            Password
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/40"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-navy-900/90 backdrop-blur px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden rounded-lg border border-slate-700 bg-navy-800 p-2 text-slate-300"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-medium text-slate-400">
              Identity &amp; Access Governance Platform (UTC)
            </span>
          </div>
          <div className="text-xs text-slate-400">
            Active Permissions:{' '}
            <span className="font-semibold text-blue-300">{user?.permissions?.length || 0}</span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
