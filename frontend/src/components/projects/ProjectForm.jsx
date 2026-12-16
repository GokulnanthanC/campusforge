import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as aiService from '@/api/aiService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import { isAiEnabled } from '@/utils/features';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  parseCommaList,
} from '@/utils/projects';

const MAX_LIST_ITEMS = 20;

const validateProjectForm = (values, minTeamSize = 1) => {
  const errors = {};
  const title = values.title.trim();
  const description = values.description.trim();
  const category = values.category.trim();

  if (!title) errors.title = 'Project title is required';
  else if (title.length < 3) errors.title = 'Project title must be at least 3 characters';
  else if (title.length > 120) errors.title = 'Project title must be at most 120 characters';

  if (!description) errors.description = 'Description is required';
  else if (description.length < 10) errors.description = 'Description must be at least 10 characters';
  else if (description.length > 2000) errors.description = 'Description must be at most 2000 characters';

  if (!category) errors.category = 'Category is required';

  const parsedTeamSize = Number(values.teamSize);
  if (
    values.teamSize === '' ||
    !Number.isInteger(parsedTeamSize) ||
    parsedTeamSize < 1 ||
    parsedTeamSize > 20
  ) {
    errors.teamSize = 'Team size must be a whole number between 1 and 20';
  } else if (parsedTeamSize < minTeamSize) {
    errors.teamSize = `Team size cannot be less than current team members (${minTeamSize})`;
  }

  for (const field of ['requiredSkills', 'techStack']) {
    const items = parseCommaList(values[field]);
    if (items.length > MAX_LIST_ITEMS) {
      errors[field] = `Use at most ${MAX_LIST_ITEMS} items`;
    } else if (items.some((item) => item.length > 50)) {
      errors[field] = 'Each item must be at most 50 characters';
    }
  }

  if (values.deadline) {
    const d = new Date(values.deadline);
    if (Number.isNaN(d.getTime())) {
      errors.deadline = 'Deadline must be a valid date';
    }
  }

  return errors;
};

/**
 * Shared create/edit project form with client validation and server error mapping.
 */
const ProjectForm = ({
  initialValues,
  onSubmit,
  submitLabel,
  submittingLabel,
  cancelTo,
  serverErrors = null,
  formError = null,
  onDismissError,
  submitting = false,
  minTeamSize = 1,
}) => {
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [aiError, setAiError] = useState(null);

  useEffect(() => {
    if (serverErrors) {
      setFieldErrors((prev) => ({ ...prev, ...serverErrors }));
    }
  }, [serverErrors]);

  const handleGenerateDescription = async () => {
    const trimmedTitle = values.title.trim();
    if (trimmedTitle.length < 3) {
      setFieldErrors((prev) => ({
        ...prev,
        title: 'Enter a project title (at least 3 characters) before generating a description.',
      }));
      return;
    }

    setAiError(null);
    setGeneratingDesc(true);
    try {
      const res = await aiService.generateProjectDescription({
        title: trimmedTitle,
        category: values.category.trim(),
        details: values.description.trim(),
        requiredSkills: parseCommaList(values.requiredSkills),
        techStack: parseCommaList(values.techStack),
      });
      setValues((prev) => ({
        ...prev,
        description: res.description || prev.description,
        requiredSkills:
          !prev.requiredSkills.trim() && res.suggestedSkills?.length > 0
            ? res.suggestedSkills.join(', ')
            : prev.requiredSkills,
      }));
      setFieldErrors((prev) => ({ ...prev, description: undefined }));
    } catch (err) {
      setAiError(getApiError(err).message);
    } finally {
      setGeneratingDesc(false);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validateProjectForm(values, minTeamSize);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    await onSubmit({
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category.trim(),
      requiredSkills: parseCommaList(values.requiredSkills),
      techStack: parseCommaList(values.techStack),
      teamSize: Number(values.teamSize),
      status: values.status,
      deadline: values.deadline ? values.deadline : null,
    });
  };

  // Ensure a project with a custom category still shows its category as selectable.
  const categories =
    values.category && !PROJECT_CATEGORIES.includes(values.category)
      ? [values.category, ...PROJECT_CATEGORIES]
      : PROJECT_CATEGORIES;

  return (
    <Card>
      <Alert type="error" message={formError} onDismiss={onDismissError} className="mb-5" />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="project-title"
          name="title"
          label="Project title"
          placeholder="e.g. Campus Study Matcher"
          value={values.title}
          onChange={handleChange}
          error={fieldErrors.title}
          required
        />

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="project-description" className="cf-label !mb-0">
              Description
            </label>
            {isAiEnabled() && (
              <Button
                type="button"
                variant="secondary"
                className="!px-3 !py-1 !text-xs"
                loading={generatingDesc}
                disabled={submitting}
                onClick={handleGenerateDescription}
              >
                {generatingDesc ? 'Generating…' : 'Generate description with AI'}
              </Button>
            )}
          </div>
          {isAiEnabled() && (
            <Alert
              type="error"
              message={aiError}
              onDismiss={() => setAiError(null)}
              className="mb-2"
            />
          )}
          <textarea
            id="project-description"
            name="description"
            rows={5}
            maxLength={2000}
            className={`cf-input resize-y ${fieldErrors.description ? 'cf-input-error' : ''}`}
            placeholder="Describe the problem you are solving, project goals, and what collaborators will build."
            value={values.description}
            onChange={handleChange}
            aria-invalid={fieldErrors.description ? 'true' : undefined}
            aria-describedby={fieldErrors.description ? 'project-description-error' : 'project-description-hint'}
            required
          />
          {fieldErrors.description ? (
            <p id="project-description-error" role="alert" className="cf-field-error">
              {fieldErrors.description}
            </p>
          ) : (
            <p id="project-description-hint" className="mt-1.5 text-sm text-ink-500">
              {values.description.length}/2000 characters
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="project-category" className="cf-label">
              Category
            </label>
            <select
              id="project-category"
              name="category"
              className={`cf-input ${fieldErrors.category ? 'cf-input-error' : ''}`}
              value={values.category}
              onChange={handleChange}
              aria-invalid={fieldErrors.category ? 'true' : undefined}
              aria-describedby={fieldErrors.category ? 'project-category-error' : undefined}
            >
              <option value="">Select category</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {fieldErrors.category && (
              <p id="project-category-error" role="alert" className="cf-field-error">
                {fieldErrors.category}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="project-status" className="cf-label">
              Status
            </label>
            <select
              id="project-status"
              name="status"
              className={`cf-input ${fieldErrors.status ? 'cf-input-error' : ''}`}
              value={values.status}
              onChange={handleChange}
              aria-invalid={fieldErrors.status ? 'true' : undefined}
              aria-describedby={fieldErrors.status ? 'project-status-error' : undefined}
            >
              {PROJECT_STATUSES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {fieldErrors.status && (
              <p id="project-status-error" role="alert" className="cf-field-error">
                {fieldErrors.status}
              </p>
            )}
          </div>
        </div>

        <Input
          id="project-requiredSkills"
          name="requiredSkills"
          label="Required skills"
          placeholder="React, UI Design, Technical Writing"
          hint="Comma-separated list of skills you are looking for (up to 20)."
          value={values.requiredSkills}
          onChange={handleChange}
          error={fieldErrors.requiredSkills}
        />

        <Input
          id="project-techStack"
          name="techStack"
          label="Technology stack"
          placeholder="React, Node.js, MongoDB, Tailwind CSS"
          hint="Comma-separated technologies used in this project (up to 20)."
          value={values.techStack}
          onChange={handleChange}
          error={fieldErrors.techStack}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="project-teamSize"
            name="teamSize"
            label="Team size"
            type="number"
            min={minTeamSize}
            max={20}
            hint={`Total spots including you (${minTeamSize}–20).`}
            value={values.teamSize}
            onChange={handleChange}
            error={fieldErrors.teamSize}
            required
          />

          <Input
            id="project-deadline"
            name="deadline"
            label="Target deadline"
            type="date"
            hint="Optional target completion date."
            value={values.deadline}
            onChange={handleChange}
            error={fieldErrors.deadline}
          />
        </div>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Link to={cancelTo} className="cf-btn-secondary">
            Cancel
          </Link>
          <Button type="submit" loading={submitting}>
            {submitting ? submittingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Card>
  );
};

export default ProjectForm;
