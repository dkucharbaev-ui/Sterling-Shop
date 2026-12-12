import { PrismButton } from '../glass/PrismButton';
import { Glass, Button } from 'glisse';
import React, { useState, useEffect } from 'react';
import { RefreshCw, ExternalLink, AlertCircle, Smile, Clock, Loader2, CircleCheck } from 'lucide-react';
import { ru } from '../i18n/ru';
import { api } from '../api/client';
import { Order, OrderStatus } from '../types';

const badgeIcons = {
  CREATED: Clock, AWAITING_PAYMENT: Clock, PAID: CircleCheck,
  FULFILLING: Loader2, COMPLETED: Smile, FAILED: AlertCircle,
  REFUND_PENDING: Clock, REFUNDED: CircleCheck, CANCELLED: AlertCircle,
} satisfies Record<OrderStatus, typeof Clock>;

function OrderBadge({ status }: { status: OrderStatus }) {
  const Icon = badgeIcons[status] ?? AlertCircle;
  return (
    <span className="order-badge" data-status={status} role="status">
      <span key={status} className="order-badge__content">
        <Icon size={15} aria-hidden="true" />
        {ru.orders.status[status] ?? status}
      </span>
    </span>
  );
}


interface OrdersProps {
  onRepeatOrder: (productId: string, quantity: number) => void;
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
  openLink: (url: string) => void;
}

export const Orders: React.FC<OrdersProps> = ({
  onRepeatOrder,
  haptic,
  openLink,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [checkingPayment, setCheckingPayment] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState('');

  const checkPayment = async (order: Order) => {
    setCheckingPayment(order.id);
    setPaymentNotice('');
    try {
      const { status } = await api.checkCoinsoPayment(order.id);
      setPaymentNotice(status === 'AWAITING_PAYMENT'
        ? 'Coinso пока не подтвердил оплату.'
        : ru.orders.status[status]);
      await fetchOrders();
    } catch (error) {
      setPaymentNotice(error instanceof Error ? error.message : 'Не удалось проверить оплату.');
    } finally {
      setCheckingPayment(null);
    }
  };

  const fetchOrders = async () => {
    try {
      const data = await api.getMyOrders();
      setOrders(data);
    } catch (e) {
      // Handle error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    // Poll every 5 seconds for status updates
    const interval = setInterval(fetchOrders, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{ru.orders.title}</h2>
        <Button
          onClick={() => {
            haptic('light');
            fetchOrders();
          }}
          aria-label="Обновить заказы"
          loading={loading}
          icon={<RefreshCw aria-hidden="true" />}
        />
      </div>

      {orders.length === 0 && !loading && (
        <Glass className="p-8 rounded-2xl text-center sterling-purchase-surface">
          <p className="text-sm text-neutral-400">{ru.orders.empty}</p>
        </Glass>
      )}
      {paymentNotice && <p className="text-sm text-neutral-200" role="status">{paymentNotice}</p>}

      <div className="space-y-3">
        {orders.map((o) => (
          <Glass
            key={o.id}
            className="p-4 rounded-2xl border sterling-purchase-surface space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-400">
                Заказ #{o.order_number}
              </span>
              <OrderBadge status={o.status} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-neutral-400 block">Получатель:</span>
                <span className="font-semibold text-neutral-200">@{o.recipient_username}</span>
              </div>
              <div>
                <span className="text-neutral-400 block">Количество:</span>
                <span className="font-semibold text-neutral-200">{o.quantity} шт.</span>
              </div>
              <div>
                <span className="text-neutral-400 block">Сумма:</span>
                <span className="font-bold text-neutral-200">{o.fiat_amount} {o.fiat_currency}</span>
              </div>
              <div>
                <span className="text-neutral-400 block">Оплата через:</span>
                <span className="font-semibold text-neutral-200">{o.payment_provider}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-neutral-700/40 flex flex-wrap items-center gap-2">
              {(o.status === 'CREATED' || o.status === 'AWAITING_PAYMENT') && o.payment_url && (
                <PrismButton compact
                  onClick={() => {
                    haptic('medium');
                    openLink(o.payment_url!);
                  }}
                >
                  <ExternalLink aria-hidden="true" />
                  <span>Оплатить счёт</span>
                </PrismButton>
              )}
              {o.status === 'AWAITING_PAYMENT' && o.payment_provider === 'COINSO' && o.payment_url && (
                <Button
                  size="sm"
                  loading={checkingPayment === o.id}
                  disabled={checkingPayment !== null}
                  onClick={() => void checkPayment(o)}
                >
                  Проверить оплату
                </Button>
              )}

              {o.status === 'COMPLETED' && (
                <Button
                  onClick={() => {
                    haptic('light');
                    onRepeatOrder(o.product_id, o.quantity);
                  }}
                  size="sm"
                >
                  {ru.orders.repeatOrder}
                </Button>
              )}

              <a
                href={`https://t.me/PsychoSupport?text=Вопрос по заказу %23${o.order_number}`}
                target="_blank"
                rel="noreferrer"
                className="sterling-glass-link text-xs ml-auto"
              >
                {ru.orders.contactSupport}
              </a>
            </div>
          </Glass>
        ))}
      </div>
    </div>
  );
};
