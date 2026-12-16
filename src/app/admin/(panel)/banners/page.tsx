import type { Metadata } from "next";
import { DishPhoto } from "@/components/ui";
import type { Banner } from "@/lib/menu";
import { getBanners, istDate } from "@/lib/repo";
import { ActionForm } from "../../ActionForm";
import { deleteBannerAction, saveBannerAction } from "../../actions";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Offers & banners" };

function status(b: Banner, today: string) {
  if (!b.active) return { label: "Hidden", cls: styles.pillOff };
  if (b.startsOn && b.startsOn > today) return { label: `Starts ${b.startsOn}`, cls: styles.pillAccent };
  if (b.endsOn && b.endsOn < today) return { label: `Ended ${b.endsOn}`, cls: styles.pillOff };
  return { label: b.endsOn ? `Live until ${b.endsOn}` : "Live", cls: styles.pillOn };
}

export default async function BannersAdminPage() {
  const banners = await getBanners();
  const today = istDate(new Date());

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.h1}>Offers & banners</h1>
          <p className={styles.lede}>
            Slides in the rotating banner at the top of the homepage. It moves to the next slide every 5 seconds. Use
            start and end dates to run an offer for a set period. Best image size: 1600 × 600 px, with the subject on the
            right.
          </p>
        </div>
      </div>

      <details className={styles.item} open={banners.length === 0}>
        <summary className={styles.itemSummary} style={{ gridTemplateColumns: "1fr auto" }}>
          <span className={styles.itemName}>+ Add an offer banner</span>
          <span className={styles.chev}>›</span>
        </summary>
        <div className={styles.itemBody}>
          <BannerForm nextSort={banners.length + 1} />
        </div>
      </details>

      <div className={styles.items}>
        {banners.length === 0 && <p className="subtle">No banners yet. The homepage hides the banner until you add one.</p>}
        {banners.map((b) => {
          const s = status(b, today);
          return (
            <details key={b.id} className={styles.item}>
              <summary className={styles.itemSummary} style={{ gridTemplateColumns: "112px 1fr auto" }}>
                <DishPhoto src={b.image} className={`${styles.thumb} ${styles.thumbWide}`} label="No image" />
                <span className={styles.itemTitle}>
                  <span className={styles.itemName}>{b.title}</span>
                  {b.subtitle && <span className={styles.itemMeta}>{b.subtitle}</span>}
                  <span className={styles.pills}>
                    <span className={`${styles.pill} ${s.cls}`}>{s.label}</span>
                    <span className={styles.pill}>Slide {b.sort}</span>
                  </span>
                </span>
                <span className={styles.chev}>›</span>
              </summary>
              <div className={styles.itemBody}>
                <BannerForm banner={b} nextSort={b.sort} />
                <ActionForm
                  action={deleteBannerAction}
                  submitLabel="Delete banner"
                  pendingLabel="Deleting…"
                  danger
                  confirm={`Delete “${b.title}”? This can't be undone.`}
                  className={styles.inlineForm}
                >
                  <input type="hidden" name="id" value={b.id} />
                </ActionForm>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}

function BannerForm({ banner, nextSort }: { banner?: Banner; nextSort: number }) {
  return (
    <ActionForm action={saveBannerAction} submitLabel={banner ? "Save changes" : "Add banner"}>
      {banner && <input type="hidden" name="id" value={banner.id} />}
      <label className={`${styles.field} ${styles.wide}`}>
        Offer headline
        <input name="title" required maxLength={90} defaultValue={banner?.title} placeholder="e.g. 20% off kothu parathas after midnight" />
      </label>
      <label className={`${styles.field} ${styles.wide}`}>
        Details
        <input name="subtitle" maxLength={200} defaultValue={banner?.subtitle} placeholder="e.g. Every Friday, 12 AM – 2 AM. Mention the offer on the confirmation call." />
      </label>
      <label className={styles.field}>
        Button text
        <input name="ctaLabel" maxLength={40} defaultValue={banner?.ctaLabel ?? "Order online"} />
      </label>
      <label className={styles.field}>
        Button link
        <input name="ctaHref" maxLength={300} defaultValue={banner?.ctaHref ?? "/order"} placeholder="/order or https://…" />
      </label>
      <label className={styles.field}>
        Starts on (optional)
        <input name="startsOn" type="date" defaultValue={banner?.startsOn ?? ""} />
      </label>
      <label className={styles.field}>
        Ends on (optional)
        <input name="endsOn" type="date" defaultValue={banner?.endsOn ?? ""} />
      </label>
      <label className={styles.field}>
        Banner image (JPG, PNG or WebP, up to 5 MB)
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      {banner?.image && (
        <div className={styles.preview}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={banner.image} alt="" style={{ width: 160 }} />
          <label className={styles.check}>
            <input type="checkbox" name="removeImage" /> Remove image
          </label>
        </div>
      )}
      <label className={styles.field}>
        Slide position
        <input name="sort" type="number" step={1} defaultValue={nextSort} />
      </label>
      <div className={`${styles.checks} ${styles.wide}`}>
        <label className={styles.check}>
          <input type="checkbox" name="active" defaultChecked={banner?.active ?? true} /> Show on the website
        </label>
      </div>
    </ActionForm>
  );
}
