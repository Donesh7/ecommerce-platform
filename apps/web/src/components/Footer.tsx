// Footer Component

import { Link } from 'react-router-dom';
import { Truck, Shield, RotateCcw } from 'lucide-react';

const features = [
  { icon: Truck, title: 'Free Shipping', desc: 'On orders over ₹100' },
  { icon: Shield, title: 'Secure Payment', desc: '100% secure checkout' },
  { icon: RotateCcw, title: 'Easy Returns', desc: '30-day return policy' },
];

export function Footer() {
  return (
    <footer className="bg-secondary-900 text-secondary-300">
      {/* Features Bar */}
      <div className="bg-secondary-950 border-b border-secondary-800 py-8">
        <div className="container-custom">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <div key={index} className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary-900/30 flex items-center justify-center text-primary-400">
                  <feature.icon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-white font-semibold">{feature.title}</h3>
                  <p className="text-secondary-400 text-sm">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="py-12 lg:py-16">
        <div className="container-custom">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lg:gap-12">
            {/* Brand */}
            <div className="md:col-span-2 lg:col-span-1">
              <Link to="/" className="flex items-center gap-2 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                  <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a2 2 0 00-2-2H6a2 2 0 00-2 2v18a2 2 0 002 2h12a2 2 0 002-2v-5" />
                  </svg>
                </div>
                <span className="text-2xl font-bold text-white">Doomsday</span>
              </Link>
              <p className="text-secondary-400 mb-6 max-w-xs">
                Your premier destination for quality products at unbeatable prices.
                Shop with confidence and enjoy fast, free shipping.
              </p>
              <div className="flex gap-4">
                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-secondary-800 flex items-center justify-center text-secondary-400 hover:bg-secondary-700 hover:text-white transition-colors"
                  aria-label="Facebook"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
                </a>
                <a
                  href="https://twitter.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-secondary-800 flex items-center justify-center text-secondary-400 hover:bg-secondary-700 hover:text-white transition-colors"
                  aria-label="Twitter"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 12-10.7 4.5.3 9.2 4 13.3 3 16.6-.12 2.2-.34 4-.4 6.1 0 1.5.2 3.1-.2 4.7A10.7 10.7 0 0 1 2 22c0 5 3.3 9.2 7.8 10.2-5.6 0-10.6-3.8-10.6-8.5v-.5c1.4-.2 2.7-.4 4-.6 1.5-.4 3-1.4 4.5-3.1 0-.3 0-.5 0-.7 0 2.8 2.2 5.1 6.5 5.2A10.9 10.9 0 0 0 24 11c.4-.2.8-.4 1.2-.7"/></svg>
                </a>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-secondary-800 flex items-center justify-center text-secondary-400 hover:bg-secondary-700 hover:text-white transition-colors"
                  aria-label="Instagram"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.325.07 3.252 4.85.07 1.275 0 2.55-.012 3.58-.07 3.25-.148 4.771-1.691 4.919-4.919.058-1.325-.07-3.252-4.85-.07-1.275 0-2.55.012-3.58.07-3.25.148-4.771 1.691-4.919 4.919-.058 1.325-.07 3.252-4.85.07 1.275 0 2.55.012 3.58.07 3.25-.148 4.771-1.691 4.919-4.919zm0-4.8c2.309 0 4.167 1.89 4.167 4.167s-1.89 4.167-4.167 4.167-4.167-1.89-4.167-4.167 1.89-4.167 4.167z"/><path d="M24 12c0 .79-.12 1.56-.34 2.29"/></svg>
                </a>
                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-secondary-800 flex items-center justify-center text-secondary-400 hover:bg-secondary-700 hover:text-white transition-colors"
                  aria-label="YouTube"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.498 6.186a3.174 3.174 0 0 0-2.122-.558C16.772 4.469 12 4 12 4s-4.772.469-6.327 1.186A3.171 3.171 0 0 0 1.502 5.668a10.473 10.473 0 0 0-.357 2.15c-.073.253-.12.53-.15.823 0 3.842 1.53 6.691 4.005 8.598a3.248 3.248 0 0 0 2.045 1.06c.925.198 1.87.238 2.62.107.263-.05.514-.1.787-.14.889-.14 1.5-.5 2-.85.81-1.3.4-2.3.7-3.2 1.02-1.734 2.018-3.076 5.84-2.09 2.64-4.066 3.392-3.86 1.76-6.53 3.869-8.2l-.001.002-.002-.002C7.178 23.456 10.583 24 12 24c2.392 0 4.596-1.07 6.14-2.84.555-.6.87-1.36.87-2.3v-2.7c-.79.28-1.65.46-2.47.46-2.776 0-5.04-2.51-4.84-5.59zm0-3.228c1.338 0 2.417 1.048 2.417 2.332s-1.079 2.333-2.417 2.333-2.417-1.048-2.417-2.333 1.08-2.333 2.417-2.333zm-10.84 5.764v-4.958h2.348l-.658 1.557c-.276.658-.447 1.33-.447 2.087 0 1.71 1.36 3.1 3.042 3.1.717 0 1.36-.148 1.9-.398.046-.215.11-.43.152-.657.234-1.29.33-2.04.253-1.13.527-1.95 1.127-2.597 2.15-1.42l-.001-.001.002-.001c-.58-.28-1.04-.67-1.46-1.17l.001-.002.003-.003c2.08 1.04 4.53 1.57 7.16 1.57 2.394 0 4.33-1.59 4.84-3.63.04-.15.08-.31.12-.47.4-.35.94-.59 1.5-.59 1.67 0 3.01.95 3.82 2.53l-.003.002-.001.001zm3.84 13.51c-.21.45-.32.91-.32 1.38 0 .47.11.92.32 1.37 2.357 4.996 6.545 7.544 10.464 4.707.12-.13.24-.25.37-.36.58-.51 1.12-1.05 1.53-1.67.28-.45.52-.94.69-1.46-.51.18-1.11.27-1.71.27-1.42 0-.71-.27-1.34-.7-1.82-.68z"/></svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="bg-secondary-950 border-t border-secondary-800 py-6">
        <div className="container-custom">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-secondary-500 text-sm">
              © {new Date().getFullYear()} Doomsday. All rights reserved.
            </p>
            <div className="flex items-center gap-6">
              <Link to="/privacy" className="text-secondary-500 hover:text-white text-sm transition-colors">Privacy Policy</Link>
              <Link to="/terms" className="text-secondary-500 hover:text-white text-sm transition-colors">Terms of Service</Link>
              <Link to="/cookies" className="text-secondary-500 hover:text-white text-sm transition-colors">Cookie Policy</Link>
              <Link to="/accessibility" className="text-secondary-500 hover:text-white text-sm transition-colors">Accessibility</Link>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-secondary-500 text-sm">Payment Methods:</span>
              <div className="flex gap-2">
                <span className="w-8 h-5 bg-blue-600 rounded text-white text-xs flex items-center justify-center font-bold">VISA</span>
                <span className="w-8 h-5 bg-red-600 rounded text-white text-xs flex items-center justify-center font-bold">MC</span>
                <span className="w-8 h-5 bg-blue-900 rounded text-white text-xs flex items-center justify-center font-bold">AMEX</span>
                <span className="w-8 h-5 bg-yellow-500 rounded text-black text-xs flex items-center justify-center font-bold">PP</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
