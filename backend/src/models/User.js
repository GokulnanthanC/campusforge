import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const BCRYPT_SALT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 8;
// bcrypt only considers the first 72 bytes of a password; longer inputs are
// silently truncated, which can make distinct passwords collide.
const MAX_PASSWORD_BYTES = 72;

const emailSchemaValidator = {
  validator: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
  message: 'Please provide a valid email address',
};

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: [100, 'Full name must be at most 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: emailSchemaValidator,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`],
      validate: {
        validator: (value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES,
        message: 'Password is too long',
      },
      // Never returned by queries unless explicitly selected with .select('+password').
      select: false,
    },
    collegeName: {
      type: String,
      trim: true,
      maxlength: [200, 'College name must be at most 200 characters'],
      default: '',
    },
    department: {
      type: String,
      trim: true,
      maxlength: [100, 'Department must be at most 100 characters'],
      default: '',
    },
    yearOfStudy: {
      type: Number,
      enum: {
        values: [1, 2, 3, 4],
        message: 'Year of study must be between 1 and 4',
      },
    },
    skills: {
      type: [String],
      default: [],
      validate: {
        validator: (value) =>
          Array.isArray(value) &&
          value.length <= 20 &&
          value.every((item) => typeof item === 'string' && item.length <= 50),
        message: 'Skills must be at most 20 items of at most 50 characters each',
      },
    },
    interests: {
      type: [String],
      default: [],
      validate: {
        validator: (value) =>
          Array.isArray(value) &&
          value.length <= 20 &&
          value.every((item) => typeof item === 'string' && item.length <= 50),
        message: 'Interests must be at most 20 items of at most 50 characters each',
      },
    },
    profilePicture: {
      type: String,
      trim: true,
      maxlength: [2048, 'Profile picture URL must be at most 2048 characters'],
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio must be at most 500 characters'],
      default: '',
    },
    role: {
      type: String,
      enum: {
        values: ['student', 'teacher', 'admin'],
        message: 'Role must be student, teacher, or admin',
      },
      default: 'student',
    },
  },
  {
    timestamps: true,
  }
);

// Hash the password before saving whenever it has been set or changed.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(BCRYPT_SALT_ROUNDS);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare a candidate password against the stored hash.
userSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Never let the password (or Mongoose internals) leak into an API response,
// even if a query accidentally selects it.
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

const User = mongoose.model('User', userSchema);

export default User;
