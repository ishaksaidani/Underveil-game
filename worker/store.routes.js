import { json, requireAuth, unauthorized } from './game.routes.js';

export async function handleStore(request, env) {
  const url = new URL(request.url);
  const method = request.method;

  try {
    // Public: list store items
    if (method === 'GET' && url.pathname === '/api/store/items') {
      const category = url.searchParams.get('category');
      let query = `SELECT * FROM store_items WHERE is_active = 1`;
      const binds = [];

      if (category) {
        query += ` AND category = ?`;
        binds.push(category);
      }

      query += ` ORDER BY price_coins ASC`;

      const stmt = env.DB.prepare(query);
      const { results } = binds.length > 0 ? await stmt.bind(...binds).all() : await stmt.all();

      return json(results);
    }

    // Auth required for everything else
    const userId = await requireAuth(request, env);
    if (!userId) return unauthorized();

    // GET /api/store/inventory — user's inventory
    if (method === 'GET' && url.pathname === '/api/store/inventory') {
      const { results: items } = await env.DB.prepare(
        `SELECT ui.*, si.item_code, si.category, si.name_en, si.name_ar, si.name_fr,
                si.description_en, si.icon_url, si.preview_url, si.color_value, si.rarity
         FROM user_inventory ui
         JOIN store_items si ON si.id = ui.item_id
         WHERE ui.user_id = ?
         ORDER BY ui.obtained_at DESC`
      )
        .bind(userId)
        .all();

      return json({ items });
    }

    // POST /api/store/buy — purchase an item
    if (method === 'POST' && url.pathname === '/api/store/buy') {
      const { itemId } = await request.json();
      if (!itemId) return json({ error: 'Item ID required' }, 400);

      const item = await env.DB.prepare(`SELECT * FROM store_items WHERE id = ? AND is_active = 1`)
        .bind(itemId)
        .first();

      if (!item) return json({ error: 'Item not found' }, 404);

      // Check stock
      if (item.stock !== null && item.sold_count >= item.stock) {
        return json({ error: 'Out of stock' }, 400);
      }

      // Check max per user
      if (item.max_per_user) {
        const owned = await env.DB.prepare(
          `SELECT COUNT(*) as count FROM user_inventory WHERE user_id = ? AND item_id = ?`
        )
          .bind(userId, itemId)
          .first();

        if (owned.count >= item.max_per_user) {
          return json({ error: 'Already own maximum quantity' }, 400);
        }
      }

      // Check balance
      const stats = await env.DB.prepare(`SELECT coins FROM user_stats WHERE user_id = ?`)
        .bind(userId)
        .first();

      if (!stats || stats.coins < item.price_coins) {
        return json({ error: 'Insufficient coins' }, 400);
      }

      // Deduct coins
      await env.DB.prepare(`UPDATE user_stats SET coins = coins - ? WHERE user_id = ?`)
        .bind(item.price_coins, userId)
        .run();

      // Add to inventory
      await env.DB.prepare(
        `INSERT INTO user_inventory (user_id, item_id, obtained_via) VALUES (?, ?, 'store')`
      )
        .bind(userId, itemId)
        .run();

      // Update sold count
      await env.DB.prepare(`UPDATE store_items SET sold_count = sold_count + 1 WHERE id = ?`)
        .bind(itemId)
        .run();

      // Record transaction
      await env.DB.prepare(
        `INSERT INTO store_transactions (user_id, item_id, transaction_type, coins_amount)
         VALUES (?, ?, 'purchase', ?)`
      )
        .bind(userId, itemId, item.price_coins)
        .run();

      return json({ success: true, message: 'Item purchased!' });
    }

    // POST /api/store/equip — equip a cosmetic
    if (method === 'POST' && url.pathname === '/api/store/equip') {
      const { itemId, slot } = await request.json();
      if (!itemId || !slot) return json({ error: 'Item ID and slot required' }, 400);

      const validSlots = [
        'equipped_badge',
        'equipped_frame',
        'equipped_background',
        'equipped_title',
        'equipped_name_color',
        'equipped_avatar_decoration',
        'equipped_effect',
      ];

      if (!validSlots.includes(slot)) {
        return json({ error: 'Invalid slot' }, 400);
      }

      // Verify ownership
      const owned = await env.DB.prepare(
        `SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?`
      )
        .bind(userId, itemId)
        .first();

      if (!owned) return json({ error: 'You do not own this item' }, 403);

      // Upsert cosmetics
      await env.DB.prepare(
        `INSERT INTO user_cosmetics (user_id, ${slot}, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id) DO UPDATE SET ${slot} = ?, updated_at = CURRENT_TIMESTAMP`
      )
        .bind(userId, itemId, itemId)
        .run();

      return json({ success: true });
    }

    // GET /api/store/market — marketplace listings
    if (method === 'GET' && url.pathname === '/api/store/market') {
      const { results: listings } = await env.DB.prepare(
        `SELECT ml.*, si.item_code, si.name_en, si.category, si.rarity, si.icon_url,
                u.username AS seller_name
         FROM market_listings ml
         JOIN store_items si ON si.id = ml.item_id
         JOIN users u ON u.id = ml.seller_id
         WHERE ml.status = 'active'
         ORDER BY ml.created_at DESC
         LIMIT 100`
      ).all();

      return json({ listings });
    }

    // POST /api/store/market/list — list item for sale
    if (method === 'POST' && url.pathname === '/api/store/market/list') {
      const { inventoryId, price } = await request.json();
      if (!inventoryId || !price || price < 1) {
        return json({ error: 'Inventory ID and valid price required' }, 400);
      }

      const invItem = await env.DB.prepare(
        `SELECT ui.*, si.is_tradeable FROM user_inventory ui
         JOIN store_items si ON si.id = ui.item_id
         WHERE ui.id = ? AND ui.user_id = ?`
      )
        .bind(inventoryId, userId)
        .first();

      if (!invItem) return json({ error: 'Item not found' }, 404);
      if (!invItem.is_tradeable) return json({ error: 'Item is not tradeable' }, 400);

      await env.DB.prepare(
        `INSERT INTO market_listings (seller_id, item_id, price_coins) VALUES (?, ?, ?)`
      )
        .bind(userId, invItem.item_id, price)
        .run();

      return json({ success: true });
    }

    // POST /api/store/market/buy — buy from marketplace
    if (method === 'POST' && url.pathname === '/api/store/market/buy') {
      const { listingId } = await request.json();
      if (!listingId) return json({ error: 'Listing ID required' }, 400);

      const listing = await env.DB.prepare(
        `SELECT * FROM market_listings WHERE id = ? AND status = 'active'`
      )
        .bind(listingId)
        .first();

      if (!listing) return json({ error: 'Listing not found' }, 404);
      if (listing.seller_id === userId) return json({ error: 'Cannot buy your own listing' }, 400);

      const stats = await env.DB.prepare(`SELECT coins FROM user_stats WHERE user_id = ?`)
        .bind(userId)
        .first();

      if (!stats || stats.coins < listing.price_coins) {
        return json({ error: 'Insufficient coins' }, 400);
      }

      // Transfer
      await env.DB.prepare(`UPDATE user_stats SET coins = coins - ? WHERE user_id = ?`)
        .bind(listing.price_coins, userId)
        .run();

      await env.DB.prepare(`UPDATE user_stats SET coins = coins + ? WHERE user_id = ?`)
        .bind(listing.price_coins, listing.seller_id)
        .run();

      // Transfer item
      await env.DB.prepare(
        `INSERT INTO user_inventory (user_id, item_id, obtained_via) VALUES (?, ?, 'market')`
      )
        .bind(userId, listing.item_id)
        .run();

      // Update listing
      await env.DB.prepare(
        `UPDATE market_listings SET status = 'sold', buyer_id = ?, sold_at = CURRENT_TIMESTAMP WHERE id = ?`
      )
        .bind(userId, listingId)
        .run();

      return json({ success: true });
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('STORE ERROR:', err);
    return json({ error: 'Server error' }, 500);
  }
}
