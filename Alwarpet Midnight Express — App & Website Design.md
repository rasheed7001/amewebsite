# Alwarpet Midnight Express — Website Ordering Design

Dec 7, 2026 · @Abdul

## Overview

The design gives Alwarpet Midnight Express a three-page website where customers order directly. There is no separate app and no online payment. The restaurant confirms each order by phone, then delivers it with its own rider or hands it over at the counter or the customer's car.

Swiggy and Zomato stay available as links for anyone outside the delivery area. All pages are responsive: designed at 1440 px wide, they stack for phones.

How a customer moves through it:

1. **Homepage** — "Order online" or "Start your order" opens the Order page.
2. **Order online** — browse by category, add dishes, watch the order total build on the right.
3. **Checkout** — choose Delivery, Takeaway or To my car, enter name and phone, pick cash or UPI on arrival, place the order.
4. **Confirmation call** — the restaurant phones to confirm, then delivers or hands the order over offline.

Swiggy and Zomato links appear in the homepage hero, the ordering section, the Order page header, the checkout delivery note and the footer.

## Brand and visual style

The look is taken from the logo: a copper steam locomotive on black, with "Alwarpet Midnight Express — Authentic South Indian Cuisine" lettered around it.

| Role | Colour | Used for |
| --- | --- | --- |
| Background | #0B0A09 (near-black) | Every screen and page |
| Surface | #1C1814 (dark brown) | Cards, inputs, image areas |
| Border | #3A3129 | Dividers, outlines, inactive chips |
| Accent | #D08B57 (copper) | Buttons, selected states, prices on the website |
| Text | #F3E9DD (warm cream) | Headings and body |
| Secondary text | #CFC3B4 / #A89A8A | Descriptions, labels |
| Open badge | #4ADE80 on #13301F | "Open till 2 AM" |

- **Type:** Playfair Display (700–900) for headings, matching the logo's vintage serif; DM Sans for body text and buttons.
- **Logo:** shown round at 76 px in the homepage header, 64 px in the Order and Checkout headers, and 120 px in the footer and on the order-confirmation screen.
- **Food marks:** the Indian square-and-dot marks — green for veg, orange for egg, red for non-veg.
- **Icons:** thin line icons in cream or copper; no emoji.
- **Buttons:** copper fill with black text, 44 px minimum touch height, 12–16 px rounded corners.

## Website homepage

The homepage sells one idea — good food after the rest of the city has closed — and sends visitors to order on the site. Sections, top to bottom:

1. **Header:** round logo, links (Menu, Order online, About, Find us) and a copper "Order now" button.
2. **Hero:** "Open tonight · 7 PM – 2 AM" badge; headline "Chennai's after-midnight kitchen."; tagline "Authentic South Indian cuisine · since \[YEAR\]"; buttons "Order online" and "Get directions"; an "Also on" row with Swiggy \[LINK\] and Zomato \[LINK\]; a large photo area.
3. **Copper strip:** Open till 2 AM; Served to your car; Veg, egg & non-veg at about ₹400 for two.
4. **The midnight menu:** four dish cards with photo area, food mark and price, plus "See full menu" (to the Order page).
5. **Order straight from us:** three numbered steps — pick your dishes; we call to confirm; delivered within \[DELIVERY AREA\] or ready at the counter or your car, cash or UPI. A "Start your order" button, and a line pointing anyone outside the area to Swiggy and Zomato.
6. **Our story:** shopfront photo area with a placeholder headline and two or three sentences to write.
7. **Find us footer:** logo, address, "Open in Maps", hours (every day, 7:00 PM – 2:00 AM), phone, Swiggy and Zomato links, Instagram handle and a map area.

## Ordering pages

### Order online

The Order page lets a customer build an order on one screen, with the running total always in view.

- **Header:** logo, links (Home, Order online, Find us) and a "Cart · n" button that goes to checkout.
- **Intro:** "Taking orders · 7 PM – 2 AM" badge, the heading "Order online", and how it works: we call to confirm, deliver ourselves within \[DELIVERY AREA\] or have it ready for pickup or at your car, pay cash or UPI on arrival.
- **Delivery apps:** "Prefer a delivery app?" with two placeholder buttons, "Order on Swiggy · \[LINK\]" and "Order on Zomato · \[LINK\]".
- **Category list (left):** All dishes, Kothu Paratha, Parathas, Rice & Curries; the menu filters live.
- **Menu (centre):** each dish has a photo area, food mark, name, veg/egg/non-veg label, a short description \[placeholder\] and price. "Add" turns into a −/+ stepper once the dish is in the order.
- **Your order (right):** each line with quantity and amount, item total, GST at 5%, total, a note that any delivery charge is given on the confirmation call, and "Continue to checkout".

On a phone the three columns stack: categories, then menu, then the order summary.

### Checkout

Checkout collects just enough to confirm the order by phone and get it to the customer.

- **How do you want it?** Three cards: Delivery (our own rider brings it), Takeaway (collect at the counter), To my car (park outside on TTK Road).
- **Your details:** name; phone, labelled "we'll call to confirm"; delivery address for Delivery, with a note to use Swiggy or Zomato outside \[DELIVERY AREA\]; car number and colour for To my car; when (as soon as possible, or 11:30 PM to 1:00 AM); a note for the kitchen.
- **Pay when it arrives:** Cash or UPI on arrival; no online payment.
- **Order summary:** items, item total, GST, delivery charge \[placeholder\] for Delivery only, amount to pay, and "Place order".
- **Confirmation screen:** logo, "Order received", order number \[placeholder\], amount and payment method, "We'll call you shortly to confirm", the restaurant's phone number, and links back home.

## Menu items and prices

The design uses ten dishes; prices come from the restaurant's public Justdial listing ([source](https://www.justdial.com/Chennai/Midnight-Express-Restaurant-Opposite-Naradha-Gana-Sabha-Alwarpet/044P3450104_BZDET/menu)).

| Dish | Category | Type | Price (₹) | Where it appears |
| --- | --- | --- | --- | --- |
| Mutton Kothu Paratha | Kothu Paratha | Non-veg | 210 | Order page, homepage |
| Chicken Kothu Paratha | Kothu Paratha | Non-veg | 195 | Order page, checkout, homepage |
| Egg Kothu Paratha | Kothu Paratha | Egg | 175 | Order page, homepage |
| Vegetable Kothu Paratha | Kothu Paratha | Veg | 160 | Order page |
| Egg Paratha | Parathas | Egg | 150 | Order page, checkout |
| Bun Paratha | Parathas | Veg | 70 | Order page, checkout |
| Plain Biryani | Rice & Curries | Veg | 155 | Order page |
| Vegetable Korma | Rice & Curries | Veg | 150 | Order page |
| Poondu Kozhambu | Rice & Curries | Veg | 150 | Order page |
| Keema Dosa | — | Non-veg | \[PRICE\] | Homepage only |

Poondu Kozhambu is shown as veg in the design, but the Justdial listing marks it non-veg; confirm which is right.

## Open items

These need real content or a check before the design is built.

**Facts to confirm**

- [ ] Whether the restaurant is operating: District lists it as permanently closed, while Zomato and Justdial show it open 7 PM – 2 AM.
- [ ] Street number: listings give both 115 and 155 TTK Road (115 is "New No.", 55 is "Old No." on Justdial).
- [ ] Phone number: +91 44 2466 1841 is used; other listings show +91 95661 88816 and +91 95000 98532.
- [ ] Poondu Kozhambu: veg or non-veg.
- [ ] How web orders reach the kitchen (email, WhatsApp, an order screen or a printer) and who makes the confirmation call.
- [ ] The delivery area the restaurant's own rider covers, and any minimum order.

**Placeholders to fill**

- [ ] Food photos for every dish tile, the hero, the dish header and the shopfront.
- [ ] One-line descriptions for each dish.
- [ ] Keema Dosa price.
- [ ] Delivery charge, if any.
- [ ] Year founded ("since \[YEAR\]").
- [ ] Our story headline and text.
- [ ] Map embed and "Open in Maps" link.
- [ ] Swiggy and Zomato restaurant-page links (five places on the site).
- [ ] Order-number format for the confirmation screen.

Sources: [Zomato listing](https://www.zomato.com/chennai/midnight-express-alwarpet/menu) · [Justdial listing](https://www.justdial.com/Chennai/Midnight-Express-Restaurant-Opposite-Naradha-Gana-Sabha-Alwarpet/044P3450104_BZDET/menu) · [District listing](https://www.district.in/dining/chennai/midnight-express-alwarpet) · [Tripadvisor listing](https://www.tripadvisor.com/Restaurant_Review-g304556-d1190110-Reviews-Midnight_Express-Chennai_Madras_Chennai_District_Tamil_Nadu.html)
