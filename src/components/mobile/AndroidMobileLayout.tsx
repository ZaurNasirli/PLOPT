import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Map as MapIcon, Package, Play, Search, Sliders, SquarePlay, Truck, Warehouse } from 'lucide-react';
import { Order, Route, Store, Zone, StreetHighlight, StoreMarkerLabelMode, RoadBarrier } from '../../types';
import { RouteInsight } from '../../services/routeInsights';
import { MapView } from '../map/MapView';
import { DesignId, designMarkerTheme, useDesign } from '../../design/design';
import { Logo } from '../../design/Logo';
import { MobileBottomSheet } from './MobileBottomSheet';
import { PhoneRoutes } from './PhoneRoutes';
import { PhoneOrders } from './PhoneOrders';
import { PhoneMore } from './PhoneMore';
import { MapSheetBody, MapSheetPeek } from './PhoneMapSheet';
import { ModuleBoundary } from '../common/ModuleBoundary';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';

export type MobileTab = 'day' | 'map' | 'routes' | 'orders' | 'dispatch';

interface AndroidMobileLayoutProps {
  /** the open tab is kept by the app: the quick search opens tabs too */
  activeTab: MobileTab;
  onTab: (tab: MobileTab) => void;
  /** «Gün»: the live day */
  daySlot: React.ReactNode;
  onQuickSearch: () => void;
  cloudSlot?: React.ReactNode;
  barriers?: RoadBarrier[];
  orders: Order[];
  filteredOrders: Order[];
  filteredStores: Store[];
  routes: Route[];
  /** routes with their load, road and time (every route of the chosen day) */
  insights: RouteInsight[];
  selectedOrderIds: string[];
  onToggleOrder: (orderIds: string[] | string) => void;
  selectedRouteId: string | null;
  onSelectRoute: (id: string | null) => void;
  /** opens a truck on «Gün» */
  onOpenTruck: (routeId: string) => void;
  onSheets: (routeIds?: string[]) => void;
  hoveredRouteId: string | null;
  onHoverRoute: (id: string | null) => void;
  focusedStore: Store | null;
  onClearSelection: () => void;
  onSelectStore: (store: Store) => void;
  onCreateRoute: () => void;
  isRouting: boolean;
  routingProgress: { percent: number; message: string; logs: string[] };
  onCancelRouting: () => void;
  onOpenRouterModal: () => void;
  onOpenHelpModal: () => void;
  onOpenAuditModal: () => void;
  onImportExcel: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportTemplate: () => void;
  onAddTransfer?: () => void;
  onUndo: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onPickDesign: (d: DesignId) => void;
  onSwitchToDesktop: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedShippingDates: string[];
  allShippingDates: string[];
  onSelectShippingDate: (date: string | 'all') => void;
  zones: Zone[];
  streetHighlights: StreetHighlight[];
  onUpdateZonePolygon?: (id: string, polygon: [number, number][]) => void;
  storeMarkerLabelMode: StoreMarkerLabelMode;
  showAllRouteLines: boolean;
  onToggleAllRouteLines: () => void;
}

const page = 'w-full h-full overflow-y-auto overscroll-contain px-3 pt-3 pb-4 space-y-3';
const mapButton = 'w-11 h-11 grid place-items-center rounded-lg border bg-card text-foreground shadow-md cursor-pointer active:bg-muted';

export const AndroidMobileLayout: React.FC<AndroidMobileLayoutProps> = ({
  activeTab, onTab, daySlot, onQuickSearch, cloudSlot, barriers = [], orders, filteredOrders, filteredStores, routes, insights,
  selectedOrderIds, onToggleOrder, selectedRouteId, onSelectRoute, onOpenTruck, onSheets, hoveredRouteId, onHoverRoute,
  focusedStore, onClearSelection, onSelectStore, onCreateRoute, isRouting, routingProgress, onCancelRouting,
  onOpenRouterModal, onOpenHelpModal, onOpenAuditModal, onImportExcel, onExportTemplate, onAddTransfer, onUndo,
  isDarkMode, onToggleDarkMode, onPickDesign, onSwitchToDesktop, searchQuery, onSearchChange,
  selectedShippingDates, allShippingDates, onSelectShippingDate, zones, streetHighlights, onUpdateZonePolygon,
  storeMarkerLabelMode, showAllRouteLines, onToggleAllRouteLines
}) => {
  const { t } = useTranslation();
  const design = useDesign();
  /** the store the sheet over the map talks about */
  const [openStore, setOpenStore] = useState<Store | null>(null);
  const [sheet, setSheet] = useState<'peek' | 'half' | 'full'>('peek');
  const item = insights.find(i => i.route.id === selectedRouteId) || null;

  // a route picked anywhere (on the map, in the list, in the search) takes the sheet over
  useEffect(() => { if (selectedRouteId) setOpenStore(null); }, [selectedRouteId]);
  // a store found by the quick search is shown on the map with its orders
  useEffect(() => { if (focusedStore) setOpenStore(focusedStore); }, [focusedStore]);

  const about = { store: openStore, item, items: insights, orders };
  const tabs: { id: MobileTab; label: string; icon: typeof Truck; badge?: number }[] = [
    { id: 'day', label: t('pageDay'), icon: SquarePlay },
    { id: 'map', label: t('mobileNavMap'), icon: MapIcon },
    { id: 'routes', label: t('mobileNavRoutes'), icon: Truck, badge: routes.length || undefined },
    { id: 'orders', label: t('mobileNavOrders'), icon: Package, badge: selectedOrderIds.length || undefined },
    { id: 'dispatch', label: t('mobileNavDispatch'), icon: Sliders }
  ];

  return (
    <div className="w-full h-full flex flex-col bg-background text-foreground overflow-hidden relative font-sans">
      <header className="shrink-0 bg-card border-b px-3 py-2 safe-area-pt flex flex-col gap-2 relative z-10">
        <div className="flex items-center gap-2">
          {design === 'magistral'
            ? <span className="w-9 h-9 shrink-0 grid place-items-center text-primary" aria-hidden="true"><Logo size={35} ground="var(--color-card)" /></span>
            : <span className="w-9 h-9 shrink-0 rounded-[9px] grid place-items-center font-extrabold text-[20px] leading-none bg-primary text-primary-foreground" aria-hidden="true">P</span>}
          {/* The search of the whole app takes the free room */}
          <button type="button" onClick={onQuickSearch} id="btn-quick-search"
            className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-muted text-muted-foreground flex items-center gap-2 text-[15px] text-left cursor-pointer">
            <Search size={17} className="shrink-0" />
            <span className="truncate">{t('qsPlaceholder')}</span>
          </button>
          {/* Cloud database status / sign-in */}
          {cloudSlot}
        </div>

        {activeTab !== 'day' && activeTab !== 'dispatch' && allShippingDates.length > 1 && (
          <div className="-mx-3 px-3 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {['all', ...allShippingDates].map((date, k) => {
              const on = date === 'all' ? selectedShippingDates.length === 0 : selectedShippingDates.includes(date);
              return (
                <button key={`${date}-${k}`} type="button" aria-pressed={on} onClick={() => onSelectShippingDate(date)}
                  className={cn('h-9 px-3 rounded-lg border text-[14px] font-semibold whitespace-nowrap shrink-0 tabular-nums cursor-pointer', on ? 'bg-accent text-accent-foreground border-primary' : 'text-muted-foreground')}>
                  {date === 'all' ? t('filterAllDates') : date}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* its own layer: the map does not climb over the windows of the planner */}
      <main className="flex-1 w-full overflow-hidden relative isolate">
        <ModuleBoundary resetKey={activeTab}>
        {/* mounted only while it is open: the trucks do not drive in the background */}
        {activeTab === 'day' && <div className="w-full h-full flex flex-col">{daySlot}</div>}

        <div className={cn("w-full h-full relative", activeTab === 'map' ? 'block' : 'hidden')}>
          <MapView
            nightMap={(design === 'night' || design === 'magistral') && isDarkMode}
            fitPadding={{ left: 28, top: 28, bottom: 120, routeBottom: 130 }}
            markerTheme={designMarkerTheme(design, isDarkMode)}
            barriers={barriers}
            orders={filteredOrders}
            routes={routes}
            selectedOrderIds={selectedOrderIds}
            onToggleOrder={onToggleOrder}
            onCreateRoute={onCreateRoute}
            focusedStore={focusedStore}
            onClearSelection={onClearSelection}
            isRouting={isRouting}
            routingProgress={routingProgress}
            onCancelRouting={onCancelRouting}
            hoveredRouteId={hoveredRouteId}
            selectedRouteId={selectedRouteId}
            zones={zones}
            streetHighlights={streetHighlights}
            onUpdateZonePolygon={onUpdateZonePolygon || (() => {})}
            showAllRouteLines={showAllRouteLines}
            onToggleAllRouteLines={onToggleAllRouteLines}
            onHoverRoute={onHoverRoute}
            onClearRouteSelection={() => onSelectRoute(null)}
            onSelectRoute={onSelectRoute}
            storeMarkerLabelMode={storeMarkerLabelMode}
            dotsWhenFar
          />
          <div className="absolute top-3 right-3 z-[1000] flex flex-col gap-2">
            <button type="button" onClick={() => { setOpenStore(null); onClearSelection(); }} className={mapButton} title={t('mobileRecenter')} aria-label={t('mobileRecenter')}><Warehouse size={19} /></button>
            <button type="button" onClick={onToggleAllRouteLines} className={mapButton} title={t(showAllRouteLines ? 'btnHideRouteLines' : 'btnShowRouteLines')} aria-label={t(showAllRouteLines ? 'btnHideRouteLines' : 'btnShowRouteLines')}>
              {showAllRouteLines ? <Eye size={19} /> : <EyeOff size={19} />}
            </button>
            <button type="button" onClick={onOpenRouterModal} className={cn(mapButton, '!bg-primary !text-primary-foreground border-transparent')} title={t('btnRunRouting')} aria-label={t('btnRunRouting')}><Play size={18} fill="currentColor" className="ml-0.5" /></button>
          </div>
          <MobileBottomSheet isOpen={activeTab === 'map'} state={sheet} onStateChange={setSheet} peekContent={<MapSheetPeek {...about} />}>
            <MapSheetBody {...about} routes={routes} onSelectRoute={onSelectRoute} onOpenDay={onOpenTruck} onSheets={id => onSheets([id])} />
          </MobileBottomSheet>
        </div>

        {activeTab === 'routes' && (
          <div className={page}>
            <PhoneRoutes
              items={insights}
              selectedRouteId={selectedRouteId}
              onOpen={onOpenTruck}
              onMap={id => { onSelectRoute(id); onTab('map'); setSheet('peek'); }}
              onBuild={onOpenRouterModal}
              onSheets={() => onSheets()}
            />
          </div>
        )}

        {activeTab === 'orders' && (
          <div className={page}>
            <PhoneOrders
              stores={filteredStores}
              routes={routes}
              selectedOrderIds={selectedOrderIds}
              onToggleOrder={onToggleOrder}
              onOpenStore={store => { onSelectRoute(null); onSelectStore(store); setOpenStore(store); onTab('map'); setSheet('half'); }}
              onCreateRoute={() => { onCreateRoute(); onTab('routes'); }}
              searchQuery={searchQuery}
              onSearchChange={onSearchChange}
            />
          </div>
        )}

        {activeTab === 'dispatch' && (
          <div className={cn(page, 'space-y-5')}>
            <PhoneMore
              ordersCount={orders.length}
              routesCount={routes.length}
              onBuild={onOpenRouterModal}
              onSheets={() => onSheets()}
              onCheck={onOpenAuditModal}
              onImportExcel={onImportExcel}
              onExportTemplate={onExportTemplate}
              onAddTransfer={onAddTransfer}
              onUndo={onUndo}
              onGuide={onOpenHelpModal}
              isDarkMode={isDarkMode}
              onToggleDarkMode={onToggleDarkMode}
              onPickDesign={onPickDesign}
              onSwitchToDesktop={onSwitchToDesktop}
            />
          </div>
        )}
        </ModuleBoundary>
      </main>

      <nav className="shrink-0 h-16 bg-card border-t px-1.5 flex items-center justify-around relative z-10 safe-area-pb">
        {tabs.map(({ id, label, icon: Icon, badge }) => {
          const on = activeTab === id;
          return (
            <button key={id} type="button" onClick={() => onTab(id)} aria-current={on ? 'page' : undefined}
              className={cn('flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-1 cursor-pointer', on ? 'text-primary' : 'text-muted-foreground')}>
              <span className={cn('relative px-4 py-0.5 rounded-full', on && 'bg-primary/15')}>
                <Icon size={21} strokeWidth={on ? 2.3 : 1.9} />
                {badge !== undefined && (
                  <span className="absolute -top-1 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground font-bold text-[11px] leading-none grid place-items-center tabular-nums">{badge}</span>
                )}
              </span>
              <span className={cn('max-w-full truncate text-[11.5px] leading-none', on ? 'font-bold' : 'font-medium')}>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
