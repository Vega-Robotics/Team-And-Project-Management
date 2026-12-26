import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Users,
  Clock,
  ClipboardList,
  BarChart3,
  CalendarOff,
  Wallet,
  Cpu,
  FileText,
  Bell,
  ShieldCheck,
  Settings,
  UserCircle,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen, onLogout }) {
  const { isAdmin, isAdminOrManager, canAccessPayments } = useAuth();

  const adminGroups = [
    {
      label: 'Workspace',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/tasks', label: 'Tasks', icon: CheckSquare },
        { to: '/members', label: 'Team Members', icon: Users },
      ],
    },
    {
      label: 'Operations',
      items: [
        { to: '/attendance', label: 'Attendance', icon: Clock },
        { to: '/daily-updates', label: 'Daily Updates', icon: ClipboardList },
        { to: '/reports', label: 'Reports', icon: BarChart3 },
        { to: '/leave', label: 'Leave Requests', icon: CalendarOff },
      ],
    },
    {
      label: 'Resources & Finance',
      items: [
        ...(canAccessPayments ? [{ to: '/payments', label: 'Payments', icon: Wallet }] : []),
        { to: '/resources', label: 'Resources & Assets', icon: Cpu },
        { to: '/documents', label: 'Documents', icon: FileText },
      ],
    },
    {
      label: 'Administration',
      items: [
        { to: '/notifications', label: 'Notifications', icon: Bell },
        ...(isAdmin ? [{ to: '/audit-logs', label: 'Audit Logs', icon: ShieldCheck }] : []),
        { to: '/profile', label: 'My Profile', icon: UserCircle },
        ...(isAdmin ? [{ to: '/settings', label: 'Settings', icon: Settings }] : []),
      ],
    },
  ];

  const memberGroups = [
    {
      label: 'My Workspace',
      items: [
        { to: '/member-dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/projects', label: 'My Projects', icon: FolderKanban },
        { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
        { to: '/attendance', label: 'Attendance', icon: Clock },
      ],
    },
    {
      label: 'Reporting',
      items: [
        { to: '/daily-updates', label: 'Daily Updates', icon: ClipboardList },
        { to: '/daily-updates?type=weekly', label: 'Weekly Reports', icon: BarChart3 },
        { to: '/documents', label: 'Documents', icon: FileText },
      ],
    },
    {
      label: 'Personal',
      items: [
        { to: '/leave', label: 'Leave Requests', icon: CalendarOff },
        { to: '/payments', label: 'My Payments', icon: Wallet },
        { to: '/notifications', label: 'Notifications', icon: Bell },
        { to: '/profile', label: 'My Profile', icon: UserCircle },
      ],
    },
  ];

  const groups = isAdminOrManager ? adminGroups : memberGroups;

  const content = (
    <div className="flex flex-col h-full bg-navy-900 text-slate-200 border-r border-navy-800/70">
      {/* Brand */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-navy-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-navy-500 flex items-center justify-center font-bold text-white shrink-0 shadow-md">
            V
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-bold text-white text-sm leading-tight truncate">Vega Robotics</p>
              <p className="text-[10px] text-slate-400 truncate">Pvt Ltd · PM Suite</p>
            </div>
          )}
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400/80">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/dashboard' || item.to === '/member-dashboard'}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-gradient-to-r from-brand-600/90 to-navy-600/90 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-navy-800/80 space-y-1 shrink-0">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex w-full items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:bg-navy-800 hover:text-white transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4 shrink-0" /> : <ChevronLeft className="w-4 h-4 shrink-0" />}
          {!collapsed && <span>Collapse sidebar</span>}
        </button>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-red-300 hover:bg-red-500/15 hover:text-red-200 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-20' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full">{content}</div>
        </div>
      )}
    </>
  );
}

