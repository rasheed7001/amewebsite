import type { Metadata } from "next";
import { DishPhoto, FoodMark } from "@/components/ui";
import { DIET, formatPrice, isOrderable, type Category, type Dish } from "@/lib/menu";
import { getCategories, getDishes } from "@/lib/repo";
import { ActionForm } from "../../ActionForm";
import { deleteCategoryAction, deleteDishAction, saveCategoryAction, saveDishAction } from "../../actions";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Menu & prices" };

export default async function MenuAdminPage() {
  const [categories, dishes] = await Promise.all([getCategories(), getDishes()]);
  const catLabel = (id: string | null) => categories.find((c) => c.id === id)?.label ?? "No category";

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Menu & prices</h1>
          <p className={styles.lede}>
            Changes go live on the website as soon as you save. A dish shows on the Order page when it is available, has a
            price and has a category.
          </p>
        </div>
      </div>

      <details className={styles.item}>
        <summary className={styles.itemSummary} style={{ gridTemplateColumns: "1fr auto" }}>
          <span className={styles.itemName}>+ Add a dish</span>
          <span className={styles.chev}>›</span>
        </summary>
        <div className={styles.itemBody}>
          <DishForm categories={categories} />
        </div>
      </details>

      {[...categories.map((c) => ({ id: c.id as string | null, label: c.label })), { id: null, label: "No category (not on the Order page)" }]
        .map((g) => ({ ...g, items: dishes.filter((d) => d.category === g.id) }))
        .filter((g) => g.items.length > 0)
        .map((g) => (
      <section key={g.id ?? "none"} className={styles.items} aria-label={g.label}>
        <h2 className={styles.h2} style={{ fontSize: 20, marginTop: 8 }}>
          {g.label} <span className={styles.itemMeta}>({g.items.length})</span>
        </h2>
        {g.items.map((d) => (
          <details key={d.id} className={styles.item}>
            <summary className={styles.itemSummary}>
              <DishPhoto src={d.image} className={styles.thumb} />
              <span className={styles.itemTitle}>
                <span className={styles.itemName}>
                  <FoodMark diet={d.diet} />
                  {d.name}
                </span>
                <span className={styles.itemMeta}>
                  {catLabel(d.category)} · {DIET[d.diet].label}
                </span>
                <span className={styles.pills}>
                  {isOrderable(d) ? (
                    <span className={`${styles.pill} ${styles.pillOn}`}>On Order page</span>
                  ) : (
                    <span className={`${styles.pill} ${styles.pillOff}`}>
                      {!d.available ? "Hidden" : d.price === null ? "Needs a price" : d.category === null ? "Needs a category" : "Sold out"}
                    </span>
                  )}
                  {d.featured && d.available && <span className={`${styles.pill} ${styles.pillAccent}`}>Homepage</span>}
                  {d.stock !== null && d.stock > 0 && <span className={styles.pill}>{d.stock} left</span>}
                </span>
              </span>
              <span className={styles.itemPrice}>{formatPrice(d.price)}</span>
              <span className={styles.chev}>›</span>
            </summary>
            <div className={styles.itemBody}>
              <DishForm dish={d} categories={categories} />
              <ActionForm
                action={deleteDishAction}
                submitLabel="Delete dish"
                pendingLabel="Deleting…"
                danger
                confirm={`Delete ${d.name}? This can't be undone.`}
                className={styles.inlineForm}
              >
                <input type="hidden" name="id" value={d.id} />
              </ActionForm>
            </div>
          </details>
        ))}
      </section>
        ))}

      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 className={styles.h2}>Categories</h2>
          <span className={styles.panelNote}>Shown as the filter buttons on the Order page, in this order.</span>
        </div>
        {categories.map((c) => (
          <CategoryRow key={c.id} category={c} count={dishes.filter((d) => d.category === c.id).length} />
        ))}
        <ActionForm action={saveCategoryAction} submitLabel="Add category">
          <label className={styles.field}>
            New category
            <input name="label" required maxLength={40} placeholder="e.g. Dosas" />
          </label>
          <label className={styles.field}>
            Order
            <input name="sort" type="number" step={1} defaultValue={categories.length + 1} />
          </label>
        </ActionForm>
      </section>
    </>
  );
}

function DishForm({ dish, categories }: { dish?: Dish; categories: Category[] }) {
  return (
    <ActionForm action={saveDishAction} submitLabel={dish ? "Save changes" : "Add dish"}>
      {dish && <input type="hidden" name="id" value={dish.id} />}
      <label className={styles.field}>
        Name
        <input name="name" required maxLength={80} defaultValue={dish?.name} />
      </label>
      <label className={styles.field}>
        Price (₹)
        <input name="price" type="number" min={0} step={1} defaultValue={dish?.price ?? ""} placeholder="Leave blank if unknown" />
      </label>
      <label className={styles.field}>
        Category
        <select name="category" defaultValue={dish?.category ?? ""}>
          <option value="">No category (homepage only)</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        Type
        <select name="diet" defaultValue={dish?.diet ?? "veg"}>
          <option value="veg">Veg</option>
          <option value="egg">Egg</option>
          <option value="non">Non-veg</option>
        </select>
      </label>
      <label className={`${styles.field} ${styles.wide}`}>
        Short description
        <input name="description" maxLength={200} defaultValue={dish?.description} placeholder="One line, e.g. Shredded paratha tossed with chicken and salna" />
      </label>
      <label className={styles.field}>
        Photo (JPG, PNG or WebP, up to 5 MB)
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      {dish?.image && (
        <div className={styles.preview}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dish.image} alt="" />
          <label className={styles.check}>
            <input type="checkbox" name="removeImage" /> Remove photo
          </label>
        </div>
      )}
      <label className={styles.field}>
        Portions left (optional)
        <input name="stock" type="number" min={0} step={1} defaultValue={dish?.stock ?? ""} placeholder="Empty = unlimited" />
      </label>
      <label className={styles.field}>
        Order in list
        <input name="sort" type="number" step={1} defaultValue={dish?.sort ?? 9999} />
      </label>
      <div className={`${styles.checks} ${styles.wide}`}>
        <label className={styles.check}>
          <input type="checkbox" name="available" defaultChecked={dish?.available ?? true} /> Available to order
        </label>
        <label className={styles.check}>
          <input type="checkbox" name="featured" defaultChecked={dish?.featured ?? false} /> Show on homepage (“The midnight menu”)
        </label>
      </div>
    </ActionForm>
  );
}

function CategoryRow({ category, count }: { category: Category; count: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", paddingBottom: 12, borderBottom: "1px solid var(--border)" }}>
      <ActionForm action={saveCategoryAction} submitLabel="Save" className={styles.wide} >
        <input type="hidden" name="id" value={category.id} />
        <label className={styles.field}>
          Name <span className={styles.itemMeta}>({count} dishes)</span>
          <input name="label" required maxLength={40} defaultValue={category.label} />
        </label>
        <label className={styles.field}>
          Order
          <input name="sort" type="number" step={1} defaultValue={category.sort} />
        </label>
      </ActionForm>
      <ActionForm
        action={deleteCategoryAction}
        submitLabel="Delete"
        danger
        confirm={`Delete the ${category.label} category? Its ${count} dishes will be hidden from the Order page until you give them a new category.`}
        className={styles.inlineForm}
      >
        <input type="hidden" name="id" value={category.id} />
      </ActionForm>
    </div>
  );
}
