import { isPlaceholderLink, site } from "@/lib/site";
import { AppLink, Logo } from "./ui";
import styles from "./Footer.module.css";

export function Footer() {
  const instaHandle = site.instagram.replace(/^@/, "");
  return (
    <footer id="visit" className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.col} style={{ flexBasis: 300 }}>
          <Logo size={120} />
          <address className={styles.address}>
            {site.address.lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </address>
          <a
            href={site.mapsUrl}
            className="accent"
            style={{ fontWeight: 700 }}
            data-track="directions"
            data-track-target="footer"
            {...(site.mapsUrl.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            Open in Maps →
          </a>
        </div>

        <div className={styles.col}>
          <h2 className={styles.heading}>Hours</h2>
          <span>{site.hours.days}</span>
          <span>{site.hours.long}</span>
        </div>

        <div className={styles.col}>
          <h2 className={styles.heading}>Contact</h2>
          <a href={site.phoneHref} data-track="call" data-track-target="footer">
            {site.phone}
          </a>
          <AppLink app="Swiggy" className="" />
          <AppLink app="Zomato" className="" />
          <a href={`https://instagram.com/${instaHandle}`} target="_blank" rel="noopener noreferrer" data-track="social" data-track-target="instagram">
            Instagram · {site.instagram}
          </a>
        </div>

        <div className={styles.map}>
          {isPlaceholderLink(site.mapEmbedUrl) ? (
            <span>Map embed</span>
          ) : (
            <iframe src={site.mapEmbedUrl} title={`Map to ${site.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          )}
        </div>
      </div>
      <div className={`container ${styles.copy}`}>
        © {new Date().getFullYear()} {site.shortName}, Alwarpet ·{" "}
        <a href="/privacy-policy" style={{ textDecoration: "underline" }}>
          Privacy policy
        </a>
      </div>
    </footer>
  );
}
