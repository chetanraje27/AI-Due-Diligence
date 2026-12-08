import { useState } from 'react';
import { useAuthStore } from '@/store/analysisStore';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';
import GoogleSignInButton from '@/components/ui/GoogleSignInButton';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

type FormData = z.infer<typeof schema>;

export default function SignInPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (_data: FormData) => {
    setApiError('');
    try {
      await login(_data.email, _data.password);
      const user = useAuthStore.getState().user;
      if (user?.is_verified === false) {
        navigate('/verify-pending');
        return;
      }
      navigate(user?.perspective ? '/projects' : '/role');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  return (
    <>
      <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-8 h-14">
        <Link to="/"><AbyssLogo size="sm" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
        <Link
          to="/signup"
          className="glass pressable rounded-full px-5 py-2 text-[13px] font-medium text-doc-text-secondary
            hover:border-[rgba(0,180,216,0.40)] hover:bg-[rgba(0,180,216,0.12)]"
        >
          Create account
        </Link>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-[420px]"
        >
          {/* Card */}
          <div
            className="glass-deep rounded-3xl p-8"
            style={{ boxShadow: 'var(--shadow-xl)' }}
          >
            {/* Heading */}
            <div className="mb-7 text-center">
              <h2
                className="font-display font-semibold text-[26px] leading-tight"
                style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
              >
                Welcome back
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Sign in to continue
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
              {apiError && (
                <div className="rounded-xl px-4 py-2.5 text-[13px] font-medium"
                  style={{ background: 'rgba(0,78,106,0.20)', color: 'var(--text-mid)', border: '1px solid rgba(0,180,216,0.15)' }}>
                  {apiError}
                </div>
              )}
              {/* Email */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="email"
                  className="text-[13px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...register('email')}
                  className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all
                    placeholder:text-doc-text-muted"
                  style={{
                    background: 'rgba(0,78,106,0.20)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.border = '1px solid rgba(0,180,216,0.60)';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,180,216,0.12)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.border = '1px solid var(--glass-border)';
                    e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
                  }}
                />
                {errors.email && (
                  <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                    {errors.email.message}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="text-[13px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[12px] transition-colors hover:opacity-80"
                    style={{ color: 'var(--teal)' }}
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    {...register('password')}
                    className="w-full rounded-xl px-4 py-2.5 pr-10 text-sm outline-none transition-all
                      placeholder:text-doc-text-muted"
                    style={{
                      background: 'rgba(0,78,106,0.20)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.border = '1px solid rgba(0,180,216,0.60)';
                      e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,180,216,0.12)';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.border = '1px solid var(--glass-border)';
                      e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                    {errors.password.message}
                  </p>
                )}
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="pressable mt-1 w-full rounded-xl py-2.5 text-sm font-semibold
                  transition-opacity disabled:opacity-60"
                style={{
                  background: 'var(--glow)',
                  color: 'var(--text-bright)',
                  boxShadow: 'var(--shadow-md)',
                }}
              >
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3">
              <div className="flex-1 h-px" style={{ background: 'var(--glass-border)' }} />
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>or</span>
              <div className="flex-1 h-px" style={{ background: 'var(--glass-border)' }} />
            </div>

            {/* Google */}
            <GoogleSignInButton />

            {/* Footer link */}
            <p className="mt-6 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
              Don't have an account?{' '}
              <Link
                to="/signup"
                className="font-medium transition-opacity hover:opacity-70"
                style={{ color: 'var(--teal)' }}
              >
                Sign up
              </Link>
            </p>
          </div>
        </motion.div>
      </main>
    </div>
    </>
  );
}
