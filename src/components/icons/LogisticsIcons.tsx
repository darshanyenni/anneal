import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Flame,
  LayoutDashboard,
  MapPin,
  Package,
  Route,
  Truck,
  Waves,
  Zap,
  type LucideProps,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type LogisticsIconProps = LucideProps & {
  className?: string;
};

/** Delivery vehicle silhouette */
export const TruckIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Truck className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

/** Industrial warehouse / hub building with loading bays */
export const WarehouseIcon: React.FC<React.SVGProps<SVGSVGElement>> = ({
  className,
  ...props
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cn('shrink-0', className)}
    aria-hidden="true"
    {...props}
  >
    <path d="M3 20V8l9-4 9 4v12" />
    <path d="M2 20h20" />
    <path d="M7 20v-7h4v7" />
    <path d="M13 20v-7h4v7" />
    <path d="M8 10h8" />
  </svg>
);

/** Delivery destination pin */
export const CustomerPinIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <MapPin className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

/** Package / shipment box */
export const ParcelIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Package className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

/** Warehouse loading dock gate */
export const DockDoorIcon: React.FC<React.SVGProps<SVGSVGElement>> = ({
  className,
  ...props
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cn('shrink-0', className)}
    aria-hidden="true"
    {...props}
  >
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <path d="M7 20V9h10v11" />
    <path d="M7 12.5h10" />
    <path d="M7 16h10" />
  </svg>
);

/** Road-closure / outage warning badge */
export const DisruptionIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => (
  <AlertTriangle className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />
);

export const RoutePathIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Route className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

export const OverviewIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => (
  <LayoutDashboard className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />
);

export const AnalyticsIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <BarChart3 className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

export const ChaosFloodIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Waves className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

export const ChaosOutageIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Flame className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;

export const ChaosSpikeIcon: React.FC<LogisticsIconProps> = ({
  className,
  strokeWidth = 1.6,
  ...props
}) => <Zap className={cn('shrink-0', className)} strokeWidth={strokeWidth} {...props} />;
