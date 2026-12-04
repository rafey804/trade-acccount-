'use client';

// =============================================================================
// App Shell — Cyberpunk HUD Layout, synced with Sidebar collapse state
// =============================================================================

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import Sidebar from './Sidebar';
import Ticker from '@/components/ui/Ticker';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login';
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <SessionProvider>
      {isLoginPage ? (
        <>{children}</>
      ) : (
        <div className="flex min-h-screen cyber-grid-bg" style={{ background: 'var(--bg)' }}>
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          />
          {/* Main — dynamically syncs left padding with sidebar width */}
          <main
            className={`flex-1 min-w-0 pb-24 md:pb-8 min-h-screen flex flex-col transition-[padding] duration-300 ease-out ${
              sidebarCollapsed ? 'md:pl-[68px]' : 'md:pl-[228px]'
            }`}
          >
            <div className="max-w-[1520px] mx-auto px-3 py-3 sm:p-5 lg:p-7 w-full flex-1 flex flex-col">
              <div
                className="mb-5 rounded-xl overflow-hidden shrink-0"
                style={{
                  border: '1px solid var(--cyber-border)',
                  boxShadow: '0 0 20px rgba(0, 240, 255, 0.06)',
                }}
              >
                <Ticker />
              </div>
              <div className="flex-1 min-w-0">
                {children}
              </div>
            </div>
          </main>
        </div>
      )}
    </SessionProvider>
  );
}
