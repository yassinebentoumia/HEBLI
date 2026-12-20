// ============================================================
// HEBLI – Live Order Tracking Page (Personalized)
// ============================================================

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Clock, CheckCircle2, Circle, Timer, CreditCard, PackageOpen, User, Coffee, LogOut } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import GlassCard from '@/components/ui/GlassCard';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { getOrders, formatMoney } from '@/utils/store';
import { getV2TrackingOrders, subscribePhase2Events } from '@/utils/api';
import type { Order, OrderStatus } from '@/types';

const statusSteps: { status: OrderStatus; icon: typeof Clock; labelKey: TranslationKey; descKey: TranslationKey }[] = [
  { status: 'Pending', icon: Clock, labelKey: 'step.received', descKey: 'step.receivedDesc' },
  { status: 'In Preparation', icon: Timer, labelKey: 'status.preparation', descKey: 'step.prepDesc' },
  { status: 'Ready', icon: PackageOpen, labelKey: 'step.readyPickup', descKey: 'step.readyDesc' },
  { status: 'Paid', icon: CreditCard, labelKey: 'step.paidConfirmed', descKey: 'step.paidDesc' },
];

const statusColor: Record<OrderStatus, string> = {
  'Pending': 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  'In Preparation': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  'Ready': 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  'Paid': 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  'Cancelled': 'text-red-400 bg-red-500/10 border-red-500/20',
};

export default function TrackOrder() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useT();
  const [clientName, setClientName] = useState('');
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [inputName, setInputName] = useState('');
  const [lastOrderId, setLastOrderId] = useState<string | null>(() => localStorage.getItem('hebli_last_order_id'));
  const [trackedTable, setTrackedTable] = useState<number | null>(null);
  const [trackError, setTrackError] = useState('');

  // Read only this table's orders from the Phase 2 API. This is independent
  // from the legacy full-state localStorage sync.
  const loadOrders = useCallback(async (tableNumber: number, legacyName?: string, orderId?: string | null) => {
    try {
      const response = await getV2TrackingOrders(tableNumber, orderId || lastOrderId);
      const mine = response.data;
      setMyOrders(mine);
      const directId = orderId || lastOrderId;
      setSelectedOrder((current) => current ? (mine.find((o) => o.id === current.id) || current) : (directId ? mine.find((o) => o.id === directId) || null : null));
      setTrackError('');
    } catch {
      // During a rolling deployment, keep legacy orders as a visual fallback.
      const all = getOrders().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const label = legacyName || `Table ${tableNumber}`;
      const mine = all.filter((o) => o.clientName.toLowerCase() === label.toLowerCase());
      setMyOrders(mine);
      setSelectedOrder((current) => current ? (mine.find((o) => o.id === current.id) || current) : null);
      if (!mine.length) setTrackError('Impossible de charger le suivi. Vérifiez votre connexion au Wi-Fi du café.');
    }
  }, [lastOrderId]);

  useEffect(() => {
    const savedTable = Number(localStorage.getItem('hebli_client_table'));
    const savedName = localStorage.getItem('hebli_client_name');
    const linkedOrderId = new URLSearchParams(location.search).get('order');
    if (linkedOrderId) {
      localStorage.setItem('hebli_last_order_id', linkedOrderId);
      setLastOrderId(linkedOrderId);
    }
    if (savedTable >= 1) {
      setTrackedTable(savedTable);
      setClientName(savedName || `Table ${savedTable}`);
      setInputName(String(savedTable));
      void loadOrders(savedTable, savedName || undefined, linkedOrderId);
    }
  }, [loadOrders, location.search]);

  // SSE is immediate. A compact 4s table-only fallback guarantees tracking
  // updates without manual refresh when mobile/PWA SSE is briefly interrupted.
  useEffect(() => {
    if (!trackedTable) return;
    const refresh = () => { void loadOrders(trackedTable, clientName); };
    const unsubscribe = subscribePhase2Events('client', refresh, refresh);
    const fallback = setInterval(refresh, 4_000);
    return () => { unsubscribe(); clearInterval(fallback); };
  }, [trackedTable, clientName, loadOrders]);

  const handleFindOrders = () => {
    const tableNumber = Number(inputName.trim().replace(/^table\s*/i, ''));
    if (!Number.isInteger(tableNumber) || tableNumber < 1) {
      setTrackError('Entrez le numéro de votre table.');
      return;
    }
    const label = `Table ${tableNumber}`;
    localStorage.setItem('hebli_client_name', label);
    localStorage.setItem('hebli_client_table', String(tableNumber));
    localStorage.removeItem('hebli_last_order_id');
    setLastOrderId(null);
    setClientName(label);
    setTrackedTable(tableNumber);
    setTrackError('');
    void loadOrders(tableNumber, label, null);
  };

  const handleLogout = () => {
    localStorage.removeItem('hebli_client_name');
    localStorage.removeItem('hebli_client_table');
    localStorage.removeItem('hebli_last_order_id');
    setClientName('');
    setInputName('');
    setLastOrderId(null);
    setTrackedTable(null);
    setTrackError('');
    setMyOrders([]);
    setSelectedOrder(null);
  };

  const currentStepIndex = selectedOrder ? statusSteps.findIndex((s) => s.status === selectedOrder.status) : -1;

  if (!clientName) {
    return (
      <div className="customer-room min-h-screen bg-[#15110F] text-white">
        <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#15110F]/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-4">
            <button onClick={() => navigate('/')} className="rounded-xl p-2 text-white/50 hover:text-white hover:bg-white/5 transition-colors">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-xl font-bold tracking-tight"><span className="text-[#EDAB70]">HEBLI</span> <span className="hidden sm:inline">{t('track.title')}</span></h1>
            <div className="flex-1" />
            <LanguageSwitcher />
          </div>
        </header>

        <main className="mx-auto max-w-md px-4 py-20 text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#EDAB70]/10 text-4xl">
            <User className="h-8 w-8 text-[#EDAB70]" />
          </div>
          <h2 className="text-2xl font-bold">{t('track.welcome')}</h2>
          <p className="mt-2 text-white/40">Entrez le numéro de votre table pour suivre vos commandes.</p>

          <GlassCard className="mt-8">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              placeholder={t('cart.tableNumber')}
              value={inputName}
              onChange={(e) => { setInputName(e.target.value); setTrackError(''); }}
              onKeyDown={(e) => e.key === 'Enter' && handleFindOrders()}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none focus:border-[#EDAB70]/50 transition-colors mb-4"
            />
            {trackError && <p className="mb-3 text-xs text-red-400">{trackError}</p>}
            <button
              onClick={handleFindOrders}
              className="w-full rounded-xl bg-[#EDAB70] py-3 text-sm font-bold text-black hover:bg-amber-400 transition-colors"
            >
              {t('track.seeMyOrders')}
            </button>
          </GlassCard>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#15110F] text-white">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#15110F]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-4">
          <button onClick={() => navigate('/')} className="rounded-xl p-2 text-white/50 hover:text-white hover:bg-white/5 transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold tracking-tight"><span className="text-[#EDAB70]">HEBLI</span> <span className="hidden sm:inline">{t('track.myOrders')}</span></h1>
          <div className="flex-1" />
          <LanguageSwitcher />
          <button onClick={handleLogout} className="rounded-xl p-2 text-white/30 hover:text-white hover:bg-white/5 transition-colors" title="Switch user">
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-12">
        {!selectedOrder ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-sm font-semibold tracking-wider uppercase text-white/40">Hello, {clientName}!</h2>
              <span className="text-xs text-white/20">{myOrders.length} order{myOrders.length !== 1 ? 's' : ''}</span>
            </div>

            {myOrders.length > 0 ? (
              <div className="space-y-3">
                {myOrders.map((o) => (
                  <motion.button
                    key={o.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    onClick={() => setSelectedOrder(o)}
                    className="w-full text-left"
                  >
                    <GlassCard className="flex items-center justify-between p-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#EDAB70]">{o.id}</span>
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.1em] uppercase ${statusColor[o.status]}`}>
                            {o.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-1 text-xs text-white/40">
                          <Clock className="h-3 w-3" />
                          {new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        {o.status === 'Ready' && (
                          <motion.div
                            animate={{ opacity: [0.6, 1, 0.6] }}
                            transition={{ duration: 1.5, repeat: Infinity }}
                            className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#EDAB70]/15 px-2 py-0.5 text-[10px] font-semibold text-[#EDAB70]"
                          >
                            <CreditCard className="h-2.5 w-2.5" /> Go pay at waiter
                          </motion.div>
                        )}
                      </div>
                      <span className="text-sm font-semibold text-white/60">{formatMoney(o.total)}</span>
                    </GlassCard>
                  </motion.button>
                ))}
              </div>
            ) : (
              <div className="py-20 text-center text-white/20">
                <Coffee className="mx-auto h-12 w-12 opacity-30" />
                <p className="mt-4 text-sm">You haven't placed any orders yet.</p>
                <button onClick={() => navigate('/client/menu')} className="mt-4 text-sm text-[#EDAB70] hover:text-amber-400 transition-colors">
                  Browse Menu →
                </button>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <button onClick={() => setSelectedOrder(null)} className="mb-6 inline-flex items-center gap-2 text-sm text-white/40 hover:text-white transition-colors">
              <ArrowLeft className="h-4 w-4" /> Back to my orders
            </button>

            <GlassCard className="mb-8">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs text-white/40 tracking-wider uppercase">Order</div>
                  <div className="mt-1 text-2xl font-bold text-[#EDAB70] tracking-wider">{selectedOrder.id}</div>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-[0.1em] uppercase ${statusColor[selectedOrder.status]}`}>
                  {selectedOrder.status}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-4">
                <div>
                  <div className="text-xs text-white/30">Customer</div>
                  <div className="mt-1 text-sm font-medium">{selectedOrder.clientName}</div>
                </div>
                <div>
                  <div className="text-xs text-white/30">Items</div>
                  <div className="mt-1 text-sm font-medium">{selectedOrder.items.reduce((s, i) => s + i.quantity, 0)}</div>
                </div>
                <div>
                  <div className="text-xs text-white/30">Total</div>
                  <div className="mt-1 text-sm font-bold text-[#EDAB70]">{formatMoney(selectedOrder.total)}</div>
                </div>
              </div>
              <div className="mt-4 border-t border-white/[0.06] pt-4">
                <div className="text-xs text-white/30 mb-2">Items</div>
                {selectedOrder.items.map((item, i) => (
                  <div key={i} className="flex justify-between text-sm py-1">
                    <span className="text-white/70">{item.quantity}x {item.name}</span>
                    <span className="text-white/50">{formatMoney((item.price * item.quantity))}</span>
                  </div>
                ))}
              </div>
            </GlassCard>

            {/* Go-Pay Notification Banner */}
            {selectedOrder.status === 'Ready' && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="mb-8 overflow-hidden rounded-2xl border border-[#EDAB70]/40 bg-gradient-to-br from-[#EDAB70]/15 to-[#D0824F]/5 p-5 relative"
              >
                <motion.div
                  className="absolute inset-0 bg-[#EDAB70]/10"
                  animate={{ opacity: [0.15, 0.35, 0.15] }}
                  transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                />
                <div className="relative flex items-center gap-4">
                  <motion.div
                    animate={{ scale: [1, 1.12, 1] }}
                    transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                    className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-[#EDAB70] text-black"
                  >
                    <CreditCard className="h-6 w-6" />
                  </motion.div>
                  <div className="flex-1">
                    <div className="text-base font-bold text-[#EDAB70]">Your order is ready! 🎉</div>
                    <div className="mt-0.5 text-sm text-white/70">
                      Please go to the <span className="font-semibold text-white">waiter</span> to pay{' '}
                      <span className="font-semibold text-[#EDAB70]">{formatMoney(selectedOrder.total)}</span> and collect your order.
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            <GlassCard>
              <h3 className="text-sm font-semibold tracking-wider uppercase text-white/40 mb-6">Order Progress</h3>
              <div className="relative">
                <div className="absolute left-[19px] top-2 bottom-2 w-0.5 bg-white/[0.06]" />
                <motion.div
                  className="absolute left-[19px] top-2 w-0.5 bg-gradient-to-b from-[#EDAB70] to-[#E69455]"
                  initial={{ height: '0%' }}
                  animate={{ height: `${((currentStepIndex + 1) / statusSteps.length) * 100}%` }}
                  transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                />
                <div className="space-y-6">
                  {statusSteps.map((step, i) => {
                    const isCompleted = i <= currentStepIndex;
                    const isCurrent = i === currentStepIndex;
                    return (
                      <motion.div key={step.status} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }} className="flex gap-4">
                        <div className="relative z-10">
                          {isCompleted ? (
                            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className={`flex h-10 w-10 items-center justify-center rounded-full shadow-lg ${isCurrent ? 'bg-[#EDAB70] text-black shadow-[#EDAB70]/30' : 'bg-green-500/20 text-green-400'}`}>
                              <CheckCircle2 className="h-5 w-5" />
                            </motion.div>
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] text-white/20">
                              <Circle className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className={`flex-1 pt-1 ${!isCompleted ? 'opacity-30' : ''}`}>
                          <div className={`text-sm font-semibold ${isCurrent ? 'text-[#EDAB70]' : 'text-white'}`}>{t(step.labelKey)}</div>
                          <div className="mt-0.5 text-xs text-white/40">{t(step.descKey)}</div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </GlassCard>

            <div className="mt-8 text-center flex gap-4 justify-center">
              <button onClick={() => setSelectedOrder(null)} className="rounded-2xl border border-white/10 px-6 py-3.5 text-sm font-medium text-white/70 hover:text-white hover:border-white/20 transition-all">
                Track Another
              </button>
              <button onClick={() => navigate('/client/menu')} className="rounded-2xl bg-white px-6 py-3.5 text-sm font-semibold text-black hover:bg-white/90 transition-all">
                Order More
              </button>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
