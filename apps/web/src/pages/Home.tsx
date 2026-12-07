// Home Page

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Star, Truck, Shield, RotateCcw, Tag, Zap, Package, Bell } from 'lucide-react';
import { apiClient } from '../services/api';
import { Product } from '@ecommerce/shared-types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

export function Home() {
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          apiClient.products.getFeatured(8),
          apiClient.categories.list({ isActive: true, limit: 6 }),
        ]);

        if (productsRes.data.success) {
          const products = productsRes.data.data.products;
          setFeaturedProducts(products.length ? products : (await apiClient.products.list({ limit: 8, status: 'ACTIVE' })).data.data.data);
        }
        if (categoriesRes.data.success) {
          setCategories(categoriesRes.data.data.data);
        }
      } catch {
        setError('Failed to load homepage data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(price));
  };

  const features = [
    { icon: Truck, title: 'Free Shipping', desc: 'On orders over $100' },
    { icon: Shield, title: 'Account Checkout', desc: 'Your cart and saved addresses' },
    { icon: RotateCcw, title: 'Easy Returns', desc: '30-day return policy' },
    { icon: Bell, title: 'Order Updates', desc: 'Updates in your account' },
  ];

  const fallbackCategories = [
    { name: 'Electronics', slug: 'electronics', image: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&auto=format&fit=crop&q=85' },
    { name: 'Clothing', slug: 'clothing', image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&auto=format&fit=crop&q=85' },
    { name: 'Home & Garden', slug: 'home-garden', image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800&auto=format&fit=crop&q=85' },
    { name: 'Sports & Outdoors', slug: 'sports-outdoors', image: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&auto=format&fit=crop&q=85' },
    { name: 'Books', slug: 'books', image: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=800&auto=format&fit=crop&q=85' },
    { name: 'Beauty', slug: 'beauty', image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=800&auto=format&fit=crop&q=85' },
  ];
  const categoriesDisplay = categories.length ? categories.map(category => ({
    name: category.name,
    slug: category.slug,
    image: category.image || fallbackCategories.find(item => item.slug === category.slug)?.image || fallbackCategories[0].image,
  })) : fallbackCategories;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {error && <p role="status" className="container-custom pt-4 text-sm text-red-700">{error}. Please refresh to try again.</p>}
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-primary-50 via-white to-secondary-50 py-20 lg:py-32 overflow-hidden">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiMyMmM1NWUiIGZpbGwtb3BhY2l0eT0iMC4wMyI+PHBhdGggZD0iTTM2IDM0di00aC0ydjRoLTR2Mmg0djRoMnYtNGg0di0yaC00em0wLTMwVjBoLTJ2NEg0djRoLTJ2Mmg0djRoMnYtMkY2eg00em0wLTMwVjRoLTJ2NEg0djRoLTJ2Mmg0djRoMnYtMkY2eiIvPjwvZz48L2c+PC9zdmc+')] opacity-50" />
        <div className="container-custom relative">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-100 text-primary-800 text-sm font-medium mb-6 animate-fade-in">
              <Zap className="w-4 h-4" />
              Summer Sale - Up to 50% Off!
            </span>
            <h1 className="heading-1 text-balance mb-6 animate-slide-up">
              Discover Quality Products
              <br />
              <span className="text-primary-600">At Unbeatable Prices</span>
            </h1>
            <p className="text-xl text-secondary-600 mb-8 max-w-2xl animate-slide-up" style={{ animationDelay: '100ms' }}>
              Shop the latest trends in electronics, fashion, home goods, and more.
              Fast shipping, easy returns, and secure checkout.
            </p>
            <div className="flex flex-wrap gap-4 animate-slide-up" style={{ animationDelay: '200ms' }}>
              <Link to="/products" className="btn-primary btn-lg">
                Shop Now
                <ArrowRight className="w-5 h-5" />
              </Link>
            <Link to="/products?sort=price-asc" className="btn-outline btn-lg">
                View Sale Items
              </Link>
            </div>
          </div>

          {/* Floating Product Cards */}
          <div className="hidden lg:block absolute right-0 top-20 w-96">
            <div className="space-y-4">
              {featuredProducts.slice(0, 3).map((product, index) => (
                <Link
                  key={product.id}
                  to={`/products/${product.id}`}
                  className="card-hover animate-slide-up"
                  style={{ animationDelay: `${300 + index * 100}ms` }}
                >
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-secondary-50">
                    {product.images[0] && (
                      <img
                        src={product.images[0].url}
                        alt={product.images[0].altText || product.name}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-medium text-primary-600">{product.category?.name}</p>
                    <h3 className="font-semibold text-secondary-900 mt-1 line-clamp-1">{product.name}</h3>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-lg font-bold text-secondary-900">{formatPrice(product.price)}</span>
                      {product.compareAtPrice && (
                        <span className="text-sm text-secondary-400 line-through">{formatPrice(product.compareAtPrice)}</span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Bar */}
      <section className="bg-white border-y border-secondary-200 py-12">
        <div className="container-custom">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {features.map((feature, index) => (
              <div key={index} className="flex items-center gap-4 text-center md:text-left">
                <div className="w-14 h-14 rounded-xl bg-primary-100 flex items-center justify-center text-primary-600 mx-auto md:mx-0">
                  <feature.icon className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-semibold text-secondary-900">{feature.title}</h3>
                  <p className="text-sm text-secondary-500">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="section bg-secondary-50">
        <div className="container-custom">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="heading-2">Shop by Category</h2>
              <p className="text-secondary-600 mt-2">Explore our curated collections</p>
            </div>
            <Link to="/products" className="btn-outline">
              View All
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {categoriesDisplay.map((category) => (
              <Link
                key={category.slug}
                to={`/products?category=${category.slug}`}
                className="group relative aspect-square min-h-[160px] rounded-2xl overflow-hidden bg-secondary-300"
              >
                <img src={category.image} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent group-hover:from-black/80 transition-colors" />
                <div className="relative z-10 p-6 h-full flex flex-col justify-between">
                  <div>
                    <h3 className="text-white font-bold text-xl mt-auto group-hover:translate-y-[-2px] transition-transform">{category.name}</h3>
                  </div>
                  <span className="text-sm font-medium text-white/90">Shop collection <ArrowRight className="ml-1 inline h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="section">
        <div className="container-custom">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="heading-2">Featured Products</h2>
              <p className="text-secondary-600 mt-2">Handpicked selections just for you</p>
            </div>
            <Link to="/products?featured=true" className="btn-outline">
              View All
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {featuredProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="text-center py-16">
              <Package className="w-16 h-16 text-secondary-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-secondary-900 mb-2">No featured products yet</h3>
              <Link to="/products" className="btn-primary">Browse All Products</Link>
            </div>
          )}
        </div>
      </section>

      {/* Trust Badges */}
      <section className="bg-secondary-900 text-white py-16">
        <div className="container-custom">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div className="p-6">
              <Tag className="w-12 h-12 text-primary-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Product Details</h3>
              <p className="text-secondary-400">Review images, prices, and descriptions</p>
            </div>
            <div className="p-6">
              <Zap className="w-12 h-12 text-primary-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Order Progress</h3>
              <p className="text-secondary-400">Follow status updates in your account</p>
            </div>
            <div className="p-6">
              <RotateCcw className="w-12 h-12 text-primary-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Easy Returns</h3>
              <p className="text-secondary-400">30-day money-back guarantee</p>
            </div>
            <div className="p-6">
              <Star className="w-12 h-12 text-primary-400 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">Top Rated</h3>
              <p className="text-secondary-400">Read and write product reviews</p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog call to action */}
      <section className="section bg-primary-600">
        <div className="container-custom text-center">
          <h2 className="heading-2 text-white mb-4">Find your next favorite</h2>
          <p className="text-primary-100 mb-8 max-w-2xl mx-auto">
            Browse the current catalog, explore collections, and compare product details before checkout.
          </p>
          <Link to="/products" className="btn-primary inline-flex bg-white px-8 py-4 text-primary-600 hover:bg-white/90">Browse products<ArrowRight className="ml-2 h-5 w-5" /></Link>
        </div>
      </section>
    </div>
  );
}

// Product Card Component
function ProductCard({ product }: { product: any }) {
  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(price));
  };

  return (
    <Link to={`/products/${product.id}`} className="card-hover group">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-secondary-50">
        {product.images[0] && (
          <img
            src={product.images[0].url}
            alt={product.images[0].altText || product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        )}
        {product.compareAtPrice && (
          <span className="absolute top-3 left-3 bg-red-500 text-white text-xs font-medium px-2 py-1 rounded">
            -{Math.round((1 - Number(product.price) / Number(product.compareAtPrice)) * 100)}%
          </span>
        )}
        <div className="absolute top-3 right-3">
          <button className="w-9 h-9 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
            <svg className="w-5 h-5 text-secondary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        </div>
      </div>
      <div className="p-4">
        <p className="text-xs font-medium text-primary-600 uppercase tracking-wide mb-1">{product.category?.name}</p>
        <h3 className="font-semibold text-secondary-900 line-clamp-1 mb-2 group-hover:text-primary-600 transition-colors">{product.name}</h3>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold text-secondary-900">{formatPrice(product.price)}</span>
          {product.compareAtPrice && (
            <span className="text-sm text-secondary-400 line-through">{formatPrice(product.compareAtPrice)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
