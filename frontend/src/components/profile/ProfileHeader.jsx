import { memo } from 'react';
import { BadgeCheck } from 'lucide-react';

const memberSince = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

function ProfileHeader({ user, levelName }) {
  const verified = Boolean(user?.email_verified_at);

  return (
    <div className="flex flex-col items-center px-6 pb-6 text-center">
      <div className="relative">
        <img
          src={user?.avatar_url || '/assets/image/profile-img.jpg'}
          alt={user?.name || 'Profile'}
          className="h-24 w-24 rounded-full object-cover ring-4 ring-slate-100"
          onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
        />
        {verified && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5" title="Verified contributor">
            <BadgeCheck className="h-6 w-6 fill-blue-500 text-white" />
          </span>
        )}
      </div>

      <h2 className="mt-3 flex items-center gap-1.5 text-lg font-bold text-slate-900">
        {user?.name || 'Contributor'}
      </h2>
      <p className="text-xs text-slate-400">Contributor ID: #{user?.id ?? '—'}</p>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {levelName && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
            {levelName} Contributor
          </span>
        )}
        <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">
          Member since {memberSince(user?.created_at)}
        </span>
        {verified && (
          <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
            Verified
          </span>
        )}
      </div>
    </div>
  );
}

export default memo(ProfileHeader);
