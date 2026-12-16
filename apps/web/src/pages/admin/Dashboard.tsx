// Admin Dashboard Page

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, DollarSign, Users as UsersIcon, Box, Tag, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { apiClient } from '../../services/api';
import { formatPrice } from '../../utils/currency';

type Overview = {
  summary: { revenue: number; totalOrders: number; customers: number; activeProducts: number; pendingOrders: number };
  recentOrders: { id: string; orderNumber: string; total: number | string; currency: string; status: string; createdAt: string; user: { firstName: string; lastName: string } }[];
};


interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  change?: string;
  changeType?: 'positive' | 'negative';
  href?: string;
}

function StatCard({ title, value, icon, change, changeType, href }: StatCardProps) {
  return (
    <Link to={href || '#'} className="card-hover p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-secondary-600">{title}</p>
          <p className="text-3xl font-bold text-secondary-900 mt-1">{value}</p>
          {change && (
            <p className={`text-sm mt-1 ${changeType === 'positive' ? 'text-green-600' : 'text-red-600'}`}>
              {change}
            </p>
          )}
        </div>
        <div className="w-12 h-12 rounded-xl bg-primary-100 flex items-center justify-center text-primary-600">
          {icon}
        </div>
      </div>
    </Link>
  );
}

export function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');
  const loadOverview = useCallback(async () => {
    setLoadingData(true);
    setDataError('');
    try {
      const response = await apiClient.analytics.overview(30);
      setOverview(response.data.data);
    } catch (error: any) {
      setDataError(error.response?.data?.error?.message || 'Could not load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-secondary-900 mb-4">Access Denied</h1>
          <p className="text-secondary-600">You don't have permission to access this page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary-50">
      <div className="container-custom py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="heading-2">Admin Dashboard</h1>
            <p className="text-secondary-600 mt-1">Welcome back, {user.firstName}!</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => window.print()}>Print report</Button>
            <Button onClick={() => void loadOverview()} disabled={loadingData}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
          </div>
        </div>
        {dataError && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{dataError}</p>}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Revenue"
            value={loadingData ? '…' : formatPrice(Number(overview?.summary.revenue || 0))}
            icon={<DollarSign className="w-6 h-6" />}
            change="Captured payments"
            href="/admin/analytics"
          />
          <StatCard
            title="Total Orders"
            value={loadingData ? '…' : overview?.summary.totalOrders ?? 0}
            icon={<ShoppingCart className="w-6 h-6" />}
            change={overview ? `${overview.summary.pendingOrders} pending or processing` : undefined}
            href="/admin/orders"
          />
          <StatCard
            title="Total Customers"
            value={loadingData ? '…' : overview?.summary.customers ?? 0}
            icon={<UsersIcon className="w-6 h-6" />}
            change="Customer accounts"
            href="/admin/customers"
          />
          <StatCard
            title="Active Products"
            value={loadingData ? '…' : overview?.summary.activeProducts ?? 0}
            icon={<Box className="w-6 h-6" />}
            change="Currently listed"
            href="/admin/products"
          />
        </div>

        {/* Quick Actions */}
        <div className="mb-8">
          <h2 className="heading-3 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link to="/admin/products/new" className="card-hover p-6 text-center">
              <Box className="w-12 h-12 rounded-xl bg-primary-100 flex items-center justify-center text-primary-600 mx-auto mb-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Box>
              <h3 className="font-semibold text-secondary-900">Add Product</h3>
              <p className="text-secondary-500 text-sm mt-1">Create a new product listing</p>
            </Link>
            <Link to="/admin/orders" className="card-hover p-6 text-center">
              <ShoppingCart className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center text-green-600 mx-auto mb-3" />
              <h3 className="font-semibold text-secondary-900">Manage Orders</h3>
              <p className="text-secondary-500 text-sm mt-1">View and process orders</p>
            </Link>
            <Link to="/admin/customers" className="card-hover p-6 text-center">
              <UsersIcon className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center text-purple-600 mx-auto mb-3" />
              <h3 className="font-semibold text-secondary-900">Customers</h3>
              <p className="text-secondary-500 text-sm mt-1">Manage customer accounts</p>
            </Link>
            <Link to="/admin/coupons" className="card-hover p-6 text-center">
              <Tag className="w-12 h-12 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600 mx-auto mb-3" />
              <h3 className="font-semibold text-secondary-900">Coupons</h3>
              <p className="text-secondary-500 text-sm mt-1">Create promotions</p>
            </Link>
            <Link to="/admin/audit-logs" className="card-hover p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary-100 text-secondary-700">✓</div>
              <h3 className="font-semibold text-secondary-900">Audit history</h3>
              <p className="mt-1 text-sm text-secondary-500">Review recorded admin actions</p>
            </Link>
          </div>
        </div>

        {/* Recent Orders */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="heading-3">Recent Orders</h2>
            <Link to="/admin/orders" className="text-sm text-primary-600 hover:underline">View All</Link>
          </div>
          <div className="bg-white rounded-2xl border border-secondary-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-secondary-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-secondary-500 uppercase tracking-wider">Order #</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-secondary-500 uppercase tracking-wider">Customer</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-secondary-500 uppercase tracking-wider">Total</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-secondary-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-secondary-500 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-secondary-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-secondary-200">
                  {overview?.recentOrders.map((order) => <tr key={order.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-secondary-900">{order.orderNumber}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-secondary-600">{order.user.firstName} {order.user.lastName}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-secondary-900">{order.currency} {Number(order.total).toFixed(2)}</td>
                    <td className="px-6 py-4 whitespace-nowrap"><span className="inline-flex items-center rounded-full bg-secondary-100 px-2.5 py-0.5 text-xs font-medium text-secondary-800">{order.status}</span></td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-secondary-500">{new Date(order.createdAt).toLocaleDateString()}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium"><Link to="/admin/orders" className="text-primary-600 hover:text-primary-900">View</Link></td>
                  </tr>)}
                  {!loadingData && !overview?.recentOrders.length && <tr><td colSpan={6} className="px-6 py-8 text-center text-sm text-secondary-500">No orders yet.</td></tr>}
                  {loadingData && <tr><td colSpan={6} className="px-6 py-8 text-center text-sm text-secondary-500">Loading recent orders…</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
