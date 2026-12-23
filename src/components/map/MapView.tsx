import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, Polygon, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-lasso';
import { Eye, EyeOff, Navigation, MapPin, Paintbrush, MousePointerClick, Check, X, RotateCcw, AlertCircle, Plus, Sparkles } from 'lucide-react';
import { Order, Route, Store, Zone, StreetHighlight, StoreMarkerLabelMode, RoadBarrier } from '../../types';
import { BarrierLayers, BarrierClickHandler, FlyToPoint } from './BarrierLayers';
import { Button } from '../common/UIComponents';
import { RoutingProgress } from './RoutingProgress';
import { useDayText } from '../../day/parts';
import { cn } from '../../lib/utils';
import { WAREHOUSE_LOCATION } from '../../mockData';
import { hasRail, useDesign } from '../../design/design';

/** room taken by panels that float over the map, px */
export interface FitPadding { left?: number; top?: number; bottom?: number; /** room under one chosen route, when it differs from the room under the plan */ routeBottom?: number }

// Helper for rounding up numbers
const roundUp = (val: number): number => Math.ceil(val);

/** Keeps the map filling its box when the box changes size (side panel resized, layout switched) */
function SizeKeeper() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function StreetClickHandler({
  isActive,
  onMapClickStreet
}: {
  isActive: boolean;
  onMapClickStreet?: (lat: number, lng: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (isActive) {
      L.DomUtil.addClass(container, 'crosshair-cursor');
    } else {
      L.DomUtil.removeClass(container, 'crosshair-cursor');
    }
    return () => {
      L.DomUtil.removeClass(container, 'crosshair-cursor');
    };
  }, [isActive, map]);

  useMapEvents({
    click: (e) => {
      if (!isActive || !onMapClickStreet) return;
      onMapClickStreet(e.latlng.lat, e.latlng.lng);
    }
  });

  return null;
}

function StreetBrushHandler({
  isActive,
  brushRadiusMeters,
  onAddBrushPoint,
  onBrushComplete
}: {
  isActive: boolean;
  brushRadiusMeters: number;
  onAddBrushPoint?: (point: [number, number]) => void;
  onBrushComplete?: () => void;
}) {
  const map = useMap();
  const [isPainting, setIsPainting] = useState(false);
  const [cursorPos, setCursorPos] = useState<[number, number] | null>(null);

  useEffect(() => {
    const container = map.getContainer();
    if (isActive) {
      map.dragging.disable();
      map.touchZoom.disable();
      map.doubleClickZoom.disable();
      map.boxZoom.disable();
      L.DomUtil.addClass(container, 'brush-cursor');
    } else {
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.boxZoom.enable();
      L.DomUtil.removeClass(container, 'brush-cursor');
      setIsPainting(false);
      setCursorPos(null);
    }
    return () => {
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.boxZoom.enable();
      L.DomUtil.removeClass(container, 'brush-cursor');
    };
  }, [isActive, map]);

  useMapEvents({
    mousedown: (e) => {
      if (!isActive || !onAddBrushPoint) return;
      setIsPainting(true);
      onAddBrushPoint([e.latlng.lat, e.latlng.lng]);
    },
    mousemove: (e) => {
      if (!isActive) return;
      setCursorPos([e.latlng.lat, e.latlng.lng]);
      if (isPainting && onAddBrushPoint) {
        onAddBrushPoint([e.latlng.lat, e.latlng.lng]);
      }
    },
    mouseup: () => {
      if (!isActive) return;
      if (isPainting) {
        setIsPainting(false);
        onBrushComplete?.();
      }
    }
  });

  if (!isActive || !cursorPos) return null;

  return (
    <Circle
      center={cursorPos}
      radius={brushRadiusMeters}
      pathOptions={{
        color: '#06b6d4',
        fillColor: '#06b6d4',
        fillOpacity: 0.18,
        weight: 1.5,
        dashArray: '4, 4'
      }}
    />
  );
}

interface ZonePolygonProps {
  key?: string;
  zone: Zone;
  onUpdate: (newPoly: [number, number][]) => void;
  allZones: Zone[];
}

function ZonePolygon({ zone, onUpdate, allZones }: ZonePolygonProps) {
  const { t, count } = useDayText();
  const [isEditing, setIsEditing] = useState(false);

  const handleVertexDrag = (idx: number, newPos: [number, number]) => {
    const newPoly = [...zone.polygon];
    
    // Snapping logic
    let snappedPos = newPos;
    const SNAP_THRESHOLD = 0.001; // Roughly 100 meters

    for (const otherZone of allZones) {
      if (otherZone.id === zone.id) continue;
      for (const vertex of otherZone.polygon) {
        const dist = Math.sqrt(Math.pow(vertex[0] - newPos[0], 2) + Math.pow(vertex[1] - newPos[1], 2));
        if (dist < SNAP_THRESHOLD) {
          snappedPos = vertex;
          break;
        }
      }
    }

    newPoly[idx] = snappedPos;
    onUpdate(newPoly);
  };

  return (
    <>
      <Polygon 
        positions={zone.polygon} 
        pathOptions={{ 
          fillColor: zone.color, 
          color: zone.color, 
          weight: isEditing ? 3 : 2, 
          fillOpacity: 0.2 
        }}
        eventHandlers={{
          click: () => setIsEditing(!isEditing)
        }}
      >
        <Popup>
          <div className="p-2">
            <h4 className="font-bold text-sm">{zone.name}</h4>
            <p className="text-xs text-muted-foreground">{count('dayOrders', zone.orderIds.length)}</p>
            <Button 
              variant="outline" 
              size="sm" 
              className="mt-2 w-full text-xs"
              onClick={() => setIsEditing(!isEditing)}
            >
              {isEditing ? t('mpZoneDone') : t('mpZoneEdit')}
            </Button>
          </div>
        </Popup>
      </Polygon>

      {isEditing && zone.polygon.map((point, idx) => (
        <Marker 
          key={`zone-vertex-${zone.id || 'z'}-${idx}`}
          position={point}
          draggable={true}
          icon={L.divIcon({
            className: 'vertex-icon',
            html: `<div style="background: white; border: 2px solid ${zone.color}; width: 10px; height: 10px; border-radius: 50%;"></div>`,
            iconSize: [10, 10],
            iconAnchor: [5, 5]
          })}
          eventHandlers={{
            drag: (e) => {
              const newPos = e.target.getLatLng();
              handleVertexDrag(idx, [newPos.lat, newPos.lng]);
            }
          }}
        />
      ))}
    </>
  );
}

function LassoHandler({ onSelect, orders }: { onSelect: (ids: string[]) => void, orders: Order[] }) {
  const map = useMap();
  
  useEffect(() => {
    if (!map) return;
    
    // @ts-ignore
    const lasso = L.lasso(map, {
      intersect: true
    });

    const handleLassoFinished = (e: any) => {
      const selectedLayers = e.layers;
      const ids: string[] = [];
      
      selectedLayers.forEach((layer: any) => {
        // Try to get orderIds from marker options first (most reliable)
        if (layer.options && layer.options.orderIds) {
          ids.push(...layer.options.orderIds);
        } else if (layer instanceof L.Marker || layer instanceof L.CircleMarker) {
          const pos = layer.getLatLng();
          const ordersAtPos = orders.filter(o => 
            Math.abs(o.lat - pos.lat) < 0.0001 && 
            Math.abs(o.lng - pos.lng) < 0.0001
          );
          ids.push(...ordersAtPos.map(o => o.id));
        }
      });
      
      if (ids.length > 0) {
        onSelect(ids);
      }
    };

    map.on('lasso.finished', handleLassoFinished);
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey) {
        lasso.enable();
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (!e.ctrlKey) {
        lasso.disable();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      map.off('lasso.finished', handleLassoFinished);
    };
  }, [map, orders, onSelect]);

  return null;
}

function MapEventsHandler({ 
  onCreateRoute, 
  focusedStore, 
  onClearSelection,
  selectedRouteId,
  routes,
  orders,
  onClearRouteSelection,
  onHoverRoute,
  fitPadding,
  onZoom
}: { 
  onCreateRoute: () => void; 
  focusedStore: Store | null; 
  onClearSelection: () => void;
  selectedRouteId?: string | null;
  routes?: Route[];
  orders?: Order[];
  onClearRouteSelection?: () => void;
  onHoverRoute?: (id: string | null) => void;
  storeMarkersRef?: React.MutableRefObject<Map<string, L.Marker>>;
  fitPadding?: FitPadding;
  onZoom?: (zoom: number) => void;
}) {
  const map = useMap();
  const design = useDesign();
  // in the designs with a rail the route opens in the list, not over the map (a phone has its bottom sheet)
  const panelOverMap = !hasRail(design) || map.getSize().x < 700;

  // the map of a closed phone tab has no size yet: its view is set when the tab opens
  const waiting = useRef<(() => void) | null>(null);
  const whenShown = (run: () => void) => { if (map.getSize().x > 0) run(); else waiting.current = run; };

  useEffect(() => {
    if (focusedStore) {
      whenShown(() => map.setView([focusedStore.lat, focusedStore.lng], 16, { animate: true }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedStore, focusedStore?.focusTrigger, map]);

  // The whole plan comes into view when the map opens and when a new plan or a new file arrives.
  // Small manual changes and filters do not move the map.
  const seen = useRef<{ orders: Set<string>; routes: Set<string> } | null>(null);
  useEffect(() => {
    const first = !seen.current;
    const known = seen.current ?? (seen.current = { orders: new Set(), routes: new Set() });
    const newOrders = (orders ?? []).filter(o => !known.orders.has(o.id));
    const newRoutes = (routes ?? []).filter(r => !known.routes.has(r.id));
    newOrders.forEach(o => known.orders.add(o.id));
    newRoutes.forEach(r => known.routes.add(r.id));
    if (!first && newOrders.length < 5 && newRoutes.length < 2) return;
    if (first && (focusedStore || selectedRouteId)) return;
    const points = (orders ?? []).filter(o => Number.isFinite(o.lat) && Number.isFinite(o.lng) && !(o.lat === 0 && o.lng === 0)).map(o => [o.lat, o.lng] as [number, number]);
    if (points.length < 2) return;
    points.push([WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]);
    whenShown(() => map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [fitPadding?.left ?? 40, fitPadding?.top ?? 40], paddingBottomRight: [40, fitPadding?.bottom ?? 40], maxZoom: 14, animate: !first }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, routes, map]);

  useEffect(() => {
    if (!selectedRouteId || !routes || !orders) return;
    const selectedRoute = routes.find(r => r.id === selectedRouteId);
    if (!selectedRoute) return;

    const routeOrders = orders.filter(o => selectedRoute.orderIds.includes(o.id));
    if (routeOrders.length === 0) return;

    const points: [number, number][] = [
      [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng],
      ...routeOrders.map(o => [o.lat, o.lng] as [number, number])
    ];

    if (selectedRoute.geometry && selectedRoute.geometry.length > 0) {
      selectedRoute.geometry.forEach(p => points.push(p));
    }

    whenShown(() => {
      // where the route panel covers the lower half of the map, keep the route above it
      const bottom = fitPadding?.routeBottom ?? (panelOverMap ? Math.round(map.getSize().y * 0.5) + 24 : 50);
      map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [fitPadding?.left ?? 50, fitPadding?.top ?? 50], paddingBottomRight: [50, bottom], maxZoom: 15, animate: true });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRouteId, map]);

  useMapEvents({
    zoomend: () => onZoom?.(map.getZoom()),
    resize: () => {
      const run = waiting.current;
      if (run && map.getSize().x > 0) { waiting.current = null; run(); }
    },
    click: () => {
      onClearRouteSelection?.();
      onHoverRoute?.(null);
    },
    mousedown: (e) => {
      if (e.originalEvent.button === 1) { // Wheel click
        onCreateRoute();
      }
    },
    contextmenu: () => {
      onClearSelection();
    }
  });
  return null;
}

export interface MapViewProps {
  /** design-specific look of the depot and of stores without a route */
  markerTheme?: { depotFill: string; depotStroke: string; unassignedBg: string; unassignedBorder: string; unassignedText: string };
  /** distance of the mode banners from the top of the map, px */
  bannerTop?: number;
  fitPadding?: FitPadding;
  /** small screen: from afar the stores are dots in the colour of their route, the labels come on zooming in */
  dotsWhenFar?: boolean;
  /** Night shift: OSM tiles tinted navy in dark mode (routes and markers keep their colours) */
  nightMap?: boolean;
  orders: Order[];
  routes: Route[];
  selectedOrderIds: string[];
  onToggleOrder: (id: string | string[]) => void;
  streetHighlights: StreetHighlight[];
  onCreateRoute: () => void;
  focusedStore: Store | null;
  onClearSelection: () => void;
  isRouting: boolean;
  routingProgress: { percent: number; message: string; logs: string[] };
  onCancelRouting: () => void;
  hoveredRouteId: string | null;
  selectedRouteId: string | null;
  zones: Zone[];
  isDrawingZone?: boolean;
  currentDrawingPolygon?: [number, number][];
  onAddPointToDrawingPolygon?: (point: [number, number]) => void;
  onUpdateZonePolygon: (id: string, polygon: [number, number][]) => void;
  showAllRouteLines: boolean;
  onToggleAllRouteLines: () => void;
  onRecalculateAllRoadGeometry?: () => void;
  isCalculatingGeometry?: boolean;
  streetLineWidth?: number;
  streetLineOpacity?: number;
  onHoverRoute?: (id: string | null) => void;
  onClearRouteSelection?: () => void;
  // Street selection props
  activeStreetMode?: 'name' | 'click' | 'brush' | null;
  onSetActiveStreetMode?: (mode: 'name' | 'click' | 'brush' | null) => void;
  onMapClickStreet?: (lat: number, lng: number) => void;
  isClickingStreetLoading?: boolean;
  brushRadiusMeters?: number;
  onSetBrushRadiusMeters?: (radius: number) => void;
  currentBrushTrail?: [number, number][];
  currentBrushOrderIds?: string[];
  onAddBrushPoint?: (point: [number, number]) => void;
  onBrushComplete?: () => void;
  onSaveCurrentBrushAsStreet?: () => void;
  onClearCurrentBrush?: () => void;
  onSelectStreetOrders?: (orderIds: string[]) => void;
  onOpenStreetsTab?: () => void;
  onSelectRoute?: (id: string | null) => void;
  storeMarkerLabelMode?: StoreMarkerLabelMode;
  // Road barriers
  barriers?: RoadBarrier[];
  barrierPlacementMode?: 'point' | 'zone' | null;
  barrierZoneRadius?: number;
  onMapClickBarrier?: (lat: number, lng: number) => void;
  onSetBarrierPlacementMode?: (mode: 'point' | 'zone' | null) => void;
  onToggleBarrier?: (id: string) => void;
  onDeleteBarrier?: (id: string) => void;
  isPlacingBarrier?: boolean;
  focusPoint?: { lat: number; lng: number; zoom?: number; ts: number } | null;
}

export function MapView({ 
  markerTheme,
  bannerTop = 16,
  fitPadding,
  dotsWhenFar = false,
  nightMap = false,
  orders, 
  routes, 
  selectedOrderIds, 
  onToggleOrder, 
  streetHighlights = [], 
  onCreateRoute, 
  focusedStore, 
  onClearSelection, 
  isRouting, 
  routingProgress, 
  onCancelRouting,
  hoveredRouteId, 
  selectedRouteId, 
  zones, 
  isDrawingZone, 
  currentDrawingPolygon, 
  onAddPointToDrawingPolygon, 
  onUpdateZonePolygon, 
  showAllRouteLines, 
  onToggleAllRouteLines, 
  onRecalculateAllRoadGeometry, 
  isCalculatingGeometry, 
  streetLineWidth = 6, 
  streetLineOpacity = 0.9, 
  onHoverRoute, 
  onClearRouteSelection, 
  onSelectRoute, 
  activeStreetMode = null, 
  onSetActiveStreetMode, 
  onMapClickStreet, 
  isClickingStreetLoading = false, 
  brushRadiusMeters = 80, 
  onSetBrushRadiusMeters, 
  currentBrushTrail = [], 
  currentBrushOrderIds = [], 
  onAddBrushPoint, 
  onBrushComplete, 
  onSaveCurrentBrushAsStreet, 
  onClearCurrentBrush, 
  onSelectStreetOrders, 
  onOpenStreetsTab,
  storeMarkerLabelMode = ['volume'],
  barriers = [],
  barrierPlacementMode = null,
  barrierZoneRadius = 300,
  onMapClickBarrier,
  onSetBarrierPlacementMode,
  onToggleBarrier,
  onDeleteBarrier,
  isPlacingBarrier = false,
  focusPoint = null
}: MapViewProps) {
  const { t, num, count } = useDayText();
  const [contextMenu, setContextMenu] = useState<{ 
    x: number; 
    y: number; 
    storeName: string; 
    orders: Order[];
    storeCode?: string;
    region?: string;
    stopSequenceNumber?: number | null;
    totalVolume: number;
    totalWeight: number;
    totalSatir: number;
    routeName?: string;
    routeColor?: string;
  } | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [far, setFar] = useState(false);
  const storeMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  const handleMapClick = () => {
    setContextMenu(null);
  };

  // the card of a store closes with Escape and with a press anywhere outside it
  const cardRef = useRef<HTMLDivElement>(null);
  const cardOpen = Boolean(contextMenu);
  useEffect(() => {
    if (!cardOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setContextMenu(null); } };
    const onPress = (e: PointerEvent) => { if (!cardRef.current?.contains(e.target as Node)) setContextMenu(null); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPress, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onPress, true); };
  }, [cardOpen]);

  return (
    <div 
      ref={mapContainerRef}
      className={cn("w-full h-full relative", nightMap && "map-night")}
      onClick={handleMapClick}
    >
      {nightMap && (
        /* navy tint for the night map (used by the .map-night tile filter in index.css) */
        <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
          <filter id="night-map-tint" colorInterpolationFilters="sRGB" x="0" y="0" width="1" height="1">
            <feFlood floodColor="#1E3A66" result="navy" />
            <feBlend in="navy" in2="SourceGraphic" mode="color" result="tinted" />
            <feComposite in="tinted" in2="SourceGraphic" operator="arithmetic" k2="0.6" k3="0.4" />
          </filter>
        </svg>
      )}
      <MapContainer 
        center={[WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]} 
        zoom={12} 
        className="w-full h-full"
        zoomControl={false}
      >
        <TileLayer
          crossOrigin=""
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        
        <SizeKeeper />
        <LassoHandler onSelect={(ids) => onToggleOrder(ids)} orders={orders} />
        <MapEventsHandler 
          onCreateRoute={onCreateRoute} 
          focusedStore={focusedStore} 
          onClearSelection={onClearSelection} 
          selectedRouteId={selectedRouteId}
          routes={routes}
          orders={orders}
          onClearRouteSelection={onClearRouteSelection}
          onHoverRoute={onHoverRoute}
          storeMarkersRef={storeMarkersRef}
          fitPadding={fitPadding}
          onZoom={dotsWhenFar ? z => setFar(z < 12) : undefined}
        />

        {/* Zones */}
        {zones.filter(z => z.isVisible).map((zone, zIdx) => (
          <ZonePolygon 
            key={`map-zone-${zone.id || 'z'}-${zIdx}`} 
            zone={zone} 
            onUpdate={(newPoly) => onUpdateZonePolygon(zone.id, newPoly)}
            allZones={zones}
          />
        ))}

        {/* Road barriers (closed roads) */}
        <BarrierLayers barriers={barriers} onToggleBarrier={onToggleBarrier} onDeleteBarrier={onDeleteBarrier} />
        <BarrierClickHandler isActive={Boolean(barrierPlacementMode)} onMapClick={onMapClickBarrier} />
        <FlyToPoint target={focusPoint} />

        {/* Interactive Street Click Handler (Способ 2) */}
        <StreetClickHandler 
          isActive={activeStreetMode === 'click'} 
          onMapClickStreet={onMapClickStreet} 
        />

        {/* Interactive Street Brush Handler (Способ 3) */}
        <StreetBrushHandler 
          isActive={activeStreetMode === 'brush'} 
          brushRadiusMeters={brushRadiusMeters} 
          onAddBrushPoint={onAddBrushPoint} 
          onBrushComplete={onBrushComplete} 
        />

        {/* Highlighted Streets Layers (Способы 1, 2, 3) */}
        {streetHighlights.filter(s => s.isVisible !== false).map((street, stIdx) => {
          const lines: [number, number][][] = street.multiCoordinates && street.multiCoordinates.length > 0
            ? street.multiCoordinates
            : (street.coordinates && street.coordinates.length >= 2 ? [street.coordinates] : []);

          if (lines.length === 0) return null;

          const currentThickness = street.thickness || streetLineWidth;
          const currentOpacity = street.opacity !== undefined ? street.opacity : streetLineOpacity;

          const baseWidth = street.source === 'brush' 
            ? Math.max(currentThickness, 5) 
            : currentThickness;
          const auraWidth = street.source === 'brush' 
            ? Math.max(baseWidth * 2.4, (street.brushRadius || 80) / 3) 
            : baseWidth * 2.2;
          const auraOpacity = Math.min(0.55, currentOpacity * 0.38);

          return (
            <React.Fragment key={`map-street-${street.id || 'st'}-${stIdx}`}>
              {lines.map((segCoords, segIdx) => (
                <React.Fragment key={`map-street-seg-${street.id || 'st'}-${segIdx}`}>
                  {/* Outer glowing aura */}
                  <Polyline
                    positions={segCoords}
                    pathOptions={{
                      color: street.color,
                      weight: auraWidth,
                      opacity: auraOpacity,
                      lineCap: 'round',
                      lineJoin: 'round'
                    }}
                  />
                  {/* Core solid road line */}
                  <Polyline
                    positions={segCoords}
                    pathOptions={{
                      color: street.color,
                      weight: baseWidth,
                      opacity: currentOpacity,
                      lineCap: 'round',
                      lineJoin: 'round'
                    }}
                  >
                    {segIdx === 0 && (
                      <Popup>
                        <div className="p-1.5 space-y-1.5 text-xs max-w-xs">
                          <div className="font-bold flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: street.color }} />
                            <span className="truncate">{street.name}</span>
                          </div>
                          <div className="text-[12.5px]">{t('mpNearOrders', { n: street.orderIds?.length || 0 })}</div>
                          {street.orderIds && street.orderIds.length > 0 && onSelectStreetOrders && (
                            <Button
                              size="sm"
                              className="w-full h-8 text-[12.5px] mt-1 gap-1"
                              onClick={() => onSelectStreetOrders(street.orderIds || [])}
                            >
                              <Check size={14} /> {t('mpPickOrders')}
                            </Button>
                          )}
                        </div>
                      </Popup>
                    )}
                  </Polyline>
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        })}

        {/* Live Brush Trail while user is actively painting with brush */}
        {currentBrushTrail && currentBrushTrail.length > 1 && (
          <>
            <Polyline
              positions={currentBrushTrail}
              pathOptions={{
                color: '#06b6d4',
                weight: Math.max(16, brushRadiusMeters / 2.5),
                opacity: 0.45,
                lineCap: 'round',
                lineJoin: 'round'
              }}
            />
            <Polyline
              positions={currentBrushTrail}
              pathOptions={{
                color: '#0891b2',
                weight: 3.5,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round'
              }}
            />
          </>
        )}

        {/* Warehouse */}
        <CircleMarker 
          center={[WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]} 
          radius={8}
          pathOptions={markerTheme
            ? { fillColor: markerTheme.depotFill, color: markerTheme.depotStroke, weight: 3, fillOpacity: 1 }
            : { fillColor: 'red', color: 'white', weight: 2, fillOpacity: 1 }}
        >
          <Popup>{t('dayDepot')}</Popup>
        </CircleMarker>

        {/* Stores (Aggregated) */}
        {Array.from(new Set(orders.map(o => o.customerName))).map((storeName, storeIdx) => {
          const storeOrders = orders.filter(o => o.customerName === storeName);
          if (storeOrders.length === 0) return null;
          
          const firstOrder = storeOrders[0];
          const allSelected = storeOrders.every(o => selectedOrderIds.includes(o.id));
          const someSelected = storeOrders.some(o => selectedOrderIds.includes(o.id));
          const isInRoute = storeOrders.some(o => o.status === 'in-route');
          
          // Identify if this store belongs to any route
          const storeRoute = routes.find(r => storeOrders.some(o => r.orderIds.includes(o.id) || o.routeId === r.id));

          // Hover and Selection state
          const isHoveredRoute = Boolean(hoveredRouteId && storeOrders.some(o => o.routeId === hoveredRouteId || (routes.find(r => r.id === hoveredRouteId)?.orderIds.includes(o.id))));
          const isSelectedRoute = Boolean(!hoveredRouteId && selectedRouteId && storeOrders.some(o => o.routeId === selectedRouteId || (routes.find(r => r.id === selectedRouteId)?.orderIds.includes(o.id))));
          const isHighlighted = Boolean(isHoveredRoute || isSelectedRoute);
          const activeRoute = isHighlighted ? routes.find(r => r.id === (isHoveredRoute ? hoveredRouteId : selectedRouteId)) : null;
          
          // Determine sequential stop position along the active route (1-based by unique store)
          let stopSequenceNumber: number | null = null;
          if (activeRoute) {
            const uniqueRouteStores: string[] = [];
            for (const oid of activeRoute.orderIds) {
              const ord = orders.find(o => o.id === oid);
              if (ord && !uniqueRouteStores.includes(ord.customerName)) {
                uniqueRouteStores.push(ord.customerName);
              }
            }
            const seqIndex = uniqueRouteStores.indexOf(storeName);
            if (seqIndex !== -1) {
              stopSequenceNumber = seqIndex + 1;
            }
          }
          
          let color = '#3b82f6'; // Blue default for unassigned stores
          const themedUnassigned = Boolean(markerTheme) && !allSelected && !someSelected && !(isHighlighted && activeRoute) && !storeRoute && !isInRoute;
          if (allSelected) color = '#10b981'; // Green
          else if (someSelected) color = '#8b5cf6'; // Purple (partial)
          else if (isHighlighted && activeRoute) color = activeRoute.color;
          else if (storeRoute) color = storeRoute.color; // Assigned route's color
          else if (isInRoute) color = '#f59e0b'; // Yellow fallback

          const totalVolume = storeOrders.reduce((sum, o) => sum + o.volume, 0);
          const totalWeight = storeOrders.reduce((sum, o) => sum + o.weight, 0);
          const totalSatir = storeOrders.reduce((sum, o) => sum + (o.satir || 0), 0);
          const storeCode = storeOrders.find(o => o.code)?.code || '';

          const selectedModes = Array.isArray(storeMarkerLabelMode) 
            ? storeMarkerLabelMode 
            : (storeMarkerLabelMode ? [storeMarkerLabelMode] : ['volume']);

          // Sequence requirement: code  name - volume/weight/items
          // 1. Identity part: code, name separated by two spaces "  "
          const identityParts: string[] = [];
          if (selectedModes.includes('code')) {
            const c = storeCode || (storeName.length > 8 ? storeName.slice(0, 6) : storeName);
            if (c) identityParts.push(c);
          }
          if (selectedModes.includes('name')) {
            identityParts.push(storeName);
          }
          const identityStr = identityParts.join('  ');

          // 2. Metrics part: volume, weight, items separated by "/"
          const metricParts: string[] = [];
          const isSingleMetricOnly = selectedModes.length === 1 && !identityStr;
          if (selectedModes.includes('volume')) {
            metricParts.push(isSingleMetricOnly ? `${roundUp(totalVolume)} ${t('unitM3')}` : `${roundUp(totalVolume)}`);
          }
          if (selectedModes.includes('weight')) {
            metricParts.push(isSingleMetricOnly ? `${roundUp(totalWeight)} ${t('unitKg')}` : `${roundUp(totalWeight)}`);
          }
          if (selectedModes.includes('items')) {
            const count = totalSatir > 0 ? totalSatir : storeOrders.length;
            metricParts.push(isSingleMetricOnly ? `${count} ${t('satirUnit')}` : `${count}`);
          }
          const metricsStr = metricParts.join('/');

          // 3. Between groups: dash " - "
          let markerLabel = '';
          if (identityStr && metricsStr) {
            markerLabel = `${identityStr} - ${metricsStr}`;
          } else if (identityStr) {
            markerLabel = identityStr;
          } else if (metricsStr) {
            markerLabel = metricsStr;
          } else {
            markerLabel = `${roundUp(totalVolume)} ${t('unitM3')}`;
          }

          const isBrushedStore = currentBrushOrderIds && currentBrushOrderIds.length > 0 && currentBrushOrderIds.some(id => storeOrders.some(o => o.id === id));
          const matchingStreet = streetHighlights.find(s => s.isVisible !== false && s.orderIds?.some(id => storeOrders.some(o => o.id === id)));

          let markerBorder = isHighlighted ? '3px solid white' : '2px solid white';
          let markerText = 'white';
          if (themedUnassigned && markerTheme) {
            color = markerTheme.unassignedBg;
            markerBorder = `2px solid ${markerTheme.unassignedBorder}`;
            markerText = markerTheme.unassignedText;
          }
          let markerBoxShadow = '0 3px 6px rgba(0,0,0,0.3)';
          let extraStyle = '';
          if (isBrushedStore) {
            markerBorder = '3px solid #06b6d4';
            markerBoxShadow = '0 0 14px #06b6d4, 0 3px 6px rgba(0,0,0,0.3)';
            extraStyle = 'transform: translate(-50%, -50%) scale(1.15);';
          } else if (matchingStreet) {
            markerBorder = `3px solid ${matchingStreet.color}`;
            markerBoxShadow = `0 0 10px ${matchingStreet.color}, 0 3px 6px rgba(0,0,0,0.3)`;
          }

          // Strict dimming: ONLY dim when hovering over a route and this store isn't on that route.
          // When hoveredRouteId is null and no route is selected, opacity is strictly 1 (completely normal).
          const isDimmed = Boolean((hoveredRouteId && !isHoveredRoute) || (!hoveredRouteId && selectedRouteId && !isSelectedRoute));
          const markerOpacity = isDimmed ? 0.22 : 1;
          const filterStyle = isDimmed ? 'filter: grayscale(0.6);' : '';

          const isDot = dotsWhenFar && far && !isHighlighted && !allSelected && !someSelected && !isBrushedStore;
          const icon = isDot ? L.divIcon({
            className: 'custom-div-icon',
            html: `<div style="position:absolute;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:9999px;background:${color};border:${markerBorder};box-shadow:0 1px 3px rgba(0,0,0,.35);opacity:${markerOpacity};${filterStyle}"></div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
            popupAnchor: [0, -10],
          }) : L.divIcon({
            className: 'custom-div-icon',
            html: `<div style="
              position: absolute;
              transform: translate(-50%, -50%);
              background-color: ${color};
              min-width: ${isHighlighted ? '30px' : '26px'};
              max-width: ${isHighlighted ? '280px' : '240px'};
              width: max-content;
              height: ${isHighlighted ? '27px' : '23px'};
              padding: 0 ${isHighlighted ? '8px' : '6px'};
              border-radius: 9999px;
              border: ${markerBorder};
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 3.5px;
              color: ${markerText};
              font-size: ${isHighlighted ? '11px' : '10px'};
              font-weight: 700;
              box-shadow: ${markerBoxShadow};
              transition: opacity 0.2s ease, transform 0.2s ease, filter 0.2s ease;
              z-index: ${isHighlighted ? 1000 : 1};
              opacity: ${markerOpacity};
              ${filterStyle}
              pointer-events: auto;
              user-select: none;
              line-height: 1;
              white-space: nowrap;
              ${extraStyle}
            ">
              ${stopSequenceNumber !== null ? `<span style="background: rgba(0,0,0,0.32); border-radius: 6px; padding: 1px 3.5px; font-size: 8.5px; line-height: 1; flex-shrink: 0;">№${stopSequenceNumber}</span>` : ''}
              ${storeOrders.some(o => o.stopType === 'pickup') ? `<span title="${t('mpPickup')}" style="background: #6d28d9; border-radius: 6px; padding: 1px 3.5px; font-size: 9px; line-height: 1; flex-shrink: 0;">↑${roundUp(storeOrders.reduce((s, o) => s + (o.stopType === 'pickup' ? (o.transferVolume || 0) : 0), 0))}</span>` : ''}
              ${storeOrders.some(o => o.stopType === 'drop') ? `<span title="${t('mpDrop')}" style="background: #0369a1; border-radius: 6px; padding: 1px 3.5px; font-size: 9px; line-height: 1; flex-shrink: 0;">↓</span>` : ''}
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${markerLabel}</span>
            </div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
            popupAnchor: [0, -14],
          });

          return (
            <Marker 
              key={`store-marker-${storeName || 'store'}-${storeIdx}-${selectedModes.join('_')}-${isHighlighted ? 'hl' : 'norm'}-${isDimmed ? 'dim' : 'nodim'}-${color}${isDot ? '-dot' : ''}`}
              ref={(markerRef) => {
                if (markerRef) {
                  storeMarkersRef.current.set(storeName, markerRef);
                } else {
                  storeMarkersRef.current.delete(storeName);
                }
              }}
              position={[firstOrder.lat, firstOrder.lng]} 
              icon={icon}
              // @ts-ignore
              orderIds={storeOrders.map(o => o.id)}
              eventHandlers={{
                click: (e) => {
                  L.DomEvent.stopPropagation(e);
                  onToggleOrder(storeOrders.map(o => o.id));
                },
                contextmenu: (e) => {
                  L.DomEvent.stopPropagation(e);
                  setContextMenu({ 
                    x: e.originalEvent.clientX, 
                    y: e.originalEvent.clientY, 
                    storeName, 
                    orders: storeOrders,
                    storeCode,
                    region: firstOrder.region || '',
                    stopSequenceNumber,
                    totalVolume,
                    totalWeight,
                    totalSatir,
                    routeName: storeRoute?.name || (activeRoute?.name || undefined),
                    routeColor: storeRoute?.color || (activeRoute?.color || undefined),
                  });
                }
              }}
            />
          );
        })}

        {/* Routes Polylines & Animated Direction Arrows */}
        {showAllRouteLines && routes.filter(r => r.isVisible !== false).map((route, routeIdx) => {
          const routeOrders = route.orderIds
            .map(id => orders.find(o => o.id === id))
            .filter((o): o is Order => Boolean(o));
          if (routeOrders.length === 0) return null;
          const isHighlighted = route.id === hoveredRouteId || (!hoveredRouteId && route.id === selectedRouteId);
          const anyHovered = Boolean(hoveredRouteId);
          const anySelected = Boolean(selectedRouteId);
          const opacity = anyHovered 
            ? (isHighlighted ? 1 : 0.2) 
            : (anySelected ? (isHighlighted ? 1 : 0.18) : 0.85);
          
          const positions: [number, number][] = route.geometry && route.geometry.length > 0 
            ? route.geometry 
            : [
                [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng],
                ...routeOrders.map(o => [o.lat, o.lng] as [number, number]),
                [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]
              ];

          return (
            <Polyline 
              key={`route-line-${route.id}-${routeIdx}-${isHighlighted ? 'hl' : 'no'}-${anyHovered ? 'hov' : 'idle'}`}
              positions={positions}
              pathOptions={{ 
                color: route.color, 
                weight: isHighlighted ? 6.5 : 3.5, 
                opacity: opacity,
                dashArray: route.geometry ? undefined : '10, 10'
              }}
              eventHandlers={{
                mouseover: () => onHoverRoute?.(route.id),
                mouseout: () => onHoverRoute?.(null),
                click: () => onSelectRoute?.(route.id)
              }}
            />
          );
        })}
      </MapContainer>

      {/* Top Banner when Street Click or Brush Mode is active */}
      <AnimatePresence>
        {barrierPlacementMode && (
          <motion.div
            key="barrier-mode-banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{ top: bannerTop }}
            className="absolute left-1/2 -translate-x-1/2 z-[1000] bg-card/95 backdrop-blur-md border border-red-500/40 shadow-xl rounded-full px-4 py-2 flex items-center gap-3 text-[13px] font-medium max-w-[calc(100%-24px)]"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </span>
            <span className="font-semibold text-foreground">
              {isPlacingBarrier
                ? t('mpBarrierFinding')
                : barrierPlacementMode === 'point'
                  ? t('mpBarrierPoint')
                  : t('mpBarrierZone', { n: barrierZoneRadius ?? 0 })}
            </span>
            {isPlacingBarrier && <div className="animate-spin w-3.5 h-3.5 border-2 border-red-500 border-t-transparent rounded-full shrink-0" />}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-[13px] rounded-full hover:bg-accent text-muted-foreground hover:text-foreground shrink-0"
              onClick={() => onSetBarrierPlacementMode?.(null)}
            >
              <Check size={14} className="mr-1" /> {t('mpDone')}
            </Button>
          </motion.div>
        )}

        {activeStreetMode === 'click' && (
          <motion.div
            key="street-mode-click-banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{ top: bannerTop }}
            className="absolute left-1/2 -translate-x-1/2 z-[1000] bg-card/95 backdrop-blur-md border border-sky-500/40 shadow-xl rounded-full px-4 py-2 flex items-center gap-3 text-[13px] font-medium"
          >
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500"></span>
              </span>
              <span className="font-semibold text-foreground">
                {isClickingStreetLoading ? t('mpStreetFinding') : t('mpStreetClick')}
              </span>
            </div>
            {isClickingStreetLoading && (
              <div className="animate-spin w-3.5 h-3.5 border-2 border-sky-500 border-t-transparent rounded-full" />
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-[13px] rounded-full hover:bg-accent text-muted-foreground hover:text-foreground"
              onClick={() => onSetActiveStreetMode?.(null)}
            >
              <X size={14} className="mr-1" /> {t('mpZoneDone')}
            </Button>
          </motion.div>
        )}

        {activeStreetMode === 'brush' && (
          <motion.div
            key="street-mode-brush-banner"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{ top: bannerTop }}
            className="absolute left-1/2 -translate-x-1/2 z-[1000] bg-card/95 backdrop-blur-md border border-cyan-500/40 shadow-xl rounded-2xl px-4 py-2 flex flex-wrap items-center gap-3 text-[13px] font-medium"
          >
            <div className="flex items-center gap-2">
              <Paintbrush size={14} className="text-cyan-500" />
              <span className="font-semibold">{t('mpBrush')}</span>
              <span className="text-muted-foreground font-normal">{t('mpBrushInfo', { r: brushRadiusMeters, n: currentBrushOrderIds?.length || 0 })}</span>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              {currentBrushTrail && currentBrushTrail.length > 0 && (
                <>
                  <Button
                    size="sm"
                    className="h-7 px-3 text-[13px] bg-cyan-600 hover:bg-cyan-700 text-white rounded-full gap-1 shadow-sm"
                    onClick={onSaveCurrentBrushAsStreet}
                  >
                    <Check size={14} /> {t('mpBrushSave')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2.5 text-[13px] rounded-full hover:bg-accent text-muted-foreground"
                    onClick={onClearCurrentBrush}
                  >
                    <RotateCcw size={14} className="mr-1" /> {t('mpBrushReset')}
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2.5 text-[13px] rounded-full hover:bg-accent text-muted-foreground hover:text-foreground"
                onClick={() => onSetActiveStreetMode?.(null)}
              >
                <X size={14} className="mr-1" /> {t('mpZoneDone')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Context Menu (Store Indicators & Orders Multi-select on Right Click) */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed z-[2000] bg-card border shadow-2xl rounded-xl p-3 min-w-[270px] max-w-[320px] text-card-foreground backdrop-blur-md"
            style={{ 
              left: Math.max(12, Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 330)), 
              top: Math.max(12, Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 420)) 
            }}
            ref={cardRef}
            role="dialog"
            aria-label={contextMenu.storeName}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b">
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[15px] leading-snug" title={contextMenu.storeName}>{contextMenu.storeName}</div>
                <div className="text-[13px] text-muted-foreground">{[contextMenu.storeCode, contextMenu.region].filter(Boolean).join(', ')}</div>
                {contextMenu.routeName && (
                  <div className="mt-1 flex items-center gap-1.5 text-[13px] min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: contextMenu.routeColor || '#f59e0b' }} />
                    <span className="truncate">{contextMenu.stopSequenceNumber ? t('mpStopNo', { r: contextMenu.routeName, n: contextMenu.stopSequenceNumber }) : contextMenu.routeName}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setContextMenu(null)}
                className="h-8 w-8 grid place-items-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer"
                title={t('btnClose')}
                aria-label={t('btnClose')}
              >
                <X size={16} />
              </button>
            </div>

            <dl className="grid grid-cols-3 gap-2 my-2.5 text-[13px]">
              {[
                [t('volume'), `${num(contextMenu.totalVolume, 1)} ${t('unitM3')}`],
                [t('weight'), `${num(contextMenu.totalWeight)} ${t('unitKg')}`],
                ...(contextMenu.totalSatir > 0 ? [[t('satir'), num(contextMenu.totalSatir)]] : []),
              ].map(([label, value]) => (
                <div key={label}><dt className="text-[12px] text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>
              ))}
            </dl>

            <div className="flex items-center justify-between gap-3 pb-1.5 text-[13px]">
              <span className="font-semibold">{count('dayOrders', contextMenu.orders.length)}</span>
              {contextMenu.orders.every(o => selectedOrderIds.includes(o.id)) ? (
                <button type="button" onClick={() => onToggleOrder(contextMenu.orders.map(o => o.id))} className="text-primary hover:underline font-medium cursor-pointer">{t('bulkClearSelection')}</button>
              ) : (
                <button type="button" onClick={() => onToggleOrder(contextMenu.orders.map(o => o.id).filter(id => !selectedOrderIds.includes(id)))} className="text-primary hover:underline font-medium cursor-pointer">{t('bulkSelectAll')}</button>
              )}
            </div>

            {/* List of orders */}
            <div className="max-h-44 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
              {contextMenu.orders.map((order, oIdx) => {
                const isSelected = selectedOrderIds.includes(order.id);
                return (
                  <label 
                    key={`ctx-order-${order.id || 'order'}-${oIdx}`} 
                    className={cn(
                      "flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-xs transition-colors border",
                      isSelected 
                        ? "bg-primary/10 border-primary/30 text-foreground" 
                        : "hover:bg-muted/60 border-transparent text-muted-foreground hover:text-foreground"
                    )}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input 
                      type="checkbox" 
                      checked={isSelected}
                      onChange={(e) => {
                        e.stopPropagation();
                        onToggleOrder(order.id);
                      }}
                      className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer shrink-0"
                    />
                    <span className="flex flex-col min-w-0 flex-1 text-[13px]">
                      <span className="font-semibold text-foreground truncate">{order.orderNumber}</span>
                      <span className="text-muted-foreground tabular-nums">{num(order.volume, 1)} {t('unitM3')}, {num(order.weight)} {t('unitKg')}{order.satir ? `, ${num(order.satir)} ${t('satirUnit')}` : ''}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Routing Progress Overlay */}
      <AnimatePresence>
        {isRouting && <RoutingProgress percent={routingProgress.percent} onCancel={onCancelRouting} />}
      </AnimatePresence>
    </div>
  );
}
