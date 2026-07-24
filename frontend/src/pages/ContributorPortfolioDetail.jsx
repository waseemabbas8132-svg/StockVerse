import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import './ContributorDashboard.css';

const categoryOptions = [
  'Nature',
  'People',
  'Travel',
  'Architecture',
  'Food',
  'Technology',
  'Abstract',
  'Business',
  'Fashion',
  'Sports',
];

export default function ContributorPortfolioDetail() {
  const { uploadId } = useParams();
  const navigate = useNavigate();
  const [upload, setUpload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    title: '',
    description: '',
    keywords: '',
    category: '',
  });
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    const fetchUpload = async () => {
      try {
        const response = await api.get(`/contributor/uploads/${uploadId}`);
        const uploadData = response.data.upload;
        setUpload(uploadData);
        setFormState({
          title: uploadData.title || '',
          description: uploadData.description || '',
          keywords: uploadData.keywords || '',
          category: uploadData.category || '',
        });
      } catch (error) {
        console.error('Failed to load upload details', error);
      } finally {
        setLoading(false);
      }
    };

    fetchUpload();
  }, [uploadId]);

  const backendBase = api.defaults.baseURL?.replace('/api', '') ?? '';

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormState((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!upload) return;

    setSaving(true);
    setSaveMessage('');

    try {
      const response = await api.patch(`/contributor/uploads/${upload.id}`, formState);
      setUpload(response.data.upload);
      setSaveMessage('Your asset details were saved successfully.');
    } catch (error) {
      console.error('Failed to save asset details', error);
      setSaveMessage('Unable to save asset details. Please try again.');
    } finally {
      setSaving(false);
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
              <p>Loading portfolio item…</p>
            </main>
            <ContributorFooter />
          </div>
        </div>
      </div>
    );
  }

  if (!upload) {
    return (
      <div className="contributor-dashboard">
        <div className="page-shell">
          <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => navigate('/contributor/portfolio')} />
          <div className="main-content">
            <ContributorHeader onUploadClick={() => navigate('/contributor/dashboard')} onProfileClick={() => {}} />
            <main className="content-area">
              <div className="dashboard-card">
                <h1>Asset not found</h1>
                <p>This asset could not be loaded. Please go back to your portfolio and try again.</p>
                <button type="button" className="portfolio-action-button" onClick={() => navigate('/contributor/portfolio')}>
                  Back to portfolio
                </button>
              </div>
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
                <p className="status-badge">Review submission</p>
                <h1>{upload.original_name}</h1>
                <p>
                  Add the final submission details before sending your image to the contributor workflow. Use a descriptive title,
                  add relevant keywords, and choose the most accurate category.
                </p>
              </section>
            </div>

            <div className="portfolio-detail-grid">
              <div className="asset-preview-card">
                {upload.mime_type.startsWith('image/') ? (
                  <img
                    className="asset-preview-image"
                    src={`${backendBase}/${upload.file_path}`}
                    alt={upload.original_name}
                  />
                ) : (
                  <div className="portfolio-file-icon">{upload.original_name.split('.').pop().toUpperCase()}</div>
                )}

                <div className="asset-preview-meta">
                  <span className="asset-preview-badge">{upload.status?.toUpperCase() || 'PENDING'}</span>
                  <h2>{upload.title || 'Untitled asset'}</h2>
                  <p>{upload.description || 'Add a clear, concise description to help buyers discover your work.'}</p>
                  <p>
                    Uploaded file: <strong>{upload.original_name}</strong><br />
                    MIME type: <strong>{upload.mime_type}</strong><br />
                    File size: <strong>{Math.round(upload.size / 1024)} KB</strong>
                  </p>
                </div>
              </div>

              <div className="asset-form-card">
                <form onSubmit={handleSubmit}>
                  <div className="asset-form-group">
                    <label htmlFor="title">Image title</label>
                    <input
                      id="title"
                      name="title"
                      type="text"
                      className="asset-form-input"
                      value={formState.title}
                      onChange={handleChange}
                      placeholder="e.g. Sunset over the city skyline"
                    />
                  </div>


                  <div className="asset-form-group">
                    <label htmlFor="description">Description</label>
                    <textarea
                      id="description"
                      name="description"
                      className="asset-form-textarea"
                      value={formState.description}
                      onChange={handleChange}
                      placeholder="Describe the subject, mood, and use case for this image."
                    />
                  </div>

                  <div className="asset-form-group">
                    <label htmlFor="keywords">Keywords</label>
                    <input
                      id="keywords"
                      name="keywords"
                      type="text"
                      className="asset-form-input"
                      value={formState.keywords}
                      onChange={handleChange}
                      placeholder="Add comma-separated keywords like beach, sunset, travel"
                    />
                  </div>

                  <div className="asset-form-group">
                    <label htmlFor="category">Category</label>
                    <select
                      id="category"
                      name="category"
                      className="asset-form-select"
                      value={formState.category}
                      onChange={handleChange}
                    >
                      <option value="">Select a category</option>
                      {categoryOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="asset-form-footer">
                    <button className="asset-submit-button" type="submit" disabled={saving}>
                      {saving ? 'Saving…' : 'Submit content'}
                    </button>
                    <button
                      type="button"
                      className="portfolio-action-button"
                      onClick={() => navigate('/contributor/portfolio')}
                    >
                      Back to portfolio
                    </button>
                  </div>

                  {saveMessage && <p className="text-muted">{saveMessage}</p>}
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
