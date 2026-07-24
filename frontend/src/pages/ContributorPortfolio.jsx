import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import BlurImage from '../components/BlurImage';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import PortfolioSelectionBar from '../components/PortfolioSelectionBar';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import Toast from '../components/Toast';
import ReviewStatusBadge from '../components/ReviewStatusBadge';
import VideoCard from '../components/video/VideoCard';
import Pagination from '../components/customer/Pagination';
import useReviewStatusPolling from '../hooks/useReviewStatusPolling';
import './ContributorDashboard.css';

const PAGE_SIZE = 6;

// Code-split: the drawer (with the full AI review UI) loads on demand.
const ImageDetailsDrawer = lazy(() => import('../components/ImageDetailsDrawer'));
const ImageUploadModal = lazy(() => import('../components/ImageUploadModal'));
const VideoDetailsDrawer = lazy(() => import('../components/video/VideoDetailsDrawer'));

const REVIEW_FILTERS = ['All', 'Approved', 'Rejected', 'Reviewing', 'Published', 'Draft', 'Manual Review', 'Removed'];

// One page for the whole portfolio — the sidebar's Submit/Saved/Pending/
// Reviewed links all point here too (?tab=<name>), just pre-selecting a
// tab instead of routing to a separate locked-down page. See TAB_NAMES
// below for the exact query-param values each link uses.
const TAB_NAMES = ['Not submitted', 'Saved content', 'Pending', 'Recently reviewed', 'Marketplace catalog'];

// "Not submitted" vs "Saved content" is a split within draft-status uploads
// that isn't visible in the raw `status` column at all (Save doesn't change
// status, only Submit does) — see hasSavedMetadata() below.
// in and saved the metadata form — title presence is a reliable proxy since
// the backend's Save endpoint always includes it when metadata exists.
const hasSavedMetadata = (image) => Boolean(image.title);

const REVIEW_TOAST = {
  approved: (name) => `AI Review Completed — "${name}" was approved. 🎉`,
  rejected: (name) => `AI Review Completed — "${name}" was rejected. Open it to see the fixes.`,
  published: (name) => `"${name}" is now published to the marketplace.`,
  manual_review: (name) => `AI Review Completed — "${name}" needs a manual review by our team.`,
  removed: (name) => `"${name}" was removed from the marketplace by an admin.`,
};

export default function ContributorPortfolio() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = TAB_NAMES.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'Not submitted';
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState(initialTab);
  const [mediaFilter, setMediaFilter] = useState('Images');
  const [reviewFilter, setReviewFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('Newest');
  const [selectedImages, setSelectedImages] = useState([]);
  const [activeImage, setActiveImage] = useState(null);
  const [drawerRefreshSignal, setDrawerRefreshSignal] = useState(0);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmittingSelected, setIsSubmittingSelected] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });
  const [imageUploadOpen, setImageUploadOpen] = useState(false);
  const [previewVideoId, setPreviewVideoId] = useState(null);
  const [videoDrawerRefreshSignal, setVideoDrawerRefreshSignal] = useState(0);
  const [page, setPage] = useState(1);
  const navigate = useNavigate();

  const fetchImages = async () => {
    setLoading(true);
    try {
      const response = await api.get('/contributor/images');
      const payload = response.data;
      const imageList = Array.isArray(payload)
        ? payload
        : payload.uploads || payload.images || [];
      setImages((currentImages) => {
        const existingIds = new Set(currentImages.map((image) => image.id));
        const merged = [...currentImages];
        imageList.forEach((image) => {
          if (!existingIds.has(image.id)) {
            merged.push(image);
          }
        });
        return merged.length > 0 ? merged : imageList;
      });
    } catch (error) {
      console.error('Failed to load images', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, []);

  // selectedTab only seeds itself from the URL on mount — navigating here
  // again from elsewhere (e.g. the off-canvas sidebar's Saved/Pending/
  // Reviewed links) while this page is already mounted changes the URL's
  // ?tab= param but doesn't remount the component, so without this the tab
  // buttons never re-sync even though the address bar did change.
  useEffect(() => {
    const urlTab = TAB_NAMES.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'Not submitted';
    setSelectedTab((current) => (current === urlTab ? current : urlTab));
  }, [searchParams]);

  useEffect(() => {
    setSelectedImages([]);
    closeDrawer();
  }, [selectedTab, mediaFilter, reviewFilter]);

  // The review-status pills only render on "Recently reviewed" (see below) —
  // leaving a non-"All" filter active while they're hidden elsewhere would
  // silently filter out content on tabs where there's no control to undo it.
  useEffect(() => {
    if (selectedTab !== 'Recently reviewed') setReviewFilter('All');
  }, [selectedTab]);

  // Any change to which images are in view (tab/media/review/search/sort)
  // means "page 1" of the new set, not wherever the customer had scrolled to.
  useEffect(() => {
    setPage(1);
  }, [selectedTab, mediaFilter, reviewFilter, searchQuery, sortOrder]);

  const showToast = (type, message) => {
    setToast({ visible: true, type, message });
  };

  // Live review updates: while any image is reviewing, poll and toast on completion.
  useReviewStatusPolling(images, setImages, (updated) => {
    const status = (updated.review_status || '').toLowerCase();
    const message = REVIEW_TOAST[status]?.(updated.filename) || `Review status updated: ${status}`;
    showToast(['rejected', 'removed'].includes(status) ? 'error' : 'success', message);

    // If the finished item is open in a drawer, reload its report in place.
    if (activeImage === updated.id) {
      setDrawerRefreshSignal((tick) => tick + 1);
    }
    if (previewVideoId === updated.id) {
      setVideoDrawerRefreshSignal((tick) => tick + 1);
    }
  });

  const isSelected = (id) => selectedImages.includes(id);

  // Docked panel — no slide animation to wait for, so closing just clears
  // which image is active and the panel falls back to its empty state.
  const closeDrawer = () => {
    setActiveImage(null);
  };

  const toggleImageSelection = (id) => {
    const isCurrentlySelected = selectedImages.includes(id);
    const nextSelected = isCurrentlySelected
      ? selectedImages.filter((existingId) => existingId !== id)
      : [...selectedImages, id];

    setSelectedImages(nextSelected);

    // Videos have their own preview modal (opened by clicking the card body,
    // see VideoCard's onPreview) — the checkbox here only toggles selection
    // for them and must never open the image-only ImageDetailsDrawer.
    const target = images.find((image) => image.id === id);
    const isVideo = (target?.content_type || '').toLowerCase() === 'video';
    if (isVideo) return;

    if (isCurrentlySelected) {
      if (activeImage === id) {
        const fallbackId = nextSelected[nextSelected.length - 1] ?? null;
        if (fallbackId) {
          setActiveImage(fallbackId);
        } else {
          closeDrawer();
        }
      }
    } else {
      setActiveImage(id);
    }
  };

  const tabStatusMap = {
    'Not submitted': ['Needs attention', 'Not submitted', 'Open', 'draft'],
    'Saved content': ['Needs attention', 'Not submitted', 'Open', 'draft'],
    Pending: ['Pending', 'In review', 'Submitted', 'Reviewing', 'manual_review'],
    'Recently reviewed': ['Reviewed', 'Approved', 'Rejected', 'Removed'],
    'Marketplace catalog': ['Published', 'Live', 'Active'],
  };

  // Which filter pill an upload belongs under — video/illustration/vector
  // each get their own bucket, everything else (including untyped legacy
  // rows) falls back to the plain "Images" bucket.
  const mediaBucket = (image) => {
    const type = (image.content_type || image.media_type || image.type || '').toString().toLowerCase();
    if (type.includes('video')) return 'Videos';
    if (type.includes('illustration')) return 'Illustrations';
    if (type.includes('vector')) return 'Vectors';
    return 'Images';
  };

  // Tab/media counts shown next to each label (e.g. "Not submitted (3)") —
  // scoped to the current media filter, same split logic filteredImages
  // uses, just without the search/review-status narrowing.
  const countForTab = (tab) => images.filter((image) => {
    const normalizedStatus = (image.status || 'Needs attention').toString().toLowerCase();
    const currentTab = tabStatusMap[tab] || [];
    const matchesStatus = currentTab.some((tabStatus) => normalizedStatus.includes(tabStatus.toLowerCase()));
    const matchesTab = tab === 'Saved content'
      ? matchesStatus && hasSavedMetadata(image)
      : tab === 'Not submitted'
        ? matchesStatus && !hasSavedMetadata(image)
        : matchesStatus;
    const matchesMedia = mediaBucket(image) === mediaFilter;
    return matchesTab && matchesMedia;
  }).length;

  const imagesCount = images.filter((image) => mediaBucket(image) === 'Images').length;
  const videosCount = images.filter((image) => mediaBucket(image) === 'Videos').length;
  const illustrationsCount = images.filter((image) => mediaBucket(image) === 'Illustrations').length;
  const vectorsCount = images.filter((image) => mediaBucket(image) === 'Vectors').length;

  const filteredImages = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const reviewKey = reviewFilter.toLowerCase();
    // Approved First / Rejected First ordering priority.
    const statusRank = (image, first) => ((image.review_status || '').toLowerCase() === first ? 0 : 1);

    return images
      .filter((image) => {
        const normalizedStatus = (image.status || 'Needs attention').toString().toLowerCase();
        const currentTab = tabStatusMap[selectedTab] || [];
        const matchesStatus = currentTab.some((tabStatus) => normalizedStatus.includes(tabStatus.toLowerCase()));
        // "Not submitted" and "Saved content" share the same underlying
        // draft status — only whether the metadata form was ever saved
        // tells them apart (Save doesn't touch `status`, only Submit does).
        const matchesTab = selectedTab === 'Saved content'
          ? matchesStatus && hasSavedMetadata(image)
          : selectedTab === 'Not submitted'
            ? matchesStatus && !hasSavedMetadata(image)
            : matchesStatus;
        const matchesMedia = mediaBucket(image) === mediaFilter;
        const matchesReview = reviewKey === 'all'
          || (image.review_status || 'draft').toLowerCase().replace(/_/g, ' ') === reviewKey;
        const matchesSearch = !query || [image.filename, image.title, image.keywords, image.category]
          .some((field) => (field || '').toString().toLowerCase().includes(query));
        return matchesTab && matchesMedia && matchesReview && matchesSearch;
      })
      .slice()
      .sort((a, b) => {
        switch (sortOrder) {
          case 'Newest':
            return new Date(b.created_at || b.uploaded_at || 0) - new Date(a.created_at || a.uploaded_at || 0);
          case 'Oldest':
            return new Date(a.created_at || a.uploaded_at || 0) - new Date(b.created_at || b.uploaded_at || 0);
          case 'Highest Score':
            return (b.overall_score ?? -1) - (a.overall_score ?? -1);
          case 'Lowest Score':
            return (a.overall_score ?? 101) - (b.overall_score ?? 101);
          case 'Approved First':
            return statusRank(a, 'approved') - statusRank(b, 'approved');
          case 'Rejected First':
            return statusRank(a, 'rejected') - statusRank(b, 'rejected');
          default:
            return (a.filename || '').localeCompare(b.filename || '');
        }
      });
  }, [images, selectedTab, mediaFilter, reviewFilter, searchQuery, sortOrder]);

  const pageCount = Math.max(1, Math.ceil(filteredImages.length / PAGE_SIZE));
  const pagedImages = useMemo(
    () => filteredImages.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredImages, page]
  );

  // Bulk delete (or anything else that shrinks the filtered set) can leave
  // the current page past the end — snap back instead of showing a blank grid.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  // "Select page" selects every item on the current page (matching the
  // reference — there's no separate "select every filtered item across all
  // pages" affordance).
  const selectPageImages = () => {
    const pageIds = pagedImages.map((image) => image.id);
    setSelectedImages(pageIds);
    if (pageIds.length === 0) {
      closeDrawer();
      return;
    }
    // Same video guard as toggleImageSelection: only open the image drawer
    // if an actual image exists on this page.
    const firstImageId = pagedImages.find((image) => (image.content_type || '').toLowerCase() !== 'video')?.id;
    if (!firstImageId) {
      closeDrawer();
      return;
    }
    setActiveImage((current) => (current && pageIds.includes(current) ? current : firstImageId));
  };

  const clearSelection = () => {
    setSelectedImages([]);
    setPreviewVideoId(null);
    closeDrawer();
  };

  const handleImageUpdated = (id, upload) => {
    setImages((currentImages) => currentImages.map((image) => (
      image.id === id
        ? {
          ...image,
          status: upload?.status ?? image.status,
          review_status: upload?.review_status ?? upload?.status ?? image.review_status,
          // updateUpload() (Save) returns metadata nested (upload.metadata.title);
          // submitContent() (Submit) returns it flattened onto the upload object
          // itself — cover both shapes so "Saved content" reclassifies the moment
          // Save resolves, without needing a full portfolio refetch.
          title: upload?.metadata?.title ?? upload?.title ?? image.title,
          keywords: upload?.metadata?.keywords ?? upload?.keywords ?? image.keywords,
          category: upload?.metadata?.category ?? upload?.category ?? image.category,
        }
        : image
    )));
  };

  const deleteSelectedImages = async () => {
    if (selectedImages.length === 0) return;

    setIsDeleting(true);
    try {
      const response = await api.delete('/contributor/uploads/bulk-delete', {
        data: { ids: selectedImages },
      });

      const deletedIds = response.data.deleted_ids || selectedImages;
      setImages((currentImages) => currentImages.filter((image) => !deletedIds.includes(image.id)));
      setSelectedImages([]);
      setActiveImage(null);
      setShowDeleteModal(false);
      showToast('success', response.data.message || `${deletedIds.length} images deleted successfully.`);
    } catch (error) {
      console.error('Bulk delete failed', error);
      showToast('error', error.response?.data?.message || 'Failed to delete selected images.');
    } finally {
      setIsDeleting(false);
    }
  };

  const submitSelectedImages = async () => {
    if (selectedImages.length === 0) return;

    setIsSubmittingSelected(true);
    try {
      const results = await Promise.allSettled(selectedImages.map(async (id) => {
        const { data } = await api.get(`/contributor/images/${id}`);
        const metadata = data.metadata || {};
        const payload = {
          title: metadata.title || '',
          description: metadata.description || '',
          category: metadata.category || '',
          sub_category: metadata.sub_category || '',
          keywords: metadata.keywords || '',
          image_type: metadata.image_type || '',
          commercial: !!metadata.commercial,
          editorial: !!metadata.editorial,
          ai_generated: !!metadata.ai_generated,
          people_visible: !!metadata.people_visible,
          property_release: !!metadata.property_release,
          model_release: !!metadata.model_release,
          license: metadata.license || '',
        };

        const rightsReleaseCount = ['commercial', 'editorial', 'ai_generated', 'people_visible', 'property_release', 'model_release']
          .filter((field) => payload[field]).length;

        if (!payload.title || !payload.description || !payload.category || !payload.keywords || !payload.license || rightsReleaseCount !== 1) {
          throw new Error('missing_required_fields');
        }

        const response = await api.post(`/contributor/content/${id}/submit`, payload);
        return { id, upload: response.data.upload };
      }));

      const succeeded = [];
      let missingCount = 0;
      let failedCount = 0;

      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          succeeded.push(result.value);
        } else if (result.reason?.message === 'missing_required_fields') {
          missingCount += 1;
        } else {
          failedCount += 1;
        }
      });

      if (succeeded.length > 0) {
        setImages((currentImages) => currentImages.map((image) => {
          const match = succeeded.find((entry) => entry.id === image.id);
          return match ? { ...image, status: match.upload?.status || 'pending' } : image;
        }));
      }

      const parts = [];
      if (succeeded.length) parts.push(`${succeeded.length} submitted`);
      if (missingCount) parts.push(`${missingCount} skipped (missing required fields)`);
      if (failedCount) parts.push(`${failedCount} failed`);

      showToast(
        succeeded.length > 0 && failedCount === 0 && missingCount === 0 ? 'success' : 'error',
        parts.join(', ') || 'Nothing to submit.'
      );
    } finally {
      setIsSubmittingSelected(false);
    }
  };

  // Thumbnail shown in the top selection bar — the first selected item,
  // matching the reference (one representative thumbnail, not a strip of all of them).
  const firstSelectedImage = images.find((image) => selectedImages.includes(image.id));
  const selectionThumbnail = firstSelectedImage?.thumbnail_url || firstSelectedImage?.image_url || null;

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => navigate('/contributor/portfolio')} />

        <div className="main-content">
          {selectedImages.length > 0 ? (
            <PortfolioSelectionBar
              selectedCount={selectedImages.length}
              totalCount={filteredImages.length}
              thumbnailUrl={selectionThumbnail}
              onClear={clearSelection}
              onSelectPage={selectPageImages}
              onSubmit={submitSelectedImages}
              onDelete={() => setShowDeleteModal(true)}
              isSubmitting={isSubmittingSelected}
            />
          ) : (
            <ContributorHeader onUploadClick={() => setImageUploadOpen(true)} onProfileClick={() => {}} />
          )}

          <main className="content-area">
            {selectedImages.length === 0 && (
              <div className="portfolio-header-row">
                <div>
                  <h1>Portfolio</h1>
                </div>
                <div className="portfolio-actions">
                  <button
                    type="button"
                    className="flex flex-col items-center gap-0.5 text-xs font-medium text-slate-500 transition hover:text-slate-700"
                    onClick={() => {
                      if (selectedImages.length === 0) {
                        showToast('error', 'Select one or more images first.');
                        return;
                      }
                      setShowDeleteModal(true);
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                      <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482 41.03 41.03 0 00-2.365-.298V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 10-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clipRule="evenodd" />
                    </svg>
                    Delete
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_450px]">
            <div className="min-w-0">

                <div className="portfolio-tabs">
                  {TAB_NAMES.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      className={`portfolio-tab ${selectedTab === tab ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedTab(tab);
                        setSearchParams(tab === 'Not submitted' ? {} : { tab });
                      }}
                    >
                      {tab} ({countForTab(tab)})
                    </button>
                  ))}
                </div>

                <div className="portfolio-filters-row">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="filter-pill-row">
                      {[
                        ['Images', imagesCount, (
                          <path fillRule="evenodd" d="M1 5.25A2.25 2.25 0 013.25 3h13.5A2.25 2.25 0 0119 5.25v9.5A2.25 2.25 0 0116.75 17H3.25A2.25 2.25 0 011 14.75v-9.5zm1.5 5.81v3.69c0 .414.336.75.75.75h13.5a.75.75 0 00.75-.75v-2.69l-2.22-2.219a.75.75 0 00-1.06 0l-1.91 1.909.47.47a.75.75 0 11-1.06 1.061l-5.16-5.16a.75.75 0 00-1.06 0L2.5 11.06zM5 6a1.5 1.5 0 100 3 1.5 1.5 0 000-3z" clipRule="evenodd" />
                        )],
                        ['Videos', videosCount, (
                          <path d="M3.25 4A2.25 2.25 0 001 6.25v7.5A2.25 2.25 0 003.25 16h9.5A2.25 2.25 0 0015 13.75v-7.5A2.25 2.25 0 0012.75 4h-9.5zM19 6.25l-4 2.25v2l4 2.25v-6.5z" />
                        )],
                        ['Illustrations', illustrationsCount, (
                          <path d="M12 2a1 1 0 01.967.744L14.146 7.2 17.5 8.5a1 1 0 010 1.866l-3.354 1.3-1.18 4.454a1 1 0 01-1.933 0L9.854 11.666 6.5 10.366a1 1 0 010-1.866l3.354-1.3 1.18-4.456A1 1 0 0112 2zM5 2a1 1 0 011 1v1h1a1 1 0 010 2H6v1a1 1 0 01-2 0V6H3a1 1 0 010-2h1V3a1 1 0 011-1zm0 10a1 1 0 011 1v1h1a1 1 0 110 2H6v1a1 1 0 11-2 0v-1H3a1 1 0 110-2h1v-1a1 1 0 011-1z" />
                        )],
                        ['Vectors', vectorsCount, (
                          <>
                            <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" />
                            <path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" />
                          </>
                        )],
                      ].map(([option, count, icon]) => (
                        <button
                          key={option}
                          type="button"
                          className={`filter-pill flex items-center gap-1.5 ${mediaFilter === option ? 'active' : ''}`}
                          onClick={() => setMediaFilter(option)}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                            {icon}
                          </svg>
                          {option} ({count})
                        </button>
                      ))}
                    </div>
                    <div className="sort-select-wrapper">
                      <select
                        id="sortOrder"
                        className="sort-select"
                        value={sortOrder}
                        onChange={(event) => setSortOrder(event.target.value)}
                      >
                        <option value="Newest">Newest</option>
                        <option value="Oldest">Oldest</option>
                        <option value="A-Z">A - Z</option>
                        <option value="Highest Score">Highest Score</option>
                        <option value="Lowest Score">Lowest Score</option>
                        <option value="Approved First">Approved First</option>
                        <option value="Rejected First">Rejected First</option>
                      </select>
                    </div>
                  </div>
                  <div className="ml-auto flex items-center gap-3">
                    <button
                      type="button"
                      className="flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-700"
                      onClick={() => showToast('error', 'Bulk CSV upload isn\'t available yet.')}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                        <path fillRule="evenodd" d="M10 3a.75.75 0 01.75.75v6.19l1.72-1.72a.75.75 0 111.06 1.06l-3 3a.75.75 0 01-1.06 0l-3-3a.75.75 0 111.06-1.06l1.72 1.72V3.75A.75.75 0 0110 3zM3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" clipRule="evenodd" />
                      </svg>
                      Upload CSV
                    </button>
                    {pageCount > 1 && (
                      <Pagination page={page} lastPage={pageCount} onChange={setPage} compact />
                    )}
                  </div>
                </div>

                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  {selectedTab === 'Recently reviewed' && (
                    <div className="flex flex-wrap gap-2">
                      {REVIEW_FILTERS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setReviewFilter(option)}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                            reviewFilter === option
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="relative w-full sm:ml-auto sm:w-72">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
                      <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
                    </svg>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Search filename, title, keyword, category…"
                      className="w-full rounded-full border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      aria-label="Search images"
                    />
                  </div>
                </div>

                {selectedImages.length > 0
                  && images.some((image) => selectedImages.includes(image.id) && (image.review_status || '').toLowerCase() === 'rejected') && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0 text-amber-500">
                      <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                    </svg>
                    Your selection includes rejected images — they cannot be published until their issues are fixed.
                  </div>
                )}

                {loading ? (
                  <div className="portfolio-grid" aria-hidden="true">
                    {Array.from({ length: 8 }, (_, index) => (
                      <div key={index} className="animate-pulse overflow-hidden rounded-3xl border border-slate-100 bg-white">
                        <div className="m-4 h-6 w-24 rounded-full bg-slate-100" />
                        <div className="h-52 bg-slate-100" />
                        <div className="space-y-2 p-4">
                          <div className="h-4 w-3/4 rounded bg-slate-100" />
                          <div className="h-6 w-1/2 rounded-full bg-slate-100" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="portfolio-grid">
                    {filteredImages.length === 0 ? (
                      <div className="empty-portfolio-state">
                        <h2>{images.length === 0 ? 'No images uploaded yet.' : 'No images match your filters.'}</h2>
                      </div>
                    ) : (
                      pagedImages.map((image) => {
                        const checked = isSelected(image.id);
                        const isVideo = (image.content_type || '').toLowerCase() === 'video';

                        if (isVideo) {
                          return (
                            <VideoCard
                              key={image.id}
                              video={image}
                              checked={checked}
                              hasSelection={selectedImages.length > 0}
                              onToggleSelect={toggleImageSelection}
                              onPreview={(video) => setPreviewVideoId(video.id)}
                            />
                          );
                        }

                        const contentType = (image.content_type || '').toLowerCase();
                        return (
                          <div
                            key={image.id}
                            className={`portfolio-card group cursor-pointer transition ${checked ? '!border-blue-500 !bg-blue-50/60 ring-2 ring-blue-200' : ''}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleImageSelection(image.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                toggleImageSelection(image.id);
                              }
                            }}
                            aria-pressed={checked}
                            aria-label={`${checked ? 'Deselect' : 'Select'} ${image.filename}`}
                          >
                            <div className="portfolio-card-header">
                              <ReviewStatusBadge status={image.review_status} score={image.overall_score} hasMetadata={hasSavedMetadata(image)} />
                              {(contentType === 'illustration' || contentType === 'vector') && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                                  {contentType === 'illustration' ? '✨ Illustration' : '✐ Vector'}
                                </span>
                              )}
                              <button
                                type="button"
                                className="portfolio-menu-button"
                                aria-label="More options"
                                onClick={(event) => event.stopPropagation()}
                              >
                                ⋯
                              </button>
                            </div>
                            <div className="portfolio-image-wrapper">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleImageSelection(image.id);
                                }}
                                aria-label={checked ? `Deselect ${image.filename}` : `Select ${image.filename}`}
                                aria-pressed={checked}
                                className={`absolute left-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-md transition-all duration-150 ease-out ${
                                  checked
                                    ? 'scale-100 border-blue-600 bg-blue-600 opacity-100'
                                    : selectedImages.length > 0
                                      ? 'scale-100 border-slate-300 bg-white/90 opacity-100'
                                      : 'scale-90 border-slate-300 bg-white/90 opacity-0 group-hover:scale-100 group-hover:opacity-100 focus-visible:scale-100 focus-visible:opacity-100'
                                }`}
                              >
                                {checked && (
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-white">
                                    <path
                                      fillRule="evenodd"
                                      d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 111.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                                      clipRule="evenodd"
                                    />
                                  </svg>
                                )}
                              </button>
                              <BlurImage
                                src={image.thumbnail_url || image.image_url}
                                blurDataUri={image.thumbnail_blur}
                                alt={image.filename}
                                className="h-[220px]"
                              />
                            </div>
                            <div className="portfolio-meta">
                              <strong>{image.filename}</strong>
                              {image.people_visible && !image.model_release && (
                                <span className="secondary-badge">Missing Model Release</span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {!loading && filteredImages.length > 0 && (
                  <Pagination page={page} lastPage={pageCount} onChange={setPage} />
                )}
            </div>

            <aside className="hidden self-start lg:block">
              <div className="sticky top-6 h-[1250px] max-h-[1250px] min-h-[1250px] w-[450px] min-w-[450px] max-w-[450px] shrink-0 grow-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <Suspense fallback={null}>
                  {previewVideoId != null ? (
                    <VideoDetailsDrawer
                      videoId={previewVideoId}
                      refreshSignal={videoDrawerRefreshSignal}
                      onSaved={(upload) => {
                        handleImageUpdated(previewVideoId, upload);
                        showToast('success', 'Video details saved.');
                      }}
                      onSubmitted={(upload) => {
                        handleImageUpdated(previewVideoId, upload);
                        showToast('success', 'Submit successful — your video is in review.');
                      }}
                    />
                  ) : activeImage ? (
                    <ImageDetailsDrawer
                      imageId={activeImage}
                      selectedIds={selectedImages}
                      refreshSignal={drawerRefreshSignal}
                      onSaved={(upload) => {
                        handleImageUpdated(activeImage, upload);
                        showToast('success', 'Metadata saved.');
                      }}
                      onSubmitted={(upload) => {
                        handleImageUpdated(activeImage, upload);
                        showToast('success', 'Submit successful — your image is in review.');
                      }}
                      onBulkSaved={(ids) => {
                        showToast('success', `Content saved to all ${ids.length} selected images.`);
                      }}
                      onBulkSubmitted={(ids) => {
                        setImages((currentImages) => currentImages.map((image) => (
                          ids.includes(image.id) ? { ...image, status: 'submitted', review_status: 'submitted' } : image
                        )));
                        showToast('success', `All content submitted for ${ids.length} images — AI review started.`);
                      }}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center px-4 py-16 text-center">
                      <p className="whitespace-nowrap text-sm font-semibold text-slate-900">Select an item to add details</p>
                      <p className="mt-2 whitespace-nowrap text-xs text-slate-400">
                        Tip: Select multiple items by holding "Shift" or "Command/Control".
                      </p>
                    </div>
                  )}
                </Suspense>
              </div>
            </aside>
            </div>
          </main>

          <ContributorFooter />
        </div>
      </div>

      <Suspense fallback={null}>
        {imageUploadOpen && (
          <ImageUploadModal
            open={imageUploadOpen}
            onClose={() => setImageUploadOpen(false)}
            onUploaded={async () => {
              // Server auto-detects Image/Illustration/Vector/Video per
              // file, so the current filter pill is left as-is rather than
              // forced — forcing it to one bucket would hide freshly
              // uploaded content of a different type from view.
              setSelectedTab('Not submitted');
              setSearchParams({});
              await fetchImages();
              showToast('success', 'Uploaded — add details and click Submit to start review.');
            }}
          />
        )}
      </Suspense>

      <DeleteConfirmModal
        open={showDeleteModal}
        count={selectedImages.length}
        isDeleting={isDeleting}
        onCancel={() => !isDeleting && setShowDeleteModal(false)}
        onConfirm={deleteSelectedImages}
      />

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
