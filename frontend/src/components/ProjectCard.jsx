import React from 'react';
import { Link } from 'react-router-dom';
import { getSafeProfilePicture, getInitials } from '@/utils/profile';
import { PROJECT_STATUS_BADGES, formatProjectDate } from '@/utils/projects';

const MAX_VISIBLE_CHIPS = 5;

const ChipList = ({ items, variant }) => {
  const visible = items.slice(0, MAX_VISIBLE_CHIPS);
  const overflow = items.length - visible.length;
  const chipClass =
    variant === 'skill'
      ? 'bg-brand-50 text-brand-700'
      : 'bg-ink-100 text-ink-700';

  return (
    <>
      {visible.map((item) => (
        <li
          key={item}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${chipClass}`}
        >
          {item}
        </li>
      ))}
      {overflow > 0 && (
        <li className="rounded-full bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-500">
          +{overflow} more
        </li>
      )}
    </>
  );
};

const MemberAvatar = ({ member }) => {
  const src = getSafeProfilePicture(member?.profilePicture);
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="h-8 w-8 shrink-0 rounded-full border border-ink-200 object-cover"
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white"
      aria-hidden="true"
    >
      {getInitials(member?.fullName)}
    </span>
  );
};

/**
 * Professional project summary card displaying title, description, category,
 * status, required skills, technology stack, owner, team capacity, and deadline.
 */
const ProjectCard = ({ project, isOwner = false, actions = null }) => {
  if (!project) return null;

  const statusMeta = PROJECT_STATUS_BADGES[project.status] || PROJECT_STATUS_BADGES.open;
  const owner = typeof project.owner === 'object' ? project.owner : null;
  const memberCount = Array.isArray(project.teamMembers) ? project.teamMembers.length : 1;
  const teamSize = project.teamSize ?? 4;
  const deadlineText = formatProjectDate(project.deadline);

  return (
    <article className="cf-card flex h-full flex-col p-5 transition-shadow hover:shadow-lift">
      {/* Category & Status badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-md bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">
          {project.category}
        </span>
        <div className="flex items-center gap-1.5">
          {isOwner && (
            <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              Owner
            </span>
          )}
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
        </div>
      </div>

      {/* Title & Description */}
      <div className="mt-3">
        <h3 className="text-base font-semibold leading-snug text-ink-900">
          <Link
            to={`/projects/${project._id}`}
            className="transition-colors hover:text-brand-600 focus:outline-none focus-visible:underline"
          >
            {project.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">
          {project.description}
        </p>
      </div>

      {/* Required skills */}
      {project.requiredSkills?.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            Required skills
          </h4>
          <ul
            className="mt-2 flex flex-wrap gap-1.5"
            aria-label={`Required skills: ${project.requiredSkills.join(', ')}`}
          >
            <ChipList items={project.requiredSkills} variant="skill" />
          </ul>
        </div>
      )}

      {/* Technology stack */}
      {project.techStack?.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            Tech stack
          </h4>
          <ul
            className="mt-2 flex flex-wrap gap-1.5"
            aria-label={`Tech stack: ${project.techStack.join(', ')}`}
          >
            <ChipList items={project.techStack} variant="tech" />
          </ul>
        </div>
      )}

      {/* Owner & Team footer */}
      <div className="mt-auto border-t border-ink-100 pt-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <MemberAvatar member={owner} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink-900">
                {owner?.fullName || 'Project Owner'}
              </p>
              {owner?.department && (
                <p className="truncate text-xs text-ink-500">{owner.department}</p>
              )}
            </div>
          </div>

          <div className="shrink-0 text-right">
            <span className="inline-flex items-center gap-1 rounded-md bg-ink-50 px-2.5 py-1 text-xs font-semibold text-ink-700">
              <svg
                className="h-3.5 w-3.5 text-ink-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H2v-2a4 4 0 014-4h7a4 4 0 014 4v2zm-5-10a4 4 0 11-8 0 4 4 0 018 0zm8 2a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              {memberCount} / {teamSize} members
            </span>
          </div>
        </div>

        {deadlineText && (
          <p className="mt-2.5 text-xs text-ink-500">
            Deadline: <span className="font-medium text-ink-700">{deadlineText}</span>
          </p>
        )}

        {actions ? (
          <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
        ) : (
          <div className="mt-3">
            <Link
              to={`/projects/${project._id}`}
              className="text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700"
            >
              View project details →
            </Link>
          </div>
        )}
      </div>
    </article>
  );
};

export default ProjectCard;
