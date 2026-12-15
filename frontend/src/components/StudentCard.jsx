import React from 'react';
import { getSafeProfilePicture, getInitials, getYearLabel } from '@/utils/profile';

const MAX_VISIBLE_CHIPS = 6;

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

/**
 * Public student summary card for discovery results.
 * Renders only the public projection fields the API sends — there is
 * deliberately no email/role rendering here.
 */
const StudentCard = ({ student }) => {
  if (!student) return null;

  const pictureSrc = getSafeProfilePicture(student.profilePicture);
  const meta = [
    student.collegeName,
    student.department,
    getYearLabel(student.yearOfStudy),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className="cf-card flex h-full flex-col p-5 transition-shadow hover:shadow-lift">
      <div className="flex items-start gap-4">
        {pictureSrc ? (
          <img
            src={pictureSrc}
            alt=""
            className="h-12 w-12 shrink-0 rounded-full border border-ink-200 object-cover"
            loading="lazy"
          />
        ) : (
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-base font-bold text-white"
            aria-hidden="true"
          >
            {getInitials(student.fullName)}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-ink-900">{student.fullName}</h3>
          {meta && <p className="mt-0.5 truncate text-sm text-ink-500">{meta}</p>}
        </div>
      </div>

      {student.bio ? (
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-600">{student.bio}</p>
      ) : (
        <p className="mt-3 text-sm italic text-ink-400">No bio yet.</p>
      )}

      {student.skills?.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Skills</h4>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Skills: ${student.skills.join(', ')}`}>
            <ChipList items={student.skills} variant="skill" />
          </ul>
        </div>
      )}

      {student.interests?.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Interests</h4>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Interests: ${student.interests.join(', ')}`}>
            <ChipList items={student.interests} variant="interest" />
          </ul>
        </div>
      )}
    </article>
  );
};

export default StudentCard;
