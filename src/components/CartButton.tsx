"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";
import { CartIcon } from "./ui";

export function CartButton() {
  const { priced } = useCart();
  return (
    <Link href="/checkout" className="btn btn-outline-accent" data-track="checkout_start" data-track-target="header-cart" aria-label={`Cart, ${priced.count} items. Go to checkout`}>
      <CartIcon />
      Cart · {priced.count}
    </Link>
  );
}
