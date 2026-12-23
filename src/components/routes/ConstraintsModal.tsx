import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Trash2, Unlock, X } from 'lucide-react';
import { Order, Route } from '../../types';
import { RoutingLimits } from '../../services/routingService';
import { cn } from '../../lib/utils';
import { useDayText } from '../../day/parts';

interface ConstraintsModalProps {
  isOpen: boolean;
  onClose: () => void;
  limits: RoutingLimits;
  setLimits: React.Dispatch<React.SetStateAction<RoutingLimits>>;
  orders: Order[];
  routes: Route[];
}

export const ConstraintsModal: React.FC<ConstraintsModalProps> = ({
  isOpen,
  onClose,
  limits,
  setLimits,
  orders,
  routes
}) => {
  const { t, count } = useDayText();
  const [activeTab, setActiveTab] = useState<'together' | 'avoid' | 'locks'>('together');

  // Must Stay Together state
  const [newGroupOrderA, setNewGroupOrderA] = useState('');
  const [newGroupOrderB, setNewGroupOrderB] = useState('');

  // Avoid Together state
  const [avoidOrderA, setAvoidOrderA] = useState('');
  const [avoidOrderB, setAvoidOrderB] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const uniqueStores = Array.from(new Set(orders.map(o => o.customerName)))
    .map(name => {
      const order = orders.find(o => o.customerName === name)!;
      return { id: order.id, name: String(name), region: order.region };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const handleAddMustStayTogether = () => {
    if (!newGroupOrderA || !newGroupOrderB || newGroupOrderA === newGroupOrderB) return;
    const existing = limits.mustStayTogether || [];
    
    // Check if either already in a group
    let merged = false;
    const updated = existing.map(group => {
      if (group.includes(newGroupOrderA) || group.includes(newGroupOrderB)) {
        merged = true;
        return Array.from(new Set([...group, newGroupOrderA, newGroupOrderB]));
      }
      return group;
    });

    if (!merged) {
      updated.push([newGroupOrderA, newGroupOrderB]);
    }

    setLimits(prev => ({
      ...prev,
      mustStayTogether: updated
    }));

    setNewGroupOrderA('');
    setNewGroupOrderB('');
  };

  const handleRemoveMustStayGroup = (groupIdx: number) => {
    setLimits(prev => ({
      ...prev,
      mustStayTogether: (prev.mustStayTogether || []).filter((_, i) => i !== groupIdx)
    }));
  };

  const handleAddAvoidTogether = () => {
    if (!avoidOrderA || !avoidOrderB || avoidOrderA === avoidOrderB) return;
    const existing = limits.mustNotStayTogether || [];
    // Check duplicate
    const isDup = existing.some(([a, b]) => 
      (a === avoidOrderA && b === avoidOrderB) || (a === avoidOrderB && b === avoidOrderA)
    );
    if (!isDup) {
      setLimits(prev => ({
        ...prev,
        mustNotStayTogether: [...existing, [avoidOrderA, avoidOrderB]]
      }));
    }
    setAvoidOrderA('');
    setAvoidOrderB('');
  };

  const handleRemoveAvoidPair = (pairIdx: number) => {
    setLimits(prev => ({
      ...prev,
      mustNotStayTogether: (prev.mustNotStayTogether || []).filter((_, i) => i !== pairIdx)
    }));
  };

  const handleUnlockStop = (orderId: string) => {
    setLimits(prev => {
      const nextStops = { ...(prev.lockedStops || {}) };
      delete nextStops[orderId];
      return { ...prev, lockedStops: nextStops };
    });
  };

  const handleUnlockRoute = (routeId: string) => {
    setLimits(prev => ({
      ...prev,
      lockedRoutes: (prev.lockedRoutes || []).filter(id => id !== routeId)
    }));
  };

  const getStoreName = (id: string) => {
    const o = orders.find(ord => ord.id === id);
    return o ? `${o.customerName} (${o.region})` : id;
  };

  const lockedStops = Object.entries(limits.lockedStops || {});
  const lockedRoutes = limits.lockedRoutes || [];
  const groups = limits.mustStayTogether || [];
  const pairs = limits.mustNotStayTogether || [];
  const tabs = [
    { id: 'together' as const, label: t('cnTogether'), count: groups.length },
    { id: 'avoid' as const, label: t('cnApart'), count: pairs.length },
    { id: 'locks' as const, label: t('cnLocks'), count: lockedStops.length + lockedRoutes.length },
  ];

  const storeSelect = (value: string, set: (v: string) => void, placeholder: string) => (
    <select
      value={value}
      onChange={e => set(e.target.value)}
      aria-label={placeholder}
      className="h-10 w-full text-sm rounded-lg border border-input bg-background px-3"
    >
      <option value="">{placeholder}</option>
      {uniqueStores.map(s => <option key={s.id} value={s.id}>{s.name} ({s.region})</option>)}
    </select>
  );
  const addForm = (title: string, a: string, setA: (v: string) => void, b: string, setB: (v: string) => void, add: () => void) => (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
        {storeSelect(a, setA, t('cnFirst'))}
        {storeSelect(b, setB, t('cnSecond'))}
        <button
          type="button"
          disabled={!a || !b || a === b}
          onClick={add}
          className="h-10 px-4 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Plus size={16} />{t('cnAdd')}
        </button>
      </div>
    </div>
  );
  const empty = (text: string) => <p className="text-sm text-muted-foreground">{text}</p>;
  const row = 'flex items-center justify-between gap-3 py-2.5 text-sm';
  const list = 'divide-y border-y';
  const removeButton = (onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={t('cnRemove')} title={t('cnRemove')} className="h-9 w-9 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0">
      <Trash2 size={16} />
    </button>
  );
  const unlockButton = (onClick: () => void) => (
    <button type="button" onClick={onClick} className="h-9 px-3 rounded-lg border text-[13px] font-medium hover:bg-accent transition-colors cursor-pointer flex items-center gap-1.5 shrink-0">
      <Unlock size={14} />{t('cnUnlock')}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[3300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label={t('cnTitle')}
        data-window="constraints"
        className="bg-card border shadow-2xl rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[85vh] text-card-foreground"
      >
        <div className="p-5 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">{t('cnTitle')}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{t('cnLead')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('btnClose')}
            title={t('btnClose')}
            className="h-10 w-10 grid place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex border-b px-5 gap-1" role="tablist">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'pb-2.5 pt-1 px-3 text-sm font-semibold transition-colors border-b-2 -mb-px flex items-center gap-2 cursor-pointer',
                activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
              {tab.count > 0 && <span className="tabular-nums text-[13px] opacity-80">{tab.count}</span>}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-5 scrollbar-thin">
          {activeTab === 'together' && (
            <>
              <p className="text-sm text-muted-foreground">{t('cnTogetherNote')}</p>
              {addForm(t('cnPickTogether'), newGroupOrderA, setNewGroupOrderA, newGroupOrderB, setNewGroupOrderB, handleAddMustStayTogether)}
              {groups.length === 0 ? empty(t('cnNone')) : (
                <div>
                  <h3 className="text-sm font-semibold mb-1">{t('cnGroups')}</h3>
                  <div className={list}>
                    {groups.map((group, idx) => (
                      <div key={`must-stay-${idx}`} className={row}>
                        <span className="min-w-0">{group.map(getStoreName).join(' + ')}</span>
                        {removeButton(() => handleRemoveMustStayGroup(idx))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'avoid' && (
            <>
              <p className="text-sm text-muted-foreground">{t('cnApartNote')}</p>
              {addForm(t('cnPickApart'), avoidOrderA, setAvoidOrderA, avoidOrderB, setAvoidOrderB, handleAddAvoidTogether)}
              {pairs.length === 0 ? empty(t('cnNone')) : (
                <div>
                  <h3 className="text-sm font-semibold mb-1">{t('cnPairs')}</h3>
                  <div className={list}>
                    {pairs.map(([a, b], idx) => (
                      <div key={`avoid-${a}-${b}-${idx}`} className={row}>
                        <span className="min-w-0">{getStoreName(a)} ≠ {getStoreName(b)}</span>
                        {removeButton(() => handleRemoveAvoidPair(idx))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'locks' && (
            <>
              <div>
                <h3 className="text-sm font-semibold mb-1">{t('cnLockedStores')}</h3>
                {lockedStops.length === 0 ? empty(t('cnNoLockedStores')) : (
                  <div className={list}>
                    {lockedStops.map(([orderId, routeId]) => (
                      <div key={`locked-stop-${orderId}`} className={row}>
                        <span className="min-w-0"><b className="font-semibold">{getStoreName(orderId)}</b>, <span className="text-muted-foreground">{t('cnInRoute', { r: routes.find(rt => rt.id === routeId)?.name || routeId })}</span></span>
                        {unlockButton(() => handleUnlockStop(orderId))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-1">{t('cnLockedRoutes')}</h3>
                {lockedRoutes.length === 0 ? empty(t('cnNoLockedRoutes')) : (
                  <div className={list}>
                    {lockedRoutes.map(routeId => {
                      const r = routes.find(rt => rt.id === routeId);
                      return (
                        <div key={`locked-route-${routeId}`} className={row}>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r?.color || '#3b82f6' }} />
                            <b className="font-semibold truncate">{r?.name || routeId}</b>
                            <span className="text-muted-foreground whitespace-nowrap">{count('dayOrders', r?.orderIds.length || 0)}</span>
                          </span>
                          {unlockButton(() => handleUnlockRoute(routeId))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
