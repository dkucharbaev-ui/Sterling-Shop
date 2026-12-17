import { PrismButton } from '../glass/PrismButton';
import sterlingGradient from '../assets/home-gradient.svg';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { ru } from '../i18n/ru';
import platinumCoin from '../assets/sterling-platinum.webp';
import mirrorMark from '../assets/mirror-logo.webp';
import './home.css';

interface HomeProps {
  onBuyStars: () => void;
  onOpenVpn: () => void;
}

export function Home({ onBuyStars, onOpenVpn }: HomeProps) {
  return (
    <main className="sterling-home" aria-labelledby="sterling-title">
      <div className="sterling-home__scene" aria-hidden="true">
        <img className="sterling-home__gradient" src={sterlingGradient} alt="" data-glisse-backdrop="" />
      </div>

      <header className="sterling-home__header">
        <div className="sterling-home__brand">
          <span className="sterling-home__mark">
            <img src={mirrorMark} width="36" height="36" alt="" />
          </span>
          <span>{ru.common.appName}</span>
        </div>
      </header>

      <div className="sterling-home__intro">
        <h1 id="sterling-title">
          {ru.home.headline[0]}<br />{ru.home.headline[1]}<br />{ru.home.headline[2]}
        </h1>
        <p>{ru.home.intro}</p>
      </div>

      <div className="sterling-home__art" aria-hidden="true">
        <svg width="0" height="0" className="absolute">
          <defs>
            {/* Diffuse the highlights while preserving the fine engraving and black backdrop. */}
            <filter id="coin-satin" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation="3" />
              <feComposite in2="SourceGraphic" operator="arithmetic" k2=".36" k3=".64" />
              <feColorMatrix type="saturate" values="0" />
              <feComponentTransfer>
                <feFuncR type="table" tableValues="0 .195 .305 .39 .47 .55 .65 .765 .90" />
                <feFuncG type="table" tableValues="0 .19 .295 .38 .46 .535 .63 .738 .87" />
                <feFuncB type="table" tableValues="0 .17 .27 .35 .426 .50 .59 .705 .84" />
              </feComponentTransfer>
            </filter>
          </defs>
        </svg>
        <img src={platinumCoin} alt="" />
      </div>

      <div className="sterling-home__actions">
        <button type="button" className="sterling-home__buy" onClick={onBuyStars}>
          <span>{ru.home.buyStars}</span>
          <ArrowUpRight size={19} aria-hidden="true" />
        </button>
        <PrismButton fluid onClick={onOpenVpn}>
          <span>{ru.home.chooseVpn}</span>
          <ShieldCheck size={18} aria-hidden="true" />
        </PrismButton>
      </div>
      <footer className="sterling-home__legal">
        <a href="https://telegra.ph/Polzovatelskoe-soglashenie-11-17-65" target="_blank" rel="noopener noreferrer">
          Пользовательское соглашение
        </a>
        <span aria-hidden="true">·</span>
        <a href="https://telegra.ph/Politiki-konfidencialnosti-11-17" target="_blank" rel="noopener noreferrer">
          Политика конфиденциальности
        </a>
      </footer>
    </main>
  );
}
