import Link from "next/link";
import { brand, paths, topics } from "../site";
import { labels } from "../labels";
import { Text } from "../text";
import { SectionHead } from "./SectionHead";

export function TopicGrid() {
  const copy = brand.copy.topics;
  return (
    <section className="lp-section" aria-labelledby="lp-topics-title">
      <SectionHead id="lp-topics-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
      <ul className="lp-topic-grid">
        {topics.map((topic) => (
          <li key={topic.id}>
            <Link className={`lp-topic${topic.isUnknown ? " lp-topic-unknown" : ""}`} href={paths.askTopic(topic.id)}>
              <span className="lp-topic-label"><Text value={topic.label} /></span>
              <strong><Text value={topic.situation} /></strong>
              <span className="lp-topic-text"><Text value={topic.description} /></span>
              <span className="lp-topic-cta" aria-hidden="true">{labels.topicCta} →</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
