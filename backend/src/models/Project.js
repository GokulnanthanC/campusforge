import mongoose from 'mongoose';

export const PROJECT_STATUSES = ['open', 'in_progress', 'completed', 'archived'];

const stringListValidator = (label) => ({
  validator: (value) =>
    Array.isArray(value) &&
    value.length <= 20 &&
    value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 50),
  message: `${label} must be at most 20 items of at most 50 characters each`,
});

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Project title is required'],
      trim: true,
      minlength: [3, 'Project title must be at least 3 characters'],
      maxlength: [120, 'Project title must be at most 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Project description is required'],
      trim: true,
      minlength: [10, 'Project description must be at least 10 characters'],
      maxlength: [2000, 'Project description must be at most 2000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Project category is required'],
      trim: true,
      maxlength: [60, 'Category must be at most 60 characters'],
    },
    requiredSkills: {
      type: [String],
      default: [],
      validate: stringListValidator('Required skills'),
    },
    techStack: {
      type: [String],
      default: [],
      validate: stringListValidator('Technology stack'),
    },
    teamSize: {
      type: Number,
      required: [true, 'Team size is required'],
      min: [1, 'Team size must be at least 1'],
      max: [20, 'Team size must be at most 20'],
      validate: {
        validator: (value) => Number.isInteger(value),
        message: 'Team size must be a whole number',
      },
      default: 4,
    },
    teamMembers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project owner is required'],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Status must be open, in_progress, completed, or archived',
      },
      default: 'open',
      index: true,
    },
    deadline: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

projectSchema.index({ createdAt: -1 });
projectSchema.index({ category: 1 });

projectSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Project = mongoose.model('Project', projectSchema);

export default Project;
