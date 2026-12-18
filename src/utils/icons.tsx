import {
  Apple,
  ArrowLeftRight,
  Award,
  Baby,
  Banknote,
  BookOpen,
  Bookmark,
  Briefcase,
  Bus,
  Car,
  CircleEllipsis,
  Coffee,
  Coins,
  CreditCard,
  Dumbbell,
  Film,
  FolderKanban,
  Fuel,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  MessageCircle,
  Music,
  Package,
  PawPrint,
  PiggyBank,
  Plane,
  Repeat,
  RotateCcw,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  bus: Bus,
  fuel: Fuel,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  shirt: Shirt,
  package: Package,
  apple: Apple,
  home: Home,
  zap: Zap,
  wifi: Wifi,
  'gamepad-2': Gamepad2,
  film: Film,
  'folder-kanban': FolderKanban,
  music: Music,
  'heart-pulse': HeartPulse,
  dumbbell: Dumbbell,
  smartphone: Smartphone,
  laptop: Laptop,
  'book-open': BookOpen,
  bookmark: Bookmark,
  gift: Gift,
  plane: Plane,
  repeat: Repeat,
  'paw-print': PawPrint,
  baby: Baby,
  sparkles: Sparkles,
  briefcase: Briefcase,
  award: Award,
  'trending-up': TrendingUp,
  'rotate-ccw': RotateCcw,
  coins: Coins,
  'piggy-bank': PiggyBank,
  wallet: Wallet,
  'message-circle': MessageCircle,
  landmark: Landmark,
  banknote: Banknote,
  'credit-card': CreditCard,
  tag: Tag,
  'arrow-left-right': ArrowLeftRight,
  'circle-ellipsis': CircleEllipsis,
};

export const CATEGORY_ICON_KEYS = [
  'utensils', 'coffee', 'apple', 'shopping-bag', 'shopping-cart', 'shirt',
  'car', 'bus', 'fuel', 'home', 'zap', 'wifi',
  'package', 'gamepad-2', 'film', 'music', 'heart-pulse', 'dumbbell',
  'smartphone', 'laptop', 'book-open', 'gift', 'plane', 'paw-print',
  'baby', 'sparkles', 'briefcase', 'award', 'trending-up', 'rotate-ccw',
  'coins', 'piggy-bank', 'tag', 'circle-ellipsis',
];

export const ACCOUNT_ICON_KEYS = [
  'message-circle', 'wallet', 'landmark', 'banknote', 'credit-card', 'piggy-bank', 'coins',
];

interface AppIconProps {
  name: string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function AppIcon({ name, size = 18, className, strokeWidth = 2 }: AppIconProps) {
  const Icon = ICON_MAP[name] ?? CircleEllipsis;
  return <Icon size={size} className={className} strokeWidth={strokeWidth} />;
}

interface IconBadgeProps {
  icon: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  solid?: boolean;
}

export function IconBadge({ icon, color, size = 'md', solid = false }: IconBadgeProps) {
  const dims =
    size === 'sm' ? 'w-8 h-8 rounded-xl' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-10 h-10 rounded-2xl';
  const iconSize = size === 'sm' ? 16 : size === 'lg' ? 21 : 19;

  return (
    <div
      className={`${dims} flex items-center justify-center shrink-0 transition-transform`}
      style={
        solid
          ? { backgroundColor: color, color: '#FFFFFF' }
          : { backgroundColor: `${color}1A`, color }
      }
    >
      <AppIcon name={icon} size={iconSize} strokeWidth={2} />
    </div>
  );
}
