import mongoose from 'mongoose';

export const JOIN_REQUEST_STATUSES = ['pending', 'accepted', 'rejected'];

const joinRequestSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project ID is required'],
      index: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Student ID is required'],
      index: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: [500, 'Message must be at most 500 characters'],
      default: '',
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: {
        values: JOIN_REQUEST_STATUSES,
        message: 'Status must be pending, accepted, or rejected',
      },
      default: 'pending',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate join requests per student + project.
joinRequestSchema.index({ project: 1, student: 1 }, { unique: true });

joinRequestSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const JoinRequest = mongoose.model('JoinRequest', joinRequestSchema);

export default JoinRequest;
