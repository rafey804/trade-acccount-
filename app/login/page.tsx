'use client';

// =============================================================================
// Login Page — Futuristic Cyberpunk HUD Access Terminal
// =============================================================================

import { useState, Suspense } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Cpu, Lock, User, AlertCircle, Loader2, ShieldCheck, Eye, EyeOff } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await signIn('credentials', {
      username,
      password,
      redirect: false,
    });

    if (result?.error) {
      setError('Invalid credentials. Access denied.');
      setLoading(false);
    } else {
      router.push(callbackUrl);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center relative overflow-hidden px-4 py-10 cyber-grid-bg"
      style={{ background: 'var(--bg)' }}
      data-theme="dark"
    >
      {/* Ambient Cyberpunk Glow Orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          animate={{ x: [0, 40, -25, 0], y: [0, -30, 20, 0], scale: [1, 1.15, 0.95, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full blur-[120px]"
          style={{ background: 'var(--cyber-cyan)', opacity: 0.12 }}
        />
        <motion.div
          animate={{ x: [0, -45, 25, 0], y: [0, 25, -40, 0], scale: [1, 0.9, 1.1, 1] }}
          transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
          className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full blur-[120px]"
          style={{ background: 'var(--cyber-magenta)', opacity: 0.10 }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md relative z-10"
      >
        {/* HUD Header Emblem */}
        <div className="flex flex-col items-center mb-7 text-center">
          <div className="relative mb-4">
            {/* Rotating outer radar ring */}
            <div
              className="absolute -inset-2 rounded-full animate-radar-spin-slow pointer-events-none"
              style={{
                border: '1px dashed rgba(0, 240, 255, 0.35)',
              }}
            />
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.15, type: 'spring', stiffness: 220 }}
              className="w-16 h-16 rounded-2xl flex items-center justify-center relative"
              style={{
                background: 'linear-gradient(135deg, var(--cyber-cyan-dim), var(--cyber-magenta-dim))',
                border: '1px solid rgba(0, 240, 255, 0.45)',
                boxShadow: '0 0 30px var(--cyber-cyan-dim)',
              }}
            >
              <Cpu size={30} style={{ color: 'var(--cyber-cyan)' }} />
            </motion.div>
          </div>

          <span
            className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] mb-1.5"
            style={{ color: 'var(--cyber-cyan)' }}
          >
            EXNESS // TCC COMMAND v2.0
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight gradient-text-cyber">
            TRADER COMMAND CENTER
          </h1>
          <p className="text-xs font-mono mt-1.5" style={{ color: 'var(--fg-3)' }}>
            AUTHENTICATE TO INITIALIZE HUD TERMINAL
          </p>
        </div>

        {/* Glassmorphism HUD Login Card */}
        <div className="cyber-card-glow hud-corners cyber-scan-line !p-6 sm:!p-7">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Error message */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2.5 p-3 rounded-xl text-xs font-mono font-semibold"
                style={{
                  background: 'var(--loss-dim)',
                  border: '1px solid rgba(255, 59, 92, 0.35)',
                  color: 'var(--loss)',
                }}
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            {/* Username */}
            <div>
              <label
                htmlFor="login-username"
                className="block text-[10px] font-mono font-bold uppercase tracking-widest mb-2"
                style={{ color: 'var(--cyber-cyan)' }}
              >
                Operator ID
              </label>
              <div className="relative flex items-center">
                <User
                  size={16}
                  className="absolute left-3.5 pointer-events-none"
                  style={{ color: 'var(--cyber-cyan)' }}
                />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="form-input font-mono text-sm"
                  style={{ paddingLeft: '2.65rem' }}
                  placeholder="Enter username"
                  required
                  autoFocus
                  autoComplete="username"
                  id="login-username"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-[10px] font-mono font-bold uppercase tracking-widest mb-2"
                style={{ color: 'var(--cyber-cyan)' }}
              >
                Access Key
              </label>
              <div className="relative flex items-center">
                <Lock
                  size={16}
                  className="absolute left-3.5 pointer-events-none"
                  style={{ color: 'var(--cyber-cyan)' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="form-input font-mono text-sm"
                  style={{ paddingLeft: '2.65rem', paddingRight: '2.65rem' }}
                  placeholder="Enter password"
                  required
                  autoComplete="current-password"
                  id="login-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 p-1 rounded-md transition-colors cursor-pointer"
                  style={{ color: 'var(--fg-3)' }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="btn-cyber w-full !py-3 !text-xs justify-center"
              id="login-submit"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>VERIFYING CREDENTIALS...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>INITIALIZE SESSION</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Security note */}
        <p className="text-center text-[10px] font-mono uppercase tracking-widest mt-6" style={{ color: 'var(--fg-3)' }}>
          ENCRYPTED SINGLE-OPERATOR TERMINAL // PRIVATE ACCESS ONLY
        </p>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen flex items-center justify-center font-mono text-xs uppercase tracking-widest"
          style={{ background: '#05070D', color: '#00F0FF' }}
        >
          LOADING HUD TERMINAL...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
