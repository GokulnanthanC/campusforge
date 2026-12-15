import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StudentCard from './StudentCard.jsx';

const baseStudent = {
  _id: 'u1',
  fullName: 'Ada Lovelace',
  collegeName: 'Analytical Engines U',
  department: 'Mathematics',
  yearOfStudy: 2,
  bio: 'I compute things.',
  skills: ['React', 'Node.js', 'Python'],
  interests: ['AI', 'Music'],
  profilePicture: '',
};

describe('StudentCard', () => {
  it('renders name, meta line, bio, and chips', () => {
    render(<StudentCard student={baseStudent} />);

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText(/Analytical Engines U/)).toBeInTheDocument();
    expect(screen.getByText(/Mathematics/)).toBeInTheDocument();
    expect(screen.getByText(/2nd year/)).toBeInTheDocument();
    expect(screen.getByText('I compute things.')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('AI')).toBeInTheDocument();
  });

  it('shows initials when there is no usable picture', () => {
    render(<StudentCard student={baseStudent} />);
    expect(screen.getByText('AL')).toBeInTheDocument();
  });

  it('renders an https picture via img, and ignores non-https URLs', () => {
    const { rerender, container } = render(
      <StudentCard student={{ ...baseStudent, profilePicture: 'https://example.com/a.png' }} />
    );
    // alt="" images expose role "presentation", not "img" — query the tag.
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute('src', 'https://example.com/a.png');

    rerender(
      <StudentCard student={{ ...baseStudent, profilePicture: 'http://evil.example/a.png' }} />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('AL')).toBeInTheDocument();
  });

  it('caps visible chips and shows an overflow count', () => {
    const manySkills = Array.from({ length: 9 }, (_, i) => `Skill${i + 1}`);
    render(<StudentCard student={{ ...baseStudent, skills: manySkills }} />);

    expect(screen.getByText('Skill1')).toBeInTheDocument();
    expect(screen.getByText('Skill6')).toBeInTheDocument();
    expect(screen.queryByText('Skill7')).not.toBeInTheDocument();
    expect(screen.getByText('+3 more')).toBeInTheDocument();
  });

  it('shows a placeholder when the student has no bio', () => {
    render(<StudentCard student={{ ...baseStudent, bio: '' }} />);
    expect(screen.getByText('No bio yet.')).toBeInTheDocument();
  });

  it('never renders email or role fields', () => {
    render(
      <StudentCard
        student={{ ...baseStudent, email: 'ada@example.com', role: 'admin' }}
      />
    );
    expect(screen.queryByText('ada@example.com')).not.toBeInTheDocument();
    expect(screen.queryByText('admin')).not.toBeInTheDocument();
  });
});
