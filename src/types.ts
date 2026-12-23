export interface TruckType {
  id: string;
  name: string;
  maxWeight: number;
  maxVolume: number;
  rank: number; // Higher rank means bigger truck
  /** How many trucks of this type exist (one route per truck per day). Empty = unlimited. */
  count?: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  code: string;
  weight: number;
  volume: number;
  region: string;
  satir: number;
  days: number[]; // Array of days (1-7)
  timeSlot: string;
  shippingDate?: string;
  distance?: number;
  lat: number;
  lng: number;
  routeId?: string;
  isImportedRoute?: boolean;
  status: 'in-route' | 'not-in-route';
  allowedTruckType?: string; // ID of the truck type
  warehouseType?: string; // Тип склада
  isLocked?: boolean; // Manual lock to current route
  lockedRouteId?: string;
  /**
   * Store-to-store transfer. A transfer is two orders with the same transferId:
   * 'pickup' — the truck takes the goods at this store (its own weight/volume are 0, the moved load is in transferWeight/transferVolume);
   * 'drop' — the truck brings them to this store (a normal delivery with weight/volume).
   * Both ride in one route, the pickup before the drop; every route starts and ends at the warehouse.
   */
  stopType?: 'pickup' | 'drop';
  transferId?: string;
  /** the other store of the transfer: where the goods go (pickup) or where they come from (drop) */
  transferStoreCode?: string;
  transferStoreName?: string;
  /** moved load, kept on the pickup stop for display */
  transferWeight?: number;
  transferVolume?: number;
  /** a part of an order that was bigger than a truck: the original order id, part number (1-based) and number of parts */
  splitFrom?: string;
  splitPart?: number;
  splitTotal?: number;
}

export interface Store {
  name: string;
  orders: Order[];
  totalWeight: number;
  totalVolume: number;
  totalSatir: number;
  orderCount: number;
  region: string;
  days: number[];
  timeSlots: string[];
  shippingDates: string[];
  lat: number;
  lng: number;
  focusTrigger?: number;
  warehouseTypes?: string[];
  warehouseType?: string;
  phone?: string;
  address?: string;
}

export interface Zone {
  id: string;
  name: string;
  polygon: [number, number][]; // Array of [lat, lng]
  color: string;
  isVisible: boolean;
  orderIds: string[];
}

export type RoutingSource = 'OSRM' | 'BACKUP' | 'HAVERSINE' | 'AI_GEMINI' | 'VALHALLA';

export interface Route {
  id: string;
  name: string;
  color: string;
  orderIds: string[];
  isVisible: boolean;
  distance: number; // Backward-compatible display distance (roadDistanceKm ?? straightDistanceKm)
  straightDistanceKm?: number; // Haversine / straight-line calculated distance in km
  roadDistanceKm?: number; // True road network distance from OSRM in km (undefined if unavailable/fallback)
  roadDurationMin?: number; // True road travel time in minutes from OSRM
  routingSource?: RoutingSource; // Source of distance calculation
  isImported?: boolean;
  geometry?: [number, number][];
  truckTypeId?: string;
  isRealRoad?: boolean;
  durationMinutes?: number;
  drivingDurationMin?: number;
  waitingDurationMin?: number;
  serviceDurationMin?: number;
  totalDurationMin?: number;
  isLocked?: boolean;
  qualityScore?: number; // 0..100
  qualityBreakdown?: {
    geography: number;
    volume: number;
    distance: number;
    duration: number;
    timeWindows: number;
    balance: number;
  };
  whyThisRoute?: string;
  costBreakdown?: {
    fuelCost: number;
    driverCost: number;
    vehicleCost: number;
    tollCost: number;
    totalCost: number;
  };
  isInefficient?: boolean;
  inefficientReason?: string;
  description?: string;
  aiExplanation?: string;
  driverName?: string;
  /** driver's phone for the route sheet (WhatsApp) */
  driverPhone?: string;
  /** own departure of this truck, minutes from midnight; empty = the common departure of the plan */
  departureMin?: number;
  /** 'detour': road line rebuilt around active barriers; 'blocked': the line still crosses a barrier (no detour found) */
  barrierStatus?: 'detour' | 'blocked';
  /** no truck of a fitting type is left for this route (fleet counts are set) */
  noTruck?: boolean;
}

export interface StreetGroup {
  id: string;
  name: string;
  color: string;
  createdAt?: string;
  isCollapsed?: boolean;
  thickness?: number;
  opacity?: number;
}

export interface StreetHighlight {
  id: string;
  name: string;
  color: string;
  groupId?: string;
  geoJson?: any;
  coordinates?: [number, number][];
  multiCoordinates?: [number, number][][];
  orderIds?: string[];
  source?: 'name' | 'click' | 'brush';
  createdAt?: string;
  brushRadius?: number;
  isVisible?: boolean;
  thickness?: number;
  opacity?: number;
}

export interface RouteVersion {
  id: string;
  name: string;
  routes: Route[];
  orders: Order[];
  createdAt: string;
}

export type StoreMarkerLabelOption = 'code' | 'name' | 'volume' | 'weight' | 'items';
export type StoreMarkerLabelMode = StoreMarkerLabelOption[];

/**
 * Road barrier: a closed road the router must avoid.
 * - point:  closes the road segment nearest to the point (between two intersections)
 * - street: closes a whole street (polylines taken from a highlighted street)
 * - zone:   closes every road inside a circle
 */
export type BarrierKind = 'point' | 'street' | 'zone';

export interface RoadBarrier {
  id: string;
  name: string;
  kind: BarrierKind;
  /** Anchor: snapped road point (point), centre (zone) or first street point (street) */
  lat: number;
  lng: number;
  /** zone only */
  radiusMeters?: number;
  /** street only: polylines [lat, lng] */
  path?: [number, number][][];
  /** point only: geometry of the closed road segment, for display */
  blockedSegment?: [number, number][];
  isActive: boolean;
  createdAt: string;
}

/** Store directory entry: every store ever imported from Excel (kept in the cloud database). */
export interface StoreRecord {
  /** 'c:<code>' when the store has a code, otherwise 'n:<normalized name>' */
  key: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  region?: string;
  warehouseType?: string;
  firstSeen: string;
  lastSeen: string;
  /** how many imports contained this store */
  imports: number;
  /** store directory card (Stores page); all optional */
  address?: string;
  contactPerson?: string;
  phone?: string;
  /** receiving window, e.g. "07:00 - 23:00" or "7/24" */
  receivingWindow?: string;
  /** how to drive in / unload */
  access?: string;
  /** vehicle limits (max size / weight, no trailers …) */
  vehicleLimits?: string;
  notes?: string;
  /** shop format (Supermarket, Express …) */
  format?: string;
  updatedAt?: string;
}
