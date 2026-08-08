import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Clock,
  MessageSquare,
  Archive,
  Database,
  Pencil,
  FolderPlus,
  X,
  DollarSign,
  Users,
  Receipt,
  TrendingUp,
  Camera,
  Bookmark,
  FileText,
  ArrowUpRight,
  Settings,
  UserCheck,
  Save,
  Award,
} from 'lucide-react';

const panelConfig = {
  earnings: {
    title: 'Earnings',
    items: [
      { label: 'Earnings summary', icon: DollarSign },
      { label: 'My referrals', icon: Users },
      { label: 'Payment history', icon: Clock },
      { label: 'Tax center', icon: Receipt },
    ],
  },
  portfolio: {
    title: 'Portfolio',
    items: [
      { label: 'Submit content', icon: Upload },
      { label: 'Saved content', icon: Save },
      { label: 'Pending content', icon: Clock },
      { label: 'Reviewed content', icon: MessageSquare },
      { label: 'Catalog manager', icon: Archive },
      { label: 'Data catalog', icon: Database },
      { label: 'Manage releases', icon: Pencil },
      { label: 'Collections', icon: FolderPlus },
    ],
  },
  insights: {
    title: 'Insights',
    items: [
      { label: 'Levels', icon: Award },
      { label: 'Top performers', icon: TrendingUp },
      { label: 'The shot list', icon: Camera },
      { label: 'Contributor blog', icon: Bookmark },
      { label: 'Content briefs', icon: FileText },
      { label: 'Trending content', icon: ArrowUpRight, badge: 'New' },
    ],
  },
  account: {
    title: 'Account',
    items: [
      { label: 'Account settings', icon: Settings },
      { label: 'Public profile', icon: UserCheck },
      { label: 'Legal forms', icon: FileText },
    ],
  },
};

// "Data catalog" (Shutterstock's AI-training-dataset upload flow) has no
// equivalent in this marketplace and is intentionally left out — it falls
// through to the general Portfolio view below like an unbuilt page would.
// Submit/Saved/Pending/Reviewed all land on the one portfolio page —
// ?tab=<name> just pre-selects that tab instead of routing to a separate
// locked-down page (see ContributorPortfolio.jsx's TAB_NAMES).
const PORTFOLIO_ROUTES = {
  'Submit content': '/contributor/portfolio',
  'Saved content': '/contributor/portfolio?tab=Saved+content',
  'Pending content': '/contributor/portfolio?tab=Pending',
  'Reviewed content': '/contributor/portfolio?tab=Recently+reviewed',
  'Catalog manager': '/contributor/catalog',
  'Manage releases': '/contributor/releases',
  'Collections': '/contributor/collections',
};

export default function ContributorSidebar({ onPortfolioClick }) {
  const navigate = useNavigate();
  const [activePanel, setActivePanel] = useState(null);

  const closePanel = () => setActivePanel(null);

  const goToPortfolio = () => {
    if (onPortfolioClick) {
      onPortfolioClick();
    } else {
      navigate('/contributor/portfolio');
    }
  };

  const handlePanelItemClick = (panel, label) => {
    if (panel === 'portfolio' && PORTFOLIO_ROUTES[label]) {
      closePanel();
      navigate(PORTFOLIO_ROUTES[label]);
      return;
    }

    if (panel === 'portfolio' && label === 'Data catalog') {
      closePanel();
      goToPortfolio();
      return;
    }

    if (panel === 'account' && label === 'Account settings') {
      closePanel();
      navigate('/contributor/settings');
      return;
    }

    if (panel === 'account' && label === 'Public profile') {
      closePanel();
      navigate('/contributor/public-profile');
      return;
    }

    if (panel === 'account' && label === 'Legal forms') {
      closePanel();
      navigate('/contributor/legal-forms');
      return;
    }

    if (panel === 'earnings' && label === 'Earnings summary') {
      closePanel();
      navigate('/contributor/earnings');
      return;
    }

    if (panel === 'earnings' && label === 'My referrals') {
      closePanel();
      navigate('/contributor/referrals');
      return;
    }

    if (panel === 'earnings' && label === 'Tax center') {
      closePanel();
      navigate('/contributor/tax-center');
      return;
    }

    if (panel === 'insights' && label === 'Levels') {
      closePanel();
      navigate('/contributor/levels');
      return;
    }

    // Remaining Insights / Earnings / Account items don't have dedicated
    // pages yet — just close the panel for now.
    closePanel();
  };

  return (
    <>
      <aside className="sidebar">
        <div className="menu">
          <button
            className="sidebar-link active"
            type="button"
            onClick={() => {
              closePanel();
              navigate('/contributor/dashboard');
            }}
          >
            <i className="bi bi-house" />
            <span>Home</span>
          </button>
          <button className="sidebar-link" type="button" onClick={() => setActivePanel('earnings')}>
            <i className="bi bi-coin" />
            <span>Earnings</span>
          </button>
          <button className="sidebar-link" type="button" onClick={() => setActivePanel('portfolio')}>
            <i className="bi bi-briefcase" />
            <span>Portfolio</span>
          </button>
          <button className="sidebar-link" type="button" onClick={() => setActivePanel('insights')}>
            <i className="bi bi-activity" />
            <span>Insights</span>
          </button>
        </div>

        <div className="bottom-menu">
          <div className="sidebar-divider" />
          <button className="sidebar-link" type="button" onClick={() => setActivePanel('account')}>
            <i className="bi bi-person" />
            <span>Account</span>
          </button>
          <a className="sidebar-link" href="#help">
            <i className="bi bi-question-circle" />
            <span>Help</span>
          </a>
        </div>
      </aside>

      {activePanel && (
        <div className="offcanvas-backdrop" onClick={closePanel} />
      )}

      {activePanel && (
        <div className="fixed top-0 left-[88px] z-50 h-screen w-[320px] bg-white shadow-[4px_0_20px_rgba(15,23,42,0.08)] transition-transform duration-300 ease-in-out translate-x-0">
          <div className="flex h-[64px] items-center justify-between border-b border-slate-200 px-6">
            <span className="text-lg font-medium text-slate-900">
              {panelConfig[activePanel]?.title}
            </span>
            <button
              type="button"
              onClick={closePanel}
              className="text-slate-500 hover:text-slate-900"
              aria-label="Close panel"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex h-full flex-col gap-2 px-0 py-4">
            {panelConfig[activePanel]?.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  className="flex h-[56px] w-full items-center gap-4 px-6 text-left text-[18px] font-medium text-slate-900 transition-colors duration-200 hover:bg-[#f5f5f5] hover:cursor-pointer rounded-md"
                  onClick={() => handlePanelItemClick(activePanel, item.label)}
                >
                  <Icon size={24} className="text-slate-700" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="ml-auto rounded-full bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}