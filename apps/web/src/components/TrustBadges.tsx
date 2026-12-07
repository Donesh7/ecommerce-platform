// Trust Badges Component

import React from 'react';

interface TrustBadgeProps {
  icon: React.ReactNode;
  label: string;
}

export function TrustBadge({ icon, label }: TrustBadgeProps) {
  return (
    <div className="flex items-center gap-2 text-sm text-secondary-600">
      <span className="w-5 h-5 text-primary-600 flex-shrink-0">{icon}</span>
      <span>{label}</span>
    </div>
  );
}

export const TRUST_BADGES = [
  {
    icon: (
      <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 011-1h2a1 1 0 011 1v15a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h2" />
      </svg>
    ),
    label: 'Free shipping over $100'
  },
  {
    icon: (
      <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.049c-.07-.006-.152-.017-.23-.026A11.94 11.94 0 0012 2.944c-3.526 0-6.78 1.48-10 4.047" />
      </svg>
    ),
    label: 'Secure checkout'
  },
  {
    icon: (
      <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
    ),
    label: '30-day returns'
  },
];