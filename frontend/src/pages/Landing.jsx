import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import useScrollReveal from '@/hooks/useScrollReveal';

const features = [
  {
    title: 'Project teams that build together',
    description:
      'Form project teams, share goals, and keep every member aligned from the first idea to the final demo.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 014-4h4a4 4 0 014 4v2m-1-9a4 4 0 10-4-4m4 4a4 4 0 014-4m4 4v.01M9 11a4 4 0 100-8 4 4 0 000 8z"
      />
    ),
  },
  {
    title: 'Tasks with clear ownership',
    description:
      'Break project work into tasks with owners, priorities, and deadlines so nothing falls through the cracks.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 002-2h-2m-4-3v4m0 0H9m2 0h2m-6 4l2 2 4-4"
      />
    ),
  },
  {
    title: 'Find collaborators by skill',
    description:
      'Profiles carry skills, interests, department, and year of study — discover teammates who complement your project.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z"
      />
    ),
  },
  {
    title: 'Stay in the loop',
    description:
      'In-app notifications keep you updated on join requests, task updates, and team activity in real time.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
      />
    ),
  },
];

const steps = [
  {
    title: 'Create your account',
    description: 'Register with your college, department, and year of study so teammates can find you.',
  },
  {
    title: 'Forge or join a project',
    description: 'Start a project around your idea, or request to join a team that matches your skills.',
  },
  {
    title: 'Build together',
    description: 'Plan tasks, track progress, and ship your project with your team — all in one place.',
  },
];

/**
 * Landing page with a subtle animated gradient and scroll-reveal
 * (IntersectionObserver + .cf-reveal/.cf-in) for the feature cards.
 */
const Landing = () => {
  const { isAuthenticated } = useAuth();

  // Observe the feature cards and animate them in when scrolled
  // into view. The hook handles IntersectionObserver absence and
  // prefers-reduced-motion.
  useScrollReveal('.cf-reveal');

  const primaryCta = isAuthenticated ? '/dashboard' : '/register';
  const primaryLabel = isAuthenticated ? 'Go to your dashboard' : 'Create free account';

  return (
    <>
      {/* Hero */}
      <section
        className={`relative overflow-hidden bg-gradient-to-b from-brand-50 via-white to-ink-50 ${
          isAuthenticated ? 'cf-hero-glow' : ''
        }`}
      >
        <div className="container py-16 text-center sm:py-24">
          <p className="mx-auto mb-5 inline-flex items-center rounded-full border border-brand-100 bg-white px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700 shadow-sm">
            AI-powered student collaboration
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-ink-900 sm:text-5xl lg:text-6xl">
            Turn campus ideas into{' '}
            <span className="text-brand-600">team-built projects</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink-600 sm:text-lg">
            CampusForge helps students discover collaborators, organize project
            work, and ship together — finding the right teammates by skill,
            interest, and course.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to={primaryCta} className="cf-btn-primary w-full !px-6 !py-3 text-base sm:w-auto">
              {primaryLabel}
            </Link>
            {!isAuthenticated && (
              <Link to="/login" className="cf-btn-secondary w-full !px-6 !py-3 text-base sm:w-auto">
                Log in
              </Link>
            )}
          </div>
          <p className="mt-4 text-sm text-ink-500">
            Free for students · No credit card required
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="container py-16 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-ink-900">
            Everything your project team needs
          </h2>
          <p className="mt-3 text-ink-600">
            One workspace for finding teammates and getting the work done.
          </p>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="cf-card p-6 transition-shadow hover:shadow-lift cf-reveal"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  {feature.icon}
                </svg>
              </div>
              <h3 className="text-base font-semibold text-ink-900">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-ink-200/70 bg-white">
        <div className="container py-16 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight text-ink-900">How it works</h2>
            <p className="mt-3 text-ink-600">From joining CampusForge to demo day in three steps.</p>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="relative text-center md:text-left">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-base font-bold text-white shadow-lift md:mx-0">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-ink-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="container py-16 sm:py-20">
        <div className="rounded-xl2 bg-brand-700 px-6 py-12 text-center shadow-lift sm:px-12">
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight text-white">
            Ready to forge your next project?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-100">
            Create your account in a minute and start building with your campus community.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to={primaryCta}
              className="cf-btn w-full bg-white !px-6 !py-3 text-base font-semibold text-brand-700 shadow-sm transition-colors hover:bg-brand-50 sm:w-auto"
            >
              {primaryLabel}
            </Link>
            {!isAuthenticated && (
              <Link
                to="/login"
                className="cf-btn w-full border border-brand-400 !px-6 !py-3 text-base font-semibold text-white transition-colors hover:bg-brand-600 sm:w-auto"
              >
                Log in
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
};

export default Landing;
