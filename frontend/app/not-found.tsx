import Link from "next/link";
import { labels } from "./platform/labels";
import { brand } from "./platform/site";
import { Text } from "./platform/text";

export default function NotFound() {
  return (
    <main id="main-content" className="lp-main lp-narrow">
      <section className="lp-section lp-page-hero">
        <p className="lp-eyebrow">{labels.notFoundCode}</p>
        <h1>{labels.notFoundTitle}</h1>
        <div className="lp-actions">
          <Link className="lp-button lp-button-primary" href="/">
            {labels.backHome} · <Text value={brand.name} />
          </Link>
        </div>
      </section>
    </main>
  );
}
