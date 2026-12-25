import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, ScatterChart, Scatter
} from 'recharts';
import { 
  Upload, Search, Plus, Trash2, Eye, EyeOff, Edit2, Download, 
  Sun, Moon, MoonStar, Waypoints, Map as MapIcon, Filter, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, X, MapPin, Package, Users, 
  Layers, Navigation, Info, Play, FileSpreadsheet, MousePointer2, BarChart2, Save, Truck, TrendingUp, AlertTriangle, Maximize2, Clock, Check, Wand2, ArrowRight,
  Settings, HelpCircle, LayoutDashboard, Calendar, CheckSquare, Square, Sliders, History, Activity, Sparkles, RefreshCw, RotateCcw,
  ShieldCheck, CheckCircle2, AlertOctagon, Tag, Store as StoreIcon, Building2, Smartphone, Construction,
  ArrowLeftRight, BookOpen, FileText, Languages, ListOrdered, Palette, PackageX, Printer, Monitor,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { Order, Route, StreetHighlight, StreetGroup, Store, RouteVersion, TruckType, Zone, StoreMarkerLabelMode, StoreMarkerLabelOption, RoadBarrier, StoreRecord } from './types';
import { useCloudSync } from './hooks/useCloudSync';
import { CloudSyncButton } from './components/common/CloudSyncButton';
import { BarriersPanel } from './components/barriers/BarriersPanel';
import { setRoadBarriers, getBarrierHash, getActiveBarriers, anyBarrierTouchesPath } from './services/barriers/barrierStore';
import { valhallaLocate } from './services/barriers/valhallaClient';
import { buildStoreLookup } from './services/storeDirectory';
import { roadCache } from './services/cloud/roadCache';
import { buildRouteInsights } from './services/routeInsights';
import { assignFleetToRoutes } from './services/optimizer/FleetAssignment';
import { orderInsights, RouteListFilter, RouteListSort } from './components/routes/RouteViewParts';
import { RouteFocusPanel } from './components/routes/RouteFocusPanel';
import { NightRouteCard } from './components/routes/NightRouteCard';
import { RouteRibbon } from './components/routes/RouteRibbon';
import { RouteInlineDetail } from './components/routes/RouteInlineDetail';
import { PlanSummary } from './components/routes/PlanSummary';
import { RouteTimeline } from './components/routes/RouteTimeline';
import { clock, parseClock } from './services/stopTimes';
import { RouteTimeDetail } from './components/routes/RouteTimeDetail';
import { DESIGN_PREFERS_DARK, DesignId, designMarkerTheme, getDesign, setDesign, useDesign, LookBefore, hasRail, DESIGNS } from './design/design';
import { DesignPicker } from './design/DesignPicker';
import { RouteSummaryTable } from './components/routes/RouteSummaryTable';
import { getPlanningMethod } from './data/algorithmsData';
import { dayText } from './day/parts';
import { BulkActionsMenu } from './components/BulkActionsMenu';
import { RouterModal } from './components/RouterModal';
import { MOCK_ORDERS, WAREHOUSE_LOCATION } from './mockData';
import { 
  runSavings, runSweep, runCluster, runGenetic, runTabu, 
  runLocalSearch, runVNS, runILS, runACO, runPSO, runBCO, runLNS,
  runTabuSearch, runGeneticAlgorithm, runClarkeWrightSavings, runPartitioned,
  calculateDistance, RoutingLimits, ProgressUpdate, getRouteGeometry, getRouteNavDetails,
  optimizeRoute2Opt, optimizeRouteNearestNeighbor, optimizeRouteGreedy, getRouteTotalDistance, getDistanceMatrix
} from './services/routingService';
import { peakLoad } from './services/loadProfile';
import { normalizeDateStr, parseOrderDate } from './services/orderDates';
import { splitOversizedOrders } from './services/orderSplit';
import { expandImportedTransfers, isPickup, normalizeTransferRoutes, withPartners, withoutOrphanPickups } from './services/transfers';

/** every algorithm id handled in handleRunRouting (anything else falls back to SMART) */
const KNOWN_ALGOS = new Set(['ai_mode', 'smart_logistics', 'sisr', 'hgs', 'savings', 'sweep', 'cluster', 'genetic', 'tabu', 'nn', 'fi', 'sa', 'grasp', 'ni', 'rg', 'ss', 'ls', 'vns', 'ils', 'aco', 'pso', 'bco', 'lns', 'tabu_search', 'genetic_algo', 'cw_savings']);
import { exportRoutesToPdf } from './services/pdfExportService';
import { RouteHistoryPanel } from './components/RouteHistoryPanel';
import { VersionCompareModal } from './components/VersionCompareModal';
import { EnhancedKpiView } from './components/EnhancedKpiView';
import { OptimizationDiffModal } from './components/OptimizationDiffModal';
import { routeHistoryService, RouteHistoryEntry, type RouteHistoryActionType } from './services/routeHistoryService';

// Modular Components
import { RoutesManagementPanel } from './components/routes/RoutesManagementPanel';
import { RouteDetailsModal } from './components/routes/RouteDetailsModal';
import { OptimizationModal } from './components/routes/OptimizationModal';
import { RouteValidationModal } from './components/routes/RouteValidationModal';
import { ConstraintsModal } from './components/routes/ConstraintsModal';
import { FullAnalyticsModal } from './components/analytics/FullAnalyticsModal';
import { AnalyticsPanel } from './components/analytics/AnalyticsPanel';
import { ScenariosPanel } from './components/scenarios/ScenariosPanel';
import { WhatIfModal } from './components/scenarios/WhatIfModal';
import { HelpModal } from './components/help/HelpModal';
import { StoreCard } from './components/orders/StoreCard';
import { DropdownFilter, FilterItem, StatBlock, DataValue } from './components/orders/OrderFilterComponents';
import { ExcelMappingModal, REQUIRED_FIELDS } from './components/excel/ExcelMappingModal';
import { AddTransferModal } from './components/orders/AddTransferModal';
import { LookCard } from './design/LookCard';
import { Logo } from './design/Logo';
import { ModuleBoundary } from './components/common/ModuleBoundary';
import { Toast, type ToastMessage } from './components/common/Toast';
import type { SearchAction } from './search/QuickSearch';
import { dayClock } from './day/dayClock';
import { ModuleGuideModal, GuideModule } from './components/help/ModuleGuideModal';
import { MapView } from './components/map/MapView';
import { StreetHighlightPanel } from './components/streets/StreetHighlightPanel';
import { LanguageSelector } from './components/common/LanguageSelector';
import { AndroidMobileLayout, MobileTab } from './components/mobile/AndroidMobileLayout';
import { SUPPORTED_LANGUAGES } from './i18n/types';
import { AndroidDeviceFrame } from './components/mobile/AndroidDeviceFrame';
import { useTranslation } from './i18n/I18nContext';
import { ensureRotaLoaded, rotaStore, useRotaWorkspace } from './rota/store/workspace';
import { applyIncoming, directoryStore, findConflicts, findRecord, IncomingStore, useDirectory } from './directory/directory';
import { askDirectoryConflicts, DirectoryConflictHost } from './directory/ConflictDialog';
import { DirectoryPage } from './directory/DirectoryPage';
import { applyPlanChange } from './day/applyChange';
import type { PlanChange } from './day/advice';

// The Rota planning module is loaded only when its page is opened
const RotaModule = React.lazy(() => import('./rota/RotaModule'));
const ForecastPage = React.lazy(() => import('./forecast/ForecastPage'));
const DayPage = React.lazy(() => import('./day/DayPage'));
const DriverSheets = React.lazy(() => import('./sheets/DriverSheets'));
const QuickSearch = React.lazy(() => import('./search/QuickSearch'));
/** the instruction that belongs to a page */
const PAGE_GUIDE: Record<AppPage, GuideModule> = { home: 'gun', routing: 'yol', rota: 'ritm', forecast: 'proqnoz', stores: 'magazalar' };
import { 
  getStreetByClick, 
  findOrdersInBrush, 
  createStreetFromBrush,
  POPULAR_BAKU_STREETS 
} from './services/streetService';

// Services
import { validateRoutePlan } from './services/routeValidator';
import { applyNavDetailsToRoute, getRouteDistanceInfo, calculateStraightRouteDistance, calculateRouteLegs } from './services/distanceHelper';

// --- Utils ---
const roundUp = (val: number | string | undefined | null): string => {
  if (val === undefined || val === null || val === '') return '0.0';
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
  if (isNaN(n)) return '0.0';
  return (Math.round(n * 10) / 10).toFixed(1);
};

const formatDec1 = (val: number | string | undefined | null): string => {
  if (val === undefined || val === null || val === '') return '0.0';
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
  if (isNaN(n)) return '0.0';
  return (Math.round(n * 10) / 10).toFixed(1);
};

/**
 * Robust numeric parser for Excel data imports.
 * Handles strings with commas, spaces, currency symbols, European vs US notation, etc.
 */
const parseExcelNumber = (val: any, fallback = 0): number => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  let str = String(val).trim();
  if (str === '' || str === '-' || str.toLowerCase() === 'nan' || str.toLowerCase() === 'null') return fallback;
  // Strip non-breaking spaces and whitespace
  str = str.replace(/[\s\u00A0]/g, '');
  // If both comma and dot exist (e.g. 1,234.56 or 1.234,56)
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // European format: 1.234,56 -> 1234.56
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,234.56 -> 1234.56
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    // Single comma is decimal separator: 12,5 -> 12.5
    str = str.replace(',', '.');
  }
  // Remove non-numeric characters except leading minus and decimal dot
  str = str.replace(/[^0-9.-]/g, '');
  const num = parseFloat(str);
  return isNaN(num) ? fallback : Math.round(num * 1000) / 1000;
};

const isPointInPolygon = (point: [number, number], polygon: [number, number][]) => {
  const x = point[0], y = point[1];
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

// --- Components ---

const Card = ({ children, className, id, onClick, onMouseEnter, onMouseLeave }: { 
  children: React.ReactNode, 
  className?: string, 
  id?: string, 
  onClick?: () => void,
  onMouseEnter?: () => void,
  onMouseLeave?: () => void
}) => (
  <div 
    id={id} 
    className={cn("bg-card text-card-foreground rounded-xl border shadow-sm overflow-hidden", className)} 
    onClick={onClick}
    onMouseEnter={onMouseEnter}
    onMouseLeave={onMouseLeave}
  >
    {children}
  </div>
);

const Button = ({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  className, 
  onClick,
  id,
  disabled,
  title
}: { 
  children: React.ReactNode, 
  variant?: 'primary' | 'outline' | 'ghost' | 'destructive', 
  size?: 'sm' | 'md' | 'lg' | 'icon',
  className?: string,
  onClick?: (e: any) => void,
  id?: string,
  disabled?: boolean,
  title?: string
}) => {
  const variants = {
    primary: "bg-primary text-primary-foreground hover:bg-primary/90",
    outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
    ghost: "hover:bg-accent hover:text-accent-foreground",
    destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90"
  };
  const sizes = {
    sm: "h-8 px-3 text-xs",
    md: "h-10 px-4 py-2",
    lg: "h-12 px-8",
    icon: "h-8 w-8 p-0"
  };
  return (
    <button 
      id={id}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex items-center justify-center rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
};

const Badge = ({ children, className, onRemove }: { children: React.ReactNode, className?: string, onRemove?: () => void }) => (
  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium", className)}>
    {children}
    {onRemove && (
      <button onClick={onRemove} className="hover:opacity-70">
        <X size={10} />
      </button>
    )}
  </span>
);

const Input = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input 
    className={cn(
      "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
);

const Select = ({ children, className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select 
    className={cn(
      "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  >
    {children}
  </select>
);

// --- Main App ---

const DEFAULT_TRUCK_TYPES: TruckType[] = [
  { id: 'truck-1', name: 'Газель 1.5т', maxWeight: 1500, maxVolume: 10, rank: 1 },
  { id: 'truck-2', name: 'Фургон 3.0т', maxWeight: 3000, maxVolume: 18, rank: 2 },
  { id: 'truck-3', name: 'Грузовик 5.0т', maxWeight: 5000, maxVolume: 30, rank: 3 }
];

/** home = «Gün» */
const APP_PAGES = ['home', 'routing', 'rota', 'forecast', 'stores'] as const;
export type AppPage = typeof APP_PAGES[number];

export type LeftPanelTab = 'stores' | 'routes' | 'history' | 'analytics' | 'streets' | 'barriers' | 'scenarios';

/**
 * Sanitizes routes before serializing to localStorage.
 * Road geometry arrays can have thousands of lat/lng coordinate pairs per route, easily exceeding
 * the 5MB browser quota limit. We strip the heavy road geometries on disk since they are automatically
 * calculated on demand, while keeping distances, durations, stop sequences, and road flags.
 */
function sanitizeRoutesForStorage(routesToSave: Route[]): Route[] {
  return routesToSave.map(r => {
    const { geometry, ...rest } = r;
    return rest as Route;
  });
}

function safeSetStorageItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // If quota exceeded, clean up non-essential caches
    try {
      localStorage.removeItem('routing_matrix_cache_v2');
      localStorage.removeItem('routing_nav_cache_v2');
      localStorage.setItem(key, value);
      return true;
    } catch {
      // still no room: the oldest steps of the history go, the plan itself must be saved
      while (routeHistoryService.giveBack()) {
        try {
          localStorage.setItem(key, value);
          return true;
        } catch { /* one more half */ }
      }
      return false;
    }
  }
}

export default function App() {
  const { t, language, setLanguage } = useTranslation();
  const dayWords = dayText(language, t);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try { const v = localStorage.getItem('app_theme'); if (v === 'dark') return true; if (v === 'light') return false; } catch { /* storage unavailable */ }
    return DESIGN_PREFERS_DARK[getDesign()]; // no saved choice yet: the design's own look
  });
  useEffect(() => {
    try { localStorage.setItem('app_theme', isDarkMode ? 'dark' : 'light'); } catch { /* storage unavailable */ }
  }, [isDarkMode]);
  // «Дизайн»: the classic look or one of the three alternatives; picking one also switches to its own light/dark look
  const design = useDesign();
  const pickDesign = (next: DesignId) => {
    setDesign(next);
    setIsDarkMode(DESIGN_PREFERS_DARK[next]);
    // the designs with a rail show a ready plan as its list of routes
    if (hasRail(next) && routes.length > 0) setLeftPanelTab('routes');
  };
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem('autosave_orders_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return MOCK_ORDERS;
  });

  const [routes, setRoutes] = useState<Route[]>(() => {
    try {
      const saved = localStorage.getItem('autosave_routes_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [lastAutosaveTime, setLastAutosaveTime] = useState<string | null>(() => {
    try {
      return localStorage.getItem('autosave_timestamp_v1') || null;
    } catch {
      return null;
    }
  });
  const [isAutosaving, setIsAutosaving] = useState(false);

  // The work is saved a moment after every change, and at once when the tab is hidden or closed:
  // phones close a hidden tab without a word
  const autosaveStateRef = useRef({ orders, routes });
  autosaveStateRef.current = { orders, routes };
  const savedStateRef = useRef({ orders, routes });
  const saveWork = useCallback(() => {
    const { orders, routes } = autosaveStateRef.current;
    if (orders === savedStateRef.current.orders && routes === savedStateRef.current.routes) return;
    try {
      const stored = [
        safeSetStorageItem('autosave_orders_v1', JSON.stringify(orders)),
        safeSetStorageItem('autosave_routes_v1', JSON.stringify(sanitizeRoutesForStorage(routes))),
      ];
      if (stored.includes(false)) return; // no room: tried again at the next change
      savedStateRef.current = { orders, routes };
      const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      safeSetStorageItem('autosave_timestamp_v1', at);
      setLastAutosaveTime(at);
      setIsAutosaving(true);
      setTimeout(() => setIsAutosaving(false), 1500);
    } catch {
      // ignore storage errors
    }
  }, []);

  // counted from the first unsaved change: road lines arrive one after another and would put the saving off again and again
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (saveTimer.current) return;
    saveTimer.current = setTimeout(() => { saveTimer.current = null; saveWork(); }, 1200);
  }, [orders, routes, saveWork]);

  useEffect(() => {
    const onVisibility = () => { if (document.visibilityState === 'hidden') saveWork(); };
    // for someone who edits without a pause
    const interval = setInterval(saveWork, 30000);
    window.addEventListener('beforeunload', saveWork);
    window.addEventListener('pagehide', saveWork);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', saveWork);
      window.removeEventListener('pagehide', saveWork);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [saveWork]);

  // Global Ctrl+Z / Cmd+Z Undo hotkey
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea') {
          return;
        }
        e.preventDefault();
        const undoData = routeHistoryService.popUndoSnapshot();
        if (undoData) {
          setRoutes(undoData.routes);
          setOrders(undoData.orders);
          say(t('msUndone', { name: undoData.entryTitle }));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [t]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [isConstraintsOpen, setIsConstraintsOpen] = useState(false);
  const [streetHighlights, setStreetHighlights] = useState<StreetHighlight[]>(() => {
    try {
      const saved = localStorage.getItem('streetHighlights');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [streetGroups, setStreetGroups] = useState<StreetGroup[]>(() => {
    try {
      const saved = localStorage.getItem('streetGroups');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [streetLineWidth, setStreetLineWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('streetLineWidth');
      return saved ? Number(saved) : 6;
    } catch {
      return 6;
    }
  });

  const [streetLineOpacity, setStreetLineOpacity] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('streetLineOpacity');
      return saved ? Number(saved) : 0.9;
    } catch {
      return 0.9;
    }
  });

  useEffect(() => {
    safeSetStorageItem('streetHighlights', JSON.stringify(streetHighlights));
  }, [streetHighlights]);

  useEffect(() => {
    safeSetStorageItem('streetGroups', JSON.stringify(streetGroups));
  }, [streetGroups]);

  useEffect(() => {
    safeSetStorageItem('streetLineWidth', String(streetLineWidth));
  }, [streetLineWidth]);

  useEffect(() => {
    safeSetStorageItem('streetLineOpacity', String(streetLineOpacity));
  }, [streetLineOpacity]);

  // Street Selection Modes & Brush States (3 способа выделения улиц)
  const [activeStreetMode, setActiveStreetMode] = useState<'name' | 'click' | 'brush' | null>(null);
  const [brushRadiusMeters, setBrushRadiusMeters] = useState<number>(80);
  const [currentBrushTrail, setCurrentBrushTrail] = useState<[number, number][]>([]);
  const [currentBrushOrderIds, setCurrentBrushOrderIds] = useState<string[]>([]);
  const [isClickingStreetLoading, setIsClickingStreetLoading] = useState<boolean>(false);
  const [newStreetName, setNewStreetName] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  
  // Filters
  const [rangeType, setRangeType] = useState<'volume' | 'weight' | 'satir'>('volume');
  const [rangeValues, setRangeValues] = useState({ min: '', max: '' });
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [selectedTimes, setSelectedTimes] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedTruckTypes, setSelectedTruckTypes] = useState<string[]>([]);
  const [selectedShippingDates, setSelectedShippingDates] = useState<string[]>([]);
  const [selectedWarehouseTypes, setSelectedWarehouseTypes] = useState<string[]>([]);
  const [quickDateFilter, setQuickDateFilter] = useState<'all' | 'today' | 'tomorrow' | 'next7' | null>(null);
  const [selectedRouteDateFilter, setSelectedRouteDateFilter] = useState<string>('all');
  
  // Date calculation helpers for quick date toggle
  const todayDateObj = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  const tomorrowDateObj = useMemo(() => {
    return new Date(todayDateObj.getTime() + 24 * 60 * 60 * 1000);
  }, [todayDateObj]);

  const next7DaysEndDateObj = useMemo(() => {
    return new Date(todayDateObj.getTime() + 8 * 24 * 60 * 60 * 1000);
  }, [todayDateObj]);

  // Find all distinct normalized date strings present in orders (sorted chronologically)
  const allOrderShippingDates = useMemo(() => {
    const dates = new Set<string>();
    (orders || []).forEach(o => {
      const norm = normalizeDateStr(o.shippingDate);
      if (norm) dates.add(norm);
    });
    return Array.from(dates).sort((a, b) => {
      const dateA = parseOrderDate(a);
      const dateB = parseOrderDate(b);
      if (dateA && dateB) return dateA.getTime() - dateB.getTime();
      return a.localeCompare(b);
    });
  }, [orders]);

  const todayMatchingDates = useMemo(() => {
    return allOrderShippingDates.filter(d => {
      const parsed = parseOrderDate(d);
      if (!parsed) return false;
      return parsed.getTime() === todayDateObj.getTime();
    });
  }, [allOrderShippingDates, todayDateObj]);

  const tomorrowMatchingDates = useMemo(() => {
    return allOrderShippingDates.filter(d => {
      const parsed = parseOrderDate(d);
      if (!parsed) return false;
      return parsed.getTime() === tomorrowDateObj.getTime();
    });
  }, [allOrderShippingDates, tomorrowDateObj]);

  const next7MatchingDates = useMemo(() => {
    return allOrderShippingDates.filter(d => {
      const parsed = parseOrderDate(d);
      if (!parsed) return false;
      return parsed >= todayDateObj && parsed < next7DaysEndDateObj;
    });
  }, [allOrderShippingDates, todayDateObj, next7DaysEndDateObj]);

  const quickDateCounts = useMemo(() => {
    const todayCount = orders.filter(o => {
      const d = normalizeDateStr(o.shippingDate);
      return d && todayMatchingDates.includes(d);
    }).length;
    const tomorrowCount = orders.filter(o => {
      const d = normalizeDateStr(o.shippingDate);
      return d && tomorrowMatchingDates.includes(d);
    }).length;
    const next7Count = orders.filter(o => {
      const d = normalizeDateStr(o.shippingDate);
      return d && next7MatchingDates.includes(d);
    }).length;
    return { today: todayCount, tomorrow: tomorrowCount, next7: next7Count };
  }, [orders, todayMatchingDates, tomorrowMatchingDates, next7MatchingDates]);

  const handleQuickDateSelect = (type: 'all' | 'today' | 'tomorrow' | 'next7') => {
    if (type === 'all') {
      setQuickDateFilter('all');
      setSelectedShippingDates([]);
      setSelectedRouteDateFilter('all');
      return;
    }

    if (quickDateFilter === type) {
      setQuickDateFilter('all');
      setSelectedShippingDates([]);
      setSelectedRouteDateFilter('all');
    } else {
      setQuickDateFilter(type);
      if (type === 'today') {
        const matching = todayMatchingDates.length > 0 ? todayMatchingDates : [
          `${String(todayDateObj.getDate()).padStart(2, '0')}.${String(todayDateObj.getMonth() + 1).padStart(2, '0')}.${todayDateObj.getFullYear()}`
        ];
        setSelectedShippingDates(matching);
        setSelectedRouteDateFilter(matching[0] || 'all');
      } else if (type === 'tomorrow') {
        const matching = tomorrowMatchingDates.length > 0 ? tomorrowMatchingDates : [
          `${String(tomorrowDateObj.getDate()).padStart(2, '0')}.${String(tomorrowDateObj.getMonth() + 1).padStart(2, '0')}.${tomorrowDateObj.getFullYear()}`
        ];
        setSelectedShippingDates(matching);
        setSelectedRouteDateFilter(matching[0] || 'all');
      } else if (type === 'next7') {
        setSelectedShippingDates(next7MatchingDates.length > 0 ? next7MatchingDates : allOrderShippingDates);
        setSelectedRouteDateFilter('all');
      }
    }
  };

  const handleSelectRouteDateFilter = (date: string) => {
    if (date === 'all') {
      setSelectedRouteDateFilter('all');
      setSelectedShippingDates([]);
      setQuickDateFilter('all');
    } else {
      const normDate = normalizeDateStr(date) || date;
      setSelectedRouteDateFilter(normDate);
      setSelectedShippingDates([normDate]);
      if (todayMatchingDates.includes(normDate)) {
        setQuickDateFilter('today');
      } else if (tomorrowMatchingDates.includes(normDate)) {
        setQuickDateFilter('tomorrow');
      } else if (next7MatchingDates.includes(normDate)) {
        setQuickDateFilter('next7');
      } else {
        setQuickDateFilter(null);
      }
    }
  };
  
  const [focusedStore, setFocusedStore] = useState<Store | null>(null);
  const [storeMarkerLabelMode, setStoreMarkerLabelMode] = useState<StoreMarkerLabelMode>(['volume']);
  const [isStatsCardOpen, setIsStatsCardOpen] = useState(false);
  const [isFiltersCardOpen, setIsFiltersCardOpen] = useState(false);
  const [selectedRouteDetails, setSelectedRouteDetails] = useState<Route | null>(null);
  const [selectedRouteForOptimization, setSelectedRouteForOptimization] = useState<Route | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  /** «Ночная смена»: night look of the map tiles (dark mode only); a per-browser preference */
  const [nightMap, setNightMap] = useState<boolean>(() => {
    try { return localStorage.getItem('map_night') !== '0'; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem('map_night', nightMap ? '1' : '0'); } catch { /* storage unavailable */ }
  }, [nightMap]);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  
  // Panel states
  const [leftWidth, setLeftWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        return Math.min(360, Math.max(290, Math.round(window.innerWidth * 0.24)));
      }
    } catch {
      // ignore
    }
    return 330;
  });
  const [isLeftCollapsed, setIsLeftCollapsed] = useState(false);
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [isRouterModalOpen, setIsRouterModalOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Dropdown states
  const [openDropdown, setOpenDropdown] = useState<'day' | 'region' | 'time' | 'status' | 'truck' | 'shippingDate' | 'warehouseType' | null>(null);

  // Routing states
  const [routingLimits, setRoutingLimits] = useState<RoutingLimits>(() => {
    try {
      const saved = localStorage.getItem('routingLimits');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          maxWeight: parsed.maxWeight || 0,
          maxVolume: parsed.maxVolume || 0,
          maxSatir: parsed.maxSatir || 0,
          maxCustomers: parsed.maxCustomers || 0,
          maxRegions: parsed.maxRegions || 0,
          truckTypes: parsed.truckTypes && parsed.truckTypes.length > 0 ? parsed.truckTypes : DEFAULT_TRUCK_TYPES,
          costPerRoute: parsed.costPerRoute ?? 50,
          costPerKm: parsed.costPerKm ?? 2,
          costPerStore: parsed.costPerStore ?? 5,
          costPerKg: parsed.costPerKg ?? 0.1,
          allowCombineTimeSlots: parsed.allowCombineTimeSlots !== undefined ? parsed.allowCombineTimeSlots : false,
          allowCombineDates: parsed.allowCombineDates !== undefined ? parsed.allowCombineDates : false,
          optimizationMode: parsed.optimizationMode || 'balanced',
          timeWindowMode: parsed.timeWindowMode || 'soft',
          serviceTimeMinutes: parsed.serviceTimeMinutes ?? 10,
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      maxWeight: 0,
      maxVolume: 0,
      maxSatir: 0,
      maxCustomers: 0,
      maxRegions: 0,
      truckTypes: DEFAULT_TRUCK_TYPES,
      costPerRoute: 50,
      costPerKm: 2,
      costPerStore: 5,
      costPerKg: 0.1,
      allowCombineTimeSlots: false,
      allowCombineDates: false,
      optimizationMode: 'balanced',
      timeWindowMode: 'soft',
      serviceTimeMinutes: 10,
    };
  });
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>('smart_logistics');
  const [isRouting, setIsRouting] = useState(false);
  /** Number of the calculation that may change the plan: a cancelled one finishes in the background and its result is dropped */
  const routingRun = useRef(0);
  const cancelRouting = () => {
    routingRun.current += 1;
    setIsRouting(false);
    say(t('msPlanCancelled'));
  };
  const [isCalculatingGeometry, setIsCalculatingGeometry] = useState(false);
  /** after a reload the road lines are drawn again in the background */
  const [isRedrawing, setIsRedrawing] = useState(false);
  const [routingProgress, setRoutingProgress] = useState({ percent: 0, message: '', logs: [] as string[] });

  // Route Versions
  const [routeVersions, setRouteVersions] = useState<RouteVersion[]>(() => {
    try {
      const saved = localStorage.getItem('routeVersions');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    safeSetStorageItem('routingLimits', JSON.stringify(routingLimits));
  }, [routingLimits]);

  useEffect(() => {
    safeSetStorageItem('routeVersions', JSON.stringify(routeVersions));
  }, [routeVersions]);

  // --- Store directory: every store ever imported (synced to the cloud database) ---
  // shared with Ritm, Proqnoz and the Stores page; saved by the directory store itself
  const storeDirectory = useDirectory();
  const setStoreDirectory = directoryStore.set;

  // --- Road barriers (closed roads the router must avoid) ---
  const [barriers, setBarriers] = useState<RoadBarrier[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('road_barriers_v1') || 'null');
      const list = Array.isArray(parsed) ? parsed : [];
      setRoadBarriers(list); // routing services must know them before the first render
      return list;
    } catch {
      return [];
    }
  });
  const [barrierPlacementMode, setBarrierPlacementModeState] = useState<'point' | 'zone' | null>(null);
  const [barrierZoneRadius, setBarrierZoneRadius] = useState(300);
  const [isPlacingBarrier, setIsPlacingBarrier] = useState(false);
  const [mapFocusPoint, setMapFocusPoint] = useState<{ lat: number; lng: number; zoom?: number; ts: number } | null>(null);
  const [barrierHash, setBarrierHash] = useState(() => getBarrierHash());

  useEffect(() => {
    setRoadBarriers(barriers);
    setBarrierHash(getBarrierHash());
    safeSetStorageItem('road_barriers_v1', JSON.stringify(barriers));
  }, [barriers]);

  // Rota module data (kept outside the page so it is saved and synced while the page is closed)
  const rotaWorkspace = useRotaWorkspace();
  useEffect(() => { ensureRotaLoaded(); }, []);

  // The old Rota page (drivers & shifts) was replaced by the Rota planning module; drop its leftovers
  useEffect(() => {
    try {
      localStorage.removeItem('rota_drivers');
      localStorage.removeItem('rota_shifts');
    } catch {
      // ignore
    }
  }, []);

  // --- Cloud database (Firebase Firestore) ---
  // Everything the user works with is synced for the signed-in account; localStorage stays as offline copy.
  const cloudValues = useMemo(() => ({
    orders,
    routes: sanitizeRoutesForStorage(routes), // road geometry is heavy and recalculated on demand
    routeVersions,
    streetHighlights,
    streetGroups,
    barriers,
    storeDirectory,
    rota: rotaWorkspace,
    settings: { routingLimits, streetLineWidth, streetLineOpacity }
  }), [orders, routes, routeVersions, streetHighlights, streetGroups, barriers, storeDirectory, rotaWorkspace, routingLimits, streetLineWidth, streetLineOpacity]);

  const applyCloudData = useCallback((data: Record<string, unknown>) => {
    if (Array.isArray(data.orders)) setOrders(data.orders as Order[]);
    if (Array.isArray(data.routes)) setRoutes(data.routes as Route[]);
    if (Array.isArray(data.routeVersions)) setRouteVersions(data.routeVersions as RouteVersion[]);
    if (Array.isArray(data.streetHighlights)) setStreetHighlights(data.streetHighlights as StreetHighlight[]);
    if (Array.isArray(data.streetGroups)) setStreetGroups(data.streetGroups as StreetGroup[]);
    if (Array.isArray(data.barriers)) setBarriers(data.barriers as RoadBarrier[]);
    if (Array.isArray(data.storeDirectory)) setStoreDirectory(data.storeDirectory as StoreRecord[]);
    if (data.rota && typeof data.rota === 'object') rotaStore.replaceWorkspace(data.rota);
    const settings = data.settings as { routingLimits?: Partial<RoutingLimits>; streetLineWidth?: number; streetLineOpacity?: number } | undefined;
    if (settings?.routingLimits) {
      setRoutingLimits(prev => ({
        ...prev,
        ...settings.routingLimits,
        truckTypes: settings.routingLimits?.truckTypes?.length ? settings.routingLimits.truckTypes : prev.truckTypes
      }));
    }
    if (typeof settings?.streetLineWidth === 'number') setStreetLineWidth(settings.streetLineWidth);
    if (typeof settings?.streetLineOpacity === 'number') setStreetLineOpacity(settings.streetLineOpacity);
    // Selections may point to ids that no longer exist
    setSelectedOrderIds([]);
    setSelectedRouteId(null);
  }, []);

  const cloud = useCloudSync(cloudValues, applyCloudData);

  // Live numbers for the cloud panel: store directory and learned road distances
  const [roadCacheVersion, setRoadCacheVersion] = useState(0);
  useEffect(() => roadCache.subscribe(() => setRoadCacheVersion(v => v + 1)), []);
  const cloudDetails = useMemo(() => {
    const rc = roadCache.stats();
    const lastTotal = rc.lastHits + rc.lastFetched;
    return [
      { label: t('storeDirectoryCount'), value: String(storeDirectory.length) },
      { label: t('roadCacheCount'), value: rc.cellsSaved.toLocaleString() },
      ...(lastTotal > 0 ? [{ label: t('roadCacheLastHit'), value: `${Math.round((rc.lastHits / lastTotal) * 100)}%` }] : [])
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeDirectory.length, roadCacheVersion, language]);
  // «Gün» (home) on the first visit, then the page that was open last
  const [currentPage, setCurrentPage] = useState<AppPage>(() => {
    try { const v = localStorage.getItem('app_page'); if (v && (APP_PAGES as readonly string[]).includes(v)) return v as AppPage; } catch { /* storage unavailable */ }
    return 'home';
  });
  useEffect(() => { try { localStorage.setItem('app_page', currentPage); } catch { /* storage unavailable */ } }, [currentPage]);
  const [isTopCollapsed, setIsTopCollapsed] = useState(false);
  const [showFullAnalytics, setShowFullAnalytics] = useState(false);
  const [leftPanelTab, setLeftPanelTab] = useState<LeftPanelTab>(() => (hasRail(getDesign()) && routes.length > 0 ? 'routes' : 'stores'));
  const [compareEntry, setCompareEntry] = useState<RouteHistoryEntry | null>(null);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [optimizationDiffEntry, setOptimizationDiffEntry] = useState<RouteHistoryEntry | null>(null);
  const [showAllRouteLines, setShowAllRouteLines] = useState<boolean>(true);
  const [routeGroupingMode, setRouteGroupingMode] = useState<'date' | 'type' | 'all'>('date');
  const [collapsedDateGroups, setCollapsedDateGroups] = useState<Record<string, boolean>>({});
  const [excelMapping, setExcelMapping] = useState<{
    show: boolean;
    data: any[];
    headers: string[];
    mapping: Record<string, string>;
  }>({ show: false, data: [], headers: [], mapping: {} });
  const [zones, setZones] = useState<Zone[]>([]);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(null);
  const [editingScenarioName, setEditingScenarioName] = useState('');

  const [isOptimizingAll, setIsOptimizingAll] = useState(false);

  // View Format: 'desktop' | 'mobile' (Android optimized)
  const [viewFormat, setViewFormat] = useState<'desktop' | 'mobile'>(() => {
    try {
      const saved = localStorage.getItem('app_view_format');
      if (saved === 'desktop' || saved === 'mobile') return saved;
      if (typeof window !== 'undefined' && window.innerWidth < 768) return 'mobile';
    } catch {
      // ignore
    }
    return 'desktop';
  });

  const [showDeviceFrame, setShowDeviceFrame] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('app_mobile_frame');
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });

  const handleSetViewFormat = (format: 'desktop' | 'mobile') => {
    setViewFormat(format);
    try {
      localStorage.setItem('app_view_format', format);
    } catch {
      // ignore
    }
  };

  const handleToggleDeviceFrame = () => {
    setShowDeviceFrame(prev => {
      const next = !prev;
      try {
        localStorage.setItem('app_mobile_frame', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleToggleOrder = (ids: string[] | string) => {
    const idArray = Array.isArray(ids) ? ids : [ids];
    const allSelected = idArray.every(id => selectedOrderIds.includes(id));
    if (allSelected) {
      setSelectedOrderIds(prev => prev.filter(id => !idArray.includes(id)));
    } else {
      setSelectedOrderIds(prev => Array.from(new Set([...prev, ...idArray])));
    }
  };

  const handleUndo = () => {
    const undoData = routeHistoryService.popUndoSnapshot();
    if (undoData) {
      setRoutes(undoData.routes);
      setOrders(undoData.orders);
      say(t('msUndone', { name: undoData.entryTitle }));
    } else {
      say(t('msNothingToUndo'), 'bad');
    }
  };

  const handleDeleteZone = (id: string) => {
    setZones(prev => prev.filter(z => z.id !== id));
  };

  const handleUpdateZoneName = (id: string, name: string) => {
    setZones(prev => prev.map(z => z.id === id ? { ...z, name } : z));
  };

  // --- Street Highlighting Handlers (3 способа выделения улиц: по названию, кликом, кистью) ---
  const handleMapClickStreet = async (lat: number, lng: number) => {
    setIsClickingStreetLoading(true);
    try {
      const result = await getStreetByClick(lat, lng, orders);
      if (!result) {
        say(t('msStreetUnknown'), 'bad');
        return;
      }

      const streetName = result.name || t('spUnnamed');
      const matchedOrderIds = result.orders.map(o => o.id);
      const colors = ['#06b6d4', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const newHighlight: StreetHighlight = {
        id: `street-${Date.now()}`,
        name: streetName,
        color: randomColor,
        coordinates: result.coordinates,
        orderIds: matchedOrderIds,
        source: 'click',
        isVisible: true,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setStreetHighlights(prev => [newHighlight, ...prev]);

      if (matchedOrderIds.length > 0) {
        setSelectedOrderIds(prev => Array.from(new Set([...prev, ...matchedOrderIds])));
        say(t('msStreetPickedOrders', { name: streetName, n: matchedOrderIds.length }));
      } else {
        say(t('msStreetPicked', { name: streetName }));
      }
    } catch {
      say(t('msStreetFailed'), 'bad');
    } finally {
      setIsClickingStreetLoading(false);
    }
  };

  const handleAddBrushPoint = (point: [number, number]) => {
    setCurrentBrushTrail(prev => {
      const updated = [...prev, point];
      const matchedOrders = findOrdersInBrush(updated, brushRadiusMeters, orders);
      setCurrentBrushOrderIds(matchedOrders.map(o => o.id));
      return updated;
    });
  };

  const handleBrushComplete = () => {
    if (currentBrushOrderIds.length > 0) {
      say(t('msBrushCaught', { n: currentBrushOrderIds.length }));
    }
  };

  const handleSaveCurrentBrushAsStreet = (customName?: string) => {
    if (currentBrushTrail.length === 0) {
      say(t('msBrushFirst'), 'bad');
      return;
    }

    const newHighlight = createStreetFromBrush(
      currentBrushTrail,
      brushRadiusMeters,
      orders,
      customName || t('spBrushName', { n: streetHighlights.filter(s => s.source === 'brush').length + 1 })
    );

    setStreetHighlights(prev => [newHighlight, ...prev]);

    if (newHighlight.orderIds && newHighlight.orderIds.length > 0) {
      setSelectedOrderIds(prev => Array.from(new Set([...prev, ...(newHighlight.orderIds || [])])));
    }

    say(t('msBrushSaved', { name: newHighlight.name, n: newHighlight.orderIds?.length || 0 }));

    setCurrentBrushTrail([]);
    setCurrentBrushOrderIds([]);
  };

  const handleClearCurrentBrush = () => {
    setCurrentBrushTrail([]);
    setCurrentBrushOrderIds([]);
    say(t('msBrushCleared'));
  };

  const handleToggleStreetVisibility = (id: string) => {
    setStreetHighlights(prev => prev.map(s => s.id === id ? { ...s, isVisible: !s.isVisible } : s));
  };

  const handleDeleteStreet = (id: string) => {
    setStreetHighlights(prev => prev.filter(s => s.id !== id));
  };

  const handleUpdateStreet = (streetId: string, updates: Partial<StreetHighlight>) => {
    setStreetHighlights(prev => prev.map(s => s.id === streetId ? { ...s, ...updates } : s));
  };

  const handleAddGroup = (name: string, color: string): StreetGroup => {
    const newGroup: StreetGroup = {
      id: `group-${Date.now()}`,
      name: name.trim() || t('msGroupDefault', { n: streetGroups.length + 1 }),
      color: color || '#3b82f6',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isCollapsed: false
    };
    setStreetGroups(prev => [...prev, newGroup]);
    say(t('msGroupCreated', { name: newGroup.name }));
    return newGroup;
  };

  const handleUpdateGroup = (groupId: string, updates: Partial<StreetGroup>) => {
    setStreetGroups(prev => prev.map(g => g.id === groupId ? { ...g, ...updates } : g));
    if (updates.color || updates.thickness !== undefined || updates.opacity !== undefined) {
      // Synchronously change colors, thickness, opacity of all streets in this group
      setStreetHighlights(prev => prev.map(s => {
        if (s.groupId === groupId) {
          return {
            ...s,
            ...(updates.color ? { color: updates.color } : {}),
            ...(updates.thickness !== undefined ? { thickness: updates.thickness } : {}),
            ...(updates.opacity !== undefined ? { opacity: updates.opacity } : {})
          };
        }
        return s;
      }));
    }
  };

  const handleDeleteGroup = (groupId: string, deleteStreets: boolean = false) => {
    setStreetGroups(prev => prev.filter(g => g.id !== groupId));
    if (deleteStreets) {
      setStreetHighlights(prev => prev.filter(s => s.groupId !== groupId));
    } else {
      setStreetHighlights(prev => prev.map(s => s.groupId === groupId ? { ...s, groupId: undefined } : s));
    }
    say(t('msGroupDeleted'));
  };

  const handleAssignStreetToGroup = (streetId: string, groupId?: string) => {
    const targetGroup = streetGroups.find(g => g.id === groupId);
    setStreetHighlights(prev => prev.map(s => {
      if (s.id === streetId) {
        return {
          ...s,
          groupId: groupId || undefined,
          color: targetGroup ? targetGroup.color : s.color
        };
      }
      return s;
    }));
  };

  const handleBulkAssignStreetsToGroup = (streetIds: string[], groupId?: string) => {
    const targetGroup = streetGroups.find(g => g.id === groupId);
    setStreetHighlights(prev => prev.map(s => {
      if (streetIds.includes(s.id)) {
        return {
          ...s,
          groupId: groupId || undefined,
          color: targetGroup ? targetGroup.color : s.color
        };
      }
      return s;
    }));
    say(targetGroup ? t('msStreetsMoved', { n: streetIds.length, name: targetGroup.name }) : t('msStreetsUngrouped', { n: streetIds.length }));
  };

  const handleSelectStreetOrders = (orderIds: string[]) => {
    setSelectedOrderIds(prev => Array.from(new Set([...prev, ...orderIds])));
    say(t('msStreetOrders', { n: orderIds.length }));
  };

  const handleOptimizeAll = async () => {
    if (routes.length === 0) return;
    setIsOptimizingAll(true);
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    
    try {
      const updatedRoutes = [...routes];
      const orderMap = new Map(orders.map(o => [o.id, o]));
      
      const lockedRouteIds = new Set(routingLimits.lockedRoutes || []);
      for (let i = 0; i < updatedRoutes.length; i++) {
        const route = updatedRoutes[i];
        if (lockedRouteIds.has(route.id)) continue; // locked: keep the stop order
        const routeOrders = route.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
        if (routeOrders.length < 2) continue;

        const matrix = await getDistanceMatrix([WAREHOUSE_LOCATION, ...routeOrders]);
        
        // Try all methods and pick the best round-trip sequence (Warehouse -> Stores -> Warehouse)
        const nn = optimizeRouteNearestNeighbor(routeOrders, matrix);
        const opt2 = optimizeRoute2Opt(routeOrders, matrix, routeOrders);
        const greedy = optimizeRouteGreedy(routeOrders, matrix);
        const combined = optimizeRoute2Opt(nn, matrix, routeOrders);

        const versions = [
          { orders: routeOrders, dist: getRouteTotalDistance(routeOrders, matrix, routeOrders) },
          { orders: nn, dist: getRouteTotalDistance(nn, matrix, routeOrders) },
          { orders: opt2, dist: getRouteTotalDistance(opt2, matrix, routeOrders) },
          { orders: greedy, dist: getRouteTotalDistance(greedy, matrix, routeOrders) },
          { orders: combined, dist: getRouteTotalDistance(combined, matrix, routeOrders) }
        ].sort((a, b) => a.dist - b.dist);

        const best = versions[0];
        
        // Update geometry & full round-trip nav distance (Warehouse -> Stores -> Warehouse)
        const nav = await getRouteNavDetails([WAREHOUSE_LOCATION, ...best.orders, WAREHOUSE_LOCATION]);
        const updatedBase: Route = {
          ...route,
          orderIds: best.orders.map(o => o.id),
          distance: best.dist
        };
        updatedRoutes[i] = applyNavDetailsToRoute(updatedBase, best.orders, nav);
      }
      
      setRoutes(updatedRoutes);
      say(t('msOrderImproved'));
      
      const historyEntry = routeHistoryService.recordChange({
        action: t('hsOrderImproved'),
        actionType: 'mass_optimized',
        description: t('hsRoutesN', { n: updatedRoutes.length }),
        routesBefore: prevRoutes,
        routesAfter: updatedRoutes,
        ordersBefore: prevOrders,
        ordersAfter: prevOrders,
        source: 'optimization'
      });
      setOptimizationDiffEntry(historyEntry);

    } catch {
      say(t('msOrderFailed'), 'bad');
    } finally {
      setIsOptimizingAll(false);
    }
  };

  /** Measures these routes by road, three at a time. A route changed meanwhile keeps its own way */
  const roadJobs = useRef(0);
  const measureByRoad = async (list: Route[], ofOrders: Order[]): Promise<number> => {
    const byId = new Map(ofOrders.map(o => [o.id, o]));
    const queue = [...list];
    let measured = 0;
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { id, orderIds } = next;
        const stops = orderIds.map(o => byId.get(o)).filter((o): o is Order => Boolean(o));
        if (stops.length === 0) continue;
        const key = orderIds.join();
        try {
          const nav = await getRouteNavDetails([WAREHOUSE_LOCATION, ...stops.map(o => ({ lat: o.lat, lng: o.lng })), WAREHOUSE_LOCATION]);
          setRoutes(prev => prev.map(r => (r.id === id && r.orderIds.join() === key ? applyNavDetailsToRoute(r, stops, nav) : r)));
          if (nav.isRealRoad) measured++;
        } catch { /* the route keeps its straight way */ }
      }
    };
    roadJobs.current += 1;
    setIsCalculatingGeometry(true);
    await Promise.all([worker(), worker(), worker()]);
    roadJobs.current -= 1;
    if (roadJobs.current === 0) setIsCalculatingGeometry(false);
    return measured;
  };

  const handleRecalculateAllRoadGeometry = async () => {
    if (routes.length === 0 || isCalculatingGeometry) return;
    say(t('msRoadsStart'));
    const measured = await measureByRoad(routes, orders);
    say(t('msRoadsDone', { a: measured, b: routes.length }));
  };

  // --- Road barrier handlers ---
  const setBarrierPlacementMode = (mode: 'point' | 'zone' | null) => {
    setBarrierPlacementModeState(mode);
    if (mode) setActiveStreetMode(null);
  };

  const barrierTimestamp = () =>
    new Date().toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  const handleMapClickBarrier = async (lat: number, lng: number) => {
    if (!barrierPlacementMode || isPlacingBarrier) return;
    const id = `barrier-${Date.now()}`;
    const createdAt = barrierTimestamp();

    if (barrierPlacementMode === 'zone') {
      setBarriers(prev => [...prev, {
        id, kind: 'zone', lat, lng, radiusMeters: barrierZoneRadius, isActive: true, createdAt,
        name: t('barrierZoneDefaultName', { n: prev.filter(b => b.kind === 'zone').length + 1 })
      }]);
      return;
    }

    // Point barrier: snap to the nearest drivable road to show exactly which segment is closed
    setIsPlacingBarrier(true);
    try {
      const snap = await valhallaLocate({ lat, lng });
      setBarriers(prev => [...prev, {
        id, kind: 'point', isActive: true, createdAt,
        lat: snap?.lat ?? lat,
        lng: snap?.lng ?? lng,
        blockedSegment: snap?.segment && snap.segment.length >= 2 ? snap.segment : undefined,
        name: snap?.name || t('barrierDefaultName', { n: prev.length + 1 })
      }]);
      if (!snap) {
        say(t('msBarrierNoRoad'), 'bad');
      } else if (calculateDistance(lat, lng, snap.lat, snap.lng) > 0.12) {
        say(t('msBarrierMoved', { n: Math.round(calculateDistance(lat, lng, snap.lat, snap.lng) * 1000) }));
      }
    } finally {
      setIsPlacingBarrier(false);
    }
  };

  const handleCloseStreet = (streetId: string) => {
    const street = streetHighlights.find(s => s.id === streetId);
    if (!street) return;
    const lines = street.multiCoordinates && street.multiCoordinates.length > 0
      ? street.multiCoordinates
      : street.coordinates && street.coordinates.length >= 2 ? [street.coordinates] : [];
    if (lines.length === 0) return;
    setBarriers(prev => [...prev, {
      id: `barrier-${Date.now()}`, kind: 'street', name: street.name, isActive: true, createdAt: barrierTimestamp(),
      lat: lines[0][0][0], lng: lines[0][0][1], path: lines
    }]);
    say(t('msStreetClosed', { name: street.name }));
  };

  const handleToggleBarrier = (id: string) =>
    setBarriers(prev => prev.map(b => b.id === id ? { ...b, isActive: !b.isActive } : b));
  const handleDeleteBarrier = (id: string) => setBarriers(prev => prev.filter(b => b.id !== id));
  const handleRenameBarrier = (id: string, name: string) =>
    setBarriers(prev => prev.map(b => b.id === id ? { ...b, name } : b));
  const handleClearBarriers = () => {
    if (barriers.length === 0) return;
    if (window.confirm(t('msBarriersAsk', { n: barriers.length }))) setBarriers([]);
  };
  const handleFocusBarrier = (b: RoadBarrier) =>
    setMapFocusPoint({ lat: b.lat, lng: b.lng, zoom: b.kind === 'zone' ? 15 : 17, ts: Date.now() });

  // Rebuild road lines: after barriers change only the routes that touch a barrier (or were rebuilt
  // around one before) are recalculated; the panel button rebuilds every route.
  const [isRebuildingBarrierRoutes, setIsRebuildingBarrierRoutes] = useState(false);
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;

  const rebuildRoutesForBarriers = async (onlyAffected: boolean) => {
    const active = getActiveBarriers();
    const targets = routesRef.current.filter(r =>
      !onlyAffected ||
      Boolean(r.barrierStatus) ||
      (active.length > 0 && Array.isArray(r.geometry) && r.geometry.length > 1 && anyBarrierTouchesPath(active, r.geometry))
    );
    if (targets.length === 0) return;

    setIsRebuildingBarrierRoutes(true);
    const orderMap = new Map(ordersRef.current.map(o => [o.id, o]));
    let detours = 0;
    let blocked = 0;
    for (const route of targets) {
      const routeOrders = route.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
      if (routeOrders.length === 0) continue;
      try {
        const nav = await getRouteNavDetails([
          WAREHOUSE_LOCATION,
          ...routeOrders.map(o => ({ lat: o.lat, lng: o.lng })),
          WAREHOUSE_LOCATION
        ]);
        if (nav.barrierStatus === 'detour') detours++;
        if (nav.barrierStatus === 'blocked') blocked++;
        setRoutes(prev => prev.map(r => r.id === route.id ? applyNavDetailsToRoute(r, routeOrders, nav) : r));
      } catch {
        // keep the previous line
      }
    }
    setIsRebuildingBarrierRoutes(false);
    if (active.length > 0) {
      say(t(blocked > 0 ? 'msDetourBlocked' : 'msDetour', { n: detours, m: blocked }), blocked > 0 ? 'bad' : undefined);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => { void rebuildRoutesForBarriers(true); }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barrierHash]);

  useEffect(() => {
    if (activeStreetMode) setBarrierPlacementModeState(null);
  }, [activeStreetMode]);

  const barrierRouteStats = useMemo(() => ({
    detour: routes.filter(r => r.barrierStatus === 'detour').length,
    blocked: routes.filter(r => r.barrierStatus === 'blocked').length
  }), [routes]);

  const handleRenameScenario = (id: string, newName: string) => {
    setRouteVersions(prev => prev.map(v => v.id === id ? { ...v, name: newName } : v));
    setEditingScenarioId(null);
  };

  const handleExportAnalytics = () => {
    const wb = XLSX.utils.book_new();
    const orderMap = new Map(orders.map(o => [o.id, o]));
    
    const routeEfficiencyData = routes.map(r => {
      const rOrders = r.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
      const weight = rOrders.reduce((s, o) => s + o.weight, 0);
      const volume = rOrders.reduce((s, o) => s + o.volume, 0);
      const truckType = routingLimits.truckTypes?.find(t => t.id === r.truckTypeId);
      const maxW = truckType?.maxWeight || routingLimits.maxWeight;
      const maxV = truckType?.maxVolume || routingLimits.maxVolume;
      const legs = calculateRouteLegs(r, rOrders);
      return {
        name: r.name,
        weightLoad: maxW > 0 ? Math.round((peakLoad(rOrders).w / maxW) * 100) : 0,
        volumeLoad: maxV > 0 ? Math.round((peakLoad(rOrders).v / maxV) * 100) : 0,
        orders: rOrders.length,
        distance: legs.totalRoundTripKm
      };
    });

    // Summary Sheet
    const summaryData = [
      ['Параметр', 'Значение'],
      ['Всего маршрутов', routes.length],
      ['Общая дистанция Склад -> Магазины -> Склад (км)', Math.round(routeEfficiencyData.reduce((sum, r) => sum + r.distance, 0) * 10) / 10],
      ['Средняя загрузка (%)', routes.length > 0 ? Math.round(routeEfficiencyData.reduce((sum, r) => sum + r.weightLoad, 0) / routes.length) : 0],
      ['Общий вес (кг)', orders.filter(o => o.status === 'in-route').reduce((sum, o) => sum + o.weight, 0)],
      ['Общий объем (м³)', orders.filter(o => o.status === 'in-route').reduce((sum, o) => sum + o.volume, 0)]
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Сводка');
    
    // Routes Sheet
    const routesData = routes.map(r => {
      const rOrders = r.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
      const weight = rOrders.reduce((s, o) => s + o.weight, 0);
      const volume = rOrders.reduce((s, o) => s + o.volume, 0);
      const storesCount = new Set(rOrders.map(o => o.customerName)).size;
      const legs = calculateRouteLegs(r, rOrders);
      
      const truckType = routingLimits.truckTypes?.find(t => t.id === r.truckTypeId);
      const maxW = truckType?.maxWeight || routingLimits.maxWeight;
      const maxV = truckType?.maxVolume || routingLimits.maxVolume;
      
      return {
        'Название': r.name,
        'Дистанция Склад -> Магазины -> Склад (км)': legs.totalRoundTripKm,
        'Выезд со склада (км)': legs.fromWarehouseKm,
        'По магазинам (км)': legs.betweenStoresKm,
        'Возврат на склад (км)': legs.toWarehouseKm,
        'Кол-во заказов': rOrders.length,
        'Кол-во магазинов': storesCount,
        'Вес (кг)': weight,
        'Объем (м³)': volume,
        'Загрузка веса (%)': maxW > 0 ? Math.round((peakLoad(rOrders).w / maxW) * 100) : 0,
        'Загрузка объема (%)': maxV > 0 ? Math.round((peakLoad(rOrders).v / maxV) * 100) : 0
      };
    });
    const wsRoutes = XLSX.utils.json_to_sheet(routesData);
    XLSX.utils.book_append_sheet(wb, wsRoutes, 'Маршруты');
    
    XLSX.writeFile(wb, 'analytics_report.xlsx');
  };

  /** `options` come from «Gün» only (this function is also used as a click handler and then gets an event) */
  const handleRunRouting = async (options?: unknown) => {
    const day = options && typeof options === 'object' && Array.isArray((options as { dayOrders?: Order[] }).dayOrders) ? (options as { dayOrders: Order[] }).dayOrders : null;
    const algo = selectedAlgorithm || 'smart_logistics';
    if (!selectedAlgorithm) {
      setSelectedAlgorithm('smart_logistics');
    }
    
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    
    // Get orders that match current filters (prefer not-in-route first)
    const filteredStoreNames = new Set(filteredStores.map(s => s.name));
    let availableOrders = filteredOrders.filter(o => o.status === 'not-in-route');

    if (day) {
      const open = day.filter(o => o.status === 'not-in-route');
      availableOrders = open.length > 0 ? open : day;
    }

    // If all matching orders are already in a route (e.g. re-running routing with another algorithm),
    // allow re-routing all filtered orders, or all non-delivered orders if status filter hid them
    if (availableOrders.length === 0) {
      if (filteredOrders.length > 0) {
        availableOrders = filteredOrders;
      } else {
        const allMatchingOrders = orders.filter(o => filteredStoreNames.has(o.customerName));
        availableOrders = allMatchingOrders.length > 0
          ? allMatchingOrders
          : orders;
      }
    }

    // Locked routes stay exactly as they are: their orders never go back into routing
    const lockedRouteIds = new Set(routingLimits.lockedRoutes || []);
    const lockedOrderIds = new Set(routes.filter(r => lockedRouteIds.has(r.id)).flatMap(r => r.orderIds));
    const lockedSkipped = availableOrders.filter(o => lockedOrderIds.has(o.id)).length;
    availableOrders = availableOrders.filter(o => !lockedOrderIds.has(o.id));
    // store-to-store transfers: always route the pickup and the drop together
    availableOrders = withoutOrphanPickups(withPartners(availableOrders, orders).filter(o => !lockedOrderIds.has(o.id)));

    if (availableOrders.length === 0) {
      say(lockedSkipped > 0 ? t('msAllLocked') : t('msNoOrders'), 'bad');
      return;
    }

    // Orders bigger than the biggest fitting truck are split into parts (25 m³, trucks of 10 m³ → 10 + 10 + 5)
    let baseOrders = prevOrders;
    let splitNote = '';
    const splitParts = new Map<string, Order[]>();
    if (routingLimits.splitOversizedOrders !== false) {
      const sp = splitOversizedOrders(availableOrders, routingLimits);
      if (sp.splitCount > 0) {
        availableOrders = sp.orders;
        sp.parts.forEach((list, id) => splitParts.set(id, list));
        baseOrders = prevOrders.flatMap(o => sp.parts.get(o.id) ?? [o]);
        splitNote = t('splitDone', { orders: sp.splitCount, parts: sp.partCount });
      }
    }

    const run = ++routingRun.current;
    setIsRouting(true);
    setRoutingProgress({ percent: 0, message: '', logs: [] });
    
    const onProgress = (update: ProgressUpdate) => {
      if (run !== routingRun.current) return;
      setRoutingProgress(prev => ({
        percent: update.percent,
        message: update.message,
        logs: update.log ? [update.log, ...prev.logs].slice(0, 50) : prev.logs
      }));
    };

    try {
      let resultRoutes: Route[] = [];
      const limits: RoutingLimits = {
        ...routingLimits
      };
      // a store lock moves to the parts of a split order
      if (splitParts.size && routingLimits.lockedStops) {
        const locked = { ...routingLimits.lockedStops };
        splitParts.forEach((list, id) => { if (locked[id]) list.forEach(p => { locked[p.id] = locked[id]; }); });
        limits.lockedStops = locked;
      }

      // SMART, SISR and HGS fold every pickup into its drop themselves; the other routers get the drops only,
      // and the pickups are put into the same routes right after (normalizeTransferRoutes below)
      const allRouted = availableOrders;
      const matrixRouter = algo === 'smart_logistics' || algo === 'sisr' || algo === 'hgs' || !KNOWN_ALGOS.has(algo);
      {
      const availableOrders = matrixRouter ? allRouted : allRouted.filter(o => !isPickup(o));
      switch (algo) {
        case 'ai_mode': {
          const { runAIRouting } = await import('./services/aiLogisticsOptimizer');
          resultRoutes = await runAIRouting(availableOrders, limits, onProgress, limits.aiStrategyPrompt);
          break;
        }
        case 'smart_logistics': {
          const { runSmartLogistics } = await import('./services/smartLogisticsOptimizer');
          resultRoutes = await runSmartLogistics(availableOrders, limits, onProgress);
          break;
        }
        case 'sisr':
        case 'hgs': {
          const { runSmartLogistics } = await import('./services/smartLogisticsOptimizer');
          resultRoutes = await runSmartLogistics(availableOrders, limits, onProgress, undefined, algo);
          break;
        }
        case 'savings': resultRoutes = await runPartitioned(runSavings, availableOrders, limits, onProgress); break;
        case 'sweep': resultRoutes = await runPartitioned(runSweep, availableOrders, limits, onProgress); break;
        case 'cluster': resultRoutes = await runPartitioned(runCluster, availableOrders, limits, onProgress); break;
        case 'genetic': resultRoutes = await runPartitioned(runGenetic, availableOrders, limits, onProgress); break;
        case 'tabu': resultRoutes = await runPartitioned(runTabu, availableOrders, limits, onProgress); break;
        case 'nn': {
          const { runNearestNeighbor } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runNearestNeighbor, availableOrders, limits, onProgress); 
          break;
        }
        case 'fi': {
          const { runFarthestInsertion } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runFarthestInsertion, availableOrders, limits, onProgress); 
          break;
        }
        case 'sa': {
          const { runSimulatedAnnealing } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runSimulatedAnnealing, availableOrders, limits, onProgress); 
          break;
        }
        case 'grasp': {
          const { runGRASP } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runGRASP, availableOrders, limits, onProgress); 
          break;
        }
        case 'ni': {
          const { runNearestInsertion } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runNearestInsertion, availableOrders, limits, onProgress); 
          break;
        }
        case 'rg': {
          const { runRandomizedGreedy } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runRandomizedGreedy, availableOrders, limits, onProgress); 
          break;
        }
        case 'ss': {
          const { runSequentialSavings } = await import('./services/routingService');
          resultRoutes = await runPartitioned(runSequentialSavings, availableOrders, limits, onProgress); 
          break;
        }
        case 'ls': resultRoutes = await runPartitioned(runLocalSearch, availableOrders, limits, onProgress); break;
        case 'vns': resultRoutes = await runPartitioned(runVNS, availableOrders, limits, onProgress); break;
        case 'ils': resultRoutes = await runPartitioned(runILS, availableOrders, limits, onProgress); break;
        case 'aco': resultRoutes = await runPartitioned(runACO, availableOrders, limits, onProgress); break;
        case 'pso': resultRoutes = await runPartitioned(runPSO, availableOrders, limits, onProgress); break;
        case 'bco': resultRoutes = await runPartitioned(runBCO, availableOrders, limits, onProgress); break;
        case 'lns': resultRoutes = await runPartitioned(runLNS, availableOrders, limits, onProgress); break;
        case 'tabu_search': resultRoutes = await runPartitioned(runTabuSearch, availableOrders, limits, onProgress); break;
        case 'genetic_algo': resultRoutes = await runPartitioned(runGeneticAlgorithm, availableOrders, limits, onProgress); break;
        case 'cw_savings': resultRoutes = await runPartitioned(runClarkeWrightSavings, availableOrders, limits, onProgress); break;
        default: {
          const { runSmartLogistics } = await import('./services/smartLogisticsOptimizer');
          resultRoutes = await runSmartLogistics(availableOrders, limits, onProgress);
          break;
        }
      }

      }
      // every router: pickup and drop of a transfer in one route, the pickup first
      if (run !== routingRun.current) return; // cancelled while it was being calculated: the plan stays as it is
      const transferFix = normalizeTransferRoutes(resultRoutes, allRouted, WAREHOUSE_LOCATION, { polish: !matrixRouter });
      resultRoutes = transferFix.routes;

      if (resultRoutes.length === 0) {
        say(t('msPlanFailed'), 'bad');
        setIsRouting(false);
        return;
      }

      // Update routes immediately: clean reassignment
      const newOrderIds = new Set(resultRoutes.flatMap(r => r.orderIds));
      const updatedPrev = prevRoutes
        .map(r => ({
          ...r,
          orderIds: r.orderIds.filter(id => !newOrderIds.has(id) && !splitParts.has(id))
        }))
        .filter(r => r.orderIds.length > 0);
      // Trucks actually available (counts per type, one route per truck per day); existing routes keep theirs
      const fleet = assignFleetToRoutes([...updatedPrev, ...resultRoutes], baseOrders, routingLimits, new Set(updatedPrev.map(r => r.id)));
      const finalRoutes = fleet.routes;
      const shortageText = Object.entries(fleet.shortage)
        .map(([id, c]) => `${routingLimits.truckTypes?.find(t => t.id === id)?.name || id} ×${c}`)
        .join(', ');
      const finalOrders = baseOrders.map(o => {
        const foundRoute = resultRoutes.find(r => r.orderIds.includes(o.id));
        return foundRoute ? { ...o, status: 'in-route' as const, routeId: foundRoute.id } : o;
      });

      setRoutes(finalRoutes);
      setOrders(finalOrders);
      // «Магистраль», «Каспий» and «Ведомость»: the new plan opens as the list of routes
      if (hasRail(getDesign()) || getDesign() === 'vedomost') setLeftPanelTab('routes');

      // Record in history & trigger optimization comparison modal
      const historyEntry = routeHistoryService.recordChange({
        action: t('hsNewPlan', { algo: algo === 'ai_mode' ? t('rmAiTitle') : getPlanningMethod(algo)?.name ?? algo }),
        actionType: 'mass_optimized',
        description: t('hsRoutesN', { n: resultRoutes.length }),
        routesBefore: prevRoutes,
        routesAfter: finalRoutes,
        ordersBefore: prevOrders,
        ordersAfter: finalOrders,
        source: 'optimization'
      });
      if (!day) setOptimizationDiffEntry(historyEntry);

      onProgress({ percent: 100, message: '' });
      // the result window already says that the plan is ready
      if (day || shortageText || splitNote) say((shortageText
        ? t('msPlanShort', { n: resultRoutes.length, list: shortageText, mark: t('rvStatusNoTruck') })
        : t('msPlanReady', { n: resultRoutes.length })) + (splitNote ? ` ${splitNote}` : ''), shortageText ? 'bad' : undefined);
      setTimeout(() => { if (run === routingRun.current) setIsRouting(false); }, 800);

      // the way by road is measured in the background
      void measureByRoad(resultRoutes, availableOrders);

    } catch (error) {
      if (run !== routingRun.current) return;
      say(t('msPlanError', { e: error instanceof Error ? error.message : t('msUnknownError') }), 'bad');
      setIsRouting(false);
    }
  };

  const [toast, setToast] = useState<ToastMessage | null>(null);
  /** A short message. «bad» = it did not work; «undo» = the message offers to take back the last step of the history */
  const say = (text: string, how?: 'bad' | 'undo') => {
    const undo = how === 'undo' ? routeHistoryService.getHistory()[0]?.id : undefined;
    setToast(prev => ({ id: (prev?.id ?? 0) + 1, text, bad: how === 'bad', undo }));
  };
  // the button of a message takes back exactly its own step: another step makes the message disappear
  useEffect(() => routeHistoryService.subscribe(steps => setToast(m => (m?.undo && steps[0]?.id !== m.undo ? null : m))), []);

  /** A change made by hand: it is applied, kept in the history and can be taken back right from its message */
  const applyStep = (step: { title: string; type: RouteHistoryActionType; about: string; routes?: Route[]; orders?: Order[]; message?: string; merge?: string }) => {
    const { routes: routesBefore, orders: ordersBefore } = autosaveStateRef.current;
    if (step.routes) setRoutes(step.routes);
    if (step.orders) setOrders(step.orders);
    routeHistoryService.recordChange({
      action: step.title, actionType: step.type, description: step.about, mergeKey: step.merge, source: 'manual',
      routesBefore, routesAfter: step.routes ?? routesBefore, ordersBefore, ordersAfter: step.orders ?? ordersBefore
    });
    if (step.message) say(step.message, 'undo');
  };

  const handleSaveVersion = (name?: string) => {
    const version: RouteVersion = {
      id: Date.now().toString(),
      name: name || t('msVersionName', { n: (routeVersions.length + 1).toString().padStart(2, '0') }),
      routes: sanitizeRoutesForStorage(JSON.parse(JSON.stringify(routes))),
      orders: JSON.parse(JSON.stringify(orders)),
      createdAt: new Date().toLocaleString()
    };
    setRouteVersions(prev => [...prev, version]);
    say(t('msVersionSaved'));
  };

  const handleLoadVersion = (version: RouteVersion) => {
    applyStep({
      title: t('hsVersionLoaded'), type: 'scenario_restored', about: version.name, routes: version.routes, orders: version.orders,
      message: t('msVersionLoaded', { name: version.name })
    });
  };

  const handleApplyWhatIfScenario = (newRoutes: Route[]) => {
    const orderRouteMap = new Map<string, string>();
    newRoutes.forEach(r => {
      r.orderIds.forEach(id => orderRouteMap.set(id, r.id));
    });
    const nextOrders = orders.map(o => {
      const assignedRouteId = orderRouteMap.get(o.id);
      if (assignedRouteId) {
        return { ...o, status: 'in-route' as const, routeId: assignedRouteId };
      }
      return { ...o, status: 'not-in-route' as const, routeId: undefined };
    });
    routeHistoryService.recordChange({
      action: t('hsTrucks'),
      actionType: 'mass_optimized',
      description: t('hsRoutesN', { n: newRoutes.length }),
      routesBefore: routes,
      routesAfter: newRoutes,
      ordersBefore: orders,
      ordersAfter: nextOrders,
      source: 'optimization'
    });
    setRoutes(newRoutes);
    setOrders(nextOrders);
    say(t('wiApplied', { m: dayWords.count('dayTrucks', newRoutes.length) }), 'undo');
  };

  // Helper to recalculate round-trip distance & road geometry (Warehouse -> Stores -> Warehouse) after manual route edits
  const recalculateRouteRoundTrip = (routeId: string, newOrderIds: string[]) => {
    const orderMap = new Map(orders.map(o => [o.id, o]));
    const routeOrders = newOrderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
    const straightKm = calculateStraightRouteDistance(routeOrders);
    const fallbackGeo: [number, number][] = routeOrders.length > 0
      ? [
          [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng],
          ...routeOrders.map(o => [o.lat, o.lng] as [number, number]),
          [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]
        ]
      : [];

    setRoutes(prev => prev.map(r => r.id === routeId ? {
      ...r,
      orderIds: newOrderIds,
      distance: straightKm,
      straightDistanceKm: straightKm,
      geometry: fallbackGeo
    } : r));

    if (routeOrders.length > 0) {
      const points = [
        WAREHOUSE_LOCATION,
        ...routeOrders.map(o => ({ lat: o.lat, lng: o.lng })),
        WAREHOUSE_LOCATION
      ];
      getRouteNavDetails(points).then(nav => {
        setRoutes(prev => prev.map(r => r.id === routeId ? applyNavDetailsToRoute({ ...r, orderIds: newOrderIds }, routeOrders, nav) : r));
        setSelectedRouteDetails(prev => prev && prev.id === routeId ? applyNavDetailsToRoute({ ...prev, orderIds: newOrderIds }, routeOrders, nav) : prev);
      }).catch(() => {});
    }
  };

  // Transfer rules after any manual change (drag between routes, reorder, unassign, delete):
  // the pickup rides in the drop's route before it; a pickup without a drop leaves the route and the list
  useEffect(() => {
    const cleanOrders = withoutOrphanPickups(orders);
    const fix = normalizeTransferRoutes(routes, cleanOrders, WAREHOUSE_LOCATION);
    if (!fix.changed && cleanOrders === orders) return;
    // functional updates: never overwrite a newer state (an import may have replaced everything meanwhile)
    if (fix.changed) {
      setRoutes(prev => (prev === routes ? fix.routes : prev));
      const before = new Map(routes.map(r => [r.id, r.orderIds.join('|')]));
      fix.routes.filter(r => before.get(r.id) !== r.orderIds.join('|')).forEach(r => recalculateRouteRoundTrip(r.id, r.orderIds));
      say(t('transferAutoFixed'));
    }
    if (fix.orders !== orders) setOrders(prev => (prev === orders ? fix.orders : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, orders]);

  /** «Gün»: an accepted advice (new visiting orders, a closed route, another departure); can be undone */
  const handleApplyPlanChange = (change: PlanChange, title: string) => {
    const next = applyPlanChange(routes, orders, change);
    setRoutes(next.routes);
    setOrders(next.orders);
    if (selectedRouteId && change.removed.includes(selectedRouteId)) setSelectedRouteId(null);
    routeHistoryService.recordChange({
      action: title, actionType: 'route_updated', description: title, routesBefore: routes, routesAfter: next.routes, ordersBefore: orders, ordersAfter: next.orders, source: 'optimization'
    });
    const byId = new Map(next.orders.map(o => [o.id, o]));
    next.reroute.forEach(id => {
      const route = next.routes.find(r => r.id === id);
      if (!route) return;
      const list = route.orderIds.map(x => byId.get(x)).filter((o): o is Order => Boolean(o));
      getRouteNavDetails([WAREHOUSE_LOCATION, ...list, WAREHOUSE_LOCATION])
        .then(nav => setRoutes(prev => prev.map(r => (r.id === id && r.orderIds.join('|') === route.orderIds.join('|') ? applyNavDetailsToRoute(r, list, nav) : r))))
        .catch(() => { /* the straight line stays */ });
    });
  };

  const handleUpdateRoute = (routeId: string, patch: Partial<Route>) => {
    const next = routes.map(r => (r.id === routeId ? { ...r, ...patch } : r));
    const name = next.find(r => r.id === routeId)?.name || '';
    if ('departureMin' in patch) {
      const title = patch.departureMin === undefined ? `${name}: ${t('tlDeparture')} ${departureText}` : `${name}: ${t('dayDepartAt', { t: clock(patch.departureMin) })}`;
      applyStep({ title, type: 'route_updated', about: title, routes: next });
    } else if ('driverName' in patch || 'driverPhone' in patch) {
      applyStep({ title: t('hsDriver'), type: 'vehicle_changed', about: [name, patch.driverName].filter(Boolean).join(', '), routes: next, merge: `driver-${routeId}` });
    } else setRoutes(next);
  };

  // Road lines are too big for the browser's storage: after a reload (or from the cloud) they are drawn again,
  // three routes at a time, each once per list of stops
  const redraw = useRef({ busy: false, paused: false, tried: new Set<string>() });
  redraw.current.paused = isRouting || isCalculatingGeometry;
  const bareRoutes = routes.filter(r => !r.geometry?.length && r.orderIds.length > 0).map(r => `${r.id}:${r.orderIds.length}`).join('|');
  useEffect(() => {
    const keyOf = (r: Route) => `${r.id}|${r.orderIds.join(',')}`;
    // a line that has been drawn may be lost again (the history keeps routes without lines): then it is asked for once more
    autosaveStateRef.current.routes.forEach(r => { if (r.geometry?.length) redraw.current.tried.delete(keyOf(r)); });
    if (!bareRoutes || isRouting || isCalculatingGeometry) return;
    const takeNext = () => {
      if (redraw.current.paused) return undefined;
      const r = autosaveStateRef.current.routes.find(x => !x.geometry?.length && x.orderIds.length > 0 && !redraw.current.tried.has(keyOf(x)));
      if (r) redraw.current.tried.add(keyOf(r));
      return r;
    };
    const worker = async () => {
      for (let r = takeNext(); r; r = takeNext()) {
        const key = keyOf(r);
        const byId = new Map(autosaveStateRef.current.orders.map(o => [o.id, o]));
        const list = r.orderIds.map(id => byId.get(id)).filter((o): o is Order => Boolean(o));
        if (list.length === 0) continue;
        try {
          const nav = await getRouteNavDetails([WAREHOUSE_LOCATION, ...list.map(o => ({ lat: o.lat, lng: o.lng })), WAREHOUSE_LOCATION]);
          // no road answer: the saved distance stays, only the picture is straight
          if (nav.isRealRoad) setRoutes(prev => prev.map(x => (keyOf(x) === key && !x.geometry?.length ? applyNavDetailsToRoute(x, list, nav) : x)));
        } catch { /* stays without a road line */ }
      }
    };
    const timer = setTimeout(() => {
      if (redraw.current.busy) return;
      redraw.current.busy = true;
      setIsRedrawing(true);
      void Promise.all([worker(), worker(), worker()]).finally(() => { redraw.current.busy = false; setIsRedrawing(false); });
    }, 500);
    return () => clearTimeout(timer);
  }, [bareRoutes, isRouting, isCalculatingGeometry]);

  const handleUpdateRouteOrders = (routeId: string, newOrderIds: string[]) => {
    const orderMap = new Map(orders.map(o => [o.id, o]));
    const routeOrders = newOrderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
    const straightKm = calculateStraightRouteDistance(routeOrders);
    setSelectedRouteDetails(prev => prev && prev.id === routeId ? { ...prev, orderIds: newOrderIds, distance: straightKm, straightDistanceKm: straightKm } : prev);
    // several moves in a row are one step: «Undo» brings back the order there was before them
    applyStep({
      title: t('hsStopsOrder'), type: 'stops_reordered', about: routes.find(r => r.id === routeId)?.name ?? '', merge: `stops-${routeId}`,
      routes: routes.map(r => (r.id === routeId ? { ...r, orderIds: newOrderIds, distance: straightKm, straightDistanceKm: straightKm } : r)),
      message: t('msStopsReordered')
    });
    recalculateRouteRoundTrip(routeId, newOrderIds);
  };

  const handleMoveOrdersToRoute = (orderIdsToMove: string[], sourceRouteId: string, targetRouteId: string) => {
    const moveSet = new Set(orderIdsToMove);
    const sourceRoute = routes.find(r => r.id === sourceRouteId);
    const targetRoute = routes.find(r => r.id === targetRouteId);
    const newSourceIds = sourceRoute ? sourceRoute.orderIds.filter(id => !moveSet.has(id)) : [];
    const newTargetIds = targetRoute ? [...targetRoute.orderIds, ...orderIdsToMove] : [...orderIdsToMove];

    applyStep({
      title: t('hsMoved'), type: 'order_moved', about: `${sourceRoute?.name ?? ''}, ${targetRoute?.name ?? ''}. ${t('hsOrdersN', { n: orderIdsToMove.length })}`,
      // a truck that has nothing left to carry leaves the plan
      routes: routes
        .map(r => (r.id === sourceRouteId ? { ...r, orderIds: newSourceIds } : r.id === targetRouteId ? { ...r, orderIds: newTargetIds } : r))
        .filter(r => r.id !== sourceRouteId || newSourceIds.length > 0),
      orders: orders.map(o => (moveSet.has(o.id) ? { ...o, routeId: targetRouteId, status: 'in-route' as const } : o)),
      message: t('msMovedTo', { n: orderIdsToMove.length, name: targetRoute?.name || targetRouteId })
    });

    setSelectedRouteDetails(prev => (prev && prev.id === sourceRouteId ? (newSourceIds.length > 0 ? { ...prev, orderIds: newSourceIds } : null) : prev));

    if (newSourceIds.length > 0) recalculateRouteRoundTrip(sourceRouteId, newSourceIds);
    recalculateRouteRoundTrip(targetRouteId, newTargetIds);
  };

  const handleToggleLockStore = (orderId: string, routeId: string) => {
    setRoutingLimits(prev => {
      const nextLockedStops = { ...(prev.lockedStops || {}) };
      if (nextLockedStops[orderId]) {
        delete nextLockedStops[orderId];
      } else {
        nextLockedStops[orderId] = routeId;
      }
      return { ...prev, lockedStops: nextLockedStops };
    });
  };

  const handleToggleLockRoute = (routeId: string) => {
    setRoutingLimits(prev => {
      const current = prev.lockedRoutes || [];
      const updated = current.includes(routeId)
        ? current.filter(id => id !== routeId)
        : [...current, routeId];
      return { ...prev, lockedRoutes: updated };
    });
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      let headers: string[] = [];
      let rawData: any[] = [];
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const headerRow = ws ? (XLSX.utils.sheet_to_json(ws, { header: 1 })[0] as any[] | undefined) : undefined;
        headers = Array.from(headerRow || [], h => (h === undefined || h === null ? '' : String(h))).filter(h => h.trim() !== '');
        rawData = ws ? (XLSX.utils.sheet_to_json(ws) as any[]) : [];
      } catch {
        say(t('msFileUnreadable'), 'bad');
        return;
      }
      if (headers.length === 0 || rawData.length === 0) {
        say(t('msFileEmpty'), 'bad');
        return;
      }
      // Filter out completely blank rows
      const data = rawData.filter(row => {
        if (!row || typeof row !== 'object') return false;
        return Object.values(row).some(v => v !== undefined && v !== null && String(v).trim() !== '');
      });

      const initialMapping: Record<string, string> = {};
      let allFound = true;

      REQUIRED_FIELDS.forEach(field => {
        const foundHeader = headers.find(h => 
          String(h).toLowerCase().trim() === field.label.toLowerCase().trim() || 
          (field.synonyms || []).includes(String(h).toLowerCase().trim())
        );
        if (foundHeader) {
          initialMapping[field.key] = String(foundHeader);
        } else if (!field.optional) {
          allFound = false;
        }
      });

      if (allFound) {
        processImportedData(data, initialMapping);
      } else {
        setExcelMapping({
          show: true,
          data,
          headers: headers.map(String),
          mapping: initialMapping
        });
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const processImportedData = async (data: any[], mapping: Record<string, string>) => {
    const cleanDate = (val: any): string => {
      const normalized = normalizeDateStr(val);
      if (normalized) return normalized;
      const today = new Date();
      return `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
    };

    // Filter out rows that have no order number or customer name
    const validRows = data.filter(row => {
      const ordNum = mapping['orderNumber'] ? row[mapping['orderNumber']] : undefined;
      const custName = mapping['customerName'] ? row[mapping['customerName']] : undefined;
      const wt = mapping['weight'] ? row[mapping['weight']] : undefined;
      const vol = mapping['volume'] ? row[mapping['volume']] : undefined;
      return (ordNum !== undefined && String(ordNum).trim() !== '') ||
             (custName !== undefined && String(custName).trim() !== '') ||
             (wt !== undefined && String(wt).trim() !== '') ||
             (vol !== undefined && String(vol).trim() !== '');
    });

    const newOrders: Order[] = validRows.map((row, index) => {
      const dayVal = mapping['days'] ? row[mapping['days']] : undefined;
      const dayStr = String(dayVal || '');
      const days = dayStr.replace(/[^1-7]/g, '').split('').map(Number);
      
      const rawDateVal = mapping['shippingDate'] ? row[mapping['shippingDate']] : undefined;
      const shippingDate = cleanDate(rawDateVal);

      const rawRouteVal = mapping['routeId'] ? row[mapping['routeId']] : undefined;
      let routeStr = '';
      if (rawRouteVal !== undefined && rawRouteVal !== null) {
        routeStr = String(rawRouteVal).trim();
      }
      const hasRoute = routeStr !== '' && 
                       routeStr !== '-' && 
                       routeStr.toLowerCase() !== 'undefined' && 
                       routeStr.toLowerCase() !== 'null' && 
                       routeStr.toLowerCase() !== 'нет';

      const rawDistVal = mapping['distance'] ? row[mapping['distance']] : undefined;
      let parsedDist: number | undefined = undefined;
      if (rawDistVal !== undefined && rawDistVal !== null && String(rawDistVal).trim() !== '') {
        const num = parseExcelNumber(rawDistVal, -1);
        if (num >= 0) parsedDist = num;
      }

      // Robust coordinate parsing & auto-correction
      let lat = parseExcelNumber(mapping['lat'] ? row[mapping['lat']] : undefined, NaN);
      let lng = parseExcelNumber(mapping['lng'] ? row[mapping['lng']] : undefined, NaN);

      // Auto-correct swapped coordinates if detected (e.g. lat > 45 and lng < 45 in Azerbaijan region)
      if (lat > 45 && lng < 43 && lng > 35) {
        const temp = lat;
        lat = lng;
        lng = temp;
      }
      const coordsFromFile = Number.isFinite(lat) && Number.isFinite(lng) && lat >= 30 && lat <= 50 && lng >= 40 && lng <= 60;
      if (!coordsFromFile) {
        // filled from the store directory below, warehouse as the last resort
        lat = WAREHOUSE_LOCATION.lat;
        lng = WAREHOUSE_LOCATION.lng;
      }

      const orderNumber = String(mapping['orderNumber'] && row[mapping['orderNumber']] !== undefined ? row[mapping['orderNumber']] : index + 1).trim();
      const customerName = String(mapping['customerName'] && row[mapping['customerName']] !== undefined ? row[mapping['customerName']] : 'Неизвестно').trim();
      const code = String(mapping['code'] && row[mapping['code']] !== undefined ? row[mapping['code']] : '').trim();
      const region = String(mapping['region'] && row[mapping['region']] !== undefined ? row[mapping['region']] : 'Центр').trim();
      const timeSlot = String(mapping['timeSlot'] && row[mapping['timeSlot']] !== undefined ? row[mapping['timeSlot']] : 'Утро').trim();

      const rawWarehouseType = mapping['warehouseType'] && row[mapping['warehouseType']] !== undefined ? row[mapping['warehouseType']] : undefined;
      const warehouseType = rawWarehouseType !== undefined && rawWarehouseType !== null ? String(rawWarehouseType).trim() : undefined;

      const weight = Math.max(0, parseExcelNumber(mapping['weight'] ? row[mapping['weight']] : undefined, 0));
      const volume = Math.max(0, parseExcelNumber(mapping['volume'] ? row[mapping['volume']] : undefined, 0));
      const satir = Math.max(1, Math.round(parseExcelNumber(mapping['satir'] ? row[mapping['satir']] : undefined, 1)));

      return {
        id: `imp-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 5)}`,
        orderNumber: orderNumber || `${index + 1}`,
        customerName: customerName || 'Неизвестно',
        code: code,
        weight: weight,
        volume: volume,
        region: region || 'Центр',
        satir: satir,
        days: days.length > 0 ? days : [1, 2, 3, 4, 5],
        timeSlot: timeSlot || 'Утро',
        shippingDate: shippingDate,
        distance: parsedDist,
        lat: lat,
        lng: lng,
        status: hasRoute ? 'in-route' : 'not-in-route',
        routeId: hasRoute ? routeStr : undefined,
        allowedTruckType: mapping['allowedTruckType'] && row[mapping['allowedTruckType']] ? String(row[mapping['allowedTruckType']]).trim() : undefined,
        warehouseType: warehouseType || undefined,
        __coordsFromFile: coordsFromFile,
        __from: mapping['fromStore'] && row[mapping['fromStore']] !== undefined && row[mapping['fromStore']] !== null ? String(row[mapping['fromStore']]).trim() : ''
      } as Order & { __coordsFromFile?: boolean; __from?: string };
    });

    // Store directory: restore missing/invalid coordinates, then remember every store of this import
    const lookupStore = buildStoreLookup(storeDirectory);
    const trustedIds = new Set<string>();
    let restoredCoords = 0;
    let withoutCoords = 0;
    for (const o of newOrders as (Order & { __coordsFromFile?: boolean })[]) {
      if (o.__coordsFromFile) {
        trustedIds.add(o.id);
      } else {
        const known = lookupStore(o.code, o.customerName);
        if (known && Number.isFinite(known.lat) && Number.isFinite(known.lng)) {
          o.lat = known.lat;
          o.lng = known.lng;
          restoredCoords++;
        } else {
          withoutCoords++;
        }
      }
      delete o.__coordsFromFile;
    }
    // The file and the directory may disagree (name, region, coordinates): ask which one is the main source
    const incomingStores = new Map<string, IncomingStore>();
    for (const o of newOrders) {
      if (!o.code && !o.customerName) continue;
      const k = (o.code || o.customerName).trim().toLowerCase();
      if (incomingStores.has(k)) continue;
      incomingStores.set(k, {
        code: o.code || '', name: o.customerName, region: o.region || undefined,
        lat: trustedIds.has(o.id) ? o.lat : null, lng: trustedIds.has(o.id) ? o.lng : null,
      });
    }
    const incomingList = [...incomingStores.values()];
    const dirNow = directoryStore.get();
    const conflicts = findConflicts(dirNow, incomingList);
    const newStores = incomingList.filter(s => !findRecord(dirNow, s.code, s.name)).length;
    const resolution = await askDirectoryConflicts(conflicts, 'Yol · Excel', newStores);
    const resolved = applyIncoming(incomingList, resolution);
    for (const o of newOrders) {
      const rec = resolved.get((o.code || o.customerName).trim().toLowerCase().replace(/\s+/g, ' '));
      if (!rec) continue;
      // where the directory stays the main source, the orders take its values
      if (rec.name) o.customerName = rec.name;
      if (rec.region) o.region = rec.region;
      if (Number.isFinite(rec.lat) && Number.isFinite(rec.lng)) { o.lat = rec.lat; o.lng = rec.lng; }
    }

    // Store-to-store transfers: a filled «Откуда» turns the row into pickup (sender) → drop (this store)
    const transferResult = expandImportedTransfers(newOrders as (Order & { __from?: string })[], lookupStore);
    newOrders.splice(0, newOrders.length, ...transferResult.orders);

    // Reconstruct ready-made routes from orders with route numbers
    const importedRouteGroups = new Map<string, Order[]>();
    newOrders.forEach(o => {
      if (o.status === 'in-route' && o.routeId) {
        if (!importedRouteGroups.has(o.routeId)) {
          importedRouteGroups.set(o.routeId, []);
        }
        importedRouteGroups.get(o.routeId)!.push(o);
      }
    });

    const ROUTE_COLORS = [
      '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', 
      '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'
    ];

    const reconstructedRoutes: Route[] = [];
    let routeIdx = 0;

    importedRouteGroups.forEach((routeOrders, rawRouteId) => {
      const routeName = /\p{L}{3,}/u.test(rawRouteId) ? rawRouteId : t('routeDefaultName', { n: rawRouteId });
      
      const totalWeight = routeOrders.reduce((sum, o) => sum + o.weight, 0);
      const totalVolume = routeOrders.reduce((sum, o) => sum + o.volume, 0);
      const storesCount = new Set(routeOrders.map(o => o.customerName)).size;

      let dist = 0;
      const explicitDistSum = routeOrders.reduce((sum, o) => sum + (o.distance || 0), 0);
      if (explicitDistSum > 0) {
        dist = Math.round(explicitDistSum * 10) / 10;
      } else {
        let prevLat = WAREHOUSE_LOCATION.lat;
        let prevLng = WAREHOUSE_LOCATION.lng;
        routeOrders.forEach(o => {
          if (o.lat && o.lng) {
            dist += calculateDistance(prevLat, prevLng, o.lat, o.lng);
            prevLat = o.lat;
            prevLng = o.lng;
          }
        });
        if (routeOrders.length > 0) {
          dist += calculateDistance(prevLat, prevLng, WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng);
        }
        dist = Math.round(dist * 10) / 10;
      }

      const routeObj: Route = {
        id: rawRouteId,
        name: routeName,
        color: ROUTE_COLORS[routeIdx % ROUTE_COLORS.length],
        orderIds: routeOrders.map(o => o.id),
        distance: dist,
        isVisible: true,
        isImported: true
      };

      reconstructedRoutes.push(routeObj);
      routeIdx++;
    });

    setExcelMapping({ show: false, data: [], headers: [], mapping: {} });
    setSelectedShippingDates([]);
    const directoryNote = [
      reconstructedRoutes.length > 0 ? t('msImportedRoutes', { n: reconstructedRoutes.length }) : '',
      newStores > 0 ? t('msImpNewStores', { n: newStores }) : '',
      resolution.size > 0 ? t('msImpUpdated', { n: new Set([...resolution.keys()].map(k => k.split('|')[0])).size }) : '',
      transferResult.transfers > 0 ? t('msImpTransfers', { n: transferResult.transfers }) : '',
      transferResult.unknown.length > 0 ? t('msImpUnknown', { list: transferResult.unknown.slice(0, 5).join(', ') + (transferResult.unknown.length > 5 ? '…' : '') }) : '',
      restoredCoords > 0 ? t('msImpCoords', { n: restoredCoords }) : '',
      withoutCoords > 0 ? t('msImpNoCoords', { n: withoutCoords }) : ''
    ].filter(Boolean);
    applyStep({
      title: t('hsImported'), type: 'batch_action', about: t('hsOrdersN', { n: newOrders.length }), orders: newOrders, routes: reconstructedRoutes,
      message: [t('msImported', { n: newOrders.length }), ...directoryNote].join('; ')
    });

    // the way by road of the imported routes is measured in the background
    if (reconstructedRoutes.length > 0) setTimeout(() => void measureByRoad(reconstructedRoutes, newOrders), 100);
  };

  const [showAddTransfer, setShowAddTransfer] = useState(false);
  const [guideModule, setGuideModule] = useState<GuideModule | null>(null);
  const handleAddTransfer = (pair: Order[]) => {
    const drop = pair.find(o => o.stopType === 'drop');
    const ends = { from: drop?.transferStoreName || '', to: drop?.customerName || '' };
    applyStep({ title: t('hsTransfer'), type: 'order_added', about: `${ends.from}, ${ends.to}`, orders: [...orders, ...pair], message: t('transferAdded', ends) });
  };

  const handleExportTemplate = () => {
    const template = [
      {
        'номер заказа': '123',
        'название магазина': 'Магазин 1',
        'код': 'C001',
        'день': '1,2,3',
        'регион': 'Нариманов',
        'время': 'Утро',
        'дата отправки': '07.07.2026',
        'тип склада': 'Основной склад',
        'обьем заказа': 1.5,
        'вес': 100,
        'sətir': 5,
        'тип грузовика': 'type-b',
        'дистанция (км)': 12.5,
        'широта': 40.5346,
        'долгота': 49.9524,
        'номер маршрута': 'Маршрут 1',
        'откуда': ''
      },
      {
        'номер заказа': '124',
        'название магазина': 'Магазин 2',
        'код': 'C002',
        'день': '1,2,3',
        'регион': 'Нариманов',
        'время': 'Утро',
        'дата отправки': '07.07.2026',
        'тип склада': 'Основной склад',
        'обьем заказа': 0.8,
        'вес': 60,
        'sətir': 2,
        'тип грузовика': '',
        'дистанция (км)': '',
        'широта': 40.4093,
        'долгота': 49.8671,
        'номер маршрута': '',
        // filled = store-to-store transfer: the goods are taken in C001 and brought to C002
        'откуда': 'C001'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "route_template.xlsx");
  };

  const handleExportData = () => {
    const wb = XLSX.utils.book_new();
    const orderMap = new Map(orders.map(o => [o.id, o]));
    
    // 1. Сводная таблица по всем маршрутам (Склад -> Магазины -> Склад)
    const routesSummaryData = routes.map((r, rIdx) => {
      const rOrders = r.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
      const weight = rOrders.reduce((s, o) => s + o.weight, 0);
      const volume = rOrders.reduce((s, o) => s + o.volume, 0);
      const truckType = routingLimits.truckTypes?.find(t => t.id === r.truckTypeId);
      const maxW = truckType?.maxWeight || routingLimits.maxWeight;
      const maxV = truckType?.maxVolume || routingLimits.maxVolume;
      const storesCount = new Set(rOrders.map(o => o.customerName)).size;
      const legs = calculateRouteLegs(r, rOrders);
      
      return {
        '№': rIdx + 1,
        'Название маршрута': r.name,
        'Транспорт': truckType ? truckType.name : 'Стандартный',
        'Магазинов (остановок)': storesCount,
        'Заказов всего': rOrders.length,
        'Дистанция Склад → Магазины → Склад (км)': legs.totalRoundTripKm,
        'Выезд со склада (км)': legs.fromWarehouseKm,
        'Между магазинами (км)': legs.betweenStoresKm,
        'Возврат на склад (км)': legs.toWarehouseKm,
        'Время в пути (мин)': r.roadDurationMin ?? r.durationMinutes ?? '',
        'Вес (кг)': Math.round(weight),
        'Загрузка веса (%)': maxW > 0 ? Math.round((peakLoad(rOrders).w / maxW) * 100) : 0,
        'Объем (м³)': Number(volume.toFixed(2)),
        'Загрузка объема (%)': maxV > 0 ? Math.round((peakLoad(rOrders).v / maxV) * 100) : 0,
        'Тип расчета': r.routingSource || (r.isRealRoad ? 'OSRM' : 'HAVERSINE'),
        'Обоснование / Район': r.description || r.whyThisRoute || ''
      };
    });
    const wsSummary = XLSX.utils.json_to_sheet(routesSummaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, "Сводка маршрутов");

    // 2. Детализация остановок по маршрутам в порядке объезда (включая возврат на склад)
    const exportData: any[] = [];
    routes.forEach(r => {
      const rOrders = r.orderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
      const legs = calculateRouteLegs(r, rOrders);
      const truckType = r.truckTypeId ? routingLimits.truckTypes?.find(t => t.id === r.truckTypeId) : null;

      rOrders.forEach((o, stopIdx) => {
        exportData.push({
          'Маршрут': r.name,
          'Порядок остановки': stopIdx + 1,
          'Номер заказа': o.orderNumber,
          'Магазин': o.customerName,
          'Код': o.code,
          'Тип остановки': o.stopType === 'pickup' ? 'Забор (перевозка)' : o.stopType === 'drop' ? 'Доставка (перевозка)' : 'Доставка со склада',
          'Перевозка: откуда / куда': o.stopType === 'pickup' ? `→ ${o.transferStoreName || o.transferStoreCode || ''}` : o.stopType === 'drop' ? `← ${o.transferStoreName || o.transferStoreCode || ''}` : '',
          'Груз перевозки (м³)': o.stopType === 'pickup' ? (o.transferVolume ?? 0) : '',
          'Часть заказа': o.splitPart ? `${o.splitPart}/${o.splitTotal}` : '',
          'Район / Регион': o.region,
          'Вес (кг)': o.weight,
          'Объем (м³)': o.volume,
          'Sətir': o.satir,
          'Время': o.timeSlot,
          'Дата отправки': o.shippingDate || '',
          'Тип склада': o.warehouseType || '',
          'Назначенный грузовик': truckType ? truckType.name : '',
          'Широта': o.lat,
          'Долгота': o.lng
        });
      });

      if (rOrders.length > 0) {
        exportData.push({
          'Маршрут': r.name,
          'Порядок остановки': `${rOrders.length + 1} (Возврат)`,
          'Номер заказа': 'СКЛАД',
          'Магазин': `Возврат на склад (${legs.returnLeg.fromName} → Склад: ${legs.toWarehouseKm} км, Итого круг: ${legs.totalRoundTripKm} км)`,
          'Код': 'DEPOT',
          'Район / Регион': 'Склад (Баку)',
          'Вес (кг)': 0,
          'Объем (м³)': 0,
          'Sətir': 0,
          'Время': '',
          'Дата отправки': '',
          'Тип склада': '',
          'Назначенный грузовик': truckType ? truckType.name : '',
          'Широта': WAREHOUSE_LOCATION.lat,
          'Долгота': WAREHOUSE_LOCATION.lng
        });
      }
    });

    // Добавляем оставшиеся заказы не в маршруте, если есть
    const unroutedOrders = orders.filter(o => !routes.some(r => r.orderIds.includes(o.id)));
    unroutedOrders.forEach(o => {
      exportData.push({
        'Маршрут': 'Не распределен',
        'Порядок остановки': '',
        'Номер заказа': o.orderNumber,
        'Магазин': o.customerName,
        'Код': o.code,
        'Тип остановки': o.stopType === 'pickup' ? 'Забор (перевозка)' : o.stopType === 'drop' ? 'Доставка (перевозка)' : 'Доставка со склада',
        'Перевозка: откуда / куда': o.stopType === 'pickup' ? `→ ${o.transferStoreName || o.transferStoreCode || ''}` : o.stopType === 'drop' ? `← ${o.transferStoreName || o.transferStoreCode || ''}` : '',
        'Груз перевозки (м³)': o.stopType === 'pickup' ? (o.transferVolume ?? 0) : '',
          'Часть заказа': o.splitPart ? `${o.splitPart}/${o.splitTotal}` : '',
        'Район / Регион': o.region,
        'Вес (кг)': o.weight,
        'Объем (м³)': o.volume,
        'Sətir': o.satir,
        'Время': o.timeSlot,
        'Дата отправки': o.shippingDate || '',
        'Тип склада': o.warehouseType || '',
        'Назначенный грузовик': '',
        'Широта': o.lat,
        'Долгота': o.lng
      });
    });

    const wsStops = XLSX.utils.json_to_sheet(exportData);
    XLSX.utils.book_append_sheet(wb, wsStops, "Точки и остановки");

    // Other versions (если есть сохраненные версии)
    // Excel sheet names: max 31 chars, unique, without : \ / ? * [ ]
    const usedSheetNames = new Set(wb.SheetNames.map(n => n.toLowerCase()));
    const makeSheetName = (raw: string) => {
      const base = (raw || 'Сценарий').replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Сценарий';
      let name = base;
      for (let i = 2; usedSheetNames.has(name.toLowerCase()); i++) {
        const suffix = ` (${i})`;
        name = base.slice(0, 31 - suffix.length) + suffix;
      }
      usedSheetNames.add(name.toLowerCase());
      return name;
    };
    (routeVersions || []).forEach(v => {
      const vData = (v.orders || []).map(o => {
        const route = (v.routes || []).find(r => r.id === o.routeId);
        const truckType = route?.truckTypeId ? routingLimits.truckTypes?.find(t => t.id === route.truckTypeId) : null;
        return {
          'Маршрут': route ? route.name : '',
          'Номер заказа': o.orderNumber,
          'Магазин': o.customerName,
          'Код': o.code,
          'Вес (кг)': o.weight,
          'Объем (м³)': o.volume,
          'Регион': o.region,
          'Время': o.timeSlot,
          'Дата отправки': o.shippingDate || '',
          'Назначенный грузовик': truckType ? truckType.name : '',
          'Широта': o.lat,
          'Долгота': o.lng
        };
      });
      const vWs = XLSX.utils.json_to_sheet(vData);
      XLSX.utils.book_append_sheet(wb, vWs, makeSheetName(v.name));
    });

    XLSX.writeFile(wb, "routes_export.xlsx");
    say(t('msExported', { file: 'routes_export.xlsx' }));
  };

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    // the bar of the phone above the app takes the colour of the header
    const card = getComputedStyle(document.documentElement).getPropertyValue('--color-card').trim();
    if (card) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', card);
  }, [isDarkMode, design]);

  const stores = useMemo(() => {
    const storeMap = new Map<string, Store>();
    (orders || []).forEach(order => {
      const existing = storeMap.get(order.customerName);
      const normDate = normalizeDateStr(order.shippingDate);
      if (existing) {
        existing.orders.push(order);
        existing.totalWeight += order.weight;
        existing.totalVolume += order.volume;
        existing.totalSatir += order.satir;
        existing.orderCount += 1;
        if (!existing.warehouseType && order.warehouseType) {
          existing.warehouseType = order.warehouseType;
        }
        if (order.warehouseType) {
          if (!existing.warehouseTypes) existing.warehouseTypes = [];
          if (!existing.warehouseTypes.includes(order.warehouseType)) {
            existing.warehouseTypes.push(order.warehouseType);
          }
        }
        existing.days = Array.from(new Set([...existing.days, ...order.days])).sort((a, b) => a - b);
        if (!existing.timeSlots.includes(order.timeSlot)) {
          existing.timeSlots.push(order.timeSlot);
        }
        if (normDate && !existing.shippingDates.includes(normDate)) {
          existing.shippingDates.push(normDate);
        }
      } else {
        storeMap.set(order.customerName, {
          name: order.customerName,
          orders: [order],
          totalWeight: order.weight,
          totalVolume: order.volume,
          totalSatir: order.satir,
          orderCount: 1,
          region: order.region,
          days: order.days,
          timeSlots: [order.timeSlot],
          shippingDates: normDate ? [normDate] : [],
          warehouseType: order.warehouseType,
          warehouseTypes: order.warehouseType ? [order.warehouseType] : [],
          lat: order.lat,
          lng: order.lng
        });
      }
    });
    return Array.from(storeMap.values());
  }, [orders]);

  // Order-level filter matching for full consistency across left list, map, stats, and selection
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch = 
          order.customerName.toLowerCase().includes(q) || 
          order.code.toLowerCase().includes(q) ||
          (order.orderNumber && order.orderNumber.toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }

      // Days filter: MUST match ALL selected days (AND logic)
      if (selectedDays.length > 0) {
        const matchesDay = selectedDays.every(d => order.days.includes(d));
        if (!matchesDay) return false;
      }

      // Region filter: match ANY selected region
      if (selectedRegions.length > 0) {
        if (!selectedRegions.includes(order.region)) return false;
      }

      // Time filter: match ANY selected time slot
      if (selectedTimes.length > 0) {
        if (!selectedTimes.includes(order.timeSlot)) return false;
      }

      // Status filter: match ANY selected status
      if (selectedStatuses.length > 0) {
        if (!selectedStatuses.includes(order.status)) return false;
      }

      // Truck type filter: match ANY selected truck type
      if (selectedTruckTypes.length > 0) {
        if (!order.allowedTruckType || !selectedTruckTypes.includes(order.allowedTruckType)) return false;
      }

      // Shipping Date filter: match ANY selected shipping date
      if (selectedShippingDates.length > 0) {
        const normDate = normalizeDateStr(order.shippingDate);
        const matchesShippingDate = selectedShippingDates.some(d => normalizeDateStr(d) === normDate);
        if (!matchesShippingDate) return false;
      }

      // Warehouse type filter: match ANY selected warehouse type
      if (selectedWarehouseTypes.length > 0) {
        const wType = order.warehouseType || 'Не указан';
        if (!selectedWarehouseTypes.includes(wType)) return false;
      }

      return true;
    });
  }, [orders, searchQuery, selectedDays, selectedRegions, selectedTimes, selectedStatuses, selectedTruckTypes, selectedShippingDates, selectedWarehouseTypes]);

  // Aggregated filtered stores containing ONLY matching orders
  const filteredStores = useMemo(() => {
    const storeMap = new Map<string, Store>();
    (filteredOrders || []).forEach(order => {
      const existing = storeMap.get(order.customerName);
      const normDate = normalizeDateStr(order.shippingDate);
      if (existing) {
        existing.orders.push(order);
        existing.totalWeight += order.weight;
        existing.totalVolume += order.volume;
        existing.totalSatir += order.satir;
        existing.orderCount += 1;
        if (!existing.warehouseType && order.warehouseType) {
          existing.warehouseType = order.warehouseType;
        }
        if (order.warehouseType) {
          if (!existing.warehouseTypes) existing.warehouseTypes = [];
          if (!existing.warehouseTypes.includes(order.warehouseType)) {
            existing.warehouseTypes.push(order.warehouseType);
          }
        }
        existing.days = Array.from(new Set([...existing.days, ...order.days])).sort((a, b) => a - b);
        if (!existing.timeSlots.includes(order.timeSlot)) {
          existing.timeSlots.push(order.timeSlot);
        }
        if (normDate && !existing.shippingDates.includes(normDate)) {
          existing.shippingDates.push(normDate);
        }
      } else {
        storeMap.set(order.customerName, {
          name: order.customerName,
          orders: [order],
          totalWeight: order.weight,
          totalVolume: order.volume,
          totalSatir: order.satir,
          orderCount: 1,
          region: order.region,
          days: order.days,
          timeSlots: [order.timeSlot],
          shippingDates: normDate ? [normDate] : [],
          warehouseType: order.warehouseType,
          warehouseTypes: order.warehouseType ? [order.warehouseType] : [],
          lat: order.lat,
          lng: order.lng
        });
      }
    });

    let result = Array.from(storeMap.values());

    if (rangeValues.min || rangeValues.max) {
      result = result.filter(store => {
        const val = rangeType === 'volume' ? store.totalVolume : rangeType === 'weight' ? store.totalWeight : store.totalSatir;
        return (!rangeValues.min || val >= Number(rangeValues.min)) &&
               (!rangeValues.max || val <= Number(rangeValues.max));
      });
    }

    return result;
  }, [filteredOrders, rangeType, rangeValues]);

  const stats = useMemo(() => {
    // Top panel stats don't react to filters
    const totalWeight = orders.reduce((sum, o) => sum + o.weight, 0);
    const totalVolume = orders.reduce((sum, o) => sum + o.volume, 0);
    const totalSatir = orders.reduce((sum, o) => sum + o.satir, 0);
    
    const inRouteOrders = orders.filter(o => o.status === 'in-route');
    const inRouteWeight = inRouteOrders.reduce((sum, o) => sum + o.weight, 0);
    const inRouteVolume = inRouteOrders.reduce((sum, o) => sum + o.volume, 0);
    const inRouteSatir = inRouteOrders.reduce((sum, o) => sum + o.satir, 0);

    const totalDistance = routes.reduce((sum, r) => sum + r.distance, 0);

    return {
      total: { orders: orders.length, customers: stores.length, weight: totalWeight, volume: totalVolume, satir: totalSatir },
      inRoute: { orders: inRouteOrders.length, customers: new Set(inRouteOrders.map(o => o.customerName)).size, weight: inRouteWeight, volume: inRouteVolume, satir: inRouteSatir, routeCount: routes.length, distance: totalDistance },
      notInRoute: { orders: orders.length - inRouteOrders.length, customers: new Set(orders.filter(o => o.status !== 'in-route').map(o => o.customerName)).size, weight: totalWeight - inRouteWeight, volume: totalVolume - inRouteVolume, satir: totalSatir - inRouteSatir }
    };
  }, [orders, stores, routes]);

  const filteredStats = useMemo(() => {
    const weight = filteredStores.reduce((sum, s) => sum + s.totalWeight, 0);
    const volume = filteredStores.reduce((sum, s) => sum + s.totalVolume, 0);
    const satir = filteredStores.reduce((sum, s) => sum + s.totalSatir, 0);
    const ordersCount = filteredStores.reduce((sum, s) => sum + s.orderCount, 0);
    return { weight, volume, satir, ordersCount, customers: filteredStores.length };
  }, [filteredStores]);

  const filteredWarehouseStats = useMemo(() => {
    const countsMap = new Map<string, { count: number; volume: number; weight: number }>();
    (filteredOrders || []).forEach(o => {
      const wt = o.warehouseType || 'Не указан';
      const existing = countsMap.get(wt) || { count: 0, volume: 0, weight: 0 };
      existing.count += 1;
      existing.volume += o.volume;
      existing.weight += o.weight;
      countsMap.set(wt, existing);
    });
    const breakdown = Array.from(countsMap.entries()).map(([name, data]) => ({
      name,
      ordersCount: data.count,
      volume: data.volume,
      weight: data.weight
    }));
    return {
      breakdown,
      uniqueCount: countsMap.size
    };
  }, [filteredOrders]);

  const planValidationResult = useMemo(() => {
    return validateRoutePlan(routes, orders, routingLimits);
  }, [routes, orders, routingLimits]);

  const handleAddStreet = () => {
    if (!newStreetName) return;
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    setStreetHighlights([...streetHighlights, { id: Date.now().toString(), name: newStreetName, color: randomColor }]);
    setNewStreetName('');
  };

  const handleCreateRoute = (explicitOrderIds?: string[]) => {
    // Explicit ids are passed by callers that cannot wait for a selection state update (e.g. streets panel)
    const orderMapById = new Map(orders.map(o => [o.id, o]));
    const idsForRoute = Array.from(new Set(Array.isArray(explicitOrderIds) ? explicitOrderIds : selectedOrderIds))
      .filter(id => orderMapById.has(id));
    if (idsForRoute.length === 0) return;
    const idSet = new Set(idsForRoute);
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const routeOrders = idsForRoute.map(id => orderMapById.get(id)!);
    const newRouteId = Date.now().toString();

    // Calculate initial straight line distance
    let dist = 0;
    let prevLat = WAREHOUSE_LOCATION.lat;
    let prevLng = WAREHOUSE_LOCATION.lng;
    routeOrders.forEach(o => {
      if (o.lat && o.lng) {
        dist += calculateDistance(prevLat, prevLng, o.lat, o.lng);
        prevLat = o.lat;
        prevLng = o.lng;
      }
    });
    if (routeOrders.length > 0) {
      dist += calculateDistance(prevLat, prevLng, WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng);
    }
    dist = Math.round(dist * 10) / 10;

    const newRoute: Route = {
      id: newRouteId,
      name: t('routeDefaultName', { n: routes.length + 1 }),
      color: randomColor,
      orderIds: [...idsForRoute],
      isVisible: true,
      distance: dist,
      isRealRoad: false
    };

    // Orders can belong to only one route: detach them from their previous routes
    const affectedRoutes = prevRoutes.filter(r => r.orderIds.some(id => idSet.has(id)));
    const nextRoutes = [
      ...prevRoutes
        .map(r => affectedRoutes.includes(r) ? { ...r, orderIds: r.orderIds.filter(id => !idSet.has(id)) } : r)
        .filter(r => r.orderIds.length > 0),
      newRoute
    ];
    const nextOrders = prevOrders.map(o => idSet.has(o.id) ? { ...o, status: 'in-route' as const, routeId: newRoute.id } : o);
    setRoutes(nextRoutes);
    setOrders(nextOrders);
    setSelectedOrderIds([]);
    affectedRoutes.forEach(r => {
      const remainingIds = r.orderIds.filter(id => !idSet.has(id));
      if (remainingIds.length > 0) recalculateRouteRoundTrip(r.id, remainingIds);
    });

    routeHistoryService.recordChange({
      action: t('hsRouteCreated'),
      actionType: 'route_created',
      description: t('hsRouteOrders', { name: newRoute.name, n: idsForRoute.length }),
      routesBefore: prevRoutes,
      routesAfter: nextRoutes,
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRouteCreated', { name: newRoute.name, n: idsForRoute.length }), 'undo');

    // Async fetch OSRM navigation path & real road distance (Warehouse -> Stores -> Warehouse)
    const points = [
      WAREHOUSE_LOCATION,
      ...routeOrders.map(o => ({ lat: o.lat, lng: o.lng })),
      WAREHOUSE_LOCATION
    ];
    getRouteNavDetails(points).then(nav => {
      setRoutes(prev => prev.map(r => r.id === newRouteId ? applyNavDetailsToRoute(r, routeOrders, nav) : r));
    }).catch(() => {});
  };

  const handleBulkSelectAll = (orderIds: string[]) => {
    setSelectedOrderIds(orderIds);
  };

  const handleBulkClearSelection = () => {
    setSelectedOrderIds([]);
  };

  const handleBulkDeleteOrders = (orderIds: string[]) => {
    if (orderIds.length === 0) return;
    const count = orderIds.length;
    const deleteSet = new Set(orderIds);
    const affectedRoutes = routes.filter(r => r.orderIds.some(id => deleteSet.has(id)));
    applyStep({
      title: t('hsOrdersDeleted'), type: 'order_removed', about: t('hsOrdersN', { n: count }),
      orders: orders.filter(o => !deleteSet.has(o.id)),
      routes: routes.map(r => (affectedRoutes.includes(r) ? { ...r, orderIds: r.orderIds.filter(id => !deleteSet.has(id)) } : r)).filter(r => r.orderIds.length > 0),
      message: t('msDeletedOrders', { n: count })
    });
    setSelectedOrderIds(prev => prev.filter(id => !deleteSet.has(id)));

    affectedRoutes.forEach(r => {
      const remainingIds = r.orderIds.filter(id => !deleteSet.has(id));
      if (remainingIds.length > 0) {
        recalculateRouteRoundTrip(r.id, remainingIds);
      }
    });
  };

  const handleBulkAssignRegion = (orderIds: string[], newRegion: string) => {
    if (orderIds.length === 0 || !newRegion) return;
    applyStep({
      title: t('hsRegion'), type: 'batch_action', about: `${newRegion}. ${t('hsOrdersN', { n: orderIds.length })}`,
      orders: orders.map(o => (orderIds.includes(o.id) ? { ...o, region: newRegion } : o)),
      message: t('msRegionSet', { name: newRegion, n: orderIds.length })
    });
  };

  const handleBulkAssignRoute = (orderIds: string[], targetRouteId: string) => {
    if (orderIds.length === 0 || !targetRouteId) return;
    const targetRoute = routes.find(r => r.id === targetRouteId);
    if (!targetRoute) return;

    const prevRoutes = [...routes];
    const prevOrders = [...orders];

    const mergedOrderIds = Array.from(new Set([...targetRoute.orderIds, ...orderIds]));
    const orderMap = new Map(orders.map(o => [o.id, o]));
    const routeOrders = mergedOrderIds.map(id => orderMap.get(id)).filter((o): o is Order => Boolean(o));
    const straightKm = calculateStraightRouteDistance(routeOrders);

    // Orders can belong to only one route: detach them from any other route first
    const moveSet = new Set(orderIds);
    const otherAffectedRoutes = routes.filter(r => r.id !== targetRouteId && r.orderIds.some(id => moveSet.has(id)));
    const nextRoutes = routes
      .map(r => {
        if (r.id === targetRouteId) {
          return { ...r, orderIds: mergedOrderIds, distance: straightKm, straightDistanceKm: straightKm };
        }
        return otherAffectedRoutes.includes(r) ? { ...r, orderIds: r.orderIds.filter(id => !moveSet.has(id)) } : r;
      })
      .filter(r => r.id === targetRouteId || r.orderIds.length > 0);
    const nextOrders = orders.map(o => moveSet.has(o.id) ? { ...o, status: 'in-route' as const, routeId: targetRouteId } : o);

    setRoutes(nextRoutes);
    setOrders(nextOrders);
    setSelectedOrderIds([]);
    otherAffectedRoutes.forEach(r => {
      const remainingIds = r.orderIds.filter(id => !moveSet.has(id));
      if (remainingIds.length > 0) recalculateRouteRoundTrip(r.id, remainingIds);
    });

    routeHistoryService.recordChange({
      action: t('hsAddedToRoute'),
      actionType: 'order_added',
      description: t('hsRouteOrders', { name: targetRoute.name, n: orderIds.length }),
      routesBefore: prevRoutes,
      routesAfter: nextRoutes,
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msAddedTo', { n: orderIds.length, name: targetRoute.name }), 'undo');

    const points = [
      WAREHOUSE_LOCATION,
      ...routeOrders.map(o => ({ lat: o.lat, lng: o.lng })),
      WAREHOUSE_LOCATION
    ];
    getRouteNavDetails(points).then(nav => {
      setRoutes(prev => prev.map(r => r.id === targetRouteId ? applyNavDetailsToRoute(r, routeOrders, nav) : r));
    }).catch(() => {});
  };

  const handleBulkRemoveFromRoute = (orderIds: string[]) => {
    if (orderIds.length === 0) return;
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    const removeSet = new Set(orderIds);
    const affectedRoutes = routes.filter(r => r.orderIds.some(id => removeSet.has(id)));

    const nextRoutes = routes.map(r => ({
      ...r,
      orderIds: r.orderIds.filter(id => !removeSet.has(id))
    })).filter(r => r.orderIds.length > 0);

    const nextOrders = orders.map(o => removeSet.has(o.id) ? { ...o, status: 'not-in-route' as const, routeId: undefined } : o);

    setRoutes(nextRoutes);
    setOrders(nextOrders);

    affectedRoutes.forEach(r => {
      const remainingIds = r.orderIds.filter(id => !removeSet.has(id));
      if (remainingIds.length > 0) {
        recalculateRouteRoundTrip(r.id, remainingIds);
      }
    });

    routeHistoryService.recordChange({
      action: t('hsRemovedFromRoute'),
      actionType: 'order_removed',
      description: t('hsOrdersN', { n: orderIds.length }),
      routesBefore: prevRoutes,
      routesAfter: nextRoutes,
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRemovedFromRoute', { n: orderIds.length }), 'undo');
  };

  const handleBulkChangeShippingDate = (orderIds: string[], newDate: string) => {
    if (orderIds.length === 0) return;
    const normDate = normalizeDateStr(newDate) || newDate;
    applyStep({
      title: t('hsDate'), type: 'batch_action', about: `${normDate}. ${t('hsOrdersN', { n: orderIds.length })}`,
      orders: orders.map(o => (orderIds.includes(o.id) ? { ...o, shippingDate: normDate } : o)),
      message: t('msDateSet', { n: orderIds.length })
    });
  };

  const handleBulkChangeTimeSlot = (orderIds: string[], newTimeSlot: string) => {
    if (orderIds.length === 0 || !newTimeSlot) return;
    applyStep({
      title: t('hsTime'), type: 'batch_action', about: `${newTimeSlot}. ${t('hsOrdersN', { n: orderIds.length })}`,
      orders: orders.map(o => (orderIds.includes(o.id) ? { ...o, timeSlot: newTimeSlot } : o)),
      message: t('msTimeSet', { n: orderIds.length })
    });
  };

  const toggleDateGroupCollapse = (date: string) => {
    setCollapsedDateGroups(prev => ({
      ...prev,
      [date]: !prev[date]
    }));
  };

  const handleCreateRouteForDateOrders = (orderList: Order[], dateTitle: string) => {
    if (orderList.length === 0) return;
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const orderIds = orderList.map(o => o.id);
    const newRouteId = Date.now().toString();
    const dist = calculateStraightRouteDistance(orderList);

    const newRoute: Route = {
      id: newRouteId,
      name: t('routeDefaultName', { n: `(${dateTitle})` }),
      color: randomColor,
      orderIds: [...orderIds],
      isVisible: true,
      distance: dist,
      straightDistanceKm: dist,
      isRealRoad: false
    };

    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    const nextRoutes = [...routes, newRoute];
    const nextOrders = orders.map(o => orderIds.includes(o.id) ? { ...o, status: 'in-route' as const, routeId: newRoute.id } : o);

    setRoutes(nextRoutes);
    setOrders(nextOrders);

    routeHistoryService.recordChange({
      action: t('hsRouteCreated'),
      actionType: 'route_created',
      description: t('hsRouteOrders', { name: newRoute.name, n: orderList.length }),
      routesBefore: prevRoutes,
      routesAfter: nextRoutes,
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRouteForDate', { d: dateTitle, n: orderList.length }), 'undo');

    const points = [
      WAREHOUSE_LOCATION,
      ...orderList.map(o => ({ lat: o.lat, lng: o.lng })),
      WAREHOUSE_LOCATION
    ];
    getRouteNavDetails(points).then(nav => {
      setRoutes(prev => prev.map(r => r.id === newRouteId ? applyNavDetailsToRoute(r, orderList, nav) : r));
    }).catch(() => {});
  };

  const handleToggleDateRoutesVisibility = (dateRoutes: Route[]) => {
    if (dateRoutes.length === 0) return;
    const allVisible = dateRoutes.every(r => r.isVisible);
    const targetState = !allVisible;
    const dateRouteIds = new Set(dateRoutes.map(r => r.id));
    setRoutes(prev => prev.map(r => dateRouteIds.has(r.id) ? { ...r, isVisible: targetState } : r));
  };

  const handleExportRoutesToPdf = async () => {
    if (routes.length === 0) {
      say(t('msNoRoutesPdf'), 'bad');
      return;
    }
    const success = await exportRoutesToPdf({
      routes,
      orders,
      truckTypes: routingLimits.truckTypes,
      title: 'Отчет по маршрутам доставки'
    });
    if (success) {
      say(t('msPdfReady'));
    }
  };

  const handleExportDateRoutesToPdf = async (group: any) => {
    const success = await exportRoutesToPdf({
      routes: group.routes,
      orders,
      truckTypes: routingLimits.truckTypes,
      title: `Отчет по маршрутам на ${group.date}`
    });
    if (success) {
      say(t('msPdfReady'));
    }
  };

  const handleClearCreatedRoutes = () => {
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    const nextRoutes = routes.filter(r => r.isImported);
    // Keep assignments only for orders that still belong to a remaining (imported) route
    const keptOrderRoute = new Map<string, string>();
    nextRoutes.forEach(r => r.orderIds.forEach(id => keptOrderRoute.set(id, r.id)));
    const nextOrders = orders.map(o => keptOrderRoute.has(o.id)
      ? { ...o, status: 'in-route' as const, routeId: keptOrderRoute.get(o.id) }
      : { ...o, status: 'not-in-route' as const, routeId: undefined });
    setRoutes(nextRoutes);
    setOrders(nextOrders);
    routeHistoryService.recordChange({
      action: t('hsCreatedCleared'),
      actionType: 'route_deleted',
      description: t('hsRoutesN', { n: prevRoutes.length - nextRoutes.length }),
      routesBefore: prevRoutes,
      routesAfter: nextRoutes,
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRoutesDeleted', { n: prevRoutes.length - nextRoutes.length }), 'undo');
  };

  const handleDeleteRoute = (routeId: string) => {
    const targetRoute = routes.find(r => r.id === routeId);
    const nextRoutes = routes.filter(r => r.id !== routeId);
    const nextOrders = orders.map(o => o.routeId === routeId ? { ...o, status: 'not-in-route' as const, routeId: undefined } : o);
    setRoutes(nextRoutes);
    setOrders(nextOrders);
    if (selectedRouteId === routeId) setSelectedRouteId(null);
    routeHistoryService.recordChange({
      action: t('hsRouteDeleted'),
      actionType: 'route_deleted',
      description: targetRoute?.name || routeId,
      routesBefore: routes,
      routesAfter: nextRoutes,
      ordersBefore: orders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRouteDeleted', { name: targetRoute?.name || routeId }), 'undo');
  };

  const handleClearAllRoutes = () => {
    if (routes.length === 0) return;
    const prevRoutes = [...routes];
    const prevOrders = [...orders];
    const nextOrders = orders.map(o => ({ ...o, status: 'not-in-route' as const, routeId: undefined }));
    setRoutes([]);
    setOrders(nextOrders);
    setSelectedRouteId(null);
    routeHistoryService.recordChange({
      action: t('hsAllCleared'),
      actionType: 'route_deleted',
      description: t('hsRoutesN', { n: prevRoutes.length }),
      routesBefore: prevRoutes,
      routesAfter: [],
      ordersBefore: prevOrders,
      ordersAfter: nextOrders,
      source: 'manual'
    });
    say(t('msRoutesDeleted', { n: prevRoutes.length }), 'undo');
  };

  const dateGroupedRoutes = useMemo(() => {
    const dateSet = new Set<string>();
    (orders || []).forEach(o => {
      const norm = normalizeDateStr(o.shippingDate);
      if (norm) {
        dateSet.add(norm);
      }
    });

    const hasUndatedOrders = orders.some(o => !normalizeDateStr(o.shippingDate));
    const sortedDates = Array.from(dateSet).sort((a, b) => {
      const dateA = parseOrderDate(a);
      const dateB = parseOrderDate(b);
      if (dateA && dateB) return dateA.getTime() - dateB.getTime();
      return a.localeCompare(b);
    });
    if ((hasUndatedOrders || sortedDates.length === 0) && !sortedDates.includes('Без даты')) {
      sortedDates.push('Без даты');
    }
    const cleanSortedDates = Array.from(new Set(sortedDates));

    return cleanSortedDates.map(date => {
      const isUndated = date === 'Без даты';
      const ordersForDate = orders.filter(o => {
        const norm = normalizeDateStr(o.shippingDate);
        return isUndated ? !norm : norm === date;
      });
      const dateOrderIds = new Set(ordersForDate.map(o => o.id));
      
      const routesForDate = routes.filter(r => r.orderIds.some(id => dateOrderIds.has(id)));
      const unassignedOrders = ordersForDate.filter(o => o.status === 'not-in-route');
      const assignedOrders = ordersForDate.filter(o => o.status === 'in-route');
      
      const totalWeight = ordersForDate.reduce((sum, o) => sum + o.weight, 0);
      const totalVolume = ordersForDate.reduce((sum, o) => sum + o.volume, 0);
      const unassignedWeight = unassignedOrders.reduce((sum, o) => sum + o.weight, 0);
      const unassignedVolume = unassignedOrders.reduce((sum, o) => sum + o.volume, 0);
      const totalDistance = routesForDate.reduce((sum, r) => sum + (r.distance || 0), 0);
      const customerCount = new Set(ordersForDate.map(o => o.customerName)).size;

      return {
        date,
        orders: ordersForDate,
        routes: routesForDate,
        unassignedOrders,
        assignedOrders,
        totalWeight,
        totalVolume,
        unassignedWeight,
        unassignedVolume,
        totalDistance,
        customerCount
      };
    }).filter(group => group.orders.length > 0 || group.routes.length > 0);
  }, [orders, routes]);

  // --- Route viewer: summary list, one route in focus over the map, summary table ---
  const [routeListFilter, setRouteListFilter] = useState<RouteListFilter>('all');
  const [routeListSort, setRouteListSort] = useState<RouteListSort>('num');
  const [showRouteSummaryTable, setShowRouteSummaryTable] = useState(false);
  // «Ведомость»: routes on a time line (default) or the map with the side panel
  const [yolView, setYolView] = useState<'time' | 'map'>(() => {
    try { return localStorage.getItem('yol_view') === 'map' ? 'map' : 'time'; } catch { return 'time'; }
  });
  useEffect(() => { try { localStorage.setItem('yol_view', yolView); } catch { /* private mode */ } }, [yolView]);
  // departure from the depot: the user sets it; stop times are estimated from it
  const [departureText, setDepartureText] = useState(() => {
    try { return localStorage.getItem('yol_departure') || '07:00'; } catch { return '07:00'; }
  });
  useEffect(() => { try { localStorage.setItem('yol_departure', departureText); } catch { /* private mode */ } }, [departureText]);
  const departureMin = parseClock(departureText, 7 * 60);
  /** open window with route sheets: `ids` empty = every route */
  const [sheets, setSheets] = useState<{ ids?: string[]; only?: string; first?: 'driver' | 'depot' } | null>(null);
  const timeView = design === 'vedomost' && yolView === 'time';
  const routeInsights = useMemo(() => buildRouteInsights(routes, orders, routingLimits), [routes, orders, routingLimits]);
  const routeListBase = useMemo(() => {
    if (selectedRouteDateFilter === 'all') return routeInsights;
    const group = dateGroupedRoutes.find(g => g.date === selectedRouteDateFilter);
    if (!group) return routeInsights;
    const ids = new Set(group.routes.map(r => r.id));
    return routeInsights.filter(i => ids.has(i.route.id));
  }, [routeInsights, selectedRouteDateFilter, dateGroupedRoutes]);
  const routeListItems = useMemo(() => orderInsights(routeListBase, routeListFilter, routeListSort), [routeListBase, routeListFilter, routeListSort]);
  const focusedInsight = selectedRouteId ? routeInsights.find(i => i.route.id === selectedRouteId) || null : null;
  const focusedPosition = focusedInsight ? routeListItems.findIndex(i => i.route.id === focusedInsight.route.id) + 1 : 0;
  // «Каспий»: the whole plan in a few numbers at the top of the side panel
  const planSummary = useMemo(() => {
    const unroutedNames: string[] = [];
    for (const o of orders) {
      if (o.status === 'in-route') continue;
      if (!unroutedNames.includes(o.customerName)) unroutedNames.push(o.customerName);
      if (unroutedNames.length >= 3) break;
    }
    return {
      routes: routes.length,
      km: routeInsights.reduce((sum, i) => sum + i.km, 0),
      ordersInRoute: stats.inRoute.orders,
      ordersTotal: stats.total.orders,
      volume: stats.inRoute.volume,
      totalMin: routeInsights.reduce((sum, i) => sum + i.totalMin, 0),
      unrouted: stats.notInRoute.orders,
      unroutedNames,
    };
  }, [orders, routes.length, routeInsights, stats]);

  const stepFocusedRoute = (delta: number) => {
    if (routeListItems.length === 0) return;
    const pos = routeListItems.findIndex(i => i.route.id === selectedRouteId);
    const next = pos < 0 ? 0 : (pos + delta + routeListItems.length) % routeListItems.length;
    const id = routeListItems[next].route.id;
    setHoveredRouteId(null);
    setSelectedRouteId(id);
    document.getElementById(`rv-row-${id}`)?.scrollIntoView({ block: 'nearest' });
  };

  // ←/→ switch the route in focus (not while typing or inside a dialog)
  const stepRef = useRef(stepFocusedRoute);
  stepRef.current = stepFocusedRoute;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || el.closest('[role="dialog"]'))) return;
      if (!timeView && leftPanelTab !== 'routes' && !selectedRouteId) return;
      e.preventDefault();
      stepRef.current(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leftPanelTab, selectedRouteId, timeView]);


  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const selectedStats = useMemo(() => {
    const selected = orders.filter(o => selectedOrderIds.includes(o.id));
    return {
      count: selected.length,
      weight: selected.reduce((sum, o) => sum + o.weight, 0),
      volume: selected.reduce((sum, o) => sum + o.volume, 0)
    };
  }, [selectedOrderIds, orders]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isResizingLeft) {
        // the panel starts after the module rail («Каспий») or a 16px margin («Ночная смена»)
        const offset = design === 'magistral' ? 84 : design === 'caspian' ? 76 : design === 'night' ? 16 : 0;
        const newWidth = Math.max(260, Math.min(650, e.clientX - offset));
        setLeftWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizingLeft(false);
    };

    if (isResizingLeft) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingLeft, design]);

  // Route sheets (print, WhatsApp): opened from «Gün», Yol, the phone view and the quick search
  const closeSheets = useCallback(() => setSheets(null), []);
  const sheetRoutes = useMemo(() => {
    if (!sheets) return [];
    const ids = sheets.ids ? new Set(sheets.ids) : null;
    return routes.filter(r => r.orderIds.length > 0 && (!ids || ids.has(r.id)));
  }, [sheets, routes]);
  const sheetsWindow = sheets && (
    <ModuleBoundary onClose={closeSheets}><React.Suspense fallback={null}>
      <DriverSheets routes={sheetRoutes} orders={orders} limits={routingLimits} departure={departureMin} only={sheets.only} first={sheets.first} onUpdateRoute={handleUpdateRoute} onClose={closeSheets} />
    </React.Suspense></ModuleBoundary>
  );

  // Quick search (Ctrl+K or «/»): pages, trucks, stores and every action of the app
  const [quickOpen, setQuickOpen] = useState(false);
  const [directoryCard, setDirectoryCard] = useState<string | null>(null);
  const quickFile = useRef<HTMLInputElement>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('day');
  // the search window is fetched ahead: the first letters typed after Ctrl+K are not lost
  useEffect(() => { const id = setTimeout(() => { void import('./search/QuickSearch'); }, 1500); return () => clearTimeout(id); }, []);
  const openQuick = useCallback(() => setQuickOpen(true), []);
  const closeQuick = useCallback(() => setQuickOpen(false), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
      // by the key, not the letter: works in every keyboard layout
      const combo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK';
      const slash = e.code === 'Slash' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      if (!combo && !slash) return;
      e.preventDefault();
      if (!document.querySelector('[role="dialog"][aria-modal="true"]')) setQuickOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const phone = viewFormat === 'mobile';
  const showUnroutedOnMap = () => { setYolView('map'); setSelectedStatuses(['not-in-route']); setLeftPanelTab('stores'); setIsLeftCollapsed(false); };
  const openTruck = (routeId: string, minute?: number) => {
    if (phone) setMobileTab('day'); else setCurrentPage('home');
    if (minute !== undefined) dayClock.hold(minute);
    setSelectedRouteId(routeId);
  };
  const openLooseStore = (name: string) => {
    if (phone) setMobileTab('map'); else { setCurrentPage('routing'); setYolView('map'); }
    const store = stores.find(x => x.name === name);
    if (store) setFocusedStore({ ...store, focusTrigger: Date.now() });
  };
  const quickActions = (): SearchAction[] => {
    const out: SearchAction[] = [];
    const page = (id: string, title: string, icon: SearchAction['icon'], run: () => void, first = false, words = '') => out.push({ id: `p:${id}`, kind: 'page', title, icon, run, first, words });
    const act = (id: string, title: string, icon: SearchAction['icon'], run: () => void, first = false, words = '') => out.push({ id: `a:${id}`, kind: 'action', title, icon, run, first, words });
    const look = (id: string, title: string, icon: SearchAction['icon'], run: () => void, words = '') => out.push({ id: `v:${id}`, kind: 'look', title, icon, run, words });
    // the windows of the planner live on Gün and Yol
    const inYol = (run: () => void) => () => { if (!phone && currentPage !== 'routing' && currentPage !== 'home') setCurrentPage('routing'); run(); };
    const has = routes.length > 0;

    if (phone) {
      page('home', t('pageDay'), Truck, () => setMobileTab('day'), true, 'gun день day карта машины');
      page('map', t('mobileNavMap'), MapIcon, () => setMobileTab('map'), true, 'xerite harita map');
      page('routes', t('mobileNavRoutes'), ListOrdered, () => setMobileTab('routes'), true, 'marsrut rota routes');
      page('orders', t('mobileNavOrders'), Package, () => setMobileTab('orders'), true, 'sifaris siparis orders');
      page('dispatch', t('mobileNavDispatch'), Sliders, () => setMobileTab('dispatch'), true);
    } else {
      page('home', t('pageDay'), Truck, () => setCurrentPage('home'), true, 'gun день сегодня главная day today home карта машины');
      page('routing', t('pageRouting'), Navigation, () => setCurrentPage('routing'), true, 'yol маршруты дорога routes marşrut rota');
      page('rota', t('pageRota'), Users, () => setCurrentPage('rota'), true, 'ritm дни отгрузки sevkiyat günləri rhythm');
      page('forecast', t('pageForecast'), TrendingUp, () => setCurrentPage('forecast'), true, 'proqnoz прогноз tahmin forecast');
      page('stores', t('pageStores'), MapPin, () => setCurrentPage('stores'), true, 'справочник адреса soraqça rehber directory stores');
      const ritm = (tab: string) => () => {
        try { localStorage.setItem('rota_tab', tab); } catch { /* storage unavailable */ }
        setCurrentPage('rota');
        window.dispatchEvent(new CustomEvent('ritm-open-tab', { detail: tab }));
      };
      ([['analytics', BarChart2], ['kanban', LayoutDashboard], ['map', MapIcon], ['rules', CheckSquare], ['scenarios', Layers], ['report', FileSpreadsheet]] as const)
        .forEach(([tab, icon]) => page(`ritm-${tab}`, t(`qaRitm_${tab}`), icon, ritm(tab)));
    }

    if (orders.length > 0) act('build', has ? t('planRebuild') : t('planBuild'), Play, inYol(() => { void handleRunRouting(); }), true, 'маршрутизация рассчитать оптимизация hesabla optimize');
    act('import', t('qaImport'), Upload, inYol(() => quickFile.current?.click()), true, 'импорт файл import excel xlsx yüklə');
    if (has) {
      act('sheets', t('daySheets'), FileText, () => setSheets({}), true, 'печать водитель whatsapp qr çap sürücü yazdır driver print');
      act('loading', t('shLoadTitle'), Printer, () => setSheets({ first: 'depot' }), false, 'склад погрузка лист anbar yükləmə depo loading depot');
      act('export', t('btnExportRoutes'), Download, handleExportData, false, 'экспорт excel маршруты export');
      act('validate', t('qaValidate'), ShieldCheck, inYol(() => setIsValidationModalOpen(true)), false, 'аудит ошибки нарушения yoxlama audit check');
      act('whatif', t('qaWhatIf'), ArrowLeftRight, inYol(() => setIsWhatIfOpen(true)), false, 'сценарий что если сравнить варианты what if compare scenario nə olarsa müqayisə ya olursa karşılaştır');
    }
    if (orders.some(o => o.status !== 'in-route')) act('loose', t('qaLoose'), PackageX, () => { if (phone) setMobileTab('orders'); else { setCurrentPage('routing'); showUnroutedOnMap(); } }, false, 'без маршрута нераспределенные unassigned');
    act('router', t('qaRouter'), Sliders, inYol(() => setIsRouterModalOpen(true)), false, 'лимиты машины алгоритм метод параметры маршрутизации настройки maşın limit üsul ayar truck algorithm method settings araç yöntem');
    act('constraints', t('qaConstraints'), Settings, inYol(() => setIsConstraintsOpen(true)), false, 'ограничения и фиксация вместе раздельно закрепить constraints rules together apart lock birlikdə ayrı bərkit birlikte kilit');
    act('transfer', t('transferAddTitle'), ArrowLeftRight, inYol(() => setShowAddTransfer(true)), false, 'перевозка перемещение daşıma transfer');
    act('template', t('qaTemplate'), FileSpreadsheet, handleExportTemplate, false, 'образец şablon template');
    act('undo', t('qaUndo'), RotateCcw, inYol(handleUndo), false, 'назад вернуть geri undo');
    ([['gun', 'Gün'], ['yol', 'Yol'], ['ritm', 'Ritm'], ['proqnoz', 'Proqnoz'], ['magazalar', 'Mağazalar']] as const)
      .forEach(([m, name]) => act(`guide-${m}`, t('qaGuide', { m: name }), BookOpen, () => setGuideModule(m), false, 'təlimat помощь guide help'));
    act('help', t('btnHelp'), HelpCircle, () => setIsHelpOpen(true), false, 'помощь kömək yardım help');

    look('theme', isDarkMode ? t('qaLight') : t('qaDark'), isDarkMode ? Sun : Moon, () => setIsDarkMode(!isDarkMode), 'тема ночь день theme');
    DESIGNS.filter(d => d !== design).forEach(d => look(`design-${d}`, t('qaDesign', { d: t(`design_${d}`) }), Palette, () => pickDesign(d), 'вид оформление görünüş look'));
    SUPPORTED_LANGUAGES.filter(l => l.code !== language).forEach(l => look(`lang-${l.code}`, t('qaLang', { l: l.nativeName }), Languages, () => setLanguage(l.code), `${l.code} язык dil language`));
    look('format', phone ? t('qaDesktop') : t('qaPhone'), phone ? Monitor : Smartphone, () => handleSetViewFormat(phone ? 'desktop' : 'mobile'), 'mobile android desktop');
    return out;
  };
  const quickWindow = (
    <>
      <input ref={quickFile} type="file" className="hidden" accept=".xlsx, .xls" onChange={handleImportExcel} tabIndex={-1} aria-hidden="true" />
      {quickOpen && (
        <ModuleBoundary onClose={closeQuick}><React.Suspense fallback={null}>
          <QuickSearch
            orders={orders} routes={routes} limits={routingLimits} departure={departureMin} actions={quickActions()}
            onTruck={openTruck} onLoose={openLooseStore} onCard={phone ? undefined : key => { setDirectoryCard(key); setCurrentPage('stores'); }} onClose={closeQuick}
          />
        </React.Suspense></ModuleBoundary>
      )}
    </>
  );
  const dayPage = (
    <DayPage
      phone={phone}
      orders={orders}
      routes={routes}
      limits={routingLimits}
      isDark={isDarkMode}
      departureText={departureText}
      onDepartureText={setDepartureText}
      selectedRouteId={selectedRouteId}
      onSelectRoute={setSelectedRouteId}
      isRouting={isRouting}
      routingProgress={routingProgress}
      onCancelRouting={cancelRouting}
      onBuild={dayOrders => { void handleRunRouting({ dayOrders }); }}
      onRouterSettings={() => setIsRouterModalOpen(true)}
      onImport={handleImportExcel}
      onTemplate={handleExportTemplate}
      onUpdateRoute={handleUpdateRoute}
      onApplyChange={handleApplyPlanChange}
      onUndo={handleUndo}
      onOpenYol={id => { if (phone) { setMobileTab('map'); if (id) setSelectedRouteId(id); return; } setCurrentPage('routing'); if (id) { setSelectedRouteId(id); setLeftPanelTab('routes'); setIsLeftCollapsed(false); } }}
      onShowUnrouted={() => { if (phone) setMobileTab('orders'); else { setCurrentPage('routing'); showUnroutedOnMap(); } }}
      onOpenRitm={() => setCurrentPage('rota')}
      onOpenForecast={() => setCurrentPage('forecast')}
      onOpenStores={phone ? undefined : () => setCurrentPage('stores')}
      onSheets={(ids, only) => setSheets({ ids, only })}
    />
  );
  const toastView = (className: string) => (
    <Toast
      message={toast}
      className={className}
      onClose={() => setToast(null)}
      onUndo={step => { if (routeHistoryService.getHistory()[0]?.id === step) handleUndo(); else setToast(null); }}
    />
  );
  /** «the new plan is cheaper by…» after a calculation, with the way back to the previous plan */
  const resultWindow = (
    <OptimizationDiffModal
      isOpen={!!optimizationDiffEntry}
      entry={optimizationDiffEntry}
      limits={routingLimits}
      routes={routes}
      measuring={isCalculatingGeometry || isRedrawing}
      onSeeDay={() => { if (phone) setMobileTab('day'); else setCurrentPage('home'); }}
      onClose={() => setOptimizationDiffEntry(null)}
      onRollback={(r, o) => {
        setRoutes(r);
        setOrders(o);
        setOptimizationDiffEntry(null);
        say(t('msPlanRestored'));
      }}
    />
  );
  const lookBack = (before: LookBefore) => { setDesign(before.design); setIsDarkMode(before.dark); };

  // Mobile Android View Branch
  if (viewFormat === 'mobile') {
    const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 768;
    const mobileContent = (
      <AndroidMobileLayout
        activeTab={mobileTab}
        onTab={setMobileTab}
        daySlot={<React.Suspense fallback={null}>{dayPage}</React.Suspense>}
        onQuickSearch={openQuick}
        cloudSlot={<CloudSyncButton cloud={cloud} variant="mobile" details={cloudDetails} />}
        barriers={barriers}
        orders={orders}
        filteredOrders={filteredOrders}
        filteredStores={filteredStores}
        routes={routes}
        insights={routeListBase}
        selectedOrderIds={selectedOrderIds}
        onToggleOrder={handleToggleOrder}
        selectedRouteId={selectedRouteId}
        onSelectRoute={setSelectedRouteId}
        onOpenTruck={openTruck}
        onSheets={ids => setSheets({ ids })}
        hoveredRouteId={hoveredRouteId}
        onHoverRoute={setHoveredRouteId}
        focusedStore={focusedStore}
        onClearSelection={() => {
          setSelectedOrderIds([]);
          setFocusedStore(null);
          setSelectedRouteId(null);
        }}
        onSelectStore={(store) => setFocusedStore(store)}
        onCreateRoute={handleCreateRoute}
        isRouting={isRouting}
        routingProgress={routingProgress}
        onCancelRouting={cancelRouting}
        onOpenRouterModal={() => setIsRouterModalOpen(true)}
        onOpenHelpModal={() => setGuideModule('yol')}
        onOpenAuditModal={() => setIsValidationModalOpen(true)}
        onImportExcel={handleImportExcel}
        onExportTemplate={handleExportTemplate}
        onAddTransfer={() => setShowAddTransfer(true)}
        onUndo={handleUndo}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
        onPickDesign={pickDesign}
        onSwitchToDesktop={() => handleSetViewFormat('desktop')}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedShippingDates={selectedShippingDates || []}
        allShippingDates={allOrderShippingDates || []}
        onSelectShippingDate={handleQuickDateSelect}
        zones={zones || []}
        streetHighlights={streetHighlights || []}
        onUpdateZonePolygon={(id, polygon) => {
          setZones(prev => prev.map(z => z.id === id ? { ...z, polygon } : z));
        }}
        storeMarkerLabelMode={storeMarkerLabelMode}
        showAllRouteLines={showAllRouteLines}
        onToggleAllRouteLines={() => setShowAllRouteLines(!showAllRouteLines)}
      />
    );

    return (
      <div className="w-full h-[100dvh] overflow-hidden flex flex-col bg-background text-foreground">
        {isSmallScreen || !showDeviceFrame ? (
          <div className="w-full h-full flex-1 overflow-hidden flex flex-col">
            {mobileContent}
          </div>
        ) : (
          <AndroidDeviceFrame
            onSwitchToDesktop={() => handleSetViewFormat('desktop')}
            showDeviceFrame={showDeviceFrame}
            onToggleDeviceFrame={handleToggleDeviceFrame}
          >
            {mobileContent}
          </AndroidDeviceFrame>
        )}
        <DirectoryConflictHost />
        {sheetsWindow}
        {quickWindow}
        {resultWindow}
        {toastView('bottom-[88px]')}
        <LookCard onBack={lookBack} className="left-3 right-3 bottom-20 !w-auto" />

        {/* Global Modals for Mobile */}
        <HelpModal 
          isOpen={isHelpOpen} 
          onClose={() => setIsHelpOpen(false)} 
        />
        <RouterModal
          isOpen={isRouterModalOpen}
          onClose={() => setIsRouterModalOpen(false)}
          routingLimits={routingLimits}
          setRoutingLimits={setRoutingLimits}
          selectedAlgorithm={selectedAlgorithm}
          setSelectedAlgorithm={setSelectedAlgorithm}
          isRouting={isRouting}
          onRunRouting={handleRunRouting}
          hasFilteredStores={filteredStores.length > 0}
          onOpenWhatIf={() => setIsWhatIfOpen(true)}
          onOpenConstraints={() => setIsConstraintsOpen(true)}
        />
        <WhatIfModal
          isOpen={isWhatIfOpen}
          onClose={() => setIsWhatIfOpen(false)}
          currentRoutes={routes}
          orders={orders}
          limits={routingLimits}
          onApplyScenario={handleApplyWhatIfScenario}
        />
        <ConstraintsModal
          isOpen={isConstraintsOpen}
          onClose={() => setIsConstraintsOpen(false)}
          limits={routingLimits}
          setLimits={setRoutingLimits}
          orders={orders}
          routes={routes}
        />
        <RouteValidationModal
          isOpen={isValidationModalOpen}
          onClose={() => setIsValidationModalOpen(false)}
          planResult={planValidationResult}
          routes={routes}
          orders={orders}
          truckTypes={routingLimits.truckTypes}
          onSelectRoute={(routeId) => {
            setSelectedRouteId(routeId);
            setIsValidationModalOpen(false);
          }}
        />
        <AddTransferModal show={showAddTransfer} onClose={() => setShowAddTransfer(false)} orders={orders} directory={storeDirectory} onAdd={handleAddTransfer} />
      <ModuleGuideModal module={guideModule} onChangeModule={setGuideModule} onClose={() => setGuideModule(null)} />
        <ExcelMappingModal
          show={excelMapping.show}
          data={excelMapping.data}
          headers={excelMapping.headers}
          mapping={excelMapping.mapping}
          requiredFields={REQUIRED_FIELDS}
          onClose={() => setExcelMapping({ show: false, data: [], headers: [], mapping: {} })}
          onUpdateMapping={(key, val) => {
            setExcelMapping(prev => ({
              ...prev,
              mapping: { ...prev.mapping, [key]: val }
            }));
          }}
          onProcessImport={(data, mapping) => processImportedData(data, mapping)}
        />
      </div>
    );
  }

  const activeFilters = (rangeValues.min ? 1 : 0) + (rangeValues.max ? 1 : 0) + selectedDays.length + selectedRegions.length + selectedTimes.length
    + selectedStatuses.length + selectedTruckTypes.length + selectedShippingDates.length + selectedWarehouseTypes.length;
  const railModules = [
    { page: 'home', icon: Truck, label: t('pageDay') },
    { page: 'routing', icon: Navigation, label: t('pageRouting') },
    { page: 'rota', icon: Users, label: t('pageRota') },
    { page: 'forecast', icon: TrendingUp, label: t('pageForecast') },
    { page: 'stores', icon: MapPin, label: t('pageStores') },
  ] as const;
  const sign = design === 'magistral';
  const railTool = sign
    ? 'w-[74px] py-1.5 rounded-lg flex flex-col items-center gap-1 text-[11.5px] leading-none font-semibold text-nav-muted hover:bg-white/15 hover:text-white cursor-pointer transition-colors'
    : 'w-[60px] py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10.5px] font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors';
  const barBtn = 'h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[13px] font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors disabled:opacity-40 disabled:pointer-events-none';
  const navTool = 'h-8 px-2 inline-flex items-center gap-1.5 rounded-md text-[12.5px] text-nav-muted hover:text-nav-foreground hover:bg-white/10 cursor-pointer transition-colors';
  const headBtn = 'h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[13px] font-semibold hover:bg-muted cursor-pointer transition-colors disabled:opacity-40 disabled:pointer-events-none';
  const quickButton = (className: string, iconSize: number, labelClass: string) => (
    <button type="button" className={className} onClick={openQuick} title={`${t('qsTitle')} (Ctrl+K)`} aria-label={t('qsTitle')} aria-keyshortcuts="Control+K" id="btn-quick-search">
      <Search size={iconSize} /><span className={labelClass}>{t('qsButton')}</span>
    </button>
  );
  const unroutedNames = Array.from(new Set(orders.filter(o => o.status !== 'in-route').map(o => o.customerName))).slice(0, 5);

  const yolHead = (
    <div className="shrink-0 border-b bg-card px-5 py-3 flex flex-wrap items-center gap-x-7 gap-y-3 z-[1100] relative">
      <div className="min-w-0 mr-auto">
        <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight">{t('rvRoutes')}</h1>
        <div className="flex flex-wrap items-center gap-2 mt-2 text-[12.5px]">
          <span className="inline-flex rounded-lg border overflow-hidden" role="group" aria-label={t('tlView')}>
            {([['time', Clock, t('tlViewTime')], ['map', MapPin, t('tlViewMap')]] as const).map(([v, Icon, label]) => (
              <button key={v} type="button" aria-pressed={yolView === v} onClick={() => setYolView(v)}
                className={cn('h-8 px-2.5 inline-flex items-center gap-1.5 font-semibold border-r last:border-r-0 cursor-pointer', yolView === v ? 'bg-foreground text-background' : 'bg-card hover:bg-muted')}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </span>
          <label className="h-8 pl-2.5 pr-1 inline-flex items-center gap-1.5 rounded-lg border bg-card text-muted-foreground" title={t('tlDepartureHint')}>
            {t('tlDeparture')}
            <input type="time" value={departureText} onChange={e => e.target.value && setDepartureText(e.target.value)}
              className="h-7 px-1 rounded-md bg-transparent text-foreground font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('tlDeparture')} />
          </label>
        </div>
      </div>

      <div className="flex items-end gap-6">
        {[
          { v: String(routes.length), l: t('rvRoutes') },
          { v: String(Math.round(routeInsights.reduce((sum, i) => sum + i.km, 0))), l: t('unitKm') },
          { v: `${stats.inRoute.orders}/${stats.total.orders}`, l: t('tlOrdersOnRoutes') },
          { v: formatDec1(stats.inRoute.volume), l: t('tlM3OnRoutes') },
        ].map(f => (
          <div key={f.l}>
            <div className="font-display text-[24px] font-semibold leading-none tabular-nums tracking-tight">{f.v}</div>
            <div className="text-[11.5px] text-muted-foreground mt-1.5">{f.l}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <button type="button" onClick={handleUndo} className={cn(headBtn, 'w-9 px-0 justify-center')} title={t('btnUndo')} aria-label={t('btnUndo')}><RotateCcw size={15} /></button>
        <label className={headBtn} title={t('btnImportExcel')}>
          <Input type="file" className="hidden" onChange={handleImportExcel} accept=".xlsx, .xls" />
          <Upload size={15} /><span className="hidden 2xl:inline">{t('btnImportExcel')}</span>
        </label>
        <button type="button" className={cn(headBtn, 'w-9 px-0 justify-center')} onClick={handleExportTemplate} title={t('btnExportTemplate')} aria-label={t('btnExportTemplate')}><FileSpreadsheet size={15} /></button>
        <button type="button" className={cn(headBtn, 'w-9 px-0 justify-center')} onClick={() => setShowAddTransfer(true)} title={t('transferAddTitle')} aria-label={t('transferAddTitle')} id="btn-add-transfer"><ArrowLeftRight size={15} /></button>
        <button type="button" className={headBtn} onClick={() => setSheets({})} disabled={routes.length === 0} title={t('daySheets')} aria-label={t('daySheets')} id="btn-driver-sheets"><Printer size={15} /><span className="hidden 2xl:inline">{t('daySheets')}</span></button>
        <button type="button" className={headBtn} onClick={handleExportData} disabled={routes.length === 0} title={t('btnExportRoutesHint')}>
          <Download size={15} /><span className="hidden 2xl:inline">{t('btnExportRoutes')}</span>
        </button>
        <button type="button" onClick={() => setIsRouterModalOpen(true)} title={t('btnRouter')}
          className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:bg-primary/90 cursor-pointer">
          <Sliders size={15} /><span className="hidden md:inline">{t('btnRouter')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className={cn("flex h-full h-[100dvh] w-full bg-background text-foreground overflow-hidden font-sans relative", hasRail(design) ? 'flex-row' : 'flex-col')}>
      {design === 'classic' && (
        <>
      {/* Top Panel */}
      <motion.header 
        animate={{ height: isTopCollapsed ? 0 : 'auto', opacity: isTopCollapsed ? 0 : 1 }}
        className={cn(
          "flex items-center justify-between px-3 sm:px-4 py-1.5 border-b bg-card z-[2000] min-h-[50px] relative gap-2 shrink-0",
          isTopCollapsed && "min-h-0 py-0 border-none overflow-hidden"
        )}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 mr-1 sm:mr-2">
            <Button 
              variant={currentPage === 'home' ? 'primary' : 'ghost'} 
              size="sm" 
              onClick={() => setCurrentPage('home')}
              className="px-2.5 sm:px-3 h-8 gap-1.5 text-xs font-semibold"
            >
              <Truck size={14} />
              <span className="hidden sm:inline">{t('pageDay')}</span>
            </Button>
            <Button 
              variant={currentPage === 'routing' ? 'primary' : 'ghost'} 
              size="sm" 
              onClick={() => setCurrentPage('routing')}
              className="px-2.5 sm:px-3 h-8 gap-1.5 text-xs font-semibold"
            >
              <Navigation size={14} /> 
              <span>{t('pageRouting')}</span>
            </Button>
            <Button 
              variant={currentPage === 'rota' ? 'primary' : 'ghost'} 
              size="sm" 
              onClick={() => setCurrentPage('rota')}
              className="px-2.5 sm:px-3 h-8 gap-1.5 text-xs font-semibold"
            >
              <Users size={14} /> 
              <span className="hidden md:inline">{t('pageRota')}</span>
            </Button>
            <Button 
              variant={currentPage === 'forecast' ? 'primary' : 'ghost'} 
              size="sm" 
              onClick={() => setCurrentPage('forecast')}
              className="px-2.5 sm:px-3 h-8 gap-1.5 text-xs font-semibold"
            >
              <TrendingUp size={14} /> 
              <span className="hidden md:inline">{t('pageForecast')}</span>
            </Button>
            <Button 
              variant={currentPage === 'stores' ? 'primary' : 'ghost'} 
              size="sm" 
              onClick={() => setCurrentPage('stores')}
              className="px-2.5 sm:px-3 h-8 gap-1.5 text-xs font-semibold"
            >
              <MapPin size={14} /> 
              <span className="hidden md:inline">{t('pageStores')}</span>
            </Button>
          </div>
          {currentPage === 'routing' && (
            <div className="flex items-center gap-1 sm:gap-1.5">
              <Button 
                variant="primary" 
                size="icon" 
                className="h-8 w-8 shadow-xs cursor-pointer"
                onClick={() => setIsRouterModalOpen(true)}
                title={t('btnRouter')}
              >
                <Sliders size={15} /> 
              </Button>
              <label className="cursor-pointer" title={t('btnImportExcel')}>
                <Input type="file" className="hidden" onChange={handleImportExcel} accept=".xlsx, .xls" />
                <Button variant="outline" size="icon" className="h-8 w-8 pointer-events-none shadow-xs hover:border-primary">
                  <Upload size={15} /> 
                </Button>
              </label>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleExportTemplate} title={t('btnExportTemplate')}>
                <FileSpreadsheet size={15} />
              </Button>
              <Button variant="outline" size="icon" className="h-8 w-8 shadow-xs hover:border-primary cursor-pointer" onClick={() => setShowAddTransfer(true)} title={t('transferAddTitle')} id="btn-add-transfer">
                <ArrowLeftRight size={15} />
              </Button>
              <Button variant="outline" size="icon" className="h-8 w-8 shadow-xs hover:border-primary cursor-pointer" onClick={() => setSheets({})} disabled={routes.length === 0} title={t('daySheets')} id="btn-driver-sheets">
                <Printer size={15} />
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className={cn(
                  "h-8 px-2 sm:px-2.5 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs",
                  routes.length === 0 ? "opacity-50 pointer-events-none text-muted-foreground" : "hover:border-emerald-500 hover:text-emerald-600 text-foreground border-emerald-500/30 bg-emerald-500/5"
                )} 
                onClick={handleExportData} 
                title={t('btnExportRoutesHint')}
                disabled={routes.length === 0}
              >
                <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span className="hidden xl:inline">{t('btnExportRoutes')}</span>
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 xl:gap-3 shrink min-w-0 justify-end">
          {/* Quick Undo & Autosave icon buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            {quickButton('h-8 px-2 inline-flex items-center gap-1.5 rounded-lg border border-input bg-background/90 text-xs font-semibold hover:border-primary shadow-xs cursor-pointer', 14, currentPage === 'routing' ? 'hidden 2xl:inline' : 'hidden md:inline')}
            <Button
              variant="outline"
              size="icon"
              onClick={handleUndo}
              className="h-8 w-8 cursor-pointer shadow-xs hover:border-primary"
              title={t('btnUndo')}
            >
              <RotateCcw size={14} className="text-primary" />
            </Button>

            <div 
              className="h-8 w-8 flex items-center justify-center rounded-lg border border-input bg-card/60 relative cursor-default shadow-xs"
              title={isAutosaving ? t('saving') : (lastAutosaveTime ? t('autosavedAt', { time: lastAutosaveTime }) : t('autosave30s'))}
            >
              <Save size={15} className={cn("transition-colors", isAutosaving ? "text-amber-500 animate-pulse" : "text-emerald-500")} />
              <span className={cn("absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ring-1 ring-card", isAutosaving ? "bg-amber-500 animate-ping" : "bg-emerald-500")} />
            </div>

            <CloudSyncButton cloud={cloud} details={cloudDetails} />
          </div>

          {currentPage === 'routing' && (
          <div className="hidden 2xl:flex items-center gap-4 shrink min-w-0">
            <StatBlock label={t('statTotal')} data={stats.total} color="text-muted-foreground" rangeType={rangeType} />
            <StatBlock label={t('statInRoute')} data={stats.inRoute} color="text-green-500" isRoute rangeType={rangeType} />
            <StatBlock label={t('statNotInRoute')} data={stats.notInRoute} color="text-orange-500" rangeType={rangeType} />
          </div>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Switch to Android Mobile View (Icon button) */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleSetViewFormat('mobile')}
              className="h-8 w-8 hover:border-primary shadow-xs cursor-pointer"
              title={t('viewFormatMobile')}
            >
              <Smartphone size={15} className="text-primary" />
            </Button>
            <LanguageSelector />
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2 gap-1.5 text-xs font-semibold cursor-pointer"
              onClick={() => setGuideModule(PAGE_GUIDE[currentPage])}
              title="Təlimat (Azərbaycan dilində)"
              id="btn-module-guide"
            >
              <BookOpen size={15} />
              <span className="hidden lg:inline">Təlimat</span>
            </Button>
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8"
              onClick={() => setIsHelpOpen(true)}
              title={t('btnHelp')}
            >
              <HelpCircle size={17} />
            </Button>
            <DesignPicker
              onPick={pickDesign}
              triggerClassName="h-8 px-2 inline-flex items-center gap-1.5 rounded-lg border border-input bg-background/90 text-xs font-semibold hover:bg-accent hover:text-accent-foreground shadow-xs cursor-pointer"
              labelClassName="hidden lg:inline"
            />
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8"
              onClick={() => setIsDarkMode(!isDarkMode)}
              title={isDarkMode ? t('btnLightMode') : t('btnDarkMode')}
            >
              {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
            </Button>
          </div>
        </div>
      </motion.header>

      {/* Toggle Button Top */}
      <Button
        variant="outline"
        size="icon"
        className={cn(
          "absolute left-1/2 -translate-x-1/2 z-[100] h-4 w-12 rounded-t-none border-t-0 shadow-sm transition-all bg-card hover:bg-accent",
          isTopCollapsed ? "top-0" : "top-[50px]"
        )}
        onClick={() => setIsTopCollapsed(!isTopCollapsed)}
      >
        {isTopCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
      </Button>
        </>
      )}

      {design === 'night' && (
        <>
      {/* Top bars «Ночная смена»: two floating panels. On the map page they float over the map. */}
      <motion.header
        initial={false}
        animate={{ height: isTopCollapsed ? 0 : 'auto', opacity: isTopCollapsed ? 0 : 1 }}
        className={cn(
          "z-[2000] flex items-start justify-between gap-3 px-4 pointer-events-none shrink-0",
          currentPage === 'routing' ? "absolute inset-x-0 top-0 pt-3" : "relative pt-3 pb-3",
          isTopCollapsed && "overflow-hidden py-0 pt-0 pb-0"
        )}
      >
        {/* Left: logo (home), modules */}
        <div className="night-float pointer-events-auto flex items-center gap-1 p-1.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentPage('home')}
            title={t('homePage')}
            aria-label={t('homePage')}
            className={cn(
              "w-8 h-8 rounded-[9px] grid place-items-center bg-primary text-primary-foreground font-bold text-[15px] mr-1 cursor-pointer transition-shadow",
              currentPage === 'home' && "ring-2 ring-primary/40 ring-offset-2 ring-offset-card"
            )}
          >
            P
          </button>
          <nav className="flex items-center gap-0.5" aria-label={t('homePage')}>
            {([
              ['home', Truck, t('pageDay'), ''],
              ['routing', Navigation, t('pageRouting'), ''],
              ['rota', Users, t('pageRota'), 'hidden md:inline'],
              ['forecast', TrendingUp, t('pageForecast'), 'hidden md:inline'],
              ['stores', MapPin, t('pageStores'), 'hidden md:inline'],
            ] as const).map(([page, Icon, label, labelCls]) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                title={label}
                className={cn(
                  "h-8 px-2.5 xl:px-3 rounded-[9px] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors",
                  currentPage === page
                    ? "bg-[var(--night-amber-soft)] text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                )}
              >
                <Icon size={14} />
                <span className={labelCls}>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Right: module tools, save state, settings; the main action sits at the far right */}
        <div className="night-float pointer-events-auto flex items-center gap-1 p-1.5 min-w-0">
          {currentPage === 'routing' && (
            <>
              <label className="cursor-pointer" title={t('btnImportExcel')}>
                <Input type="file" className="hidden" onChange={handleImportExcel} accept=".xlsx, .xls" />
                <Button variant="ghost" size="icon" className="h-8 w-8 pointer-events-none">
                  <Upload size={15} />
                </Button>
              </label>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleExportTemplate} title={t('btnExportTemplate')}>
                <FileSpreadsheet size={15} />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" onClick={() => setShowAddTransfer(true)} title={t('transferAddTitle')} id="btn-add-transfer">
                <ArrowLeftRight size={15} />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" onClick={() => setSheets({})} disabled={routes.length === 0} title={t('daySheets')} id="btn-driver-sheets">
                <Printer size={15} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  "h-8 px-2 text-xs font-semibold gap-1.5 cursor-pointer",
                  routes.length === 0 && "opacity-50 pointer-events-none text-muted-foreground"
                )}
                onClick={handleExportData}
                title={t('btnExportRoutesHint')}
                disabled={routes.length === 0}
              >
                <Download size={15} />
                <span className="hidden 2xl:inline">{t('btnExportRoutes')}</span>
              </Button>
              <span className="w-px h-5 bg-border mx-1 shrink-0" aria-hidden="true" />
            </>
          )}

          {quickButton('h-8 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer', 15, 'hidden xl:inline')}
          <Button variant="ghost" size="icon" onClick={handleUndo} className="h-8 w-8 cursor-pointer" title={t('btnUndo')}>
            <RotateCcw size={14} />
          </Button>
          <div
            className="h-8 w-8 flex items-center justify-center rounded-md relative cursor-default"
            title={isAutosaving ? t('saving') : (lastAutosaveTime ? t('autosavedAt', { time: lastAutosaveTime }) : t('autosave30s'))}
          >
            <Save size={15} className={cn("transition-colors", isAutosaving ? "text-amber-500 animate-pulse" : "text-emerald-500")} />
            <span className={cn("absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ring-1 ring-card", isAutosaving ? "bg-amber-500 animate-ping" : "bg-emerald-500")} />
          </div>
          <CloudSyncButton cloud={cloud} details={cloudDetails} />

          <span className="w-px h-5 bg-border mx-1 shrink-0" aria-hidden="true" />

          <Button variant="ghost" size="icon" onClick={() => handleSetViewFormat('mobile')} className="h-8 w-8 cursor-pointer" title={t('viewFormatMobile')}>
            <Smartphone size={15} />
          </Button>
          <LanguageSelector />
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 gap-1.5 text-xs font-semibold cursor-pointer"
            onClick={() => setGuideModule(PAGE_GUIDE[currentPage])}
            title="Təlimat (Azərbaycan dilində)"
            id="btn-module-guide"
          >
            <BookOpen size={15} />
            <span className="hidden xl:inline">Təlimat</span>
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsHelpOpen(true)} title={t('btnHelp')}>
            <HelpCircle size={16} />
          </Button>
          <DesignPicker
            onPick={pickDesign}
            triggerClassName="h-8 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer"
            labelClassName="hidden xl:inline"
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setIsDarkMode(!isDarkMode)}
            title={isDarkMode ? t('btnLightMode') : t('btnDarkMode')}
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          </Button>

          {currentPage === 'routing' && (
            <Button
              variant="primary"
              size="sm"
              className="h-8 px-3 gap-1.5 text-xs font-semibold ml-1 cursor-pointer"
              onClick={() => setIsRouterModalOpen(true)}
              title={t('btnRouter')}
            >
              <Sliders size={14} />
              <span className="hidden lg:inline">{t('btnRouter')}</span>
            </Button>
          )}
        </div>
      </motion.header>

      {/* Show / hide the top bars */}
      <button
        type="button"
        className={cn(
          "absolute left-1/2 -translate-x-1/2 z-[2001] h-4 w-12 rounded-b-md border border-t-0 bg-card text-muted-foreground hover:text-foreground grid place-items-center shadow-sm cursor-pointer transition-all",
          isTopCollapsed ? "top-0" : "top-[58px]"
        )}
        onClick={() => setIsTopCollapsed(!isTopCollapsed)}
        title={isTopCollapsed ? t('rvExpand') : t('rvCollapse')}
        aria-label={isTopCollapsed ? t('rvExpand') : t('rvCollapse')}
      >
        {isTopCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
      </button>
        </>
      )}

      {hasRail(design) && (
      /* Module rail: search, the modules with names, then the tools that belong to the whole app. In «Магистраль» it is a blue road sign */
      <nav aria-label={t('railModules')} className={cn('shrink-0 flex flex-col items-center py-3 gap-1 z-[2100]', sign ? 'w-[84px] bg-nav text-nav-foreground' : 'w-[76px] border-r bg-card')}>
        <button
          type="button"
          onClick={() => setCurrentPage('home')}
          title={t('homePage')}
          aria-label={t('homePage')}
          className={sign
            ? 'w-14 h-14 mb-1 shrink-0 rounded-[10px] grid place-items-center text-white cursor-pointer hover:bg-white/15'
            : cn('w-10 h-10 mb-2 shrink-0 rounded-xl bg-primary text-primary-foreground grid place-items-center text-[17px] font-bold cursor-pointer', currentPage === 'home' && 'ring-2 ring-offset-2 ring-offset-card ring-primary/40')}
        >{sign ? <Logo size={42} /> : 'P'}</button>
        {quickButton(railTool, 18, 'max-w-full truncate px-0.5')}
        <span className={cn('w-10 h-px my-1 shrink-0', sign ? 'bg-white/30' : 'bg-border')} aria-hidden="true" />
        {railModules.map(({ page, icon: Icon, label }) => (
          <button
            key={page}
            type="button"
            onClick={() => setCurrentPage(page)}
            aria-current={currentPage === page ? 'page' : undefined}
            className={cn(railTool, 'py-2', sign && 'py-2.5 text-[12.5px]', currentPage === page && (sign ? 'bg-white text-[#0A4380] hover:bg-white hover:text-[#0A4380] font-bold' : 'bg-accent text-accent-foreground font-semibold'))}
          >
            <Icon size={sign ? 20 : 18} strokeWidth={sign ? 2.3 : 2} className={currentPage === page && !sign ? 'text-primary' : undefined} />
            <span className="max-w-full truncate px-0.5">{label}</span>
          </button>
        ))}
        <div className={cn('rail-tools mt-auto flex flex-col items-center gap-0.5', sign && 'rail-tools-sign')}>
          <CloudSyncButton cloud={cloud} details={cloudDetails} placement="side" />
          <button type="button" className={railTool} id="btn-module-guide" title="Təlimat (Azərbaycan dilində)" onClick={() => setGuideModule(PAGE_GUIDE[currentPage])}>
            <BookOpen size={17} /><span className="rail-name">Təlimat</span>
          </button>
          <button type="button" className={railTool} onClick={() => setIsHelpOpen(true)} title={t('btnHelp')} aria-label={t('btnHelp')}>
            <HelpCircle size={17} /><span className="rail-name max-w-full truncate px-0.5">{t('btnHelp')}</span>
          </button>
          <button type="button" className={railTool} onClick={() => handleSetViewFormat('mobile')} title={t('viewFormatMobile')} aria-label={t('viewFormatMobile')}>
            <Smartphone size={17} /><span className="rail-name">{t('railMobile')}</span>
          </button>
          <DesignPicker onPick={pickDesign} placement="side" triggerClassName={railTool} iconSize={17} labelClassName="rail-name max-w-full truncate px-0.5" />
          <button type="button" className={railTool} onClick={() => setIsDarkMode(!isDarkMode)} title={isDarkMode ? t('btnLightMode') : t('btnDarkMode')} aria-label={isDarkMode ? t('btnLightMode') : t('btnDarkMode')}>
            {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}<span className="rail-name">{t('railTheme')}</span>
          </button>
          <LanguageSelector placement="side" className={cn('mt-1', sign && '[&>button]:bg-transparent [&>button]:border-white/45 [&>button]:shadow-none [&>button:hover]:bg-white/15 [&>button>svg]:text-white')} />
        </div>
      </nav>
      )}

      {/* «Ведомость»: a dark strip with the name and the modules, like the head of a printed report */}
      {design === 'vedomost' && (
      <nav aria-label={t('railModules')} className="h-12 shrink-0 bg-nav text-nav-foreground flex items-center gap-1 pl-5 pr-3 z-[2100]">
        <button type="button" onClick={() => setCurrentPage('home')} title={t('homePage')}
          className="font-display text-[16px] font-semibold tracking-tight mr-5 whitespace-nowrap cursor-pointer text-white">PL-Opt</button>
        {railModules.map(({ page, icon: Icon, label }) => (
          <button key={page} type="button" onClick={() => setCurrentPage(page)} aria-current={currentPage === page ? 'page' : undefined}
            className={cn('relative h-12 px-3 inline-flex items-center gap-1.5 text-[13px] cursor-pointer transition-colors',
              currentPage === page ? 'text-white font-semibold' : 'text-nav-muted hover:text-nav-foreground')}>
            <Icon size={15} /> {label}
            {currentPage === page && <span className="absolute left-3 right-3 bottom-0 h-[3px] rounded-t bg-nav-active" />}
          </button>
        ))}
        <span className="ml-auto" />
        <span className="hidden lg:inline-flex items-center gap-1.5 px-2 text-[12px] text-nav-muted"
          title={isAutosaving ? t('saving') : (lastAutosaveTime ? t('autosavedAt', { time: lastAutosaveTime }) : t('autosave30s'))}>
          <Save size={13} className={isAutosaving ? 'text-warning animate-pulse' : undefined} /> {isAutosaving ? t('saving') : t('railSaved')}
        </span>
        {quickButton(navTool, 15, 'hidden lg:inline')}
        <span className="[&_button]:text-nav-muted [&_button:hover]:bg-white/10"><CloudSyncButton cloud={cloud} details={cloudDetails} variant="mobile" /></span>
        <button type="button" className={navTool} id="btn-module-guide" title="Təlimat (Azərbaycan dilində)"
          onClick={() => setGuideModule(PAGE_GUIDE[currentPage])}>
          <BookOpen size={15} /><span className="hidden xl:inline">Təlimat</span>
        </button>
        <button type="button" className={navTool} onClick={() => setIsHelpOpen(true)} title={t('btnHelp')} aria-label={t('btnHelp')}><HelpCircle size={15} /></button>
        <button type="button" className={navTool} onClick={() => handleSetViewFormat('mobile')} title={t('viewFormatMobile')} aria-label={t('viewFormatMobile')}><Smartphone size={15} /></button>
        <DesignPicker onPick={pickDesign} triggerClassName={navTool} labelClassName="hidden xl:inline" />
        <button type="button" className={navTool} onClick={() => setIsDarkMode(!isDarkMode)} title={isDarkMode ? t('btnLightMode') : t('btnDarkMode')} aria-label={isDarkMode ? t('btnLightMode') : t('btnDarkMode')}>
          {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <LanguageSelector className="ml-1 [&>button]:bg-transparent [&>button]:border-white/20 [&>button]:shadow-none [&>button:hover]:bg-white/10" />
      </nav>
      )}

      {/* the module area (next to the rail, under the top bar elsewhere) */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
      {hasRail(design) && (
        <>
      {currentPage === 'routing' && (
        <header className="h-14 shrink-0 border-b bg-card flex items-center gap-2 px-4 z-[2000] relative">
          <h1 className="text-[17px] font-bold leading-none mr-1">{t('pageRouting')}</h1>
          {(
            <>
              <span className="ml-auto" />
              <button type="button" onClick={handleUndo} className={cn(barBtn, 'w-9 px-0 justify-center')} title={t('btnUndo')} aria-label={t('btnUndo')}>
                <RotateCcw size={15} />
              </button>
              <div
                className="h-9 px-2 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground cursor-default"
                title={isAutosaving ? t('saving') : (lastAutosaveTime ? t('autosavedAt', { time: lastAutosaveTime }) : t('autosave30s'))}
              >
                <Save size={14} className={isAutosaving ? 'text-warning animate-pulse' : 'text-primary'} />
                <span className="hidden 2xl:inline">{isAutosaving ? t('saving') : t('railSaved')}</span>
              </div>
              <label className={cn(barBtn, 'relative')} title={t('btnImportExcel')}>
                <Input type="file" className="hidden" onChange={handleImportExcel} accept=".xlsx, .xls" />
                <Upload size={15} /><span className="hidden xl:inline">{t('btnImportExcel')}</span>
              </label>
              <button type="button" className={cn(barBtn, 'w-9 px-0 justify-center')} onClick={handleExportTemplate} title={t('btnExportTemplate')} aria-label={t('btnExportTemplate')}>
                <FileSpreadsheet size={15} />
              </button>
              <button type="button" className={cn(barBtn, 'w-9 px-0 justify-center')} onClick={() => setShowAddTransfer(true)} title={t('transferAddTitle')} aria-label={t('transferAddTitle')} id="btn-add-transfer">
                <ArrowLeftRight size={15} />
              </button>
              <button type="button" className={barBtn} onClick={() => setSheets({})} disabled={routes.length === 0} title={t('daySheets')} id="btn-driver-sheets">
                <Printer size={15} /><span className="hidden xl:inline">{t('daySheets')}</span>
              </button>
              <button type="button" className={barBtn} onClick={handleExportData} disabled={routes.length === 0}
                title={t('btnExportRoutesHint')}>
                <Download size={15} /><span className="hidden 2xl:inline">{t('btnExportRoutes')}</span>
              </button>
              <button type="button" onClick={() => setIsRouterModalOpen(true)} title={t('btnRouter')}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:bg-primary/90 cursor-pointer">
                <Sliders size={15} /><span className="hidden md:inline">{t('btnRouter')}</span>
              </button>
            </>
          )}
        </header>
      )}
        </>
      )}

      <div className="flex flex-1 overflow-hidden relative">
        <ModuleBoundary resetKey={currentPage}>
        {currentPage === 'home' && (
          <React.Suspense fallback={<div className="flex-1 grid place-items-center text-muted-foreground">…</div>}>
            {dayPage}
          </React.Suspense>
        )}

        {currentPage === 'stores' && <DirectoryPage openKey={directoryCard} onOpened={() => setDirectoryCard(null)} />}

        {currentPage === 'forecast' && (
          <React.Suspense fallback={<div className="flex-1 grid place-items-center text-muted-foreground">…</div>}>
            <ForecastPage onOpenRitm={() => setCurrentPage('rota')} />
          </React.Suspense>
        )}

        {currentPage === 'rota' && (
          <React.Suspense fallback={<div className="flex-1 grid place-items-center text-muted-foreground">…</div>}>
            <RotaModule />
          </React.Suspense>
        )}

        {currentPage === 'routing' && (
          /* «Ведомость» adds its own head and a time view; in the other designs these wrappers do not take part in the layout */
          <div className={design === 'vedomost' ? "flex-1 min-w-0 flex flex-col overflow-hidden" : "contents"}>
            {design === 'vedomost' && yolHead}
            <div className={design === 'vedomost' ? "flex flex-1 overflow-hidden relative" : "contents"}>
            {timeView && (
              <RouteTimeline
                items={routeListItems}
                departure={departureMin}
                selectedRouteId={selectedRouteId}
                lockedRouteIds={routingLimits.lockedRoutes || []}
                onSelect={setSelectedRouteId}
                onHover={setHoveredRouteId}
                unrouted={{ count: stats.notInRoute.orders, names: unroutedNames }}
                onShowUnrouted={showUnroutedOnMap}
                emptyAction={(
                  <div className="flex justify-center gap-2">
                    <button type="button" onClick={() => setIsRouterModalOpen(true)} className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold cursor-pointer"><Sliders size={15} /> {t('btnRouter')}</button>
                    <button type="button" onClick={() => setYolView('map')} className={headBtn}><MapPin size={15} /> {t('tlViewMap')}</button>
                  </div>
                )}
              />
            )}
            {/* Left Panel */}
        {!timeView && (
        <aside 
          className={design === 'night'
            ? cn(
                "absolute left-4 bottom-4 flex flex-col z-40 transition-[width,top] duration-300 ease-in-out",
                isTopCollapsed ? "top-4" : "top-[68px]",
                isLeftCollapsed ? "w-0" : "night-float"
              )
            : cn(
                "border-r bg-card flex flex-col z-40 relative transition-all duration-300 ease-in-out",
                isLeftCollapsed ? "w-0 border-none" : ""
              )}
          style={{ width: isLeftCollapsed ? 0 : leftWidth }}
        >
          {!isLeftCollapsed && (
            <div className={cn("p-3 space-y-3 flex flex-col h-full w-full overflow-hidden", design === 'night' && "rounded-[14px]")}>
              {hasRail(design) && (
                <div className={cn(sign ? 'pb-1' : 'px-1 pt-1 pb-3 border-b')}>
                  <PlanSummary
                    sign={sign}
                    data={planSummary}
                    isRouting={isRouting}
                    canRoute={filteredStores.length > 0}
                    onRun={() => { void handleRunRouting(); }}
                    onOpenParams={() => setIsRouterModalOpen(true)}
                    onShowUnrouted={() => { setSelectedStatuses(['not-in-route']); setLeftPanelTab('stores'); }}
                  />
                </div>
              )}
              {hasRail(design) ? (
                /* one row: the filter of the list, then the numbers and the filters as buttons */
                <div className="flex gap-1.5 shrink-0">
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                    <Input placeholder={t('searchPlaceholder')} className="pl-9" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                  </div>
                  <button type="button" id="toggle-stats-card-btn" onClick={() => setIsStatsCardOpen(prev => !prev)} aria-pressed={isStatsCardOpen}
                    title={isStatsCardOpen ? t('hideStats') : t('showStats')} aria-label={isStatsCardOpen ? t('hideStats') : t('showStats')}
                    className={cn('h-10 w-10 shrink-0 grid place-items-center rounded-lg border cursor-pointer transition-colors', isStatsCardOpen ? 'bg-accent text-accent-foreground border-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                    <BarChart2 size={17} />
                  </button>
                  <button type="button" id="toggle-filters-card-btn" onClick={() => setIsFiltersCardOpen(prev => !prev)} aria-pressed={isFiltersCardOpen}
                    title={isFiltersCardOpen ? t('hideFilters') : t('showFilters')} aria-label={isFiltersCardOpen ? t('hideFilters') : t('showFilters')}
                    className={cn('h-10 min-w-10 px-2 shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border cursor-pointer transition-colors text-[13px] font-bold tabular-nums', isFiltersCardOpen || activeFilters > 0 ? 'bg-accent text-accent-foreground border-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                    <Filter size={17} />{activeFilters > 0 && activeFilters}
                  </button>
                </div>
              ) : (
              <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input 
                  placeholder={t('searchPlaceholder')} 
                  className="pl-9" 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Toggle Buttons for Collapsible Sections (hidden by default) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  id="toggle-stats-card-btn"
                  onClick={() => setIsStatsCardOpen(prev => !prev)}
                  className={cn(
                    "flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                    isStatsCardOpen
                      ? "bg-primary/10 border-primary text-primary shadow-xs ring-1 ring-primary/30"
                      : "bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground border-border"
                  )}
                  title={isStatsCardOpen ? t('hideStats') : t('showStats')}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <BarChart2 size={13} className={isStatsCardOpen ? "text-primary" : "text-muted-foreground"} />
                    <span className="truncate">{t('toggleStats')}</span>
                  </div>
                  <ChevronDown size={13} className={cn("transition-transform duration-200 shrink-0", isStatsCardOpen && "rotate-180 text-primary")} />
                </button>

                <button
                  type="button"
                  id="toggle-filters-card-btn"
                  onClick={() => setIsFiltersCardOpen(prev => !prev)}
                  className={cn(
                    "flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                    isFiltersCardOpen || activeFilters > 0
                      ? "bg-primary/10 border-primary text-primary shadow-xs ring-1 ring-primary/30"
                      : "bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground border-border"
                  )}
                  title={isFiltersCardOpen ? t('hideFilters') : t('showFilters')}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <Filter size={13} className={isFiltersCardOpen || activeFilters > 0 ? "text-primary" : "text-muted-foreground"} />
                    <span className="truncate">{t('toggleFilters')}</span>
                    {activeFilters > 0 && (
                      <span className="px-1 py-0.2 text-[9px] font-bold rounded-full bg-primary text-primary-foreground">
                        {activeFilters}
                      </span>
                    )}
                  </div>
                  <ChevronDown size={13} className={cn("transition-transform duration-200 shrink-0", isFiltersCardOpen && "rotate-180 text-primary")} />
                </button>
              </div>
              </>
              )}

              {/* General Data Card (Collapsible, hidden by default) */}
              {isStatsCardOpen && (
                <Card className="p-3 space-y-3 text-[13px] animate-in fade-in-50 duration-200">
                  <h3 className="font-semibold">{t('toggleStats')}{(activeFilters > 0 || searchQuery) && <span className="font-normal text-muted-foreground">, {t('flFiltered')}</span>}</h3>
                  <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
                    <DataValue label={t('volume')} value={`${dayWords.num(filteredStats.volume, 1)} ${t('unitM3')}`} />
                    <DataValue label={t('weight')} value={`${dayWords.num(filteredStats.weight)} ${t('unitKg')}`} />
                    <DataValue label={t('satir')} value={dayWords.num(filteredStats.satir)} />
                    <DataValue label={t('flOrders')} value={dayWords.num(filteredStats.ordersCount)} />
                    <DataValue label={t('tabStores')} value={dayWords.num(filteredStats.customers)} />
                    <DataValue label={t('flRoad')} value={`${dayWords.num(routeInsights.reduce((sum, i) => sum + i.km, 0))} ${t('unitKm')}`} />
                  </dl>
                  {filteredWarehouseStats.breakdown.length > 0 && (
                    <div className="border-t pt-2 space-y-1">
                      {filteredWarehouseStats.breakdown.map((b, bIdx) => (
                        <div key={`wh-breakdown-${b.name || 'item'}-${bIdx}`} className="flex items-baseline justify-between gap-3">
                          <span className="truncate">{b.name === 'Не указан' ? t('filterNone') : b.name}</span>
                          <span className="text-muted-foreground tabular-nums whitespace-nowrap">{dayWords.count('dayOrders', b.ordersCount)}, {dayWords.num(b.volume, 1)} {t('unitM3')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {routes.length > 0 && (
                    <div className="border-t pt-2 flex items-baseline justify-between gap-3">
                      <span>{t('flRoadLines')}</span>
                      <span className="text-muted-foreground tabular-nums whitespace-nowrap">{t('flOf', { a: routes.filter(r => r.isRealRoad).length, b: routes.length })}</span>
                    </div>
                  )}

                  {/* What the pins on the map say (several at once) */}
                  <div className="border-t pt-2 space-y-1.5">
                    <div>{t('flPin')}</div>
                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { id: 'code' as StoreMarkerLabelOption, label: t('flPinCode') },
                        { id: 'name' as StoreMarkerLabelOption, label: t('flPinName') },
                        { id: 'volume' as StoreMarkerLabelOption, label: t('volume') },
                        { id: 'weight' as StoreMarkerLabelOption, label: t('weight') },
                        { id: 'items' as StoreMarkerLabelOption, label: t('flPinItems') },
                      ].map(mode => {
                        const currentList = Array.isArray(storeMarkerLabelMode) ? storeMarkerLabelMode : [storeMarkerLabelMode || 'volume'];
                        const isSelected = currentList.includes(mode.id);
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            id={`store-marker-mode-${mode.id}`}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setStoreMarkerLabelMode(prev => {
                                const arr = Array.isArray(prev) ? prev : [prev || 'volume'];
                                if (arr.includes(mode.id)) {
                                  const next = arr.filter(i => i !== mode.id);
                                  return next.length > 0 ? next : ['volume'];
                                } else {
                                  return [...arr, mode.id];
                                }
                              });
                            }}
                            className={cn(
                              'h-8 px-1 rounded-lg border text-[12.5px] font-medium truncate transition-colors cursor-pointer',
                              isSelected ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted'
                            )}
                          >
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              )}

              {/* Filters Card (Collapsible, hidden by default, quick date selection removed) */}
              {isFiltersCardOpen && (
                <Card className="p-3 space-y-3 text-[13px] overflow-visible animate-in fade-in-50 duration-200">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold">{t('toggleFilters')}</h3>
                    <button type="button" className="text-primary font-medium hover:underline cursor-pointer" onClick={() => {
                      setRangeValues({ min: '', max: '' });
                      setSelectedDays([]);
                      setSelectedRegions([]);
                      setSelectedTimes([]);
                      setSelectedStatuses([]);
                      setSelectedTruckTypes([]);
                      setSelectedShippingDates([]);
                      setSelectedWarehouseTypes([]);
                      setQuickDateFilter(null);
                    }}>{t('flNoFilters')}</button>
                  </div>
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-1">
                      {([['volume', t('volume')], ['weight', t('weight')], ['satir', t('satir')]] as const).map(([id, label]) => (
                        <button key={id} type="button" aria-pressed={rangeType === id} onClick={() => setRangeType(id)}
                          className={cn('h-8 px-1 rounded-lg border text-[12.5px] font-medium truncate transition-colors cursor-pointer', rangeType === id ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted')}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input inputMode="decimal" placeholder={t('flFrom')} aria-label={t('flFrom')} value={rangeValues.min} onChange={(e) => setRangeValues({...rangeValues, min: e.target.value})} className="h-9 text-[13px] px-2.5" />
                      <Input inputMode="decimal" placeholder={t('flTo')} aria-label={t('flTo')} value={rangeValues.max} onChange={(e) => setRangeValues({...rangeValues, max: e.target.value})} className="h-9 text-[13px] px-2.5" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 relative">
                    <DropdownFilter
                      label={t('flDate')}
                      chosen={selectedShippingDates.length}
                      isOpen={openDropdown === 'shippingDate'}
                      onToggle={() => setOpenDropdown(prev => prev === 'shippingDate' ? null : 'shippingDate')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      <button
                        type="button"
                        className="w-full text-left px-2 py-1.5 mb-1 rounded text-primary font-medium hover:bg-accent cursor-pointer"
                        onClick={() => handleQuickDateSelect('all')}
                      >
                        {t('filterAllDates')}
                      </button>
                      {allOrderShippingDates.map((d: string, dIdx: number) => {
                        const note = todayMatchingDates.includes(d) ? `, ${t('dayToday')}` : tomorrowMatchingDates.includes(d) ? `, ${t('flTomorrow')}` : '';
                        const count = orders.filter(o => normalizeDateStr(o.shippingDate) === d).length;
                        const isChecked = selectedShippingDates.some(sel => normalizeDateStr(sel) === d);
                        return (
                          <FilterItem
                            key={`filter-date-${d}-${dIdx}`}
                            label={`${d}${note}`}
                            count={count}
                            checked={isChecked}
                            onChange={() => {
                              setQuickDateFilter(null);
                              const next = isChecked
                                ? selectedShippingDates.filter(i => normalizeDateStr(i) !== d) 
                                : [...selectedShippingDates.filter(i => normalizeDateStr(i) !== d), d];
                              setSelectedShippingDates(next);
                              if (next.length === 1) {
                                setSelectedRouteDateFilter(next[0]);
                                if (todayMatchingDates.includes(next[0])) {
                                  setQuickDateFilter('today');
                                } else if (tomorrowMatchingDates.includes(next[0])) {
                                  setQuickDateFilter('tomorrow');
                                } else if (next7MatchingDates.includes(next[0])) {
                                  setQuickDateFilter('next7');
                                }
                              } else if (next.length === 0) {
                                setSelectedRouteDateFilter('all');
                                setQuickDateFilter('all');
                              } else {
                                setSelectedRouteDateFilter('all');
                              }
                            }}
                          />
                        );
                      })}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('filterRegion')}
                      chosen={selectedRegions.length}
                      right
                      isOpen={openDropdown === 'region'}
                      onToggle={() => setOpenDropdown(prev => prev === 'region' ? null : 'region')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {Array.from(new Set(orders.map(o => o.region))).map((region: string, rIdx: number) => (
                        <FilterItem
                          key={`filter-reg-${region}-${rIdx}`}
                          label={region}
                          count={orders.filter(o => o.region === region).length}
                          checked={selectedRegions.includes(region)}
                          onChange={() => setSelectedRegions(prev => prev.includes(region) ? prev.filter(i => i !== region) : [...prev, region])}
                        />
                      ))}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('filterStatus')}
                      chosen={selectedStatuses.length}
                      isOpen={openDropdown === 'status'}
                      onToggle={() => setOpenDropdown(prev => prev === 'status' ? null : 'status')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {(['in-route', 'not-in-route'] as const).map(status => (
                        <FilterItem
                          key={status}
                          label={status === 'in-route' ? t('flInRoute') : t('phNoRoute')}
                          count={orders.filter(o => o.status === status).length}
                          checked={selectedStatuses.includes(status)}
                          onChange={() => setSelectedStatuses(prev => prev.includes(status) ? prev.filter(i => i !== status) : [...prev, status])}
                        />
                      ))}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('filterTime')}
                      chosen={selectedTimes.length}
                      right
                      isOpen={openDropdown === 'time'}
                      onToggle={() => setOpenDropdown(prev => prev === 'time' ? null : 'time')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {Array.from(new Set(orders.map(o => o.timeSlot))).map((slot: string, sIdx: number) => (
                        <FilterItem
                          key={`filter-time-${slot}-${sIdx}`}
                          label={slot}
                          count={orders.filter(o => o.timeSlot === slot).length}
                          checked={selectedTimes.includes(slot)}
                          onChange={() => setSelectedTimes(prev => prev.includes(slot) ? prev.filter(i => i !== slot) : [...prev, slot])}
                        />
                      ))}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('flTruck')}
                      chosen={selectedTruckTypes.length}
                      isOpen={openDropdown === 'truck'}
                      onToggle={() => setOpenDropdown(prev => prev === 'truck' ? null : 'truck')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {routingLimits.truckTypes.map((truck: TruckType, tIdx: number) => (
                        <FilterItem
                          key={`filter-truck-${truck.id || truck.name}-${tIdx}`}
                          label={truck.name}
                          checked={selectedTruckTypes.includes(truck.name)}
                          onChange={() => setSelectedTruckTypes(prev => prev.includes(truck.name) ? prev.filter(i => i !== truck.name) : [...prev, truck.name])}
                        />
                      ))}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('filterWarehouse')}
                      chosen={selectedWarehouseTypes.length}
                      right
                      isOpen={openDropdown === 'warehouseType'}
                      onToggle={() => setOpenDropdown(prev => prev === 'warehouseType' ? null : 'warehouseType')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {Array.from(new Set(orders.map(o => o.warehouseType || 'Не указан'))).map((wt: string, wtIdx: number) => (
                        <FilterItem
                          key={`filter-whtype-${wt}-${wtIdx}`}
                          label={wt === 'Не указан' ? t('filterNone') : wt}
                          count={orders.filter(o => (o.warehouseType || 'Не указан') === wt).length}
                          checked={selectedWarehouseTypes.includes(wt)}
                          onChange={() => setSelectedWarehouseTypes(prev => prev.includes(wt) ? prev.filter(i => i !== wt) : [...prev, wt])}
                        />
                      ))}
                    </DropdownFilter>

                    <DropdownFilter
                      label={t('flDay')}
                      chosen={selectedDays.length}
                      isOpen={openDropdown === 'day'}
                      onToggle={() => setOpenDropdown(prev => prev === 'day' ? null : 'day')}
                      onClose={() => setOpenDropdown(null)}
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map(d => (
                        <FilterItem
                          key={`filter-day-${d}`}
                          label={dayWords.weekday(d)}
                          checked={selectedDays.includes(d)}
                          onChange={() => setSelectedDays(prev => prev.includes(d) ? prev.filter(i => i !== d) : [...prev, d])}
                        />
                      ))}
                    </DropdownFilter>
                  </div>
                </Card>
              )}

              {/* Icon-only tab switcher with hover tooltips */}
              <div className="grid grid-cols-7 gap-1 bg-muted/40 p-1 rounded-xl shrink-0 border border-border/50">
                {[
                  { 
                    id: 'stores' as LeftPanelTab, 
                    label: `${t('tabStores')} (${filteredStores.length})`, 
                    icon: <StoreIcon size={16} /> 
                  },
                  { 
                    id: 'routes' as LeftPanelTab, 
                    label: `${t('tabRoutes')} (${routes.length})`, 
                    icon: <Truck size={16} />,
                    hasBadge: routes.length > 0
                  },
                  { 
                    id: 'history' as LeftPanelTab, 
                    label: t('tabHistory'), 
                    icon: <History size={16} /> 
                  },
                  { 
                    id: 'analytics' as LeftPanelTab, 
                    label: t('tabAnalytics'), 
                    icon: <BarChart2 size={16} /> 
                  },
                  { 
                    id: 'streets' as LeftPanelTab, 
                    label: `${t('tabStreets')}${streetHighlights.length > 0 ? ` (${streetHighlights.length})` : ''}`, 
                    icon: <MapPin size={16} className="text-rose-500" />,
                    hasBadge: streetHighlights.length > 0
                  },
                  { 
                    id: 'barriers' as LeftPanelTab, 
                    label: `${t('tabBarriers')}${barriers.length > 0 ? ` (${barriers.filter(b => b.isActive).length})` : ''}`, 
                    icon: <Construction size={16} className="text-red-500" />,
                    hasBadge: barriers.some(b => b.isActive)
                  },
                  { 
                    id: 'scenarios' as LeftPanelTab, 
                    label: `${t('tabScenarios')} (${routeVersions.length})`, 
                    icon: <Layers size={16} /> 
                  },
                ].map((tab, tabIdx) => (
                  <button
                    key={`left-panel-tab-${tab.id}-${tabIdx}`}
                    type="button"
                    id={`left-tab-${tab.id}`}
                    onClick={() => setLeftPanelTab(tab.id)}
                    className={cn(
                      "h-8 flex items-center justify-center rounded-lg transition-all cursor-pointer relative",
                      leftPanelTab === tab.id
                        ? "bg-card text-primary shadow-xs ring-1 ring-primary/30 font-bold"
                        : "text-muted-foreground hover:text-foreground hover:bg-background/80"
                    )}
                    title={tab.label}
                    aria-label={tab.label}
                  >
                    {tab.icon}
                    {tab.hasBadge && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-primary" />
                    )}
                  </button>
                ))}
              </div>

              {leftPanelTab === 'stores' && (
                <>
                  {/* Bulk Actions Menu & Selection Bar for Orders */}
                  <BulkActionsMenu 
                    orders={orders}
                    stores={stores}
                    filteredStores={filteredStores}
                    selectedOrderIds={selectedOrderIds}
                    routes={routes}
                    onSelectAll={handleBulkSelectAll}
                    onClearSelection={handleBulkClearSelection}
                    onDeleteSelected={handleBulkDeleteOrders}
                    onAssignRegion={handleBulkAssignRegion}
                    onAssignRoute={handleBulkAssignRoute}
                    onRemoveFromRoute={handleBulkRemoveFromRoute}
                    onChangeShippingDate={handleBulkChangeShippingDate}
                    onChangeTimeSlot={handleBulkChangeTimeSlot}
                    onCreateRouteFromSelected={handleCreateRoute}
                  />

                  <div className="flex-1 overflow-y-auto scrollbar-thin space-y-2 pr-1">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-[15px] font-semibold">{t('tabStores')} <span className="font-normal text-muted-foreground tabular-nums">{filteredStores.length}</span></h3>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={cn("h-7 px-2 text-[13px]", showDetails && "text-primary")}
                        onClick={() => setShowDetails(!showDetails)}
                      >
                        {showDetails ? t('flLess') : t('btnDetails')}
                      </Button>
                    </div>
                    {filteredStores.map((store: Store, storeIdx: number) => (
                      <StoreCard 
                        key={`store-card-${store.name || 'store'}-${storeIdx}`} 
                        store={store} 
                        showDetails={showDetails}
                        isSelected={store.orders.length > 0 && store.orders.every(o => selectedOrderIds.includes(o.id))}
                        selectedOrderIds={selectedOrderIds}
                        onToggleSelectStore={() => {
                          const storeOrderIds = store.orders.map(o => o.id);
                          const allSelected = storeOrderIds.every(id => selectedOrderIds.includes(id));
                          if (allSelected) {
                            setSelectedOrderIds(prev => prev.filter(id => !storeOrderIds.includes(id)));
                          } else {
                            setSelectedOrderIds(prev => Array.from(new Set([...prev, ...storeOrderIds])));
                            setFocusedStore({ ...store, focusTrigger: Date.now() });
                          }
                        }}
                        onToggleOrder={(orderId) => {
                          setSelectedOrderIds(prev => 
                            prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
                          );
                          setFocusedStore({ ...store, focusTrigger: Date.now() });
                        }}
                        onToggle={() => {
                          setFocusedStore({ ...store, focusTrigger: Date.now() });
                        }}
                      />
                    ))}
                  </div>
                </>
              )}

              {leftPanelTab === 'routes' && (
                <RoutesManagementPanel
                  routes={routes}
                  orders={orders}
                  routingLimits={routingLimits}
                  selectedOrderIds={selectedOrderIds}
                  isOptimizingAll={isOptimizingAll}
                  showAllRouteLines={showAllRouteLines}
                  planValidationResult={planValidationResult}
                  routeGroupingMode={routeGroupingMode}
                  dateGroupedRoutes={dateGroupedRoutes}
                  selectedRouteDateFilter={selectedRouteDateFilter}
                  quickDateFilter={quickDateFilter}
                  selectedShippingDates={selectedShippingDates}
                  todayMatchingDates={todayMatchingDates}
                  tomorrowMatchingDates={tomorrowMatchingDates}
                  next7MatchingDates={next7MatchingDates}
                  collapsedDateGroups={collapsedDateGroups}
                  hoveredRouteId={hoveredRouteId}
                  selectedRouteId={selectedRouteId}
                  routeVersions={routeVersions}
                  onCreateRoute={handleCreateRoute}
                  onOptimizeAll={handleOptimizeAll}
                  onExportRoutesToPdf={handleExportRoutesToPdf}
                  onExportRoutesToExcel={handleExportData}
                  onToggleShowAllRouteLines={() => setShowAllRouteLines(!showAllRouteLines)}
                  onOpenValidationModal={() => setIsValidationModalOpen(true)}
                  onSetRouteGroupingMode={setRouteGroupingMode}
                  onSelectRouteDateFilter={handleSelectRouteDateFilter}
                  onToggleDateGroupCollapse={toggleDateGroupCollapse}
                  onSetCollapsedDateGroups={setCollapsedDateGroups}
                  onToggleDateRoutesVisibility={handleToggleDateRoutesVisibility}
                  onSelectOrderIds={setSelectedOrderIds}
                  onSetHoveredRouteId={setHoveredRouteId}
                  onSetSelectedRouteId={(id) => setSelectedRouteId(selectedRouteId === id ? null : id)}
                  onDeleteRoute={handleDeleteRoute}
                  routeListItems={routeListItems}
                  routeListTotal={routeListBase.length}
                  routeListFilter={routeListFilter}
                  routeListSort={routeListSort}
                  onSetRouteListFilter={setRouteListFilter}
                  onSetRouteListSort={setRouteListSort}
                  onOpenSummaryTable={() => setShowRouteSummaryTable(true)}
                  measuring={isCalculatingGeometry || isRedrawing}
                  onMeasure={handleRecalculateAllRoadGeometry}
                  compact={hasRail(design)}
                  routeListExpanded={hasRail(design) && focusedInsight ? (
                    <RouteInlineDetail
                      key={focusedInsight.route.id}
                      insight={focusedInsight}
                      departure={departureMin}
                      isLocked={(routingLimits.lockedRoutes || []).includes(focusedInsight.route.id)}
                      onShowDetails={() => setSelectedRouteDetails(focusedInsight.route)}
                      onOptimize={() => setSelectedRouteForOptimization(focusedInsight.route)}
                      onToggleVisibility={() => setRoutes(prev => prev.map(r => r.id === focusedInsight.route.id ? { ...r, isVisible: !r.isVisible } : r))}
                      onToggleLock={() => handleToggleLockRoute(focusedInsight.route.id)}
                      onDelete={() => handleDeleteRoute(focusedInsight.route.id)}
                    />
                  ) : undefined}
                  onToggleRouteVisibility={(routeId) => {
                    setRoutes(prev => prev.map(r => r.id === routeId ? { ...r, isVisible: !r.isVisible } : r));
                  }}
                  onShowRouteDetails={(route) => setSelectedRouteDetails(route)}
                  onOptimizeRoute={(route) => setSelectedRouteForOptimization(route)}
                  onSaveVersion={handleSaveVersion}
                  onClearCreatedRoutes={handleClearCreatedRoutes}
                  onClearAllRoutes={handleClearAllRoutes}
                  onExportDateRoutesToPdf={handleExportDateRoutesToPdf}
                  onToggleLockRoute={handleToggleLockRoute}
                  onOpenWhatIf={() => setIsWhatIfOpen(true)}
                  onOpenConstraints={() => setIsConstraintsOpen(true)}
                />
              )}

              {leftPanelTab === 'history' && (
                <div className="flex-1 overflow-hidden flex flex-col">
                  <RouteHistoryPanel 
                    currentRoutes={routes}
                    currentOrders={orders}
                    limits={routingLimits}
                    onRestoreState={(restoredRoutes, restoredOrders, message) => {
                      setRoutes(restoredRoutes || []);
                      setOrders(restoredOrders || []);
                      say(message);
                    }}
                    onCompareVersions={(entry) => {
                      setCompareEntry(entry);
                      setIsCompareModalOpen(true);
                    }}
                  />
                </div>
              )}

              {leftPanelTab === 'analytics' && (
                <AnalyticsPanel 
                  routes={routes}
                  orders={orders}
                  routingLimits={routingLimits}
                  selectedRouteId={selectedRouteId}
                  onHoverRoute={setHoveredRouteId}
                  onSelectRouteDetails={(r) => setSelectedRouteDetails(r)}
                  onSelectRouteId={(id) => setSelectedRouteId(selectedRouteId === id ? null : id)}
                  onOpenFullAnalytics={() => setShowFullAnalytics(true)}
                  onExportAnalytics={handleExportAnalytics}
                  onClearAllRoutes={handleClearAllRoutes}
                />
              )}

              {leftPanelTab === 'streets' && (
                <div className="flex-1 overflow-y-auto scrollbar-thin flex flex-col">
                  <StreetHighlightPanel
                    orders={orders}
                    streetHighlights={streetHighlights}
                    streetGroups={streetGroups}
                    onAddStreetHighlight={(highlight) => {
                      setStreetHighlights(prev => [highlight, ...prev]);
                      if (highlight.orderIds && highlight.orderIds.length > 0) {
                        setSelectedOrderIds(prev => Array.from(new Set([...prev, ...(highlight.orderIds || [])])));
                      }
                      say(t('msStreetAdded', { name: highlight.name, n: highlight.orderIds?.length || 0 }));
                    }}
                    onRemoveStreetHighlight={handleDeleteStreet}
                    onToggleStreetVisibility={handleToggleStreetVisibility}
                    onUpdateStreet={handleUpdateStreet}
                    onClearAllStreets={() => {
                      setStreetHighlights([]);
                      say(t('msStreetsCleared'));
                    }}
                    onSelectOrders={handleSelectStreetOrders}
                    onCreateRouteFromOrders={(orderIds) => handleCreateRoute(orderIds)}
                    selectedOrderIds={selectedOrderIds}
                    activeMode={activeStreetMode}
                    onSetActiveMode={setActiveStreetMode}
                    brushRadiusMeters={brushRadiusMeters}
                    onSetBrushRadiusMeters={setBrushRadiusMeters}
                    currentBrushTrail={currentBrushTrail}
                    currentBrushOrderIds={currentBrushOrderIds}
                    onSaveCurrentBrushAsStreet={() => handleSaveCurrentBrushAsStreet()}
                    onClearCurrentBrush={handleClearCurrentBrush}
                    onAddGroup={handleAddGroup}
                    onUpdateGroup={handleUpdateGroup}
                    onDeleteGroup={handleDeleteGroup}
                    onAssignStreetToGroup={handleAssignStreetToGroup}
                    onBulkAssignStreetsToGroup={handleBulkAssignStreetsToGroup}
                    streetLineWidth={streetLineWidth}
                    onSetStreetLineWidth={setStreetLineWidth}
                    streetLineOpacity={streetLineOpacity}
                    onSetStreetLineOpacity={setStreetLineOpacity}
                  />
                </div>
              )}

              {leftPanelTab === 'barriers' && (
                <BarriersPanel
                  barriers={barriers}
                  placementMode={barrierPlacementMode}
                  onSetPlacementMode={setBarrierPlacementMode}
                  zoneRadius={barrierZoneRadius}
                  onSetZoneRadius={setBarrierZoneRadius}
                  streets={streetHighlights}
                  onCloseStreet={handleCloseStreet}
                  onToggle={handleToggleBarrier}
                  onDelete={handleDeleteBarrier}
                  onRename={handleRenameBarrier}
                  onFocus={handleFocusBarrier}
                  onClearAll={handleClearBarriers}
                  onRebuildRoutes={() => { void rebuildRoutesForBarriers(false); }}
                  isRebuilding={isRebuildingBarrierRoutes}
                  detourRoutes={barrierRouteStats.detour}
                  blockedRoutes={barrierRouteStats.blocked}
                />
              )}

              {leftPanelTab === 'scenarios' && (
                <ScenariosPanel 
                  routeVersions={routeVersions}
                  onLoadVersion={(version) => {
                    handleLoadVersion(version);
                    setLeftPanelTab('routes');
                  }}
                  onDeleteVersion={(id) => setRouteVersions(prev => prev.filter(v => v.id !== id))}
                  onClearAllVersions={() => setRouteVersions([])}
                  onRenameScenario={handleRenameScenario}
                  onViewAnalytics={(version) => {
                    handleLoadVersion(version);
                    setLeftPanelTab('analytics');
                  }}
                  onSaveCurrentScenario={handleSaveVersion}
                  onOpenWhatIf={() => setIsWhatIfOpen(true)}
                />
              )}
            </div>
          )}
          
          {/* Resize Handle Left */}
          {!isLeftCollapsed && (
            <div 
              className={design === 'night'
                ? "absolute top-3 bottom-3 -right-1 w-1.5 rounded-full cursor-col-resize hover:bg-primary/40 z-50 transition-colors"
                : "absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/30 z-50 transition-colors"}
              onMouseDown={() => setIsResizingLeft(true)}
            />
          )}
          
          {/* Toggle Button Left */}
          <Button
            variant="outline"
            size="icon"
            className={design === 'night'
              ? cn("absolute top-1/2 -translate-y-1/2 z-[100] h-10 w-4 rounded-l-none border border-l-0 bg-card shadow-md transition-all", isLeftCollapsed ? "-left-4" : "right-[-17px]")
              : cn("absolute top-1/2 -translate-y-1/2 z-[100] h-8 w-4 rounded-l-none border border-l-0 shadow-md transition-all", isLeftCollapsed ? "left-0" : "right-[-16px]")}
            onClick={() => setIsLeftCollapsed(!isLeftCollapsed)}
          >
            {isLeftCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
          </Button>
        </aside>
        )}

        {/* Central Map (isolated stacking: map layers and the route panel always stay below dialogs) */}
        {/* «Ведомость», time view: the map is a small box above the chosen route's stops */}
        <div className={timeView ? 'w-[400px] xl:w-[440px] shrink-0 border-l bg-muted/50 flex flex-col overflow-hidden' : 'contents'}>
        <main 
          className={design === 'night'
            ? "absolute inset-0 isolate"
            : cn("flex-1 relative isolate", timeView && "flex-none h-[270px] m-4 mb-3 rounded-xl overflow-hidden border")}
          onMouseEnter={() => {
            if (hoveredRouteId) setHoveredRouteId(null);
          }}
        >
          {focusedInsight && (design === 'classic' || (design === 'vedomost' && !timeView)) && (
            <RouteFocusPanel
              insight={focusedInsight}
              position={focusedPosition}
              total={routeListItems.length}
              isLocked={(routingLimits.lockedRoutes || []).includes(focusedInsight.route.id)}
              onPrev={() => stepFocusedRoute(-1)}
              onNext={() => stepFocusedRoute(1)}
              onClose={() => setSelectedRouteId(null)}
              onShowDetails={() => setSelectedRouteDetails(focusedInsight.route)}
              onOptimize={() => setSelectedRouteForOptimization(focusedInsight.route)}
              onToggleVisibility={() => setRoutes(prev => prev.map(r => r.id === focusedInsight.route.id ? { ...r, isVisible: !r.isVisible } : r))}
              onToggleLock={() => handleToggleLockRoute(focusedInsight.route.id)}
              onDelete={() => handleDeleteRoute(focusedInsight.route.id)}
            />
          )}
          {focusedInsight && design === 'night' && (
            <NightRouteCard
              style={{ top: isTopCollapsed ? 16 : 68, bottom: orders.length > 0 ? 182 : 16 }}
              insight={focusedInsight}
              position={focusedPosition}
              total={routeListItems.length}
              isLocked={(routingLimits.lockedRoutes || []).includes(focusedInsight.route.id)}
              onPrev={() => stepFocusedRoute(-1)}
              onNext={() => stepFocusedRoute(1)}
              onClose={() => setSelectedRouteId(null)}
              onShowDetails={() => setSelectedRouteDetails(focusedInsight.route)}
              onOptimize={() => setSelectedRouteForOptimization(focusedInsight.route)}
              onToggleVisibility={() => setRoutes(prev => prev.map(r => r.id === focusedInsight.route.id ? { ...r, isVisible: !r.isVisible } : r))}
              onToggleLock={() => handleToggleLockRoute(focusedInsight.route.id)}
              onDelete={() => handleDeleteRoute(focusedInsight.route.id)}
            />
          )}
          {orders.length > 0 && design === 'night' && (
            <RouteRibbon
              style={{ left: isLeftCollapsed ? 16 : leftWidth + 32 }}
              items={routeListItems}
              summary={{
                routes: routeListItems.length,
                km: routeListItems.reduce((sum, i) => sum + i.km, 0),
                ordersInRoute: stats.inRoute.orders,
                ordersTotal: stats.total.orders,
                volume: stats.inRoute.volume,
                unrouted: stats.notInRoute.orders,
              }}
              selectedRouteId={selectedRouteId}
              hoveredRouteId={hoveredRouteId}
              onSelect={(id) => { setHoveredRouteId(null); setSelectedRouteId(selectedRouteId === id ? null : id); }}
              onHover={setHoveredRouteId}
              onShowUnrouted={() => {
                setSelectedStatuses(['not-in-route']);
                setLeftPanelTab('stores');
                setIsLeftCollapsed(false);
              }}
              onOpenTable={() => setShowRouteSummaryTable(true)}
            />
          )}

          {/* Map controls: night tiles, all route lines */}
          {design === 'night' && (
          <div
            className="absolute z-[950] night-float flex flex-col gap-0.5 p-1"
            style={{ top: isTopCollapsed ? 16 : 68, right: focusedInsight ? 404 : 16 }}
            onClick={e => e.stopPropagation()}
          >
            {isDarkMode && (
              <button
                type="button"
                onClick={() => setNightMap(v => !v)}
                aria-pressed={nightMap}
                title={nightMap ? t('mapNightOff') : t('mapNightOn')}
                aria-label={nightMap ? t('mapNightOff') : t('mapNightOn')}
                className={cn("w-8 h-8 rounded-lg grid place-items-center cursor-pointer transition-colors", nightMap ? "bg-[var(--night-amber-soft)] text-primary" : "text-muted-foreground hover:text-foreground hover:bg-accent")}
              >
                {nightMap ? <MoonStar size={16} /> : <MapIcon size={16} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllRouteLines(v => !v)}
              aria-pressed={showAllRouteLines}
              title={showAllRouteLines ? t('mapRouteLinesOff') : t('mapRouteLinesOn')}
              aria-label={showAllRouteLines ? t('mapRouteLinesOff') : t('mapRouteLinesOn')}
              className={cn("w-8 h-8 rounded-lg grid place-items-center cursor-pointer transition-colors", showAllRouteLines ? "bg-[var(--night-amber-soft)] text-primary" : "text-muted-foreground hover:text-foreground hover:bg-accent")}
            >
              <Waypoints size={16} />
            </button>
          </div>
          )}

          {showRouteSummaryTable && !timeView && (
            <RouteSummaryTable
              items={routeListItems}
              totalCount={routeListBase.length}
              selectedRouteId={selectedRouteId}
              filter={routeListFilter}
              sort={routeListSort}
              onSetFilter={setRouteListFilter}
              onSetSort={setRouteListSort}
              onSelect={(id) => { setSelectedRouteId(id); setShowRouteSummaryTable(false); setLeftPanelTab('routes'); }}
              onClose={() => setShowRouteSummaryTable(false)}
            />
          )}
          <MapView 
            markerTheme={designMarkerTheme(design, isDarkMode)}
            nightMap={(design === 'night' && nightMap) || (sign && isDarkMode)}
            bannerTop={design === 'night' ? (isTopCollapsed ? 16 : 76) : 16}
            fitPadding={design === 'night' ? { left: isLeftCollapsed ? 60 : leftWidth + 50, top: isTopCollapsed ? 40 : 100, bottom: 130 } : undefined}
            orders={filteredOrders} 
            routes={routes} 
            selectedOrderIds={selectedOrderIds}
            storeMarkerLabelMode={storeMarkerLabelMode}
            barriers={barriers}
            barrierPlacementMode={barrierPlacementMode}
            barrierZoneRadius={barrierZoneRadius}
            onMapClickBarrier={handleMapClickBarrier}
            onSetBarrierPlacementMode={setBarrierPlacementMode}
            onToggleBarrier={handleToggleBarrier}
            onDeleteBarrier={handleDeleteBarrier}
            isPlacingBarrier={isPlacingBarrier}
            focusPoint={mapFocusPoint}
            onToggleOrder={(ids) => {
              const idArray = Array.isArray(ids) ? ids : [ids];
              const allSelected = idArray.every(id => selectedOrderIds.includes(id));
              if (allSelected) {
                setSelectedOrderIds(prev => prev.filter(id => !idArray.includes(id)));
              } else {
                setSelectedOrderIds(prev => Array.from(new Set([...prev, ...idArray])));
              }
            }}
            streetHighlights={streetHighlights}
            onCreateRoute={handleCreateRoute}
            focusedStore={focusedStore}
            onClearSelection={() => setSelectedOrderIds([])}
            isRouting={isRouting}
            routingProgress={routingProgress}
            onCancelRouting={cancelRouting}
            hoveredRouteId={hoveredRouteId}
            selectedRouteId={selectedRouteId}
            onHoverRoute={setHoveredRouteId}
            onClearRouteSelection={() => setSelectedRouteId(null)}
            onSelectRoute={(id) => setSelectedRouteId(selectedRouteId === id ? null : id)}
            streetLineWidth={streetLineWidth}
            streetLineOpacity={streetLineOpacity}
            zones={zones}
            onUpdateZonePolygon={(id, polygon) => {
              setZones(prev => prev.map(z => z.id === id ? { 
                ...z, 
                polygon,
                orderIds: orders
                  .filter(o => isPointInPolygon([o.lat, o.lng], polygon))
                  .map(o => o.id)
              } : z));
            }}
            showAllRouteLines={showAllRouteLines}
            onToggleAllRouteLines={() => setShowAllRouteLines(prev => !prev)}
            onRecalculateAllRoadGeometry={handleRecalculateAllRoadGeometry}
            isCalculatingGeometry={isCalculatingGeometry}
            activeStreetMode={activeStreetMode}
            onSetActiveStreetMode={setActiveStreetMode}
            onMapClickStreet={handleMapClickStreet}
            isClickingStreetLoading={isClickingStreetLoading}
            brushRadiusMeters={brushRadiusMeters}
            onSetBrushRadiusMeters={setBrushRadiusMeters}
            currentBrushTrail={currentBrushTrail}
            currentBrushOrderIds={currentBrushOrderIds}
            onAddBrushPoint={handleAddBrushPoint}
            onBrushComplete={handleBrushComplete}
            onSaveCurrentBrushAsStreet={() => handleSaveCurrentBrushAsStreet()}
            onClearCurrentBrush={handleClearCurrentBrush}
            onSelectStreetOrders={handleSelectStreetOrders}
            onOpenStreetsTab={() => {
              setLeftPanelTab('streets');
              setIsLeftCollapsed(false);
            }}
          />

          {/* Background Task Indicator */}
          {isCalculatingGeometry && (
            <div className={cn("absolute left-1/2 -translate-x-1/2 z-[1000]", design === 'night' ? "top-[76px]" : "top-4")}>
              <motion.div 
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="bg-card/90 backdrop-blur border shadow-lg rounded-full px-4 py-2 flex items-center gap-3"
              >
                <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                <span className="text-[13px] font-medium">{t('msRoadsStart')}</span>
              </motion.div>
            </div>
          )}
          
          {/* Selection Info Panel */}
          {selectedOrderIds.length > 0 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000]">
              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="bg-card/90 backdrop-blur border shadow-lg rounded-full px-6 py-3 flex items-center gap-6"
              >
                <span className="text-sm font-semibold whitespace-nowrap">{t('bulkSelected', { count: selectedStats.count })}</span>
                <span className="text-sm tabular-nums whitespace-nowrap">{dayWords.num(selectedStats.volume, 1)} {t('unitM3')}, {dayWords.num(selectedStats.weight)} {t('unitKg')}</span>
                <button type="button" className="text-[13px] font-medium text-primary hover:underline cursor-pointer whitespace-nowrap" onClick={() => setSelectedOrderIds([])}>
                  {t('bulkClearSelection')}
                </button>
              </motion.div>
            </div>
          )}
        </main>
        {timeView && (focusedInsight ? (
          <RouteTimeDetail
            key={focusedInsight.route.id}
            insight={focusedInsight}
            position={focusedPosition || 1}
            departure={departureMin}
            isLocked={(routingLimits.lockedRoutes || []).includes(focusedInsight.route.id)}
            onShowDetails={() => setSelectedRouteDetails(focusedInsight.route)}
            onOptimize={() => setSelectedRouteForOptimization(focusedInsight.route)}
            onToggleVisibility={() => setRoutes(prev => prev.map(r => r.id === focusedInsight.route.id ? { ...r, isVisible: !r.isVisible } : r))}
            onToggleLock={() => handleToggleLockRoute(focusedInsight.route.id)}
            onDelete={() => handleDeleteRoute(focusedInsight.route.id)}
          />
        ) : (
          <p className="px-5 text-[13px] text-muted-foreground">{routes.length ? t('tlPickRoute') : t('tlNoRoutesYet')}</p>
        ))}
        </div>
            </div>
          </div>
    )}
        </ModuleBoundary>
  </div>
  </div>

  <ModuleGuideModal module={guideModule} onChangeModule={setGuideModule} onClose={() => setGuideModule(null)} />
  <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
  {sheetsWindow}
  {quickWindow}
  {design === 'magistral' && <LookCard onBack={lookBack} className={cn('left-[96px] w-[390px]', currentPage === 'home' ? 'bottom-[292px]' : 'bottom-4')} />}

  {(currentPage === 'routing' || currentPage === 'home') && (
    <>
      {/* Router Modal (Parameters, Trucks & Algorithms) */}
      <RouterModal
        isOpen={isRouterModalOpen}
        onClose={() => setIsRouterModalOpen(false)}
        routingLimits={routingLimits}
        setRoutingLimits={setRoutingLimits}
        selectedAlgorithm={selectedAlgorithm}
        setSelectedAlgorithm={setSelectedAlgorithm}
        isRouting={isRouting}
        onRunRouting={handleRunRouting}
        hasFilteredStores={filteredStores.length > 0}
        onOpenWhatIf={() => setIsWhatIfOpen(true)}
        onOpenConstraints={() => setIsConstraintsOpen(true)}
      />
      {/* Route Details Modal */}
      <AnimatePresence>
        {selectedRouteDetails && (
          <RouteDetailsModal 
            route={routes.find(r => r.id === selectedRouteDetails.id) || selectedRouteDetails} 
            orders={(routes.find(r => r.id === selectedRouteDetails.id) || selectedRouteDetails).orderIds
              .map(id => orders.find(o => o.id === id))
              .filter((o): o is Order => Boolean(o))}
            allRoutes={routes}
            limits={routingLimits}
            onClose={() => setSelectedRouteDetails(null)} 
            onUpdateRouteOrders={handleUpdateRouteOrders}
            onMoveOrdersToRoute={handleMoveOrdersToRoute}
            onToggleLockStore={handleToggleLockStore}
            onToggleLockRoute={handleToggleLockRoute}
            onReoptimizeRoute={(routeToOpt) => {
              setSelectedRouteDetails(null);
              setSelectedRouteForOptimization(routeToOpt);
            }}
          />
        )}
      </AnimatePresence>

      {/* Optimization Modal */}
      <AnimatePresence>
        {selectedRouteForOptimization && (
          <OptimizationModal 
            route={selectedRouteForOptimization} 
            orders={selectedRouteForOptimization.orderIds
              .map(id => orders.find(o => o.id === id))
              .filter((o): o is Order => Boolean(o))}
            onClose={() => setSelectedRouteForOptimization(null)}
            onApply={(newOrderIds, newDistance) => {
              const sortedOrders = newOrderIds
                .map(id => orders.find(o => o.id === id))
                .filter((o): o is Order => Boolean(o));
              const { id, name } = selectedRouteForOptimization;
              getRouteNavDetails([WAREHOUSE_LOCATION, ...sortedOrders, WAREHOUSE_LOCATION]).then(nav => {
                applyStep({
                  title: t('hsStopsOrder'), type: 'route_optimized', about: name,
                  routes: autosaveStateRef.current.routes.map(r => (r.id === id ? applyNavDetailsToRoute({ ...r, orderIds: newOrderIds, distance: newDistance }, sortedOrders, nav) : r)),
                  message: t('msStopsReordered')
                });
                setSelectedRouteForOptimization(null);
              });
            }}
          />
        )}
      </AnimatePresence>

      {toastView(currentPage === 'home' ? 'bottom-[290px]' : design === 'night' ? 'bottom-[190px]' : 'bottom-24')}
      <FullAnalyticsModal 
        isOpen={showFullAnalytics}
        onClose={() => setShowFullAnalytics(false)}
        routes={routes}
        orders={orders}
        limits={routingLimits}
      />

      {/* Version Compare Modal */}
      <VersionCompareModal 
        isOpen={isCompareModalOpen}
        entry={compareEntry}
        limits={routingLimits}
        routes={routes}
        onClose={() => {
          setIsCompareModalOpen(false);
          setCompareEntry(null);
        }}
        onRestoreSnapshot={(r, o, msg) => {
          setRoutes(r);
          setOrders(o);
          setIsCompareModalOpen(false);
          setCompareEntry(null);
          say(msg);
        }}
      />

      {resultWindow}

      {/* Route Validation Modal */}
      <RouteValidationModal
        isOpen={isValidationModalOpen}
        onClose={() => setIsValidationModalOpen(false)}
        planResult={planValidationResult}
        routes={routes}
        orders={orders}
        truckTypes={routingLimits.truckTypes}
        onSelectRoute={(routeId) => {
          setSelectedRouteId(routeId);
          setIsValidationModalOpen(false);
          setLeftPanelTab('routes');
          setIsLeftCollapsed(false);
        }}
      />

      <AddTransferModal show={showAddTransfer} onClose={() => setShowAddTransfer(false)} orders={orders} directory={storeDirectory} onAdd={handleAddTransfer} />

      {/* Excel Mapping Modal */}
      <ExcelMappingModal
        show={excelMapping.show}
        data={excelMapping.data}
        headers={excelMapping.headers}
        mapping={excelMapping.mapping}
        requiredFields={REQUIRED_FIELDS}
        onClose={() => setExcelMapping({ show: false, data: [], headers: [], mapping: {} })}
        onUpdateMapping={(key, val) => {
          setExcelMapping(prev => ({
            ...prev,
            mapping: { ...prev.mapping, [key]: val }
          }));
        }}
        onProcessImport={(data, mapping) => processImportedData(data, mapping)}
      />

      {/* What-If Analysis Modal */}
      <WhatIfModal
        isOpen={isWhatIfOpen}
        onClose={() => setIsWhatIfOpen(false)}
        currentRoutes={routes}
        orders={orders}
        limits={routingLimits}
        onApplyScenario={handleApplyWhatIfScenario}
      />

      {/* Constraints & Lock Modal */}
      <ConstraintsModal
        isOpen={isConstraintsOpen}
        onClose={() => setIsConstraintsOpen(false)}
        limits={routingLimits}
        setLimits={setRoutingLimits}
        orders={orders}
        routes={routes}
      />
    </>
  )}
  <DirectoryConflictHost />
</div>
  );
}
