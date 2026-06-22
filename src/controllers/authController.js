'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../data/store');
const ApiError = require('../utils/ApiError');
const { requireFields, isEmail } = require('../utils/validation');

const { ROLES } = store;

function publicUser(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

/**
 * POST /api/auth/register
 * Body: { name, email, password, role: 'organizer' | 'customer' }
 */
async function register(req, res) {
  const { name, email, password, role } = req.body;
  requireFields(req.body, ['name', 'email', 'password', 'role']);

  if (!isEmail(email)) {
    throw ApiError.badRequest('"email" must be a valid email address');
  }
  if (String(password).length < 6) {
    throw ApiError.badRequest('"password" must be at least 6 characters');
  }
  if (![ROLES.ORGANIZER, ROLES.CUSTOMER].includes(role)) {
    throw ApiError.badRequest(
      `"role" must be one of: ${ROLES.ORGANIZER}, ${ROLES.CUSTOMER}`
    );
  }
  if (store.findUserByEmail(email)) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = store.createUser({ name, email, passwordHash, role });

  res.status(201).json({
    user: publicUser(user),
    token: signToken(user),
  });
}

/**
 * POST /api/auth/login
 * Body: { email, password }
 */
async function login(req, res) {
  requireFields(req.body, ['email', 'password']);
  const { email, password } = req.body;

  const user = store.findUserByEmail(email);
  // Use a uniform error to avoid leaking which emails are registered.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  res.json({
    user: publicUser(user),
    token: signToken(user),
  });
}

/** GET /api/auth/me — current authenticated user. */
async function me(req, res) {
  res.json({ user: publicUser(req.user) });
}

module.exports = { register, login, me };
