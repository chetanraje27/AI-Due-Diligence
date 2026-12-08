import { useState } from 'react';
import { useAuthStore } from '@/store/analysisStore';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Check } from 'lucide-react';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';
import GoogleSignInButton from '@/components/ui/GoogleSignInButton';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';

const schema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
  agree: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms' }) }),
});

type FormData = z.infer<typeof schema>;

const inputStyle = {
  background: 'rgba(22,28,36,0.80)',
  border: '1px solid var(--glass-border)',
  color: 'var(--text-bright)',
  boxShadow: 'var(--shadow-sm)',
};

const inputFocus = {
  border: '1px solid rgba(0,180,216,0.60)',
  boxShadow: '0 0 0 3px rgba(0,180,216,0.12)',
};

function StrengthBar({ password }: { password: string }) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const colors = ['rgba(0,78,106,0.55)', 'rgba(0,180,216,0.65)', 'rgba(0,212,255,0.75)', 'var(--ray)'];
  const labels = ['Weak', 'Fair', 'Good', 'Strong'];

  if (!password) return null;

  return (
    <div className="flex flex-col gap-1.5 mt-1">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex-1 h-1 rounded-full transition-all duration-300"
            style={{
              background: i < score ? colors[score - 1] : 'rgba(0,78,106,0.25)',
            }}
          />
        ))}
      </div>
      {score > 0 && (
        <p className="text-[11px]" style={{ color: colors[score - 1] }}>
          {labels[score - 1]}
        </p>
      )}
    </div>
  );
}

export default function SignUpPage() {
  const navigate = useNavigate();
  const { register: doRegister } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const passwordValue = watch('password', '');

  const onSubmit = async (_data: FormData) => {
    setApiError('');
    try {
      await doRegister(_data.name, _data.email, _data.password);
      navigate('/verify-pending'); // Must verify email before using app
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <>
      <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
        {/* Top bar */}
        <header className="relative z-10 flex items-center justify-between px-8 h-14" style={{ background: 'transparent' }}>
        <Link to="/"><AbyssLogo size="sm" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/signin" className="glass pressable rounded-full px-5 py-2 text-[13px] font-medium text-doc-text-secondary hover:border-[rgba(0,180,216,0.40)] hover:bg-[rgba(0,180,216,0.12)]">
            Sign in
          </Link>
        </div>
        </header>

        {/* Main */}
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12">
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
                Create your account
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Start analysing documents for free
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
              {apiError && (
                <div className="rounded-xl px-4 py-2.5 text-[13px] font-medium"
                  style={{ background: 'rgba(0,78,106,0.20)', color: 'var(--text-mid)', border: '1px solid rgba(0,180,216,0.15)' }}>
                  {apiError}
                </div>
              )}
              {/* Name */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="name"
                  className="text-[13px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Full name
                </label>
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Jane Smith"
                  {...register('name')}
                  className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all
                    placeholder:text-doc-text-muted"
                  style={inputStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, inputFocus)}
                  onBlur={(e) => Object.assign(e.currentTarget.style, inputStyle)}
                />
                {errors.name && (
                  <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                    {errors.name.message}
                  </p>
                )}
              </div>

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
                  style={inputStyle}
                  onFocus={(e) => Object.assign(e.currentTarget.style, inputFocus)}
                  onBlur={(e) => Object.assign(e.currentTarget.style, inputStyle)}
                />
                {errors.email && (
                  <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                    {errors.email.message}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="password"
                  className="text-[13px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Min. 8 characters"
                    {...register('password')}
                    className="w-full rounded-xl px-4 py-2.5 pr-10 text-sm outline-none transition-all
                      placeholder:text-doc-text-muted"
                    style={inputStyle}
                    onFocus={(e) => Object.assign(e.currentTarget.style, inputFocus)}
                    onBlur={(e) => Object.assign(e.currentTarget.style, inputStyle)}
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
                <StrengthBar password={passwordValue} />
                {/* Password requirements checklist */}
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                  {[
                    { label: '8+ chars', met: passwordValue.length >= 8 },
                    { label: 'Uppercase', met: /[A-Z]/.test(passwordValue) },
                    { label: 'Number', met: /[0-9]/.test(passwordValue) },
                  ].map(r => (
                    <span key={r.label} className="flex items-center gap-1 text-[10px]"
                      style={{ color: r.met ? '#4ade80' : 'var(--text-abyss)' }}>
                      {r.met ? '✓' : '○'} {r.label}
                    </span>
                  ))}
                </div>
                {errors.password && (
                  <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                    {errors.password.message}
                  </p>
                )}
              </div>

              {/* Terms */}
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <div className="relative mt-0.5 flex-shrink-0">
                  <input
                    id="agree"
                    type="checkbox"
                    {...register('agree')}
                    className="sr-only peer"
                  />
                  <div
                    className="w-4 h-4 rounded flex items-center justify-center transition-all
                      peer-checked:opacity-100"
                    style={{
                      border: '1.5px solid var(--glass-border)',
                      background: 'rgba(22,28,36,0.80)',
                    }}
                  >
                    <Check size={10} strokeWidth={3} style={{ color: 'var(--glow)', opacity: 0 }} className="peer-checked:opacity-100" />
                  </div>
                </div>
                <span className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  I agree to the{' '}
                  <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:opacity-70" style={{ color: 'var(--glow)' }}>
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:opacity-70" style={{ color: 'var(--glow)' }}>
                    Privacy Policy
                  </a>
                </span>
              </label>
              {errors.agree && (
                <p className="text-[12px] -mt-2" style={{ color: 'var(--text-mid)' }}>
                  {errors.agree.message}
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="pressable mt-1 w-full rounded-xl py-2.5 text-sm font-semibold text-white
                  transition-opacity disabled:opacity-60"
                style={{
                  background: 'var(--glow)',
                  boxShadow: 'var(--shadow-md)',
                  color: 'var(--abyss)',
                }}
              >
                {isSubmitting ? 'Creating account…' : 'Create account'}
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
              Already have an account?{' '}
              <Link
                to="/signin"
                className="font-medium transition-opacity hover:opacity-70"
                style={{ color: 'var(--glow)' }}
              >
                Sign in
              </Link>
            </p>
          </div>
        </motion.div>
      </main>
    </div>
    </>
  );
}
