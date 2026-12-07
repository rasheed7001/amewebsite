"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { OrderableDish } from "@/lib/menu";
import { MAX_QTY, priceCart, type Cart } from "@/lib/order";

const STORAGE_KEY = "ame-cart-v1";

interface CartContextValue {
  cart: Cart;
  ready: boolean;
  change: (id: string, delta: number) => void;
  clear: () => void;
  priced: ReturnType<typeof priceCart>;
  menu: OrderableDish[];
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children, menu }: { children: React.ReactNode; menu: OrderableDish[] }) {
  const [cart, setCart] = useState<Cart>({});
  const [ready, setReady] = useState(false);

  // Load after mount so server and client render the same first frame.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Cart;
      const valid: Cart = {};
      for (const d of menu) {
        const q = Number(saved[d.id]);
        if (Number.isInteger(q) && q > 0) valid[d.id] = Math.min(q, MAX_QTY);
      }
      setCart(valid);
    } catch {
      /* ignore bad storage */
    }
    setReady(true);
    // Only on first load; later menu changes are handled by priceCart ignoring unknown dishes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  }, [cart, ready]);

  const change = useCallback((id: string, delta: number) => {
    setCart((c) => {
      const n = Math.min(MAX_QTY, Math.max(0, (c[id] ?? 0) + delta));
      const next = { ...c };
      if (n) next[id] = n;
      else delete next[id];
      return next;
    });
  }, []);

  const clear = useCallback(() => setCart({}), []);
  const priced = useMemo(() => priceCart(cart, menu), [cart, menu]);

  const value = useMemo(() => ({ cart, ready, change, clear, priced, menu }), [cart, ready, change, clear, priced, menu]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
