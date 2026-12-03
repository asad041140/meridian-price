import { useEffect, useState } from 'react';
import { Monitor, Headphones, Laptop, Coffee, Home, Keyboard, Package } from 'lucide-react';
import { getSafeImageUrl } from '../services/priceProvider';

interface ProductThumbnailProps {
  name: string;
  category: string;
  imageUrl?: string;
  className?: string;
}

function getCategoryIcon(category: string) {
  const lower = category.toLowerCase();
  if (lower.includes('audio') || lower.includes('speaker') || lower.includes('headphone')) {
    return Headphones;
  }
  if (lower.includes('comput') || lower.includes('laptop')) {
    return Laptop;
  }
  if (lower.includes('display') || lower.includes('monitor')) {
    return Monitor;
  }
  if (lower.includes('kitchen') || lower.includes('coffee') || lower.includes('espresso')) {
    return Coffee;
  }
  if (lower.includes('home') || lower.includes('appliance')) {
    return Home;
  }
  if (lower.includes('periph') || lower.includes('keyboard')) {
    return Keyboard;
  }
  return Package;
}

export function ProductThumbnail({
  name,
  category,
  imageUrl,
  className = 'w-full aspect-[4/3]',
}: ProductThumbnailProps) {
  const [hasError, setHasError] = useState(false);
  const Icon = getCategoryIcon(category);
  const safeImageUrl = getSafeImageUrl(imageUrl);

  useEffect(() => {
    setHasError(false);
  }, [safeImageUrl]);

  if (safeImageUrl && !hasError) {
    return (
      <div className={`relative overflow-hidden bg-[#0E131D] ${className}`}>
        <img
          src={safeImageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F17]/50 via-transparent to-transparent"
        />
      </div>
    );
  }

  // Bespoke technical studio fallback graphic when no raster image is provided or if an image fails to load
  const isAudioMonitor = name.toLowerCase().includes('audioengine');

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#121926] via-[#0E131D] to-[#0A0E16] p-4 ${className}`}
    >
      {isAudioMonitor ? (
        <svg
          viewBox="0 0 180 120"
          className="h-24 w-36 text-slate-300"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="24"
            y="18"
            width="54"
            height="84"
            rx="4"
            className="fill-[#171F2E] stroke-slate-600"
            strokeWidth="1.5"
          />
          <circle cx="51" cy="40" r="9" className="fill-[#0B0F17] stroke-slate-500" strokeWidth="1.5" />
          <circle cx="51" cy="40" r="3" className="fill-slate-400" />
          <circle cx="51" cy="72" r="17" className="fill-[#0B0F17] stroke-slate-500" strokeWidth="1.5" />
          <circle cx="51" cy="72" r="6" className="fill-[#1E293B] stroke-blue-400/60" strokeWidth="1.2" />
          <rect
            x="102"
            y="18"
            width="54"
            height="84"
            rx="4"
            className="fill-[#171F2E] stroke-slate-600"
            strokeWidth="1.5"
          />
          <circle cx="129" cy="40" r="9" className="fill-[#0B0F17] stroke-slate-500" strokeWidth="1.5" />
          <circle cx="129" cy="40" r="3" className="fill-slate-400" />
          <circle cx="129" cy="72" r="17" className="fill-[#0B0F17] stroke-slate-500" strokeWidth="1.5" />
          <circle cx="129" cy="72" r="6" className="fill-[#1E293B] stroke-blue-400/60" strokeWidth="1.2" />
        </svg>
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-800/60 text-slate-300">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <span className="mt-2 max-w-full truncate text-xs font-medium text-slate-400">
        {category || 'Tracked Item'}
      </span>
    </div>
  );
}
