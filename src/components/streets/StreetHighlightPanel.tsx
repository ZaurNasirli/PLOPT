import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Search, 
  MapPin, 
  Paintbrush, 
  MousePointerClick, 
  Trash2, 
  Eye, 
  EyeOff, 
  Plus, 
  Check, 
  RotateCcw, 
  Sparkles, 
  Route as RouteIcon,
  Sliders,
  CheckSquare,
  Square,
  AlertCircle,
  Folder,
  FolderPlus,
  ChevronDown,
  ChevronRight,
  Edit2,
  Palette,
  Layers,
  X
} from 'lucide-react';
import { Order, StreetHighlight, StreetGroup } from '../../types';
import { Button, Input } from '../common/UIComponents';
import { cn } from '../../lib/utils';
import { POPULAR_BAKU_STREETS, searchStreetByName } from '../../services/streetService';
import { useDayText } from '../../day/parts';

interface StreetHighlightPanelProps {
  orders: Order[];
  streetHighlights: StreetHighlight[];
  streetGroups: StreetGroup[];
  onAddStreetHighlight: (highlight: StreetHighlight) => void;
  onRemoveStreetHighlight: (id: string) => void;
  onToggleStreetVisibility: (id: string) => void;
  onUpdateStreet?: (streetId: string, updates: Partial<StreetHighlight>) => void;
  onClearAllStreets: () => void;
  onSelectOrders: (orderIds: string[]) => void;
  onCreateRouteFromOrders: (orderIds: string[]) => void;
  selectedOrderIds: string[];
  // Mode controls
  activeMode: 'name' | 'click' | 'brush' | null;
  onSetActiveMode: (mode: 'name' | 'click' | 'brush' | null) => void;
  // Brush props
  brushRadiusMeters: number;
  onSetBrushRadiusMeters: (radius: number) => void;
  currentBrushTrail: [number, number][];
  currentBrushOrderIds: string[];
  onSaveCurrentBrushAsStreet: () => void;
  onClearCurrentBrush: () => void;
  // Grouping handlers
  onAddGroup: (name: string, color: string) => StreetGroup;
  onUpdateGroup: (groupId: string, updates: Partial<StreetGroup>) => void;
  onDeleteGroup: (groupId: string, deleteStreets?: boolean) => void;
  onAssignStreetToGroup: (streetId: string, groupId?: string) => void;
  onBulkAssignStreetsToGroup: (streetIds: string[], groupId?: string) => void;
  // Line appearance styling
  streetLineWidth?: number;
  onSetStreetLineWidth?: (width: number) => void;
  streetLineOpacity?: number;
  onSetStreetLineOpacity?: (opacity: number) => void;
}

const COLOR_PALETTE = [
  '#3b82f6', // blue
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#8b5cf6', // purple
  '#06b6d4', // cyan
  '#ef4444', // red
  '#14b8a6', // teal
  '#f97316', // orange
  '#6366f1'  // indigo
];

export const StreetHighlightPanel: React.FC<StreetHighlightPanelProps> = ({
  orders,
  streetHighlights,
  streetGroups,
  onAddStreetHighlight,
  onRemoveStreetHighlight,
  onToggleStreetVisibility,
  onUpdateStreet,
  onClearAllStreets,
  onSelectOrders,
  onCreateRouteFromOrders,
  selectedOrderIds,
  activeMode,
  onSetActiveMode,
  brushRadiusMeters,
  onSetBrushRadiusMeters,
  currentBrushTrail,
  currentBrushOrderIds,
  onSaveCurrentBrushAsStreet,
  onClearCurrentBrush,
  onAddGroup,
  onUpdateGroup,
  onDeleteGroup,
  onAssignStreetToGroup,
  onBulkAssignStreetsToGroup,
  streetLineWidth = 6,
  onSetStreetLineWidth,
  streetLineOpacity = 0.9,
  onSetStreetLineOpacity,
}) => {
  const { t, num, count } = useDayText();
  // Method 1 (Name) state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [selectedColor, setSelectedColor] = useState(COLOR_PALETTE[0]);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Group creation state
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(COLOR_PALETTE[1]);

  // Group editing state (renaming & palette popovers)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [colorPickerGroupId, setColorPickerGroupId] = useState<string | null>(null);

  // Multi-selection of streets for bulk grouping
  const [selectedStreetIds, setSelectedStreetIds] = useState<string[]>([]);
  const [isMultiSelectActive, setIsMultiSelectActive] = useState(false);
  const [bulkColorPickerOpen, setBulkColorPickerOpen] = useState(false);

  // Group collapsed state map (collapsed by default)
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Record<string, boolean>>({});
  const [isStyleOpen, setIsStyleOpen] = useState(false);
  const [stylePopoverGroupId, setStylePopoverGroupId] = useState<string | null>(null);

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroupIds(prev => {
      const currentlyCollapsed = prev[groupId] !== false;
      return {
        ...prev,
        [groupId]: !currentlyCollapsed
      };
    });
  };

  const handleSearchAndAdd = async (queryToUse?: string) => {
    const query = (queryToUse || searchQuery).trim();
    if (!query) return;

    setIsSearching(true);
    setSearchError(null);

    try {
      const result = await searchStreetByName(query, orders);
      if (!result || result.coordinates.length < 2) {
        setSearchError(t('spNotFound'));
        setIsSearching(false);
        return;
      }

      const newHighlight: StreetHighlight = {
        id: `street-${Date.now()}`,
        name: result.name,
        color: selectedColor,
        coordinates: result.coordinates,
        multiCoordinates: result.multiCoordinates,
        orderIds: result.orders.map(o => o.id),
        source: 'name',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isVisible: true
      };

      onAddStreetHighlight(newHighlight);
      if (result.orders.length > 0) {
        onSelectOrders(result.orders.map(o => o.id));
      }
      setSearchQuery('');
    } catch (_e) {
      setSearchError(t('msStreetFailed'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreateGroupSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newGroupName.trim()) return;

    const group = onAddGroup(newGroupName.trim(), newGroupColor);
    // If there were selected streets, automatically assign them to the new group
    if (selectedStreetIds.length > 0) {
      onBulkAssignStreetsToGroup(selectedStreetIds, group.id);
      setSelectedStreetIds([]);
    }

    setNewGroupName('');
    setIsCreatingGroup(false);
  };

  const handleStartRenameGroup = (group: StreetGroup) => {
    setEditingGroupId(group.id);
    setEditingGroupName(group.name);
  };

  const handleSaveRenameGroup = (groupId: string) => {
    if (editingGroupName.trim()) {
      onUpdateGroup(groupId, { name: editingGroupName.trim() });
    }
    setEditingGroupId(null);
    setEditingGroupName('');
  };

  const handleToggleStreetSelection = (streetId: string) => {
    setSelectedStreetIds(prev => 
      prev.includes(streetId) ? prev.filter(id => id !== streetId) : [...prev, streetId]
    );
  };

  const handleSelectAllStreets = () => {
    if (selectedStreetIds.length === streetHighlights.length) {
      setSelectedStreetIds([]);
    } else {
      setSelectedStreetIds(streetHighlights.map(s => s.id));
    }
  };

  // Orders calculation for brush
  const brushedOrders = orders.filter(o => currentBrushOrderIds.includes(o.id));
  const brushWeight = brushedOrders.reduce((sum, o) => sum + o.weight, 0);
  const brushVolume = brushedOrders.reduce((sum, o) => sum + o.volume, 0);

  // Total orders in all highlighted streets
  const allHighlightedOrderIds = Array.from(
    new Set(streetHighlights.filter(s => s.isVisible !== false).flatMap(s => s.orderIds || []))
  );

  // Grouped and ungrouped lists
  const ungroupedStreets = streetHighlights.filter(s => !s.groupId);

  return (
    <div className="p-4 space-y-4 overflow-y-auto flex-1 scrollbar-thin w-full overflow-x-hidden">
      {/* Header with clear description */}
      <div className="space-y-1 border-b pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <MapPin size={16} />
            </div>
            <h3 className="text-sm font-bold">{t('spTitle')}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
              {count('spStreets', streetHighlights.length)}
            </span>
            {streetGroups.length > 0 && (
              <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                {count('spGroups', streetGroups.length)}
              </span>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {t('spLead')}
        </p>
      </div>

      {/* Methods & Style Selector Switcher */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-muted/50 rounded-xl border">
        {/* Method 1: Search by Name */}
        <button
          onClick={() => onSetActiveMode(activeMode === 'name' ? null : 'name')}
          className={cn(
            "flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-medium transition-all gap-1 text-center",
            activeMode === 'name' 
              ? "bg-background text-primary shadow-sm font-bold border border-primary/20" 
              : "text-muted-foreground hover:text-foreground hover:bg-background/50"
          )}
        >
          <Search size={14} className={activeMode === 'name' ? "text-primary" : ""} />
          <span className="truncate w-full">{t('spByName')}</span>
        </button>

        {/* Method 2: Click on Map */}
        <button
          onClick={() => onSetActiveMode(activeMode === 'click' ? null : 'click')}
          className={cn(
            "flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-medium transition-all gap-1 text-center",
            activeMode === 'click' 
              ? "bg-background text-primary shadow-sm font-bold border border-primary/20" 
              : "text-muted-foreground hover:text-foreground hover:bg-background/50"
          )}
        >
          <MousePointerClick size={14} className={activeMode === 'click' ? "text-primary" : ""} />
          <span className="truncate w-full">{t('spByClick')}</span>
        </button>

        {/* Method 3: Brush */}
        <button
          onClick={() => onSetActiveMode(activeMode === 'brush' ? null : 'brush')}
          className={cn(
            "flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-medium transition-all gap-1 text-center",
            activeMode === 'brush' 
              ? "bg-background text-primary shadow-sm font-bold border border-primary/20" 
              : "text-muted-foreground hover:text-foreground hover:bg-background/50"
          )}
        >
          <Paintbrush size={14} className={activeMode === 'brush' ? "text-primary" : ""} />
          <span className="truncate w-full">{t('spByBrush')}</span>
        </button>

        {/* Line Style Toggle Button */}
        <button
          onClick={() => setIsStyleOpen(!isStyleOpen)}
          className={cn(
            "flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-medium transition-all gap-1 text-center",
            isStyleOpen 
              ? "bg-primary text-primary-foreground shadow-sm font-bold border border-primary" 
              : "text-muted-foreground hover:text-foreground hover:bg-background/50"
          )}
          title={t('spLinesHint')}
        >
          <Sliders size={14} className={isStyleOpen ? "text-primary-foreground" : ""} />
          <span className="truncate w-full">{t('spLines')}</span>
        </button>
      </div>

      {/* METHOD 1: NAME SEARCH PANEL */}
      <AnimatePresence>
        {activeMode === 'name' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-3 rounded-xl border bg-card space-y-3 shadow-sm overflow-hidden"
          >
            {/* Input and Action */}
            <div className="flex gap-1.5">
              <Input
                placeholder={t('spNameHint')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchAndAdd()}
                className="h-8 text-xs flex-1"
              />
              <Button
                size="sm"
                className="h-8 px-3 text-xs gap-1"
                onClick={() => handleSearchAndAdd()}
                disabled={isSearching || !searchQuery.trim()}
              >
                {isSearching ? <Sparkles size={13} className="animate-spin" /> : <Plus size={13} />}
                <span>{t('spAdd')}</span>
              </Button>
            </div>

            {searchError && (
              <div className="flex items-start gap-1.5 text-[10px] text-destructive bg-destructive/10 p-2 rounded-lg">
                <AlertCircle size={13} className="shrink-0 mt-0.5" />
                <span>{searchError}</span>
              </div>
            )}

            {/* Color selection for added street */}
            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground font-medium">{t('spColor')}</span>
              <div className="flex items-center gap-1.5">
                {COLOR_PALETTE.slice(0, 7).map((color, cIdx) => (
                  <button
                    key={`color-palette-item-${color}-${cIdx}`}
                    onClick={() => setSelectedColor(color)}
                    className={cn(
                      "w-5 h-5 rounded-full transition-transform",
                      selectedColor === color ? "scale-125 ring-2 ring-foreground ring-offset-1" : "hover:scale-110"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Popular Baku Streets suggestions */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[10px] text-muted-foreground font-medium">{t('spPopular')}</span>
              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-1">
                {POPULAR_BAKU_STREETS.map((st, stIdx) => (
                  <button
                    key={`popular-st-${st.name}-${stIdx}`}
                    onClick={() => handleSearchAndAdd(st.name)}
                    disabled={isSearching}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-muted/80 hover:bg-primary/10 hover:text-primary hover:border-primary/30 border text-left truncate max-w-[190px] transition-colors"
                    title={st.name}
                  >
                    {st.name.split('(')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* METHOD 2: CLICK ON MAP PANEL */}
      <AnimatePresence>
        {activeMode === 'click' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-3 rounded-xl border bg-card space-y-2 shadow-sm overflow-hidden"
          >
            <p className="text-[13px] leading-snug">{t('spClickLead')}</p>
            <div className="flex justify-end pt-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
                onClick={() => onSetActiveMode(null)}
              >
                {t('mpZoneDone')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* METHOD 3: BRUSH PANEL */}
      <AnimatePresence>
        {activeMode === 'brush' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-3 rounded-xl border bg-card space-y-3 shadow-sm overflow-hidden"
          >
            <p className="text-[13px] leading-snug">{t('mpBrush')}</p>
            <label className="block space-y-1.5 text-[12.5px]">
              <span className="flex items-center justify-between"><span className="text-muted-foreground">{t('spRadius')}</span><b className="font-semibold tabular-nums">{brushRadiusMeters} {t('unitM')}</b></span>
              <input
                type="range"
                min="20"
                max="300"
                step="10"
                value={brushRadiusMeters}
                onChange={(e) => onSetBrushRadiusMeters(Number(e.target.value))}
                className="w-full accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
              />
            </label>

            {/* Live Brush Stats */}
            {currentBrushTrail.length > 0 && (
              <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 space-y-2">
                <div className="text-[13px]">
                  <b className="font-semibold">{t('spStroke')}</b>: {count('dayOrders', currentBrushOrderIds.length)}, {num(brushVolume, 1)} {t('unitM3')}, {num(brushWeight)} {t('unitKg')}
                </div>

                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    className="flex-1 h-7 text-[10px] gap-1"
                    onClick={onSaveCurrentBrushAsStreet}
                  >
                    <Check size={13} /> {t('mpBrushSave')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[10px] px-2 text-destructive hover:bg-destructive/10"
                    onClick={onClearCurrentBrush}
                    title={t('mpBrushReset')}
                    aria-label={t('mpBrushReset')}
                  >
                    <RotateCcw size={12} />
                  </Button>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
                onClick={() => onSetActiveMode(null)}
              >
                {t('mpZoneDone')}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LINE APPEARANCE: THICKNESS & BRIGHTNESS CONTROLS (COLLAPSIBLE) */}
      <AnimatePresence>
        {isStyleOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-3 bg-muted/40 border rounded-xl space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sliders size={14} className="text-primary" />
                  <span className="text-xs font-bold text-foreground">{t('spLineAll')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSetStreetLineWidth?.(6);
                      onSetStreetLineOpacity?.(0.9);
                    }}
                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors px-1.5 py-0.5 rounded hover:bg-muted"
                  >
                    <RotateCcw size={10} />
                    <span>{t('flNoFilters')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsStyleOpen(false)}
                    className="text-muted-foreground hover:text-foreground p-0.5 rounded hover:bg-muted"
                    title={t('btnClose')}
                    aria-label={t('btnClose')}
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>

              {/* Thickness Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground font-medium">{t('spThick')}</span>
                  <span className="font-bold text-foreground px-1.5 py-0.2 rounded bg-background border text-[10px]">
                    {streetLineWidth || 6} px
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="2"
                    max="16"
                    step="1"
                    value={streetLineWidth || 6}
                    onChange={(e) => onSetStreetLineWidth?.(Number(e.target.value))}
                    className="flex-1 accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-1 pt-0.5">
                  {[3, 6, 9, 12, 16].map((w, wIdx) => (
                    <button
                      key={`brush-w-btn-${w}-${wIdx}`}
                      type="button"
                      onClick={() => onSetStreetLineWidth?.(w)}
                      className={cn(
                        "flex-1 py-0.5 rounded text-[9px] font-semibold transition-all border",
                        (streetLineWidth || 6) === w 
                          ? "bg-primary text-primary-foreground border-primary shadow-xs" 
                          : "bg-background hover:bg-muted text-muted-foreground border-border"
                      )}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Brightness / Opacity Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground font-medium">{t('spBright')}</span>
                  <span className="font-bold text-foreground px-1.5 py-0.2 rounded bg-background border text-[10px]">
                    {Math.round((streetLineOpacity !== undefined ? streetLineOpacity : 0.9) * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0.2"
                    max="1.0"
                    step="0.05"
                    value={streetLineOpacity !== undefined ? streetLineOpacity : 0.9}
                    onChange={(e) => onSetStreetLineOpacity?.(Number(e.target.value))}
                    className="flex-1 accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-1 pt-0.5">
                  {[0.4, 0.6, 0.8, 0.9, 1.0].map((op, opIdx) => (
                    <button
                      key={`brush-op-btn-${op}-${opIdx}`}
                      type="button"
                      onClick={() => onSetStreetLineOpacity?.(op)}
                      className={cn(
                        "flex-1 py-0.5 rounded text-[9px] font-semibold transition-all border",
                        Math.abs((streetLineOpacity !== undefined ? streetLineOpacity : 0.9) - op) < 0.03
                          ? "bg-primary text-primary-foreground border-primary shadow-xs" 
                          : "bg-background hover:bg-muted text-muted-foreground border-border"
                      )}
                    >
                      {Math.round(op * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Visual Line Preview */}
              <div className="pt-1 flex items-center justify-between px-2.5 py-1.5 bg-background rounded-lg border">
                <span className="text-[10px] text-muted-foreground font-medium">{t('spSample')}</span>
                <div className="flex-1 max-w-[170px] h-7 flex items-center justify-center relative px-2">
                  <div 
                    style={{
                      width: '100%',
                      height: `${Math.max(streetLineWidth || 6, 2)}px`,
                      backgroundColor: selectedColor || '#3b82f6',
                      opacity: streetLineOpacity !== undefined ? streetLineOpacity : 0.9,
                      borderRadius: '9999px',
                      boxShadow: `0 0 ${(streetLineWidth || 6) * 1.6}px ${selectedColor || '#3b82f6'}`
                    }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* GROUPING MANAGEMENT HEADER & BUTTONS */}
      <div className="space-y-2 pt-1 border-t">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <Layers size={14} className="text-primary" />
            <h4 className="text-xs font-bold text-foreground">{t('spGroupsTitle')}</h4>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-7 px-2 text-[10px] gap-1 whitespace-nowrap",
                isMultiSelectActive && "bg-primary/10 border-primary text-primary"
              )}
              onClick={() => {
                setIsMultiSelectActive(!isMultiSelectActive);
                if (isMultiSelectActive) setSelectedStreetIds([]);
              }}
              title={t('spPickHint')}
            >
              <CheckSquare size={11} />
              <span>{isMultiSelectActive ? t('bulkClearSelection') : t('spPick')}</span>
            </Button>

            <Button
              size="sm"
              className="h-7 px-2 text-[10px] gap-1 whitespace-nowrap bg-primary/90 hover:bg-primary"
              onClick={() => setIsCreatingGroup(!isCreatingGroup)}
            >
              <FolderPlus size={12} />
              <span>{t('spNewGroup')}</span>
            </Button>
          </div>
        </div>

        {/* INLINE CREATE GROUP FORM */}
        <AnimatePresence>
          {isCreatingGroup && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleCreateGroupSubmit}
              className="p-3 rounded-xl border bg-muted/40 space-y-2.5 overflow-hidden"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <FolderPlus size={13} className="text-primary" />
                  {t('spNewGroup')}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreatingGroup(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X size={13} />
                </button>
              </div>

              <Input
                placeholder={t('spGroupName')}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="h-8 text-xs"
                autoFocus
              />

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-medium">
                  <span>{t('spGroupColor')}</span>
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: newGroupColor }} />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {COLOR_PALETTE.map((c, cIdx) => (
                    <button
                      key={`new-group-color-${c}-${cIdx}`}
                      type="button"
                      onClick={() => setNewGroupColor(c)}
                      className={cn(
                        "w-5 h-5 rounded-full transition-all",
                        newGroupColor === c ? "scale-125 ring-2 ring-foreground ring-offset-1" : "hover:scale-110 opacity-80 hover:opacity-100"
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {selectedStreetIds.length > 0 && (
                <div className="text-[10px] text-primary bg-primary/10 px-2 py-1 rounded">
                  {t('spGroupTakes', { n: selectedStreetIds.length })}
                </div>
              )}

              <div className="flex gap-2 justify-end pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs px-2.5"
                  onClick={() => setIsCreatingGroup(false)}
                >
                  {t('btnCancel')}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-7 text-xs px-3 gap-1"
                  disabled={!newGroupName.trim()}
                >
                  <Check size={12} /> {t('spCreateGroup')}
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* BULK ACTIONS TOOLBAR (when streets are selected via checkboxes) */}
        {selectedStreetIds.length > 0 && (
          <div className="p-2.5 rounded-xl border border-primary/30 bg-primary/10 space-y-2 animate-in fade-in">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-primary flex items-center gap-1.5">
                <CheckSquare size={13} />
                {t('spPicked', { n: selectedStreetIds.length })}
              </span>
              <button
                onClick={handleSelectAllStreets}
                className="text-[10px] text-primary hover:underline font-medium"
              >
                {selectedStreetIds.length === streetHighlights.length ? t('bulkClearSelection') : t('bulkSelectAll')}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <div className="flex-1 min-w-[130px]">
                <select
                  className="w-full h-7 rounded border bg-background text-[11px] px-2 font-medium"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__new__') {
                      setIsCreatingGroup(true);
                    } else if (val === '__none__') {
                      onBulkAssignStreetsToGroup(selectedStreetIds, undefined);
                      setSelectedStreetIds([]);
                    } else if (val) {
                      onBulkAssignStreetsToGroup(selectedStreetIds, val);
                      setSelectedStreetIds([]);
                    }
                  }}
                  defaultValue=""
                >
                  <option value="" disabled>{t('spToGroup')}</option>
                  {streetGroups.map((g, gIdx) => (
                    <option key={`bulk-street-group-opt-${g.id || 'grp'}-${gIdx}`} value={g.id}>{g.name}</option>
                  ))}
                  <option value="__none__">{t('spOutOfGroup')}</option>
                  <option value="__new__">{t('spNewGroup')}</option>
                </select>
              </div>

              {/* Quick bulk color palette */}
              <div className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[10px] gap-1"
                  onClick={() => setBulkColorPickerOpen(!bulkColorPickerOpen)}
                >
                  <Palette size={12} />
                  <span>{t('spColor')}</span>
                </Button>
                {bulkColorPickerOpen && (
                  <div className="absolute right-0 top-8 z-30 p-2 bg-popover rounded-lg border shadow-lg grid grid-cols-5 gap-1.5 w-36">
                    {COLOR_PALETTE.map((c, cIdx) => (
                      <button
                        key={`bulk-picker-color-${c}-${cIdx}`}
                        className="w-5 h-5 rounded-full hover:scale-125 transition-transform"
                        style={{ backgroundColor: c }}
                        onClick={() => {
                          if (onUpdateStreet) {
                            (selectedStreetIds || []).forEach(id => onUpdateStreet(id, { color: c }));
                          }
                          setBulkColorPickerOpen(false);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <Button
                variant="destructive"
                size="sm"
                className="h-7 px-2 text-[10px]"
                onClick={() => {
                  (selectedStreetIds || []).forEach(id => onRemoveStreetHighlight(id));
                  setSelectedStreetIds([]);
                }}
                title={t('spDeletePicked')}
                aria-label={t('spDeletePicked')}
              >
                <Trash2 size={12} />
              </Button>
            </div>
          </div>
        )}

        {/* LIST OF GROUPS AND STREETS */}
        {streetHighlights.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center space-y-2 bg-muted/20 border border-dashed rounded-xl">
            <RouteIcon className="w-8 h-8 text-muted-foreground/40" />
            <p className="text-[11px] text-muted-foreground">
              {t('spNone')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Header with expand/collapse all groups controls */}
            {streetGroups.length > 1 && (
              <div className="flex items-center justify-end gap-2 text-[10px] text-muted-foreground px-1 pb-0.5">
                <button
                  type="button"
                  className="text-primary hover:underline font-semibold cursor-pointer"
                  onClick={() => {
                    const allExpanded: Record<string, boolean> = {};
                    streetGroups.forEach(g => { allExpanded[g.id] = false; });
                    setCollapsedGroupIds(allExpanded);
                  }}
                >
                  {t('spOpenAll')}
                </button>
                <button
                  type="button"
                  className="text-primary hover:underline font-semibold cursor-pointer"
                  onClick={() => {
                    const allCollapsed: Record<string, boolean> = {};
                    streetGroups.forEach(g => { allCollapsed[g.id] = true; });
                    setCollapsedGroupIds(allCollapsed);
                  }}
                >
                  {t('spCloseAll')}
                </button>
              </div>
            )}

            {/* RENDER EACH GROUP */}
            {streetGroups.map((group, gIdx) => {
              const groupStreets = streetHighlights.filter(s => s.groupId === group.id);
              const isCollapsed = collapsedGroupIds[group.id] !== false;
              const groupOrders = orders.filter(o => 
                groupStreets.flatMap(s => s.orderIds || []).includes(o.id)
              );
              const groupVolume = groupOrders.reduce((sum, o) => sum + o.volume, 0);
              const allVisible = groupStreets.length > 0 && groupStreets.every(s => s.isVisible !== false);

              return (
                <div
                  key={`street-group-${group.id}-${gIdx}`}
                  className="rounded-xl border bg-card shadow-sm overflow-hidden transition-all"
                  style={{ borderLeftWidth: 4, borderLeftColor: group.color }}
                >
                  {/* GROUP HEADER */}
                  <div className="p-2.5 bg-muted/30 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {/* Collapse toggle */}
                      <button
                        onClick={() => toggleGroupCollapse(group.id)}
                        className="text-muted-foreground hover:text-foreground transition-transform"
                      >
                        {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                      </button>

                      {/* Group Color Swatch & Palette trigger */}
                      <div className="relative">
                        <button
                          onClick={() => setColorPickerGroupId(colorPickerGroupId === group.id ? null : group.id)}
                          className="w-4 h-4 rounded-full shadow-sm ring-1 ring-border hover:scale-125 transition-transform"
                          style={{ backgroundColor: group.color }}
                          title={t('spGroupColor')}
                        />
                        {/* Inline color picker popup */}
                        {colorPickerGroupId === group.id && (
                          <div className="absolute left-0 top-6 z-30 p-2 bg-popover rounded-xl border shadow-xl grid grid-cols-5 gap-1.5 w-36 animate-in fade-in zoom-in-95">
                            {COLOR_PALETTE.map((c, cIdx) => (
                              <button
                                key={`edit-grp-color-${c}-${cIdx}`}
                                className={cn(
                                  "w-5 h-5 rounded-full transition-transform",
                                  group.color === c ? "scale-125 ring-2 ring-foreground" : "hover:scale-110"
                                )}
                                style={{ backgroundColor: c }}
                                onClick={() => {
                                  onUpdateGroup(group.id, { color: c });
                                  setColorPickerGroupId(null);
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Editable Name */}
                      {editingGroupId === group.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={editingGroupName}
                            onChange={(e) => setEditingGroupName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSaveRenameGroup(group.id)}
                            className="h-6 text-xs px-1.5 rounded border bg-background font-bold w-32"
                            autoFocus
                          />
                          <button
                            onClick={() => handleSaveRenameGroup(group.id)}
                            className="text-primary hover:opacity-80 p-0.5"
                          >
                            <Check size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h5 
                            className="text-xs font-bold truncate text-foreground cursor-pointer hover:text-primary"
                            onClick={() => handleStartRenameGroup(group)}
                            title={t('spGroupRename')}
                          >
                            {group.name}
                          </h5>
                          <button
                            onClick={() => handleStartRenameGroup(group)}
                            className="text-muted-foreground/60 hover:text-foreground"
                            title={t('spGroupRename')}
                          >
                            <Edit2 size={11} />
                          </button>
                        </div>
                      )}

                    </div>

                    {/* Group Header Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Group line style settings */}
                      <div className="relative">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "h-6 w-6 text-muted-foreground hover:text-foreground",
                            stylePopoverGroupId === group.id && "text-primary bg-primary/10"
                          )}
                          onClick={() => setStylePopoverGroupId(stylePopoverGroupId === group.id ? null : group.id)}
                          title={t('spThick')}
                          aria-label={t('spThick')}
                        >
                          <Sliders size={12} />
                        </Button>
                        {stylePopoverGroupId === group.id && (
                          <div className="absolute right-0 top-7 z-30 p-2.5 bg-popover rounded-xl border shadow-xl w-52 space-y-2 animate-in fade-in zoom-in-95 text-[10px]">
                            <div className="flex items-center justify-between font-bold text-foreground">
                              <span>{t('spThick')}: {group.thickness || streetLineWidth || 6} px</span>
                              <button
                                onClick={() => setStylePopoverGroupId(null)}
                                className="text-muted-foreground hover:text-foreground"
                                aria-label={t('btnClose')}
                              >
                                <X size={12} />
                              </button>
                            </div>
                            <div className="flex gap-1">
                              {[3, 6, 9, 12, 16].map((w, wIdx) => (
                                <button
                                  key={`grp-thickness-btn-${w}-${wIdx}`}
                                  type="button"
                                  onClick={() => onUpdateGroup(group.id, { thickness: w })}
                                  className={cn(
                                    "flex-1 py-0.5 rounded text-[9px] font-semibold border transition-all",
                                    (group.thickness || streetLineWidth || 6) === w
                                      ? "bg-primary text-primary-foreground border-primary"
                                      : "bg-background hover:bg-muted text-muted-foreground border-border"
                                  )}
                                >
                                  {w}px
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Toggle visibility of whole group */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          const newVis = !allVisible;
                          (groupStreets || []).forEach(s => {
                            if (s.isVisible !== newVis) onToggleStreetVisibility(s.id);
                          });
                        }}
                        title={allVisible ? t('spGroupHide') : t('spGroupShow')}
                        aria-label={allVisible ? t('spGroupHide') : t('spGroupShow')}
                      >
                        {allVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </Button>

                      {/* Select all orders of group */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        onClick={() => onSelectOrders(groupOrders.map(o => o.id))}
                        disabled={groupOrders.length === 0}
                        title={t('spGroupOrders')}
                        aria-label={t('spGroupOrders')}
                      >
                        <CheckSquare size={13} />
                      </Button>

                      {/* Create route from group */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        onClick={() => onCreateRouteFromOrders(groupOrders.map(o => o.id))}
                        disabled={groupOrders.length === 0}
                        title={t('spGroupRoute')}
                        aria-label={t('spGroupRoute')}
                      >
                        <Plus size={13} />
                      </Button>

                      {/* Delete group */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive hover:bg-destructive/10"
                        onClick={() => onDeleteGroup(group.id, false)}
                        title={t('spGroupDelete')}
                        aria-label={t('spGroupDelete')}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>

                  <p className="px-2.5 pb-2 -mt-1 bg-muted/30 text-[12.5px] text-muted-foreground">
                    {[count('spStreets', groupStreets.length), count('dayOrders', groupOrders.length), groupOrders.length > 0 && `${num(groupVolume, 1)} ${t('unitM3')}`].filter(Boolean).join(', ')}
                  </p>

                  {/* GROUP BODY (LIST OF STREETS) */}
                  {!isCollapsed && (
                    <div className="p-2 space-y-2">
                      {groupStreets.length === 0 ? (
                        <div className="p-3 text-center text-[10.5px] text-muted-foreground bg-muted/10 rounded-lg">
                          {t('spGroupEmpty')}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {groupStreets.map((street, sIdx) => {
                            const streetOrders = orders.filter(o => (street.orderIds || []).includes(o.id));
                            const isSelected = selectedStreetIds.includes(street.id);

                            return (
                              <StreetCardItem
                                key={`group-street-${street.id || 'st'}-${sIdx}`}
                                street={street}
                                orders={orders}
                                streetGroups={streetGroups}
                                isMultiSelectActive={isMultiSelectActive}
                                isSelected={isSelected}
                                onToggleSelect={() => handleToggleStreetSelection(street.id)}
                                onToggleVisibility={() => onToggleStreetVisibility(street.id)}
                                onRemove={() => onRemoveStreetHighlight(street.id)}
                                onAssignGroup={(gid) => onAssignStreetToGroup(street.id, gid)}
                                onSelectOrders={() => onSelectOrders(streetOrders.map(o => o.id))}
                                onCreateRoute={() => onCreateRouteFromOrders(streetOrders.map(o => o.id))}
                                selectedOrderIds={selectedOrderIds}
                                onUpdateStreet={(updates) => onUpdateStreet(street.id, updates)}
                                globalLineWidth={streetLineWidth}
                                globalLineOpacity={streetLineOpacity}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* UNGROUPED STREETS SECTION */}
            {ungroupedStreets.length > 0 && (
              <div className="rounded-xl border bg-card/60 shadow-sm overflow-hidden">
                <div className="p-2.5 bg-muted/20 flex items-center justify-between border-b">
                  <div className="flex items-center gap-1.5">
                    <Folder size={13} className="text-muted-foreground" />
                    <h5 className="text-xs font-semibold text-foreground">
                      {streetGroups.length > 0 ? t('spUngrouped') : t('spAll')} <span className="font-normal text-muted-foreground">{ungroupedStreets.length}</span>
                    </h5>
                  </div>

                  {streetGroups.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] px-2 text-primary hover:bg-primary/10"
                      onClick={() => {
                        setSelectedStreetIds(ungroupedStreets.map(s => s.id));
                        setIsCreatingGroup(true);
                      }}
                    >
                      {t('spGroupThese')}
                    </Button>
                  )}
                </div>

                <div className="p-2 space-y-1.5">
                  {ungroupedStreets.map((street, sIdx) => {
                    const streetOrders = orders.filter(o => (street.orderIds || []).includes(o.id));
                    const isSelected = selectedStreetIds.includes(street.id);

                    return (
                      <StreetCardItem
                        key={`ungrouped-street-${street.id || 'st'}-${sIdx}`}
                        street={street}
                        orders={orders}
                        streetGroups={streetGroups}
                        isMultiSelectActive={isMultiSelectActive}
                        isSelected={isSelected}
                        onToggleSelect={() => handleToggleStreetSelection(street.id)}
                        onToggleVisibility={() => onToggleStreetVisibility(street.id)}
                        onRemove={() => onRemoveStreetHighlight(street.id)}
                        onAssignGroup={(gid) => onAssignStreetToGroup(street.id, gid)}
                        onSelectOrders={() => onSelectOrders(streetOrders.map(o => o.id))}
                        onCreateRoute={() => onCreateRouteFromOrders(streetOrders.map(o => o.id))}
                        selectedOrderIds={selectedOrderIds}
                        onUpdateStreet={(updates) => onUpdateStreet(street.id, updates)}
                        globalLineWidth={streetLineWidth}
                        globalLineOpacity={streetLineOpacity}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Global actions when multiple streets highlighted */}
        {streetHighlights.length > 0 && (
          <div className="p-3 bg-muted/30 border rounded-xl space-y-2 mt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">{t('spTotal')}</span>
              <span className="font-bold text-primary">{count('dayOrders', allHighlightedOrderIds.length)}</span>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 h-8 text-xs font-semibold gap-1.5"
                onClick={() => onSelectOrders(allHighlightedOrderIds)}
                disabled={allHighlightedOrderIds.length === 0}
              >
                <CheckSquare size={13} />
                <span>{t('spPickAllOrders')}</span>
              </Button>
              <Button
                size="sm"
                className="flex-1 h-8 text-xs font-semibold gap-1.5"
                onClick={() => onCreateRouteFromOrders(allHighlightedOrderIds)}
                disabled={allHighlightedOrderIds.length === 0}
              >
                <Sparkles size={13} />
                <span>{t('spMakeRoute')}</span>
              </Button>
            </div>

            <div className="pt-1 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[10px] text-destructive hover:bg-destructive/10"
                onClick={onClearAllStreets}
              >
                {t('spClearAll')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface StreetCardItemProps {
  street: StreetHighlight;
  orders: Order[];
  streetGroups: StreetGroup[];
  isMultiSelectActive: boolean;
  isSelected: boolean;
  onToggleSelect: () => void;
  onToggleVisibility: () => void;
  onRemove: () => void;
  onAssignGroup: (groupId?: string) => void;
  onSelectOrders: () => void;
  onCreateRoute: () => void;
  selectedOrderIds: string[];
  onUpdateStreet?: (updates: Partial<StreetHighlight>) => void;
  globalLineWidth?: number;
  globalLineOpacity?: number;
}

const StreetCardItem: React.FC<StreetCardItemProps> = ({
  street,
  orders,
  streetGroups,
  isMultiSelectActive,
  isSelected,
  onToggleSelect,
  onToggleVisibility,
  onRemove,
  onAssignGroup,
  onSelectOrders,
  onCreateRoute,
  selectedOrderIds,
  onUpdateStreet,
  globalLineWidth = 6,
  globalLineOpacity = 0.9,
}) => {
  const { t, num, count } = useDayText();
  const [isCustomStyleOpen, setIsCustomStyleOpen] = useState(false);
  const streetOrders = orders.filter(o => (street.orderIds || []).includes(o.id));
  const isOrdersSelected = streetOrders.length > 0 && streetOrders.every(o => selectedOrderIds.includes(o.id));
  const volume = streetOrders.reduce((sum, o) => sum + o.volume, 0);
  const effectiveWidth = street.thickness || globalLineWidth;
  const effectiveOpacity = street.opacity !== undefined ? street.opacity : globalLineOpacity;

  return (
    <div
      className={cn(
        "p-2.5 rounded-lg border bg-card hover:border-primary/40 transition-all space-y-1.5 shadow-2xs group",
        street.isVisible === false && "opacity-60 bg-muted/20",
        isSelected && "border-primary/60 bg-primary/5 ring-1 ring-primary/30"
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex items-start gap-2 min-w-0">
          {/* Checkbox for multi-selection */}
          {isMultiSelectActive && (
            <button
              onClick={onToggleSelect}
              className="mt-0.5 text-primary hover:opacity-80 shrink-0"
            >
              {isSelected ? <CheckSquare size={14} className="text-primary" /> : <Square size={14} className="text-muted-foreground" />}
            </button>
          )}

          {/* Color Indicator */}
          <div
            className="w-3 h-3 rounded-full mt-0.5 shrink-0 shadow-xs ring-1 ring-border"
            style={{ backgroundColor: street.color }}
          />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h6 className="text-[11.5px] font-bold truncate text-foreground" title={street.name}>
                {street.name}
              </h6>
              {street.thickness !== undefined && (
                <span className="text-[8.5px] px-1 py-0.2 rounded bg-primary/10 text-primary font-bold">
                  {street.thickness}px
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[9.5px] text-muted-foreground mt-0.5">
              <span>{count('dayOrders', streetOrders.length)}, {num(volume, 1)} {t('unitM3')}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* Per-line style trigger */}
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "h-6 w-6 transition-colors",
              isCustomStyleOpen ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground",
              (street.thickness !== undefined || street.opacity !== undefined) && "text-primary"
            )}
            onClick={() => setIsCustomStyleOpen(!isCustomStyleOpen)}
            title={t('spLineOne')}
            aria-label={t('spLineOne')}
          >
            <Sliders size={12} />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-foreground"
            onClick={onToggleVisibility}
            title={street.isVisible !== false ? t('spHide') : t('spShow')}
            aria-label={street.isVisible !== false ? t('spHide') : t('spShow')}
          >
            {street.isVisible !== false ? <Eye size={12} /> : <EyeOff size={12} />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-destructive hover:bg-destructive/10"
            onClick={onRemove}
            title={t('spDelete')}
            aria-label={t('spDelete')}
          >
            <Trash2 size={12} />
          </Button>
        </div>
      </div>

      {/* PER-LINE INDIVIDUAL STYLE EDITOR (COLLAPSIBLE) */}
      {isCustomStyleOpen && (
        <div className="p-2.5 bg-muted/40 rounded-lg border space-y-2 text-[10px] animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between font-semibold">
            <span className="text-foreground">{t('spLineOne')}</span>
            {(street.thickness !== undefined || street.opacity !== undefined) && (
              <button
                type="button"
                onClick={() => onUpdateStreet?.({ thickness: undefined, opacity: undefined })}
                className="text-[9px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
              >
                <RotateCcw size={9} />
                <span>{t('spAsAll')}</span>
              </button>
            )}
          </div>

          {/* Individual thickness */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-muted-foreground">
              <span>{t('spThick')}</span>
              <span className="font-bold text-foreground bg-background px-1.5 py-0.2 rounded border text-[9.5px]">
                {street.thickness ?? globalLineWidth} px
              </span>
            </div>
            <input
              type="range"
              min="2"
              max="16"
              step="1"
              value={street.thickness ?? globalLineWidth}
              onChange={(e) => onUpdateStreet?.({ thickness: Number(e.target.value) })}
              className="w-full accent-primary h-1 bg-muted rounded cursor-pointer"
            />
            <div className="flex gap-1 pt-0.5">
              {[3, 6, 9, 12, 16].map((w, wIdx) => (
                <button
                  key={`card-w-${w}-${wIdx}`}
                  type="button"
                  onClick={() => onUpdateStreet?.({ thickness: w })}
                  className={cn(
                    "flex-1 py-0.5 rounded text-[9px] font-semibold border transition-all",
                    (street.thickness ?? globalLineWidth) === w
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:bg-muted text-muted-foreground border-border"
                  )}
                >
                  {w}px
                </button>
              ))}
            </div>
          </div>

          {/* Individual opacity */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-muted-foreground">
              <span>{t('spBright')}</span>
              <span className="font-bold text-foreground bg-background px-1.5 py-0.2 rounded border text-[9.5px]">
                {Math.round((street.opacity ?? globalLineOpacity) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.2"
              max="1.0"
              step="0.05"
              value={street.opacity ?? globalLineOpacity}
              onChange={(e) => onUpdateStreet?.({ opacity: Number(e.target.value) })}
              className="w-full accent-primary h-1 bg-muted rounded cursor-pointer"
            />
          </div>

          {/* Individual color */}
          <div className="space-y-1">
            <span className="text-muted-foreground block">{t('spColor')}</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {COLOR_PALETTE.map((c, cIdx) => (
                <button
                  key={`card-color-${c}-${cIdx}`}
                  type="button"
                  className={cn(
                    "w-4 h-4 rounded-full transition-transform ring-1 ring-border",
                    street.color === c ? "scale-125 ring-2 ring-foreground" : "hover:scale-110"
                  )}
                  style={{ backgroundColor: c }}
                  onClick={() => onUpdateStreet?.({ color: c })}
                  title={c}
                />
              ))}
            </div>
          </div>

          {/* Preview of this line */}
          <div className="pt-1 flex items-center justify-between px-2 py-1 bg-background rounded border">
            <span className="text-[9px] text-muted-foreground">{t('spSample')}</span>
            <div className="w-28 h-5 flex items-center justify-center">
              <div 
                style={{
                  width: '100%',
                  height: `${Math.max(effectiveWidth, 2)}px`,
                  backgroundColor: street.color,
                  opacity: effectiveOpacity,
                  borderRadius: '9999px',
                  boxShadow: `0 0 ${effectiveWidth * 1.5}px ${street.color}`
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Group selector & Action buttons */}
      <div className="flex items-center gap-1.5 pt-0.5">
        {/* Group Selector Dropdown */}
        <div className="flex-1 min-w-[100px]">
          <select
            value={street.groupId || ''}
            onChange={(e) => onAssignGroup(e.target.value ? e.target.value : undefined)}
            className="w-full h-6 text-[9.5px] rounded border bg-muted/30 px-1.5 text-muted-foreground hover:text-foreground font-medium"
            title={t('spGroupOf')}
            aria-label={t('spGroupOf')}
          >
            <option value="">{t('spNoGroup')}</option>
            {streetGroups.map((g, gIdx) => (
              <option key={`card-group-opt-${g.id || 'grp'}-${gIdx}`} value={g.id}>{g.name}</option>
            ))}
          </select>
        </div>

        <Button
          variant="outline"
          size="sm"
          className={cn("h-6 text-[9.5px] px-2 gap-1", isOrdersSelected && "bg-primary/10 border-primary/30 text-primary")}
          onClick={onSelectOrders}
          disabled={streetOrders.length === 0}
        >
          <CheckSquare size={10} />
          <span>{isOrdersSelected ? t('spPickedShort') : t('flOrders')}</span>
        </Button>
        <Button
          size="sm"
          className="h-6 text-[9.5px] px-2 gap-1 bg-primary/90 hover:bg-primary"
          onClick={onCreateRoute}
          disabled={streetOrders.length === 0}
          title={t('spMakeRoute')}
        >
          <Plus size={10} />
          <span>{t('spRoute')}</span>
        </Button>
      </div>
    </div>
  );
};
