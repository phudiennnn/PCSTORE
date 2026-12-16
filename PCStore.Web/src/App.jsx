import ComparisonRow from './components/ComparisonRow';
import ShopDialog from './components/ShopDialog';
import { lazy, useState, useEffect, useMemo, useRef } from 'react';
import {
  Cpu, ShoppingCart, Search, ShieldCheck, Truck,
  RotateCcw, Sparkles, ChevronRight, ChevronLeft, Layers,
  Monitor, Zap, Trash2, Plus, AlertCircle, CheckCircle2, X,
  HardDrive, Fan, Box, Loader2, User, AlertTriangle, Settings, Eye, EyeOff, CreditCard, BarChart2, Scale, Minus
} from 'lucide-react';
import { productService, authService, aiService, pcBuildService, orderService, cartService, getApiErrorMessage } from './services/api';
import { catalogQuery, productFacets, facetOptions, normalizeProduct } from './services/catalogFilters';
import { analyzeBuild, getCompatibilityErrors, ramTypesMatch, rankReplacementCandidates } from './services/customerBuild';
import { ShopHeader, StoreHero, ProductList, Categories, StoreFooter } from './components/StoreFront';
import { SlidersHorizontal } from 'lucide-react';
import OrderLookupModal from './components/OrderLookupModal';
import OrderHistoryPanel from './components/OrderHistoryPanel';
import AIChatBox from './components/AIChatBox';
import ProductGallery from './components/ProductGallery';
import ProductReviews from './components/ProductReviews';
import { buildLineTotal, formatBuildPrice, sumBuildPrices } from './services/buildPricing';
import useShopCart, { readCustomerCart, readAccessToken } from './services/useShopCart';

const StaffPanel = lazy(() => import('./components/StaffPanel'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));

const emptyCheckoutForm = { receiverName: '', receiverPhone: '', email: '', shippingAddress: '' };
const emptyProfileForm = { fullName: '', email: '', phoneNumber: '', address: '', role: '', status: '', createdAt: '', updatedAt: '' };
const emptyProfilePassword = { currentPassword: '', newPassword: '', confirmPassword: '' };

function readStoredUser() {
  try {
    return readAccessToken() ? JSON.parse(localStorage.getItem('pcstore_user')) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'builder'
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [productRefresh, setProductRefresh] = useState(0);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const reconnect = () => { setOffline(false); setProductRefresh(value => value + 1); };
    const disconnected = () => setOffline(true);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnected);
    return () => {
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnected);
    };
  }, []);

  const [chatOpen, setChatOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const [orderLookupCode, setOrderLookupCode] = useState(() => new URLSearchParams(window.location.search).get('orderCode') || '');
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [isStaffPanelOpen, setIsStaffPanelOpen] = useState(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isCatalogPanelOpen, setIsCatalogPanelOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [metadataError, setMetadataError] = useState(false);
  const [metadataAttempt, setMetadataAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);

  // States Tìm kiếm & Lọc
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('ALL');
  const [priceRange, setPriceRange] = useState('ALL');
  const [sortBy, setSortBy] = useState('default');
  const { categoryType: queryCategory, searchTerm: queryTerm, sortBy: querySort } =
    catalogQuery(activeTab, selectedCategoryTab, searchTerm, sortBy);
  const inventoryQuery = useMemo(() => ({ categoryType: queryCategory, searchTerm: queryTerm, sortBy: querySort }),
    [queryCategory, queryTerm, querySort]);
  const inventoryFiltersRef = useRef(inventoryQuery);
  useEffect(() => { inventoryFiltersRef.current = inventoryQuery; }, [inventoryQuery]);

  // State bộ lọc theo danh mục
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [socketFilter, setSocketFilter] = useState('ALL');
  const [coreFilter, setCoreFilter] = useState('ALL');
  const [chipsetFilter, setChipsetFilter] = useState('ALL');
  const [ramTypeFilter, setRamTypeFilter] = useState('ALL');
  const [formFactorFilter, setFormFactorFilter] = useState('ALL');
  const [facetFilter, setFacetFilter] = useState('ALL');
  const [wattageFilter, setWattageFilter] = useState('ALL');

  // State So Sánh Linh Kiện
  const [compareList, setCompareList] = useState([]); // tối đa 3 sản phẩm, cùng categoryType
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState('');


  // State Xem chi tiết sản phẩm
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequest = useRef(0);

  // Auth State & Single Modal (Sign In / Sign Up)
  const [authError, setAuthError] = useState('');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState('signin'); // signin | signup | forgot | reset
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(readStoredUser);
  const accessToken = readAccessToken();
  useEffect(() => {
    const syncSession = event => {
      if (event.key === null || event.key === 'pcstore_user' || event.key === 'pcstore_access_token') setCurrentUser(readStoredUser());
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, []);
  const [permissionState, setPermissionState] = useState({ userId: null, permissions: [] });
  const currentUserId = currentUser?.id;
  const currentUserRole = currentUser?.role;
  const userPermissions = permissionState.userId === currentUserId ? permissionState.permissions : [];

  useEffect(() => {
    let active = true;
    if (!currentUserId || !readAccessToken())
      return () => { active = false; };

    authService.getPermissions()
      .then(result => {
        if (active) setPermissionState({ userId: currentUserId, permissions: result.permissions || [] });
      })
      .catch(error => {
        if (active && error.response?.status === 401 && readAccessToken() === accessToken) {
          localStorage.removeItem('pcstore_access_token');
          localStorage.removeItem('pcstore_user');
          setCurrentUser(null);
          setIsProfileOpen(false);
          setIsAdminPanelOpen(false);
          setIsStaffPanelOpen(false);
          setIsCatalogPanelOpen(false);
          setAuthTab('signin');
          setAuthError('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
          setIsAuthOpen(true);
        }
        if (active) setPermissionState({ userId: currentUserId, permissions: [] });
      });
    return () => { active = false; };
  }, [currentUserId, currentUserRole, accessToken]);
  const cart = useShopCart(currentUser, accessToken);
  const { items: cartItems } = cart;
  const cartPriceRefresh = useRef(null);
  const refreshCartPrices = cart.refreshPrices;
  useEffect(() => { cartPriceRefresh.current = refreshCartPrices; }, [refreshCartPrices]);
  const [checkoutSession, setCheckoutSession] = useState(cart.session);
  const buildActionPending = useRef(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState(emptyCheckoutForm);
  const [voucherCode, setVoucherCode] = useState('');
  const [validatedVoucher, setValidatedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState(null);

  // Auth Form State
  const [authForm, setAuthForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
    address: ''
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authSuccess, setAuthSuccess] = useState('');

  // Profile Form State
  const [profileForm, setProfileForm] = useState(emptyProfileForm);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profilePasswordForm, setProfilePasswordForm] = useState(emptyProfilePassword);
  const [profilePasswordLoading, setProfilePasswordLoading] = useState(false);

  // Builder State
  const [resetOpen, setResetOpen] = useState(false);
  const [selectedParts, setSelectedParts] = useState({});
  const [modalCategory, setModalCategory] = useState(null);
  const [builderSearch, setBuilderSearch] = useState(''); // Thêm state tìm kiếm trong modal
  const [builderFilters, setBuilderFilters] = useState({});
  const [builderPriceRange, setBuilderPriceRange] = useState('ALL');
  const [replacementPart, setReplacementPart] = useState(null);
  const replacementRequest = useRef(0);
  const [replacementProducts, setReplacementProducts] = useState([]);
  const [replacementLoading, setReplacementLoading] = useState(false);
  const [replacementError, setReplacementError] = useState('');
  const [selectedReplacementId, setSelectedReplacementId] = useState(null);

  // BUILD PC AI
  const [aiBudgetMillions, setAiBudgetMillions] = useState(25);
  const [aiPurpose, setAiPurpose] = useState('gaming');
  const [aiCategoryOverride, setAiCategoryOverride] = useState(null);
  const aiSelectedCategories = aiCategoryOverride ?? [
    'CPU', 'Mainboard', 'RAM', ...(aiPurpose === 'office' ? [] : ['GPU']), 'SSD', 'PSU', 'Case', 'Cooler',
  ];
  const [aiNotes, setAiNotes] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiApplying, setAiApplying] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiRecommendation, setAiRecommendation] = useState(null);
  const [buildName, setBuildName] = useState('Cấu hình tự chọn');
  const [buildSaveLoading, setBuildSaveLoading] = useState(false);
  const [buildSaveMessage, setBuildSaveMessage] = useState('');

  if (checkoutSession !== cart.session) {
    setCheckoutSession(cart.session);
    setNotice(null);
    setChatOpen(false);
    setIsCartOpen(false);
    setCheckoutForm(emptyCheckoutForm);
    setVoucherCode('');
    setValidatedVoucher(null);
    setVoucherError('');
    setCheckoutError('');
    setCheckoutLoading(false);
    setOrderConfirmation(null);
    setIsProfileOpen(false);
    setIsOrderHistoryOpen(false);
    setProfileForm(emptyProfileForm);
    setProfilePasswordForm(emptyProfilePassword);
    setProfileLoading(false);
    setProfilePasswordLoading(false);
    setProfileError('');
    setProfileSuccess('');
    setBuildSaveLoading(false);
    setBuildSaveMessage('');
  }

  // Tải danh sách sản phẩm từ backend API
  const [allProducts, setAllProducts] = useState([]);

  // Reset bộ lọc khi đổi danh mục
  const resetCategoryFilters = () => {
    setBrandFilter('ALL');
    setSocketFilter('ALL');
    setCoreFilter('ALL');
    setChipsetFilter('ALL');
    setRamTypeFilter('ALL');
    setFormFactorFilter('ALL');
    setFacetFilter('ALL');
    setWattageFilter('ALL');
    setPriceRange('ALL');
  };

  // Áp dụng bộ lọc client-side khi filter thay đổi
  const products = useMemo(() => {
    let filtered = [...allProducts];

    if (brandFilter !== 'ALL') {
      filtered = filtered.filter(p => p.brand?.toLowerCase() === brandFilter.toLowerCase());
    }
    if (socketFilter !== 'ALL') {
      filtered = filtered.filter(p => p.socket === socketFilter);
    }
    if (coreFilter !== 'ALL') {
      // coreFilter dạng "4", "6", "8", "12+", "16+" lấy từ additionalSpecs
      filtered = filtered.filter(p => {
        const specs = p.additionalSpecs || {};
        const cores = Number(specs.coreCount) || 0;
        if (coreFilter === '2') return cores === 2;
        if (coreFilter === '4') return cores === 4;
        if (coreFilter === '6') return cores === 6;
        if (coreFilter === '8') return cores === 8;
        if (coreFilter === '12+') return cores >= 12;
        if (coreFilter === '16+') return cores >= 16;
        return true;
      });
    }
    if (chipsetFilter !== 'ALL') {
      filtered = filtered.filter(p => p.chipset === chipsetFilter);
    }
    if (ramTypeFilter !== 'ALL') {
      filtered = filtered.filter(p => p.ramType && p.ramType.includes(ramTypeFilter));
    }
    if (formFactorFilter !== 'ALL') {
      filtered = filtered.filter(p => p.formFactor === formFactorFilter);
    }
    if (facetFilter !== 'ALL') {
      filtered = filtered.filter(p => productFacets(p).includes(facetFilter));
    }
    if (wattageFilter !== 'ALL') {
      filtered = filtered.filter(p => {
        const w = p.tdpWattage || 0;
        if (wattageFilter === 'UNDER_500') return w < 500;
        if (wattageFilter === '500_650') return w >= 500 && w <= 650;
        if (wattageFilter === '650_850') return w > 650 && w <= 850;
        if (wattageFilter === 'OVER_850') return w > 850;
        return true;
      });
    }
    // Lọc khoảng giá client-side
    if (priceRange !== 'ALL') {
      const priceRangeMap = {
        'UNDER_2M': [0, 2000000],
        '2M_5M': [2000000, 5000000],
        '5M_10M': [5000000, 10000000],
        '10M_20M': [10000000, 20000000],
        'OVER_20M': [20000000, Infinity],
      };
      const [minP, maxP] = priceRangeMap[priceRange] || [0, Infinity];
      filtered = filtered.filter(p => (p.price || 0) >= minP && (p.price || 0) < maxP);
    }

    return filtered;
  }, [allProducts, brandFilter, socketFilter, coreFilter, chipsetFilter, ramTypeFilter, formFactorFilter, facetFilter, wattageFilter, priceRange]);


  // Tải danh mục ban đầu
  useEffect(() => {
    let active = true;
    const fetchInit = async () => {
      const [categoryResult, brandResult] = await Promise.allSettled([
        productService.getCategories(), productService.getBrands(),
      ]);
      if (!active) return;
      if (categoryResult.status === 'fulfilled') setCategories(Array.isArray(categoryResult.value) ? categoryResult.value : []);
      if (brandResult.status === 'fulfilled') setBrands(Array.isArray(brandResult.value) ? brandResult.value : []);
      setMetadataError(categoryResult.status === 'rejected' || brandResult.status === 'rejected');
    };
    void fetchInit();
    return () => { active = false; };
  }, [metadataAttempt]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const loadProducts = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setApiError(null);
      try {
        // Filter prices client-side so the price-range counts use the full result set.
        const prodData = await productService.getProducts(inventoryQuery, controller.signal);
        if (!active) return;
        setAllProducts((Array.isArray(prodData) ? prodData : []).map(normalizeProduct));
      } catch {
        if (active) {
          setAllProducts([]);
          setApiError('Không thể tải sản phẩm từ PCSTORE. Vui lòng thử lại sau.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadProducts();
    return () => {
      controller.abort();
      active = false;
    };
  }, [inventoryQuery, productRefresh]);

  const showCatalog = () => {
    setActiveTab('home');
    setChatOpen(false);
    requestAnimationFrame(() => document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' }));
  };

  const chooseCategory = categoryType => {
    setSearchTerm('');
    handleCategoryTabChange(categoryType);
    showCatalog();
  };

  const clearFilters = () => {
    setSearchTerm('');
    resetCategoryFilters();
    setSelectedCategoryTab('ALL');
    setSortBy('default');
  };

  const navigate = target => {
    setChatOpen(false);
    if (target === 'home') clearFilters();
    setActiveTab(target);
    window.scrollTo({ top: 0 });
  };

  const closeAuth = () => {
    setIsAuthOpen(false);
    setShowPassword(false);
    setResetToken('');
    setAuthSuccess('');
    setAuthError('');
    setAuthForm(previous => ({ ...previous, password: '', confirmPassword: '' }));
  };

  const closePicker = () => {
    setModalCategory(null);
    setBuilderSearch('');
    setBuilderFilters({});
    setBuilderPriceRange('ALL');
  };

  const handleCategoryTabChange = (categoryType) => {
    if (categoryType !== selectedCategoryTab) resetCategoryFilters();
    setSelectedCategoryTab(categoryType);
  };

  // Mở modal chi tiết sản phẩm
  const handleOpenDetail = async (productId) => {
    const requestId = ++detailRequest.current;
    setSelectedProduct(null);
    try {
      setIsDetailOpen(true);
      setDetailLoading(true);
      const data = normalizeProduct(await productService.getProductById(productId));
      if (detailRequest.current === requestId) setSelectedProduct(data);
    } catch (err) {
      console.error(err?.code ?? err?.name);
    } finally {
      if (detailRequest.current === requestId) setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!compareError) return;
    const timeout = setTimeout(() => setCompareError(''), 3000);
    return () => clearTimeout(timeout);
  }, [compareError]);

  const handleToggleCompare = (product) => {
    setCompareError('');
    const alreadyIn = compareList.find(p => p.id === product.id);

    if (alreadyIn) {
      setCompareList(prev => prev.filter(p => p.id !== product.id));
      return;
    }

    // Kiểm tra cùng loại danh mục
    if (compareList.length > 0 && compareList[0].categoryType !== product.categoryType) {
      setCompareError(`Chỉ so sánh được sản phẩm cùng loại! (Đang chọn: ${compareList[0].categoryType})`);
      return;
    }

    // Tối đa 3 sản phẩm
    if (compareList.length >= 3) {
      setCompareError('Chỉ so sánh tối đa 3 sản phẩm cùng lúc!');
      return;
    }

    // The list already supplies all specs used by the comparison table.
    setCompareList(prev => [...prev, product]);
  };

  // Mở hồ sơ người dùng
  const handleOpenProfile = async () => {
    if (!currentUser) return;
    setProfileError('');
    setProfileSuccess('');
    setProfileForm({
      fullName: currentUser.fullName || '',
      email: currentUser.email || '',
      phoneNumber: currentUser.phoneNumber || '',
      address: currentUser.address || '',
      role: currentUser.role || '',
      status: currentUser.status || '',
      createdAt: currentUser.createdAt || '',
      updatedAt: currentUser.updatedAt || ''
    });
    setProfilePasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setIsProfileOpen(true);

    try {
      const data = await authService.getProfile(currentUser.id);
      if (!cart.isCurrent()) return;
      setProfileForm(prev => ({
        ...prev,
        fullName: data.fullName || '',
        email: data.email || '',
        phoneNumber: data.phoneNumber || '',
        address: data.address || '',
        role: data.role || '',
        status: data.status || '',
        createdAt: data.createdAt || '',
        updatedAt: data.updatedAt || ''
      }));
    } catch (err) {
      console.warn('Lỗi lấy hồ sơ:', err?.code ?? err?.name);
    }
  };

  // Lưu hồ sơ
  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    try {
      setProfileLoading(true);
      const res = await authService.updateProfile(currentUser.id, {
        fullName: profileForm.fullName,
        phoneNumber: profileForm.phoneNumber,
        address: profileForm.address
      });
      if (!cart.isCurrent()) return;
      setProfileSuccess(res.message || 'Cập nhật thông tin thành công!');
      setCurrentUser(prev => ({ ...prev, ...res.user }));
      localStorage.setItem('pcstore_user', JSON.stringify({ ...currentUser, ...res.user }));
    } catch (err) {
      if (cart.isCurrent()) setProfileError(err.response?.data?.detail || err.response?.data?.message || 'Lỗi cập nhật hồ sơ.');
    } finally {
      if (cart.isCurrent()) setProfileLoading(false);
    }
  };

  const handleProfilePasswordSubmit = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    if (profilePasswordForm.newPassword.length < 8) {
      setProfileError('Mật khẩu mới phải có ít nhất 8 ký tự.');
      return;
    }
    if (profilePasswordForm.newPassword !== profilePasswordForm.confirmPassword) {
      setProfileError('Mật khẩu xác nhận không khớp.');
      return;
    }

    try {
      setProfilePasswordLoading(true);
      const result = await authService.changePassword(currentUser.id, profilePasswordForm);
      if (!cart.isCurrent()) return;
      setProfilePasswordLoading(false);
      updateWorkspaceUser({}, result.accessToken);
      setProfilePasswordForm(emptyProfilePassword);
      setProfileSuccess(result.message || 'Đổi mật khẩu thành công.');
    } catch (err) {
      if (cart.isCurrent()) setProfileError(err.response?.data?.message || 'Không thể đổi mật khẩu.');
    } finally {
      if (cart.isCurrent()) setProfilePasswordLoading(false);
    }
  };

  // Đăng ký / Đăng nhập
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');

    if (authTab === 'forgot') {
      try {
        setAuthLoading(true);
        const res = await authService.requestPasswordReset({ email: authForm.email });
        setAuthSuccess(res.message || 'Nếu email tồn tại, hướng dẫn đặt lại sẽ được gửi.');
        setResetToken(res.developmentResetToken || '');
        setAuthTab('reset');
        setAuthForm(prev => ({ ...prev, password: '', confirmPassword: '' }));
      } catch (err) {
        const detail = err.response?.data?.detail;
        setAuthError(err.response?.status === 503 && detail?.includes('chưa được cấu hình')
          ? 'Tính năng đặt lại mật khẩu qua email chưa mở. Vui lòng liên hệ bộ phận hỗ trợ của cửa hàng.'
          : getApiErrorMessage(err, 'Không thể yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau.'));
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (authTab === 'reset') {
      if (authForm.password.length < 8) {
        setAuthError('Mật khẩu mới phải có ít nhất 8 ký tự.');
        return;
      }
      if (authForm.password !== authForm.confirmPassword) {
        setAuthError('Mật khẩu xác nhận không khớp.');
        return;
      }

      try {
        setAuthLoading(true);
        const res = await authService.resetPassword({
          email: authForm.email,
          resetToken,
          newPassword: authForm.password
        });
        setAuthSuccess(res.message || 'Đặt lại mật khẩu thành công.');
        setAuthTab('signin');
        setResetToken('');
        setAuthForm(prev => ({ ...prev, password: '', confirmPassword: '' }));
      } catch (err) {
        setAuthError(err.response?.data?.message || 'Không thể đặt lại mật khẩu.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    const signingUp = authTab === 'signup';
    if (signingUp && authForm.password !== authForm.confirmPassword) {
      setAuthError('Mật khẩu xác nhận không khớp!');
      return;
    }
    if (signingUp && authForm.password.length < 8) {
      setAuthError('Mật khẩu phải từ 8 ký tự trở lên.');
      return;
    }

    try {
      setAuthLoading(true);
      const result = signingUp
        ? await authService.register(authForm)
        : await authService.login({ email: authForm.email, password: authForm.password });
      if (readAccessToken() !== accessToken) return;
      if (!result.accessToken || !result.user?.id) throw new Error('Phản hồi đăng nhập không hợp lệ.');
      try {
        localStorage.setItem('pcstore_access_token', result.accessToken);
        localStorage.setItem('pcstore_user', JSON.stringify(result.user));
      } catch {
        if (readAccessToken() === result.accessToken) localStorage.removeItem('pcstore_access_token');
        setAuthError('Không lưu được phiên. Hãy bật lưu trữ trình duyệt rồi đăng nhập lại.');
        return;
      }
      setCurrentUser(result.user);
      setIsAuthOpen(false);
      setShowPassword(false);
      setAuthSuccess('');
      setAuthForm({ fullName: '', email: '', password: '', confirmPassword: '', phoneNumber: '', address: '' });
    } catch (err) {
      setAuthError(getApiErrorMessage(err, signingUp ? 'Đăng ký thất bại.' : 'Đăng nhập thất bại.'));
    } finally {
      setAuthLoading(false);
    }
  };

  // Đăng xuất
  const handleLogout = async () => {
    const previousToken = readAccessToken();
    localStorage.removeItem('pcstore_user');
    localStorage.removeItem('pcstore_access_token');
    setCurrentUser(null);
    setIsProfileOpen(false);
    setIsStaffPanelOpen(false);
    setIsAdminPanelOpen(false);
    setIsCatalogPanelOpen(false);
    try {
      await authService.logout(previousToken);
    } catch (err) {
      console.warn('Lỗi logout:', err?.code ?? err?.name);
    }
  };

  // Thuật toán kiểm tra tính tương thích phần cứng
  const totalPrice = sumBuildPrices(Object.values(selectedParts));
  const cartSubtotal = sumBuildPrices(cartItems);
  const activeVoucher = validatedVoucher?.code === voucherCode.trim().toUpperCase()
    && validatedVoucher?.orderSubtotal === cartSubtotal ? validatedVoucher : null;
  const cartTotal = activeVoucher?.totalAmount ?? cartSubtotal;
  const { errors: compatibilityErrors, checks: compatibilityChecks, estimatedWatts: estimatedTdp, psuWatts: psuWattage } = analyzeBuild(selectedParts);
  const cpu = selectedParts.CPU;
  const mb = selectedParts.Mainboard;
  const ram = selectedParts.RAM;

  const handleSelectPart = (product) => {
    setSelectedParts(prev => ({ ...prev, [product.categoryType]: product }));
    setModalCategory(null);
    setBuilderSearch('');
    setBuilderFilters({});
    setBuilderPriceRange('ALL');
    closeReplacements();
  };

  const openCart = () => {
    if (!cart.session.allowed || !cart.isCurrent()) return;
    setCheckoutForm(previous => ({
      receiverName: previous.receiverName || currentUser?.fullName || '',
      receiverPhone: previous.receiverPhone || currentUser?.phoneNumber || '',
      email: previous.email || currentUser?.email || '',
      shippingAddress: previous.shippingAddress || currentUser?.address || '',
    }));
    setOrderConfirmation(null);
    setCheckoutError('');
    setNotice(null);
    setChatOpen(false);
    setIsCartOpen(true);
  };

  const clearCartQuote = () => {
    setValidatedVoucher(null);
    setVoucherError('');
    setOrderConfirmation(null);
    setCheckoutError('');
  };

  const addProductsToCart = (products, quantity = 1) => cart.run(async ({ request, publish, isCurrent }) => {
    const existing = new Map(cartItems.map(item => [item.id, item]));
    for (const product of products) {
      const nextQuantity = (existing.get(product.id)?.quantity || 0) + quantity;
      if (nextQuantity > product.stockQuantity) {
        throw new Error(`Số lượng của ${product.name} vượt tồn kho hiện tại.`);
      }
      existing.set(product.id, { ...product, quantity: nextQuantity });
    }

    const added = products.map(product => ({ productId: product.id, quantity }));
    const nextItems = cart.session.guest
      ? [...existing.values()]
      : readCustomerCart(await cartService.add(added, request), cart.session.userId);
    if (isCurrent()) {
      publish(nextItems);
      clearCartQuote();
    }
  });

  const addToCart = async (product) => {
    if (!cart.session.allowed || !product?.id) return;
    try {
      await addProductsToCart([product]);
      if (cart.isCurrent()) setNotice({ name: product.name });
    } catch (error) {
      if (!cart.isCurrent()) return;
      openCart();
      setCheckoutError(getApiErrorMessage(error, 'Không thể thêm sản phẩm vào giỏ hàng.'));
    }
  };

  const addBuildToCart = async () => {
    const parts = Object.values(selectedParts);
    if (!parts.length || compatibilityErrors.length) return;
    setBuildSaveMessage('');
    try {
      await applyBuild(parts, 'cart', false);
    } catch (error) {
      if (cart.isCurrent()) setBuildSaveMessage(getApiErrorMessage(error, 'Không thể thêm cấu hình vào giỏ hàng.'));
    }
  };

  const updateCartQuantity = async (productId, quantity) => {
    try {
      await cart.run(async ({ request, publish, isCurrent }) => {
        const nextItems = cart.session.guest
          ? cartItems.map(item => item.id === productId ? { ...item, quantity } : item).filter(item => item.quantity > 0)
          : readCustomerCart(await cartService.setQuantity(productId, quantity, request), cart.session.userId);
        if (isCurrent()) {
          publish(nextItems);
          clearCartQuote();
        }
      });
    } catch (error) {
      if (cart.isCurrent()) setCheckoutError(getApiErrorMessage(error, 'Không thể cập nhật số lượng.'));
    }
  };

  const handleValidateVoucher = async () => {
    try {
      await cart.run(async ({ request, isCurrent }) => {
        setVoucherError('');
        setValidatedVoucher(null);
        const result = await orderService.validateVoucher(voucherCode.trim(), cartSubtotal, request);
        if (isCurrent()) setValidatedVoucher(result);
      });
    } catch (error) {
      if (cart.isCurrent()) setVoucherError(getApiErrorMessage(error, 'Không thể kiểm tra mã voucher.'));
    }
  };

  const handleCheckout = async event => {
    event.preventDefault();
    const digits = checkoutForm.receiverPhone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 20 || /[a-z]/i.test(checkoutForm.receiverPhone)) {
      setCheckoutError('Số điện thoại cần từ 7 đến 20 chữ số.');
      event.currentTarget.elements.receiverPhone.focus();
      return;
    }
    if (voucherCode.trim() && !activeVoucher) {
      setCheckoutError('Hãy kiểm tra lại mã voucher hoặc xóa mã trước khi đặt đơn.');
      return;
    }

    try {
      await cart.run(async ({ request, publish, isCurrent }) => {
        setCheckoutError('');
        setCheckoutLoading(true);
        try {
          const result = await orderService.createOrder({
            ...checkoutForm,
            paymentMethod: 'COD',
            voucherCode: activeVoucher?.code ?? null,
            expectedTotal: cartTotal,
            items: cartItems.map(item => ({ productId: item.id, quantity: item.quantity })),
          }, request);
          if (!isCurrent()) return;
          publish(cart.session.guest ? [] : readCustomerCart(result.cart, cart.session.userId));
          setOrderConfirmation(result);
          setCheckoutForm(emptyCheckoutForm);
          setVoucherCode('');
          setValidatedVoucher(null);
        } catch (error) {
          if (error.response?.status === 409 && isCurrent()) {
            setValidatedVoucher(null);
            if (cart.session.guest) {
              const latest = await Promise.allSettled(cartItems.map(item => productService.getProductById(item.id)));
              const prices = new Map(latest.flatMap(result => result.status === 'fulfilled'
                ? [[result.value.id, result.value]]
                : []));
              publish(cartItems.map(item => prices.has(item.id) ? { ...item, ...prices.get(item.id), quantity: item.quantity } : item));
            } else {
              const latest = await cartService.get(request);
              publish(readCustomerCart(latest, cart.session.userId));
            }
          }
          throw error;
        } finally {
          if (isCurrent()) setCheckoutLoading(false);
        }
      });
    } catch (error) {
      if (cart.isCurrent()) setCheckoutError(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code)
        ? 'Chưa xác nhận được kết quả. Vui lòng kiểm tra đơn hàng hoặc liên hệ hỗ trợ trước khi đặt lại để tránh trùng đơn.'
        : getApiErrorMessage(error, 'Không thể tạo đơn hàng.'));
    }
  };

  useEffect(() => {
    let active = true;
    let connection;
    const refreshInventoryProducts = async () => {
      const updateCartPrices = cartPriceRefresh.current;
      try {
        const requestedQuery = inventoryFiltersRef.current;
        const currentProducts = (await productService.getProducts(requestedQuery)).map(normalizeProduct);
        if (!active || requestedQuery !== inventoryFiltersRef.current) return;
        const productsById = new Map(currentProducts.map(product => [product.id, product]));
        setAllProducts(currentProducts);
        updateCartPrices?.(productsById);
        setSelectedParts(parts => Object.fromEntries(Object.entries(parts).map(([type, part]) => {
          const latestProduct = productsById.get(part.id);
          return [type, latestProduct ? { ...part, stockQuantity: latestProduct.stockQuantity, price: latestProduct.price } : part];
        })));
      } catch (error) {
        console.error('Không thể đồng bộ tồn kho realtime:', error?.code ?? error?.name);
      }
    };
    const connect = async () => {
      try {
        const connected = await orderService.connectToNewOrderNotifications(
          undefined,
          undefined,
          undefined,
          refreshInventoryProducts,
        );
        if (!active) {
          await connected.stop();
          return;
        }
        connection = connected;
      } catch (error) {
        console.warn('Không thể kết nối đồng bộ tồn kho realtime:', error?.code ?? error?.name);
      }
    };
    void connect();
    return () => {
      active = false;
      void connection?.stop();
    };
  }, []);

  const closeReplacements = () => {
    replacementRequest.current += 1;
    setReplacementPart(null);
    setSelectedReplacementId(null);
  };

  const handleOpenReplacementSuggestions = async (part) => {
    const requestId = ++replacementRequest.current;
    setReplacementPart(part);
    setReplacementProducts([]);
    setSelectedReplacementId(null);
    setReplacementError('');
    setReplacementLoading(true);

    try {
      const products = await productService.getProducts({ categoryType: part.categoryType });
      if (requestId === replacementRequest.current) setReplacementProducts(products.map(normalizeProduct));
    } catch (error) {
      console.error('Lỗi khi tải linh kiện thay thế:', error?.code ?? error?.name);
      if (requestId === replacementRequest.current) setReplacementError('Không thể tải danh sách linh kiện thay thế. Vui lòng thử lại.');
    } finally {
      if (requestId === replacementRequest.current) setReplacementLoading(false);
    }
  };

  const replacementSuggestions = replacementPart ? rankReplacementCandidates(
    replacementPart, replacementProducts, product => getCompatibilityErrors({ ...selectedParts, [replacementPart.categoryType]: product }).length === 0,
  ) : [];

  const handleConfirmReplacement = () => {
    const product = replacementSuggestions.find(item => item.id === selectedReplacementId);
    if (!product) return;
    handleSelectPart(product);
  };

  const handleRemovePart = (categoryType) => {
    setSelectedParts(prev => {
      const updated = { ...prev };
      delete updated[categoryType];
      return updated;
    });
  };

  // Lọc sản phẩm tương thích trong Modal Chọn Linh Kiện
  const getCompatibleProducts = (categoryType) => {
    let list = allProducts.filter(p => p.categoryType?.toLowerCase() === categoryType.toLowerCase());

    // Ràng buộc tính tương thích
    if (categoryType === 'CPU' && mb?.socket) {
      list = list.filter(p => p.socket?.trim().toLowerCase() === mb.socket.trim().toLowerCase());
    }
    if (categoryType === 'Mainboard') {
      if (cpu?.socket) {
        list = list.filter(p => p.socket?.trim().toLowerCase() === cpu.socket.trim().toLowerCase());
      }
      if (ram?.ramType) {
        list = list.filter(p => ramTypesMatch(p.ramType, ram.ramType) !== false);
      }
    }
    if (categoryType === 'RAM' && mb?.ramType) {
      list = list.filter(p => ramTypesMatch(mb.ramType, p.ramType) !== false);
    }

    return list;
  };

  const getBuilderFilterFields = (categoryType) => {
    const fieldsByCategory = {
      CPU: [
        { key: 'socket', label: 'Socket', getValue: p => p.socket },
        { key: 'coreCount', label: 'Số nhân', getValue: p => p.additionalSpecs?.coreCount, unit: ' nhân' },
      ],
      Mainboard: [
        { key: 'socket', label: 'Socket', getValue: p => p.socket },
        { key: 'chipset', label: 'Chipset', getValue: p => p.chipset },
        { key: 'ramType', label: 'Chuẩn RAM', getValue: p => p.ramType },
        { key: 'formFactor', label: 'Kích thước', getValue: p => p.formFactor },
      ],
      RAM: [
        { key: 'ramType', label: 'Chuẩn RAM', getValue: p => p.ramType },
        { key: 'capacityGb', label: 'Dung lượng', getValue: p => p.additionalSpecs?.capacityGb, unit: ' GB' },
        { key: 'ramBusSpeed', label: 'Tốc độ', getValue: p => p.ramBusSpeed, unit: ' MHz' },
      ],
      GPU: [
        { key: 'vramGb', label: 'VRAM', getValue: p => p.additionalSpecs?.vramGb, unit: ' GB' },
      ],
      SSD: [
        { key: 'interfaceType', label: 'Giao tiếp', getValue: p => p.additionalSpecs?.interfaceType },
        { key: 'capacityGb', label: 'Dung lượng', getValue: p => p.additionalSpecs?.capacityGb, unit: ' GB' },
        { key: 'formFactor', label: 'Kích thước', getValue: p => p.formFactor || p.additionalSpecs?.formFactor },
      ],
      HDD: [
        { key: 'interfaceType', label: 'Giao tiếp', getValue: p => p.additionalSpecs?.interfaceType },
        { key: 'capacityGb', label: 'Dung lượng', getValue: p => p.additionalSpecs?.capacityGb, unit: ' GB' },
        { key: 'formFactor', label: 'Kích thước', getValue: p => p.formFactor || p.additionalSpecs?.formFactor },
      ],
      PSU: [
        { key: 'wattage', label: 'Công suất', getValue: p => p.tdpWattage || p.additionalSpecs?.wattage, unit: ' W' },
        { key: 'efficiencyRating', label: 'Hiệu suất', getValue: p => p.additionalSpecs?.efficiencyRating },
        { key: 'modularType', label: 'Dây nguồn', getValue: p => p.additionalSpecs?.modularType },
      ],
      Case: [
        { key: 'formFactor', label: 'Kích thước', getValue: p => p.formFactor },
      ],
      Cooler: [
        { key: 'coolingType', label: 'Loại tản nhiệt', getValue: p => p.additionalSpecs?.coolingType },
        { key: 'socket', label: 'Socket hỗ trợ', getValue: p => p.socket },
      ],
    };

    return [
      { key: 'brand', label: 'Thương hiệu', getValue: p => p.brand },
      ...(fieldsByCategory[categoryType] || []),
    ];
  };

  const getFilteredBuilderProducts = (categoryType, compatibleProducts) => {
    let list = compatibleProducts;

    // Lọc theo tìm kiếm trong modal
    if (builderSearch.trim()) {
      const term = builderSearch.trim().toLowerCase();
      list = list.filter(p => p.name?.toLowerCase().includes(term) || p.brand?.toLowerCase().includes(term));
    }

    const filterFields = getBuilderFilterFields(categoryType);
    for (const field of filterFields) {
      const selectedValue = builderFilters[field.key];
      if (selectedValue && selectedValue !== 'ALL') {
        list = list.filter(product => {
          const value = field.getValue(product);
          if (value == null) return false;
          return field.key === 'ramType'
            ? String(value).toLowerCase().includes(selectedValue.toLowerCase())
            : String(value) === selectedValue;
        });
      }
    }

    const priceRanges = {
      UNDER_2M: [0, 2000000],
      '2M_5M': [2000000, 5000000],
      '5M_10M': [5000000, 10000000],
      '10M_20M': [10000000, 20000000],
      OVER_20M: [20000000, Infinity],
    };
    if (builderPriceRange !== 'ALL') {
      const [minPrice, maxPrice] = priceRanges[builderPriceRange];
      list = list.filter(product => product.price >= minPrice && product.price < maxPrice);
    }

    return list;
  };

  const handleGenerateAiBuild = async (e) => {
    e.preventDefault();
    setAiError('');
    setAiRecommendation(null);
    if (!Number.isFinite(Number(aiBudgetMillions)) || Number(aiBudgetMillions) < 1) {
      setAiError('Ngân sách phải từ 1 triệu đồng trở lên.');
      return;
    }
    if (aiSelectedCategories.length === 0) {
      setAiError('Vui lòng chọn ít nhất một loại linh kiện cần mua.');
      return;
    }

    try {
      setAiLoading(true);
      const result = await aiService.recommendBuild({
        budget: Math.round(Number(aiBudgetMillions) * 1000000),
        purpose: aiPurpose,
        categoryTypes: aiSelectedCategories,
        notes: aiNotes.trim(),
      });
      if (!result.recommendation) {
        setAiError(result.message || 'Chưa tìm được cấu hình phù hợp. Hãy thử tăng ngân sách hoặc chọn ít linh kiện hơn.');
        return;
      }
      setAiRecommendation(result.recommendation);
    } catch (error) {
      console.error('Lỗi khi tạo cấu hình BUILD PC AI:', error?.code ?? error?.name);
      setAiError(error.response?.data?.message || 'Không thể tạo cấu hình lúc này. Vui lòng thử lại.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyBuild = async (items, destination, fromQuote = true) => {
    if (destination === 'cart' && !cart.session.allowed) throw new Error('Chức năng giỏ hàng dành cho khách mua hàng.');
    if (buildActionPending.current) throw new Error('Đang kiểm tra cấu hình. Vui lòng thử lại sau.');
    buildActionPending.current = true;
    try {
      const currentParts = (await Promise.all(items.map(item => productService.getProductById(item.id)))).map(normalizeProduct);
      const unavailable = currentParts.find(part => part.stockQuantity < 1);
      if (unavailable) throw new Error(`${unavailable.name} đã hết hàng. Vui lòng tạo lại cấu hình.`);
      const priceChanged = currentParts.some((part, index) => part.price !== items[index].price);
      if (priceChanged && fromQuote) {
        throw new Error('Giá linh kiện vừa thay đổi. Vui lòng tạo lại cấu hình để lấy báo giá mới.');
      }
      if (priceChanged) {
        setSelectedParts(Object.fromEntries(currentParts.map(part => [part.categoryType, part])));
        throw new Error('Đã cập nhật giá linh kiện. Hãy kiểm tra tổng dự toán trước khi thêm vào giỏ hàng.');
      }

      if (destination === 'builder') {
        setSelectedParts(Object.fromEntries(currentParts.map(part => [part.categoryType, part])));
        setBuildSaveMessage('');
        navigate('builder');
        window.scrollTo(0, 0);
        return;
      }

      if (!cart.isCurrent()) return;
      await addProductsToCart(currentParts);
      if (cart.isCurrent()) openCart();
    } finally {
      buildActionPending.current = false;
    }
  };

  const handleUseAiBuild = async () => {
    if (!aiRecommendation?.items) return;
    setAiError('');
    setAiApplying(true);
    try {
      await applyBuild(aiRecommendation.items, 'builder');
    } catch (error) {
      setAiError(getApiErrorMessage(error, 'Không thể dùng cấu hình này.'));
    } finally {
      setAiApplying(false);
    }
  };

  const handleSaveBuild = async (parts = selectedParts, name = buildName, purpose = 'general') => {
    if (!currentUser || !readAccessToken()) {
      setAuthTab('signin');
      setIsAuthOpen(true);
      return;
    }
    const items = Object.values(parts)
      .filter(part => part?.id)
      .map(part => ({ productId: part.id, quantity: 1 }));
    if (items.length === 0) {
      setBuildSaveMessage('Hãy chọn ít nhất một linh kiện trước khi lưu.');
      return;
    }

    setBuildSaveLoading(true);
    setBuildSaveMessage('');
    try {
      const { errors, checks } = analyzeBuild(parts);
      await pcBuildService.saveBuild(currentUser.id, name.trim() || 'Cấu hình tự chọn', items, checks > 0 && errors.length === 0, purpose);
      if (!cart.isCurrent()) return;
      setBuildSaveMessage('Đã lưu cấu hình vào hồ sơ khách hàng.');
    } catch (error) {
      if (cart.isCurrent()) setBuildSaveMessage(getApiErrorMessage(error, 'Không thể lưu cấu hình PC.'));
    } finally {
      if (cart.isCurrent()) setBuildSaveLoading(false);
    }
  };

  const renderIcon = (type) => {
    switch (type) {
      case 'CPU': return <Cpu className="w-5 h-5 text-brand-600" />;
      case 'Mainboard': return <Layers className="w-5 h-5 text-brand-600" />;
      case 'RAM': return <HardDrive className="w-5 h-5 text-brand-600" />;
      case 'GPU': return <Monitor className="w-5 h-5 text-brand-600" />;
      case 'HDD':
      case 'SSD': return <HardDrive className="w-5 h-5 text-brand-600" />;
      case 'PSU': return <Zap className="w-5 h-5 text-brand-600" />;
      case 'Case': return <Box className="w-5 h-5 text-brand-600" />;
      case 'Cooler': return <Fan className="w-5 h-5 text-brand-600" />;
      default: return <Cpu className="w-5 h-5 text-brand-600" />;
    }
  };

  const userRole = String(currentUser?.role || '').toLowerCase();
  const hasPermission = (module, action = 'view') => userRole === 'admin'
    || userPermissions.some(permission => permission.module === module
      && permission.action === action
      && permission.isAllowed);
  const canAccessStaffWork = ['staff', 'manager', 'admin'].includes(userRole)
    && hasPermission('orders', 'view');

  const updateWorkspaceUser = (updatedUser, replacementToken) => {
    if (!cart.isCurrent()) return;
    if (replacementToken) localStorage.setItem('pcstore_access_token', replacementToken);
    const nextUser = { ...currentUser, ...updatedUser };
    setCurrentUser(nextUser);
    localStorage.setItem('pcstore_user', JSON.stringify(nextUser));
  };
  const openWorkspace = async () => {
    if (!currentUser || !cart.isCurrent()) return;
    try {
      const [profile, grants] = await Promise.all([
        authService.getProfile(currentUser.id),
        authService.getPermissions(),
      ]);
      if (!cart.isCurrent()) return;
      const role = String(profile.role || '').toLowerCase();
      const permissions = grants.permissions || [];
      updateWorkspaceUser(profile);
      setPermissionState({ userId: currentUser.id, permissions });
      if (role === 'admin') {
        setIsAdminPanelOpen(true);
      } else if (['manager', 'staff'].includes(role) && permissions.some(permission =>
        permission.module === 'orders' && permission.action === 'view' && permission.isAllowed)) {
        setIsStaffPanelOpen(true);
      } else {
        setAuthError('Tài khoản này chưa có quyền truy cập khu vực làm việc.');
        setIsAuthOpen(true);
      }
    } catch (error) {
      if (!cart.isCurrent()) return;
      setAuthError(getApiErrorMessage(error, 'Không thể xác minh quyền làm việc.'));
      setIsAuthOpen(true);
    }
  };

  const isAdminWorkspace = isAdminPanelOpen && userRole === 'admin';
  const isManagerCatalog = isCatalogPanelOpen && userRole === 'manager' && hasPermission('catalog', 'view');

  if (isAdminWorkspace || isManagerCatalog) {
    return (
      <AdminPanel
        catalogOnly={isManagerCatalog}
        staffName={currentUser.fullName || (isAdminWorkspace ? 'Quản trị viên' : 'Quản lý')}
        currentUser={currentUser}
        onUserUpdated={updateWorkspaceUser}
        onLogout={handleLogout}
        permissions={userPermissions}
        isAdministrator={isAdminWorkspace}
        onClose={async () => {
          if (isManagerCatalog) {
            setIsCatalogPanelOpen(false);
            setIsStaffPanelOpen(true);
          } else {
            setIsAdminPanelOpen(false);
          }
          setProductRefresh(current => current + 1);
          try {
            const [categoryData, brandData] = await Promise.all([productService.getCategories(), productService.getBrands()]);
            setCategories(categoryData);
            setBrands(brandData);
            setBrandFilter('ALL');
            if (selectedCategoryTab !== 'ALL' && !categoryData.some(category => category.type === selectedCategoryTab))
              setSelectedCategoryTab('ALL');
          } catch (error) {
            console.error('Không thể làm mới danh mục và thương hiệu:', error?.code ?? error?.name);
          }
        }}
      />
    );
  }

  if (isStaffPanelOpen && canAccessStaffWork) {
    return (
      <StaffPanel
        staffName={currentUser.fullName || 'Nhân viên'}
        currentUser={currentUser}
        onUserUpdated={updateWorkspaceUser}
        onLogout={handleLogout}
        canLookupCustomers={userRole === 'manager' && hasPermission('customers', 'view')}
        onManageCatalog={userRole === 'manager' && hasPermission('catalog', 'view') ? () => {
          setIsStaffPanelOpen(false);
          setIsCatalogPanelOpen(true);
        } : undefined}
        permissions={userPermissions}
        onClose={() => setIsStaffPanelOpen(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-800 flex flex-col font-sans selection:bg-brand-600 selection:text-white">
      
      <a className="skip-link" href="#store-content">Đến nội dung chính</a>
      <ShopHeader toggleChat={() => setChatOpen(open => !open)} key={searchTerm} user={currentUser} tab={activeTab} navigate={navigate}
        search={searchTerm} submitSearch={term => { clearFilters(); setSearchTerm(term); showCatalog(); }}
        partCount={Object.keys(selectedParts).length}
        openWork={['staff', 'manager', 'admin'].includes(userRole) ? openWorkspace : null}
        openOrders={() => currentUser ? setIsOrderHistoryOpen(true) : setLookupOpen(true)}
        openProfile={currentUser ? handleOpenProfile : () => { setAuthError(''); setAuthTab('signin'); setIsAuthOpen(true); }}
        openCart={cart.session.allowed ? () => { openCart(); cart.reload(); } : null}
        cartSize={cartItems.reduce((sum, item) => sum + item.quantity, 0)} />
      {offline && <p className="bg-amber-100 p-3 text-center text-sm text-amber-950" role="status">Đang ngoại tuyến. Danh sách sẽ được cập nhật khi có mạng trở lại.</p>}
      {notice && !isCartOpen && <div role="status" className="cart-notice">
        <CheckCircle2 size={20}/><span>Đã thêm <b>{notice.name}</b></span>
        <button onClick={() => { setIsDetailOpen(false); openCart(); }}>Xem giỏ</button>
      </div>}
      <main id="store-content" className="flex-1 max-w-7xl mx-auto px-4 w-full py-5">
        {metadataError && (
          <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Chưa tải đủ danh mục hoặc thương hiệu.
            <button type="button" onClick={() => setMetadataAttempt(value => value + 1)} className="ml-2 font-bold underline">Thử lại</button>
          </div>
        )}
        
        {activeTab === 'ai' ? (
          <section className="max-w-5xl mx-auto space-y-6">
            <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-brand-950 to-brand-800 p-6 md:p-8 text-white shadow-lg">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-brand-500 text-white"><Sparkles className="w-6 h-6" /></div>
                <div>
                  <h1 className="text-xl md:text-2xl font-bold">Gợi ý cấu hình bằng AI</h1>
                  <p className="mt-1 text-xs md:text-sm text-brand-100">Tạo cấu hình từ sản phẩm đang còn hàng, phù hợp nhu cầu và ngân sách.</p>
                </div>
              </div>
              <p className="mt-5 inline-flex rounded-lg border border-emerald-300/30 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold text-emerald-100">
                Tổng cấu hình nằm trong ngân sách bạn nhập.
              </p>
            </div>

            <form onSubmit={handleGenerateAiBuild} className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 shadow-sm">
                <h2 className="text-sm font-black text-slate-900">Nhu cầu của bạn</h2>
                <label className="block text-xs font-bold text-slate-600">
                  Ngân sách (triệu đồng)
                  <input
                    type="number"
                    min="1"
                    max="500"
                    step="any"
                    value={aiBudgetMillions}
                    onChange={event => setAiBudgetMillions(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-black text-slate-900 focus:outline-none focus:border-brand-500"
                    required
                  />
                  <span className="mt-1 block text-[10px] font-normal text-slate-400">
                    Tối đa {Number(aiBudgetMillions || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} triệu đồng
                  </span>
                </label>
                <label className="block text-xs font-bold text-slate-600">
                  Mục đích sử dụng
                  <select
                    value={aiPurpose}
                    onChange={event => setAiPurpose(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 focus:outline-none focus:border-brand-500"
                  >
                    <option value="gaming">Chơi game</option>
                    <option value="graphics">Đồ họa, dựng phim</option>
                    <option value="office">Văn phòng, học tập</option>
                    <option value="streaming">Gaming và livestream</option>
                    <option value="general">Đa dụng</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-600">
                  Ghi chú yêu cầu (tối đa 500 ký tự)
                  <textarea
                    value={aiNotes}
                    onChange={event => setAiNotes(event.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Ví dụ: RAM DDR4, CPU AMD, main ASUS"
                    className="mt-2 w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-800 focus:outline-none focus:border-brand-500"
                  />
                </label>
              </div>

              <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <h2 className="text-sm font-black text-slate-900">Linh kiện cần mua</h2>
                <p className="mt-1 text-[11px] text-slate-500">AI chỉ chọn trong các loại bạn đánh dấu.</p>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {categories.filter(category => category.type !== 'Monitor' && category.type !== 'Other').map(category => {
                    const checked = aiSelectedCategories.includes(category.type);
                    return (
                      <label key={category.id} className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition ${
                        checked ? 'border-brand-300 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                      }`}>
                        <input
                          type="checkbox"
                          checked={checked}
                            onChange={() => setAiCategoryOverride(checked
                              ? aiSelectedCategories.filter(type => type !== category.type)
                              : [...aiSelectedCategories, category.type])}
                          className="h-4 w-4 accent-brand-600"
                        />
                        <span className="text-slate-600">{renderIcon(category.type)}</span>
                        <span className="text-xs font-bold text-slate-800">{category.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {aiError && (
                <div className="lg:col-span-5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700" role="alert">
                  {aiError}
                </div>
              )}
              <div className="lg:col-span-5 flex justify-center">
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-8 py-3 text-sm font-bold text-white shadow-md transition hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60"
                >
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {aiLoading ? 'Đang tối ưu cấu hình...' : 'Tạo cấu hình theo ngân sách'}
                </button>
              </div>
            </form>

            {aiRecommendation && (
              <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50 p-5">
                  <div>
                    <h2 className="text-sm font-black text-emerald-900">Cấu hình đề xuất</h2>
                    <p className="mt-1 text-[11px] text-emerald-800">{aiRecommendation.message}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Tổng tiền</p>
                    <p className="text-xl font-black text-red-600">{formatBuildPrice(aiRecommendation.totalPrice)}</p>
                    <p className="text-[10px] text-slate-500">Tối đa {formatBuildPrice(aiRecommendation.maxAllowedPrice)}</p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {aiRecommendation.items.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50">{renderIcon(item.categoryType)}</div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase text-brand-600">{item.categoryName}</p>
                          <p className="truncate text-xs font-bold text-slate-800">{item.name}</p>
                          <p className="text-[10px] text-slate-500">SL {item.quantity ?? 1} · Còn hàng: {item.stockQuantity}</p>
                        </div>
                      </div>
                      <p className="shrink-0 text-xs font-black text-slate-900">{formatBuildPrice(item.lineTotal ?? buildLineTotal(item.price, item.quantity))}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 p-4">
                  <div>
                    <p className="text-[10px] text-slate-500">Tổng mức sử dụng ngân sách: {aiRecommendation.budgetUsagePercent.toFixed(1)}%</p>
                    {buildSaveMessage && <p role="status" className="mt-1 text-[10px] font-semibold text-emerald-700">{buildSaveMessage}</p>}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => handleSaveBuild(
                        Object.fromEntries(aiRecommendation.items.map(item => [item.categoryType, item])),
                        'BUILD PC AI',
                        aiPurpose
                      )}
                      disabled={buildSaveLoading}
                      className="w-full rounded-xl border border-emerald-600 px-5 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50 sm:w-auto"
                    >
                      {buildSaveLoading ? 'Đang lưu...' : 'Lưu cấu hình AI'}
                    </button>
                    <button
                      type="button"
                      onClick={handleUseAiBuild}
                      disabled={aiApplying}
                      className="w-full rounded-xl bg-brand-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-brand-700 disabled:opacity-50 sm:w-auto"
                    >
                      {aiApplying ? 'Đang kiểm tra giá...' : 'Dùng cấu hình này trong Xây Dựng PC'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : activeTab === 'home' ? (
          <div className="space-y-6">
            
            {!searchTerm && selectedCategoryTab === 'ALL' && <StoreHero navigate={navigate}/>}
            <section id="catalog-section" className="space-y-4">
              <Categories categories={categories} selected={selectedCategoryTab} choose={chooseCategory}/>
              {apiError && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-md p-4">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-red-900">Chưa kết nối được kho sản phẩm</p>
                      <p className="text-[11px] text-red-700">{apiError}</p>
                    </div>
                  </div>
                  <button onClick={() => setProductRefresh(current => current + 1)} className="shrink-0 px-4 py-2 bg-[#d71920] hover:bg-red-800 text-white font-bold text-xs rounded-md transition">
                    Thử lại
                  </button>
                </div>
              )}
              
              {/* ===== BỘ LỌC THÔNG MINH THEO DANH MỤC ===== */}
              {(() => {
                // Lấy unique values từ allProducts để tạo option filter
                const inventoryBrandNames = new Set(allProducts.map(p => p.brand?.toLowerCase()).filter(Boolean));
                const inventoryBrands = [...new Set(allProducts.map(p => p.brand).filter(Boolean))];
                const uniqueBrands = (brands.length
                  ? brands.filter(brand => inventoryBrandNames.has(brand.name.toLowerCase())).map(brand => brand.name)
                  : inventoryBrands).sort((a, b) => a.localeCompare(b));
                const uniqueSockets = [...new Set(allProducts.map(p => p.socket).filter(Boolean))].sort();
                const uniqueChipsets = [...new Set(allProducts.map(p => p.chipset).filter(Boolean))].sort();
                const uniqueRamTypes = [...new Set(allProducts.map(p => p.ramType).filter(Boolean))].sort();
                const uniqueFormFactors = [...new Set(allProducts.map(p => p.formFactor).filter(Boolean))].sort();

                // Đếm sản phẩm cho từng brand
                const brandCount = {};
                allProducts.forEach(p => {
                  if (p.brand) {
                    const brandKey = p.brand.toLowerCase();
                    brandCount[brandKey] = (brandCount[brandKey] || 0) + 1;
                  }
                });

                // Đếm sản phẩm cho từng khoảng giá
                const priceRanges = [
                  { key: 'UNDER_2M', label: 'Dưới 2 triệu', min: 0, max: 2000000 },
                  { key: '2M_5M', label: '2 - 5 triệu', min: 2000000, max: 5000000 },
                  { key: '5M_10M', label: '5 - 10 triệu', min: 5000000, max: 10000000 },
                  { key: '10M_20M', label: '10 - 20 triệu', min: 10000000, max: 20000000 },
                  { key: 'OVER_20M', label: 'Trên 20 triệu', min: 20000000, max: Infinity },
                ];
                const priceCount = {};
                priceRanges.forEach(r => {
                  priceCount[r.key] = allProducts.filter(p => (p.price || 0) >= r.min && (p.price || 0) < r.max).length;
                });

                // Kiểm tra có filter nào đang active không
                const hasActiveFilter = brandFilter !== 'ALL' || socketFilter !== 'ALL' || coreFilter !== 'ALL'
                  || chipsetFilter !== 'ALL' || ramTypeFilter !== 'ALL' || formFactorFilter !== 'ALL'
                  || facetFilter !== 'ALL' || wattageFilter !== 'ALL' || priceRange !== 'ALL';

                // Filter tiêu chí theo danh mục
                const getCriteriaFilters = () => {
                  const cat = selectedCategoryTab;
                  const filters = [];

                  if (cat === 'CPU') {
                    if (uniqueSockets.length > 0) filters.push(
                      <div key="socket" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Socket:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueSockets.map(s => (
                            <button key={s} onClick={() => setSocketFilter(socketFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${socketFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    filters.push(
                      <div key="cores" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Số nhân:</span>
                        <div className="flex flex-wrap gap-1">
                          {['2', '4', '6', '8', '12+', '16+'].map(c => (
                            <button key={c} onClick={() => setCoreFilter(coreFilter === c ? 'ALL' : c)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${coreFilter === c ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'Mainboard') {
                    if (uniqueSockets.length > 0) filters.push(
                      <div key="socket" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Socket:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueSockets.map(s => (
                            <button key={s} onClick={() => setSocketFilter(socketFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${socketFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    if (uniqueChipsets.length > 0) filters.push(
                      <div key="chipset" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Chipset:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueChipsets.map(c => (
                            <button key={c} onClick={() => setChipsetFilter(chipsetFilter === c ? 'ALL' : c)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${chipsetFilter === c ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    if (uniqueFormFactors.length > 0) filters.push(
                      <div key="form" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Form factor:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueFormFactors.map(f => (
                            <button key={f} onClick={() => setFormFactorFilter(formFactorFilter === f ? 'ALL' : f)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${formFactorFilter === f ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    if (uniqueRamTypes.length > 0) filters.push(
                      <div key="ram" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">RAM:</span>
                        <div className="flex flex-wrap gap-1">
                          {['DDR4', 'DDR5'].map(r => (
                            <button key={r} onClick={() => setRamTypeFilter(ramTypeFilter === r ? 'ALL' : r)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${ramTypeFilter === r ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'RAM') {
                    filters.push(
                      <div key="ramtype" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Chuẩn RAM:</span>
                        <div className="flex flex-wrap gap-1">
                          {['DDR4', 'DDR5'].map(r => (
                            <button key={r} onClick={() => setRamTypeFilter(ramTypeFilter === r ? 'ALL' : r)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${ramTypeFilter === r ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    filters.push(
                      <div key="ramcap" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Dung lượng:</span>
                        <div className="flex flex-wrap gap-1">
                          {facetOptions(allProducts).map(s => (
                            <button key={s} onClick={() => setFacetFilter(facetFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${facetFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'GPU') {
                    filters.push(
                      <div key="vram" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">VRAM:</span>
                        <div className="flex flex-wrap gap-1">
                          {facetOptions(allProducts).map(s => (
                            <button key={s} onClick={() => setFacetFilter(facetFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${facetFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'PSU') {
                    filters.push(
                      <div key="watt" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Công suất:</span>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { key: 'UNDER_500', label: 'Dưới 500W' },
                            { key: '500_650', label: '500 - 650W' },
                            { key: '650_850', label: '650 - 850W' },
                            { key: 'OVER_850', label: 'Trên 850W' },
                          ].map(w => (
                            <button key={w.key} onClick={() => setWattageFilter(wattageFilter === w.key ? 'ALL' : w.key)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${wattageFilter === w.key ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {w.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'SSD') {
                    filters.push(
                      <div key="ssdcap" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Dung lượng:</span>
                        <div className="flex flex-wrap gap-1">
                          {facetOptions(allProducts).map(s => (
                            <button key={s} onClick={() => setFacetFilter(facetFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${facetFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'Case') {
                    filters.push(
                      <div key="ff" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Form factor:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueFormFactors.map(f => (
                            <button key={f} onClick={() => setFormFactorFilter(formFactorFilter === f ? 'ALL' : f)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${formFactorFilter === f ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  if (cat === 'Cooler') {
                    filters.push(
                      <div key="coolertype" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Loại tản:</span>
                        <div className="flex flex-wrap gap-1">
                          {facetOptions(allProducts).map(t => (
                            <button key={t} onClick={() => setFacetFilter(facetFilter === t ? 'ALL' : t)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${facetFilter === t ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                    if (uniqueSockets.length > 0) filters.push(
                      <div key="socket" className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Socket:</span>
                        <div className="flex flex-wrap gap-1">
                          {uniqueSockets.map(s => (
                            <button key={s} onClick={() => setSocketFilter(socketFilter === s ? 'ALL' : s)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${socketFilter === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-400'}`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return filters;
                };

                const criteriaFilters = getCriteriaFilters();

                return (
                  <div className="catalog-tools">
                    <div className="catalog-heading">
                      <h2>{searchTerm ? 'Kết quả cho “' + searchTerm + '”' : selectedCategoryTab === 'ALL' ? 'Linh kiện máy tính' : categories.find(c => c.type === selectedCategoryTab)?.name}
                        <small aria-live="polite">{loading ? 'Đang tải…' : products.length + ' sản phẩm'}</small>
                      </h2>
                      {(hasActiveFilter || searchTerm) && <button className="reset" onClick={clearFilters}>Xóa lọc <X size={14}/></button>}
                      <button className="filter-toggle" aria-expanded={filtersOpen} aria-controls="filters" onClick={() => setFiltersOpen(v => !v)}>
                        <SlidersHorizontal size={16}/> Bộ lọc{hasActiveFilter && ' •'}
                      </button>
                      <select aria-label="Sắp xếp sản phẩm" value={sortBy} onChange={e => setSortBy(e.target.value)}>
                        <option value="default">Mặc định</option>
                        <option value="price_asc">Giá tăng dần</option>
                        <option value="price_desc">Giá giảm dần</option>
                      </select>
                    </div>
                    <div id="filters" hidden={!filtersOpen}>
                      <div className="p-4 flex gap-2 flex-wrap items-center">
                        <strong className="text-sm">Thương hiệu</strong>
                        {uniqueBrands.map(brand => <button key={brand} aria-pressed={brand === brandFilter}
                          onClick={() => setBrandFilter(brand === brandFilter ? 'ALL' : brand)}>
                          {brand} ({brandCount[brand.toLowerCase()]})
                        </button>)}
                      </div>
                    {/* Khoảng giá */}
                    <div className="px-4 py-3 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Khoảng giá:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {priceRanges.filter(r => priceCount[r.key] > 0).map(r => (
                            <button
                              key={r.key}
                              onClick={() => setPriceRange(priceRange === r.key ? 'ALL' : r.key)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                                priceRange === r.key
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:border-red-400 hover:text-red-600'
                              }`}
                            >
                              {r.label} ({priceCount[r.key]})
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Tiêu chí lọc theo danh mục */}
                    {criteriaFilters.length > 0 && (
                      <div className="px-4 py-3 border-b border-slate-100 space-y-2.5">
                        <span className="text-[11px] font-bold text-slate-500 block">Chọn theo tiêu chí:</span>
                        <div className="flex flex-col gap-2">
                          {criteriaFilters}
                        </div>
                      </div>
                    )}

                      <button className="apply-filter" onClick={() => setFiltersOpen(false)}>Xem {products.length} sản phẩm</button>
                    </div>
                  </div>
                );
              })()}

              {loading ? (
                <div role="status" className="parts-grid"><span className="sr-only">Đang tải linh kiện</span>
                  {Array.from({length: 5}, (_, i) => <div key={i} className="h-72 rounded-2xl bg-slate-200 animate-pulse"/>)}
                </div>
              ) : apiError ? null : !products.length ? (
                <div className="rounded-2xl bg-white p-8 text-center">
                  <Search className="mx-auto text-slate-400 mb-3"/>
                  <p>Không có sản phẩm phù hợp. Thử từ khóa khác hoặc bỏ bộ lọc.</p>
                  <button className="more-parts" onClick={clearFilters}>Xem tất cả linh kiện</button>
                </div>
              ) : <ProductList key={[searchTerm,selectedCategoryTab,sortBy,brandFilter,priceRange].join('|')}
                items={products} compare={compareList} toggle={handleToggleCompare} detail={handleOpenDetail}
                build={p => {handleSelectPart(p); navigate('builder');}} add={addToCart}
                disabled={!cart.session.allowed || cart.loading || cart.busy} />}
            </section>

          </div>
        ) : (
          /* Cấu hình tự chọn */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {resetOpen && <ShopDialog label="Xóa cấu hình" onDismiss={() => setResetOpen(false)}>
              <div className="max-w-sm rounded-2xl bg-white p-6">
                <h2 className="font-bold text-lg">Xóa cấu hình đang ráp?</h2>
                <p className="my-4 text-sm text-slate-600">Bạn sẽ bỏ {Object.keys(selectedParts).length} linh kiện đang chọn. Giỏ hàng vẫn được giữ nguyên.</p>
                <div className="flex justify-end gap-3">
                  <button className="px-3" onClick={() => setResetOpen(false)}>Giữ lại</button>
                  <button className="rounded-lg bg-red-600 text-white p-3" onClick={() => { setSelectedParts({}); setResetOpen(false); }}>Xóa cấu hình</button>
                </div>
              </div>
            </ShopDialog>}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-base font-black text-slate-900 uppercase">Ráp PC của bạn</h2>
                  <p aria-live="polite" className="text-xs text-slate-500">Đã chọn {Object.keys(selectedParts).length}/{categories.length} linh kiện · {formatBuildPrice(totalPrice)}</p>
                </div>
                <button 
                  disabled={!Object.keys(selectedParts).length} onClick={() => setResetOpen(true)}
                  className="text-xs text-red-600 hover:underline font-bold disabled:opacity-40 min-h-10"
                >
                  Chọn lại
                </button>
              </div>

              <div className="space-y-2.5">
                {categories.map((cat) => {
                  const part = selectedParts[cat.type];
                  return (
                    <div key={cat.id} data-filled={!!part} className="build-row bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-4 shadow-2xs hover:border-brand-300 transition">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                          {renderIcon(cat.type)}
                        </div>
                        <div className="truncate">
                          <span className="text-[10px] font-black uppercase text-brand-600 tracking-wider block">{cat.name}</span>
                          {part ? (
                            <p className="text-xs font-bold text-slate-800 truncate">{part.name}</p>
                          ) : (
                            <p className="text-xs text-slate-400 italic">Chưa chọn</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {part ? (
                          <>
                            <span className="text-xs font-black text-red-600">{part.price?.toLocaleString('vi-VN')} đ</span>
                            <button
                              onClick={() => handleOpenReplacementSuggestions(part)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold transition border border-amber-200 flex items-center gap-1"
                            >
                              <Sparkles className="w-3.5 h-3.5" /> Gợi ý thay thế
                            </button>
                            <button onClick={() => handleRemovePart(cat.type)} className="p-1.5 hover:bg-red-50 text-red-500 rounded-lg transition" title="Xóa">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <button aria-label={`Chọn ${cat.name}`}
                            onClick={() => {
                              setModalCategory(cat);
                              setBuilderSearch('');
                              setBuilderFilters({});
                              setBuilderPriceRange('ALL');
                            }}
                            className="px-4 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-600 text-xs font-bold transition border border-brand-200"
                          >
                            + Chọn
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cột Phải: Bảng Tương Thích & Tính Tiền (4 Cột) */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sticky top-24 space-y-5 shadow-sm">
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-3 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-brand-600" /> Bảng Kiểm Tra Tương Thích
                </h3>

                {/* Ước tính công suất */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-600 flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-amber-500" /> Công suất ước tính:</span>
                    <span className="text-slate-900 font-black">{estimatedTdp}W</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all ${psuWattage && estimatedTdp > psuWattage ? 'bg-red-500' : psuWattage ? 'bg-emerald-500' : 'bg-slate-300'}`}
                      style={{ width: `${Math.min((estimatedTdp / (psuWattage || 650)) * 100, 100)}%` }}
                    />
                  </div>
                  {psuWattage > 0 && <p className="text-[11px] text-slate-500">Nguồn đang chọn: <strong className="text-slate-800">{psuWattage}W</strong></p>}
                </div>

                {/* Danh sách cảnh báo tương thích */}
                <div className="space-y-2">
                  {compatibilityErrors.length > 0 ? (
                    compatibilityErrors.map((err, idx) => (
                      <div key={idx} className="flex gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs items-start">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        <span>{err}</span>
                      </div>
                    ))
                  ) : (
                    <div className="flex gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs items-center">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>{compatibilityChecks > 0
                        ? 'Không phát hiện xung đột trong các thông số đã kiểm tra.'
                        : 'Chưa đủ thông số để kiểm tra tương thích.'}</span>
                    </div>
                  )}
                </div>

                {/* Box Thanh Toán */}
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-slate-500 font-bold uppercase">Tổng dự toán:</span>
                    <span className="text-xl font-black text-red-600">{formatBuildPrice(totalPrice)}</span>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Tên cấu hình đã lưu</span>
                    <input
                      value={buildName}
                      onChange={event => setBuildName(event.target.value)}
                      maxLength={150}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800"
                      aria-label="Tên cấu hình PC"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSaveBuild()}
                    disabled={buildSaveLoading || totalPrice === 0}
                    className="w-full rounded-xl border border-brand-600 py-2.5 text-xs font-bold text-brand-700 transition hover:bg-brand-50 disabled:opacity-40"
                  >
                    {buildSaveLoading ? 'Đang lưu cấu hình...' : 'Lưu cấu hình vào hồ sơ'}
                  </button>
                  {buildSaveMessage && <p role="status" className="text-[10px] font-semibold text-emerald-700">{buildSaveMessage}</p>}

                  <button
                    type="button"
                    onClick={addBuildToCart}
                    disabled={!cart.session.allowed || cart.loading || cart.busy || compatibilityErrors.length > 0 || totalPrice === 0}
                    className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-black text-xs rounded-xl shadow-md uppercase tracking-wider transition"
                  >
                    Thêm cấu hình vào giỏ hàng
                  </button>
                  <p className="text-[11px] text-slate-400 text-center italic">Cấu hình chỉ được đặt hàng sau khi thêm vào giỏ.</p>
                </div>
              </div>
            </div>

          </div>
        )}
      </main>

      {isCartOpen && cart.session.allowed && (
        <ShopDialog label="Giỏ hàng" onDismiss={() => !checkoutLoading && setIsCartOpen(false)} className="cart-dialog">
          <section className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <header className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 id="cart-title" className="text-lg font-black text-slate-900">Giỏ hàng</h2>
                {!orderConfirmation && cartItems.length > 0 && <p className="text-xs text-slate-500">Kiểm tra số lượng và thông tin giao hàng trước khi đặt.</p>}
              </div>
              <button type="button" disabled={checkoutLoading} onClick={() => setIsCartOpen(false)} aria-label="Đóng giỏ hàng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </header>

            {offline && <p role="alert">Mất kết nối. Hãy đợi có mạng trước khi đặt hàng.</p>}
            {checkoutError && <p role="alert" className="mb-3 text-xs text-red-600">{checkoutError}</p>}
            {cart.loading ? (
              <p role="status" className="py-10 text-center text-sm text-slate-500">Đang tải giỏ hàng...</p>
            ) : cart.error ? (
              <div className="space-y-3 py-6 text-center text-sm">
                <p role="alert" className="text-red-600">{cart.error}</p>
                <button type="button" onClick={cart.reload} className="rounded-lg border border-slate-300 px-3 py-2">Thử lại</button>
              </div>
            ) : orderConfirmation ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h3 className="text-lg font-black text-emerald-900">Đặt hàng thành công</h3>
                <p className="text-sm text-emerald-800">Mã đơn hàng: <strong>{orderConfirmation.orderCode}</strong></p>
                <p className="text-sm text-emerald-800">Tổng thanh toán COD: <strong>{Number(orderConfirmation.totalAmount).toLocaleString('vi-VN')} đ</strong></p>
                {orderConfirmation.voucherCode && <p className="text-xs text-emerald-800">Voucher {orderConfirmation.voucherCode} đã giảm {Number(orderConfirmation.discountAmount).toLocaleString('vi-VN')} đ.</p>}
                <button type="button" onClick={() => { setOrderLookupCode(orderConfirmation.orderCode); setIsCartOpen(false); }} className="mx-auto block p-2 font-semibold underline">Tra cứu đơn vừa đặt</button>
                <button type="button" onClick={() => setIsCartOpen(false)} className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800">Tiếp tục mua sắm</button>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                Giỏ hàng đang trống.
                <button className="more-parts" onClick={() => { setIsCartOpen(false); showCatalog(); }}>Chọn linh kiện</button>
              </div>
            ) : (
              <div className="cart-layout">
                <div className="space-y-3">
                  {cartItems.map(item => (
                    <article key={item.id} className="cart-row flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                      {item.imageUrl && <img src={item.imageUrl} alt="" className="h-14 w-14 rounded-lg bg-slate-50 object-contain" />}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-bold text-slate-800">{item.name}</p>
                        <p className="mt-1 text-[11px] text-slate-600">{formatBuildPrice(item.price)} × {item.quantity}</p>
                        <p className="text-xs font-black text-red-600">{formatBuildPrice(buildLineTotal(item.price, item.quantity))}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <button type="button" onClick={() => updateCartQuantity(item.id, item.quantity - 1)} disabled={cart.busy || item.quantity <= 1} aria-label="Giảm số lượng" className="rounded border p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><Minus className="h-3 w-3" /></button>
                          <span className="min-w-5 text-center text-xs font-bold">{item.quantity}</span>
                          <button type="button" onClick={() => updateCartQuantity(item.id, item.quantity + 1)} disabled={cart.busy || item.quantity >= item.stockQuantity} aria-label="Tăng số lượng" className="rounded border p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><Plus className="h-3 w-3" /></button>
                          <span className="text-[10px] text-slate-400">Còn {item.stockQuantity} sản phẩm</span>
                        </div>
                      </div>
                      <button type="button" onClick={() => updateCartQuantity(item.id, 0)} disabled={cart.busy} aria-label="Xóa sản phẩm" className="rounded p-2 text-red-500 hover:bg-red-50 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
                    </article>
                  ))}

                  <div className="rounded-xl border border-slate-200 p-3">
                    <label htmlFor="cart-voucher" className="mb-2 block text-xs font-bold text-slate-700">Mã voucher</label>
                    <div className="flex gap-2">
                      <input id="cart-voucher" value={voucherCode} disabled={cart.busy} onChange={event => { setVoucherCode(event.target.value); setValidatedVoucher(null); setVoucherError(''); }} maxLength={50} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" placeholder="Nhập mã voucher" />
                      <button type="button" onClick={handleValidateVoucher} disabled={cart.busy || !voucherCode.trim() || cartSubtotal <= 0} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Áp dụng</button>
                    </div>
                    {voucherError && <p role="alert" className="mt-2 text-xs text-red-600">{voucherError}</p>}
                    {activeVoucher && <p className="mt-2 text-xs font-semibold text-emerald-700">Đã áp dụng {activeVoucher.code}, giảm {formatBuildPrice(activeVoucher.discountAmount)}.</p>}
                  </div>
                </div>

                <form onSubmit={handleCheckout} className="space-y-3">
                  <h3 className="text-sm font-black text-slate-800">Thông tin nhận hàng</h3>
                  {[
                    ['receiverName', 'Họ tên người nhận', 'text'],
                    ['receiverPhone', 'Số điện thoại', 'tel'],
                    ['email', 'Email', 'email'],
                    ['shippingAddress', 'Địa chỉ giao hàng', 'text'],
                  ].map(([field, label, type]) => (
                    <label key={field} className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-600">{label}</span>
                      <input required type={type} name={field} autoComplete={({receiverName:'name',receiverPhone:'tel',email:'email',shippingAddress:'street-address'})[field]} maxLength={field === 'shippingAddress' ? 500 : 200} value={checkoutForm[field]} onChange={event => setCheckoutForm(form => ({ ...form, [field]: event.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </label>
                  ))}

                  <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
                    <p className="flex justify-between text-slate-600"><span>Tạm tính</span><strong>{formatBuildPrice(cartSubtotal)}</strong></p>
                    {activeVoucher && <p className="flex justify-between text-emerald-700"><span>Voucher {activeVoucher.code}</span><strong>-{formatBuildPrice(activeVoucher.discountAmount)}</strong></p>}
                    <p className="flex justify-between text-base font-black text-slate-900"><span>Tổng tiền</span><strong>{formatBuildPrice(cartTotal)}</strong></p>
                    <p className="text-[11px] text-slate-500">Thanh toán khi nhận hàng (COD).</p>
                  </div>
                  <button type="submit" disabled={offline || cart.busy || checkoutLoading || cartItems.length === 0} className="w-full rounded-xl bg-brand-600 py-3 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50">
                    {checkoutLoading ? 'Đang tạo đơn hàng...' : 'Xác nhận đặt hàng COD'}
                  </button>
                </form>
              </div>
            )}
          </section>
        </ShopDialog>
      )}
      {isDetailOpen && (
        <ShopDialog label="Chi tiết sản phẩm" onDismiss={() => setIsDetailOpen(false)} className="detail-dialog">
          <div className="bg-white text-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto border border-slate-200">
            
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium truncate">
                <span>Linh kiện máy tính</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-brand-600 font-bold">{selectedProduct?.categoryName}</span>
              </div>
              <button aria-label="Đóng chi tiết sản phẩm" onClick={() => setIsDetailOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-20 text-center space-y-2">
                <Loader2 className="w-8 h-8 text-brand-600 animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500">Đang tải thông số kỹ thuật...</p>
              </div>
            ) : !selectedProduct ? (
              <p role="alert" className="p-8 text-center text-sm text-red-700">Không thể tải chi tiết sản phẩm. Vui lòng thử lại.</p>
            ) : (
              <div className="overflow-y-auto p-5 space-y-6 flex-1">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  
                  {/* Cột trái: Ảnh và chính sách */}
                  <div className="md:col-span-6 space-y-4">
                    <ProductGallery
                      key={selectedProduct.id}
                      images={selectedProduct.imageUrls}
                      productName={selectedProduct.name}
                      frameClassName="flex h-64 w-full items-center justify-center rounded-2xl border border-slate-200 bg-white p-4"
                      fallback={
                        <div className="p-6 bg-white rounded-2xl border border-slate-200">
                          {renderIcon(selectedProduct.categoryType)}
                        </div>
                      }
                    />

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                      <span className="font-bold text-slate-800 uppercase block text-[11px]">Chính sách bán hàng</span>
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                        <div className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-brand-600" /> Cam kết chính hãng</div>
                        <div className="flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-brand-600" /> Giao hàng toàn quốc</div>
                        <div className="flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5 text-brand-600" /> Đổi mới 30 ngày</div>
                        <div className="flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 text-brand-600" /> Trả góp 0%</div>
                      </div>
                    </div>
                  </div>

                  {/* Cột phải: Giá và nút mua */}
                  <div className="md:col-span-6 space-y-4">
                    <div>
                      <span className="text-[10px] font-bold text-brand-600 uppercase">{selectedProduct.brand}</span>
                      <h2 className="text-base font-black text-slate-900 leading-snug">{selectedProduct.name}</h2>
                      <p className="text-xs text-slate-500 mt-1">Mã sản phẩm: <strong className="text-slate-700">{selectedProduct.sku || 'PC' + selectedProduct.id}</strong></p>
                      <button type="button" onClick={() => document.getElementById('product-reviews')?.scrollIntoView({ block: 'start' })}
                        className="mt-2 text-xs font-bold text-brand-700 hover:underline">
                        Xem đánh giá{selectedProduct.reviewCount > 0 ? ` (${selectedProduct.reviewCount})` : ''}
                      </button>
                    </div>

                    <div className="bg-red-50 border border-red-200 p-3 rounded-xl">
                      <span className="text-xs text-red-700 font-bold block">
                        {selectedProduct.listPrice > selectedProduct.price ? 'Giá khuyến mãi:' : 'Giá bán:'}
                      </span>
                      <div className="text-2xl font-black text-red-600">
                        {selectedProduct.price?.toLocaleString('vi-VN')} đ
                      </div>
                      {selectedProduct.listPrice > selectedProduct.price && (
                        <div className="text-xs text-slate-500 line-through">
                          {selectedProduct.listPrice.toLocaleString('vi-VN')} đ
                        </div>
                      )}
                      <span className="text-[11px] text-slate-500 italic">{selectedProduct.stockQuantity > 0 ? "Còn " + selectedProduct.stockQuantity + " sản phẩm" : "Hết hàng"}</span>
                    </div>

                    <div className="space-y-2">
                      <button 
                        disabled={!cart.session.allowed || cart.loading || cart.busy || !selectedProduct.stockQuantity}
                        onClick={() => {
                          addToCart(selectedProduct);
                          setIsDetailOpen(false);
                        }}
                        className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition disabled:opacity-40"
                      >
                        Thêm sản phẩm vào giỏ hàng
                      </button>

                      <button
                        onClick={() => {
                          handleSelectPart(selectedProduct);
                          setIsDetailOpen(false);
                          navigate('builder');
                        }}
                        className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-md uppercase transition"
                      >
                        Chọn Linh Kiện Này Vào Cấu Hình PC
                      </button>

                      <button 
                        onClick={() => {
                          setIsDetailOpen(false);
                          setAiNotes(`Ưu tiên ${selectedProduct.brand} ${selectedProduct.name}`);
                          setAiError('');
                          setAiRecommendation(null);
                          navigate('ai');
                        }}
                        className="w-full py-2.5 bg-brand-50 hover:bg-brand-100 text-brand-600 font-bold text-xs rounded-xl border border-brand-200 flex items-center justify-center gap-1.5 transition"
                      >
                        <Sparkles className="w-4 h-4 text-brand-600" /> Gợi ý cấu hình với linh kiện này
                      </button>
                    </div>
                  </div>

                </div>

                {/* Bảng thông số chi tiết */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 uppercase">
                    Thông số kỹ thuật chi tiết
                  </div>
                  <div className="p-4 divide-y divide-slate-100 text-xs">
                    <div className="grid grid-cols-3 py-2">
                      <span className="text-slate-500">Thương hiệu:</span>
                      <strong className="col-span-2 text-slate-800">{selectedProduct.brand}</strong>
                    </div>
                    {selectedProduct.specs?.socket && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">{selectedProduct.categoryType === 'Cooler' ? 'Socket hỗ trợ:' : 'Socket:'}</span>
                        <strong className="col-span-2 text-brand-600">{selectedProduct.specs.socket}</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.chipset && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Chipset:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.specs.chipset}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.coreCount && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Số nhân / luồng:</span>
                        <strong className="col-span-2 text-slate-800">
                          {selectedProduct.additionalSpecs.coreCount} nhân / {selectedProduct.additionalSpecs.threadCount} luồng
                        </strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.baseClock && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Xung cơ bản / tối đa:</span>
                        <strong className="col-span-2 text-slate-800">
                          {selectedProduct.additionalSpecs.baseClock} / {selectedProduct.additionalSpecs.boostClock}
                        </strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.cache && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Bộ nhớ đệm:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.cache}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.vramGb && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">VRAM:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.vramGb} GB</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.capacityGb && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Dung lượng:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.capacityGb} GB</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.moduleCount && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Số thanh RAM:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.moduleCount}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.voltageV && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Điện áp:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.voltageV} V</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.interfaceType && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Giao tiếp:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.interfaceType}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.storageType && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Loại ổ:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.storageType}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.efficiencyRating && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Hiệu suất nguồn:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.efficiencyRating}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.modularType && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Kiểu dây nguồn:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.modularType}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.maxGpuLengthMm && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">GPU tối đa:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.maxGpuLengthMm} mm</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.maxCpuCoolerHeightMm && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Tản khí tối đa:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.maxCpuCoolerHeightMm} mm</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.radiatorSupport && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Hỗ trợ radiator:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.radiatorSupport}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.driveBays !== undefined && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Khay ổ đĩa:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.driveBays}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.coolingType && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Loại tản nhiệt:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.coolingType}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.radiatorSizeMm > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Kích thước radiator:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.radiatorSizeMm} mm</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.fanSizeMm && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Kích thước quạt:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.fanSizeMm} mm</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.heightMm && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Chiều cao tản nhiệt:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.heightMm} mm</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.readSpeed && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Tốc độ đọc / ghi:</span>
                        <strong className="col-span-2 text-slate-800">
                          {selectedProduct.additionalSpecs.readSpeed} / {selectedProduct.additionalSpecs.writeSpeed} MB/s
                        </strong>
                      </div>
                    )}
                    {selectedProduct.specs?.ramSlots > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Khe RAM:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.specs.ramSlots}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.maxMemoryGb && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Dung lượng RAM tối đa:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.maxMemoryGb} GB</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.formFactor && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Form factor:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.specs.formFactor}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.m2Slots !== undefined && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Khe M.2:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.m2Slots}</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.ramType && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Loại bộ nhớ:</span>
                        <strong className="col-span-2 text-brand-600">{selectedProduct.specs.ramType}</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.ramBusSpeed > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Tốc độ RAM:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.specs.ramBusSpeed} MHz</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.formFactor && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Form factor:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.additionalSpecs.formFactor}</strong>
                      </div>
                    )}
                    {selectedProduct.additionalSpecs?.description && (
                      <div className="grid grid-cols-3 gap-3 py-2">
                        <span className="text-slate-500">Mô tả:</span>
                        <strong className="col-span-2 text-slate-800 font-medium">{selectedProduct.additionalSpecs.description}</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.tdpWattage > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">
                          {selectedProduct.categoryType === 'PSU' ? 'Công suất nguồn:' : selectedProduct.categoryType === 'Cooler' ? 'TDP hỗ trợ:' : 'Công suất tiêu thụ (TDP):'}
                        </span>
                        <strong className="col-span-2 text-amber-600">{selectedProduct.specs.tdpWattage}W</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.recommendedPsu > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Nguồn khuyến nghị:</span>
                        <strong className="col-span-2 text-red-600">≥ {selectedProduct.specs.recommendedPsu}W</strong>
                      </div>
                    )}
                    {selectedProduct.specs?.lengthMm > 0 && (
                      <div className="grid grid-cols-3 py-2">
                        <span className="text-slate-500">Chiều dài card:</span>
                        <strong className="col-span-2 text-slate-800">{selectedProduct.specs.lengthMm} mm</strong>
                      </div>
                    )}
                  </div>
                </div>
                <ProductReviews key={selectedProduct.id} productId={selectedProduct.id} />
              </div>
            )}
          </div>
        </ShopDialog>
      )}

      {/* 5. MODAL CHỌN LINH KIỆN CHO DÀN PC */}
      {modalCategory && (
        <ShopDialog label="Chọn linh kiện" onDismiss={closePicker} className="picker-dialog">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Chọn {modalCategory.name}</h3>
                <button aria-label="Đóng chọn linh kiện" onClick={closePicker} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {/* Thanh tìm kiếm & Ràng buộc */}
              <div className="flex flex-col gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={`Tìm kiếm ${modalCategory.name}...`}
                    value={builderSearch}
                    onChange={e => setBuilderSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-brand-500"
                  />
                </div>
                {(() => {
                  const compatibleProducts = getCompatibleProducts(modalCategory.type);
                  const filterFields = getBuilderFilterFields(modalCategory.type);
                  const hasActiveFilters = builderPriceRange !== 'ALL' || Object.values(builderFilters).some(value => value && value !== 'ALL');

                  return (
                    <>
                      <details className="picker-filters">
                        <summary>Bộ lọc linh kiện {hasActiveFilters && '· Đang lọc'}</summary>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <label className="text-[10px] font-semibold text-slate-500">
                          Khoảng giá
                          <select
                            value={builderPriceRange}
                            onChange={e => setBuilderPriceRange(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700 focus:outline-none focus:border-brand-500"
                          >
                            <option value="ALL">Tất cả mức giá</option>
                            <option value="UNDER_2M">Dưới 2 triệu</option>
                            <option value="2M_5M">2 - 5 triệu</option>
                            <option value="5M_10M">5 - 10 triệu</option>
                            <option value="10M_20M">10 - 20 triệu</option>
                            <option value="OVER_20M">Trên 20 triệu</option>
                          </select>
                        </label>
                        {filterFields.map(field => {
                          const values = [...new Set(compatibleProducts.flatMap(product => {
                            const value = field.getValue(product);
                            if (value == null || value === '') return [];
                            const fieldValues = field.key === 'ramType' ? String(value).split(',') : [value];
                            return fieldValues.map(item => String(item).trim()).filter(Boolean);
                          }))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));

                          if (values.length === 0) return null;

                          return (
                            <label key={field.key} className="text-[10px] font-semibold text-slate-500">
                              {field.label}
                              <select
                                value={builderFilters[field.key] || 'ALL'}
                                onChange={e => setBuilderFilters(prev => ({ ...prev, [field.key]: e.target.value }))}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700 focus:outline-none focus:border-brand-500"
                              >
                                <option value="ALL">Tất cả</option>
                                {values.map(value => (
                                  <option key={value} value={value}>{value}{field.unit || ''}</option>
                                ))}
                              </select>
                            </label>
                          );
                        })}
                      </div>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={() => { setBuilderFilters({}); setBuilderPriceRange('ALL'); }}
                          className="text-left text-[10px] font-bold text-brand-600 hover:text-brand-700"
                        >
                          Xóa bộ lọc
                        </button>
                      )}
                      </details>
                    </>
                  );
                })()}
                {/* Hiển thị chú thích ràng buộc */}
                <div className="flex flex-wrap gap-2 text-[10px]">
                  {modalCategory.type === 'CPU' && mb && <span className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-md">Đã khoá Socket: {mb.socket} (Theo Mainboard)</span>}
                  {modalCategory.type === 'Mainboard' && cpu && <span className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-md">Đã khoá Socket: {cpu.socket} (Theo CPU)</span>}
                  {modalCategory.type === 'Mainboard' && ram && <span className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-md">Đã khoá RAM: {ram.ramType} (Theo RAM)</span>}
                  {modalCategory.type === 'RAM' && mb && <span className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-md">Đã khoá RAM: {mb.ramType} (Theo Mainboard)</span>}
                </div>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {(() => {
                if (loading) return <p role="status" className="py-8 text-center text-sm">Đang tải linh kiện...</p>;
                if (apiError) return (
                  <div role="alert" className="py-8 text-center text-sm">
                    {apiError}
                    <button onClick={() => setProductRefresh(value => value + 1)} className="ml-2 text-brand-700 underline">Thử lại</button>
                  </div>
                );
                const compatibleList = getFilteredBuilderProducts(
                  modalCategory.type,
                  getCompatibleProducts(modalCategory.type)
                );
                if (compatibleList.length === 0) {
                  return (
                    <div className="text-center py-8 text-slate-400 text-xs">
                      Không tìm thấy sản phẩm nào phù hợp với yêu cầu hoặc ràng buộc hệ thống.
                    </div>
                  );
                }
                return compatibleList.map(product => (
                  <div key={product.id} className="picker-row p-3 bg-white hover:bg-brand-50/50 border border-slate-200 rounded-xl flex items-center justify-between gap-4 transition">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-center">
                        {product.imageUrl ? <img src={product.imageUrl} alt="" loading="lazy" className="h-10 w-10 object-contain"/> : renderIcon(product.categoryType)}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{product.name}</p>
                        <p className="text-[10px] text-slate-500">{product.brand} {product.socket ? `| Socket: ${product.socket}` : ''} {product.ramType ? `| RAM: ${product.ramType}` : ''}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-red-600 font-bold text-xs mb-1">{product.price?.toLocaleString('vi-VN')} đ</p>
                      <button aria-label={`Chọn ${product.name}`} onClick={() => handleSelectPart(product)} className="px-3.5 py-1 bg-brand-600 text-white text-xs font-bold rounded-lg hover:bg-brand-700 shadow-xs">
                        Chọn
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </ShopDialog>
      )}

      {replacementPart && (
        <ShopDialog label="Gợi ý thay thế" onDismiss={closeReplacements} className="">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl">
            <div className="p-5 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-sm font-black text-slate-900">Gợi ý nâng cấp và thay thế linh kiện</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {replacementPart.categoryName || replacementPart.categoryType}: {replacementPart.name}
                  </p>
                </div>
                <button
                  onClick={closeReplacements}
                  className="text-slate-400 hover:text-slate-600"
                  aria-label="Đóng gợi ý thay thế"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="mt-3 text-[11px] text-slate-600">
                Chỉ hiển thị linh kiện cùng danh mục, còn hàng, giá trong khoảng{' '}
                <strong>{(replacementPart.price * 0.8).toLocaleString('vi-VN')} đ - {(replacementPart.price * 1.2).toLocaleString('vi-VN')} đ</strong>
                {' '}và không phát hiện xung đột trong phạm vi đã kiểm tra. Sắp xếp theo giá gần linh kiện đang chọn nhất.
              </p>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {replacementLoading ? (
                <div className="py-12 text-center text-slate-500">
                  <Loader2 className="w-6 h-6 mx-auto mb-2 animate-spin text-brand-600" />
                  <p className="text-xs">Đang kiểm tra kho hàng và độ tương thích...</p>
                </div>
              ) : replacementError ? (
                <div role="alert" className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700">
                  {replacementError}
                  <button type="button" onClick={() => handleOpenReplacementSuggestions(replacementPart)} className="ml-2 font-bold underline">Thử lại</button>
                </div>
              ) : replacementSuggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Không tìm thấy linh kiện còn hàng, phù hợp giá và tương thích với cấu hình hiện tại.
                </div>
              ) : (
                replacementSuggestions.map(product => {
                  const isSelected = selectedReplacementId === product.id;
                  const priceDifference = product.price - replacementPart.price;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => setSelectedReplacementId(product.id)}
                      className={`w-full p-3 text-left border rounded-xl transition ${
                        isSelected ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-200' : 'border-slate-200 hover:border-brand-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`mt-0.5 w-4 h-4 shrink-0 rounded-full border flex items-center justify-center ${isSelected ? 'border-brand-600' : 'border-slate-300'}`}>
                            {isSelected && <span className="w-2 h-2 rounded-full bg-brand-600" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800">{product.name}</p>
                            <p className="mt-1 text-[10px] text-slate-500">
                              {product.brand || 'Không rõ thương hiệu'} · Còn {product.stockQuantity} sản phẩm
                            </p>
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0 pl-7 sm:pl-0">
                          <p className="text-sm font-black text-red-600">{product.price.toLocaleString('vi-VN')} đ</p>
                          <p className={`text-[10px] font-bold ${priceDifference > 0 ? 'text-amber-700' : priceDifference < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                            Chênh {priceDifference > 0 ? '+' : ''}{priceDifference.toLocaleString('vi-VN')} đ
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-[10px] text-slate-500 text-center sm:text-left">
                Sau khi xác nhận, giá và công suất cấu hình sẽ được tính lại tự động.
              </p>
              <button
                type="button"
                onClick={handleConfirmReplacement}
                disabled={!selectedReplacementId || replacementLoading}
                className="w-full sm:w-auto px-5 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl transition"
              >
                Xác nhận đổi linh kiện
              </button>
            </div>
          </div>
        </ShopDialog>
      )}

      {/* 6. MODAL HỒ SƠ CÁ NHÂN */}
      {isProfileOpen && (
        <ShopDialog label="Hồ sơ cá nhân" onDismiss={() => setIsProfileOpen(false)} className="">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl relative text-slate-800">
            <button aria-label="Đóng hồ sơ" onClick={() => setIsProfileOpen(false)} className="absolute top-5 right-5 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 rounded-xl bg-brand-50 text-brand-600">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900">Hồ Sơ Khách Hàng</h2>
                <p className="text-xs text-slate-500">{currentUser?.email}</p>
              </div>
            </div>

            {profileError && <div className="mb-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">{profileError}</div>}
            {profileSuccess && <div className="mb-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl">{profileSuccess}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-5">
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Mã người dùng</label>
                <input value={currentUser?.id || ''} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Email đăng nhập</label>
                <input value={profileForm.email} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Vai trò</label>
                <input value={profileForm.role} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Trạng thái tài khoản</label>
                <input value={profileForm.status} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Ngày tạo</label>
                <input value={profileForm.createdAt ? new Date(profileForm.createdAt).toLocaleString('vi-VN') : ''} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-semibold">Cập nhật lần cuối</label>
                <input value={profileForm.updatedAt ? new Date(profileForm.updatedAt).toLocaleString('vi-VN') : ''} readOnly className="w-full bg-slate-100 border border-slate-200 rounded-md px-3 py-2 text-slate-600" />
              </div>
            </div>

            <form onSubmit={handleProfileSubmit} className="space-y-3 text-xs">
              <h3 className="font-black text-slate-800 border-b border-slate-100 pb-2">Thông tin có thể chỉnh sửa</h3>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">Họ và tên</label>
                <input type="text" required maxLength={100} value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">Số điện thoại</label>
                <input type="tel" maxLength={20} value={profileForm.phoneNumber}
                  onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })}
                  placeholder="Có thể để trống"
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-bold">Địa chỉ</label>
                <textarea rows={2} maxLength={500} value={profileForm.address}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  className="w-full resize-y bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
              </div>
              <button type="submit" disabled={profileLoading}
                className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-md transition">
                {profileLoading ? 'Đang lưu...' : 'Lưu thông tin'}
              </button>
            </form>

            <form onSubmit={handleProfilePasswordSubmit} className="mt-5 pt-4 border-t border-slate-200 space-y-3 text-xs">
              <h3 className="font-black text-slate-800">Đổi mật khẩu</h3>
              <input type="password" required autoComplete="current-password" placeholder="Mật khẩu hiện tại"
                value={profilePasswordForm.currentPassword}
                onChange={(e) => setProfilePasswordForm({ ...profilePasswordForm, currentPassword: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input type="password" required minLength={8} autoComplete="new-password" placeholder="Mật khẩu mới (từ 8 ký tự)"
                  value={profilePasswordForm.newPassword}
                  onChange={(e) => setProfilePasswordForm({ ...profilePasswordForm, newPassword: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
                <input type="password" required minLength={8} autoComplete="new-password" placeholder="Xác nhận mật khẩu mới"
                  value={profilePasswordForm.confirmPassword}
                  onChange={(e) => setProfilePasswordForm({ ...profilePasswordForm, confirmPassword: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-800 focus:outline-none focus:border-brand-500" />
              </div>
              <button type="submit" disabled={profilePasswordLoading}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-md transition">
                {profilePasswordLoading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </form>

            <button type="button" onClick={handleLogout}
              className="w-full mt-3 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs rounded-md transition">
              Đăng xuất
            </button>
          </div>
        </ShopDialog>
      )}

      {/* 7. MODAL ĐĂNG KÝ & ĐĂNG NHẬP */}
      {isAuthOpen && (
        <ShopDialog label="Tài khoản" onDismiss={closeAuth} className="auth-dialog">
          <div className="relative w-full max-w-[380px] rounded-2xl p-6 bg-white border border-slate-200 shadow-2xl text-slate-800">
            
            <button aria-label="Đóng tài khoản" onClick={closeAuth} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-5">
              <div className="w-12 h-12 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mx-auto mb-2">
                <User className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-black text-slate-900">
                {authTab === 'signin' ? 'Đăng nhập' : authTab === 'signup' ? 'Tạo tài khoản' : authTab === 'forgot' ? 'Quên mật khẩu' : 'Đặt lại mật khẩu'}
              </h2>
              {authTab === 'signin' || authTab === 'signup' ? (
                <div className="flex justify-center gap-3 mt-1 text-xs">
                  <button
                    onClick={() => { setAuthTab('signin'); setAuthError(''); setAuthSuccess(''); }}
                    className={`font-bold pb-1 transition ${authTab === 'signin' ? 'text-brand-600 border-b-2 border-brand-600' : 'text-slate-400'}`}
                  >
                    Đăng nhập
                  </button>
                  <button
                    onClick={() => { setAuthTab('signup'); setAuthError(''); setAuthSuccess(''); }}
                    className={`font-bold pb-1 transition ${authTab === 'signup' ? 'text-brand-600 border-b-2 border-brand-600' : 'text-slate-400'}`}
                  >
                    Đăng ký
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => { setAuthTab('signin'); setAuthError(''); setAuthSuccess(''); setResetToken(''); }}
                  className="flex items-center justify-center mx-auto mt-1 text-xs font-bold text-brand-600 hover:text-brand-700"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Quay lại đăng nhập
                </button>
              )}
            </div>

            {authError && <div role="alert" className="mb-3 p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">{authError}</div>}
            {authSuccess && <div role="status" className="mb-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl">{authSuccess}</div>}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authTab === 'signup' && (
                <input
                  type="text"
                  required
                  aria-label="Họ và tên" autoComplete="name" maxLength={100}
                  placeholder="Họ và tên"
                  value={authForm.fullName}
                  onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-brand-500"
                />
              )}

              <input
                type="email"
                required
                aria-label="Địa chỉ email" autoComplete="email" maxLength={150}
                placeholder="Địa chỉ email"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-brand-500"
              />

              {authTab === 'reset' && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Mã đặt lại từ email</label>
                  <input
                    type="text"
                    required
                    aria-label="Mã đặt lại từ email" maxLength={43}
                    autoComplete="one-time-code"
                    onChange={event => setResetToken(event.target.value.trim())}
                    value={resetToken}
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2 text-[10px] font-mono text-slate-700"
                  />
                </div>
              )}

              {authTab !== 'forgot' && (
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    aria-label="Mật khẩu" autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                    minLength={authTab === 'signin' ? 1 : 8}
                    placeholder={authTab === 'signin' ? 'Mật khẩu' : 'Mật khẩu (ít nhất 8 ký tự)'}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-brand-500 pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}

              {(authTab === 'signup' || authTab === 'reset') && (
                <input
                  type="password"
                  required
                  aria-label="Xác nhận mật khẩu" autoComplete="new-password" minLength={8}
                  placeholder={authTab === 'reset' ? 'Xác nhận mật khẩu mới' : 'Xác nhận mật khẩu'}
                  value={authForm.confirmPassword}
                  onChange={(e) => setAuthForm({ ...authForm, confirmPassword: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-brand-500"
                />
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-md transition uppercase mt-2"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : authTab === 'signin' ? 'Đăng nhập' : authTab === 'signup' ? 'Tạo Tài Khoản' : authTab === 'forgot' ? 'Gửi yêu cầu' : 'Đặt lại mật khẩu'}
              </button>
              {authTab === 'signin' && (
                <button
                  type="button"
                  onClick={() => { setAuthTab('forgot'); setAuthError(''); setAuthSuccess(''); }}
                  className="w-full text-center text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  Quên mật khẩu?
                </button>
              )}
            </form>
          </div>
        </ShopDialog>
      )}

      {/* ===== THANH SO SÁNH NỔI ===== */}
      {compareList.length > 0 && (
        <div className="comparison-tray fixed bottom-0 left-0 right-0 z-40 shadow-2xl">
          {/* Thông báo lỗi */}
          {compareError && (
            <div className="bg-red-600 text-white text-center text-xs font-bold py-2 px-4 flex items-center justify-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {compareError}
            </div>
          )}
          <div className="bg-white border-t-2 border-purple-500">
            <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
              {/* Label */}
              <div className="flex items-center gap-2 shrink-0">
                <Scale className="w-4 h-4 text-purple-600" />
                <span className="text-xs font-black text-slate-800 uppercase">So sánh</span>
                <span className="bg-purple-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                  {compareList.length}/3
                </span>
              </div>

              {/* Danh sách sản phẩm đang so sánh */}
              <div className="flex items-center gap-2 flex-1 overflow-x-auto">
                {compareList.map(p => (
                  <div key={p.id} className="flex items-center gap-1.5 bg-purple-50 border border-purple-200 rounded-lg px-2.5 py-1.5 shrink-0">
                    <div className="w-5 h-5 flex items-center justify-center">
                      {renderIcon(p.categoryType)}
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 max-w-[120px] truncate">{p.name}</span>
                    <span className="text-[10px] font-black text-red-600 shrink-0">{p.price?.toLocaleString('vi-VN')}đ</span>
                    <button
                      aria-label={`Bỏ so sánh ${p.name}`}
                      onClick={() => setCompareList(prev => prev.filter(x => x.id !== p.id))}
                      className="text-slate-400 hover:text-red-500 transition shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {/* Slot trống */}
                {Array.from({ length: 3 - compareList.length }).map((_, i) => (
                  <div key={`empty-${i}`} className="flex items-center gap-1.5 bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3 py-1.5 shrink-0">
                    <Plus className="w-3 h-3 text-slate-300" />
                    <span className="text-[11px] text-slate-300 font-medium">Thêm sản phẩm</span>
                  </div>
                ))}
              </div>

              {/* Nút hành động */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setCompareList([])}
                  className="px-3 py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg transition"
                >
                  Xóa tất cả
                </button>
                <button
                  onClick={() => compareList.length >= 2 && setIsCompareOpen(true)}
                  disabled={compareList.length < 2}
                  className={`px-4 py-1.5 text-[11px] font-black rounded-lg transition flex items-center gap-1.5 ${
                    compareList.length >= 2
                      ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-md'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  So sánh ngay {compareList.length < 2 && `(cần thêm ${2 - compareList.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL SO SÁNH CHI TIẾT ===== */}
      {isCompareOpen && compareList.length >= 2 && (
        <ShopDialog label="So sánh linh kiện" onDismiss={() => setIsCompareOpen(false)} className="compare-dialog">
          <div className="bg-white rounded-2xl w-full max-w-5xl shadow-2xl my-4">

            {/* Header Modal */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-gradient-to-r from-purple-600 to-purple-500 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <Scale className="w-5 h-5 text-white" />
                <div>
                  <h2 className="text-sm font-black text-white uppercase">So Sánh Linh Kiện</h2>
                  <p className="text-[11px] text-purple-200">
                    {categories.find(c => c.type === compareList[0].categoryType)?.name || compareList[0].categoryType}
                    {' · '}{compareList.length} sản phẩm
                  </p>
                </div>
              </div>
              <button aria-label="Đóng so sánh" onClick={() => setIsCompareOpen(false)} className="text-white hover:text-purple-200 transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bảng so sánh */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                {/* Header: Ảnh + Tên sản phẩm */}
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left p-4 text-[11px] font-black text-slate-500 uppercase tracking-wider w-36 bg-slate-50">
                      Thông số
                    </th>
                    {compareList.map((p, idx) => (
                      <th key={p.id} className={`p-4 text-center ${idx === 0 ? 'bg-brand-50' : idx === 1 ? 'bg-purple-50' : 'bg-emerald-50'}`}>
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-16 h-16 bg-white rounded-xl border border-slate-200 flex items-center justify-center shadow-sm">
                            {p.imageUrl
                              ? <img src={p.imageUrl} alt={p.name} className="w-12 h-12 object-contain" />
                              : <div className="scale-150">{renderIcon(p.categoryType)}</div>
                            }
                          </div>
                          <div>
                            <p className="font-black text-slate-800 text-[11px] text-center leading-tight max-w-[160px] line-clamp-2">{p.name}</p>
                            <p className="text-[10px] font-bold text-brand-600 mt-0.5">{p.brand}</p>
                            <p className="text-red-600 font-black text-sm mt-1">{p.price?.toLocaleString('vi-VN')} đ</p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => { handleSelectPart(p); setIsCompareOpen(false); navigate('builder'); }}
                              className="px-2.5 py-1 bg-brand-600 text-white text-[10px] font-bold rounded-lg hover:bg-brand-700 transition"
                            >
                              Chọn Ráp
                            </button>
                            <button
                              aria-label={'Bỏ so sánh ' + p.name}
                              onClick={() => {
                                if (compareList.length <= 2) setIsCompareOpen(false);
                                handleToggleCompare(p);
                              }}
                              className="px-2 py-1 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-lg hover:bg-red-50 hover:text-red-600 transition"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {/* Helper render row */}
                  {(() => {
                    const cat = compareList[0].categoryType;
                    const rows = [];

                    // Hàng chung cho tất cả danh mục
                    rows.push(
                      <ComparisonRow key="brand" label="Thương hiệu" values={compareList.map(p => p.brand)} isBetter="none" />,
                      <ComparisonRow key="price" label="Giá bán" values={compareList.map(p => p.price)} isPrice={true} isBetter="lower" unit=" đ" />
                    );

                    // CPU
                    if (cat === 'CPU') {
                      rows.push(
                        <ComparisonRow key="socket" label="Socket" values={compareList.map(p => p.socket)} isBetter="none" />,
                        <ComparisonRow key="cores" label="Số nhân" values={compareList.map(p => p.additionalSpecs?.coreCount || '')} unit=" nhân" isBetter="higher" />,
                        <ComparisonRow key="threads" label="Số luồng" values={compareList.map(p => p.additionalSpecs?.threadCount || '')} unit=" luồng" isBetter="higher" />,
                        <ComparisonRow key="base" label="Xung cơ bản" values={compareList.map(p => p.additionalSpecs?.baseClock || '')} isBetter="none" />,
                        <ComparisonRow key="boost" label="Xung boost" values={compareList.map(p => p.additionalSpecs?.boostClock || '')} isBetter="none" />,
                        <ComparisonRow key="cache" label="Bộ nhớ đệm" values={compareList.map(p => p.additionalSpecs?.cache || '')} isBetter="none" />,
                        <ComparisonRow key="tdp" label="TDP (công suất)" values={compareList.map(p => p.tdpWattage || '')} unit="W" isBetter="lower" />
                      );
                    }

                    // Mainboard
                    if (cat === 'Mainboard') {
                      rows.push(
                        <ComparisonRow key="socket" label="Socket" values={compareList.map(p => p.socket)} isBetter="none" />,
                        <ComparisonRow key="chipset" label="Chipset" values={compareList.map(p => p.chipset)} isBetter="none" />,
                        <ComparisonRow key="ramtype" label="Chuẩn RAM" values={compareList.map(p => p.ramType)} isBetter="none" />,
                        <ComparisonRow key="formfactor" label="Form Factor" values={compareList.map(p => p.formFactor)} isBetter="none" />,
                        <ComparisonRow key="maxram" label="RAM tối đa" values={compareList.map(p => p.additionalSpecs?.maxMemoryGb || '')} unit=" GB" isBetter="higher" />,
                        <ComparisonRow key="m2" label="Khe M.2" values={compareList.map(p => p.additionalSpecs?.m2Slots ?? '')} unit=" khe" isBetter="higher" />
                      );
                    }

                    // RAM
                    if (cat === 'RAM') {
                      rows.push(
                        <ComparisonRow key="ramtype" label="Chuẩn RAM" values={compareList.map(p => p.ramType)} isBetter="none" />,
                        <ComparisonRow key="bus" label="Tốc độ bus" values={compareList.map(p => p.additionalSpecs?.busSpeed || p.additionalSpecs?.ramBusSpeed || '')} unit=" MHz" isBetter="higher" />,
                        <ComparisonRow key="cap" label="Dung lượng" values={compareList.map(p => p.additionalSpecs?.capacityGb || '')} unit=" GB" isBetter="higher" />,
                        <ComparisonRow key="modules" label="Số thanh" values={compareList.map(p => p.additionalSpecs?.moduleCount || '')} isBetter="none" />
                      );
                    }

                    // GPU
                    if (cat === 'GPU') {
                      rows.push(
                        <ComparisonRow key="vram" label="VRAM" values={compareList.map(p => p.additionalSpecs?.vramGb || '')} unit=" GB" isBetter="higher" />,
                        <ComparisonRow key="tdp" label="Công suất (TDP)" values={compareList.map(p => p.tdpWattage || '')} unit="W" isBetter="lower" />,
                        <ComparisonRow key="psu" label="Nguồn khuyến nghị" values={compareList.map(p => p.recommendedPsu || p.additionalSpecs?.recommendedPsu || '')} unit="W" isBetter="lower" />,
                        <ComparisonRow key="len" label="Chiều dài card" values={compareList.map(p => p.lengthMm || p.additionalSpecs?.lengthMm || '')} unit=" mm" isBetter="none" />
                      );
                    }

                    if (cat === 'SSD' || cat === 'HDD') {
                      rows.push(
                        <ComparisonRow key="cap" label="Dung lượng" values={compareList.map(p => p.additionalSpecs?.capacityGb || '')} unit=" GB" isBetter="higher" />,
                        <ComparisonRow key="iface" label="Giao tiếp" values={compareList.map(p => p.additionalSpecs?.interfaceType || '')} isBetter="none" />,
                        <ComparisonRow key="read" label="Tốc độ đọc" values={compareList.map(p => p.additionalSpecs?.readSpeed || '')} unit=" MB/s" isBetter="higher" />,
                        <ComparisonRow key="write" label="Tốc độ ghi" values={compareList.map(p => p.additionalSpecs?.writeSpeed || '')} unit=" MB/s" isBetter="higher" />
                      );
                    }

                    // PSU
                    if (cat === 'PSU') {
                      rows.push(
                        <ComparisonRow key="watt" label="Công suất" values={compareList.map(p => p.tdpWattage || '')} unit="W" isBetter="higher" />,
                        <ComparisonRow key="eff" label="Hiệu suất" values={compareList.map(p => p.additionalSpecs?.efficiencyRating || '')} isBetter="none" />,
                        <ComparisonRow key="mod" label="Kiểu cáp" values={compareList.map(p => p.additionalSpecs?.modularType || '')} isBetter="none" />
                      );
                    }

                    // Cooler
                    if (cat === 'Cooler') {
                      rows.push(
                        <ComparisonRow key="type" label="Loại tản" values={compareList.map(p => p.additionalSpecs?.coolingType || '')} isBetter="none" />,
                        <ComparisonRow key="socket" label="Socket hỗ trợ" values={compareList.map(p => p.socket || '')} isBetter="none" />,
                        <ComparisonRow key="tdp" label="TDP hỗ trợ" values={compareList.map(p => p.tdpWattage || '')} unit="W" isBetter="higher" />,
                        <ComparisonRow key="rad" label="Kích thước radiator" values={compareList.map(p => p.additionalSpecs?.radiatorSizeMm || '')} unit=" mm" isBetter="none" />
                      );
                    }

                    // Case
                    if (cat === 'Case') {
                      rows.push(
                        <ComparisonRow key="ff" label="Form Factor hỗ trợ" values={compareList.map(p => p.formFactor || p.additionalSpecs?.formFactor || '')} isBetter="none" />,
                        <ComparisonRow key="gpu" label="GPU tối đa" values={compareList.map(p => p.additionalSpecs?.maxGpuLengthMm || '')} unit=" mm" isBetter="higher" />,
                        <ComparisonRow key="cool" label="Tản khí tối đa" values={compareList.map(p => p.additionalSpecs?.maxCpuCoolerHeightMm || '')} unit=" mm" isBetter="higher" />
                      );
                    }

                    return rows;
                  })()}
                </tbody>
              </table>
            </div>

            {/* Footer modal */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-wrap gap-3 items-center justify-between">
              <p className="text-[11px] text-slate-400">
                <span className="inline-block w-2 h-2 bg-emerald-500 rounded-full mr-1"></span>
                Màu xanh đánh dấu giá trị cao nhất hoặc thấp nhất theo từng tiêu chí.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => { setCompareList([]); setIsCompareOpen(false); }}
                  className="px-4 py-2 text-xs font-bold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition"
                >
                  Xóa tất cả
                </button>
                <button
                  onClick={() => setIsCompareOpen(false)}
                  className="px-4 py-2 text-xs font-bold bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </ShopDialog>
      )}

      <StoreFooter navigate={navigate} shop={() => chooseCategory('ALL')} lookup={() => setLookupOpen(true)} />

      <AIChatBox key={currentUserId || 'guest'} isOpen={chatOpen} setIsOpen={setChatOpen} onApplyBuild={applyBuild} canAddToCart={cart.session.allowed && !cart.loading && !cart.busy} />

      {(lookupOpen || orderLookupCode) && (
        <OrderLookupModal
          initialOrderCode={orderLookupCode}
          onClose={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('orderCode');
            window.history.replaceState({}, '', url);
            setLookupOpen(false);
            setOrderLookupCode('');
          }}
        />
      )}

      {isOrderHistoryOpen && currentUser?.id && (
        <OrderHistoryPanel
          key={currentUser.id}
          userId={currentUser.id}
          onClose={() => setIsOrderHistoryOpen(false)}
        />
      )}

    </div>
  );
}
