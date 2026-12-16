import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  BriefcaseBusiness,
  Check,
  CircuitBoard,
  Cpu,
  Fan,
  Gpu,
  HardDrive,
  LayoutGrid,
  MessageCircle,
  MemoryStick,
  PackageSearch,
  PhoneCall,
  Scale,
  Search,
  ShoppingCart,
  Sparkles,
  User,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { formatBuildPrice } from '../services/buildPricing';
import './StoreFront.css';

const categoryLabels = {
  CPU: ['CPU', Cpu],
  GPU: ['Card đồ họa', Gpu],
  Mainboard: ['Bo mạch chủ', CircuitBoard],
  RAM: ['RAM', MemoryStick],
  SSD: ['SSD', HardDrive],
  HDD: ['HDD', HardDrive],
  PSU: ['Nguồn', Zap],
  Case: ['Vỏ máy', Box],
  Cooler: ['Tản nhiệt', Fan],
};

export function ShopHeader({
  toggleChat,
  user,
  tab,
  navigate,
  search,
  submitSearch,
  openOrders,
  openProfile,
  openCart,
  cartSize,
  openWork,
  partCount,
}) {
  const [draft, setDraft] = useState(search);
  const input = useRef(null);
  useEffect(() => {
    function shortcut(event) {
      if (
        event.key !== '/' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable]') ||
        document.querySelector('dialog[open]')
      )
        return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <header className="shop-header">
      <div className="shop-wrap">
        <button
          className="wordmark"
          aria-label="PCSTORE · Trang chủ"
          onClick={() => {
            setDraft('');
            navigate('home');
          }}
        >
          <i>
            <Cpu size={24} />
          </i>
          PC<span>STORE</span>
        </button>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            input.current.blur();
            submitSearch(draft.trim());
          }}
        >
          <input
            ref={input}
            aria-label="Tìm linh kiện"
            aria-keyshortcuts="/"
            placeholder="Tìm CPU, RTX 4060, RAM…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={120}
          />
          {draft && (
            <button
              type="button"
              aria-label="Xóa từ khóa"
              onClick={() => {
                setDraft('');
                if (search) submitSearch('');
                input.current.focus();
              }}
            >
              <X size={17} />
            </button>
          )}
          <button aria-label="Tìm kiếm" type="submit">
            <Search size={19} />
          </button>
        </form>
        <nav aria-label="Điều hướng chính">
          <button
            aria-label="Ráp PC"
            aria-pressed={tab === 'builder'}
            onClick={() => navigate('builder')}
          >
            <Wrench />
            <span>Ráp PC</span>
            {partCount > 0 && <b>{partCount}</b>}
          </button>
          <button
            className="ai-builder"
            aria-label="Gợi ý AI"
            aria-pressed={tab === 'ai'}
            onClick={() => navigate('ai')}
          >
            <Sparkles />
            <span>Gợi ý AI</span>
          </button>
          <button className="mobile-help" aria-label="Tư vấn AI" onClick={toggleChat}>
            <MessageCircle />
            <span>Trò chuyện</span>
          </button>
          {openWork && (
            <button aria-label="Khu vực làm việc" onClick={openWork}>
              <BriefcaseBusiness />
              <span>Làm việc</span>
            </button>
          )}
          <button aria-label={user ? 'Đơn hàng của tôi' : 'Tra cứu đơn hàng'} onClick={openOrders}>
            <PackageSearch />
            <span>{user ? 'Đơn hàng' : 'Tra đơn'}</span>
          </button>
          <button aria-label={user ? 'Hồ sơ cá nhân' : 'Đăng nhập'} onClick={openProfile}>
            <User />
            <span>{user?.fullName || 'Đăng nhập'}</span>
          </button>
          {openCart && (
            <button className="basket" onClick={openCart} aria-label={`Giỏ hàng, ${cartSize} sản phẩm`}>
              <ShoppingCart />
              <span>Giỏ hàng</span>
              {cartSize > 0 && <b>{cartSize}</b>}
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

export function StoreHero({ navigate }) {
  return (
    <section className="studio">
      <div className="studio-copy">
        <div className="kicker">
          <span /> PCSTORE <i /> PC BUILDER
        </div>
        <h1>
          Ráp PC theo cách <br />
          của <em>bạn.</em>
        </h1>
        <p>Chọn từng linh kiện, kiểm tra tương thích và xem ngay tổng chi phí.</p>
        <div className="studio-actions">
          <button onClick={() => navigate('builder')}>
            Bắt đầu ráp PC <ArrowRight size={17} />
          </button>
          <button onClick={() => navigate('ai')}>
            <Sparkles size={16} /> Gợi ý từ AI
          </button>
        </div>
      </div>
    </section>
  );
}

export function Categories({ categories, selected, choose }) {
  const order = Object.keys(categoryLabels);
  const rank = (item) => (order.includes(item.type) ? order.indexOf(item.type) : order.length);
  const sorted = [...categories].sort((a, b) => rank(a) - rank(b));
  return (
    <nav className="parts-nav" aria-label="Danh mục linh kiện">
      <button aria-pressed={selected === 'ALL'} onClick={() => choose('ALL')}>
        <LayoutGrid />
        Tất cả
      </button>
      {sorted.map((category) => {
        const [name, Icon] = categoryLabels[category.type] || [category.name, Box];
        return (
          <button
            key={category.id}
            title={category.name}
            aria-pressed={selected === category.type}
            onClick={() => choose(category.type)}
          >
            <Icon />
            {name}
          </button>
        );
      })}
    </nav>
  );
}

function ProductPhoto({ product, icon: Icon }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (!product.imageUrl || failedUrl === product.imageUrl) return <Icon size={56} />;
  return (
    <img
      src={product.imageUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(product.imageUrl)}
    />
  );
}

export function ProductList({ items, compare, toggle, detail, build, add, disabled }) {
  const [limit, setLimit] = useState(20);
  return (
    <>
      <div className="parts-grid">
        {items.slice(0, limit).map((p) => {
          const selected = compare.some((item) => item.id === p.id);
          const unavailable =
            !selected &&
            (compare.length >= 3 || (compare.length && compare[0].categoryType !== p.categoryType));
          const Icon = categoryLabels[p.categoryType]?.[1] || Box;
          return (
            <article className="part-card" key={p.id}>
              <button className="part-main" onClick={() => detail(p.id)} title={p.name}>
                <div className="product-photo">
                  <ProductPhoto product={p} icon={Icon} />
                  {p.listPrice > p.price && Math.round(100 * (1 - p.price / p.listPrice)) > 0 && (
                    <strong>−{Math.round(100 * (1 - p.price / p.listPrice))}%</strong>
                  )}
                </div>
                <div className="part-meta">
                  <span>{p.brand}</span>
                  {p.stockQuantity > 0 ? (
                    <small>Còn hàng</small>
                  ) : (
                    <small className="sold">Hết hàng</small>
                  )}
                </div>
                <h3>{p.name}</h3>
              </button>
              <div className="part-specs">
                {[p.socket, p.ramType, p.tdpWattage > 0 && p.tdpWattage + ' W']
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div className="part-price">
                {formatBuildPrice(p.price)}{' '}
                {p.listPrice > p.price && <del>{formatBuildPrice(p.listPrice)}</del>}
              </div>
              <div className="part-actions">
                <button onClick={() => add(p)} disabled={disabled || p.stockQuantity <= 0}>
                  <ShoppingCart size={16} />
                  Thêm giỏ
                </button>
                <button
                  onClick={() => build(p)}
                  title="Chọn để ráp PC"
                  aria-label={`Ráp PC với ${p.name}`}
                >
                  <Wrench size={17} />
                </button>
              </div>
              <button
                className="part-compare"
                aria-pressed={selected}
                disabled={!!unavailable}
                onClick={() => toggle(p)}
                title={unavailable ? 'Chọn tối đa 3 sản phẩm cùng loại' : 'So sánh thông số'}
              >
                {selected ? <Check size={15} /> : <Scale size={15} />}
                {selected ? 'Đã chọn so sánh' : 'So sánh'}
              </button>
            </article>
          );
        })}
      </div>
      {items.length > limit && (
        <button className="more-parts" onClick={() => setLimit((value) => value + 20)}>
          Xem thêm {Math.min(items.length - limit, 20)} sản phẩm{' '}
          <span>
            ({limit}/{items.length})
          </span>
        </button>
      )}
    </>
  );
}

export function StoreFooter({ navigate, lookup, shop }) {
  return (
    <footer className="store-footer">
      <div className="shop-wrap">
        <strong>PCSTORE</strong>
        <button onClick={shop}>Linh kiện</button>
        <button onClick={() => navigate('builder')}>Ráp PC</button>
        <button onClick={lookup}>Tra cứu đơn hàng</button>
        <a href="tel:19006868">
          <PhoneCall size={16} />
          1900 6868 · 8:00 – 21:30
        </a>
      </div>
    </footer>
  );
}
