import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as projectService from '@/api/projectService';
import { getApiError } from '@/api/errors';
import ProjectForm from '@/components/projects/ProjectForm';

const INITIAL_VALUES = {
  title: '',
  description: '',
  category: '',
  requiredSkills: '',
  techStack: '',
  teamSize: '4',
  status: 'open',
  deadline: '',
};

/**
 * Create Project (/projects/new): lets signed-in students launch a new project.
 */
const CreateProject = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [serverErrors, setServerErrors] = useState(null);

  const initialValues = location.state?.prefill
    ? { ...INITIAL_VALUES, ...location.state.prefill }
    : INITIAL_VALUES;

  const handleSubmit = async (payload) => {
    setFormError(null);
    setServerErrors(null);
    setSubmitting(true);
    try {
      const data = await projectService.createProject(payload);
      navigate(`/projects/${data.project._id}`, {
        replace: true,
        state: { created: true },
      });
    } catch (err) {
      const apiError = getApiError(err);
      if (apiError.details) setServerErrors(apiError.details);
      setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
          Create Project
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Pitch your idea, list the skills and tech stack needed, and recruit your campus team.
        </p>
      </div>

      <ProjectForm
        initialValues={initialValues}
        onSubmit={handleSubmit}
        submitLabel="Create project"
        submittingLabel="Creating…"
        cancelTo="/projects"
        serverErrors={serverErrors}
        formError={formError}
        onDismissError={() => setFormError(null)}
        submitting={submitting}
      />
    </div>
  );
};

export default CreateProject;
