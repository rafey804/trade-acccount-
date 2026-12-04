'use client';

// =============================================================================
// Sidebar — Futuristic Cyberpunk HUD Navigation + Responsive Mobile Drawer
// =============================================================================

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  LogOut,
  ChevronLeft,
  ChevronRight,
  History,
  ShieldCheck,
  Target,
  StickyNote,
  FlaskConical,
  Cpu,
  Menu,
  X,
} from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useState } from 'react';
import ThemeToggle from './ThemeToggle';

const navItems = [
  { name: 'Dashboard',      href: '/dashboard',     icon: LayoutDashboard },
  { name: 'Strategy',       href: '/strategy',      icon: Target },
  { name: 'Discipline',     href: '/discipline',    icon: ShieldCheck },
  { name: 'Notes',          href: '/notes',         icon: StickyNote },
  { name: 'Journal',        href: '/journal',       icon: BookOpen },
  { name: 'Exness History', href: '/trade-history', icon: History },
  { name: 'Analytics',      href: '/analytics',     icon: BarChart3 },
  { name: 'Backtest Lab',   href: '/backtest-lab',  icon: FlaskConical },
];

const mobilePrimaryHrefs = ['/dashboard', '/journal', '/analytics', '/backtest-lab'];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export default function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobilePrimaryItems = navItems.filter((item) => mobilePrimaryHrefs.includes(item.href));

  return (
    <>
      {/* ── Desktop HUD Sidebar ─────────────────────────────────── */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 68 : 228 }}
        transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
        className="hidden md:flex flex-col fixed left-0 top-0 h-screen z-40 overflow-hidden backdrop-blur-xl"
        style={{
          background: 'var(--cyber-surface)',
          borderRight: '1px solid var(--cyber-border)',
          boxShadow: '4px 0 30px rgba(0, 0, 0, 0.35)',
        }}
        id="sidebar"
      >
        {/* Brand row */}
        <div
          className="flex items-center gap-3 px-4 h-14 shrink-0"
          style={{ borderBottom: '1px solid var(--cyber-border)' }}
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 relative"
            style={{
              background: 'var(--cyber-cyan-dim)',
              border: '1px solid rgba(0, 240, 255, 0.35)',
              boxShadow: '0 0 14px var(--cyber-cyan-dim)',
            }}
          >
            <Cpu size={16} style={{ color: 'var(--cyber-cyan)' }} />
            <span
              className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-pulse-dot"
              style={{ background: 'var(--cyber-cyan)', boxShadow: '0 0 8px var(--cyber-cyan)' }}
            />
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={{ duration: 0.15 }}
                className="min-w-0"
              >
                <p className="text-xs font-black tracking-wider uppercase gradient-text-cyber whitespace-nowrap">
                  TCC // HUD
                </p>
                <p className="text-[9px] font-mono tracking-widest uppercase" style={{ color: 'var(--fg-3)' }}>
                  COMMAND v2.0
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.name : undefined}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group ${
                  collapsed ? 'justify-center' : ''
                }`}
                style={{
                  background: isActive ? 'var(--cyber-cyan-dim)' : 'transparent',
                  color: isActive ? 'var(--cyber-cyan)' : 'var(--fg-2)',
                  border: isActive ? '1px solid rgba(0, 240, 255, 0.25)' : '1px solid transparent',
                  boxShadow: isActive ? '0 0 16px rgba(0, 240, 255, 0.12)' : 'none',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--surface-2)';
                }}
                onMouseLeave={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent';
                }}
                id={`nav-${item.name.toLowerCase().replace(/\s/g, '-')}`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-bar"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full"
                    style={{
                      background: 'var(--cyber-cyan)',
                      boxShadow: '0 0 10px var(--cyber-cyan)',
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  />
                )}

                <Icon size={17} strokeWidth={isActive ? 2.4 : 1.9} className="shrink-0" />

                <AnimatePresence>
                  {!collapsed && (
                    <motion.span
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.15 }}
                      className="text-[13px] font-semibold tracking-tight whitespace-nowrap"
                    >
                      {item.name}
                    </motion.span>
                  )}
                </AnimatePresence>
              </Link>
            );
          })}
        </nav>

        {/* Bottom controls */}
        <div
          className="px-2.5 py-3 space-y-1.5 shrink-0"
          style={{ borderTop: '1px solid var(--cyber-border)' }}
        >
          {/* Theme toggle */}
          <div className={`flex items-center ${collapsed ? 'justify-center py-1' : 'gap-3 px-3 py-1'}`}>
            <ThemeToggle />
            <AnimatePresence>
              {!collapsed && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-[11px] font-mono uppercase tracking-wider"
                  style={{ color: 'var(--fg-3)' }}
                >
                  HUD Theme
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Sign Out */}
          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            title={collapsed ? 'Sign out' : undefined}
            className={`flex items-center gap-3 w-full px-3 py-2 rounded-xl transition-colors duration-200 cursor-pointer text-left ${
              collapsed ? 'justify-center' : ''
            }`}
            style={{ color: 'var(--fg-3)' }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.color = 'var(--loss)';
              (e.currentTarget as HTMLElement).style.background = 'var(--loss-dim)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.color = 'var(--fg-3)';
              (e.currentTarget as HTMLElement).style.background = 'transparent';
            }}
            id="logout-button"
          >
            <LogOut size={16} strokeWidth={2} className="shrink-0" />
            <AnimatePresence>
              {!collapsed && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-[13px] font-medium"
                >
                  Sign out
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* Collapse toggle */}
          <button
            onClick={onToggleCollapse}
            className="flex items-center justify-center w-full py-2 rounded-xl transition-colors duration-200 cursor-pointer"
            style={{ color: 'var(--cyber-cyan)', background: 'var(--cyber-cyan-dim)' }}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>
      </motion.aside>

      {/* ── Mobile Bottom HUD Dock (4 core + More drawer) ───────── */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around px-2 py-2 backdrop-blur-xl"
        style={{
          background: 'var(--cyber-surface)',
          borderTop: '1px solid var(--cyber-border)',
          boxShadow: '0 -8px 28px rgba(0, 0, 0, 0.45)',
        }}
        id="mobile-nav"
      >
        {mobilePrimaryItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          const Icon = item.icon;
          const shortLabel = item.name === 'Backtest Lab' ? 'Backtest' : item.name;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="flex flex-col items-center gap-1 px-3 py-1 rounded-xl transition-all duration-200"
              style={{
                color: isActive ? 'var(--cyber-cyan)' : 'var(--fg-3)',
                background: isActive ? 'var(--cyber-cyan-dim)' : 'transparent',
              }}
            >
              <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] font-semibold tracking-wide">{shortLabel}</span>
            </Link>
          );
        })}

        <button
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="flex flex-col items-center gap-1 px-3 py-1 rounded-xl transition-all duration-200 cursor-pointer"
          style={{
            color: mobileMenuOpen ? 'var(--cyber-magenta)' : 'var(--fg-3)',
            background: mobileMenuOpen ? 'var(--cyber-magenta-dim)' : 'transparent',
          }}
          aria-label="Open navigation menu"
        >
          {mobileMenuOpen ? <X size={18} strokeWidth={2.4} /> : <Menu size={18} strokeWidth={2} />}
          <span className="text-[10px] font-semibold tracking-wide">More</span>
        </button>
      </nav>

      {/* ── Mobile Slide-up HUD Drawer ──────────────────────────── */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden fixed inset-0 z-30 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden fixed bottom-[64px] left-3 right-3 z-40 rounded-2xl p-4 backdrop-blur-2xl"
              style={{
                background: 'var(--surface-solid)',
                border: '1px solid var(--cyber-border)',
                boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.6), 0 0 24px var(--cyber-cyan-dim)',
              }}
            >
              <div className="flex items-center justify-between mb-3 pb-2" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="text-[11px] font-mono font-bold uppercase tracking-widest neon-text-cyan">
                  TCC // COMMAND MENU
                </span>
                <div className="flex items-center gap-2">
                  <ThemeToggle />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {navItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all"
                      style={{
                        background: isActive ? 'var(--cyber-cyan-dim)' : 'var(--surface-2)',
                        color: isActive ? 'var(--cyber-cyan)' : 'var(--fg-2)',
                        border: isActive ? '1px solid rgba(0, 240, 255, 0.3)' : '1px solid var(--border)',
                      }}
                    >
                      <Icon size={15} />
                      <span className="truncate">{item.name}</span>
                    </Link>
                  );
                })}
              </div>
              <button
                onClick={() => signOut({ callbackUrl: '/login' })}
                className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  background: 'var(--loss-dim)',
                  color: 'var(--loss)',
                  border: '1px solid rgba(255, 59, 92, 0.25)',
                }}
              >
                <LogOut size={14} />
                Sign out
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
