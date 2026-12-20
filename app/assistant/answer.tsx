import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./panel.module.css";

const elements = ["p", "strong", "em", "del", "ul", "ol", "li", "br", "blockquote", "code", "pre", "hr",
  "h1", "h2", "h3", "h4", "h5", "h6", "table", "thead", "tbody", "tr", "th", "td"];

export default function Answer({ text, tableLabel }: { text: string; tableLabel: string }) {
  return <div className={styles.answer}>
    <Markdown remarkPlugins={[remarkGfm]} skipHtml allowedElements={elements} unwrapDisallowed components={{
      table: ({ children }) => <div role="region" aria-label={tableLabel} tabIndex={0} className={styles.comparison}>
        <table>{children}</table>
      </div>,
    }}>{text}</Markdown>
  </div>;
}
