import sterlingGradient from './assets/sterling-gradient.svg';
import { Button, SegmentedControl, TabBar } from 'glisse';
import { useState, useEffect } from 'react';
import { useTelegram } from './hooks/useTelegram';
import { ru } from './i18n/ru';
import { api } from './api/client';
import { Category, Product, User } from './types';
import { StarsCalculator } from './pages/StarsCalculator';
import { PremiumPlans } from './pages/PremiumPlans';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/Orders';
import { Support } from './pages/Support';
import { Admin } from './pages/Admin';
import { usePickerGlass } from './glass/usePickerGlass';
import { DockLens } from './DockLens';
import { Home } from './pages/Home';
import { VpnSetup } from './pages/VpnSetup';
import { Profile, ProfileAvatar } from './pages/Profile';
import './pages/purchase.css';

import { ChevronLeft, ShieldCheck, ArrowUpRight } from 'lucide-react';

import bannerImage from './assets/sterling-channel.jpg';

const navigation = [
  { value: 'stars', label: 'Stars', icon: <span aria-hidden="true" className="dock-star" /> },
  {
    value: 'premium',
    label: 'Premium',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M2.1 10.6 20.7 3c1.2-.5 2 .1 1.8 1.6l-3.1 15c-.3 1.5-1.1 1.8-2.3 1L11 16.1c-1-.7-.7-1.3 0-2l7.1-6.7c.5-.5.1-.8-.5-.4l-9.2 6.1c-.7.5-1.4.6-2.3.3l-4-1.2c-1.2-.4-1.2-1.1 0-1.6Z" />
      </svg>
    ),
  },
  { value: 'vpn', label: 'VPN', icon: <ShieldCheck aria-hidden="true" /> },
];
type TelegramTab = 'stars' | 'premium';
type Tab = 'home' | TelegramTab | 'vpn' | 'profile' | 'admin' | 'checkout';



export default function App() {
  const { initData, user: telegramUser, ready, haptic, hapticNotification, openLink } = useTelegram();

  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutQuantity, setCheckoutQuantity] = useState<number>(100);

  const [checkoutOrigin, setCheckoutOrigin] = useState<TelegramTab | 'profile'>('stars');

  const isHome = activeTab === 'home';
  const isTelegram = activeTab === 'stars' || activeTab === 'premium';
  const pickerRef = usePickerGlass(isTelegram);
  const section = activeTab === 'checkout' ? checkoutOrigin : activeTab;
  const profileSelected = section === 'profile' || section === 'admin';
  const account = telegramUser && currentUser?.id === telegramUser.id
    ? { ...currentUser, ...telegramUser }
    : telegramUser ?? (initData ? currentUser : null);

  const navigate = (tab: Tab) => {
    haptic(tab === 'admin' ? 'medium' : 'light');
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
      <img data-glisse-backdrop="" className="sterling-interior__backdrop" src={sterlingGradient} alt="" />
      <main className="sterling-interior__content">
        {isTelegram && (
          <>
          <aside className="sterling-channel" aria-label="Подарки за отзывы">
            <img src={bannerImage} alt="" />
            <div className="sterling-channel__copy">
              <h2>Дарим подарки<br />за отзывы</h2>
              <Button onClick={() => openLink('https://t.me/PsychoSupport?text=' + encodeURIComponent(`Хочу оставить отзыв о ${ru.common.appName}.`))}>
                Оставить отзыв <ArrowUpRight size={14} />
              </Button>
            </div>
          </aside>
          <SegmentedControl ref={pickerRef} aria-label="Товары Telegram" className="sterling-section-picker"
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
            <VpnSetup haptic={haptic} openLink={openLink} />
          )}
          {activeTab === 'checkout' && selectedProduct && (
            <Checkout
              product={selectedProduct}
              quantity={checkoutQuantity}
              currentUser={currentUser}
              canPurchase={Boolean(initData && currentUser && !selectedProduct.id.startsWith('mock-'))}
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
                    const product = categories.flatMap((category) => category.products).find((item) => item.id === productId);
                    if (!product) return;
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
        <DockLens />
        <TabBar
          aria-label="Товары"
          className="sterling-bottom-nav"
          items={navigation}
          value={profileSelected ? null : section}
          onValueChange={(value) => {
            if (value === 'stars' || value === 'premium' || value === 'vpn') navigate(value);
          }}
        />
        <Button variant="glass" className="dock-profile" aria-label="Профиль" aria-current={profileSelected ? 'page' : undefined}
          onClick={() => navigate('profile')}><ProfileAvatar account={account} /></Button>
      </nav>
    </div>
  );
}
