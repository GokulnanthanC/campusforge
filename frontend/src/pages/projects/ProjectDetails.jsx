import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as projectService from '@/api/projectService';
import * as joinRequestService from '@/api/joinRequestService';
import * as aiService from '@/api/aiService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Spinner from '@/components/ui/Spinner';
import { getInitials, getSafeProfilePicture, getYearLabel } from '@/utils/profile';
import { isAiEnabled } from '@/utils/features';
import {
  JOIN_REQUEST_STATUS_BADGES,
  PROJECT_STATUS_BADGES,
  formatProjectDate,
  isProjectOwner,
} from '@/utils/projects';

const PersonRow = ({ person, badge }) => {
  const src = getSafeProfilePicture(person?.profilePicture);
  const subtitle = [
    person?.collegeName,
    person?.department,
    getYearLabel(person?.yearOfStudy),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-ink-100 bg-ink-50/50 p-3">
      <div className="flex min-w-0 items-center gap-3">
        {src ? (
          <img
            src={src}
            alt=""
            className="h-10 w-10 shrink-0 rounded-full border border-ink-200 object-cover"
            loading="lazy"
          />
        ) : (
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white"
            aria-hidden="true"
          >
            {getInitials(person?.fullName)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900">
            {person?.fullName || 'Student'}
          </p>
          {subtitle && <p className="truncate text-xs text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {badge && (
        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
          {badge}
        </span>
      )}
    </li>
  );
};

/**
 * Project Details (/projects/:id): full project specification, owner & team
 * information, and owner-only Edit / Delete controls.
 */
const ProjectDetails = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [myJoinRequest, setMyJoinRequest] = useState(null);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(
    location.state?.created
      ? 'Your project has been created.'
      : location.state?.saved
        ? 'Your project changes have been saved.'
        : null
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);

  const [skillAnalysis, setSkillAnalysis] = useState(null);
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [skillError, setSkillError] = useState(null);

  const [teammateMatches, setTeammateMatches] = useState(null);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await projectService.getProject(id);
      setProject(data.project);
      setMyJoinRequest(data.myJoinRequest || null);
      setPendingRequestCount(data.pendingRequestCount || 0);
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setSkillAnalysis(null);
    setSkillError(null);
    setTeammateMatches(null);
    setMatchError(null);
    setConfirmingDelete(false);
    setDeleteError(null);
    setJoinOpen(false);
    setJoinMessage('');
    setJoinError(null);
    loadProject();
  }, [loadProject]);

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await projectService.deleteProject(id);
      navigate('/projects/mine', {
        replace: true,
        state: { deletedTitle: project?.title || 'Project' },
      });
    } catch (err) {
      setDeleteError(getApiError(err).message);
      setDeleting(false);
    }
  };

  const handleJoinSubmit = async (event) => {
    event.preventDefault();
    setJoining(true);
    setJoinError(null);
    try {
      const data = await joinRequestService.requestToJoinProject(id, joinMessage.trim());
      setMyJoinRequest(data.joinRequest);
      setJoinOpen(false);
      setJoinMessage('');
      setNotice('Your join request has been sent to the project owner.');
    } catch (err) {
      setJoinError(getApiError(err).message);
    } finally {
      setJoining(false);
    }
  };

  const handleAnalyzeSkills = async () => {
    setLoadingSkills(true);
    setSkillError(null);
    try {
      const data = await aiService.getSkillRecommendations({ projectId: id });
      setSkillAnalysis(data);
    } catch (err) {
      setSkillError(getApiError(err).message);
    } finally {
      setLoadingSkills(false);
    }
  };

  const handleFindTeammates = async () => {
    setLoadingMatches(true);
    setMatchError(null);
    try {
      const data = await aiService.getTeammateMatches({ projectId: id, limit: 5 });
      setTeammateMatches(data);
    } catch (err) {
      setMatchError(getApiError(err).message);
    } finally {
      setLoadingMatches(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading project details…" />;
  }

  if (error || !project) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert type="error" message={error || 'Project not found.'} />
        <div className="flex justify-center gap-3">
          <Link to="/projects" className="cf-btn-secondary">
            Back to Explore Projects
          </Link>
          <Button type="button" onClick={loadProject}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const ownerAccess = isProjectOwner(project, user);
  const statusMeta = PROJECT_STATUS_BADGES[project.status] || PROJECT_STATUS_BADGES.open;
  const ownerObj = typeof project.owner === 'object' ? project.owner : null;
  const members = Array.isArray(project.teamMembers) ? project.teamMembers : [];
  const isMember = Boolean(
    user?._id &&
      members.some((member) => (typeof member === 'object' ? member._id : member) === user._id)
  );
  const isAcceptingRequests = project.status === 'open' || project.status === 'in_progress';
  const requestBadge = myJoinRequest
    ? JOIN_REQUEST_STATUS_BADGES[myJoinRequest.status] || JOIN_REQUEST_STATUS_BADGES.pending
    : null;
  const createdText = formatProjectDate(project.createdAt);
  const deadlineText = formatProjectDate(project.deadline);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/projects" className="text-sm font-medium text-ink-600 hover:text-ink-900">
          ← Back to Explore Projects
        </Link>

        {ownerAccess ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/projects/${project._id}/tasks`} className="cf-btn-secondary">
              Manage tasks
            </Link>
            <Link to={`/projects/${project._id}/requests`} className="cf-btn-secondary">
              Incoming requests
              {pendingRequestCount > 0 && (
                <span className="ml-1 inline-flex items-center justify-center rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
                  {pendingRequestCount}
                </span>
              )}
            </Link>
            <Link to={`/projects/${project._id}/edit`} className="cf-btn-primary">
              Edit project
            </Link>
            {!confirmingDelete && (
              <Button
                type="button"
                variant="danger"
                onClick={() => setConfirmingDelete(true)}
              >
                Delete project
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {isMember && (
              <Link to={`/projects/${project._id}/tasks`} className="cf-btn-primary">
                Project tasks
              </Link>
            )}
            {isMember ? (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                Team Member
              </span>
            ) : requestBadge ? (
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold ${requestBadge.className}`}
              >
                Request {requestBadge.label}
              </span>
            ) : isAcceptingRequests ? (
              <Button type="button" onClick={() => setJoinOpen((open) => !open)}>
                {joinOpen ? 'Close request form' : 'Join Project'}
              </Button>
            ) : (
              <span className="inline-flex items-center rounded-full border border-ink-200 bg-ink-100 px-3 py-1.5 text-xs font-semibold text-ink-600">
                Not accepting requests
              </span>
            )}
          </div>
        )}
      </div>

      <Alert type="success" message={notice} onDismiss={() => setNotice(null)} />
      <Alert type="error" message={deleteError} onDismiss={() => setDeleteError(null)} />
      <Alert type="error" message={joinError} onDismiss={() => setJoinError(null)} />

      {!ownerAccess && !isMember && !myJoinRequest && joinOpen && (
        <Card
          title="Request to join this project"
          description="Introduce yourself and share how your skills can help this team."
        >
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <div>
              <label htmlFor="join-message" className="cf-label">
                Joining message (optional)
              </label>
              <textarea
                id="join-message"
                name="message"
                rows={3}
                maxLength={500}
                className="cf-input resize-y"
                placeholder="Hi! I have experience with React and would love to help build the UI."
                value={joinMessage}
                onChange={(event) => setJoinMessage(event.target.value)}
              />
              <p className="mt-1.5 text-xs text-ink-500">
                {joinMessage.length}/500 characters
              </p>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={joining}
                onClick={() => setJoinOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={joining}>
                {joining ? 'Sending…' : 'Send join request'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {!ownerAccess && myJoinRequest && (
        <Card className="border-ink-200 bg-ink-50/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-900">Your join request</h2>
              {myJoinRequest.message ? (
                <p className="mt-1 text-sm text-ink-600">&ldquo;{myJoinRequest.message}&rdquo;</p>
              ) : (
                <p className="mt-1 text-xs italic text-ink-500">No message included.</p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${requestBadge.className}`}
              >
                {requestBadge.label}
              </span>
              <Link to="/join-requests/my" className="cf-link text-xs">
                View all requests →
              </Link>
            </div>
          </div>
        </Card>
      )}

      {ownerAccess && confirmingDelete && (
        <Card className="border-red-200 bg-red-50/70">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-red-900">Delete this project?</h2>
              <p className="mt-1 text-sm text-red-700">
                This permanently removes &ldquo;{project.title}&rdquo;. This action cannot be undone.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={deleting}
                onClick={handleDelete}
              >
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Main overview card */}
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">
            {project.category}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
          {ownerAccess && (
            <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              You are the owner
            </span>
          )}
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
          {project.title}
        </h1>

        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-700 sm:text-base">
          {project.description}
        </p>

        {/* Key metadata grid */}
        <dl className="mt-6 grid gap-4 border-t border-ink-100 pt-6 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Team capacity
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink-900">
              {members.length} / {project.teamSize} members
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Created
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink-900">
              {createdText || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Deadline
            </dt>
            <dd className="mt-1 text-sm font-semibold text-ink-900">
              {deadlineText || 'No deadline set'}
            </dd>
          </div>
        </dl>

        {/* Skills and Tech stack */}
        <div className="mt-6 grid gap-6 border-t border-ink-100 pt-6 sm:grid-cols-2">
          <section aria-labelledby="project-skills-heading">
            <h2 id="project-skills-heading" className="text-sm font-semibold text-ink-900">
              Required skills
            </h2>
            {project.requiredSkills?.length > 0 ? (
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {project.requiredSkills.map((skill) => (
                  <li
                    key={skill}
                    className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-400">No specific skills listed.</p>
            )}
          </section>

          <section aria-labelledby="project-stack-heading">
            <h2 id="project-stack-heading" className="text-sm font-semibold text-ink-900">
              Technology stack
            </h2>
            {project.techStack?.length > 0 ? (
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {project.techStack.map((tech) => (
                  <li
                    key={tech}
                    className="rounded-full bg-ink-100 px-3 py-1 text-xs font-medium text-ink-700"
                  >
                    {tech}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-400">No technologies specified yet.</p>
            )}
          </section>
        </div>
      </Card>

      {/* Owner & Team members */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Project owner">
          {ownerObj ? (
            <ul className="space-y-2">
              <PersonRow person={ownerObj} badge="Owner" />
            </ul>
          ) : (
            <p className="text-sm text-ink-500">Owner details unavailable.</p>
          )}
        </Card>

        <Card
          title={`Team Members (${members.length} / ${project.teamSize})`}
          description={
            members.length < project.teamSize
              ? `${project.teamSize - members.length} open ${
                  project.teamSize - members.length === 1 ? 'spot' : 'spots'
                } remaining`
              : 'Team is currently full'
          }
        >
          {members.length > 0 ? (
            <ul className="space-y-2">
              {members.map((member) => {
                const isLead = ownerObj && member._id === ownerObj._id;
                return (
                  <PersonRow
                    key={member._id}
                    person={member}
                    badge={isLead ? 'Lead' : 'Member'}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">No team members yet.</p>
          )}
        </Card>
      </div>

      {/* AI Skill Recommendations */}
      {isAiEnabled() && (
      <Card
        title="AI Skill Gap Analysis"
        description="Compare this project's required skills and tech stack with your profile skills."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-600">
            Discover which skills you already cover and what to learn next before joining.
          </p>
          <Button type="button" loading={loadingSkills} onClick={handleAnalyzeSkills}>
            {loadingSkills ? 'Analyzing…' : 'Analyze My Skill Match'}
          </Button>
        </div>

        <Alert
          type="error"
          message={skillError}
          onDismiss={() => setSkillError(null)}
          className="mt-4"
        />

        {skillAnalysis && (
          <div className="mt-4 space-y-4 border-t border-ink-100 pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">
                {skillAnalysis.matchScore}% skill match
              </span>
              <p className="text-sm text-ink-700">{skillAnalysis.summary}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Your matching skills
                </h3>
                {skillAnalysis.matchedSkills?.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {skillAnalysis.matchedSkills.map((skill) => (
                      <li
                        key={skill}
                        className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                      >
                        {skill}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-500">No direct overlap yet.</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                  Recommended skills to learn
                </h3>
                {skillAnalysis.recommendations?.length > 0 ? (
                  <ul className="mt-2 space-y-2">
                    {skillAnalysis.recommendations.map((rec) => (
                      <li key={rec.skill} className="rounded-lg border border-ink-100 bg-ink-50/70 p-2.5 text-xs">
                        <span className="font-semibold text-ink-900">{rec.skill}</span>
                        <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          {rec.priority}
                        </span>
                        {rec.reason && <p className="mt-1 text-ink-600">{rec.reason}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-500">You cover the core skills!</p>
                )}
              </div>
            </div>

            {skillAnalysis.learningPath?.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                  Suggested learning steps
                </h3>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-ink-700">
                  {skillAnalysis.learningPath.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Card>
      )}

      {/* AI Teammate Matching (Project Owner only) */}
      {isAiEnabled() && ownerAccess && (
        <Card
          title="AI Teammate Matching"
          description="Score campus students against your required skills and explain collaboration fit."
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-600">
              Find students outside your current team whose skills best complement this project.
            </p>
            <Button type="button" loading={loadingMatches} onClick={handleFindTeammates}>
              {loadingMatches ? 'Matching…' : 'Find Matching Teammates'}
            </Button>
          </div>

          <Alert
            type="error"
            message={matchError}
            onDismiss={() => setMatchError(null)}
            className="mt-4"
          />

          {teammateMatches && (
            <div className="mt-4 space-y-4 border-t border-ink-100 pt-4">
              {teammateMatches.summary && (
                <p className="text-sm text-ink-700">{teammateMatches.summary}</p>
              )}

              {teammateMatches.matches?.length > 0 ? (
                <ul className="space-y-3" aria-label="Recommended teammates">
                  {teammateMatches.matches.map((match) => (
                    <li
                      key={match.student._id}
                      className="rounded-lg border border-ink-200 bg-ink-50/50 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink-900">
                            {match.student.fullName}
                          </p>
                          <p className="text-xs text-ink-500">
                            {[match.student.collegeName, match.student.department]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {match.suggestedRole && (
                            <span className="rounded-full border border-ink-200 bg-white px-2.5 py-0.5 text-xs font-medium text-ink-700">
                              {match.suggestedRole}
                            </span>
                          )}
                          <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-bold text-white">
                            {match.matchScore}% match
                          </span>
                        </div>
                      </div>

                      {match.fitReason && (
                        <p className="mt-2 text-xs text-ink-700">{match.fitReason}</p>
                      )}

                      {match.matchedSkills?.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-1.5">
                          {match.matchedSkills.map((s) => (
                            <li
                              key={s}
                              className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                            >
                              {s}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-500">No matching candidates found yet.</p>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

export default ProjectDetails;
