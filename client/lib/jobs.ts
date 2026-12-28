// Shared labels and helpers for jobs, categories and prices.

export const CATEGORIES: Array<{ value: string; label: string; icon: string }> = [
  { value: 'PLUMBING', label: 'Plumbing', icon: 'drop' },
  { value: 'ELECTRICAL', label: 'Electrical', icon: 'bolt' },
  { value: 'CARPENTRY', label: 'Carpentry', icon: 'hammer' },
  { value: 'PAINTING', label: 'Painting', icon: 'brush' },
  { value: 'APPLIANCE_REPAIR', label: 'Appliances', icon: 'plug' },
  { value: 'HVAC', label: 'Heating & cooling', icon: 'fan' },
  { value: 'TILING', label: 'Tiling', icon: 'grid' },
  { value: 'TAILORING', label: 'Tailoring', icon: 'scissors' },
  { value: 'GENERAL', label: 'General', icon: 'wrench' },
];

export const categoryLabel = (value?: string | null) =>
  CATEGORIES.find((item) => item.value === value)?.label ||
  (value ? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ') : 'Service');

export const categoryIcon = (value?: string | null) =>
  CATEGORIES.find((item) => item.value === value)?.icon || 'wrench';

// Prices are in Ugandan shillings (whole numbers). One place to change the currency.
export const formatMoney = (amount?: number | null) =>
  amount === undefined || amount === null ? '—' : `UGX ${Math.round(Number(amount)).toLocaleString('en-UG')}`;

export const shortJobId = (id: string) => `#HM-${id.slice(-6).toUpperCase()}`;

export const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'IN_PROGRESS'];
export const isActiveStatus = (status: string) => ACTIVE_STATUSES.includes(status);

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Requested',
  ACCEPTED: 'Accepted',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Declined',
};
export const statusLabel = (status: string) => STATUS_LABELS[status] || status.replace(/_/g, ' ').toLowerCase();

export const statusTone = (status: string) =>
  status === 'COMPLETED'
    ? 'bg-mint-200/80 text-mint-700'
    : status === 'CANCELLED' || status === 'REJECTED'
      ? 'bg-slate-200/80 text-slate-600'
      : status === 'IN_PROGRESS'
        ? 'bg-primary-400 text-[#261a00]'
        : 'bg-white/80 text-slate-700';

export const formatTime = (value?: string | null) =>
  value ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

export const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '';

export const initials = (name?: string | null) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

// Name the server gives an account whose owner deleted it.
export const DELETED_USER = 'Deleted user';
