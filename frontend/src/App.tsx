import sterlingGradient from './assets/sterling-gradient.svg';
import { Button, SegmentedControl, TabBar } from 'glisse';
import { useState, useEffect } from 'react';
import { useTelegram } from './hooks/useTelegram';
import { api } from './api/client';
import { Category, Product, User } from './types';
import { StarsCalculator } from './pages/StarsCalculator';
import { PremiumPlans } from './pages/PremiumPlans';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/Orders';
import { Support } from './pages/Support';
import { Admin } from './pages/Admin';
import { Home } from './pages/Home';
import { Profile } from './pages/Profile';
import './pages/purchase.css';

import { ChevronLeft, ShieldCheck, ArrowUpRight, UserRound } from 'lucide-react';

import bannerImage from './assets/sterling-channel.jpg';

const navigation = [
  { value: 'telegram', label: 'Telegram', icon: (
    <svg viewBox="3.7 5.6 15.4 14.2" fill="currentColor" aria-hidden="true">
      <path d="M16.906 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
    </svg>
  ) },
  { value: 'vpn', icon: <ShieldCheck aria-hidden="true" />, label: 'VPN' },
  { value: 'profile', icon: <UserRound aria-hidden="true" />, label: 'Профиль' },
];
type TelegramTab = 'stars' | 'premium';
type Tab = 'home' | TelegramTab | 'vpn' | 'profile' | 'admin' | 'checkout';

const VPN_BOT_URL = 'https://t.me/SterlingStarBot';

export default function App() {
  const { initData, user: telegramUser, ready, haptic, hapticNotification, openLink } = useTelegram();

  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [telegramTab, setTelegramTab] = useState<TelegramTab>('stars');
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutQuantity, setCheckoutQuantity] = useState<number>(100);

  const [checkoutOrigin, setCheckoutOrigin] = useState<TelegramTab | 'profile'>('stars');

  const isHome = activeTab === 'home';
  const isTelegram = activeTab === 'stars' || activeTab === 'premium';
  const section = activeTab === 'checkout' ? checkoutOrigin : activeTab;
  const profileSelected = section === 'profile' || section === 'admin';
  const account = telegramUser && currentUser?.id === telegramUser.id
    ? { ...currentUser, ...telegramUser }
    : telegramUser ?? (initData ? currentUser : null);

  const navigate = (tab: Tab) => {
    haptic(tab === 'admin' ? 'medium' : 'light');
    if (tab === 'stars' || tab === 'premium') setTelegramTab(tab);
    setActiveTab(tab);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Authenticate user via initData and load catalog
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const initApp = async () => {
      try {
        if (initData) {
          const authData = await api.authenticate(initData);
          if (active) setCurrentUser(authData.user);
        } else {
          // Fallback demo user for browser testing outside Telegram WebApp
          setCurrentUser({
            id: 12345678,
            first_name: 'Демо',
            username: 'demo_user',
            is_premium: false,
            is_blocked: false,
            is_admin: true,
          });
        }

        const cats = await api.getCatalog();
        if (active) setCategories(cats);
      } catch (e) {
        console.warn('Initialization notice:', e);
      }
    };

    initApp();
    return () => { active = false; };
  }, [initData, ready]);

  // Extract products
  const starsCategory = categories.find((c) => c.slug === 'stars');
  const premiumCategory = categories.find((c) => c.slug === 'premium');

  const defaultStarsProduct: Product = starsCategory?.products?.[0] || {
    id: 'mock-stars',
    sku: 'stars-custom',
    name: 'Telegram Stars',
    product_type: 'STARS_CUSTOM',
    base_price_ton: 0.0135,
    min_quantity: 50,
    max_quantity: 100000,
    default_quantity: 100,
    is_active: true,
    sort_order: 1,
    estimated_price_rub: 215,
  };

  const defaultPremiumProducts: Product[] = premiumCategory?.products?.length
    ? premiumCategory.products
    : [
        {
          id: 'mock-prem-3',
          sku: 'premium-3',
          name: 'Telegram Premium 3 мес.',
          product_type: 'PREMIUM_MONTHS',
          base_price_ton: 2.2,
          default_quantity: 3,
          is_active: true,
          sort_order: 1,
          estimated_price_rub: 1190,
        },
        {
          id: 'mock-prem-6',
          sku: 'premium-6',
          name: 'Telegram Premium 6 мес.',
          product_type: 'PREMIUM_MONTHS',
          base_price_ton: 3.9,
          default_quantity: 6,
          is_active: true,
          sort_order: 2,
          estimated_price_rub: 1990,
        },
        {
          id: 'mock-prem-12',
          sku: 'premium-12',
          name: 'Telegram Premium 12 мес.',
          product_type: 'PREMIUM_MONTHS',
          base_price_ton: 6.9,
          default_quantity: 12,
          is_active: true,
          sort_order: 3,
          estimated_price_rub: 3490,
        },
      ];

  const handleStartStarsCheckout = (productId: string, quantity: number) => {
    setSelectedProduct(defaultStarsProduct);
    setCheckoutQuantity(quantity);
    setCheckoutOrigin('stars');
    setActiveTab('checkout');
  };

  const handleStartPremiumCheckout = (productId: string, months: number) => {
    const prod = defaultPremiumProducts.find((p) => p.id === productId) || defaultPremiumProducts[0];
    setSelectedProduct(prod);
    setCheckoutQuantity(months);
    setCheckoutOrigin('premium');
    setActiveTab('checkout');
  };

  if (isHome) {
    return (
      <div data-theme="dark" className="sterling-shell">
        <Home onBuyStars={() => navigate('stars')} onOpenVpn={() => navigate('vpn')} />
      </div>
    );
  }

  return (
    <div data-theme="dark" className="sterling-interior px-4 font-sans select-none">
      <img className="sterling-interior__backdrop" src={sterlingGradient} alt="" data-glisse-backdrop="" />
      <main className="sterling-interior__content">
        {isTelegram && (
          <>
          <aside className="sterling-channel" aria-label="Подарки за отзывы">
            <img src={bannerImage} alt="" />
            <div className="sterling-channel__copy">
              <h2>Дарим подарки<br />за отзывы</h2>
              <button onClick={() => openLink('https://t.me/PsychoSupport?text=' + encodeURIComponent('Хочу оставить отзыв о Sterling Shop.'))}>
                Оставить отзыв <ArrowUpRight size={14} />
              </button>
            </div>
          </aside>
          <SegmentedControl aria-label="Товары Telegram" className="sterling-section-picker"
            items={[{value: 'stars', label: 'Stars'}, {value: 'premium', label: 'Premium'}]}
            value={activeTab} onValueChange={value => {
              if (value === 'stars' || value === 'premium') navigate(value);
            }}
          />
          </>
        )}
        <div key={activeTab} className="sterling-panel-enter">
          {activeTab === 'stars' && (
            <StarsCalculator product={defaultStarsProduct} onProceedToCheckout={handleStartStarsCheckout} haptic={haptic} />
          )}
          {activeTab === 'premium' && (
            <PremiumPlans products={defaultPremiumProducts} onSelectPlan={handleStartPremiumCheckout} haptic={haptic} />
          )}
          {activeTab === 'vpn' && (
            <section className="sterling-vpn">
              <ShieldCheck size={36} aria-hidden="true" />
              <h1>Подключить VPN</h1>
              <p>Выбери тариф и оформи подписку в боте Sterling Shop.</p>
              <Button variant="filled" size="lg" onClick={() => {
                haptic('light');
                openLink(VPN_BOT_URL);
              }}>
                Открыть бота
              </Button>
            </section>
          )}
          {activeTab === 'checkout' && selectedProduct && (
            <Checkout
              product={selectedProduct}
              quantity={checkoutQuantity}
              currentUser={currentUser}
              onBack={() => navigate(checkoutOrigin)}
              onOrderSuccess={() => setActiveTab('profile')}
              haptic={haptic}
              hapticNotification={hapticNotification}
              openLink={openLink}
            />
          )}
          {activeTab === 'profile' && (
            <Profile
              account={account}
              authenticated={Boolean(initData && currentUser && currentUser.id === account?.id)}
              openLink={openLink}
              support={<Support haptic={haptic} />}
              onAdmin={currentUser?.is_admin ? () => navigate('admin') : undefined}
              orders={
                <Orders
                  onRepeatOrder={(productId, quantity) => {
                    const product = defaultPremiumProducts.find((item) => item.id === productId) || defaultStarsProduct;
                    setSelectedProduct(product);
                    setCheckoutQuantity(quantity);
                    setCheckoutOrigin('profile');
                    setActiveTab('checkout');
                  }}
                  haptic={haptic}
                  openLink={openLink}
                />
              }
            />
          )}
          {activeTab === 'admin' && (
            <div className="space-y-4">
              <Button icon={<ChevronLeft aria-hidden="true" />} onClick={() => navigate('profile')}>Профиль</Button>
              <Admin currentUser={currentUser} haptic={haptic} />
            </div>
          )}
        </div>
      </main>

      <nav className="sterling-dock" aria-label="Навигация магазина">
        <TabBar
          aria-label="Товары"
          className="sterling-bottom-nav"
          items={navigation}
          value={profileSelected ? 'profile' : section === 'vpn' ? 'vpn' : 'telegram'}
          onValueChange={(value) => {
            if (value === 'telegram') navigate(telegramTab);
            if (value === 'vpn' || value === 'profile') navigate(value);
          }}
        />
      </nav>
    </div>
  );
}
