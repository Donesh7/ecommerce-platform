// Register Page

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, Eye, EyeOff, AlertCircle, UserCheck, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { GoogleSignInButton } from '../../components/GoogleSignInButton';

export function Register() {
  const navigate = useNavigate();
  const { register, loginWithGoogle, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [strength, setStrength] = useState(0);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.firstName.trim()) {
      newErrors.firstName = 'First name is required';
    }

    if (!formData.lastName.trim()) {
      newErrors.lastName = 'Last name is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    const normalizedPhone = formData.phone.replace(/[\s().-]/g, '');
    if (!normalizedPhone) {
      newErrors.phone = 'Phone number is required';
    } else if (!/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) {
      newErrors.phone = 'Enter a valid phone number with country code';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one uppercase letter';
    } else if (!/[a-z]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one lowercase letter';
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one number';
    } else if (!/[^A-Za-z0-9]/.test(formData.password)) {
      newErrors.password = 'Password must contain at least one special character';
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const calculateStrength = (password: string) => {
    let score = 0;
    if (password.length >= 8) score += 25;
    if (/[A-Z]/.test(password)) score += 25;
    if (/[a-z]/.test(password)) score += 25;
    if (/[0-9]/.test(password)) score += 12.5;
    if (/[^A-Za-z0-9]/.test(password)) score += 12.5;
    return Math.min(score, 100);
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, password: value }));
    setStrength(calculateStrength(value));
  };

  const handleGoogleCredential = async (credential: string) => {
    setLoading(true);
    try {
      await loginWithGoogle(credential);
      showToast({ type: 'success', title: 'Google account connected', message: 'Your verified Google email is ready to use.' });
      navigate('/', { replace: true });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setLoading(true);
    try {
      await register({
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        phone: formData.phone.replace(/[\s().-]/g, ''),
      });
      showToast({
        type: 'success',
        title: 'Check your email',
        message: 'We sent a verification link. Verify your email before signing in.',
      });
      navigate(`/verify-email?email=${encodeURIComponent(formData.email)}`, { replace: true });
    } catch (err: any) {
      const message = err.response?.data?.error?.message || err.message || 'Registration failed';
      if (message.includes('Email already registered')) {
        showToast({ type: 'info', title: 'Account already exists', message: 'You can sign in or request a verification link if the account is still pending.' });
        navigate(`/verify-email?email=${encodeURIComponent(formData.email)}`, { replace: true });
      } else {
        setErrors({ form: message });
      }
      showToast({ type: 'error', title: 'Registration failed', message });
    } finally {
      setLoading(false);
    }
  };

  const getStrengthColor = () => {
    if (strength < 25) return 'bg-red-500';
    if (strength < 50) return 'bg-yellow-500';
    if (strength < 75) return 'bg-blue-500';
    return 'bg-green-500';
  };

  const getStrengthLabel = () => {
    if (strength < 25) return 'Weak';
    if (strength < 50) return 'Fair';
    if (strength < 75) return 'Good';
    return 'Strong';
  };

  return (
    <div className="min-h-screen bg-secondary-50 flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a2 2 0 00-2-2H6a2 2 0 00-2 2v18a2 2 0 002 2h12a2 2 0 002-2v-5" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-secondary-900">Doomsday</span>
          </Link>
          <h1 className="heading-3">Create your account</h1>
          <p className="text-secondary-600 mt-2">Join thousands of happy shoppers</p>
        </div>

        {/* Register Form */}
        <div className="bg-white rounded-2xl border border-secondary-200 p-8 shadow-sm">
          {errors.form && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm">{errors.form}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Name Fields */}
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="First Name"
                value={formData.firstName}
                onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
                error={errors.firstName}
                placeholder="John"
                autoComplete="given-name"
                required
                leftIcon={<User className="w-5 h-5" />}
              />
              <Input
                label="Last Name"
                value={formData.lastName}
                onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
                error={errors.lastName}
                placeholder="Doe"
                autoComplete="family-name"
                required
                leftIcon={<User className="w-5 h-5" />}
              />
            </div>

            <Input
              label="Email Address"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
              error={errors.email}
              placeholder="you@example.com"
              autoComplete="email"
              required
              leftIcon={<Mail className="w-5 h-5" />}
            />

            <Input
              label="Phone Number"
              type="tel"
              value={formData.phone}
              onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
              error={errors.phone}
              placeholder="+1 555 000 0000"
              autoComplete="tel"
              required
              leftIcon={<Shield className="w-5 h-5" />}
            />

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="label">Password</label>
                <span className="text-xs text-secondary-500">Strength: <span className={`${getStrengthColor().replace('bg-', 'text-')} font-medium capitalize`}>{getStrengthLabel()}</span></span>
              </div>
              <div className="relative">
                <Input
                  label=""
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={handlePasswordChange}
                  error={errors.password}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  required
                  leftIcon={<Lock className="w-5 h-5" />}
                  rightIcon={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-secondary-400 hover:text-secondary-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  }
                />
              </div>
              {/* Password Strength Meter */}
              <div className="h-1.5 bg-secondary-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${getStrengthColor()}`}
                  style={{ width: `${strength}%` }}
                />
              </div>
              <p className="text-xs text-secondary-500 mt-1">
                Must be 8+ chars with uppercase, lowercase, number & special character
              </p>
            </div>

            <Input
              label="Confirm Password"
              type={showConfirmPassword ? 'text' : 'password'}
              value={formData.confirmPassword}
              onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
              error={errors.confirmPassword}
              placeholder="Confirm your password"
              autoComplete="new-password"
              required
              leftIcon={<Lock className="w-5 h-5" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-secondary-400 hover:text-secondary-600"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              }
            />

            {/* Benefits */}
            <div className="bg-secondary-50 rounded-xl p-4">
              <h4 className="font-medium text-secondary-900 mb-3 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary-600" />
                Why create an account?
              </h4>
              <ul className="space-y-2 text-sm text-secondary-600">
                <li className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary-600" /><span>Faster checkout with saved addresses</span></li>
                <li className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary-600" /><span>Track orders and view history</span></li>
                <li className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary-600" /><span>Save items to your wishlist</span></li>
                <li className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary-600" /><span>Exclusive member discounts</span></li>
              </ul>
            </div>

            {errors.form && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span className="text-sm">{errors.form}</span>
              </div>
            )}

            <Button type="submit" className="w-full btn-lg" loading={loading}>
              {loading ? <LoadingSpinner size="sm" /> : 'Create Account'}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-secondary-600">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-primary-600 hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="relative my-8">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-secondary-200" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-4 bg-secondary-50 text-secondary-500">Or continue with</span>
          </div>
        </div>

        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={message => setErrors({ form: message })}
        />
      </div>
    </div>
  );
}
