import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import * as aiService from '@/api/aiService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Spinner from '@/components/ui/Spinner';
import { parseCommaList } from '@/utils/projects';
import { isAiEnabled } from '@/utils/features';

/**
 * AI Project Idea Generator (/ai/ideas):
 * Generates project ideas from student interests and preferred technologies
 * via POST /api/ai/project-ideas.
 */
const AiIdeaGenerator = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [interests, setInterests] = useState((user?.interests || []).join(', '));
  const [technologies, setTechnologies] = useState((user?.skills || []).join(', '));
  const [count, setCount] = useState('3');

  const [ideas, setIdeas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fieldError, setFieldError] = useState(null);

  if (!isAiEnabled()) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            AI Project Idea Generator
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            AI-powered suggestions are currently paused.
          </p>
        </div>
        <Card>
          <Alert
            type="info"
            message="AI features are currently paused. You can still create and manage projects manually."
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/projects/new" className="cf-btn-primary">
              Create project manually
            </Link>
            <Link to="/projects" className="cf-btn-secondary">
              Explore projects
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const handleGenerate = async (event) => {
    event.preventDefault();
    const interestList = parseCommaList(interests);
    const techList = parseCommaList(technologies);

    if (interestList.length === 0 && techList.length === 0) {
      setFieldError('Enter at least one interest or preferred technology.');
      return;
    }

    setFieldError(null);
    setError(null);
    setLoading(true);
    try {
      const data = await aiService.generateProjectIdeas({
        interests: interestList,
        technologies: techList,
        count: Number(count),
      });
      setIdeas(data.ideas || []);
    } catch (err) {
      setError(getApiError(err).message);
      setIdeas([]);
    } finally {
      setLoading(false);
    }
  };

  const handleUseIdea = (idea) => {
    navigate('/projects/new', {
      state: {
        prefill: {
          title: idea.title || '',
          description: idea.description || '',
          category: idea.category || '',
          requiredSkills: (idea.requiredSkills || []).join(', '),
          techStack: (idea.techStack || []).join(', '),
        },
      },
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            AI Project Idea Generator
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Turn your interests and preferred technologies into structured campus project ideas.
          </p>
        </div>
        <Link to="/projects/new" className="cf-btn-secondary">
          Create manually
        </Link>
      </div>

      <Card
        title="Tell us what you want to build with"
        description="Provide your interests, technologies, or both (comma-separated)."
      >
        <Alert type="error" message={error || fieldError} onDismiss={() => { setError(null); setFieldError(null); }} className="mb-4" />

        <form onSubmit={handleGenerate} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="ai-interests"
              name="interests"
              label="Your interests"
              placeholder="Education, Sustainability, Healthcare"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
            />
            <Input
              id="ai-technologies"
              name="technologies"
              label="Preferred technologies"
              placeholder="React, Node.js, Python"
              value={technologies}
              onChange={(e) => setTechnologies(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-44">
              <label htmlFor="ai-idea-count" className="cf-label">
                Number of ideas
              </label>
              <select
                id="ai-idea-count"
                className="cf-input"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              >
                <option value="2">2 ideas</option>
                <option value="3">3 ideas</option>
                <option value="4">4 ideas</option>
                <option value="5">5 ideas</option>
              </select>
            </div>

            <Button type="submit" loading={loading}>
              {loading ? 'Generating ideas…' : 'Generate project ideas'}
            </Button>
          </div>
        </form>
      </Card>

      {loading && <Spinner label="Asking AI for tailored project ideas…" />}

      {!loading && ideas.length > 0 && (
        <ul className="space-y-4" aria-label="Generated project ideas">
          {ideas.map((idea, idx) => (
            <li key={`${idea.title}-${idx}`}>
              <article className="cf-card p-5 transition-shadow hover:shadow-lift">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {idea.category && (
                      <span className="inline-flex items-center rounded-md bg-ink-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">
                        {idea.category}
                      </span>
                    )}
                    <h2 className="mt-2 text-lg font-semibold text-ink-900">{idea.title}</h2>
                  </div>
                  <Button type="button" onClick={() => handleUseIdea(idea)}>
                    Use this idea
                  </Button>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-ink-700">{idea.description}</p>

                <div className="mt-4 grid gap-4 border-t border-ink-100 pt-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Required skills
                    </h3>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {(idea.requiredSkills || []).map((skill) => (
                        <li
                          key={skill}
                          className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700"
                        >
                          {skill}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Tech stack
                    </h3>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {(idea.techStack || []).map((tech) => (
                        <li
                          key={tech}
                          className="rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-medium text-ink-700"
                        >
                          {tech}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AiIdeaGenerator;
