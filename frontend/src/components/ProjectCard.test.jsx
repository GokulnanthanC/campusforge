import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProjectCard from './ProjectCard.jsx';

const sampleProject = {
  _id: 'p1',
  title: 'Campus AI Study Matcher',
  description: 'Matches students by coursework and availability for study groups.',
  category: 'AI / ML',
  status: 'open',
  requiredSkills: ['React', 'Python', 'UI Design', 'Node.js', 'Figma', 'Testing'],
  techStack: ['React', 'FastAPI', 'MongoDB'],
  teamSize: 4,
  teamMembers: [{ _id: 'u1', fullName: 'Ada Lovelace' }],
  owner: {
    _id: 'u1',
    fullName: 'Ada Lovelace',
    department: 'Computer Science',
    profilePicture: '',
  },
  deadline: '2027-05-01T00:00:00.000Z',
};

const renderCard = (props = {}) =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ProjectCard project={sampleProject} {...props} />
    </MemoryRouter>
  );

describe('ProjectCard', () => {
  it('renders title, description, category, status, owner, and team capacity', () => {
    renderCard();

    expect(screen.getByRole('link', { name: 'Campus AI Study Matcher' })).toHaveAttribute(
      'href',
      '/projects/p1'
    );
    expect(screen.getByText(/Matches students by coursework/i)).toBeInTheDocument();
    expect(screen.getByText('AI / ML')).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Computer Science')).toBeInTheDocument();
    expect(screen.getByText('1 / 4 members')).toBeInTheDocument();
    expect(screen.getByText(/May 1, 2027/)).toBeInTheDocument();
  });

  it('caps visible skill chips and shows overflow count', () => {
    renderCard();

    expect(screen.getByText('Figma')).toBeInTheDocument();
    expect(screen.queryByText('Testing')).not.toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });

  it('shows Owner badge when isOwner is true', () => {
    renderCard({ isOwner: true });
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });
});
