// Product Detail Page

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Star, Truck, Shield, RotateCcw, Heart, Share2, Minus, Plus, Check, ChevronLeft, ChevronRight, MessageSquare, Tag } from 'lucide-react';
import { apiClient } from '../services/api';
import { Review } from '@ecommerce/shared-types';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

export function ProductDetail() {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [product, setProduct] = useState<any>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 0, title: '', comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [savingWishlist, setSavingWishlist] = useState(false);

  const fetchProduct = useCallback(async () => {
    if (!id && !slug) return;

    setLoading(true);
    setError(null);

    try {
      const productRes = id ? await apiClient.products.get(id) : await apiClient.products.getBySlug(slug!);

      if (productRes.data.success) {
        const currentProduct = productRes.data.data.product;
        setProduct(currentProduct);
        if (isAuthenticated) {
          try {
            const wishlistResponse = await apiClient.wishlist.check(currentProduct.id);
            setIsWishlisted(Boolean(wishlistResponse.data.data.isWishlisted));
          } catch { setIsWishlisted(false); }
        } else setIsWishlisted(false);
        const [reviewsResult, relatedResult] = await Promise.allSettled([
          apiClient.reviews.list(currentProduct.id, { page: 1, limit: 10 }),
          apiClient.products.getRelated(currentProduct.id, 4),
        ]);
        setReviews(reviewsResult.status === 'fulfilled' && reviewsResult.value.data.success
          ? reviewsResult.value.data.data.data
          : []);
        setRelatedProducts(relatedResult.status === 'fulfilled' && relatedResult.value.data.success
          ? relatedResult.value.data.data.products
          : []);
      } else {
        throw new Error('Product not found');
      }
    } catch {
      setError('Product not found');
    } finally {
      setLoading(false);
    }
  }, [id, slug, isAuthenticated]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(price));
  };

  const handleAddToCart = async () => {
    if (!product) return;

    try {
      await addToCart(product.id, quantity);
      showToast({
        type: 'success',
        title: 'Added to cart',
        message: `${product.name} has been added to your cart`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Failed to add to cart',
        message: err.response?.data?.error?.message || 'Please try again',
      });
    }
  };

  const handleBuyNow = async () => {
    if (!product) return;
    navigate(`/checkout?buyNow=${encodeURIComponent(product.id)}&quantity=${quantity}`);
  };

  const toggleWishlist = async () => {
    if (!product) return;
    if (!isAuthenticated) { navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`); return; }
    setSavingWishlist(true);
    try {
      if (isWishlisted) await apiClient.wishlist.remove(product.id);
      else await apiClient.wishlist.add(product.id);
      setIsWishlisted(!isWishlisted);
      showToast({ type: 'success', title: isWishlisted ? 'Removed from wishlist' : 'Saved to wishlist', message: product.name });
    } catch (requestError: any) {
      showToast({ type: 'error', title: 'Wishlist update failed', message: requestError?.response?.data?.error?.message || 'Please try again.' });
    } finally { setSavingWishlist(false); }
  };

  const handleSubmitReview = async () => {
    if (!isAuthenticated) {
      showToast({ type: 'error', title: 'Login required', message: 'Please log in to submit a review' });
      return;
    }

    if (!reviewForm.rating) {
      showToast({ type: 'error', title: 'Rating required', message: 'Please select a rating' });
      return;
    }

    setSubmittingReview(true);
    try {
      await apiClient.reviews.create({
        productId: product!.id,
        rating: reviewForm.rating,
        title: reviewForm.title,
        comment: reviewForm.comment,
      });
      showToast({ type: 'success', title: 'Review submitted', message: 'Thank you for your review!' });
      setReviewModalOpen(false);
      setReviewForm({ rating: 0, title: '', comment: '' });
      fetchProduct();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Failed to submit', message: err.response?.data?.error?.message || 'Please try again' });
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary-50">
        <div className="text-center px-4">
          <svg className="w-16 h-16 text-secondary-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h1 className="text-2xl font-bold text-secondary-900 mb-2">Product Not Found</h1>
          <p className="text-secondary-500 mb-6">The product you're looking for doesn't exist or has been removed.</p>
          <Link to="/products" className="btn-primary">Continue Shopping</Link>
        </div>
      </div>
    );
  }

  const images: Array<{ url: string; altText?: string }> = product.images.length > 0 ? product.images : [{ url: '/placeholder-product.svg', altText: product.name }];
  const hasDiscount = product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price);
  const discountPercent = hasDiscount ? Math.round((1 - Number(product.price) / Number(product.compareAtPrice)) * 100) : 0;
  const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
  const availableStock = product.inventory?.availableQuantity ?? 0;
  const canPurchase = !!product.inventory && (!product.inventory.trackQuantity || product.inventory.allowBackorder || availableStock > 0);
  const maxPurchaseQuantity = product.inventory?.trackQuantity && !product.inventory.allowBackorder
    ? Math.max(1, availableStock)
    : 99;

  return (
    <div className="min-h-screen bg-secondary-50">
      {/* Breadcrumb */}
      <nav className="bg-white border-b border-secondary-200" aria-label="Breadcrumb">
        <div className="container-custom py-4">
          <ol className="flex items-center gap-2 text-sm text-secondary-500">
            <li><Link to="/" className="hover:text-primary-600">Home</Link></li>
            <li className="text-secondary-300">/</li>
            <li><Link to="/products" className="hover:text-primary-600">Products</Link></li>
            <li className="text-secondary-300">/</li>
            <li><Link to={`/products?category=${product.category?.slug}`} className="hover:text-primary-600">{product.category?.name}</Link></li>
            <li className="text-secondary-300">/</li>
            <li className="text-secondary-900 truncate max-w-xs" aria-current="page">{product.name}</li>
          </ol>
        </div>
      </nav>

      <div className="container-custom py-8 lg:py-12">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Product Gallery */}
          <div className="space-y-4">
            {/* Main Image */}
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-secondary-50">
              <button
                onClick={() => setImageZoomOpen(true)}
                className="w-full h-full focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded-2xl"
                aria-label="Zoom product image"
              >
                <img
                  src={images[selectedImage].url}
                  alt={images[selectedImage].altText || product.name}
                  className="w-full h-96 object-cover transition-transform duration-300 hover:scale-[1.02]"
                />
              </button>
              {hasDiscount && (
                <span className="absolute top-4 left-4 bg-red-500 text-white text-sm font-bold px-3 py-1 rounded-lg">
                  -{discountPercent}% OFF
                </span>
              )}
              <div className="absolute top-4 right-4 flex flex-col gap-2">
                <button
                  onClick={() => setImageZoomOpen(true)}
                  className="w-10 h-10 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                  aria-label="Zoom image"
                >
                  <svg className="w-5 h-5 text-secondary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </button>
                <button
                  className="w-10 h-10 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                  aria-label="Share product"
                >
                  <Share2 className="w-5 h-5 text-secondary-700" />
                </button>
              </div>
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide">
                {images.map((image, index) => (
                  <button
                    key={index}
                    onClick={() => setSelectedImage(index)}
                    className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all ${
                      selectedImage === index
                        ? 'border-primary-500 ring-2 ring-primary-500/20'
                        : 'border-transparent hover:border-primary-300'
                    }`}
                    aria-label={`View image ${index + 1}`}
                    aria-current={selectedImage === index}
                  >
                    <img
                      src={image.url}
                      alt={image.altText || `${product.name} - image ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Image Zoom Modal */}
            <Modal
              isOpen={imageZoomOpen}
              onClose={() => setImageZoomOpen(false)}
              size="full"
              showCloseButton
            >
              <div className="relative aspect-square">
                <img
                  src={images[selectedImage].url}
                  alt={images[selectedImage].altText || product.name}
                  className="w-full h-full object-contain"
                />
                <button
                  onClick={() => setSelectedImage((selectedImage - 1 + images.length) % images.length)}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-6 h-6 text-secondary-700" />
                </button>
                <button
                  onClick={() => setSelectedImage((selectedImage + 1) % images.length)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-6 h-6 text-secondary-700" />
                </button>
              </div>
            </Modal>
          </div>

          {/* Product Info */}
          <div className="space-y-6">
            {/* Category & Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/products?category=${product.category?.slug}`}
                className="text-sm text-primary-600 hover:text-primary-700 font-medium"
              >
                {product.category?.name}
              </Link>
              {hasDiscount && (
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-500 text-white text-sm font-bold rounded-full">
                  <Tag className="w-3 h-3" />
                  {discountPercent}% OFF
                </span>
              )}
              {product.isFeatured && (
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-primary-500 text-white text-sm font-medium rounded-full">
                  <Star className="w-3 h-3" />
                  Featured
                </span>
              )}
            </div>

            {/* Title */}
            <h1 className="heading-1 lg:heading-2">{product.name}</h1>

            {/* Rating */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map(star => (
                  <Star
                    key={star}
                    className={`w-5 h-5 ${star <= Math.round(avgRating) ? 'text-yellow-400 fill-current' : 'text-secondary-300'}`}
                  />
                ))}
              </div>
              <span className="text-lg font-semibold text-secondary-900">{avgRating.toFixed(1)}</span>
              <Link to="#reviews" className="text-secondary-600 hover:text-primary-600 text-sm font-medium">
                ({reviews.length} reviews)
              </Link>
            </div>

            {/* Price */}
            <div className="flex items-baseline gap-4 flex-wrap">
              <span className="text-3xl lg:text-4xl font-bold text-secondary-900">
                {formatPrice(product.price)}
              </span>
              {hasDiscount && (
                <span className="text-2xl text-secondary-400 line-through">
                  {formatPrice(product.compareAtPrice!)}
                </span>
              )}
              {hasDiscount && (
                <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-500 text-white text-lg font-bold rounded-lg">
                  -{discountPercent}%
                </span>
              )}
            </div>

            {/* Short Description */}
            {product.shortDescription && (
              <p className="text-secondary-600 text-lg">{product.shortDescription}</p>
            )}

            {/* Stock Status */}
            <div className="flex items-center gap-3">
              {canPurchase ? (
                <div className="flex items-center gap-2 text-green-600">
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  <span className="font-medium text-green-700">
                    {!product.inventory?.trackQuantity ? 'Available' : availableStock > 0 ? `In Stock (${availableStock} left)` : 'Available to backorder'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-red-600">
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L10 10.586l3.293-3.293a1 1 0 011.414 1.414L10 11.414l3.293 3.293a1 1 0 011.414-1.414L10 11.414l3.293 3.293a1 1 0 011.414-1.414L10 8.586l3.293-3.293a1 1 0 00-1.414 1.414L10 8.586l-3.293 3.293a1 1 0 00-1.414 1.414z" clipRule="evenodd" /></svg>
                  <span className="font-medium text-red-600">
                    Out of Stock
                  </span>
                </div>
              )}
            </div>

            {/* SKU */}
            <p className="text-sm text-secondary-500">SKU: <span className="font-mono text-secondary-700">{product.sku}</span></p>

            {/* Quantity Selector */}
            <div className="flex items-center gap-4">
              <label className="font-medium text-secondary-700">Quantity:</label>
              <div className="flex items-center border border-secondary-300 rounded-lg overflow-hidden">
                <button
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  className="w-12 h-12 flex items-center justify-center hover:bg-secondary-50 disabled:opacity-50"
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-5 h-5 text-secondary-600" />
                </button>
                <input
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.min(maxPurchaseQuantity, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="w-16 h-12 text-center text-lg font-semibold border-none focus:outline-none"
                  min={1}
                  max={maxPurchaseQuantity}
                />
                <button
                  onClick={() => setQuantity(q => Math.min(maxPurchaseQuantity, q + 1))}
                  className="w-12 h-12 flex items-center justify-center hover:bg-secondary-50"
                  disabled={quantity >= maxPurchaseQuantity}
                  aria-label="Increase quantity"
                >
                  <Plus className="w-5 h-5 text-secondary-600" />
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4">
              <Button
                onClick={handleAddToCart}
                disabled={!canPurchase}
                className="flex-1 btn-lg"
                size="lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a2 2 0 00-2-2H6a2 2 0 00-2 2v18a2 2 0 002 2h12a2 2 0 002-2v-5" />
                </svg>
                Add to Cart
              </Button>
              <Button
                onClick={handleBuyNow}
                disabled={!canPurchase}
                className="flex-1 btn-lg"
                size="lg"
              >
                Buy Now
              </Button>
            </div>

            {/* Wishlist & Share */}
            <div className="flex gap-3">
              <button
                onClick={() => void toggleWishlist()}
                disabled={savingWishlist}
                className="flex-1 btn-outline flex items-center justify-center gap-2"
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-current text-red-500' : ''}`} />
                <span>{isWishlisted ? 'Saved' : 'Save'}</span>
              </button>
              <button
                className="btn-outline"
                aria-label="Share product"
              >
                <Share2 className="w-5 h-5" />
              </button>
            </div>

            {/* Trust Badges */}
            <div className="flex flex-wrap gap-4 pt-4 border-t border-secondary-200">
              <div className="flex items-center gap-2 text-sm text-secondary-600">
                <Truck className="w-5 h-5 text-primary-600" />
                <span>Free shipping over $100</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-secondary-600">
                <RotateCcw className="w-5 h-5 text-primary-600" />
                <span>30-day returns</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-secondary-600">
                <Shield className="w-5 h-5 text-primary-600" />
                <span>Secure checkout</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs Section */}
        <div className="lg:col-span-2">
          <div className="border-t border-secondary-200 pt-8">
            <nav className="flex gap-8 mb-8 border-b border-secondary-200" aria-label="Product tabs">
              <button
                onClick={() => document.getElementById('description')?.scrollIntoView({ behavior: 'smooth' })}
                className="pb-3 font-medium text-secondary-700 hover:text-primary-600 border-b-2 border-transparent hover:border-primary-500 transition-colors"
              >
                Description
              </button>
              <button
                onClick={() => document.getElementById('specifications')?.scrollIntoView({ behavior: 'smooth' })}
                className="pb-3 font-medium text-secondary-500 hover:text-primary-600 border-b-2 border-transparent hover:border-primary-500 transition-colors"
              >
                Specifications
              </button>
              <button
                onClick={() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' })}
                className="pb-3 font-medium text-secondary-500 hover:text-primary-600 border-b-2 border-transparent hover:border-primary-500 transition-colors"
              >
                Reviews ({reviews.length})
              </button>
            </nav>

            {/* Description */}
            <section id="description" className="mb-12">
              <h2 className="heading-3 mb-4">Product Description</h2>
              <div className="prose prose-secondary max-w-none text-secondary-600">
                {product.description ? (
                  <p className="whitespace-pre-wrap">{product.description}</p>
                ) : (
                  <p className="text-secondary-500">No description available for this product.</p>
                )}
              </div>
            </section>

            {/* Specifications */}
            <section id="specifications" className="mb-12">
              <h2 className="heading-3 mb-4">Specifications</h2>
              <div className="bg-secondary-50 rounded-xl p-6">
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <dt className="font-medium text-secondary-900">Brand</dt>
                  <dd className="text-secondary-600">{product.category?.name}</dd>
                  <dt className="font-medium text-secondary-900">SKU</dt>
                  <dd className="text-secondary-600 font-mono">{product.sku}</dd>
                  <dt className="font-medium text-secondary-900">Weight</dt>
                  <dd className="text-secondary-600">{product.weight ? `${product.weight} kg` : 'N/A'}</dd>
                  <dt className="font-medium text-secondary-900">Status</dt>
                  <dd className="text-secondary-600 capitalize">{product.status.toLowerCase().replace('_', ' ')}</dd>
                  <dt className="font-medium text-secondary-900">Dimensions</dt>
                  <dd className="text-secondary-600">N/A</dd>
                  <dt className="font-medium text-secondary-900">Warranty</dt>
                  <dd className="text-secondary-600">Manufacturer warranty included</dd>
                </dl>
              </div>
            </section>

            {/* Reviews */}
            <section id="reviews" className="mb-12">
              <div className="flex items-center justify-between mb-6">
                <h2 className="heading-3">Customer Reviews</h2>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map(star => (
                      <Star
                        key={star}
                        className={`w-5 h-5 ${star <= Math.round(avgRating) ? 'text-yellow-400 fill-current' : 'text-secondary-300'}`}
                      />
                    ))}
                  </div>
                  <span className="text-2xl font-bold text-secondary-900">{avgRating.toFixed(1)}</span>
                  <span className="text-secondary-500">({reviews.length} reviews)</span>
                </div>
              </div>

              {isAuthenticated ? (
                <button
                  onClick={() => setReviewModalOpen(true)}
                  className="btn-primary mb-6"
                >
                  <Star className="w-5 h-5" />
                  Write a Review
                </button>
              ) : (
                <p className="text-secondary-600 mb-6">
                  <Link to="/login" className="font-medium text-primary-600 hover:underline">Log in</Link> to write a review
                </p>
              )}

              {reviews.length === 0 ? (
                <div className="text-center py-12">
                  <MessageSquare className="w-12 h-12 text-secondary-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-secondary-900 mb-2">No reviews yet</h3>
                  <p className="text-secondary-500">Be the first to review this product!</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {reviews.map(review => (
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </div>
              )}
            </section>

            {/* Related Products */}
            {relatedProducts.length > 0 && (
              <section className="mb-12">
                <h2 className="heading-3 mb-6">You May Also Like</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {relatedProducts.map(product => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Review Modal */}
        <Modal
          isOpen={reviewModalOpen}
          onClose={() => { setReviewModalOpen(false); setReviewForm({ rating: 0, title: '', comment: '' }); }}
          title="Write a Review"
          size="lg"
        >
          <div className="space-y-6">
            <div>
              <label className="label">Your Rating</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    onClick={() => setReviewForm(f => ({ ...f, rating: star }))}
                    aria-label={`Rate ${star} out of 5`}
                    aria-pressed={reviewForm.rating === star}
                    className={`w-12 h-12 rounded-lg border-2 flex items-center justify-center transition-all ${
                      reviewForm.rating >= star
                        ? 'border-yellow-400 bg-yellow-50 text-yellow-400'
                        : 'border-secondary-200 hover:border-yellow-300'
                    }`}
                  >
                    <Star className={`w-7 h-7 ${reviewForm.rating >= star ? 'fill-current text-yellow-400' : 'text-secondary-300'}`} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Review Title</label>
              <Input
                value={reviewForm.title}
                onChange={(e) => setReviewForm(f => ({ ...f, title: e.target.value }))}
                placeholder="Summarize your experience"
                required
              />
            </div>
            <div>
              <label className="label">Your Review</label>
              <textarea
                value={reviewForm.comment}
                onChange={(e) => setReviewForm(f => ({ ...f, comment: e.target.value }))}
                rows={4}
                className="input resize-y"
                placeholder="Share your detailed experience..."
              />
            </div>
            <div className="flex gap-3 pt-4 border-t border-secondary-200">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setReviewModalOpen(false); setReviewForm({ rating: 0, title: '', comment: '' }); }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={handleSubmitReview}
                disabled={submittingReview || !reviewForm.rating}
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </div>
  );
}

// Review Card Component
function ReviewCard({ review }: { review: Review }) {
  return (
    <div className="bg-white border border-secondary-200 rounded-xl p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
            <span className="text-sm font-medium text-primary-700">
              {review.user?.firstName?.[0] || review.user?.email?.[0]?.toUpperCase()}
            </span>
          </div>
          <div>
            <p className="font-medium text-secondary-900">{review.user?.firstName} {review.user?.lastName?.[0]}.</p>
            <p className="text-sm text-secondary-500">{new Date(review.createdAt).toLocaleDateString()}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map(star => (
            <Star
              key={star}
              className={`w-5 h-5 ${star <= review.rating ? 'text-yellow-400 fill-current' : 'text-secondary-300'}`}
            />
          ))}
        </div>
      </div>
      {review.title && (
        <h4 className="font-medium text-secondary-900 mt-4 mb-1">{review.title}</h4>
      )}
      <p className="text-secondary-600 mt-2 whitespace-pre-wrap">{review.comment}</p>
      {review.images && review.images.length > 0 && (
        <div className="flex gap-2 mt-4">
          {review.images.map((img: string, i: number) => (
            <img key={i} src={img} alt={`Review image ${i + 1}`} className="w-20 h-20 rounded-lg object-cover" />
          ))}
        </div>
      )}
      {review.isVerifiedPurchase && (
        <p className="text-green-600 text-sm mt-4 flex items-center gap-1">
          <Check className="w-4 h-4" />
          Verified Purchase
        </p>
      )}
    </div>
  );
}

// Reuse ProductCard from Products page
function ProductCard({ product }: { product: any }) {
  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(price));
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
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <button className="w-9 h-9 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg">
            <Star className="w-5 h-5 text-secondary-700" />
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
