import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as projectService from '@/api/projectService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import ProjectForm from '@/components/projects/ProjectForm';
import { isProjectOwner, toDateInputValue } from '@/utils/projects';

/**
 * Edit Project (/projects/:id/edit): loads existing project, verifies ownership
 * (server enforces 403 too), prefills fields, and saves via PUT /api/projects/:id.
 */
const EditProject = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [serverErrors, setServerErrors] = useState(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await projectService.getProject(id);
      setProject(data.project);
    } catch (err) {
      setLoadError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleSubmit = async (payload) => {
    setFormError(null);
    setServerErrors(null);
    setSubmitting(true);
    try {
      await projectService.updateProject(id, payload);
      navigate(`/projects/${id}`, {
        replace: true,
        state: { saved: true },
      });
    } catch (err) {
      const apiError = getApiError(err);
      if (apiError.details) setServerErrors(apiError.details);
      setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading project…" />;
  }

  if (loadError || !project) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert type="error" message={loadError || 'We could not load this project.'} />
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

  if (!isProjectOwner(project, user)) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert
          type="error"
          message="Only the project owner can edit this project."
        />
        <div className="text-center">
          <Link to={`/projects/${project._id}`} className="cf-btn-secondary">
            Back to Project Details
          </Link>
        </div>
      </div>
    );
  }

  const initialValues = {
    title: project.title || '',
    description: project.description || '',
    category: project.category || '',
    requiredSkills: (project.requiredSkills || []).join(', '),
    techStack: (project.techStack || []).join(', '),
    teamSize: String(project.teamSize ?? 4),
    status: project.status || 'open',
    deadline: toDateInputValue(project.deadline),
  };

  const minTeamSize = Array.isArray(project.teamMembers)
    ? Math.max(1, project.teamMembers.length)
    : 1;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
          Edit Project
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Update your project scope, required skills, status, or deadline.
        </p>
      </div>

      <ProjectForm
        initialValues={initialValues}
        onSubmit={handleSubmit}
        submitLabel="Save changes"
        submittingLabel="Saving…"
        cancelTo={`/projects/${project._id}`}
        serverErrors={serverErrors}
        formError={formError}
        onDismissError={() => setFormError(null)}
        submitting={submitting}
        minTeamSize={minTeamSize}
      />
    </div>
  );
};

export default EditProject;
