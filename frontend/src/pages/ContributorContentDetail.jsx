import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import KeywordMenuButton from '../components/KeywordMenuButton';
import useAssetMetadataForm, { ASSET_LICENSES } from '../hooks/useAssetMetadataForm';
import './ContributorDashboard.css';

// Rights & Releases is a single mutually-exclusive choice, not independent
// checkboxes — see setRightsRelease() in useAssetMetadataForm.
const RIGHTS_RELEASE_OPTIONS = [
  { name: 'commercial', label: 'Commercial' },
  { name: 'editorial', label: 'Editorial' },
  { name: 'ai_generated', label: 'AI Generated' },
  { name: 'people_visible', label: 'People Visible' },
  { name: 'property_release', label: 'Property Release' },
  { name: 'model_release', label: 'Model Release' },
];

export default function ContributorContentDetail() {
  const { imageId } = useParams();
  const navigate = useNavigate();
  const [working, setWorking] = useState(false);
  const fileInputRef = useRef(null);

  const {
    image,
    setImage,
    loading,
    submitting,
    formState,
    categoryOptions,
    subcategoryOptions,
    hasSubcategories,
    handleChange,
    setRightsRelease,
    keywords,
    keywordInput,
    setKeywordInput,
    addKeyword,
    removeKeyword,
    handleKeywordKeyDown,
    submit,
    toast,
    setToast,
  } = useAssetMetadataForm(imageId, {
    onSubmitted: () => setTimeout(() => navigate('/contributor/portfolio'), 1400),
  });

  const saving = working || submitting;

  const handleSubmit = async (event) => {
    event.preventDefault();
    await submit();
  };

  const handleReplaceClick = () => {
    fileInputRef.current?.click();
  };

  const handleReplaceFile = async (event) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile || !image) {
      return;
    }

    setWorking(true);
    setToast('');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const response = await api.post(
        `/contributor/uploads/${image.id}/replace`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      setImage(response.data.upload);
      setToast('Image replaced successfully.');
    } catch (error) {
      console.error('Replace failed', error);
      setToast('Image replacement failed. Please try again.');
    } finally {
      setWorking(false);
      event.target.value = '';
    }
  };

  const handleDelete = async () => {
    if (!image || !window.confirm('Are you sure you want to delete this image?')) {
      return;
    }

    setWorking(true);
    setToast('');

    try {
      await api.delete(`/contributor/uploads/${image.id}`);
      navigate('/contributor/portfolio');
    } catch (error) {
      console.error('Delete failed', error);
      setToast('Delete failed. Please try again.');
    } finally {
      setWorking(false);
    }
  };

  const keywordChips = useMemo(() => keywords.map((keyword) => (
    <button key={keyword} type="button" className="keyword-chip" onClick={() => removeKeyword(keyword)}>
      {keyword} ×
    </button>
  )), [keywords, removeKeyword]);

  const clearAllKeywords = () => keywords.forEach((keyword) => removeKeyword(keyword));

  const copyKeywords = async () => {
    try {
      await navigator.clipboard.writeText(keywords.join(', '));
      setToast(`Copied ${keywords.length} keyword${keywords.length === 1 ? '' : 's'} to the clipboard.`);
    } catch {
      setToast('Could not access the clipboard.');
    }
  };

  const pasteKeywords = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
      if (parts.length === 0) {
        setToast('The clipboard has no comma-separated keywords.');
        return;
      }
      parts.forEach((part) => addKeyword(part));
      setToast(`Added ${parts.length} keyword${parts.length === 1 ? '' : 's'} from the clipboard.`);
    } catch {
      setToast('Could not read the clipboard — allow clipboard access and try again.');
    }
  };

  if (loading) {
    return (
      <div className="contributor-dashboard">
        <div className="page-shell">
          <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => navigate('/contributor/portfolio')} />
          <div className="main-content">
            <ContributorHeader onUploadClick={() => navigate('/contributor/dashboard')} onProfileClick={() => {}} />
            <main className="content-area">
              <p>Loading content details…</p>
            </main>
            <ContributorFooter />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => navigate('/contributor/portfolio')} />

        <div className="main-content">
          <ContributorHeader onUploadClick={() => navigate('/contributor/dashboard')} onProfileClick={() => {}} />

          <main className="content-area">
            <div className="content-grid">
              <section className="dashboard-card">
                <p className="status-badge">Submit Content</p>
                <h1>Complete your image details</h1>
                <p>
                  Finish the metadata for this image before sending it for review. Accurate tags,
                  category selection, and release info help your content move faster.
                </p>
              </section>
            </div>

            <div className="content-detail-grid">
              <div className="content-preview-card">
                <img className="content-preview-image" src={image.image_url} alt={image.filename} />
                <div className="content-preview-meta">
                  <h2>{image.filename}</h2>
                  <div className="content-preview-stats">
                    <span>{image.resolution || image.dimensions || 'Unknown resolution'}</span>
                    <span>{Math.round(image.file_size / 1024)} KB</span>
                  </div>
                  <div className="content-preview-stats">
                    <span>Uploaded {image.uploaded_at}</span>
                    <span className="status-chip">{image.status}</span>
                  </div>
                </div>
                <div className="content-preview-actions">
                    <button type="button" className="secondary-button" onClick={handleReplaceClick} disabled={saving}>
                      {saving ? 'Working…' : 'Replace Image'}
                    </button>
                    <button type="button" className="secondary-button" onClick={handleDelete} disabled={saving}>
                      Delete Image
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/*,.eps"
                      className="sr-only"
                      style={{ display: 'none' }}
                      onChange={handleReplaceFile}
                    />
                </div>
              </div>

              <div className="content-form-card">
                <form onSubmit={handleSubmit}>
                  <div className="asset-form-group">
                    <label htmlFor="title">Title *</label>
                    <input id="title" name="title" type="text" className="asset-form-input" value={formState.title} onChange={handleChange} required />
                  </div>

                  <div className="asset-form-group">
                    <label htmlFor="description">Description *</label>
                    <textarea id="description" name="description" className="asset-form-textarea" value={formState.description} onChange={handleChange} required />
                  </div>

                  <div className="asset-form-row">
                    <div className="asset-form-group">
                      <label htmlFor="category">Category *</label>
                      <select id="category" name="category" className="asset-form-select" value={formState.category} onChange={handleChange} required>
                        <option value="">Choose category</option>
                        {categoryOptions.map((category) => (
                          <option key={category} value={category}>{category}</option>
                        ))}
                      </select>
                    </div>

                    {hasSubcategories && (
                      <div className="asset-form-group">
                        <label htmlFor="sub_category">Subcategory</label>
                        <select
                          id="sub_category"
                          name="sub_category"
                          className="asset-form-select"
                          value={formState.sub_category}
                          onChange={handleChange}
                        >
                          <option value="">Choose subcategory</option>
                          {subcategoryOptions.map((sub) => (
                            <option key={sub} value={sub}>{sub}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="asset-form-group">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <label>Keywords *</label>
                      <KeywordMenuButton
                        keywordCount={keywords.length}
                        onCopy={copyKeywords}
                        onPaste={pasteKeywords}
                        onClear={clearAllKeywords}
                      />
                    </div>
                    <div className="keyword-input-wrapper">
                      <input
                        id="keywordInput"
                        name="keywordInput"
                        type="text"
                        className="asset-form-input"
                        value={keywordInput}
                        onChange={(event) => setKeywordInput(event.target.value)}
                        onKeyDown={handleKeywordKeyDown}
                        placeholder="Press Enter to add keywords"
                      />
                    </div>
                    <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: '4px' }}>
                      Type a keyword and press Enter to add it. At least one keyword is required.
                    </p>
                    <div className="keyword-chip-row">{keywordChips}</div>
                  </div>

                  <div className="asset-form-row">
                    <div className="asset-form-group">
                      <label htmlFor="image_type">Image Type</label>
                      <input id="image_type" name="image_type" type="text" className="asset-form-input" value={formState.image_type} onChange={handleChange} />
                    </div>
                    <div className="asset-form-group">
                      <label htmlFor="license">License *</label>
                      <select id="license" name="license" className="asset-form-select" value={formState.license} onChange={handleChange} required>
                        <option value="">Choose license</option>
                        {ASSET_LICENSES.map((license) => (
                          <option key={license} value={license}>{license}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="asset-form-group option-group">
                    <p>Rights &amp; Releases *</p>
                    <div className="toggle-row">
                      {RIGHTS_RELEASE_OPTIONS.map((option) => (
                        <button
                          key={option.name}
                          type="button"
                          className={`toggle-button${formState[option.name] ? ' active' : ''}`}
                          onClick={() => setRightsRelease(option.name)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="asset-form-footer">
                    <button className="asset-submit-button" type="submit" disabled={saving}>
                      {saving ? 'Submitting…' : 'Submit Content'}
                    </button>
                  </div>

                  {toast && <p className="text-muted">{toast}</p>}
                </form>
              </div>
            </div>
          </main>

          <ContributorFooter />
        </div>
      </div>
    </div>
  );
}