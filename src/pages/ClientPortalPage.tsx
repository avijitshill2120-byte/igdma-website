import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  Mail,
  Pause,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCms } from '../lib/cmsStore';
import {
  buildCrmPortalUrl,
  getCrmServiceMeta,
  normalizeCrmBaseUrl,
} from '../lib/crmBridge';

interface ClientPortalPageProps {
  mode?: 'signin' | 'signup' | 'portal';
  onNavigate: (path: string) => void;
}

export function ClientPortalPage({ mode = 'portal', onNavigate }: ClientPortalPageProps) {
  const {
    user,
    authReady,
    isAdmin,
    authError,
    activeServices,
    integrations,
    settings,
    signInWithGoogle,
    signInWithEmailPassword,
    registerWithEmailPassword,
    sendAdminPasswordReset,
    signOutUser,
  } = useCms();

  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'reset'>(() =>
    mode === 'signup' ? 'signup' : 'signin'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoRedirectSeconds, setAutoRedirectSeconds] = useState<number | null>(null);
  const [redirectCancelled, setRedirectCancelled] = useState(false);

  const requestedServiceSlug = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return (sp.get('service') || '').trim() || undefined;
    } catch {
      return undefined;
    }
  }, []);

  const crmBaseUrl = normalizeCrmBaseUrl(integrations.crmAppUrl);

  const crmTargetUrl = useMemo(
    () =>
      buildCrmPortalUrl(crmBaseUrl, {
        auth: user ? undefined : authTab === 'signup' ? 'signup' : 'signin',
        tab: user ? (requestedServiceSlug ? 'services' : 'dashboard') : undefined,
        websiteServiceSlug: requestedServiceSlug,
        email: user?.email || undefined,
        source: 'igdma.com',
      }),
    [crmBaseUrl, user, authTab, requestedServiceSlug]
  );

  const matchedService = useMemo(
    () =>
      requestedServiceSlug
        ? activeServices.find((s) => s.id === requestedServiceSlug) ?? null
        : null,
    [activeServices, requestedServiceSlug]
  );

  useEffect(() => {
    if (mode === 'signup') setAuthTab('signup');
    else if (mode === 'signin') setAuthTab('signin');
  }, [mode]);

  // Trigger a polite 5-second countdown to crm.igdma.com right after a user signs in
  useEffect(() => {
    if (!authReady || !user || redirectCancelled) {
      setAutoRedirectSeconds(null);
      return;
    }
    setAutoRedirectSeconds(5);
    const interval = window.setInterval(() => {
      setAutoRedirectSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(interval);
          window.location.assign(crmTargetUrl);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [authReady, user, redirectCancelled, crmTargetUrl]);

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setNotice(null);
    setRedirectCancelled(false);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch {
      // authError displays feedback
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (authTab === 'reset') {
      setSubmitting(true);
      try {
        await sendAdminPasswordReset(cleanEmail);
        setNotice(`Password reset link sent to ${cleanEmail}. Check your inbox and spam folder.`);
      } catch {
        // authError displays feedback
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (authTab === 'signup') {
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      setRedirectCancelled(false);
      try {
        await registerWithEmailPassword(cleanEmail, password);
        setPassword('');
        setConfirmPassword('');
        setNotice('Account created. Redirecting you to the IGDMA Client Portal…');
      } catch {
        // authError displays feedback
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setLocalError('Enter your password.');
      return;
    }

    setSubmitting(true);
    setRedirectCancelled(false);
    try {
      await signInWithEmailPassword(cleanEmail, password);
      setPassword('');
    } catch {
      // authError displays feedback
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <section className="bg-[#F8F9FA] py-24">
        <div className="max-w-[460px] mx-auto px-6 text-center space-y-3 text-[#5F6368]">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#1A73E8]" />
          <p className="text-[14px]">Checking your IGDMA session…</p>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#F8F9FA] border-b border-[#E8EAED] py-10 lg:py-16">
      <div className="max-w-[1160px] mx-auto px-6">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full border border-[#DADCE0] bg-white text-[#202124] text-[13.5px] font-medium hover:bg-[#F1F3F4] hover:border-[#1A73E8]/50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#1A73E8]" />
            <span>Go to Website</span>
          </button>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#5F6368]">
            <Globe className="w-3.5 h-3.5 text-[#1A73E8]" />
            {settings.domain} ↔ {new URL(crmBaseUrl).hostname}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Brand & Portal Overview */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-[13px] font-medium text-[#1A73E8] mb-2">
              IGDMA Client Portal · {new URL(crmBaseUrl).hostname}
            </p>
            <h1 className="font-display font-semibold text-[#202124] tracking-[-0.03em] leading-[1.1] text-[clamp(2rem,3.6vw,3rem)]">
              {user
                ? 'Your account is connected to the CRM portal'
                : 'Sign in once to manage projects, services, and reports'}
            </h1>
            <p className="mt-4 text-[15px] leading-[1.65] text-[#5F6368] max-w-[54ch]">
              After signing in here on {settings.domain}, you go directly to your client workspace on{' '}
              <strong className="text-[#202124]">{new URL(crmBaseUrl).hostname}</strong> to track active
              SEO and marketing campaigns, approve proposals, review invoices, and order any of our{' '}
              {activeServices.length} matched services.
            </p>
          </div>

          {matchedService && (
            <div className="rounded-2xl bg-[#E8F0FE] border border-[#1A73E8]/25 p-5 space-y-2">
              <div className="text-[12px] font-medium text-[#174EA6]">
                Selected service ready in Client Portal
              </div>
              <div className="font-display text-[18px] font-semibold text-[#202124]">
                {matchedService.title}
              </div>
              <div className="text-[13px] text-[#3C4043]">
                {matchedService.shortDescription}
              </div>
              <div className="text-[12px] font-mono text-[#174EA6] pt-1">
                CRM ID: {getCrmServiceMeta(matchedService.id).crmId} · From $
                {getCrmServiceMeta(matchedService.id).defaultRateUsd}/
                {getCrmServiceMeta(matchedService.id).billingCycle === 'one-time' ? 'project' : 'mo'}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-white border border-[#DADCE0] p-6 space-y-4">
            <h2 className="font-display text-[16px] font-semibold text-[#202124]">
              What you can do inside {new URL(crmBaseUrl).hostname}
            </h2>
            <ul className="space-y-2.5 text-[14px] text-[#3C4043]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-0.5" />
                <span>View live tasks, deliverables, timelines, and monthly search updates</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-0.5" />
                <span>Approve proposals, manage invoices, and message the team inside iChat</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-0.5" />
                <span>Order any of the same {activeServices.length} services listed on igdma.com</span>
              </li>
            </ul>
            <div className="pt-2 border-t border-[#E8EAED] flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span className="text-[#5F6368]">Need help accessing your workspace?</span>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="font-medium text-[#1A73E8] hover:underline cursor-pointer"
              >
                Contact support →
              </button>
            </div>
          </div>
        </div>

        {/* Right: Auth Card or Connected Redirect Card */}
        <div className="lg:col-span-6">
          {user ? (
            <div className="rounded-2xl bg-white border border-[#DADCE0] p-7 sm:p-8 space-y-6">
              <div className="flex items-center justify-between gap-3 pb-5 border-b border-[#E8EAED]">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? user.email ?? 'Account'}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-[#DADCE0]"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#1A73E8] text-white font-semibold flex items-center justify-center shrink-0">
                      {(user.email ?? 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[#202124] truncate">
                      {user.displayName || user.email?.split('@')[0]}
                    </div>
                    <div className="text-[13px] text-[#5F6368] truncate">{user.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#DADCE0] text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>

              {autoRedirectSeconds !== null && autoRedirectSeconds > 0 && !redirectCancelled && (
                <div className="rounded-xl bg-[#E6F4EA] border border-[#1E8E3E]/25 p-4 flex items-center justify-between gap-3">
                  <div className="text-[13.5px] text-[#137333]">
                    Opening <strong>{new URL(crmBaseUrl).hostname}</strong> Client Portal in{' '}
                    <strong className="tabular-nums">{autoRedirectSeconds}s</strong>…
                  </div>
                  <button
                    type="button"
                    onClick={() => setRedirectCancelled(true)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-white border border-[#1E8E3E]/30 text-[12.5px] font-medium text-[#137333] hover:bg-[#F8F9FA] cursor-pointer shrink-0"
                  >
                    <Pause className="w-3 h-3" />
                    Stay here
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <a
                  href={crmTargetUrl}
                  className="w-full h-12 px-6 rounded-full bg-[#1A73E8] text-white text-[14.5px] font-medium hover:bg-[#1765CC] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Open Client Portal ({new URL(crmBaseUrl).hostname})</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={buildCrmPortalUrl(crmBaseUrl, {
                      tab: 'services',
                      email: user.email,
                      websiteServiceSlug: requestedServiceSlug,
                    })}
                    className="h-10 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#202124] hover:bg-[#F8F9FA] inline-flex items-center justify-center gap-1.5"
                  >
                    Browse Services in CRM
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#1A73E8]" />
                  </a>
                  <a
                    href={buildCrmPortalUrl(crmBaseUrl, {
                      tab: 'projects',
                      email: user.email,
                    })}
                    className="h-10 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#202124] hover:bg-[#F8F9FA] inline-flex items-center justify-center gap-1.5"
                  >
                    View My Projects
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#1A73E8]" />
                  </a>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="w-full h-10 px-4 rounded-full border border-[#1A73E8]/30 bg-[#E8F0FE]/60 text-[13px] font-medium text-[#174EA6] hover:bg-[#E8F0FE] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Open Website Admin Console (/admin)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="w-full h-10 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#202124] hover:bg-[#F8F9FA] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#5F6368]" />
                  Go to Website ({settings.domain})
                </button>
              </div>

              <div className="pt-4 border-t border-[#E8EAED] space-y-2">
                <div className="text-[12.5px] font-medium text-[#202124]">
                  Quick-launch a matched service in the CRM portal
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {activeServices.map((service) => {
                    const meta = getCrmServiceMeta(service.id);
                    return (
                      <a
                        key={service.id}
                        href={buildCrmPortalUrl(crmBaseUrl, {
                          tab: 'services',
                          websiteServiceSlug: service.id,
                          email: user.email,
                        })}
                        className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] hover:border-[#1A73E8] hover:bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[#202124] truncate">
                            {service.title}
                          </div>
                          <div className="text-[11px] text-[#5F6368]">
                            {meta.crmCategory} · From ${meta.defaultRateUsd}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#DADCE0] p-7 sm:p-8 space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-[22px] font-semibold text-[#202124] tracking-[-0.02em]">
                  {authTab === 'signup'
                    ? 'Create your Client Portal account'
                    : authTab === 'reset'
                      ? 'Reset your password'
                      : 'Sign in to Client Portal'}
                </h2>
                <p className="text-[13.5px] text-[#5F6368]">
                  You&apos;ll be taken straight to{' '}
                  <strong className="text-[#202124]">{new URL(crmBaseUrl).hostname}</strong> after
                  signing in.
                </p>
              </div>

              {authTab !== 'reset' && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#F1F3F4] text-[13px] font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signin');
                      setLocalError(null);
                      setNotice(null);
                      onNavigate('/login');
                    }}
                    className={`h-8 rounded-md transition-colors cursor-pointer ${
                      authTab === 'signin'
                        ? 'bg-white text-[#202124] shadow-xs'
                        : 'text-[#5F6368] hover:text-[#202124]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signup');
                      setLocalError(null);
                      setNotice(null);
                      onNavigate('/signup');
                    }}
                    className={`h-8 rounded-md transition-colors cursor-pointer ${
                      authTab === 'signup'
                        ? 'bg-white text-[#202124] shadow-xs'
                        : 'text-[#5F6368] hover:text-[#202124]'
                    }`}
                  >
                    Create account
                  </button>
                </div>
              )}

              {(localError || authError) && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#D93025]/30 bg-[#FCE8E6] px-3.5 py-2.5 text-[12.5px] text-[#A50E0E]"
                >
                  {localError || authError}
                </div>
              )}

              {notice && (
                <div className="rounded-lg border border-[#1E8E3E]/30 bg-[#E6F4EA] px-3.5 py-2.5 text-[12.5px] text-[#137333]">
                  {notice}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-email"
                    className="block text-[12.5px] font-medium text-[#3C4043] mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#5F6368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="portal-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-[#DADCE0] bg-white text-[13.5px] text-[#202124] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#1A73E8]/15"
                    />
                  </div>
                </div>

                {authTab !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="portal-password"
                        className="block text-[12.5px] font-medium text-[#3C4043]"
                      >
                        Password
                      </label>
                      {authTab === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('reset');
                            setLocalError(null);
                            setNotice(null);
                          }}
                          className="text-[12px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#5F6368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="portal-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Enter password'}
                        className="w-full h-10 pl-10 pr-10 rounded-lg border border-[#DADCE0] bg-white text-[13.5px] text-[#202124] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#1A73E8]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5F6368] hover:text-[#202124] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {authTab === 'signup' && (
                  <div>
                    <label
                      htmlFor="portal-confirm-password"
                      className="block text-[12.5px] font-medium text-[#3C4043] mb-1.5"
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#5F6368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="portal-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-[#DADCE0] bg-white text-[13.5px] text-[#202124] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#1A73E8]/15"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 px-5 rounded-full bg-[#1A73E8] text-white text-[14px] font-medium hover:bg-[#1765CC] disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      {authTab === 'signup'
                        ? 'Creating account…'
                        : authTab === 'reset'
                          ? 'Sending reset link…'
                          : 'Signing in…'}
                    </>
                  ) : authTab === 'signup' ? (
                    'Create Client Account'
                  ) : authTab === 'reset' ? (
                    'Send Reset Link'
                  ) : (
                    'Sign in & Go to Client Portal'
                  )}
                </button>

                {authTab === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('signin');
                      setLocalError(null);
                      setNotice(null);
                    }}
                    className="w-full text-[13px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    Back to sign in
                  </button>
                )}
              </form>

              {authTab !== 'reset' && (
                <>
                  <div className="flex items-center gap-3 text-[12px] text-[#5F6368]">
                    <span className="h-px flex-1 bg-[#E8EAED]" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-[#E8EAED]" />
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full h-10 px-5 rounded-full border border-[#DADCE0] bg-white text-[#202124] text-[13.5px] font-medium hover:bg-[#F8F9FA] disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    Continue with Google
                  </button>
                </>
              )}

              <div className="pt-3 border-t border-[#E8EAED] flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                <a
                  href={crmTargetUrl}
                  className="inline-flex items-center gap-1 font-medium text-[#1A73E8] hover:underline"
                >
                  Open {new URL(crmBaseUrl).hostname} directly
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="inline-flex items-center gap-1 font-medium text-[#202124] hover:text-[#1A73E8] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Go to Website
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </section>
  );
}
