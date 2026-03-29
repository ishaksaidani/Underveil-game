import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { storeAPI } from '../services/api';

export default function StorePage() {
  const { t, lang } = useLanguage();

  const [items, setItems] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [tab, setTab] = useState('store');
  const [category, setCategory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [storeItems, inv] = await Promise.all([
        storeAPI.getItems(category),
        storeAPI.getInventory(),
      ]);
      setItems(Array.isArray(storeItems) ? storeItems : []);
      setInventory(inv.items || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleBuy = async (itemId) => {
    try {
      await storeAPI.buyItem(itemId);
      setMessage('Item purchased!');
      fetchData();
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage(err.message);
      setTimeout(() => setMessage(''), 3000);
    }
  };

  const categories = ['avatar', 'frame', 'badge', 'background', 'title', 'effect'];

  const nameKey = `name_${lang}` in (items[0] || {}) ? `name_${lang}` : 'name_en';

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-display font-bold mb-6">{t('store.title')}</h1>

      {/* Message */}
      {message && (
        <div className="mb-4 p-3 rounded-lg bg-primary-500/10 border border-primary-500/30 text-primary-400 text-sm">
          {message}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab('store')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === 'store'
              ? 'bg-primary-600 text-white'
              : 'bg-dark-card text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-store mr-2" />
          {t('store.title')}
        </button>
        <button
          onClick={() => setTab('inventory')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === 'inventory'
              ? 'bg-primary-600 text-white'
              : 'bg-dark-card text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-box-open mr-2" />
          {t('store.inventory')}
        </button>
      </div>

      {tab === 'store' && (
        <>
          {/* Category Filter */}
          <div className="flex gap-2 mb-6 flex-wrap">
            <button
              onClick={() => setCategory(null)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                !category
                  ? 'bg-primary-600/20 text-primary-400 border border-primary-500/30'
                  : 'bg-dark-card text-gray-400 hover:text-white border border-dark-border'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-colors ${
                  category === cat
                    ? 'bg-primary-600/20 text-primary-400 border border-primary-500/30'
                    : 'bg-dark-card text-gray-400 hover:text-white border border-dark-border'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Items Grid */}
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary-500" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-16 text-gray-500">
              <i className="fa-solid fa-box text-4xl mb-4" />
              <p>{t('store.noItems')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {items.map((item) => (
                <div key={item.id} className="card hover:border-primary-500/30 transition-colors">
                  <div className="w-full h-32 bg-dark-bg rounded-lg mb-3 flex items-center justify-center">
                    {item.icon_url ? (
                      <img
                        src={item.icon_url}
                        alt={item[nameKey]}
                        className="w-16 h-16 object-contain"
                      />
                    ) : (
                      <i className="fa-solid fa-gem text-3xl text-gray-600" />
                    )}
                  </div>
                  <h3 className="font-medium text-sm mb-1">{item[nameKey]}</h3>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-sm text-yellow-400">
                      <i className="fa-solid fa-coins mr-1" />
                      {item.price_coins}
                    </span>
                    <span className={`badge ${
                      item.rarity === 'legendary' ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' :
                      item.rarity === 'epic' ? 'bg-purple-500/20 text-purple-400 border-purple-500/30' :
                      item.rarity === 'rare' ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' :
                      'bg-gray-500/20 text-gray-400 border-gray-500/30'
                    } border`}>
                      {item.rarity}
                    </span>
                  </div>
                  <button
                    onClick={() => handleBuy(item.id)}
                    className="btn-primary w-full mt-3 text-sm"
                  >
                    {t('store.buy')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'inventory' && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {inventory.length === 0 ? (
            <div className="col-span-full text-center py-16 text-gray-500">
              <i className="fa-solid fa-box-open text-4xl mb-4" />
              <p>{t('store.noItems')}</p>
            </div>
          ) : (
            inventory.map((item) => (
              <div key={item.id} className="card">
                <div className="w-full h-24 bg-dark-bg rounded-lg mb-3 flex items-center justify-center">
                  {item.icon_url ? (
                    <img src={item.icon_url} alt={item[nameKey]} className="w-12 h-12 object-contain" />
                  ) : (
                    <i className="fa-solid fa-gem text-2xl text-gray-600" />
                  )}
                </div>
                <h3 className="font-medium text-sm">{item[nameKey]}</h3>
                <p className="text-xs text-gray-400 capitalize">{item.category}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
