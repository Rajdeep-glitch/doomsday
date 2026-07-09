'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Cat, Menu, X, Star, Settings, Search } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export function NavBar() {
  const path = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Handle window resizing for responsive navigation
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setMobileMenuOpen(false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close mobile menu when route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  const navLink = (href: string, label: string) => {
    const active = path === href || (href !== '/' && path.startsWith(href));
    return (
      <Link
        href={href}
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: active ? 'var(--accent-blue)' : 'var(--text-secondary)',
          textDecoration: 'none',
          padding: '6px 12px',
          borderRadius: 'var(--radius-md)',
          background: active ? 'var(--accent-blue-bg)' : 'transparent',
          border: active ? '1px solid rgba(59,130,246,0.2)' : '1px solid transparent',
          transition: 'all 0.15s ease',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
        onMouseEnter={e => {
          if (!active) {
            (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)';
            (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)';
          }
        }}
        onMouseLeave={e => {
          if (!active) {
            (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)';
            (e.currentTarget as HTMLElement).style.background = 'transparent';
          }
        }}
      >
        {label}
      </Link>
    );
  };

  return (
    <>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 200,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          height: 60,
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* Left: Logo & Links */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            <div
              style={{
                width: 32, height: 32,
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-blue)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 0 12px var(--accent-blue-glow)',
              }}
            >
              <Cat size={18} color="#fff" />
            </div>
            <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              Daddy&apos;s Data
            </span>
          </Link>

          {!isMobile && (
            <>
              <div style={{ width: 1, height: 18, background: 'var(--border-subtle)' }} />
              <nav style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {navLink('/', 'Search')}
                {navLink('/technologies', 'All Technologies')}
                {navLink('/favorites', 'Favorites')}
                {navLink('/settings', 'Developer API')}
              </nav>
            </>
          )}
        </div>

        {/* Right: Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Live Status indicator */}
          {!isMobile && (
            <div
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 10px',
                background: 'var(--accent-green-bg)',
                border: '1px solid rgba(52,211,153,0.15)',
                borderRadius: 100,
              }}
            >
              <div className="live-dot" />
              <span style={{ fontSize: 11, color: 'var(--accent-green)', fontWeight: 600, letterSpacing: '0.02em' }}>API LIVE</span>
            </div>
          )}

          <ThemeToggle />

          {/* Mobile hamburger button */}
          {isMobile && (
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              style={{
                width: 36, height: 36,
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          style={{
            position: 'fixed',
            top: 60,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'var(--bg-base)',
            zIndex: 199,
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                fontSize: 15, fontWeight: 600, color: path === '/' ? 'var(--accent-blue)' : 'var(--text-primary)',
                padding: '12px 16px', background: path === '/' ? 'var(--accent-blue-bg)' : 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textDecoration: 'none',
              }}
            >
              🔍 Search Engine
            </Link>
            <Link
              href="/technologies"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                fontSize: 15, fontWeight: 600, color: path === '/technologies' ? 'var(--accent-blue)' : 'var(--text-primary)',
                padding: '12px 16px', background: path === '/technologies' ? 'var(--accent-blue-bg)' : 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textDecoration: 'none',
              }}
            >
              📦 Browse Technologies
            </Link>
            <Link
              href="/favorites"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                fontSize: 15, fontWeight: 600, color: path === '/favorites' ? 'var(--accent-blue)' : 'var(--text-primary)',
                padding: '12px 16px', background: path === '/favorites' ? 'var(--accent-blue-bg)' : 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textDecoration: 'none',
              }}
            >
              ⭐️ Bookmarked Favorites
            </Link>
            <Link
              href="/settings"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                fontSize: 15, fontWeight: 600, color: path === '/settings' ? 'var(--accent-blue)' : 'var(--text-primary)',
                padding: '12px 16px', background: path === '/settings' ? 'var(--accent-blue-bg)' : 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textDecoration: 'none',
              }}
            >
              🛠 Developer API
            </Link>
          </div>

          <div
            style={{
              marginTop: 'auto',
              padding: 16,
              background: 'var(--bg-surface)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            <div className="live-dot" />
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>API REST Connection Active</span>
          </div>
        </div>
      )}
    </>
  );
}
