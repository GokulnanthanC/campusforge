import React from 'react';
import { Link } from 'react-router-dom';

const About = () => (
  <div className="container max-w-3xl py-12 sm:py-16">
    <h1 className="text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">
      About CampusForge
    </h1>
    <p className="mt-5 leading-relaxed text-ink-600">
      CampusForge is an AI-powered student collaboration platform designed to
      enhance learning and teamwork. It helps students find project teammates
      by skills, interests, department, and year of study, then organize
      their work together in one place.
    </p>
    <p className="mt-4 leading-relaxed text-ink-600">
      Whether you are building a hackathon prototype, a course project, or a
      research side-project, CampusForge keeps the people and the work
      connected from the first idea to the final demo.
    </p>
    <Link to="/register" className="cf-btn-primary mt-8 !px-6 !py-3">
      Create your account
    </Link>
  </div>
);

export default About;
